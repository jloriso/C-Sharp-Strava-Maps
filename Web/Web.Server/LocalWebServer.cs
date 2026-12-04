using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;

namespace Web.Server
{
    /// <summary>Serves the generated pages over http://localhost and opens the home
    /// page in the default browser. Serving locally (rather than opening the HTML
    /// files directly via file://) matters for the heatmap/line map pages, since
    /// OpenStreetMap's tile servers reject requests with no Referer header, and
    /// browsers never send one for file:// pages.</summary>
    public static class LocalWebServer
    {
        /// <param name="indexHtml">Served at the site root ("/") and owns the shared
        /// app navigation and content iframe.</param>
        /// <param name="otherPages">Maps a URL path (e.g. "heatmap.html") to its full
        /// content, for each generated page or data file. The content type comes from
        /// the path's extension (.json is served as JSON, everything else as HTML).</param>
        /// <param name="requestHandler">Optionally handles application requests before static page lookup.</param>
        /// <param name="pageResolver">Optionally rebuilds a page for each request, before static page lookup.</param>
        public static void Serve(
            string indexHtml,
            Dictionary<string, string> otherPages,
            Func<HttpListenerContext, bool>? requestHandler = null,
            Func<string, string?>? pageResolver = null)
        {
            int port = GetFreePort();
            string baseUrl = $"http://localhost:{port}/";

            var listener = new HttpListener();
            listener.Prefixes.Add(baseUrl);
            listener.Start();

            Console.WriteLine($"Serving pages at {baseUrl}");
            Console.WriteLine($"  {baseUrl}  (application index)");
            foreach (var name in otherPages.Keys.Where(n => n.EndsWith(".html", StringComparison.OrdinalIgnoreCase)))
                Console.WriteLine($"  {baseUrl}{name}");
            Console.WriteLine("Press Ctrl+C to stop the server when you're done viewing it.");
            Console.Out.Flush();
            string? readyFile = Environment.GetEnvironmentVariable("GPXWORLDMAP_READY_FILE");
            if (!string.IsNullOrWhiteSpace(readyFile))
                File.WriteAllText(readyFile, "ready");
            TryOpenBrowser(baseUrl);

            while (listener.IsListening)
            {
                HttpListenerContext ctx;
                try { ctx = listener.GetContext(); }
                catch (HttpListenerException) { break; }

                using var response = ctx.Response;
                if (requestHandler?.Invoke(ctx) == true) continue;

                string path = ctx.Request.Url?.AbsolutePath.TrimStart('/') ?? "";
                string? content = pageResolver?.Invoke(path);
                bool isReloadablePage = content != null;
                if (content == null)
                    content = path.Length == 0 ? indexHtml : (otherPages.TryGetValue(path, out var page) ? page : null);

                if (isReloadablePage)
                    response.Headers[HttpResponseHeader.CacheControl] = "no-store";
                response.ContentType = content != null && path.EndsWith(".json", StringComparison.OrdinalIgnoreCase)
                    ? "application/json; charset=utf-8"
                    : "text/html; charset=utf-8";
                if (content == null)
                {
                    response.StatusCode = 404;
                    content = "Not found.";
                }
                var bytes = Encoding.UTF8.GetBytes(content);
                response.ContentLength64 = bytes.Length;
                response.OutputStream.Write(bytes, 0, bytes.Length);
            }
        }

        private static int GetFreePort()
        {
            var probe = new TcpListener(IPAddress.Loopback, 0);
            probe.Start();
            int port = ((IPEndPoint)probe.LocalEndpoint).Port;
            probe.Stop();
            return port;
        }

        private static void TryOpenBrowser(string url)
        {
            try
            {
                if (OperatingSystem.IsWindows())
                    Process.Start(new ProcessStartInfo("cmd", $"/c start {url}") { CreateNoWindow = true });
                else if (OperatingSystem.IsMacOS())
                    Process.Start("open", url);
                else
                    Process.Start("xdg-open", url);
            }
            catch
            {
                Console.WriteLine($"Couldn't auto-open a browser. Open this URL manually: {url}");
            }
        }
    }
}
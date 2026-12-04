using System.Net;
using System.Text;
using System.Text.Json;
using Web.Rendering;

namespace Web.App.Features.Controls.Bookmark
{
    /// <summary>Handles updates to the map editor's persisted bookmark list.</summary>
    public static class BookmarkRequestHandler
    {
        private const string RequestPath = "/api/bookmarks";
        private const int MaximumRequestCharacters = 64 * 1024;
        private const int MaximumBookmarkCount = 100;
        private const int MaximumNameLength = 80;
        private const int MaximumZoom = 19;

        public static bool Handle(HttpListenerContext context)
        {
            if (!string.Equals(context.Request.Url?.AbsolutePath, RequestPath, StringComparison.Ordinal))
                return false;

            if (!IsSameOrigin(context))
                return WriteError(context, HttpStatusCode.Forbidden, "Bookmark requests must come from this application.");

            if (string.Equals(context.Request.HttpMethod, "GET", StringComparison.OrdinalIgnoreCase))
                return WriteJson(context, HttpStatusCode.OK, BookmarkStore.Serialize(BookmarkStore.Load()));

            if (!string.Equals(context.Request.HttpMethod, "PUT", StringComparison.OrdinalIgnoreCase))
            {
                context.Response.Headers["Allow"] = "GET, PUT";
                return WriteError(context, HttpStatusCode.MethodNotAllowed, "Use GET or PUT for bookmarks.");
            }

            if (context.Request.ContentLength64 > MaximumRequestCharacters)
                return WriteError(context, HttpStatusCode.RequestEntityTooLarge, "Bookmark data is too large.");

            string json;
            try
            {
                json = ReadRequestBody(context.Request);
            }
            catch (InvalidDataException)
            {
                return WriteError(context, HttpStatusCode.RequestEntityTooLarge, "Bookmark data is too large.");
            }

            List<MapLocation>? locations;
            try
            {
                locations = BookmarkStore.Deserialize(json);
            }
            catch (JsonException)
            {
                return WriteError(context, HttpStatusCode.BadRequest, "Bookmark data must be valid JSON.");
            }

            if (locations is null)
                return WriteError(context, HttpStatusCode.BadRequest, "Bookmark data must be a JSON array.");

            string? validationError = ValidateAndNormalize(locations);
            if (validationError is not null)
                return WriteError(context, HttpStatusCode.BadRequest, validationError);

            try
            {
                BookmarkStore.Save(locations);
            }
            catch (IOException ex)
            {
                Console.Error.WriteLine($"Couldn't save bookmarks to {BookmarkStore.FilePath}: {ex.Message}");
                return WriteError(context, HttpStatusCode.InternalServerError, "Bookmarks could not be saved.");
            }
            catch (UnauthorizedAccessException ex)
            {
                Console.Error.WriteLine($"Couldn't save bookmarks to {BookmarkStore.FilePath}: {ex.Message}");
                return WriteError(context, HttpStatusCode.InternalServerError, "Bookmarks could not be saved.");
            }

            context.Response.StatusCode = (int)HttpStatusCode.NoContent;
            context.Response.ContentLength64 = 0;
            return true;
        }

        private static bool IsSameOrigin(HttpListenerContext context)
        {
            string? origin = context.Request.Headers["Origin"];
            if (origin is null) return true;
            if (!Uri.TryCreate(origin, UriKind.Absolute, out var originUri) || context.Request.Url is null)
                return false;

            return string.Equals(
                originUri.GetLeftPart(UriPartial.Authority),
                context.Request.Url.GetLeftPart(UriPartial.Authority),
                StringComparison.OrdinalIgnoreCase);
        }

        private static string ReadRequestBody(HttpListenerRequest request)
        {
            using var reader = new StreamReader(request.InputStream, request.ContentEncoding);
            var body = new StringBuilder();
            var buffer = new char[4096];

            while (true)
            {
                int remaining = MaximumRequestCharacters - body.Length;
                int read = reader.Read(buffer, 0, Math.Min(buffer.Length, remaining + 1));
                if (read == 0) return body.ToString();
                if (read > remaining) throw new InvalidDataException("Bookmark data is too large.");
                body.Append(buffer, 0, read);
            }
        }

        private static string? ValidateAndNormalize(List<MapLocation> locations)
        {
            if (locations.Count > MaximumBookmarkCount) return $"No more than {MaximumBookmarkCount} bookmarks are allowed.";

            var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var positions = new HashSet<(double Lat, double Lon)>();
            foreach (var location in locations)
            {
                if (location is null) return "Bookmark entries cannot be null.";
                location.Name = location.Name?.Trim() ?? "";
                if (location.Name.Length == 0) return "Bookmark names cannot be empty.";
                if (location.Name.Length > MaximumNameLength) return $"Bookmark names cannot exceed {MaximumNameLength} characters.";
                if (!names.Add(location.Name)) return $"A bookmark named '{location.Name}' already exists.";
                if (!double.IsFinite(location.Lat) || location.Lat is < -90 or > 90)
                    return "Bookmark latitude must be between -90 and 90.";
                if (!double.IsFinite(location.Lon) || location.Lon is < -180 or > 180)
                    return "Bookmark longitude must be between -180 and 180.";
                if (location.Zoom is < 0 or > MaximumZoom)
                    return $"Bookmark zoom must be between 0 and {MaximumZoom}.";
                if (!positions.Add((location.Lat, location.Lon)))
                    return "A bookmark already exists at this location.";
            }

            return null;
        }

        private static bool WriteError(HttpListenerContext context, HttpStatusCode statusCode, string message)
        {
            return WriteJson(context, statusCode, JsonSerializer.Serialize(new { error = message }));
        }

        private static bool WriteJson(HttpListenerContext context, HttpStatusCode statusCode, string json)
        {
            byte[] body = Encoding.UTF8.GetBytes(json);
            context.Response.StatusCode = (int)statusCode;
            context.Response.ContentType = "application/json; charset=utf-8";
            context.Response.ContentLength64 = body.Length;
            context.Response.OutputStream.Write(body);
            return true;
        }
    }
}

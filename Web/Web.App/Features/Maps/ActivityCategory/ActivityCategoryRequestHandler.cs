using System.Net;
using System.Text;
using System.Text.Json;

namespace Web.App.Features.Maps.ActivityCategory;

internal sealed class ActivityCategoryRequestHandler(ActivityCategoryStore store)
{
    private const string RequestPath = "/api/activity-categories";
    private const int MaximumRequestCharacters = 256 * 1024;

    public bool Handle(HttpListenerContext context)
    {
        if (!string.Equals(context.Request.Url?.AbsolutePath, RequestPath, StringComparison.Ordinal))
            return false;

        if (!IsSameOrigin(context))
            return WriteError(context, HttpStatusCode.Forbidden, "Activity category requests must come from this application.");

        if (string.Equals(context.Request.HttpMethod, "GET", StringComparison.OrdinalIgnoreCase))
            return WriteJson(context, HttpStatusCode.OK, store.Serialize(store.Load()));

        if (!string.Equals(context.Request.HttpMethod, "PUT", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.Headers["Allow"] = "GET, PUT";
            return WriteError(context, HttpStatusCode.MethodNotAllowed, "Use GET or PUT for activity categories.");
        }

        if (context.Request.ContentLength64 > MaximumRequestCharacters)
            return WriteError(context, HttpStatusCode.RequestEntityTooLarge, "Activity category data is too large.");

        List<ActivityCategoryDefinition>? categories;
        try
        {
            categories = store.Deserialize(ReadRequestBody(context.Request));
        }
        catch (InvalidDataException)
        {
            return WriteError(context, HttpStatusCode.RequestEntityTooLarge, "Activity category data is too large.");
        }
        catch (JsonException)
        {
            return WriteError(context, HttpStatusCode.BadRequest, "Activity category data must be valid JSON.");
        }

        if (categories is null)
            return WriteError(context, HttpStatusCode.BadRequest, "Activity category data must be a JSON array.");

        try
        {
            var saved = store.Save(categories);
            return WriteJson(context, HttpStatusCode.OK, store.Serialize(saved));
        }
        catch (InvalidDataException ex)
        {
            return WriteError(context, HttpStatusCode.BadRequest, ex.Message);
        }
        catch (IOException ex)
        {
            Console.Error.WriteLine($"Couldn't save activity categories: {ex.Message}");
            return WriteError(context, HttpStatusCode.InternalServerError, "Activity categories could not be saved.");
        }
        catch (UnauthorizedAccessException ex)
        {
            Console.Error.WriteLine($"Couldn't save activity categories: {ex.Message}");
            return WriteError(context, HttpStatusCode.InternalServerError, "Activity categories could not be saved.");
        }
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
            if (read > remaining) throw new InvalidDataException("Activity category data is too large.");
            body.Append(buffer, 0, read);
        }
    }

    private static bool WriteError(HttpListenerContext context, HttpStatusCode statusCode, string message) =>
        WriteJson(context, statusCode, JsonSerializer.Serialize(new { error = message }));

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

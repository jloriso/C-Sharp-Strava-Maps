using System.Text.Json;
using Api.Config;
using Api.Processing;
using Api.Shared;
using Api.Host.Services;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Api.Host;

public static class Program
{
    public static async Task<int> Main(string[] args)
    {
        var config = AppConfigLoader.Load(args);
        var activities = ActivityIngestion.Load(config.GpxFolder, config.CsvFile, config.CacheFile);
        if (activities is null)
            return 1;

        var builtData = SiteDataBuilder.Build(activities);
        var siteData = new SiteDataResponse(
            ActivityCategory.OrderedCategories
                .Select(category => new ActivityTypeResponse(
                    category,
                    ActivityCategory.ColorForCategory(category)))
                .ToArray(),
            activities.ActivityTypeValues
                .Select(type => new ActivityTypeValueResponse(
                    type,
                    ActivityCategory.CategoryForType(type).ToLowerInvariant()))
                .ToArray(),
            activities.WeeklyMileageTracks
                .GroupBy(track => track.ActivityId, StringComparer.Ordinal)
                .Select(group => group.First())
                .Where(track => !string.IsNullOrWhiteSpace(track.Type))
                .Select(track => new ActivitySummaryResponse(
                    track.ActivityId,
                    track.Type.Trim(),
                    string.IsNullOrWhiteSpace(track.Name) ? track.ActivityId : track.Name,
                    track.ActivityDate?.ToString("yyyy-MM-dd'T'HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture),
                    track.Segments.Count > 0))
                .ToArray(),
            ParseJson(builtData.Heatmap.DataJson),
            ParseJson(builtData.LineMap.DataJson),
            new WeeklyMileageResponse(
                ParseJson(builtData.WeeklyMileage.WeeksJs),
                ParseJson(builtData.WeeklyMileage.SeriesByTypeJs),
                ParseJson(builtData.WeeklyMileage.ActivitiesByWeekJs)),
            new ActivityFeedResponse(
                builtData.ActivityFeed.TotalActivities,
                builtData.ActivityFeed.PagesJson.Select(ParseJson).ToArray()),
            config.CartoApiKey);

        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls(
            Environment.GetEnvironmentVariable("GPXWORLDMAP_API_LISTEN_URL")
            ?? "http://localhost:5080");
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerGen();
        builder.Services.AddProblemDetails();
        builder.Services.AddSingleton(siteData);
        builder.Services.AddSingleton<ISiteDataService, SiteDataService>();

        var app = builder.Build();
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        app.UseSwagger();
        app.UseSwaggerUI();

        app.MapGet("/health", (CancellationToken _) =>
                TypedResults.Ok(new HealthResponse("ok")))
            .WithName("GetHealth")
            .WithSummary("Check whether the activity API is running")
            .Produces<HealthResponse>();

        app.MapGet("/api/v1/site-data", (ISiteDataService siteDataService, CancellationToken _) =>
                TypedResults.Ok(siteDataService.GetSiteData()))
            .WithName("GetSiteData")
            .WithSummary("Get precomputed data for the local website")
            .WithDescription("Returns the map, chart, and activity-feed data built from the configured activity files.")
            .Produces<SiteDataResponse>();

        await app.RunAsync();
        return 0;
    }

    private static JsonElement ParseJson(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }

    /// <summary>API process health status.</summary>
    public sealed record HealthResponse(string Status);
}

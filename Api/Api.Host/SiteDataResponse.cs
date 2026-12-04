using System.Text.Json;

namespace Api.Host;

/// <summary>Activity and chart data used by the local Web application.</summary>
public sealed record SiteDataResponse(
    IReadOnlyList<ActivityTypeResponse> ActivityTypes,
    JsonElement Heatmap,
    JsonElement LineMap,
    WeeklyMileageResponse WeeklyMileage,
    ActivityFeedResponse ActivityFeed,
    string? CartoApiKey);

/// <summary>An activity category and its display color.</summary>
public sealed record ActivityTypeResponse(string Type, string Color);

/// <summary>Precomputed values for the weekly mileage chart.</summary>
public sealed record WeeklyMileageResponse(
    JsonElement Weeks,
    JsonElement SeriesByType,
    JsonElement ActivitiesByWeek);

/// <summary>Precomputed activity-feed pages, ordered newest first.</summary>
public sealed record ActivityFeedResponse(
    int TotalActivities,
    IReadOnlyList<JsonElement> Pages);

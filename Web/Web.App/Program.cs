using System.Text;
using System.Text.Json;
using Web.App.Features.Activities.ActivityFeed;
using Web.App.Features.Charts.WeeklyMileage;
using Web.App.Features.Controls.Bookmark;
using Web.App.Features.Maps.ActivityCategory;
using Web.App.Features.Maps.Heatmap;
using Web.App.Features.Maps.HeatmapEditor;
using Web.App.Features.Maps.Linemap;
using Web.App.Features.Maps.MapSwitcher;
using Web.App.Index;
using Web.Server;

namespace Web.App
{
    /// <summary>
    /// Fetches precomputed page data from the separate API process, then serves the charts,
    /// maps, heatmap editor, and activity feed locally. A shared nav bar links Charts, Maps,
    /// Map Editor, Heatmap Editor, and
    /// Activities; Maps and Map Editor each provide a Line Map / Heatmap toggle:
    ///
    ///   - a Strava-style weekly mileage chart, filterable by Run/Bike/Other and
    ///     scrollable back through the full history (WeeklyMileageDataBuilder /
    ///     WeeklyMileageHtmlBuilder) -- served as the site's home page ("/"),
    ///   - a frequency heatmap of every recorded GPS point (HeatmapDataBuilder /
    ///     HeatmapHtmlBuilder), and
    ///   - a line map of every route, colored by category (Run/Bike/Other) and
    ///     weighted/opacity-scaled by how many times that stretch of road/trail has been travelled
    ///     (LineMapDataBuilder / LineMapHtmlBuilder), and
    ///   - an Activities feed: one card per activity (route line map, distance, time,
    ///     and pace/speed), newest first, fetching older activities as JSON pages while
    ///     scrolling (ActivityFeedDataBuilder / ActivityFeedHtmlBuilder).
    ///
    /// Usage:
    ///   dotnet run -- [--config path.json]
    /// </summary>
    public static class Program
    {
        private const string ActivityUrlTemplate = "activity-feed/activities/{id}.json";

        public static async Task<int> Main(string[] args)
        {
            var config = WebAppConfig.Load(args);
            string apiBaseAddress = Environment.GetEnvironmentVariable("GPXWORLDMAP_API_URL")
                ?? "http://localhost:5080/";
            if (!Uri.TryCreate(apiBaseAddress, UriKind.Absolute, out var apiBaseUri)
                || (apiBaseUri.Scheme != Uri.UriSchemeHttp && apiBaseUri.Scheme != Uri.UriSchemeHttps))
            {
                Console.Error.WriteLine($"Invalid API base URL '{apiBaseAddress}'. Set GPXWORLDMAP_API_URL to an absolute URL.");
                return 1;
            }

            string siteDataJson;
            using (var httpClient = new HttpClient { BaseAddress = EnsureTrailingSlash(apiBaseUri) })
            {
                try
                {
                    siteDataJson = await httpClient.GetStringAsync("api/v1/site-data");
                }
                catch (HttpRequestException ex)
                {
                    Console.Error.WriteLine($"Couldn't load data from the API at {apiBaseUri}: {ex.Message}");
                    return 1;
                }
            }

            JsonDocument siteDataDocument;
            try
            {
                siteDataDocument = JsonDocument.Parse(siteDataJson);
            }
            catch (JsonException ex)
            {
                Console.Error.WriteLine($"The API at {apiBaseUri} returned invalid site data: {ex.Message}");
                return 1;
            }
            using (siteDataDocument)
            {
                return ServeSite(siteDataDocument.RootElement, config);
            }
        }

        private static int ServeSite(JsonElement siteData, WebAppConfig config)
        {
            string heatmapJson = siteData.GetProperty("heatmap").GetRawText();
            string lineMapJson = siteData.GetProperty("lineMap").GetRawText();
            var weeklyMileage = siteData.GetProperty("weeklyMileage");
            string weeksJson = weeklyMileage.GetProperty("weeks").GetRawText();
            string seriesByTypeJson = weeklyMileage.GetProperty("seriesByType").GetRawText();
            string activitiesByWeekJson = weeklyMileage.GetProperty("activitiesByWeek").GetRawText();
            var feed = siteData.GetProperty("activityFeed");
            int totalActivities = feed.GetProperty("totalActivities").GetInt32();
            JsonElement[] feedPages = feed.GetProperty("pages").EnumerateArray().ToArray();
            string? cartoApiKey = siteData.GetProperty("cartoApiKey").ValueKind == JsonValueKind.Null
                ? null
                : siteData.GetProperty("cartoApiKey").GetString();

            // Fixed Run/Bike/Other categories for maps + weekly mileage -- see
            // the API response. Always all three, in the same order, regardless of
            // which raw activity types are actually present.
            var categoryColors = siteData.GetProperty("activityTypes")
                .EnumerateArray()
                .Select(category => (
                    Type: category.GetProperty("type").GetString()
                        ?? throw new JsonException("API activity category is missing its type."),
                    Color: category.GetProperty("color").GetString()
                        ?? throw new JsonException("API activity category is missing its color.")))
                .ToList();

            var activityTypeValues = siteData.GetProperty("activityTypeValues")
                .EnumerateArray()
                .Select(activityType => (
                    Type: activityType.GetProperty("type").GetString()
                        ?? throw new JsonException("API activity type value is missing its type."),
                    DefaultCategoryId: activityType.GetProperty("defaultCategoryId").GetString()
                        ?? throw new JsonException("API activity type value is missing its default category id.")))
                .ToList();
            var activitySummaries = siteData.GetProperty("activitySummaries")
                .EnumerateArray()
                .Select(activity => new ActivitySummary(
                    activity.GetProperty("id").GetString()
                        ?? throw new JsonException("API activity summary is missing its id."),
                    activity.GetProperty("type").GetString()
                        ?? throw new JsonException("API activity summary is missing its type."),
                    activity.GetProperty("name").GetString()
                        ?? throw new JsonException("API activity summary is missing its name."),
                    activity.GetProperty("date").ValueKind == JsonValueKind.Null
                        ? null
                        : activity.GetProperty("date").GetString(),
                    activity.GetProperty("hasRoute").GetBoolean()))
                .ToArray();
            var mapActivityTypes = activitySummaries
                .Where(activity => activity.HasRoute)
                .Select(activity => activity.Type)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            var mappedActivityTypeValues = activityTypeValues
                .Where(activityType => mapActivityTypes.Contains(activityType.Type))
                .ToList();
            string categoryStorePath = Path.Combine(
                Path.GetDirectoryName(config.ConfigFilePath) ?? AppContext.BaseDirectory,
                "activity-categories.json");
            var categoryStore = new ActivityCategoryStore(
                categoryStorePath,
                activityTypeValues.Select(type => new ActivityTypeValue(type.Type, type.DefaultCategoryId)));
            var initialMapCategories = ToMapCategories(categoryStore.Load());
            var locations = BookmarkStore.Load();

            // The index shell owns navigation; generated pages are loaded into its iframe.
            string heatmapHref = Path.GetFileName(config.OutputHeatmapHtml);
            string lineMapHref = Path.GetFileName(config.OutputLineMapHtml);
            string weeklyMileageHref = Path.GetFileName(config.OutputWeeklyMileageHtml);
            // Map data is served separately from each map page, so the page (and its
            // basemap tiles) can render while the much larger data is still downloading.
            string heatmapDataHref = Path.ChangeExtension(heatmapHref, ".data.json");
            string lineMapDataHref = Path.ChangeExtension(lineMapHref, ".data.json");
            const string mapsHref = "maps.html";
            const string mapEditorPath = "map-editor.html";
            const string mapEditorHref = mapEditorPath + "?editor=true";
            const string heatmapEditorPath = "heatmap-editor.html";
            const string activitiesHref = "activities.html";

            string heatmapHtml = HeatmapHtmlBuilder.BuildHtml(
                heatmapDataHref, initialMapCategories, mappedActivityTypeValues, locations, cartoApiKey);
            string linemapHtml = LineMapHtmlBuilder.BuildHtml(
                lineMapDataHref, initialMapCategories, mappedActivityTypeValues, locations, cartoApiKey, ActivityUrlTemplate);

            string weeklyMileageHtml = WeeklyMileageHtmlBuilder.BuildHtml(
                weeksJson, seriesByTypeJson, activitiesByWeekJson, categoryColors,
                ActivityUrlTemplate, cartoApiKey);
            string mapsHtml = MapSwitcherHtmlBuilder.BuildHtml(heatmapHref, lineMapHref);
            string mapEditorHtml = MapSwitcherHtmlBuilder.BuildHtml(
                heatmapHref + "?editor=true", lineMapHref + "?editor=true");
            string heatmapEditorHtml = HeatmapEditorHtmlBuilder.BuildHtml(
                heatmapDataHref, initialMapCategories, mappedActivityTypeValues, locations, cartoApiKey);

            var feedPageUrls = feedPages.Select((_, i) => $"activity-feed/page-{i}.json").ToList();
            string activitiesHtml = ActivityFeedHtmlBuilder.BuildHtml(totalActivities, feedPageUrls, cartoApiKey);
            var navigationLinks = new List<(string Key, string Label, string Href)>
            {
                ("weeklymileage", "Charts", weeklyMileageHref),
                ("maps", "Maps", mapsHref),
                ("mapeditor", "Map Editor", mapEditorHref),
                ("heatmapeditor", "Heatmap Editor", heatmapEditorPath),
                ("activities", "Activities", activitiesHref)
            };
            string indexHtml = IndexHtmlBuilder.BuildHtml(navigationLinks, "weeklymileage");

            WriteFile(config.OutputHeatmapHtml, heatmapHtml);
            WriteFile(Path.ChangeExtension(config.OutputHeatmapHtml, ".data.json"), heatmapJson);
            WriteFile(config.OutputLineMapHtml, linemapHtml);
            WriteFile(Path.ChangeExtension(config.OutputLineMapHtml, ".data.json"), lineMapJson);
            WriteFile(config.OutputWeeklyMileageHtml, weeklyMileageHtml);

            var servedFiles = new Dictionary<string, string>
            {
                [weeklyMileageHref] = weeklyMileageHtml,
                [heatmapHref] = heatmapHtml,
                [heatmapDataHref] = heatmapJson,
                [lineMapHref] = linemapHtml,
                [lineMapDataHref] = lineMapJson,
                [mapsHref] = mapsHtml,
                [mapEditorPath] = mapEditorHtml,
                [heatmapEditorPath] = heatmapEditorHtml,
                [activitiesHref] = activitiesHtml,
            };
            for (int i = 0; i < feedPageUrls.Count; i++)
            {
                var page = feedPages[i];
                servedFiles[feedPageUrls[i]] = page.GetRawText();
                foreach (var activity in page.GetProperty("activities").EnumerateArray())
                {
                    string activityId = activity.GetProperty("id").GetString()
                        ?? throw new JsonException("API activity-feed entry is missing its id.");
                    servedFiles.TryAdd(ActivityUrl(activityId), activity.GetRawText());
                }
            }

            var reloadablePages = new Dictionary<string, Func<string>>
            {
                [""] = () => IndexHtmlBuilder.BuildHtml(navigationLinks, "weeklymileage"),
                [weeklyMileageHref] = () => WeeklyMileageHtmlBuilder.BuildHtml(
                    weeksJson, seriesByTypeJson, activitiesByWeekJson,
                    categoryColors, ActivityUrlTemplate, cartoApiKey),
                [heatmapHref] = () => HeatmapHtmlBuilder.BuildHtml(
                    heatmapDataHref, ToMapCategories(categoryStore.Load()), mappedActivityTypeValues, locations, cartoApiKey),
                [lineMapHref] = () => LineMapHtmlBuilder.BuildHtml(
                    lineMapDataHref, ToMapCategories(categoryStore.Load()), mappedActivityTypeValues, locations, cartoApiKey,
                    ActivityUrlTemplate),
                [mapsHref] = () => MapSwitcherHtmlBuilder.BuildHtml(heatmapHref, lineMapHref),
                [mapEditorPath] = () => MapSwitcherHtmlBuilder.BuildHtml(
                    heatmapHref + "?editor=true", lineMapHref + "?editor=true"),
                [heatmapEditorPath] = () => HeatmapEditorHtmlBuilder.BuildHtml(
                    heatmapDataHref, ToMapCategories(categoryStore.Load()), mappedActivityTypeValues,
                    locations, cartoApiKey),
                [activitiesHref] = () => ActivityFeedHtmlBuilder.BuildHtml(
                    totalActivities, feedPageUrls, cartoApiKey)
            };

            var categoryRequestHandler = new ActivityCategoryRequestHandler(categoryStore, activitySummaries);
            LocalWebServer.Serve(
                indexHtml,
                servedFiles,
                context => BookmarkRequestHandler.Handle(context)
                    || categoryRequestHandler.Handle(context),
                path => reloadablePages.TryGetValue(path, out var buildPage) ? buildPage() : null);
            return 0;
        }

        private static Uri EnsureTrailingSlash(Uri uri) =>
            uri.AbsoluteUri.EndsWith("/", StringComparison.Ordinal)
                ? uri
                : new Uri(uri.AbsoluteUri + "/", UriKind.Absolute);

        private static string ActivityUrl(string activityId) =>
            ActivityUrlTemplate.Replace("{id}", Uri.EscapeDataString(activityId));

        private static List<(string Id, string Name, string Color, List<string> ActivityTypes)> ToMapCategories(
            IEnumerable<ActivityCategoryDefinition> categories) =>
            categories.Select(category => (
                category.Id, category.Name, category.Color, category.ActivityTypes.ToList())).ToList();

        private static void WriteFile(string path, string content)
        {
            string? dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            File.WriteAllText(path, content, Encoding.UTF8);
            Console.WriteLine($"Wrote {Path.GetFullPath(path)}");
        }
    }
}

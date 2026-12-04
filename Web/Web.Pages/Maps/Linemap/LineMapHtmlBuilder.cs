using Web.Rendering;
using Web.App.Features.Maps.Shared;

namespace Web.App.Features.Maps.Linemap
{
    /// <summary>Builds the standalone line map page by loading the built linemap.html
    /// (from linemap.html + linemap.ts) and injecting its settings. The data file the
    /// page fetches after it renders comes from the API process.
    /// Keep the property names in sync with the LineMapPageData interface in linemap.ts.</summary>
    public static class LineMapHtmlBuilder
    {
        public static string BuildHtml(
            string dataUrl,
            List<(string Id, string Name, string Color, List<string> ActivityTypes)> categories,
            List<(string Type, string DefaultCategoryId)> activityTypeValues,
            List<MapLocation> locations,
            string? cartoApiKey,
            string activityDetailsUrl)
        {
            return new PageDataBuilder()
                .Add("dataUrl", dataUrl)
                .Add("activityDetailsUrl", activityDetailsUrl)
                .Add("settings", MapPageSettings.Create(categories, activityTypeValues, locations, cartoApiKey))
                .ApplyTo(HtmlTemplateLoader.Load("Maps/Linemap", "linemap.html"));
        }
    }
}
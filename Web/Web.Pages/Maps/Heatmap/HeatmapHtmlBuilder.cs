using Web.Rendering;
using Web.App.Features.Maps.Shared;

namespace Web.App.Features.Maps.Heatmap
{
    /// <summary>Builds the standalone heatmap page by loading the built heatmap.html
    /// (from heatmap.html + heatmap.ts) and injecting its settings. The data file the
    /// page fetches after it renders comes from the API process.
    /// Keep the property names in sync with the HeatmapPageData interface in heatmap.ts.</summary>
    public static class HeatmapHtmlBuilder
    {
        public static string BuildHtml(
            string dataUrl,
            List<(string Id, string Name, string Color, List<string> ActivityTypes)> categories,
            List<(string Type, string DefaultCategoryId)> activityTypeValues,
            List<MapLocation> locations,
            string? cartoApiKey)
        {
            return new PageDataBuilder()
                .Add("dataUrl", dataUrl)
                .Add("settings", MapPageSettings.Create(categories, activityTypeValues, locations, cartoApiKey))
                .ApplyTo(HtmlTemplateLoader.Load("Maps/Heatmap", "heatmap.html"));
        }
    }
}
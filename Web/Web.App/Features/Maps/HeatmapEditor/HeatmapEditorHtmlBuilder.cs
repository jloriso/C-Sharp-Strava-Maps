using Web.App.Features.Maps.Shared;
using Web.Rendering;

namespace Web.App.Features.Maps.HeatmapEditor
{
    /// <summary>Builds the standalone heatmap editor page and injects its data URL and settings.</summary>
    public static class HeatmapEditorHtmlBuilder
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
                .ApplyTo(HtmlTemplateLoader.Load("Maps/HeatmapEditor", "heatmap-editor.html"));
        }
    }
}

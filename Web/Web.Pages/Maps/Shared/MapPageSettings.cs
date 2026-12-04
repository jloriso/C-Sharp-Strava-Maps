using Web.Rendering;

namespace Web.App.Features.Maps.Shared
{
    /// <summary>Settings shared by the heatmap and line map pages. Mirrors the
    /// MapPageSettings interface in baseMap.ts.</summary>
    public static class MapPageSettings
    {
        public static object Create(
            List<(string Id, string Name, string Color, List<string> ActivityTypes)> categories,
            List<(string Type, string DefaultCategoryId)> activityTypeValues,
            List<MapLocation> locations,
            string? cartoApiKey)
        {
            var initial = locations.FirstOrDefault() ?? new MapLocation { Name = "", Lat = 20.0, Lon = 0.0, Zoom = 3 };

            return new
            {
                ActivityCategories = categories.Select(category => new
                {
                    category.Id,
                    category.Name,
                    category.Color,
                    category.ActivityTypes
                }),
                ActivityTypeValues = activityTypeValues.Select(type => new
                {
                    type.Type,
                    type.DefaultCategoryId
                }),
                Locations = locations.Select(ToJson),
                InitialView = ToJson(initial),
                TileUrlQuery = string.IsNullOrWhiteSpace(cartoApiKey) ? "" : "?key=" + Uri.EscapeDataString(cartoApiKey),
                HomeUrl = "/"
            };
        }

        private static object ToJson(MapLocation location) =>
            new { location.Name, location.Lat, location.Lon, location.Zoom };
    }
}

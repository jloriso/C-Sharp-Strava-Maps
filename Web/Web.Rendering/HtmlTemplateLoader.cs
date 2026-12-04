namespace Web.Rendering
{
    /// <summary>
    /// Loads a built HTML page template from the application's output directory
    /// (e.g. Features/Maps/Heatmap/heatmap.html). Web/Web.App's Vite build emits one
    /// self-contained HTML file per page into Web/Web.App/dist/, and the .csproj copies
    /// those files next to the executable with the dist/ prefix removed.
    /// </summary>
    public static class HtmlTemplateLoader
    {
        public static string Load(string templatesFolder, string templateFileName)
        {
            string? templateDirectory = Environment.GetEnvironmentVariable("GPXWORLDMAP_TEMPLATE_DIR");
            string sourcePath = string.IsNullOrWhiteSpace(templateDirectory)
                ? ""
                : Path.Combine(templateDirectory, templatesFolder, templateFileName);
            string outputPath = Path.Combine(AppContext.BaseDirectory, templatesFolder, templateFileName);
            string path = sourcePath.Length > 0 && File.Exists(sourcePath) ? sourcePath : outputPath;

            if (!File.Exists(path))
            {
                throw new InvalidOperationException(
                    $"Couldn't find template '{templateFileName}' at '{path}'. Make sure the page " +
                    "is listed in Web/Web.App/scripts/build-pages.mjs and rebuild Web/Web.App (which runs " +
                    "`npm run build` and copies dist/**/*.html to the output directory).");
            }

            return File.ReadAllText(path);
        }
    }
}
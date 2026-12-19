using System.Text.Json;

namespace Web.App;

internal sealed class WebAppConfig
{
    public string ConfigFilePath { get; private set; } = Path.Combine(AppContext.BaseDirectory, "gpxworldmap.config.json");
    public string OutputHeatmapHtml { get; private set; } = "heatmaps/standard_heatmap.html";
    public string OutputLineMapHtml { get; private set; } = "heatmaps/linemap.html";
    public string OutputWeeklyMileageHtml { get; private set; } = "heatmaps/weekly_mileage.html";

    public static WebAppConfig Load(string[] args)
    {
        string configPath = "gpxworldmap.config.json";
        var positional = new List<string>();
        for (int i = 0; i < args.Length; i++)
        {
            if (args[i] == "--config" && i + 1 < args.Length)
            {
                configPath = args[++i];
            }
            else if (args[i] != "--no-cache")
            {
                positional.Add(args[i]);
            }
        }

        if (!Path.IsPathRooted(configPath))
        {
            string currentDirectoryPath = Path.Combine(Directory.GetCurrentDirectory(), configPath);
            string applicationDirectoryPath = Path.Combine(AppContext.BaseDirectory, configPath);
            configPath = File.Exists(currentDirectoryPath)
                ? currentDirectoryPath
                : applicationDirectoryPath;
        }

        var config = new WebAppConfig { ConfigFilePath = Path.GetFullPath(configPath) };

        if (File.Exists(configPath))
        {
            try
            {
                var file = JsonSerializer.Deserialize<WebAppConfigFile>(
                    File.ReadAllText(configPath),
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                if (file is not null)
                {
                    config = new WebAppConfig
                    {
                        OutputHeatmapHtml = NonEmpty(file.OutputHeatmapHtml, "heatmaps/standard_heatmap.html"),
                        OutputLineMapHtml = NonEmpty(file.OutputLineMapHtml, "heatmaps/linemap.html"),
                        OutputWeeklyMileageHtml = NonEmpty(file.OutputWeeklyMileageHtml, "heatmaps/weekly_mileage.html")
                    };
                }
            }
            catch (JsonException ex)
            {
                Console.Error.WriteLine($"Couldn't read web output settings from '{configPath}': {ex.Message}");
                throw;
            }
            catch (IOException ex)
            {
                Console.Error.WriteLine($"Couldn't read web output settings from '{configPath}': {ex.Message}");
                throw;
            }
            catch (UnauthorizedAccessException ex)
            {
                Console.Error.WriteLine($"Couldn't read web output settings from '{configPath}': {ex.Message}");
                throw;
            }
        }

        ApplyOutputArguments(config, positional);
        return config;
    }

    private static string NonEmpty(string? value, string fallback) =>
        string.IsNullOrWhiteSpace(value) ? fallback : value;

    private static void ApplyOutputArguments(WebAppConfig config, List<string> positional)
    {
        int outputsSeen = 0;
        foreach (string argument in positional.Skip(1))
        {
            if (argument.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
                continue;

            switch (outputsSeen++)
            {
                case 0:
                    config.OutputHeatmapHtml = argument;
                    break;
                case 1:
                    config.OutputLineMapHtml = argument;
                    break;
                default:
                    config.OutputWeeklyMileageHtml = argument;
                    break;
            }
        }
    }

    private sealed class WebAppConfigFile
    {
        public string? OutputHeatmapHtml { get; set; }
        public string? OutputLineMapHtml { get; set; }
        public string? OutputWeeklyMileageHtml { get; set; }
    }
}

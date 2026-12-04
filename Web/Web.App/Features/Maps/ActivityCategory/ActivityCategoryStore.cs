using System.Text.Json;
using System.Text.RegularExpressions;

namespace Web.App.Features.Maps.ActivityCategory;

internal sealed class ActivityCategoryDefinition(string id, string name, string color, List<string> activityTypes)
{
    public string Id { get; set; } = id;
    public string Name { get; set; } = name;
    public string Color { get; set; } = color;
    public List<string> ActivityTypes { get; set; } = activityTypes;
}

internal sealed record ActivityTypeValue(string Type, string DefaultCategoryId);

internal sealed class ActivityCategoryStore
{
    private const int MaximumCategoryCount = 100;
    private const int MaximumNameLength = 40;
    private static readonly Regex IdPattern = new("^[a-z0-9-]{1,64}$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly Regex ColorPattern = new("^#[0-9a-f]{6}$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true
    };

    private readonly string filePath;
    private readonly Dictionary<string, string> activityTypes;
    private readonly Dictionary<string, string> defaultCategories;
    private readonly object sync = new();
    private List<ActivityCategoryDefinition> categories = new();

    public ActivityCategoryStore(string filePath, IEnumerable<ActivityTypeValue> activityTypeValues)
    {
        this.filePath = filePath;
        activityTypes = activityTypeValues
            .Where(item => !string.IsNullOrWhiteSpace(item.Type))
            .GroupBy(item => item.Type.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First().Type.Trim(), StringComparer.OrdinalIgnoreCase);
        defaultCategories = activityTypeValues
            .Where(item => !string.IsNullOrWhiteSpace(item.Type))
            .GroupBy(item => item.Type.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First().DefaultCategoryId, StringComparer.OrdinalIgnoreCase);
    }

    public List<ActivityCategoryDefinition> Load()
    {
        lock (sync)
        {
            if (File.Exists(filePath))
            {
                try
                {
                    var stored = JsonSerializer.Deserialize<List<ActivityCategoryDefinition>>(
                        File.ReadAllText(filePath), JsonOptions)
                        ?? throw new InvalidDataException("Activity category configuration must be a JSON array.");
                    ValidateAndNormalize(stored, requireCompleteMembership: false, allowUnknownTypes: true);
                    categories = MergeDiscoveredTypes(stored);
                }
                catch (JsonException ex)
                {
                    throw new InvalidDataException($"Activity category configuration at '{filePath}' is invalid JSON.", ex);
                }
            }
            else
            {
                categories = MergeDiscoveredTypes(DefaultCategories());
                SaveToDisk(categories);
            }

            return Clone(categories);
        }
    }

    public List<ActivityCategoryDefinition> Save(List<ActivityCategoryDefinition> nextCategories)
    {
        lock (sync)
        {
            ValidateAndNormalize(nextCategories, requireCompleteMembership: true);
            categories = Clone(nextCategories);
            SaveToDisk(categories);
            return Clone(categories);
        }
    }

    public string Serialize(IEnumerable<ActivityCategoryDefinition> source) =>
        JsonSerializer.Serialize(source, JsonOptions);

    public List<ActivityCategoryDefinition>? Deserialize(string json) =>
        JsonSerializer.Deserialize<List<ActivityCategoryDefinition>>(json, JsonOptions);

    private List<ActivityCategoryDefinition> MergeDiscoveredTypes(
        IEnumerable<ActivityCategoryDefinition> source)
    {
        var merged = Clone(source);
        foreach (var category in merged)
        {
            category.ActivityTypes = category.ActivityTypes
                .Where(type => activityTypes.ContainsKey(type))
                .Select(type => activityTypes[type])
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        foreach (var discoveredType in activityTypes.Values)
        {
            if (merged.Any(category => category.ActivityTypes.Contains(discoveredType, StringComparer.OrdinalIgnoreCase)))
                continue;

            string defaultId = defaultCategories.GetValueOrDefault(discoveredType, "other");
            var destination = merged.First(category => category.Id == defaultId);
            destination.ActivityTypes.Add(discoveredType);
        }

        merged.RemoveAll(category => !IsBaseCategory(category.Id) && category.ActivityTypes.Count == 0);
        ValidateAndNormalize(merged, requireCompleteMembership: true);
        return merged;
    }

    private void ValidateAndNormalize(
        List<ActivityCategoryDefinition> candidate,
        bool requireCompleteMembership,
        bool allowUnknownTypes = false)
    {
        if (candidate.Count is < 3 or > MaximumCategoryCount)
            throw new InvalidDataException($"Activity categories must contain between 3 and {MaximumCategoryCount} entries.");

        var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var colors = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var assignedTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var category in candidate)
        {
            if (category is null
                || string.IsNullOrWhiteSpace(category.Id)
                || !IdPattern.IsMatch(category.Id)
                || string.IsNullOrWhiteSpace(category.Name)
                || category.Name.Trim().Length > MaximumNameLength
                || string.IsNullOrWhiteSpace(category.Color)
                || !ColorPattern.IsMatch(category.Color)
                || category.ActivityTypes is null)
                throw new InvalidDataException("Activity category entries require a valid id, name, color, and activity type list.");

            category.Id = category.Id.ToLowerInvariant();
            category.Name = category.Name.Trim();
            category.Color = category.Color.ToLowerInvariant();
            if (!ids.Add(category.Id))
                throw new InvalidDataException($"Duplicate activity category id '{category.Id}'.");
            if (!names.Add(category.Name))
                throw new InvalidDataException($"Duplicate activity category name '{category.Name}'.");
            if (!colors.Add(category.Color))
                throw new InvalidDataException($"Activity category color '{category.Color}' is already in use.");

            var normalizedTypes = new List<string>();
            foreach (var type in category.ActivityTypes)
            {
                if (!string.IsNullOrWhiteSpace(type)
                    && !activityTypes.TryGetValue(type.Trim(), out _)
                    && allowUnknownTypes) continue;
                if (string.IsNullOrWhiteSpace(type) || !activityTypes.TryGetValue(type.Trim(), out var canonicalType))
                    throw new InvalidDataException($"Unknown activity type '{type}'.");
                if (!assignedTypes.Add(canonicalType))
                    throw new InvalidDataException($"Activity type '{canonicalType}' is assigned to more than one category.");
                normalizedTypes.Add(canonicalType);
            }
            category.ActivityTypes = normalizedTypes;
        }

        foreach (var baseId in new[] { "run", "bike", "other" })
        {
            if (!candidate.Any(category => string.Equals(category.Id, baseId, StringComparison.OrdinalIgnoreCase)))
                throw new InvalidDataException($"The required '{baseId}' category is missing.");
        }

        if (requireCompleteMembership && assignedTypes.Count != activityTypes.Count)
            throw new InvalidDataException("Every discovered activity type must belong to exactly one category.");
    }

    private static List<ActivityCategoryDefinition> DefaultCategories() => new()
    {
        new("run", "Run", "#fc4c02", new()),
        new("bike", "Bike", "#00b0ff", new()),
        new("other", "Other", "#8a8a8a", new())
    };

    private static bool IsBaseCategory(string id) =>
        id is "run" or "bike" or "other";

    private static List<ActivityCategoryDefinition> Clone(IEnumerable<ActivityCategoryDefinition> source) =>
        source.Select(category => new ActivityCategoryDefinition(
            category.Id, category.Name, category.Color, category.ActivityTypes?.ToList() ?? new())).ToList();

    private void SaveToDisk(IEnumerable<ActivityCategoryDefinition> source)
    {
        string? directory = Path.GetDirectoryName(filePath);
        if (!string.IsNullOrEmpty(directory)) Directory.CreateDirectory(directory);
        string temporaryPath = filePath + "." + Guid.NewGuid().ToString("N") + ".tmp";
        File.WriteAllText(temporaryPath, Serialize(source));
        File.Move(temporaryPath, filePath, overwrite: true);
    }
}

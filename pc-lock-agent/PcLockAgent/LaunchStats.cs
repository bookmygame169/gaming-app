using System.Text.Json;

namespace PcLockAgent;

/// <summary>
/// How many times each game has been started on this PC.
/// </summary>
/// <remarks>
/// For the web kiosk's "Popular on this PC" row and its sort order - nothing
/// else reads it, and losing the file only resets the order. Kept per PC
/// because what is played differs from machine to machine (the PC by the
/// window is the FIFA one). Names only: no customer, no time, nothing personal.
/// </remarks>
internal static class LaunchStats
{
    private static readonly object Gate = new();
    private static Dictionary<string, int>? _counts;

    private static string FilePath => Path.Combine(AgentPaths.DataFolder, "launch-stats.json");

    public static int CountFor(string name)
    {
        lock (Gate)
        {
            return Load().TryGetValue(name, out var count) ? count : 0;
        }
    }

    public static void Record(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            return;
        }

        lock (Gate)
        {
            var counts = Load();
            counts[name] = (counts.TryGetValue(name, out var count) ? count : 0) + 1;

            try
            {
                File.WriteAllText(FilePath, JsonSerializer.Serialize(counts));
            }
            catch (Exception ex)
            {
                AgentLog.Warn($"Could not save launch counts: {ex.Message}");
            }
        }
    }

    private static Dictionary<string, int> Load()
    {
        if (_counts is not null)
        {
            return _counts;
        }

        try
        {
            if (File.Exists(FilePath))
            {
                _counts = JsonSerializer.Deserialize<Dictionary<string, int>>(File.ReadAllText(FilePath));
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read launch counts, starting again: {ex.Message}");
        }

        _counts ??= new Dictionary<string, int>(StringComparer.Ordinal);
        return _counts;
    }
}

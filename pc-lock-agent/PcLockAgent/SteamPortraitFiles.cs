namespace PcLockAgent;

internal static class SteamPortraitFiles
{
    // Modern store assets use library_capsule.jpg and library_capsule_2x.jpg.
    // Steam can keep several generations in the same cache, even within one game.
    public static IEnumerable<string> Candidates(string cache, string appId)
    {
        if (!Directory.Exists(cache) || string.IsNullOrEmpty(appId) || !appId.All(char.IsAsciiDigit))
            yield break;

        var folder = Path.Combine(cache, appId);
        var options = new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true,
            AttributesToSkip = FileAttributes.ReparsePoint, MatchCasing = MatchCasing.CaseInsensitive };
        foreach (var pattern in new[] { "library_capsule*.jpg", "library_600x900*.jpg" })
        {
            if (Directory.Exists(folder))
            {
                foreach (var path in Directory.EnumerateFiles(folder, pattern, options))
                    yield return path;
            }
            // Avoid walking the shared cache once per game on the UI thread.
            foreach (var suffix in new[] { ".jpg", "_2x.jpg" })
            {
                var flat = Path.Combine(cache, $"{appId}_{pattern.Replace("*.jpg", suffix)}");
                if (File.Exists(flat)) yield return flat;
            }
        }
    }
}

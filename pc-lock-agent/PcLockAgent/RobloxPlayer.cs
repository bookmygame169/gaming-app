using System.Text.RegularExpressions;

namespace PcLockAgent;

internal static class RobloxPlayer
{
    public static bool IsPlayer(string name) => Regex.IsMatch(name.Trim(),
        @"^Roblox(?:\s*(?:Player(?:Beta)?|Game|Launcher|Player Launcher))?(?:\.exe)?(?:\s*(?:\(\d+\)|-\s*Shortcut))*$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static bool IsStorePlayer(string name, string appId) =>
        IsPlayer(name) && Regex.IsMatch(appId, @"^ROBLOXCORPORATION\.ROBLOX(?:GAME)?_55nm5eh3cm0pr![a-z0-9.]+$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    // Upgrades leave several versions and sometimes an incomplete new folder.
    // Never scan other users' profiles, installers or Studio executables.
    public static GameEntry? Find(IEnumerable<string> roots, Func<string, bool> isPlayerBinary)
    {
        FileInfo? latest = null;
        foreach (var root in roots.Where(Path.IsPathFullyQualified).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var versions = Path.Combine(root, "Roblox", "Versions");
            if (!Directory.Exists(versions)) continue;
            try
            {
                foreach (var folder in Directory.EnumerateDirectories(versions, "version-*"))
                {
                    var player = new FileInfo(Path.Combine(folder, "RobloxPlayerBeta.exe"));
                    if (!player.Exists || player.Length == 0 || player.Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
                    if ((latest is null || player.LastWriteTimeUtc > latest.LastWriteTimeUtc)
                        && isPlayerBinary(player.FullName)) latest = player;
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                AgentLog.Warn($"Could not read Roblox installation: {e.Message}");
            }
        }
        return latest is null ? null : new GameEntry
        {
            Name = "Roblox", ExePath = latest.FullName, ProcessName = "RobloxPlayerBeta"
        };
    }
}

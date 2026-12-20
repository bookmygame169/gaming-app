using System.Text.RegularExpressions;

namespace PcLockAgent;

internal static class RobloxPlayer
{
    public static bool IsPlayer(string name) => Regex.IsMatch(name.Trim(),
        @"^Roblox(?:\s*(?:Player(?:Beta)?|Game|Launcher|Player Launcher))?(?:\.exe)?(?:\s*(?:\(\d+\)|-\s*Shortcut))*$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    // Roblox has shipped three Store packages: Roblox (the old UWP app),
    // RobloxGame, and RobloxGDK, the current Xbox app build installed under
    // C:\XboxGames. Missing GDK is why Roblox vanished from the menu on PCs
    // that had it from the Xbox app.
    public static bool IsStorePlayer(string name, string appId) =>
        IsPlayer(name) && Regex.IsMatch(appId, @"^ROBLOXCORPORATION\.ROBLOX(?:GAME|GDK)?_55nm5eh3cm0pr![a-z0-9.]+$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    /// <summary>
    /// The process to watch once Windows has handed off to a Store package.
    /// </summary>
    /// <remarks>
    /// The old UWP app runs inside Windows10Universal. RobloxGame and RobloxGDK
    /// run the ordinary desktop player, RobloxPlayerBeta.exe.
    /// </remarks>
    public static string StoreProcessName(string appId) =>
        appId.StartsWith("ROBLOXCORPORATION.ROBLOX_", StringComparison.OrdinalIgnoreCase)
            ? "Windows10Universal"
            : "RobloxPlayerBeta";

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

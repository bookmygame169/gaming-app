namespace PcLockAgent;

internal static class LaunchTracking
{
    // ShellExecute may deliver a URL or shortcut to an existing launcher
    // without creating a process. Never treat a shortcut label as a process
    // name: session cleanup can terminate processes by that name.
    public static string? WatchName(GameEntry game, bool hasProcess, bool shellTarget)
    {
        var configured = game.ProcessName?.Trim();
        if (!string.IsNullOrEmpty(configured))
        {
            return configured.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && configured.Length > 4
                ? configured[..^4] : configured;
        }

        if (hasProcess && !shellTarget) return null;
        return KnownGames.ProcessFor(game.Name);
    }

    public static bool IsRepeat(string? previous, string next, TimeSpan elapsed) =>
        string.Equals(previous, next, StringComparison.OrdinalIgnoreCase)
        && elapsed >= TimeSpan.Zero && elapsed < TimeSpan.FromSeconds(10);
}

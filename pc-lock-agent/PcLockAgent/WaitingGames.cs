namespace PcLockAgent;

/// <summary>
/// Puts games that were waiting for this account onto its desktop.
/// </summary>
/// <remarks>
/// Setup copies the café's game shortcuts onto the customer desktop, but a
/// brand-new Windows account has no desktop until it first signs in. So setup
/// leaves them in a shared folder, and this - running as that account, at its
/// first start - moves them across before the menu is built from the desktop.
/// <para>
/// Once per account: a marker in the agent's data folder stops it re-adding a
/// game the café later took off this desktop.
/// </para>
/// </remarks>
internal static class WaitingGames
{
    private const string MarkerName = "waiting-games-copied.txt";

    public static void CopyToDesktop()
    {
        try
        {
            var waiting = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
                "BookMyGame", "games-for-new-account");
            var marker = Path.Combine(AgentPaths.DataFolder, MarkerName);

            if (!Directory.Exists(waiting) || File.Exists(marker))
            {
                return;
            }

            var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if (string.IsNullOrWhiteSpace(desktop))
            {
                return;
            }

            Directory.CreateDirectory(desktop);

            var copied = 0;
            foreach (var file in Directory.EnumerateFiles(waiting))
            {
                var extension = Path.GetExtension(file);
                if (!extension.Equals(".lnk", StringComparison.OrdinalIgnoreCase) &&
                    !extension.Equals(".url", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var target = Path.Combine(desktop, Path.GetFileName(file));
                if (File.Exists(target))
                {
                    continue;
                }

                try
                {
                    File.Copy(file, target);
                    copied++;
                }
                catch (Exception ex)
                {
                    AgentLog.Warn($"Could not put {Path.GetFileName(file)} on the desktop: {ex.Message}");
                }
            }

            File.WriteAllText(marker, DateTime.UtcNow.ToString("O"));
            AgentLog.Info($"Put {copied} waiting game shortcut(s) on this account's desktop.");
        }
        catch (Exception ex)
        {
            // Never a reason not to start the lock. The scheduled copy also
            // fills this desktop within half an hour.
            AgentLog.Warn($"Could not copy the waiting games: {ex.Message}");
        }
    }
}

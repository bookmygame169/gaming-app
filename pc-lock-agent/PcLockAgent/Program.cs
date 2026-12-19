namespace PcLockAgent;

internal static class Program
{
    // Synchronous on purpose. [STAThread] is ignored on an async Main: past
    // its first await, the rest - Application.Run included - ran on a
    // thread-pool (MTA) thread, and WebView2 refuses to start there
    // (RPC_E_CHANGED_MODE), which kept every PC on the old built-in screen.
    // The two async calls run with Task.Run and are waited for, so nothing
    // after them leaves this STA thread and no WinForms context can deadlock.
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        AgentLog.Info("=== PcLockAgent starting ===");

        // The installer's "Link this PC" page: it asked for the PC number and
        // the setup code, and runs this to link the PC before setup finishes.
        // Nothing is locked here; the result goes to a file the installer reads.
        var enrollAt = Array.FindIndex(args, a => string.Equals(a, "--enroll", StringComparison.OrdinalIgnoreCase));
        if (enrollAt >= 0)
        {
            var code = enrollAt + 1 < args.Length ? args[enrollAt + 1] : string.Empty;
            var number = enrollAt + 2 < args.Length ? Enrollment.ParsePcNumber(args[enrollAt + 2]) : null;
            var error = number is null
                ? "Type this PC's number, from 1 to 99."
                : Task.Run(() => Enrollment.RunAsync(AgentConfig.Load(), code, number)).GetAwaiter().GetResult();

            try
            {
                var folder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "BookMyGame");
                Directory.CreateDirectory(folder);
                File.WriteAllText(Path.Combine(folder, "enroll-result.txt"), error ?? "OK");
            }
            catch (Exception ex)
            {
                AgentLog.Warn($"Could not write the setup result for the installer: {ex.Message}");
            }

            Environment.ExitCode = error is null ? 0 : 1;
            return;
        }

        // Staff who quit the lock get to keep the machine.
        //
        // The watchdog task runs every sixty seconds and starts the agent again
        // if it is not there. That is right for a crash and wrong for somebody
        // who typed the exit password because they need the PC: they got the
        // desktop for a minute and then the lock came back over the top of
        // whatever they had started doing.
        //
        // The note is stamped with which sign-in left it, so it lasts exactly
        // as long as that sign-in. Signing out and back in brings the lock
        // back, and no café PC can be left open overnight by forgetting.
        //
        // The one way back in without signing out: the Lock this PC shortcut on
        // the desktop, which asks for this explicitly. Without it that shortcut
        // would start the agent, read the note, and quietly do nothing - which
        // is worse than not having a shortcut at all.
        if (args.Any(argument => string.Equals(argument, "--lock", StringComparison.OrdinalIgnoreCase)))
        {
            StaffExit.Clear();
        }

        if (StaffExit.WasLeft())
        {
            AgentLog.Info(
                "Staff quit this lock and have not signed out yet. Leaving the PC alone - " +
                "sign out and back in, or double-click Lock this PC, to lock it again.");

            return;
        }

        // Before anything else, and before the broker connection above all. Two
        // agents on one PC share a client id and knock each other offline every
        // few seconds, which is what the lock screen was showing.
        if (!SingleInstance.TryClaim())
        {
            return;
        }

        // Every way out of here releases the claim, including the one where
        // setup is cancelled. Windows would drop it at process exit anyway, but
        // relying on that leaves the next start racing the dying process - and
        // the watchdog starts one within a minute of any exit.
        try
        {
            if (AgentSettings.AllowDevExit)
            {
                AgentLog.Warn(
                    "AllowDevExit is TRUE. Anyone can quit this agent with Ctrl+Shift+Alt+Q " +
                    "or suspend the lock with Ctrl+Shift+Alt+L. Set it to false in " +
                    "AgentSettings.cs before using this on a cafe PC.");
            }

            var config = AgentConfig.Load();

            if (!config.IsEnrolled)
            {
                AgentLog.Info("This PC is not linked to a café yet. Asking for a setup code.");

                using var enrollment = new EnrollmentForm(config);
                if (enrollment.ShowDialog() != DialogResult.OK)
                {
                    AgentLog.Info("Setup was cancelled. Nothing has been locked.");
                    return;
                }

                config = AgentConfig.Load();
            }

            var loaded = config;
            config = Task.Run(() => GameCatalogSync.TryRefreshAsync(loaded)).GetAwaiter().GetResult();

            // With no reachable site, fall back to the last hash the dashboard
            // sent. A station that cannot get online is exactly when somebody is
            // standing at it needing the exit, so it has to keep working.
            if (!config.HasExitPassword)
            {
                var cached = GameCatalogSync.LoadCachedExitPasswordHash();
                if (!string.IsNullOrWhiteSpace(cached))
                {
                    config = config.WithExitPasswordHash(cached);
                    AgentLog.Info("Using the cached exit password; the site was not reachable.");
                }
            }

            // Ask SYSTEM to refresh the shared game list if the task exists.
            // Best-effort: the lock user may not be allowed to start it.
            TryRequestSharedGameScan();

            // Everything the scan says is collected and written out as one
            // readable file, because six rounds of "which game is missing and
            // why" were spent reasoning backwards from a photograph of the
            // menu while the agent already knew the answer.
            AgentLog.StartCapture();

            // The desktop decides what is on the menu. The café's catalogue no
            // longer does: its entries record how a game starts, and for every
            // Steam title that is steam.exe, so "does this file exist?" proved
            // Steam was installed and let two games nobody could play onto the
            // menu of every PC in the room.
            // A new account's games wait in ProgramData until it first signs
            // in; this is that first sign-in.
            WaitingGames.CopyToDesktop();

            config = GameDiscovery.MenuFromDesktop(config);

            // The other half of this feature — clearing the profile between
            // customers — has been running all along, but nothing ever added
            // the tile, so browsing was switched on and unreachable.
            config = BrowserAccess.AddBrowserTile(config);

            config = GameDiscovery.KeepMenuItemsOnly(config);

            GameDiscovery.LogFinalMenu(config);
            AgentLog.SaveCapture(
                "Send this file if a game is missing. It lists every place that was " +
                "searched, everything found, and the rule that rejected anything dropped.");

            Application.Run(new AgentShell(config));
        }
        finally
        {
            SingleInstance.Release();
        }

        AgentLog.Info("=== PcLockAgent stopped ===");
    }

    /// <summary>
    /// Kicks the SYSTEM "BookMyGame Game List" task so admin-desktop and Xbox
    /// titles land in ProgramData before we build the menu.
    /// </summary>
    private static void TryRequestSharedGameScan()
    {
        try
        {
            var start = new System.Diagnostics.ProcessStartInfo
            {
                FileName = "schtasks.exe",
                Arguments = "/Run /TN \"BookMyGame Game List\"",
                UseShellExecute = false,
                CreateNoWindow = true,
            };

            using var process = System.Diagnostics.Process.Start(start);
            process?.WaitForExit(5000);

            // Give SYSTEM a moment to rewrite installed-games.json.
            System.Threading.Thread.Sleep(1500);
            AgentLog.Info("Requested a shared game-list refresh.");
        }
        catch (Exception ex)
        {
            AgentLog.Info($"Could not start the shared game-list task ({ex.Message}). Using whatever list is already on disk.");
        }
    }
}

namespace PcLockAgent;

/// <summary>
/// Decides which escape shortcuts reach Windows during a session.
/// </summary>
/// <remarks>
/// Kept free of Win32 so the checks project can run it.
/// </remarks>
internal static class ShortcutRules
{
    /// <summary>
    /// Whether Alt+F4 may close the window in front.
    /// </summary>
    /// <remarks>
    /// During a session it closes anything that is not ours: a game, a
    /// launcher, the browser. Going by the window in front rather than by a
    /// "game running" flag matters, because a launcher that hands off to the
    /// real game can end the tracked process and drop that flag while the game
    /// is still on screen, which left the customer with no way to quit it.
    /// <para>
    /// Never the lock screen or the menu, which refuse to close anyway, and
    /// never the desktop or the taskbar: Alt+F4 there opens Windows' own
    /// "Shut down Windows" box.
    /// </para>
    /// </remarks>
    public static bool AltF4Allowed(bool sessionActive, bool gameRunning, bool foregroundIsOurs, string? foregroundClass)
    {
        if (!sessionActive)
        {
            return false;
        }

        if (string.IsNullOrEmpty(foregroundClass) || IsShellWindow(foregroundClass))
        {
            return false;
        }

        // The menu over a running game: let it through as before. The menu
        // cancels the close itself, so nothing is lost.
        if (foregroundIsOurs)
        {
            return gameRunning;
        }

        return true;
    }

    /// <summary>The desktop, the wallpaper layer and the taskbars.</summary>
    public static bool IsShellWindow(string className) => className is
        "Progman" or "WorkerW" or "Shell_TrayWnd" or "Shell_SecondaryTrayWnd";
}

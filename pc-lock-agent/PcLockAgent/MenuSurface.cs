namespace PcLockAgent;

// Hiding the web menu for gameplay must never reveal the offline controls.
internal readonly record struct MenuSurface(bool Web, bool Native)
{
    public static MenuSurface For(bool ready, bool playing) =>
        new(ready && !playing, !ready && !playing);
}

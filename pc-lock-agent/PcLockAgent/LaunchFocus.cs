namespace PcLockAgent;

// The process can appear long before its first window. Only spend retries on
// visible game windows, and stop once the player has taken control.
internal sealed class LaunchFocus
{
    private int _remaining;
    private long _deadline;
    private int _foregroundTicks;

    public void Start(long now)
    {
        _remaining = 6;
        _foregroundTicks = 0;
        _deadline = now + 12 * 60_000;
    }

    public void Cancel() => _remaining = 0;

    public bool Pending(long now) => _remaining > 0 && now < _deadline;

    public bool ShouldRaise(long now, bool gameInFront, bool safeToRaise, bool hasWindow)
    {
        if (!Pending(now)) return false;
        if (gameInFront)
        {
            // A splash can briefly own focus before the real window opens.
            if (++_foregroundTicks >= 2) Cancel();
            return false;
        }
        _foregroundTicks = 0;
        if (!hasWindow) return false;
        _deadline = Math.Min(_deadline, now + 30_000);
        if (!safeToRaise) return false;
        _remaining--;
        return true;
    }
}

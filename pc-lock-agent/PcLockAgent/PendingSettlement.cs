using System.Globalization;

namespace PcLockAgent;

/// <summary>
/// A session that ended but has not been reported to the website yet.
/// </summary>
/// <remarks>
/// Ending a session is what stops a member's timer. It used to be sent once,
/// and if the internet was down at that moment the timer ran on: one ran for
/// weeks on a PC that was switched off. The time it ended is kept in a file, so
/// it survives a restart too, until the website has answered.
/// </remarks>
internal static class PendingSettlement
{
    public static void Save(string path, DateTimeOffset endedAt)
    {
        try
        {
            File.WriteAllText(path, endedAt.UtcDateTime.ToString("O", CultureInfo.InvariantCulture));
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            AgentLog.Warn($"Could not note the ended session: {ex.Message}");
        }
    }

    public static DateTimeOffset? Read(string path)
    {
        try
        {
            return File.Exists(path)
                && DateTimeOffset.TryParse(File.ReadAllText(path).Trim(), CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal, out var endedAt)
                ? endedAt
                : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            AgentLog.Warn($"Could not read the ended session: {ex.Message}");
            return null;
        }
    }

    /// <summary>Forgets it, unless a later session has ended since it was sent.</summary>
    public static void Clear(string path, DateTimeOffset sent)
    {
        try
        {
            if (Read(path) is not { } waiting || waiting <= sent)
            {
                File.Delete(path);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            AgentLog.Warn($"Could not clear the ended session: {ex.Message}");
        }
    }

    /// <summary>How long to wait before the next try, or null to leave it for the next lock or restart.</summary>
    public static TimeSpan? DelayAfter(int failures) => failures switch
    {
        <= 1 => TimeSpan.FromSeconds(10),
        2 => TimeSpan.FromSeconds(30),
        < 40 => TimeSpan.FromMinutes(2),
        _ => null,
    };
}

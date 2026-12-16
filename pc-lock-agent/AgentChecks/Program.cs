// Exercise the real session manager without opening a station or contacting a broker.
using PcLockAgent;
using Timer = System.Windows.Forms.Timer;

static void Check(bool passed, string description)
{
    if (!passed) throw new InvalidOperationException(description);
    Console.WriteLine($"PASS {description}");
}

var folder = Directory.CreateTempSubdirectory("kiosk-session-");
try
{
    AgentPaths.SessionStateFile = Path.Combine(folder.FullName, "session.json");
    var path = AgentPaths.SessionStateFile;
    using (var session = new SessionManager())
    {
        session.Start(600, "first");
        Check(session.ExtendTo(300) is null, "an older remaining time cannot shorten a paid session");
        Check(session.ExtendTo(1200) is not null, "additional time extends the running session");
        session.AdjustBy(-120);
    }
    File.WriteAllText(path + ".tmp", "{");
    using (var restored = new SessionManager())
    {
        Check(restored.TryResume() && restored.SessionId == "first" &&
            restored.TimeRemaining.TotalSeconds is > 1070 and <= 1080, "restart uses the last completed deadline");
        restored.Stop();
        Check(!restored.TryResume(), "a stopped session stays stopped");
        restored.Start(3600, "plan", openEnded: true);
    }
    using var manager = new SessionManager();
    Check(manager.TryResume() && manager.OpenEnded, "membership mode survives restart");
    manager.Stop();
    foreach (var invalid in new[] {
        "{", """{"endsAtUtc":"2000-01-01T00:00:00Z"}""", """{"endsAtUtc":"9999-01-01T00:00:00Z"}"""
    })
    {
        File.WriteAllText(path, invalid);
        Check(!manager.TryResume() && !manager.IsActive && !File.Exists(path), $"reject invalid checkpoint {invalid}");
    }

    var expired = 0;
    manager.SessionExpired += (_, _) => expired++;
    manager.Start(1, "offline");
    Thread.Sleep(1100);
    Timer.Pulse();
    Timer.Pulse();
    Check(expired == 1 && !manager.IsActive && !File.Exists(path), "offline expiry fires once and clears the checkpoint");
}
finally
{
    folder.Delete(recursive: true);
}

await BrokerCheck.Run();

namespace PcLockAgent
{
    internal static class AgentPaths { public static string SessionStateFile { get; set; } = ""; }
    internal static class AgentLog
    {
        public static void Info(string text) { }
        public static void Warn(string text) => Console.Error.WriteLine(text);
        public static void Error(string text) => Console.Error.WriteLine(text);
    }
}

// Substitute just the UI message pump. Tests explicitly deliver ticks.
namespace System.Windows.Forms
{
    internal sealed class Timer : IDisposable
    {
        private static Timer? active;
        public int Interval { get; set; }
        public event EventHandler? Tick;
        public void Start() => active = this;
        public void Stop() { if (active == this) active = null; }
        public void Dispose() => Stop();
        public static void Pulse() => active?.Tick?.Invoke(active, EventArgs.Empty);
    }
}

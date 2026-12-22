// Exercise the real session manager without opening a station or contacting a broker.
using PcLockAgent;
using Timer = System.Windows.Forms.Timer;

static void Check(bool passed, string description)
{
    if (!passed) throw new InvalidOperationException(description);
    Console.WriteLine($"PASS {description}");
}

Check(SessionWindows.Allows("RobloxPlayerBeta", ["robloxplayerbeta", "chrome"]), "show the player launched this session");
Check(!SessionWindows.Allows("chrome", []), "clear app access between sessions");
Check(!SessionWindows.Allows("explorer", ["explorer"]), "keep Windows desktop out of the switcher");
Check(!SessionWindows.Allows("Other", ["Game"]), "omit unrelated windows");

Check(ShortcutRules.AltF4Allowed(true, false, false, "UnrealWindow"), "Alt+F4 closes a game the agent lost track of");
Check(ShortcutRules.AltF4Allowed(true, true, false, "Chrome_WidgetWin_1"), "Alt+F4 closes the browser");
Check(!ShortcutRules.AltF4Allowed(false, true, false, "UnrealWindow"), "Alt+F4 blocked on the lock screen");
Check(!ShortcutRules.AltF4Allowed(true, true, false, "Progman"), "Alt+F4 never opens Shut down Windows from the desktop");
Check(!ShortcutRules.AltF4Allowed(true, true, false, "Shell_TrayWnd"), "Alt+F4 never reaches the taskbar");
Check(!ShortcutRules.AltF4Allowed(true, false, true, "WindowsForms10.Window"), "Alt+F4 on the menu with nothing running is swallowed");
Check(!ShortcutRules.AltF4Allowed(true, true, false, ""), "Alt+F4 blocked when nothing is in front");

var focus = new LaunchFocus();
focus.Start(0);
for (var i = 0; i < 60; i++) if (focus.ShouldRaise(i * 1500, false, true, false)) throw new Exception("no window");
Check(focus.ShouldRaise(90000, false, true, true), "raise delayed game behind menu");
Check(!focus.ShouldRaise(91500, true, true, true) && focus.ShouldRaise(93000, false, true, true), "recover after splash loses focus");
Check(!focus.ShouldRaise(94000, false, false, true), "leave unrelated apps alone");
focus.ShouldRaise(95000, true, true, true);
focus.ShouldRaise(96500, true, true, true);
Check(!focus.ShouldRaise(98000, false, true, true), "stop after stable foreground");
focus.Start(0);
focus.Cancel();
Check(!focus.ShouldRaise(10, false, true, true), "Home or session end cancels focus");
focus.Start(0);
for (var i = 0; i < 6; i++) focus.ShouldRaise(i, false, true, true);
Check(!focus.ShouldRaise(20, false, true, true), "bounded foreground retries");
focus.Start(0);
Check(!focus.ShouldRaise(720001, false, true, true), "expire stale launch");

Check(MenuSurface.For(true, false) == new MenuSurface(true, false), "web menu owns the screen on launch and return");
Check(MenuSurface.For(true, true) == default, "gameplay hides both menus");
Check(MenuSurface.For(false, true) == default, "web failure during gameplay cannot expose native tiles");
Check(MenuSurface.For(false, false) == new MenuSurface(false, true), "offline menu available after browser failure");

foreach (var title in new[] { "Grand Theft Auto V Enhanced", "GTA V Enhanced", "GTA 5 Enhanced" })
    Check(LaunchTracking.WatchName(new GameEntry { Name = title }, false, true) == "GTA5_Enhanced", title);
var future = new GameEntry { Name = "Future game", ProcessName = " New.Game.exe " };
Check(LaunchTracking.WatchName(future, false, true) == "New.Game", "no PID still watches discovered game");
Check(LaunchTracking.WatchName(future, true, true) == "New.Game", "launcher PID does not replace game name");
Check(LaunchTracking.WatchName(new GameEntry { Name = "GTA V" }, true, false) is null, "keep direct process handle");
Check(LaunchTracking.WatchName(new GameEntry { Name = "Unknown" }, false, true) is null, "never guess unknown process");
Check(LaunchTracking.IsRepeat("Game", "game", TimeSpan.FromSeconds(2)), "ignore duplicate launch");
Check(!LaunchTracking.IsRepeat("Game", "Other", TimeSpan.Zero), "allow different title");
Check(!LaunchTracking.IsRepeat("Game", "Game", TimeSpan.FromSeconds(11)), "allow retry");

// The real menu rejects executables in Windows Temp. Use an isolated build
// directory for the fixture instead of weakening the production filter.
var folder = Directory.CreateDirectory(Path.Combine(AppContext.BaseDirectory, $"kiosk-session-{Guid.NewGuid():N}"));
try
{
    var versions = Path.Combine(folder.FullName, "Roblox", "Versions");
    var oldVersion = Directory.CreateDirectory(Path.Combine(versions, "version-old")).FullName;
    var newVersion = Directory.CreateDirectory(Path.Combine(versions, "version-new")).FullName;
    var roots = new[] { "", folder.FullName };
    File.WriteAllText(Path.Combine(newVersion, "RobloxStudioBeta.exe"), "studio");
    Check(RobloxPlayer.Find(roots, _ => true) is null, "Studio alone does not add Roblox");
    var oldPlayer = Path.Combine(oldVersion, "RobloxPlayerBeta.exe");
    var newPlayer = Path.Combine(newVersion, "RobloxPlayerBeta.exe");
    File.WriteAllText(oldPlayer, "old");
    File.SetLastWriteTimeUtc(oldPlayer, DateTime.UtcNow.AddDays(-1));
    File.WriteAllText(newPlayer, "");
    Check(RobloxPlayer.Find(roots, _ => true)?.ExePath == oldPlayer, "incomplete Roblox update ignored");
    File.WriteAllText(newPlayer, "new");
    Check(RobloxPlayer.Find(roots, _ => true) is { Name: "Roblox", ProcessName: "RobloxPlayerBeta", Category: "game" } player
        && player.ExePath == newPlayer, "newest Roblox player without desktop shortcut");
    Check(RobloxPlayer.Find(roots, _ => false) is null, "reject unrelated binaries renamed to RobloxPlayerBeta");
    Check(RobloxPlayer.IsPlayer("Roblox Player (2)") && !RobloxPlayer.IsPlayer("Roblox Studio"), "deduplicate player aliases only");
    Check(RobloxPlayer.IsStorePlayer("Roblox", "ROBLOXCORPORATION.ROBLOX_55nm5eh3cm0pr!App")
        && !RobloxPlayer.IsStorePlayer("Roblox", "Other.Package_123!App"), "filter unrelated Store packages");
    Check(RobloxPlayer.IsStorePlayer("Roblox", "ROBLOXCorporation.RobloxGDK_55nm5eh3cm0pr!Game")
        && RobloxPlayer.IsStorePlayer("Roblox", "ROBLOXCORPORATION.ROBLOXGAME_55nm5eh3cm0pr!Game"), "Roblox from the Xbox app (GDK) is found");
    Check(RobloxPlayer.StoreProcessName("ROBLOXCorporation.RobloxGDK_55nm5eh3cm0pr!Game") == "RobloxPlayerBeta"
        && RobloxPlayer.StoreProcessName("ROBLOXCORPORATION.ROBLOX_55nm5eh3cm0pr!App") == "Windows10Universal", "watch the right Roblox process");
    Check(!RobloxPlayer.IsStorePlayer("Roblox", "ROBLOXCorporation.RobloxGDK_wrongpublisher!Game"), "reject a lookalike publisher");
    var installed = RobloxPlayer.Find(roots, _ => true)!;
    var shortcut = new GameEntry { Name = "Roblox Player (2)", ExePath = newPlayer };
    var studio = new GameEntry { Name = "Roblox Studio", ExePath = Path.Combine(newVersion, "RobloxStudioBeta.exe") };
    var ordinary = new GameEntry { Name = "Future Game", ExePath = oldPlayer };
    var menu = GameDiscovery.BuildMenu(new AgentConfig(), () => [ordinary, studio], () => [], () => [installed], () => []);
    Check(menu.Games.Count == 2 && menu.Games.Any(g => g.Name == "Roblox" && GameDiscovery.IsPlayableGame(g)),
        "player survives final kiosk filters without a shortcut and Studio stays out");
    var duplicates = GameDiscovery.BuildMenu(new AgentConfig(), () => [shortcut, installed], () => [], () => [installed], () => []);
    Check(duplicates.Games.Count == 1 && duplicates.Games[0].Name == "Roblox", "only one playable Roblox tile");
    var failed = GameDiscovery.BuildMenu(new AgentConfig(), () => [ordinary], () => [], () => throw new IOException("test"), () => []);
    Check(failed.Games.Single().Name == ordinary.Name, "one failed scanner preserves other games");
    var cache = Directory.CreateDirectory(Path.Combine(folder.FullName, "librarycache")).FullName;
    var hashed = Directory.CreateDirectory(Path.Combine(cache, "2567870", "asset-hash")).FullName;
    var portrait = Path.Combine(hashed, "library_capsule.jpg");
    var legacy = Path.Combine(cache, "2567870_library_600x900.jpg");
    var highRes = Path.Combine(cache, "2567870_library_capsule_2x.jpg");
    foreach (var file in new[] { portrait, legacy, highRes, Path.Combine(cache, "25678701_library_capsule.jpg"),
        Path.Combine(hashed, "header.jpg") }) File.WriteAllText(file, "");
    Check(SteamPortraitFiles.Candidates(cache, "2567870").SequenceEqual(new[] { portrait, highRes, legacy }),
        "modern hashed, high-resolution and legacy Steam portraits stay scoped to one game");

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
        Check((manager.ExpiredWhileAwayUtc is not null) == invalid.Contains("2000"), $"only a session that ran out is reported late {invalid}");
    }

    var ended = Path.Combine(folder.FullName, "session-ended.txt");
    var first = new DateTimeOffset(2026, 12, 21, 14, 0, 0, TimeSpan.Zero);
    Check(PendingSettlement.Read(ended) is null, "nothing waiting to be reported at first");
    PendingSettlement.Save(ended, first);
    Check(PendingSettlement.Read(ended) == first, "an ended session is remembered until it is reported");
    PendingSettlement.Save(ended, first.AddHours(1));
    PendingSettlement.Clear(ended, first);
    Check(PendingSettlement.Read(ended) == first.AddHours(1), "reporting one session does not forget a later one");
    PendingSettlement.Clear(ended, first.AddHours(1));
    Check(!File.Exists(ended), "a reported session is forgotten");
    File.WriteAllText(ended, "not a date");
    Check(PendingSettlement.Read(ended) is null, "a damaged note is ignored");
    Check(PendingSettlement.DelayAfter(1)!.Value.TotalSeconds == 10 && PendingSettlement.DelayAfter(39) is not null
        && PendingSettlement.DelayAfter(40) is null, "retries slow down and then stop");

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

using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace PcLockAgent;

/// <summary>
/// Blocks the keyboard shortcuts a customer would use to escape the lock screen,
/// and disables Task Manager while the lock is active.
/// </summary>
/// <remarks>
/// <para><b>What cannot be blocked:</b> Ctrl+Alt+Del. Windows reserves it at the
/// kernel level as the Secure Attention Sequence, specifically so that no
/// application can trap it or fake the screen behind it — that is what makes it
/// trustworthy for logon. No user-mode hook sees it. What we can do is set the
/// <c>DisableTaskMgr</c> policy so the Task Manager entry on that screen refuses
/// to launch, which gets the practical outcome even though the keypress itself
/// still works.</para>
///
/// <para><b>Integrity levels:</b> a hook installed by a normal-privilege process
/// cannot intercept keys destined for an elevated (admin) process. That is fine
/// here as long as café PCs auto-login to a standard, non-admin account — such a
/// user cannot get anything elevated without admin credentials at the UAC
/// prompt.</para>
/// </remarks>
internal sealed class SystemLockService : IDisposable
{
    /// <summary>
    /// Raised when the developer escape chord is pressed. Marshalled back onto
    /// the thread that called <see cref="Activate"/>, so handlers can touch the
    /// UI directly.
    /// </summary>
    public event EventHandler? DevExitRequested;

    /// <summary>
    /// Raised when the developer passthrough chord is pressed. See
    /// <see cref="Passthrough"/>.
    /// </summary>
    public event EventHandler? DevPassthroughToggleRequested;

    /// <summary>
    /// Raised by the dev chord that fakes an <c>unlock</c> command.
    /// </summary>
    /// <remarks>
    /// Testing the real path means publishing MQTT from a terminal, which this
    /// agent makes hard to reach by design. These chords drive the same code an
    /// MQTT command would, so the screens and game launching can be exercised
    /// without a broker. They do not test message parsing — use mosquitto_pub
    /// for that.
    /// </remarks>
    public event EventHandler? DevSimulateUnlockRequested;

    /// <summary>Raised by the dev chord that starts a deliberately short session.</summary>
    public event EventHandler? DevSimulateShortSessionRequested;

    /// <summary>Raised by the dev chord that fakes a <c>lock</c> command.</summary>
    public event EventHandler? DevSimulateLockRequested;

    private readonly bool _allowDevExit;

    /// <summary>Whether a password has been set for this station's exit chord.</summary>
    private volatile bool _passwordExitAllowed;

    /// <summary>
    /// When true the hook stays installed but stops swallowing keys.
    /// </summary>
    /// <remarks>
    /// Development affordance only. A fullscreen topmost window that eats
    /// Alt+Tab and the Windows key leaves no way to reach a terminal, which
    /// makes the agent impossible to test against a broker on a single-monitor
    /// machine. Gated behind the same flag as the exit chord.
    /// <para>
    /// The hook is deliberately left installed rather than uninstalled, so the
    /// chord that toggles this back off is still seen globally even when our
    /// window has lost focus.
    /// </para>
    /// </remarks>
    private volatile bool _passthrough;

    /// <summary>
    /// Relaxes the Alt+F4 block only, while a game is in the foreground.
    /// </summary>
    /// <remarks>
    /// Alt+F4 is blocked to stop a customer closing the lock screen or the game
    /// menu. But it is also the standard way to quit a game, and with it blocked
    /// a customer who launches something with no in-game exit is stranded until
    /// their time runs out. The Windows key and Alt+Tab stay blocked throughout —
    /// closing a game returns them to the menu, which is fine; reaching the
    /// desktop is not.
    /// </remarks>
    private volatile bool _gameRunning;

    /// <summary>Whether a customer's session is running. See <see cref="SetSessionActive"/>.</summary>
    private volatile bool _sessionActive;

    private readonly uint _ownProcessId = (uint)Environment.ProcessId;

    /// <summary>
    /// Whether a Windows key is held, and when it last said so.
    /// </summary>
    /// <remarks>
    /// Tracked here because the system cannot tell us. This hook swallows the
    /// Windows key, and a swallowed key never reaches the keyboard state that
    /// GetAsyncKeyState reads - so as far as Windows knows it is never down.
    /// <para>
    /// The time guards against the key-up being missed (it can be, around
    /// Ctrl+Alt+Del). A flag stuck on would turn every D into "go home", and D
    /// is a movement key in half the games here. Windows repeats a held key
    /// about every 30 ms, so a real hold always looks fresh.
    /// </para>
    /// </remarks>
    private volatile bool _winHeld;
    private uint _winLastSeen;

    private const uint WinHoldFreshMs = 1500;

    /// <summary>
    /// Held in a field on purpose. <see cref="NativeMethods.SetWindowsHookEx"/>
    /// stores a raw function pointer, which the GC does not count as a
    /// reference — if the only reference to this delegate were the local
    /// variable passed into the call, it would be collected and the next
    /// keystroke would call into freed memory. This is the single most common
    /// way low-level hooks are written wrong.
    /// </summary>
    private NativeMethods.LowLevelKeyboardProc? _hookProc;

    private IntPtr _hookHandle = IntPtr.Zero;
    private SynchronizationContext? _uiContext;

    private bool _taskMgrPolicyApplied;
    private object? _previousTaskMgrValue;
    private EventHandler? _processExitHandler;

    public SystemLockService(bool allowDevExit, bool passwordExitAllowed = false)
    {
        _allowDevExit = allowDevExit;
        _passwordExitAllowed = passwordExitAllowed;
    }

    public bool IsActive => _active;

    private volatile bool _active;

    /// <summary>
    /// Whether key blocking is currently suspended for development.
    /// </summary>
    public bool Passthrough => _passthrough;

    /// <summary>
    /// Tells the hook a game is in the foreground, which relaxes Alt+F4 only.
    /// See <see cref="_gameRunning"/>.
    /// </summary>
    public void SetGameRunning(bool running)
    {
        if (_gameRunning == running)
        {
            return;
        }

        _gameRunning = running;
        AgentLog.Info($"Alt+F4 {(running ? "allowed (game running)" : "blocked")}.");
    }

    /// <summary>
    /// Tells the hook a session is running, so Alt+F4 can close whatever the
    /// customer has in front. On the lock screen it stays blocked.
    /// </summary>
    public void SetSessionActive(bool active)
    {
        if (_sessionActive == active)
        {
            return;
        }

        _sessionActive = active;
        AgentLog.Info($"Alt+F4 for customer windows {(active ? "allowed" : "blocked")}.");
    }

    /// <summary>
    /// Suspends or resumes key blocking, and restores or re-applies the Task
    /// Manager policy to match.
    /// </summary>
    public void SetPassthrough(bool enabled)
    {
        if (!_allowDevExit || _passthrough == enabled)
        {
            return;
        }

        _passthrough = enabled;

        if (enabled)
        {
            RestoreTaskManager();
            SetTaskbarVisible(true);
        }
        else
        {
            DisableTaskManager();
            SetTaskbarVisible(false);
        }

        AgentLog.Info($"Dev passthrough {(enabled ? "ON — keys unblocked" : "OFF — keys blocked")}.");
    }

    /// <summary>
    /// Installs the keyboard hook and disables Task Manager.
    /// </summary>
    /// <remarks>
    /// Must be called from the UI thread. A low-level keyboard hook delivers its
    /// callbacks on the thread that installed it, and that thread needs a
    /// running message pump — which the WinForms UI thread has and a worker
    /// thread does not.
    /// </remarks>
    public void Activate()
    {
        if (IsActive)
        {
            return;
        }

        _uiContext = SynchronizationContext.Current;
        _active = true;

        StartHookThread();
        DisableTaskManager();
        SetTaskbarVisible(false);

        // Best-effort cleanup if the process ends without Deactivate() running.
        // Does not fire on a hard kill (Task Manager "End task", power loss), so
        // the policy and the hidden taskbar can survive a crash — see the
        // recovery notes in README.
        _processExitHandler = (_, _) =>
        {
            RestoreTaskManager();
            SetTaskbarVisible(true);
        };
        AppDomain.CurrentDomain.ProcessExit += _processExitHandler;
    }

    public void Deactivate()
    {
        _active = false;
        StopHookThread();

        RestoreTaskManager();
        SetTaskbarVisible(true);

        if (_processExitHandler is not null)
        {
            AppDomain.CurrentDomain.ProcessExit -= _processExitHandler;
            _processExitHandler = null;
        }
    }

    public void Dispose() => Deactivate();

    // -----------------------------------------------------------------------
    // Keyboard hook
    // -----------------------------------------------------------------------

    /// <summary>
    /// Runs the hook on a thread of its own, with its own message loop.
    /// </summary>
    /// <remarks>
    /// A low-level hook gets its keystrokes through the message loop of the
    /// thread that installed it, and Windows gives it about 300 ms to answer.
    /// Miss that and Windows removes the hook without a word. On the UI thread
    /// that happened: the web kiosk, cover pictures and game launches all keep
    /// that thread busy, and once the hook was gone Win+D and Alt+F4 simply
    /// stopped doing what the agent says they do. This thread does nothing but
    /// answer the hook, and it puts the hook back every 30 seconds in case
    /// Windows dropped it anyway.
    /// </remarks>
    private void StartHookThread()
    {
        using var ready = new ManualResetEventSlim(false);
        _hookThread = new Thread(() => RunHookThread(ready))
        {
            IsBackground = true,
            Name = "Keyboard hook",
        };
        _hookThread.Start();

        // Wait briefly so IsActive callers and the first keystrokes find the
        // hook in place. The loop carries on regardless.
        ready.Wait(TimeSpan.FromSeconds(3));
    }

    private void RunHookThread(ManualResetEventSlim ready)
    {
        _hookThreadId = NativeMethods.GetCurrentThreadId();

        // Makes the thread's message queue exist before anyone posts to it.
        NativeMethods.PeekMessage(out _, IntPtr.Zero, 0, 0, NativeMethods.PM_NOREMOVE);

        InstallKeyboardHook();
        var timer = NativeMethods.SetTimer(IntPtr.Zero, IntPtr.Zero, HookRefreshMs, IntPtr.Zero);
        ready.Set();

        while (NativeMethods.GetMessage(out var msg, IntPtr.Zero, 0, 0) > 0)
        {
            if (msg.message == NativeMethods.WM_TIMER && _active)
            {
                InstallKeyboardHook();
                continue;
            }

            NativeMethods.TranslateMessage(ref msg);
            NativeMethods.DispatchMessage(ref msg);
        }

        if (timer != IntPtr.Zero)
        {
            NativeMethods.KillTimer(IntPtr.Zero, timer);
        }

        RemoveKeyboardHook();
    }

    private void StopHookThread()
    {
        var thread = _hookThread;
        _hookThread = null;
        if (thread is null)
        {
            return;
        }

        if (_hookThreadId != 0)
        {
            NativeMethods.PostThreadMessage(_hookThreadId, NativeMethods.WM_QUIT, IntPtr.Zero, IntPtr.Zero);
        }

        if (!thread.Join(TimeSpan.FromSeconds(2)))
        {
            // The thread is a background one and dies with the process; take
            // the hook off from here so keys work again either way.
            RemoveKeyboardHook();
        }

        _hookThreadId = 0;
    }

    private void RemoveKeyboardHook()
    {
        var handle = Interlocked.Exchange(ref _hookHandle, IntPtr.Zero);
        if (handle != IntPtr.Zero)
        {
            NativeMethods.UnhookWindowsHookEx(handle);
        }
    }

    private Thread? _hookThread;
    private volatile uint _hookThreadId;
    private const uint HookRefreshMs = 30_000;

    /// <summary>
    /// Installs the hook, or puts a fresh one in place of the current one.
    /// </summary>
    /// <remarks>
    /// The new hook goes in before the old one comes out, so no keystroke
    /// slips through in between. A key seen by both is harmless: each swallows
    /// it or passes it on by the same rules.
    /// </remarks>
    private void InstallKeyboardHook()
    {
        _hookProc ??= HookCallback;

        // WH_KEYBOARD_LL is a *global* hook — it sees keystrokes headed for any
        // window, not just ours. That is the point: a customer pressing the
        // Windows key is trying to leave our window, so intercepting only our
        // own window's input would be useless.
        using var process = Process.GetCurrentProcess();
        using var module = process.MainModule!;
        var moduleHandle = NativeMethods.GetModuleHandle(module.ModuleName);

        var fresh = NativeMethods.SetWindowsHookEx(
            NativeMethods.WH_KEYBOARD_LL,
            _hookProc,
            moduleHandle,
            0);

        if (fresh == IntPtr.Zero)
        {
            // Keep whatever hook there was; it may still be working.
            var error = Marshal.GetLastWin32Error();
            AgentLog.Warn($"Could not install the keyboard hook (Win32 error {error}).");
            return;
        }

        var previous = Interlocked.Exchange(ref _hookHandle, fresh);
        if (previous != IntPtr.Zero)
        {
            NativeMethods.UnhookWindowsHookEx(previous);
        }
    }

    /// <summary>
    /// Called by Windows for every keystroke while the hook is installed.
    /// </summary>
    /// <remarks>
    /// Keep this fast and allocation-light. Windows gives a low-level hook only
    /// <c>LowLevelHooksTimeout</c> milliseconds (300 by default) to return; miss
    /// it and the hook is silently uninstalled, with no error and no callback —
    /// the lock would just quietly stop working. No file I/O or network calls in
    /// here, ever.
    /// </remarks>
    private IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        // Negative nCode means "not for you, pass it along" per the Win32 contract.
        if (nCode < 0)
        {
            return NativeMethods.CallNextHookEx(_hookHandle, nCode, wParam, lParam);
        }

        var message = (int)wParam;

        if (message is NativeMethods.WM_KEYUP or NativeMethods.WM_SYSKEYUP)
        {
            var released = Marshal.PtrToStructure<NativeMethods.KBDLLHOOKSTRUCT>(lParam);
            if ((Keys)released.vkCode is Keys.LWin or Keys.RWin)
            {
                _winHeld = false;
            }
        }

        // Alt+<key> combinations arrive as WM_SYSKEYDOWN rather than WM_KEYDOWN.
        // Checking only WM_KEYDOWN is why naive implementations fail to block
        // Alt+Tab and Alt+F4.
        if (message is NativeMethods.WM_KEYDOWN or NativeMethods.WM_SYSKEYDOWN)
        {
            var info = Marshal.PtrToStructure<NativeMethods.KBDLLHOOKSTRUCT>(lParam);
            var key = (Keys)info.vkCode;

            // LLKHF_ALTDOWN alone is not enough. It carries the message's
            // "context code", which Windows only sets on WM_SYSKEYDOWN — and a
            // Ctrl+Alt+<key> combination arrives as plain WM_KEYDOWN, where the
            // context code is always 0. Relying on the flag by itself makes
            // every Ctrl+Alt chord invisible to this hook. Reading the live key
            // state covers that case; the flag is kept as the primary source
            // since it describes the keystroke being delivered rather than the
            // keyboard's state at the moment we happen to ask.
            var altDown = (info.flags & NativeMethods.LLKHF_ALTDOWN) != 0
                          || NativeMethods.IsKeyDown(NativeMethods.VK_MENU);
            var ctrlDown = NativeMethods.IsKeyDown(NativeMethods.VK_CONTROL);
            var shiftDown = NativeMethods.IsKeyDown(NativeMethods.VK_SHIFT);

            // Dev chords are checked before the block list, and regardless of
            // passthrough, so they keep working globally even when our window
            // has lost focus.
            // Q on its own, gated by the password rather than by the dev flag.
            //
            // The others stay behind AllowDevExit deliberately: U and T hand out
            // a free session and K locks the station, so a chord that only asks
            // for a password afterwards would be worth finding. Q asks first and
            // does nothing without the right answer.
            if (ctrlDown && shiftDown && altDown && key == Keys.Q && _passwordExitAllowed)
            {
                RaiseOnUi(() => PasswordExitRequested?.Invoke(this, EventArgs.Empty));
                return NativeMethods.Suppress;
            }

            if (_allowDevExit && ctrlDown && shiftDown && altDown)
            {
                switch (key)
                {
                    case Keys.Q:
                        RaiseDevExitRequested();
                        return NativeMethods.Suppress;

                    case Keys.L:
                        RaiseOnUi(() => DevPassthroughToggleRequested?.Invoke(this, EventArgs.Empty));
                        return NativeMethods.Suppress;

                    case Keys.U:
                        RaiseOnUi(() => DevSimulateUnlockRequested?.Invoke(this, EventArgs.Empty));
                        return NativeMethods.Suppress;

                    case Keys.T:
                        RaiseOnUi(() => DevSimulateShortSessionRequested?.Invoke(this, EventArgs.Empty));
                        return NativeMethods.Suppress;

                    case Keys.K:
                        RaiseOnUi(() => DevSimulateLockRequested?.Invoke(this, EventArgs.Empty));
                        return NativeMethods.Suppress;
                }
            }

            if (key is Keys.LWin or Keys.RWin)
            {
                _winHeld = true;
                _winLastSeen = info.time;
            }

            // Back to the menu. Win+D because it is what everybody already
            // presses to get to the desktop; Ctrl+Alt+D for gaming keyboards
            // whose "game mode" switches the Windows key off.
            //
            // Still swallowed, so Windows never sees Win+D and the desktop is
            // never shown - the menu is the desktop here.
            var winHeldNow = _winHeld && unchecked(info.time - _winLastSeen) < WinHoldFreshMs;
            if (!_passthrough && key == Keys.D && (winHeldNow || (ctrlDown && altDown && !shiftDown)))
            {
                RaiseOnUi(() => {
                    if (winHeldNow) WinHomePressed?.Invoke(this, EventArgs.Empty);
                    HomeRequested?.Invoke(this, EventArgs.Empty);
                });
                return NativeMethods.Suppress;
            }

            if (!_passthrough && altDown && key == Keys.F4 && _gameRunning)
                RaiseOnUi(() => GameClosePassed?.Invoke(this, EventArgs.Empty));

            if (!_passthrough && altDown && key == Keys.F4)
            {
                return AltF4AllowedNow()
                    ? NativeMethods.CallNextHookEx(_hookHandle, nCode, wParam, lParam)
                    : NativeMethods.Suppress;
            }

            if (!_passthrough && ShouldBlock(key, altDown, ctrlDown, _gameRunning))
            {
                return NativeMethods.Suppress;
            }
        }

        return NativeMethods.CallNextHookEx(_hookHandle, nCode, wParam, lParam);
    }

    /// <summary>
    /// Reads the window in front and asks <see cref="ShortcutRules"/>.
    /// </summary>
    /// <remarks>
    /// Three cheap user32 calls, well inside the hook's time limit.
    /// </remarks>
    private bool AltF4AllowedNow()
    {
        try
        {
            var foreground = NativeMethods.GetForegroundWindow();
            if (foreground == IntPtr.Zero)
            {
                return false;
            }

            NativeMethods.GetWindowThreadProcessId(foreground, out var pid);
            var className = new System.Text.StringBuilder(64);
            NativeMethods.GetClassName(foreground, className, className.Capacity);
            return ShortcutRules.AltF4Allowed(
                _sessionActive, _gameRunning, pid == _ownProcessId, className.ToString());
        }
        catch
        {
            return _gameRunning;
        }
    }

    private static bool ShouldBlock(Keys key, bool altDown, bool ctrlDown, bool gameRunning)
    {
        // Windows key — opens the Start menu, and Win+D / Win+E / Win+R would
        // each reach the desktop, Explorer or the Run box.
        if (key is Keys.LWin or Keys.RWin)
        {
            return true;
        }

        // Alt+F4 is decided before this, by the window in front.

        // Alt+Tab (switch window) and Alt+Esc (cycle windows) stay blocked even
        // during a game — both are routes to the desktop.
        if (altDown && key is Keys.Tab or Keys.Escape)
        {
            return true;
        }

        // Ctrl+Esc opens the Start menu without the Windows key.
        // Ctrl+Shift+Esc opens Task Manager directly.
        if (ctrlDown && key == Keys.Escape)
        {
            return true;
        }

        // The context-menu key, which can reach shell menus.
        if (key == Keys.Apps)
        {
            return true;
        }

        return false;
    }

    /// <summary>Raised when Ctrl+Alt+Shift+Q is pressed and a password is set.</summary>
    public event EventHandler? PasswordExitRequested;
    public event EventHandler? GameClosePassed;
    public event EventHandler? WinHomePressed;

    /// <summary>
    /// Turns the Ctrl+Alt+Shift+Q exit on or off, as the café sets or removes
    /// its exit code. Without a code there is nothing to check, so the chord
    /// does nothing at all rather than open a prompt nobody can pass.
    /// </summary>
    public void SetPasswordExitAllowed(bool allowed) => _passwordExitAllowed = allowed;

    /// <summary>
    /// Win+D (or Ctrl+Alt+D) was pressed: the customer wants the menu back.
    /// </summary>
    /// <remarks>
    /// Raised whatever is on screen; the shell decides whether it means
    /// anything. On the lock screen it does not.
    /// </remarks>
    public event EventHandler? HomeRequested;

    private void RaiseDevExitRequested() =>
        RaiseOnUi(() => DevExitRequested?.Invoke(this, EventArgs.Empty));

    /// <summary>
    /// Marshals an event onto the thread that called <see cref="Activate"/>.
    /// </summary>
    /// <remarks>
    /// Post (not Send) so the hook returns immediately rather than blocking on
    /// the UI thread — see the timeout note on <see cref="HookCallback"/>.
    /// </remarks>
    private void RaiseOnUi(Action action)
    {
        if (_uiContext is not null)
        {
            _uiContext.Post(_ => action(), null);
        }
        else
        {
            action();
        }
    }

    // -----------------------------------------------------------------------
    // Task Manager policy
    // -----------------------------------------------------------------------

    /// <summary>
    /// Sets the per-user <c>DisableTaskMgr</c> policy.
    /// </summary>
    /// <remarks>
    /// Under HKEY_CURRENT_USER, so it needs no administrator rights — the agent
    /// can run as the same standard account the customer is logged into.
    /// </remarks>
    private void DisableTaskManager()
    {
        try
        {
            using var key = Registry.CurrentUser.CreateSubKey(NativeMethods.PoliciesSystemKey, writable: true);
            if (key is null)
            {
                return;
            }

            // Remember whatever was there so Deactivate can put it back exactly,
            // rather than assuming the value did not exist before.
            _previousTaskMgrValue = key.GetValue(NativeMethods.DisableTaskMgrValue);
            key.SetValue(NativeMethods.DisableTaskMgrValue, 1, RegistryValueKind.DWord);
            _taskMgrPolicyApplied = true;
        }
        catch (Exception ex)
        {
            // A failure here weakens the lock but must not stop the agent from
            // starting — the keyboard hook is the primary defence.
            Debug.WriteLine($"[SystemLockService] Could not disable Task Manager: {ex.Message}");
        }
    }

    private void RestoreTaskManager()
    {
        if (!_taskMgrPolicyApplied)
        {
            return;
        }

        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(NativeMethods.PoliciesSystemKey, writable: true);
            if (key is null)
            {
                return;
            }

            if (_previousTaskMgrValue is null)
            {
                key.DeleteValue(NativeMethods.DisableTaskMgrValue, throwOnMissingValue: false);
            }
            else
            {
                key.SetValue(NativeMethods.DisableTaskMgrValue, _previousTaskMgrValue, RegistryValueKind.DWord);
            }
        }
        catch (Exception ex)
        {
            Debug.WriteLine($"[SystemLockService] Could not restore Task Manager: {ex.Message}");
        }
        finally
        {
            _taskMgrPolicyApplied = false;
            _previousTaskMgrValue = null;
        }
    }

    // -----------------------------------------------------------------------
    // Taskbar
    // -----------------------------------------------------------------------

    /// <summary>
    /// Hides or restores the Windows taskbar.
    /// </summary>
    /// <remarks>
    /// Blocking the Windows key is not enough on its own — the Start button, the
    /// clock and any pinned app stay one mouse click away, and the lock screen
    /// only covers the taskbar while it is topmost. During a game it is not, so
    /// without this the taskbar sits on top of everything.
    /// <para>
    /// This is a system-wide change, so it is undone in <see cref="Deactivate"/>,
    /// on process exit, and whenever dev passthrough is switched on. A hard kill
    /// can still leave it hidden — restart Explorer to get it back.
    /// </para>
    /// </remarks>
    private static void SetTaskbarVisible(bool visible)
    {
        try
        {
            var command = visible ? NativeMethods.SW_SHOW : NativeMethods.SW_HIDE;

            var primary = NativeMethods.FindWindow("Shell_TrayWnd", null);
            if (primary != IntPtr.Zero)
            {
                NativeMethods.ShowWindow(primary, command);
            }

            // Multi-monitor setups get an extra taskbar per additional display.
            // FindWindow returns only the first, so this covers a second screen
            // but not a third — see the multi-monitor note in README.
            var secondary = NativeMethods.FindWindow("Shell_SecondaryTrayWnd", null);
            if (secondary != IntPtr.Zero)
            {
                NativeMethods.ShowWindow(secondary, command);
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not {(visible ? "restore" : "hide")} the taskbar: {ex.Message}");
        }
    }

    // -----------------------------------------------------------------------
    // Win32 interop
    // -----------------------------------------------------------------------

    private static class NativeMethods
    {
        public const int WH_KEYBOARD_LL = 13;
        public const int WM_KEYDOWN = 0x0100;
        public const int WM_SYSKEYDOWN = 0x0104;
        public const int WM_KEYUP = 0x0101;
        public const int WM_SYSKEYUP = 0x0105;
        public const uint LLKHF_ALTDOWN = 0x20;

        public const int VK_SHIFT = 0x10;
        public const int VK_CONTROL = 0x11;
        public const int VK_MENU = 0x12; // Alt

        public const string PoliciesSystemKey = @"Software\Microsoft\Windows\CurrentVersion\Policies\System";
        public const string DisableTaskMgrValue = "DisableTaskMgr";

        /// <summary>Non-zero return from a hook proc means "swallow this key".</summary>
        public static readonly IntPtr Suppress = new(1);

        public delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

        /// <summary>
        /// The payload Windows hands to a low-level keyboard hook. Field order
        /// and types must match the Win32 struct exactly or the marshaller reads
        /// garbage.
        /// </summary>
        [StructLayout(LayoutKind.Sequential)]
        public struct KBDLLHOOKSTRUCT
        {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr SetWindowsHookEx(
            int idHook,
            LowLevelKeyboardProc lpfn,
            IntPtr hMod,
            uint dwThreadId);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr GetModuleHandle(string lpModuleName);

        public const int SW_HIDE = 0;
        public const int SW_SHOW = 5;

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr FindWindow(string? lpClassName, string? lpWindowName);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        public const uint WM_TIMER = 0x0113;
        public const uint WM_QUIT = 0x0012;
        public const uint PM_NOREMOVE = 0x0000;

        [StructLayout(LayoutKind.Sequential)]
        public struct MSG
        {
            public IntPtr hwnd;
            public uint message;
            public IntPtr wParam;
            public IntPtr lParam;
            public uint time;
            public int ptX;
            public int ptY;
        }

        [DllImport("user32.dll")]
        public static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool PeekMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax, uint wRemoveMsg);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool TranslateMessage(ref MSG lpMsg);

        [DllImport("user32.dll")]
        public static extern IntPtr DispatchMessage(ref MSG lpMsg);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool PostThreadMessage(uint idThread, uint msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern IntPtr SetTimer(IntPtr hWnd, IntPtr nIDEvent, uint uElapse, IntPtr lpTimerFunc);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool KillTimer(IntPtr hWnd, IntPtr uIDEvent);

        [DllImport("kernel32.dll")]
        public static extern uint GetCurrentThreadId();

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);

        /// <summary>
        /// True if the key is currently held. The high-order bit of
        /// GetAsyncKeyState's return value is the "currently down" flag; the low
        /// bit means "was pressed since last call", which is not what we want.
        /// </summary>
        public static bool IsKeyDown(int virtualKey) => (GetAsyncKeyState(virtualKey) & 0x8000) != 0;
    }
}

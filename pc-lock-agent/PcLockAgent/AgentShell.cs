namespace PcLockAgent;

/// <summary>
/// Owns the agent's services and screens, and holds the one piece of state that
/// matters: whether this station is locked.
/// </summary>
/// <remarks>
/// An <see cref="ApplicationContext"/> rather than a main form, because the
/// agent outlives any single window — the lock screen is hidden for the whole of
/// a paid session, and with <c>Application.Run(form)</c> that would either end
/// the process or make one form responsible for owning the other. Keeping the
/// services here also stops <see cref="LockedScreenForm"/> from turning into a
/// god object as SessionManager arrives in step 5.
/// <para>
/// No <c>MainForm</c> is set on purpose: the process exits only when
/// <see cref="ExitThread"/> is called explicitly.
/// </para>
/// </remarks>
internal sealed class AgentShell : ApplicationContext
{
    private readonly AgentConfig _config;
    private readonly SystemLockService _lockService;
    private readonly MqttService _mqttService;
    private readonly SessionManager _session;
    private readonly HeartbeatReporter _heartbeat;

    /// <summary>Hardware, launcher accounts and downloads, for the dashboard.</summary>
    private readonly PcReport _pcReport;
    private readonly LockedScreenForm _lockedScreen;
    private readonly GameMenuForm _gameMenu;
    private readonly WarningOverlayForm _warningOverlay;
    private readonly ReturnToGamePromptForm _returnToGamePrompt;
    private readonly ScreenBlanker _screenBlanker;
    private readonly UnlockQrProvider _unlockQr;
    private readonly PlayRequestClient _playRequests;
    private readonly DiscoveryReport _discoveryReport;
    private PayNowForm? _payNow;
    private EndSessionForm? _endSession;
    private AddTimeForm? _addTime;
    private volatile string _homeNote = "";
    private volatile string _closeNote = "";
    private volatile string _barNote = "";
    private volatile string _gameFocusNote = "";
    private readonly LaunchFocus _launchFocus = new();
    private readonly System.Windows.Forms.Timer _foregroundWatchTimer;
    private readonly System.Windows.Forms.Timer _brokerCheckTimer;

    // The website's kiosk page over the lock screen and the game menu, when
    // "webKiosk" is on. Null otherwise, and every use below allows for that.
    private readonly WebKiosk? _webLock;
    private readonly WebKiosk? _webMenu;
    private readonly System.Windows.Forms.Timer? _kioskStateTimer;
    private readonly Dictionary<string, string?> _kioskIcons = new(StringComparer.Ordinal);
    private bool _brokerConnected;
    private long _sessionGeneration;
    private string? _scanUrl;
    private string? _kioskMediaSignature;

    /// <summary>When tiles without a picture were last looked at again.</summary>
    private DateTime _kioskMediaRetryUtc = DateTime.MinValue;
    private readonly PcSettings? _pcSettings;
    private DateTimeOffset? _sessionStartedUtc;

    private bool _exiting;
    private bool _askingExitCode;
    private bool _settling;

    /// <summary>
    /// The café's staff exit code, as a hash. Starts as whatever this PC was
    /// started with and follows the dashboard from then on, so a new code
    /// arrives within one check rather than at the next restart.
    /// </summary>
    private string? _exitPasswordHash;

    public AgentShell(AgentConfig config)
    {
        _config = config;
        _exitPasswordHash = config.ExitPasswordHash;
        _lockService = new SystemLockService(AgentSettings.AllowDevExit, config.HasExitPassword);
        // Where the website last said to connect, if it has ever said, before
        // what this PC was enrolled with: after a move between brokers the
        // enrolled one may no longer exist.
        _mqttService = new MqttService(config, BrokerSettings.LoadCached() ?? config.Mqtt);
        _session = new SessionManager();
        _heartbeat = new HeartbeatReporter(config);
        _lockedScreen = new LockedScreenForm(config);
        _gameMenu = new GameMenuForm(config);
        _warningOverlay = new WarningOverlayForm();
        _returnToGamePrompt = new ReturnToGamePromptForm();
        _screenBlanker = new ScreenBlanker();

        _foregroundWatchTimer = new System.Windows.Forms.Timer { Interval = 1500 };
        _foregroundWatchTimer.Tick += (_, _) => CheckGameForeground();

        // Ten minutes: a change of broker reaches every PC well inside the
        // time it takes to walk round the room, and it is one small request.
        _brokerCheckTimer = new System.Windows.Forms.Timer { Interval = 10 * 60 * 1000 };
        _brokerCheckTimer.Tick += (_, _) =>
        {
            _ = CheckBrokerAsync();

            // Accounts and downloads, every couple of minutes, in use or not:
            // reading a few small files does not touch anybody's game.
            _pcReport?.SendIfDue();
        };

        _session.SessionExpired += (_, _) => OnSessionExpired();
        _session.WarningDue += (_, secondsRemaining) => ShowSessionWarning(secondsRemaining);
        _session.Remaining += (_, remaining) => _gameMenu.UpdateRemaining(remaining);

        // Guarded for the same reason as the warning itself: the banner never
        // takes focus, so hiding it almost never costs the game anything, and
        // grabbing the foreground "just in case" is what minimised it.
        _warningOverlay.Hidden += (_, _) => RestoreGameOnlyIfItLostFocus();

        // The point of putting a button on the warning: a customer who is told
        // their time is nearly up, mid-match, will not leave the chair to do
        // anything about it. From here they do not have to.
        _warningOverlay.AddTimeRequested += (_, _) => OpenAddTime();

        _returnToGamePrompt.ReturnClicked += (_, _) => OnReturnToGameClicked();

        _lockService.DevExitRequested += (_, _) => Shutdown();
        _lockService.PasswordExitRequested += (_, _) => AskForExitPassword();
        _lockService.WinHomePressed += (_, _) => {
            if (_session.IsActive) _homeNote = " · Win+D received";
        };
        _lockService.GameClosePassed += (_, _) => {
            if (_session.IsActive) _closeNote = " · Alt+F4 passed";
        };
        _lockService.HomeRequested += (_, _) => GoHome();
        _lockService.DevPassthroughToggleRequested += (_, _) => ToggleDevPassthrough();
        _lockService.DevSimulateUnlockRequested += (_, _) => SimulateUnlock();
        _lockService.DevSimulateShortSessionRequested += (_, _) => SimulateShortSession();
        _lockService.DevSimulateLockRequested += (_, _) => SimulateLock();

        // Codes are fetched only while the station is locked. One left on
        // screen during somebody's paid session would sell time on a machine
        // already in use.
        _unlockQr = new UnlockQrProvider(config);
        _unlockQr.CodeChanged += (_, image) => _lockedScreen.SetScanCode(image);

        _lockedScreen.DevChordPressed += OnDevChordPressed;
        _gameMenu.DevChordPressed += OnDevChordPressed;

        _playRequests = new PlayRequestClient(config);

        // Suggestions for the owner, never for the menu. Reported from the lock
        // screen because that is when the machine is idle.
        _discoveryReport = new DiscoveryReport(config, _playRequests);
        _pcReport = new PcReport(config, _playRequests);
        _lockedScreen.PayNowRequested += (_, _) => OpenPayNow();
        _lockedScreen.RestartRequested += (_, _) => AskToRestart();
        _lockedScreen.ShutDownRequested += (_, _) => AskToShutDown();
        _gameMenu.EndSessionRequested += (_, _) => AskToEndSession();
        _gameMenu.AddTimeRequested += (_, _) => OpenAddTime();

        _mqttService.UnlockRequested += OnUnlockRequested;
        _mqttService.LockRequested += (_, _) => ApplyLocked();
        _mqttService.WarnRequested += OnWarnRequested;
        _mqttService.RestartRequested += (_, _) => RestartForUpdate();
        _mqttService.PowerRequested += (_, power) => OnPowerRequested(power);
        _mqttService.TimeChangeRequested += (_, change) => OnTimeChangeRequested(change);
        _mqttService.ScanRequested += (_, _) => _discoveryReport.ReportNow();
        _mqttService.WakeRequested += (_, mac) => WakeOnLan.Send(mac);
        _mqttService.ManageRequested += (_, command) => OnManageRequested(command);
        // Replaced below when the web kiosk is on.
        _heartbeat.KioskNote = () => "old screen: the web kiosk is switched off on this PC";
        _heartbeat.SecondsLeft = () =>
            _session.IsActive && !_session.OpenEnded ? (int)Math.Max(0, _session.TimeRemaining.TotalSeconds) : null;
        _mqttService.ConnectionChanged += (_, connected) =>
        {
            _brokerConnected = connected;
            _lockedScreen.SetConnectionState(connected);
            PushKioskState();
        };

        if (config.WebKiosk)
        {
            _webLock = new WebKiosk(_lockedScreen, config, "lock screen");
            _webMenu = new WebKiosk(_gameMenu, config, "game menu");
            _webLock.Requested += OnKioskRequest;
            _heartbeat.KioskNote = () =>
            {
                var menu = _webMenu.Status;
                var screens = menu.StartsWith("old screen", StringComparison.Ordinal)
                    ? $"{menu} (menu) · Lock: {_webLock.Status}"
                    : $"{_webLock.Status} · Menu: {menu}";
                return $"{screens} · {SingleInstance.ProcessSummary()}{_gameFocusNote}{_barNote}{_homeNote}{_closeNote}";
            };
            _webMenu.Requested += OnKioskRequest;

            // Read now, before any customer can change anything: this is the
            // café's own setup, put back after every session.
            _pcSettings = new PcSettings();

            _gameMenu.ClearLayeringOnRestore = true;
            _gameMenu.UseWebTaskbar();
            _gameMenu.PlayingOverlayChanged += (_, hidden) =>
            {
                _webMenu.SetSuppressed(hidden);

                // No windows are listed while a game covers the menu. Sent at
                // once when it comes back, or the taskbar says "Starting" about
                // a game that is running until the next five-second update.
                if (!hidden) PushKioskState();
            };

            // The page draws its own code from the address.
            _unlockQr.UrlChanged += (_, url) =>
            {
                _scanUrl = url;
                PushKioskState();
            };

            // The clocks on the page run on their own between these; this keeps
            // them honest and picks up anything without an event of its own.
            _kioskStateTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            _kioskStateTimer.Tick += (_, _) => PushKioskState();
        }

        _gameMenu.GameStarted += (_, _) =>
        {
            _lockService.SetGameRunning(true);

            // Lets a game that spans both monitors draw over the covers. They
            // stay visible underneath, so the desktop is still hidden.
            _screenBlanker.SetTopMost(false);
            _gameFocusNote = " · Waiting for game window";
            _launchFocus.Start(Environment.TickCount64);
            _foregroundWatchTimer.Start();
            PushKioskState();
        };
        _gameMenu.GameExited += (_, _) => OnGameExited();

        // An app is not a game, but the customer still needs a way to close it.
        // Alt+F4 is blocked unless something they launched is in front, and
        // without this the browser could only be closed with the mouse.
        _gameMenu.AppWindowsChanged += (_, _) =>
        {
            _lockService.SetGameRunning(_session.IsActive && (_gameMenu.IsGameRunning || _gameMenu.HasOpenAppWindows));
            PushKioskState();
        };
        _gameMenu.WindowChosen += (_, _) => _launchFocus.Cancel();
        _gameMenu.AppLaunched += (_, _) =>
        {
            _launchFocus.Cancel();
            _lockService.SetGameRunning(true);
        };

        // Services start only once a window handle exists: both the keyboard
        // hook and the MQTT client marshal their callbacks through the WinForms
        // SynchronizationContext, which is not installed until then.
        _lockedScreen.Shown += OnLockedScreenShown;

        // Application.Run displays MainForm itself, so the window appears inside
        // the message loop rather than before it starts.
        MainForm = _lockedScreen;
    }

    private void OnLockedScreenShown(object? sender, EventArgs e)
    {
        _lockedScreen.Shown -= OnLockedScreenShown;

        _lockService.Activate();
        _screenBlanker.Show();
        _mqttService.Start();
        _heartbeat.Start();

        _ = CheckBrokerAsync();
        _brokerCheckTimer.Start();

        // A session that was still running when the agent last stopped resumes
        // here, so a crash — or someone killing the agent hoping for a fresh
        // start — does not hand out free time.
        if (_session.TryResume())
        {
            AgentLog.Info($"Restoring in-progress session with {_session.TimeRemaining.TotalMinutes:0.#} minutes left.");
            // When it really began is not kept; the session clock restarts here.
            _sessionStartedUtc = DateTimeOffset.UtcNow;
            EnterUnlockedState(_session.SessionId);
        }
        else
        {
            // Starting the codes here as well as in ApplyLocked, because this is
            // the other way a station ends up locked and it is by far the more
            // common one: every boot, every watchdog restart, every reinstall.
            //
            // ApplyLocked runs on a lock command or a session expiring, so an
            // agent that started clean and was simply never told anything sat
            // there heartbeating happily and never once asked for a code. The
            // lock screen showed its no-code fallback and looked like the
            // feature had been removed.
            _unlockQr.Start();

            ReportState(locked: true, sessionId: null);

            // The PC was off when this one ran out, so nobody has said so.
            if (_session.ExpiredWhileAwayUtc is { } expired)
            {
                PendingSettlement.Save(AgentPaths.PendingSettlementFile, expired);
            }
        }

        // Also one that ended while offline, before a restart.
        _ = SettleEndedSessionAsync();

        PrepareLockScreenWindows();
        StartWebKiosk();
    }

    // -----------------------------------------------------------------------
    // Web kiosk
    // -----------------------------------------------------------------------

    private void StartWebKiosk()
    {
        if (_webLock is null || _webMenu is null)
        {
            return;
        }

        AgentLog.Info("Web kiosk is on: loading the kiosk page over the built-in screens.");

        // The menu has not been shown yet, and the page needs a window to live in.
        _ = _gameMenu.Handle;

        _webLock.Start();
        _webMenu.Start();
        _kioskStateTimer?.Start();
        PushKioskState();
    }

    /// <summary>Tells both kiosk pages what to draw. Safe from any thread.</summary>
    private void PushKioskState()
    {
        if (_webLock is null || _webMenu is null || _exiting)
        {
            return;
        }

        if (_lockedScreen.InvokeRequired)
        {
            _lockedScreen.BeginInvoke(new Action(PushKioskState));
            return;
        }

        var locked = !_session.IsActive || _lockedScreen.Visible;
        var played = _sessionStartedUtc is { } started && !locked
            ? (int)Math.Max(0, (DateTimeOffset.UtcNow - started).TotalSeconds)
            : (int?)null;

        _barNote = !locked && _gameMenu.TaskbarVisible ? " · Taskbar visible" : "";
        var menu = _gameMenu.MenuItems;
        var state = new KioskStateMessage
        {
            Locked = locked,
            Connected = _brokerConnected,
            SessionGeneration = _sessionGeneration,
            SecondsLeft = locked ? null : (int)_session.TimeRemaining.TotalSeconds,
            SecondsPlayed = played,
            OpenEnded = !locked && _session.OpenEnded,
            PayLater = !locked && _session.OpenEnded
                && (_session.SessionId?.StartsWith("guest-", StringComparison.Ordinal) ?? false),
            ScanUrl = locked ? _scanUrl : null,
            CanPayHere = true,
            RunningGame = !locked && _gameMenu.IsGameRunning ? _gameMenu.CurrentGameName : null,
            Windows = locked ? null : _gameMenu.OpenWindows
                .Select(window => new KioskWindowMessage
                {
                    Id = window.Handle.ToInt64().ToString(System.Globalization.CultureInfo.InvariantCulture),
                    Title = window.Title,
                    Process = window.ProcessName,
                    Game = _gameMenu.IsGameWindow(window),
                })
                .ToList(),
            Games = menu
                .Select(item => new KioskGameMessage
                {
                    Id = item.Name,
                    Name = item.Name,
                    Category = GameDiscovery.IsApp(item) ? "app" : "game",
                    Plays = LaunchStats.CountFor(item.Name),
                    SteamAppId = GameDiscovery.IsApp(item) ? null : GameArtwork.SteamAppIdFor(item),
                })
                .ToList(),
            Prices = _lockedScreen.PriceRows
                .Select(row => new KioskPriceMessage { Label = row.Label, Price = row.Price })
                .ToList(),
        };

        PushKioskMediaIfChanged(menu);
        _webLock.PostState(state);
        _webMenu.PostState(state);
    }

    /// <summary>
    /// Sends icons and covers when the set of menu items differs from the last
    /// one sent. They are tens of kilobytes each, so not every five seconds.
    /// </summary>
    private void PushKioskMediaIfChanged(IReadOnlyList<GameEntry> menu)
    {
        var signature = string.Join("\n", menu.Select(item => item.Name));

        // Same menu: look again only for tiles still missing a picture, every
        // few minutes. Steam fetches a game's art the first time its library
        // is opened, so a tile that had none at start-up often has some later.
        if (signature == _kioskMediaSignature)
        {
            if (DateTime.UtcNow - _kioskMediaRetryUtc < TimeSpan.FromMinutes(5))
            {
                return;
            }

            _kioskMediaRetryUtc = DateTime.UtcNow;
            var missing = _kioskIcons.Where(pair => pair.Value is null).Select(pair => pair.Key).ToList();
            if (missing.Count == 0)
            {
                return;
            }

            foreach (var key in missing)
            {
                _kioskIcons.Remove(key);
            }

            var before = missing.Count;
            var found = 0;
            foreach (var item in menu)
            {
                if (missing.Contains("icon:" + item.Name) && KioskPicture(item, cover: false) is not null) found++;
                if (missing.Contains("cover:" + item.Name) && KioskPicture(item, cover: true) is not null) found++;
            }

            if (found == 0)
            {
                return;
            }

            AgentLog.Info($"Web kiosk: found {found} of {before} missing pictures on a second look.");
        }

        _kioskMediaSignature = signature;
        _kioskMediaRetryUtc = DateTime.UtcNow;

        var media = new KioskMediaMessage();
        foreach (var item in menu)
        {
            if (KioskPicture(item, cover: false) is { } icon)
            {
                media.Icons[item.Name] = icon;
            }

            if (!GameDiscovery.IsApp(item) && KioskPicture(item, cover: true) is { } cover)
            {
                media.Covers[item.Name] = cover;
            }
        }

        AgentLog.Info($"Web kiosk: sending {media.Icons.Count} icons and {media.Covers.Count} covers.");
        _webLock!.PostMedia(media);
        _webMenu!.PostMedia(media);
    }

    /// <summary>
    /// A menu item's icon (at most 160 across) or Steam cover (300 tall), as a
    /// data: address. Worked out once per item and kind.
    /// </summary>
    private string? KioskPicture(GameEntry item, bool cover)
    {
        var key = (cover ? "cover:" : "icon:") + item.Name;
        if (_kioskIcons.TryGetValue(key, out var cached))
        {
            return cached;
        }

        string? dataUrl = null;

        try
        {
            using var image = cover ? GameArtwork.TryLoadSteamPortrait(item) : GameMenuForm.LoadIconFor(item);
            if (image is not null)
            {
                var scale = cover
                    ? Math.Min(1.0, 300.0 / image.Height)
                    : Math.Min(1.0, 160.0 / Math.Max(image.Width, image.Height));
                var size = new Size(
                    Math.Max(1, (int)(image.Width * scale)),
                    Math.Max(1, (int)(image.Height * scale)));

                // Drawn with bicubic smoothing: the plain Bitmap(image, size)
                // copy is nearest-neighbour, which turns a 256 px icon into a
                // jagged 160 px one.
                using var small = new Bitmap(size.Width, size.Height);
                using (var graphics = Graphics.FromImage(small))
                {
                    graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    graphics.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                    graphics.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.HighQuality;
                    graphics.CompositingQuality = System.Drawing.Drawing2D.CompositingQuality.HighQuality;
                    graphics.Clear(Color.Transparent);
                    graphics.DrawImage(image, new Rectangle(Point.Empty, size));
                }

                using var stream = new MemoryStream();

                // Covers are photos: JPEG is a fraction of the size. Icons keep
                // their see-through edges as PNG.
                if (cover)
                {
                    small.Save(stream, System.Drawing.Imaging.ImageFormat.Jpeg);
                    dataUrl = "data:image/jpeg;base64," + Convert.ToBase64String(stream.ToArray());
                }
                else
                {
                    small.Save(stream, System.Drawing.Imaging.ImageFormat.Png);
                    dataUrl = "data:image/png;base64," + Convert.ToBase64String(stream.ToArray());
                }
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Web kiosk: no {(cover ? "cover" : "icon")} for '{item.Name}': {ex.Message}");
        }

        _kioskIcons[key] = dataUrl;
        return dataUrl;
    }

    /// <summary>
    /// Acts on a button pressed on the kiosk page, if that button makes sense
    /// right now. The same rules as the built-in screens: paying and powering
    /// off belong to the lock screen, games and time to a running session.
    /// </summary>
    private void OnKioskRequest(object? sender, KioskRequest request)
    {
        if (_exiting)
        {
            return;
        }

        var locked = _lockedScreen.Visible;
        var inSession = !locked && _session.IsActive;

        switch (request.Type)
        {
            case "refreshKiosk" when locked && !_session.IsActive && _brokerConnected
                && !_gameMenu.IsGameRunning && _payNow?.Visible != true && _lockedScreen.Enabled
                && !Application.OpenForms.Cast<Form>().Any(form => form.Modal && form.Visible):
                (sender as WebKiosk)?.RefreshPage();
                break;

            case "payNow" when locked:
                OpenPayNow();
                break;

            case "restart" when locked:
                AskToRestart();
                break;

            case "shutDown" when locked:
                AskToShutDown();
                break;

            case "addTime" when inSession:
                OpenAddTime();
                break;

            case "endSessionConfirmed" when inSession && sender == _webMenu
                && _webMenu is { IsShowing: true } && request.Value == _sessionGeneration:
                // The current player already confirmed in the web dialog.
                // ApplyLocked handles settlement and stops the session immediately.
                ApplyLocked();
                break;

            case "endSession" when inSession && sender == _webMenu:
                // Cached pages predating the bridge capability sent this only
                // after confirmation. The built-in menu still calls AskToEndSession.
                if (_webMenu is not { IsShowing: true }) break;
                if (request.Flag == false) AskToEndSession();
                else ApplyLocked();
                break;

            case "launch" when inSession && sender == _webMenu && _webMenu is { IsShowing: true }
                && !string.IsNullOrWhiteSpace(request.Id):
                var error = _gameMenu.LaunchByName(request.Id!);
                if (error is not null)
                {
                    _webMenu?.PostMessage(new { type = "launchError", message = error });
                }
                break;

            // The page's taskbar. The handle must be one the agent listed,
            // which the strip checks, so the page cannot reach any other window.
            case "switchWindow" or "closeWindow" when inSession
                && long.TryParse(request.Id, System.Globalization.NumberStyles.Integer,
                    System.Globalization.CultureInfo.InvariantCulture, out var handle):
                var done = request.Type == "switchWindow" ? _gameMenu.ActivateWindow(handle) : _gameMenu.CloseWindow(handle);
                if (!done) AgentLog.Info($"Web kiosk: '{request.Type}' found no such window.");
                PushKioskState();
                break;

            case "returnToGame" when inSession && _gameMenu.IsGameRunning:
                OnReturnToGameClicked();
                break;

            // Settings: only during a session, and answered with what the PC
            // is really set to now, so the page never shows a value that did
            // not take.
            case "getSettings" when inSession && _pcSettings is not null:
                (sender as WebKiosk)?.PostMessage(_pcSettings.Read());
                break;

            case "setOutput" or "setVolume" or "setMute" or "setMouseSpeed" or "setPointerPrecision"
                or "setMicVolume" or "setMicMute" or "setBrightness" or "setNightLight"
                or "setSwapButtons" or "setDoubleClick" or "setScrollLines"
                when inSession && _pcSettings is not null:
                _pcSettings.Apply(request);
                (sender as WebKiosk)?.PostMessage(_pcSettings.Read());
                break;

            default:
                AgentLog.Info($"Web kiosk: ignored '{request.Type}' ({(locked ? "locked" : "in session")}).");
                break;
        }
    }

    // -----------------------------------------------------------------------
    // Session state
    // -----------------------------------------------------------------------

    private void OnUnlockRequested(object? sender, UnlockEventArgs e)
    {
        // No duration means no countdown, and no countdown means nothing will
        // ever re-lock this station. SessionManager already refuses to guess a
        // limit — unlocking anyway turned that refusal into a PC that stays
        // open until a human notices, which is the exact discretion this agent
        // exists to remove. Staying locked is the safe failure: staff can see
        // the station is still locked and send another unlock.
        if (e.DurationSeconds <= 0)
        {
            AgentLog.Error(
                $"Refusing to unlock for session '{e.SessionId ?? "(none)"}': the command carried no " +
                "duration_seconds, so nothing would re-lock this station. Staying locked. " +
                "The backend must always send duration_seconds.");
            return;
        }

        // An unlock for the session already running is not a new session. The
        // routine sweep re-states one every time it runs, and starting the
        // countdown again would reset the customer's remaining time and yank
        // their game to the kiosk.
        //
        // It is also how more time arrives. When the owner adds an hour on the
        // dashboard, or approves a request from this PC, the booking grows and
        // the next command carries a larger remaining - and this branch used to
        // throw it away, so the machine locked at the original hour while the
        // books said two. The session is never restarted here; only the
        // deadline moves, and only ever outwards.
        if (
            !string.IsNullOrWhiteSpace(e.SessionId)
            && string.Equals(_session.SessionId, e.SessionId, StringComparison.Ordinal)
            && _session.IsActive)
        {
            var gained = _session.ExtendTo(e.DurationSeconds);

            if (gained is { } added)
            {
                _gameMenu.UpdateRemaining(_session.TimeRemaining);
                _addTime?.CloseQuietly();
                ShowTimeAddedCard(added);
            }
            else
            {
                AgentLog.Info(
                    $"Ignoring unlock for session '{e.SessionId}': already running " +
                    $"with {_session.TimeRemaining.TotalSeconds:0}s left.");
            }

            return;
        }

        AgentLog.Info($"Unlocking station (duration {e.DurationSeconds}s, session {e.SessionId ?? "(none)"}).");

        // A new customer, so the browser forgets the last one. Done here rather
        // than at agent start: the agent runs for days, and it is between
        // customers that a browser needs clearing.
        BrowserAccess.ClearProfile();

        _sessionGeneration++;
        _session.Start(e.DurationSeconds, e.SessionId, e.OpenEnded);
        _sessionStartedUtc = DateTimeOffset.UtcNow;
        _gameMenu.SetOpenEnded(e.OpenEnded);
        EnterUnlockedState(e.SessionId);
    }

    private void EnterUnlockedState(string? sessionId)
    {
        // Whatever opened this station, the Pay Now window is finished with.
        // It closes on the unlock rather than on its own poll seeing an
        // approval, so that staff unlocking from the dashboard clears it too —
        // and so there is only ever one path from "approved" to "playing".
        _payNow?.CloseAfterUnlock();
        _endSession?.Hide();

        // Stops asking, and clears whatever was drawn. Both matter: a code left
        // on a machine somebody has just paid for is one another customer could
        // scan to buy time on a PC already in use.
        _unlockQr.Stop();
        _lockService.SetSessionActive(true);

        // Menu up before the lock screen goes down. The other order leaves a
        // frame or two with neither on screen, which shows the desktop.
        _gameMenu.ShowMenu();
        _gameMenu.SetOpenEnded(_session.OpenEnded);
        _gameMenu.UpdateRemaining(_session.TimeRemaining);
        _lockedScreen.Hide();

        ReportState(locked: false, sessionId: sessionId);
        PushKioskState();
    }

    /// <summary>
    /// Opens the buy-time flow over the lock screen.
    /// </summary>
    /// <remarks>
    /// Built on first use and kept afterwards. Most stations never see it — the
    /// counter and the phone QR are still the common routes — and a form this
    /// size is not worth holding open on every machine for the ones that do not.
    /// </remarks>
    private void OpenPayNow()
    {
        _ = EnsurePayNow().StartAsync();
    }

    private PayNowForm EnsurePayNow()
    {
        if (_payNow is null || _payNow.IsDisposed)
        {
            _payNow = new PayNowForm(_config, _playRequests);
            _payNow.Dismissed += (_, _) =>
            {
                // Back to the lock screen, and back on top of it: the lock
                // screen is TopMost, and closing a window over it must not
                // leave the desktop reachable underneath.
                _lockedScreen.ShowLocked(reassertTopMost: !_lockService.Passthrough);
            };
        }

        return _payNow;
    }

    /// <summary>
    /// Builds the Pay Now window while nobody is waiting for it.
    /// </summary>
    /// <remarks>
    /// It is the biggest window in the app, and building it on the first tap
    /// was a pause on the one button a paying customer presses - long enough
    /// that people tapped again. Built once the lock screen is up and the
    /// machine has nothing else to do, so the tap only has to show it.
    /// </remarks>
    private void PrepareLockScreenWindows()
    {
        void OnIdle(object? sender, EventArgs e)
        {
            Application.Idle -= OnIdle;

            if (_exiting)
            {
                return;
            }

            try
            {
                // The handle is what costs: asking for it builds the window
                // without putting it on screen.
                _ = EnsurePayNow().Handle;
            }
            catch (Exception ex)
            {
                // Only a head start. The tap builds it as before if this fails.
                AgentLog.Warn($"Could not prepare the Pay Now window early: {ex.Message}");
            }
        }

        Application.Idle += OnIdle;
    }

    /// <summary>
    /// Restarts this PC because the dashboard asked, if that is safe.
    /// </summary>
    /// <remarks>
    /// How a new version actually lands. The updater runs as SYSTEM at startup
    /// and refuses to replace a running agent - correctly, since that would
    /// pull the lock out from under whoever is sitting there - so on a machine
    /// that is signed in all day it never gets its chance, and a fix can sit
    /// published for weeks. A restart gives it one: the PC comes back up, the
    /// agent is not running yet, and the update goes in before anyone logs in.
    /// <para>
    /// Refused outright while a session is running. The owner's dashboard
    /// already hides the button for a machine in use, but that is a screen
    /// reading a heartbeat up to thirty seconds old, and the customer who sat
    /// down in those thirty seconds has paid for the hour this would end. The
    /// machine itself is the only thing that knows for certain.
    /// </para>
    /// </remarks>
    /// <summary>
    /// Restart or shut down, as the dashboard asked - only while nobody is on
    /// this PC. The dashboard checks too, but this is the part that knows.
    /// </summary>
    private void OnPowerRequested(string power)
    {
        if (_session.IsActive || !_lockedScreen.Visible)
        {
            AgentLog.Warn($"Refusing to {power}: somebody may be using this PC. Lock it first.");
            return;
        }

        if (power == "shutdown")
        {
            PowerControl.ShutDown();
        }
        else
        {
            PowerControl.Restart();
        }
    }

    /// <summary>
    /// Time added or taken off by staff on the dashboard. Only for the session
    /// it was meant for: a change that arrives after that session ended must
    /// not land on the next customer's.
    /// </summary>
    private void OnTimeChangeRequested(TimeChange change)
    {
        if (!_session.IsActive
            || string.IsNullOrWhiteSpace(change.SessionId)
            || !string.Equals(_session.SessionId, change.SessionId, StringComparison.Ordinal))
        {
            AgentLog.Warn($"Ignoring a time change for session '{change.SessionId ?? "(none)"}': it is not the one running.");
            return;
        }

        var left = _session.AdjustBy(change.Seconds);
        if (left is null)
        {
            return;
        }

        if (left == TimeSpan.Zero)
        {
            ApplyLocked();
            return;
        }

        _gameMenu.UpdateRemaining(_session.TimeRemaining);
        if (change.Seconds > 0)
        {
            ShowTimeAddedCard(TimeSpan.FromSeconds(change.Seconds));
        }

        PushKioskState();
        ReportState(locked: false, sessionId: _session.SessionId);
    }

    /// <summary>
    /// The benchmark and Windows sign-out from the dashboard. Both only while
    /// the PC is locked: one loads every core for two seconds, the other
    /// closes every program.
    /// </summary>
    private void OnManageRequested(StationCommand command)
    {
        if (_session.IsActive || !_lockedScreen.Visible)
        {
            AgentLog.Warn($"Refusing '{command.Action}': somebody may be using this PC. Lock it first.");
            return;
        }

        switch (command.Action?.Trim().ToLowerInvariant())
        {
            case "benchmark":
                _pcReport.SendBenchmark();
                break;

            case "logout":
                PowerControl.LogOff();
                break;
        }
    }

    private void RestartForUpdate()
    {
        if (_session.IsActive)
        {
            AgentLog.Warn(
                $"Refusing the restart: a session is running with " +
                $"{_session.TimeRemaining.TotalMinutes:0} min left.");
            return;
        }

        if (!_lockedScreen.Visible)
        {
            AgentLog.Warn("Refusing the restart: this PC is not locked, so somebody may be at it.");
            return;
        }

        AgentLog.Info("Restarting for an update, as the dashboard asked.");

        // Before the restart, not after: on the way back up this machine signs
        // in automatically and this agent is running again within seconds,
        // which is precisely what makes the updater stand down. The note is how
        // it knows this one was asked for.
        UpdateRequest.Leave();

        PowerControl.Restart();
    }

    /// <summary>
    /// Opens the buy-more-time flow over the game menu.
    /// </summary>
    /// <remarks>
    /// Built on first use and kept, like the lock screen's own version. Nothing
    /// it does touches the countdown - it asks, and the extra time arrives the
    /// same way every other change to a session does.
    /// </remarks>
    private void OpenAddTime()
    {
        if (_addTime is null || _addTime.IsDisposed)
        {
            _addTime = new AddTimeForm(_playRequests);
            _addTime.Dismissed += (_, _) =>
            {
                // Back to whatever they were doing. Now that this can be opened
                // from the time warning, that is usually a game in progress -
                // and dragging the kiosk over somebody's match because they
                // closed a dialog would be worse than the walk to the counter
                // this was built to save them.
                if (_gameMenu.IsGameRunning && _gameMenu.TryRestoreGameForeground())
                {
                    return;
                }

                // Otherwise the menu, and on top of it: closing a window over a
                // TopMost kiosk must not leave the desktop reachable underneath.
                _gameMenu.Show();
                _gameMenu.BringToFront();
            };
        }

        _ = _addTime.StartAsync();
    }

    /// <summary>
    /// Asks the customer to confirm, then locks up.
    /// </summary>
    /// <remarks>
    /// The window settles the session itself so it can show what went back onto
    /// the customer's number, which is the whole reason for ending a session
    /// rather than walking away from one. Retry settlement on lock only if
    /// the native form could not reach the server.
    /// </remarks>
    private void AskToEndSession()
    {
        if (_endSession is null || _endSession.IsDisposed)
        {
            _endSession = new EndSessionForm(_playRequests);
            _endSession.SessionEnded += (_, _) => ApplyLocked(_endSession.SettlementCompleted);
            _endSession.KeptPlaying += (_, _) => _gameMenu.ShowMenu();
        }

        _endSession.AskToEnd();
    }

    private void OnSessionExpired()
    {
        ShowSessionWarning(0);
        ApplyLocked();
    }

    private void ApplyLocked(bool alreadySettled = false)
    {
        // Ends whatever is running first: the plan is explicit that time expiry
        // returns to the locked screen regardless of what the customer was
        // doing. Termination is asynchronous, so the lock screen still appears
        // immediately.
        // Unconditional. Applications the customer opened are closed in here
        // too, and an app is deliberately not "a running game" — guarding this
        // on IsGameRunning left a browser running behind the lock screen for
        // anyone who never started a game.
        _homeNote = _closeNote = _barNote = "";
        _gameFocusNote = "";
        _launchFocus.Cancel();
        _foregroundWatchTimer.Stop();
        _returnToGamePrompt.HidePrompt();
        _gameMenu.TerminateRunningGame();

        // Between customers, and now that the browser is actually closed the
        // delete can succeed. Doing it here as well as at unlock means the
        // previous customer's logins are gone the moment their time ends
        // rather than whenever the next one arrives.
        //
        // Off the UI thread: it waits for the browser to let go of its files,
        // and the lock screen two lines below must not wait for that. By the
        // time anyone unlocks this station again it is long finished.
        _ = Task.Run(BrowserAccess.ClearProfile);

        // Settled on every path into the lock, not just the customer pressing
        // End session. Time running out on a membership and staff locking the
        // station from the dashboard both end a sitting, and hours that are not
        // given back on those paths are hours a member paid for and lost.
        //
        // Not waited for: the machine locks now, not when the network answers.
        // The server deducts only from a subscription whose timer is still
        // running, so calling this twice for one sitting costs nothing.
        if (!alreadySettled)
        {
            // Null when this PC was already locked, and nothing has just ended.
            if (_sessionStartedUtc is not null)
            {
                PendingSettlement.Save(AgentPaths.PendingSettlementFile, DateTimeOffset.UtcNow);
            }

            // One still waiting is sent with the time it really ended. Saying
            // "now" as well would charge the member for the time in between.
            _ = PendingSettlement.Read(AgentPaths.PendingSettlementFile) is null
                ? _playRequests.EndSessionAsync()
                : SettleEndedSessionAsync();
        }

        _lockService.SetGameRunning(false);
        _screenBlanker.SetTopMost(!_lockService.Passthrough);

        // Safe to call whether or not a countdown is running — this path is also
        // reached by an explicit lock command part-way through a session.
        _session.Stop();
        _lockService.SetSessionActive(false);

        // Prime the lock view before exposing it, including on older cached pages.
        PushKioskState();
        _endSession?.Hide();
        _lockedScreen.ShowLocked(reassertTopMost: !_lockService.Passthrough);
        _gameMenu.Hide();
        _addTime?.CloseQuietly();

        // The screen is the only place the code is ever shown, so it starts and
        // stops with the screen rather than on a schedule of its own.
        _unlockQr.Start();

        // While the machine is idle. The scanners walk the registry and Steam's
        // library folders, which is not work to do behind somebody's game.
        _discoveryReport.ReportIfDue();
        _pcReport.SendIfDue();

        ReportState(locked: true, sessionId: null);
        _sessionStartedUtc = null;
        _pcSettings?.RestoreBaseline();
        PushKioskState();
    }

    /// <summary>
    /// Tells the website a session has ended, and keeps trying until it hears.
    /// </summary>
    /// <remarks>
    /// Safe while the next customer is playing: it says how long ago the
    /// session ended, and the website leaves alone anything started since.
    /// </remarks>
    private async Task SettleEndedSessionAsync()
    {
        if (_settling)
        {
            // The loop below reads the file afresh each time round.
            return;
        }

        _settling = true;
        try
        {
            for (var failures = 0; !_exiting;)
            {
                if (PendingSettlement.Read(AgentPaths.PendingSettlementFile) is not { } endedAt)
                {
                    return;
                }

                var ago = (DateTimeOffset.UtcNow - endedAt).TotalSeconds;
                if (await _playRequests.EndSessionAsync((int)Math.Clamp(ago, 0, int.MaxValue)) is not null)
                {
                    PendingSettlement.Clear(AgentPaths.PendingSettlementFile, endedAt);
                    if (failures > 0) AgentLog.Info($"Ended session reported after {failures} failed tries.");
                    failures = 0;
                    continue;
                }

                if (PendingSettlement.DelayAfter(++failures) is not { } delay)
                {
                    AgentLog.Warn("The ended session is still not reported. Trying again at the next lock or restart.");
                    return;
                }

                await Task.Delay(delay);
            }
        }
        finally
        {
            _settling = false;
        }
    }

    /// <summary>
    /// Announces the station's state on both channels.
    /// </summary>
    /// <remarks>
    /// MQTT reaches anything subscribed to the broker; the HTTP heartbeat is what
    /// the dashboard actually reads, since a serverless site cannot hold a
    /// subscription open. Both are best-effort — neither can stop a lock or
    /// unlock from happening.
    /// </remarks>
    private void ReportState(bool locked, string? sessionId)
    {
        _mqttService.ReportState(locked, sessionId);
        _heartbeat.ReportState(locked, sessionId);
    }

    private void OnGameExited()
    {
        PushKioskState();
        _gameFocusNote = "";
        _launchFocus.Cancel();
        _foregroundWatchTimer.Stop();
        _returnToGamePrompt.HidePrompt();

        _lockService.SetGameRunning(_session.IsActive && _gameMenu.HasOpenAppWindows);
        _screenBlanker.SetTopMost(!_lockService.Passthrough);

        // Back to the menu, never the desktop — unless the session ended while
        // the game was running, in which case the lock screen is already up and
        // must stay there.
        if (_lockedScreen.Visible)
        {
            return;
        }

        // The safety net for every version of this that got it wrong.
        //
        // ShowMenu takes the foreground. That is right when the customer is
        // looking at the desktop and needs the menu back, and wrong whenever
        // anything else is on screen — a launcher they are signing into, a
        // patcher, an installer, a crash dialog. Deciding a game "exited" while
        // its launcher is still up and then stealing focus is what put people
        // back at the game selection screen mid-launch.
        //
        // So the menu is made visible either way, and only takes focus when
        // there is nothing else to take it from.
        if (GameWindowFocus.IsDesktopForeground())
        {
            _gameMenu.ShowMenu();
            return;
        }

        AgentLog.Info(
            "Game reported as exited, but something else is on screen. Showing the menu " +
            "behind it rather than taking focus.");
        _gameMenu.EnsureDesktopCovered();
    }

    /// <summary>
    /// Shows a warning the backend asked for, independently of the local countdown.
    /// </summary>
    /// <remarks>
    /// The agent warns on its own schedule, so this is not required for normal
    /// operation — it exists so the backend can warn out-of-band (for example
    /// when staff need the customer to wrap up early).
    /// </remarks>
    private void OnWarnRequested(object? sender, int remainingSeconds)
    {
        AgentLog.Info($"Warn command received ({remainingSeconds}s remaining).");
        ShowSessionWarning(remainingSeconds);
    }

    /// <summary>
    /// Puts the "time remaining" banner on screen.
    /// </summary>
    /// <remarks>
    /// The restore below is guarded, and the guard is the whole fix for a game
    /// minimising itself every time the clock was shown.
    /// <para>
    /// Restoring the game used to run unconditionally. When the game was
    /// already in front — the normal case, because the banner cannot take focus
    /// — that meant calling AttachThreadInput, BringWindowToTop and
    /// SetForegroundWindow on a window that already had the foreground. To a
    /// fullscreen game that is a focus transition arriving out of nowhere, and
    /// the usual response is to minimise and restore. So the warning did not
    /// merely appear over the game: it threw the customer out of it, mid-match,
    /// once per warning and again seven seconds later when the banner hid.
    /// </para>
    /// <para>
    /// Nothing needs restoring when nothing was taken. The call stays for the
    /// case it was written for — the game genuinely having lost the foreground
    /// — and is now skipped in the case where it was doing the damage.
    /// </para>
    /// </remarks>
    /// <summary>
    /// Tells the customer their extra time has landed.
    /// </summary>
    /// <remarks>
    /// Worth saying out loud. Somebody who has paid for another hour and sees
    /// nothing change assumes it did not work, and the next thing they do is
    /// get up and ask - which is the walk to the counter this whole feature
    /// exists to save them.
    /// </remarks>
    private void ShowTimeAddedCard(TimeSpan added)
    {
        var minutes = (int)Math.Round(added.TotalMinutes);
        if (minutes <= 0)
        {
            return;
        }

        var headline = minutes % 60 == 0
            ? $"+{minutes / 60} HOUR{(minutes / 60 == 1 ? "" : "S")}"
            : $"+{minutes} MIN";

        _warningOverlay.ShowMessage(
            headline,
            $"Added to your time — {FormatRemaining(_session.TimeRemaining)} left",
            Palette.Cyan);

        RestoreGameOnlyIfItLostFocus();
    }

    private static string FormatRemaining(TimeSpan remaining)
    {
        var total = (int)Math.Round(remaining.TotalMinutes);
        if (total < 60)
        {
            return $"{total} min";
        }

        var hours = total / 60;
        var minutes = total % 60;
        return minutes == 0 ? $"{hours} hr" : $"{hours} hr {minutes} min";
    }

    private void ShowSessionWarning(int secondsRemaining)
    {
        _warningOverlay.ShowWarning(secondsRemaining);
        RestoreGameOnlyIfItLostFocus();
    }

    private void RestoreGameOnlyIfItLostFocus()
    {
        // Only from the bare desktop. With the menu or another window in front
        // the customer went there themselves - ordering food, buying time,
        // signing in to a launcher - and a time warning must not pull them out.
        if (!_gameMenu.IsGameRunning || _gameMenu.IsGameForeground() || !GameWindowFocus.IsDesktopForeground())
        {
            return;
        }

        _gameMenu.BeginInvoke(new Action(() =>
        {
            // Checked again inside the post: the game may have come back by
            // itself between the two, and this is the call that costs a match.
            if (_gameMenu.IsGameRunning && !_gameMenu.IsGameForeground() && GameWindowFocus.IsDesktopForeground())
            {
                _gameMenu.TryRestoreGameForeground();
            }
        }));
    }

    private void CheckGameForeground()
    {
        if (!_session.IsActive || _lockedScreen.Visible || !_gameMenu.IsGameRunning || _warningOverlay.Visible
            || _addTime is { Visible: true } || _endSession is { Visible: true } || Form.ActiveForm?.Modal == true)
        {
            _returnToGamePrompt.HidePrompt();
            return;
        }

        // The menu is deliberately over the game because the game has frozen.
        // "Return to game" is the one thing not worth offering there.
        if (_gameMenu.IsOfferingStuckGameExit)
        {
            _returnToGamePrompt.HidePrompt();
            return;
        }

        var foreground = _gameMenu.IsGameForeground();
        var now = Environment.TickCount64;
        if (_launchFocus.Pending(now))
        {
            var window = foreground ? IntPtr.Zero : _gameMenu.FindGameWindow();
            var safe = window != IntPtr.Zero && (_gameMenu.IsMenuForeground()
                || GameWindowFocus.IsDesktopForeground() || _gameMenu.IsLauncherForeground());
            if (_launchFocus.ShouldRaise(now, foreground, safe, window != IntPtr.Zero))
            {
                foreground = _gameMenu.RaiseGameWindow(window);
                AgentLog.Info($"Launch focus for '{_gameMenu.CurrentGameName}': {(foreground ? "confirmed" : "pending")}.");
            }
        }

        _gameFocusNote = foreground ? " · Game in foreground" :
            _launchFocus.Pending(now) ? " · Waiting for game focus" : " · Game in background";
        if (foreground)
        {
            // Step back out of the way. Without this the menu could be made
            // opaque to hide the desktop and then stay opaque over the game.
            _gameMenu.StepAsideForGame();
            _returnToGamePrompt.HidePrompt();
            return;
        }

        // The customer asked for the menu (Win+D) and it is in front. Leave it
        // there. Treating it like any other window would tuck the menu in
        // behind itself and drop it off the top, which looks like the
        // shortcut flickering.
        if (_gameMenu.IsMenuForeground())
        {
            ShowReturnPrompt(_gameMenu.CurrentGameName ?? "your game");
            return;
        }

        // Something other than the game is in front. The desktop gets covered
        // either way; what differs is how far the menu is raised.
        if (GameWindowFocus.IsDesktopForeground())
        {
            _gameMenu.EnsureDesktopCovered();
        }
        else
        {
            // Something else is in front - a launcher, a browser, a crash box.
            // It used to be left at that, and the desktop stayed on show all
            // around whatever it was: a customer watching Valorant start could
            // see their wallpaper, their icons, Chrome and Steam, on a machine
            // that is meant to be locked to games.
            //
            // Slotting in behind the window in use covers the desktop without
            // taking the screen from it, which is the part the earlier attempt
            // got wrong - it raised the menu over the launcher people had to
            // sign in to.
            _gameMenu.CoverDesktopBehind(GameWindowFocus.ForegroundWindow());
        }

        ShowReturnPrompt(_gameMenu.CurrentGameName ?? "your game");
    }

    /// <summary>
    /// The "Return to game" box, for the old built-in menu only.
    /// </summary>
    /// <remarks>
    /// The web kiosk has the game on its taskbar and on the game's tile, and
    /// the box sat on top of that taskbar.
    /// </remarks>
    private void ShowReturnPrompt(string gameName)
    {
        if (_webMenu is { IsShowing: true })
        {
            _returnToGamePrompt.HidePrompt();
            return;
        }

        _returnToGamePrompt.ShowForGame(gameName);
    }

    /// <summary>
    /// Win+D during a session: the menu comes up over whatever is running.
    /// </summary>
    /// <remarks>
    /// Nothing is closed. The game carries on behind the menu and is one tap
    /// away in the strip along the bottom, and from here the customer can open
    /// the browser, switch the sound output, or add time.
    /// <para>
    /// Ignored on the lock screen, which has nothing to go home to, and while
    /// one of the session windows is open over the menu, which would be hidden
    /// behind it.
    /// </para>
    /// </remarks>
    private void GoHome()
    {
        if (_exiting || _lockedScreen.Visible || !_session.IsActive)
        {
            return;
        }

        if (_addTime is { IsDisposed: false, Visible: true }
            || _endSession is { IsDisposed: false, Visible: true })
        {
            return;
        }

        AgentLog.Info(
            _gameMenu.IsGameRunning
                ? $"Customer pressed the home shortcut; showing the menu over {_gameMenu.CurrentGameName ?? "the game"}."
                : "Customer pressed the home shortcut; showing the menu.");

        // The time warning is left alone: hiding it hands the foreground back
        // to the game, which would undo this a moment later.
        _launchFocus.Cancel();

        // A full-screen game will not give up the screen to the menu while it
        // is in front, so it steps down first, as Windows' own Win+D does.
        // It keeps running and comes back from the strip or "Return to game".
        if (_gameMenu.IsGameForeground() && GameWindowFocus.MinimizeForeground())
        {
            AgentLog.Info("Minimised the game so the menu can come up.");
        }

        _gameMenu.ShowHome();
    }

    private void OnReturnToGameClicked()
    {
        if (!_gameMenu.TryRestoreGameForeground() && !_gameMenu.TryShowLauncher())
        {
            var gameName = _gameMenu.CurrentGameName ?? "your game";
            _gameMenu.ShowReturnToGameMenu(gameName);
        }

        _returnToGamePrompt.HidePrompt();
    }

    // -----------------------------------------------------------------------
    // Dev affordances
    // -----------------------------------------------------------------------

    /// <summary>
    /// Asks the website where to connect, and moves there if it has changed.
    /// </summary>
    private async Task CheckBrokerAsync()
    {
        var settings = await BrokerSettings.FetchAsync(_config).ConfigureAwait(true);
        if (settings is null || _exiting)
        {
            return;
        }

        if (settings.Mqtt is { } broker)
        {
            _mqttService.Reconfigure(broker);
        }

        if (settings.ExitCodeKnown
            && !string.Equals(settings.ExitPasswordHash, _exitPasswordHash, StringComparison.Ordinal))
        {
            _exitPasswordHash = settings.ExitPasswordHash;
            _lockService.SetPasswordExitAllowed(_exitPasswordHash is not null);

            if (_exitPasswordHash is null)
            {
                GameCatalogSync.ClearExitPasswordCache();
                AgentLog.Info("The café removed its staff exit code. Ctrl+Alt+Shift+Q now does nothing.");
            }
            else
            {
                GameCatalogSync.SaveExitPasswordCache(_exitPasswordHash);
                AgentLog.Info("The café's staff exit code changed. Using the new one.");
            }
        }
    }

    private void OnDevChordPressed(object? sender, DevChord chord)
    {
        switch (chord)
        {
            case DevChord.Exit:
                Shutdown();
                break;

            case DevChord.TogglePassthrough:
                ToggleDevPassthrough();
                break;

            case DevChord.SimulateUnlock:
                SimulateUnlock();
                break;

            case DevChord.SimulateShortSession:
                SimulateShortSession();
                break;

            case DevChord.SimulateLock:
                SimulateLock();
                break;
        }
    }

    /// <summary>
    /// Drives the same path an MQTT <c>unlock</c> would, without a broker.
    /// </summary>
    private void SimulateUnlock()
    {
        AgentLog.Info("Dev chord: simulating unlock.");
        OnUnlockRequested(this, new UnlockEventArgs(3600, "dev-simulated", false));
    }

    /// <summary>
    /// A 90-second session, long enough to watch the 1-minute warning fire and
    /// the station re-lock on its own without waiting out a real hour.
    /// </summary>
    private void SimulateShortSession()
    {
        AgentLog.Info("Dev chord: simulating a 90-second session.");
        OnUnlockRequested(this, new UnlockEventArgs(90, "dev-short", false));
    }

    private void SimulateLock()
    {
        AgentLog.Info("Dev chord: simulating lock.");
        ApplyLocked();
    }

    private void ToggleDevPassthrough()
    {
        var enabled = !_lockService.Passthrough;
        _lockService.SetPassthrough(enabled);

        // Dropping TopMost matters as much as unblocking keys: with it still
        // set, Alt+Tabbing to a terminal would just place it behind our window.
        _lockedScreen.TopMost = !enabled;
        _gameMenu.TopMost = !enabled;
        _screenBlanker.SetTopMost(!enabled);

        if (!enabled)
        {
            var front = _lockedScreen.Visible ? (Form)_lockedScreen : _gameMenu;
            front.BringToFront();
            front.Activate();
        }

        _lockedScreen.SetPassthroughIndicator(enabled);
    }

    /// <summary>
    /// Restart, on one confirmation and nothing else.
    /// </summary>
    /// <remarks>
    /// Open to anyone at the machine because a restart repairs itself: the PC
    /// comes back and the agent comes back with it through its startup task.
    /// </remarks>
    private void AskToRestart()
    {
        if (_exiting)
        {
            return;
        }

        if (ConfirmForm.Ask(_lockedScreen, _config.StationId, ConfirmForm.Action.Restart))
        {
            PowerControl.Restart();
        }
    }

    /// <summary>
    /// Shut down, on one confirmation and nothing else.
    /// </summary>
    /// <remarks>
    /// This used to ask for the staff password, and the café asked for it not
    /// to: closing up at night meant typing a password at every machine. A PC
    /// that has been shut down is still locked when it next starts, so nothing
    /// is given away - the cost of a stray press is somebody walking over to
    /// the power button.
    /// </remarks>
    private void AskToShutDown()
    {
        if (_exiting)
        {
            return;
        }

        if (ConfirmForm.Ask(_lockedScreen, _config.StationId, ConfirmForm.Action.ShutDown))
        {
            PowerControl.ShutDown();
        }
    }

    /// <summary>
    /// Asks for the exit password, and closes the agent if it is right.
    /// </summary>
    /// <remarks>
    /// The session is deliberately not stopped on the way out. Somebody exiting
    /// to fix a machine mid-session should not cost the customer the rest of the
    /// hour they paid for — the saved state is left alone, so restarting the
    /// agent resumes it.
    /// </remarks>
    private void AskForExitPassword()
    {
        if (_exiting || _askingExitCode || string.IsNullOrWhiteSpace(_exitPasswordHash))
        {
            return;
        }

        _askingExitCode = true;

        try
        {
            // Owned by whatever is in front, so it shows above it without
            // anything being lowered - lowering is what let the taskbar flash
            // up while the old password box was open.
            var front = _lockedScreen.Visible ? (Form)_lockedScreen : _gameMenu;

            using var prompt = new ExitCodeForm(_exitPasswordHash);
            prompt.ShowDialog(front);

            if (prompt.Accepted)
            {
                Shutdown();
                return;
            }

            if (!_exiting)
            {
                front.BringToFront();
                front.Activate();
            }
        }
        finally
        {
            _askingExitCode = false;
        }
    }

    private void Shutdown()
    {
        if (_exiting)
        {
            return;
        }

        _exiting = true;
        AgentLog.Info("Dev exit chord pressed. Shutting down.");

        // Left before anything is torn down: whoever did this wants the machine,
        // and the watchdog would otherwise hand it back to the lock inside a
        // minute.
        StaffExit.Leave();

        // Both forms refuse to close on their own; this is the only thing that
        // lifts that. Set before Close() or the shutdown below is cancelled.
        _gameMenu.AllowClose = true;
        _lockedScreen.AllowClose = true;

        _gameFocusNote = "";
        _launchFocus.Cancel();
        _foregroundWatchTimer.Stop();
        _brokerCheckTimer.Stop();
        _kioskStateTimer?.Stop();
        _returnToGamePrompt.HidePrompt();
        _gameMenu.TerminateRunningGame();

        // Not Stop(): that clears the saved state, and a session interrupted by
        // a restart should resume rather than be forfeited.
        _session.Dispose();
        _heartbeat.Dispose();

        // Releases the keyboard hook, restores the Task Manager policy and the
        // taskbar.
        _lockService.Dispose();

        // Fire-and-forget: the process is ending and the broker will notice the
        // dropped TCP connection regardless.
        _ = _mqttService.DisposeAsync().AsTask();

        _unlockQr.Dispose();
        _foregroundWatchTimer.Dispose();
        _brokerCheckTimer.Dispose();
        _screenBlanker.Dispose();
        _kioskStateTimer?.Dispose();
        _webLock?.Dispose();
        _webMenu?.Dispose();
        _warningOverlay.Close();
        _returnToGamePrompt.Close();
        _gameMenu.Close();
        _lockedScreen.Close();

        ExitThread();
    }
}

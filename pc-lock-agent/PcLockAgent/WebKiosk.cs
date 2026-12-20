using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PcLockAgent;

/// <summary>
/// The website's kiosk page (/kiosk), drawn over one of the agent's own screens.
/// </summary>
/// <remarks>
/// Only what the customer sees changes. The form underneath - the lock screen
/// or the game menu - keeps its window behaviour, its TopMost, its refusal to
/// close and everything the keyboard lock does. This control simply fills it.
/// <para>
/// It shows itself only once the page has actually loaded. Until then, or if
/// it ever fails (no internet at boot, the WebView2 runtime missing, the page
/// crashing), it stays hidden and the built-in screen underneath is what the
/// customer sees. So the web kiosk can make the screen look different, but it
/// can never be the reason a PC is open.
/// </para>
/// <para>
/// The page cannot act on its own. It sends requests ("launch this game",
/// "pay now") that the agent checks against its own state before doing
/// anything, exactly as if the matching built-in button had been pressed.
/// Messages are defined in src/lib/kioskBridge.ts on the website.
/// </para>
/// </remarks>
internal sealed class WebKiosk : IDisposable
{
    private static readonly TimeSpan RetryAfter = TimeSpan.FromSeconds(30);

    private readonly Form _host;
    private readonly AgentConfig _config;
    private readonly string _name;
    private readonly string? _origin;
    private readonly string? _kioskUrl;
    private readonly System.Windows.Forms.Timer _retryTimer;

    private readonly Label? _transition;
    private readonly System.Windows.Forms.Timer? _transitionTimer;
    private WebView2? _view;
    private bool _loaded;
    private bool _starting;
    private bool _disposed;
    private string? _lastStateJson;
    private string? _lastMediaJson;

    /// <summary>
    /// Which screen this is showing and, if the built-in one, why. Sent with
    /// the heartbeat so the dashboard can say why a PC shows the old screen.
    /// </summary>
    public string Status { get; private set; } = "starting";

    /// <summary>A request from the page. Raised on the UI thread.</summary>
    public event EventHandler<KioskRequest>? Requested;

    public WebKiosk(Form host, AgentConfig config, string name)
    {
        _host = host;
        _config = config;
        _name = name;

        if (Uri.TryCreate(config.Heartbeat.Url, UriKind.Absolute, out var heartbeat)
            && heartbeat.Scheme == Uri.UriSchemeHttps)
        {
            // The bare domain redirects to www, and the redirect used to be
            // refused as "somewhere else" - leaving a PC linked without www on
            // the old built-in screen for good. Go to www directly.
            var siteHost = heartbeat.Host;
            if (string.Equals(siteHost, "bookmygame.co.in", StringComparison.OrdinalIgnoreCase))
            {
                siteHost = "www." + siteHost;
            }

            _origin = $"https://{siteHost}" + (heartbeat.IsDefaultPort ? "" : $":{heartbeat.Port}");
            _kioskUrl = $"{_origin}/kiosk";
        }

        if (_kioskUrl is not null)
        {
            // Cover the native controls during startup and intentional reloads.
            // A bounded wait keeps offline payment and staff controls reachable.
            _transition = new Label
            {
                Dock = DockStyle.Fill,
                BackColor = Color.FromArgb(11, 11, 16),
                ForeColor = Color.FromArgb(218, 250, 64),
                Font = new Font("Segoe UI", 21, FontStyle.Bold | FontStyle.Italic),
                TextAlign = ContentAlignment.MiddleCenter,
                Text = "BOOKMYGAME   /   Loading…",
                TabStop = false,
            };
            _host.Controls.Add(_transition);
            _transitionTimer = new System.Windows.Forms.Timer { Interval = 10000 };
            _transitionTimer.Tick += (_, _) =>
            {
                HideTransition();
                if (!_loaded) Status = "old screen: waiting for the kiosk page";
            };
            _host.VisibleChanged += OnHostVisibilityChanged;
            ShowTransition();
        }

        _retryTimer = new System.Windows.Forms.Timer { Interval = (int)RetryAfter.TotalMilliseconds };
        _retryTimer.Tick += (_, _) =>
        {
            _retryTimer.Stop();
            _retryTimer.Interval = (int)RetryAfter.TotalMilliseconds;
            if (_disposed || _host.IsDisposed || _loaded) return;
            // A failed browser process cannot reliably navigate again. Rebuild
            // the control on the UI thread, outside WebView2 callbacks.
            _view?.Dispose();
            _view = null;
            Start();
        };
    }

    private void ShowTransition()
    {
        if (_transition is null || _disposed || _host.IsDisposed) return;
        if (_host is GameMenuForm menu) menu.SetNativeMenu(false);
        _transition.Visible = true;
        _transition.BringToFront();
        _transitionTimer?.Start();
    }

    private void HideTransition()
    {
        if (_disposed || _transition is null) return;
        _transitionTimer?.Stop();
        _transition.Visible = false;
        ApplySurface();
    }

    private void OnHostVisibilityChanged(object? sender, EventArgs e)
    {
        if (!_disposed && _host.Visible && _loaded && !_suppressed && _view is { IsDisposed: false })
        {
            _view.Visible = true;
            _view.BringToFront();
        }
    }

    /// <summary>
    /// Hides the page without unloading it, for while a game is in front and
    /// the menu under it has gone invisible. False shows it again if loaded.
    /// </summary>
    public void SetSuppressed(bool suppressed)
    {
        _suppressed = suppressed;
        ApplySurface();
    }

    private void ApplySurface()
    {
        if (_disposed || _host.IsDisposed) return;
        var surface = MenuSurface.For(_loaded, _suppressed);
        if (_host is GameMenuForm menu) menu.SetNativeMenu(surface.Native && _transitionTimer?.Enabled != true);
        if (_view is not { IsDisposed: false }) return;
        _view.Visible = surface.Web;
        if (surface.Web) _view.BringToFront();
    }

    private bool _suppressed;

    /// <summary>Whether the page is up and covering the built-in screen.</summary>
    public bool IsShowing => _loaded && _view is { Visible: true };

    /// <summary>
    /// Builds the control and starts loading the page. Call once the host
    /// form has a handle. Does nothing on a PC that is not enrolled.
    /// </summary>
    public async void Start()
    {
        if (_kioskUrl is null || _disposed || _starting || _view is not null)
        {
            if (_kioskUrl is null)
            {
                AgentLog.Warn($"Web kiosk ({_name}): this PC is not enrolled over https, so the built-in screen stays.");
                Status = "old screen: this PC is not linked over https";
            }

            return;
        }

        try
        {
            _starting = true;
            var dataFolder = Path.Combine(AgentPaths.DataFolder, "kiosk-webview");
            Directory.CreateDirectory(dataFolder);

            var environment = await CoreWebView2Environment.CreateAsync(null, dataFolder);
            if (_disposed || _host.IsDisposed) return;

            _view = new WebView2
            {
                Dock = DockStyle.Fill,
                Visible = false,
                DefaultBackgroundColor = Color.FromArgb(11, 11, 12),
            };

            _host.Controls.Add(_view);
            await _view.EnsureCoreWebView2Async(environment);
            if (_disposed || _host.IsDisposed) return;

            var core = _view.CoreWebView2;
            var settings = core.Settings;

            // Nothing that would let a customer step outside the page.
            settings.AreDevToolsEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsZoomControlEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.AreDefaultScriptDialogsEnabled = false;

            core.NavigationStarting += OnNavigationStarting;
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.NavigationCompleted += OnNavigationCompleted;
            core.WebMessageReceived += OnWebMessageReceived;
            core.ProcessFailed += OnProcessFailed;

            // Navigation can succeed while the page scripts never start.
            // Only the page handshake cancels this watchdog.
            _retryTimer.Start();
            core.Navigate(_kioskUrl);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            AgentLog.Warn(
                $"Web kiosk ({_name}): the Microsoft Edge WebView2 runtime is not installed. " +
                "Using the built-in screen. Install it from https://go.microsoft.com/fwlink/p/?LinkId=2124703.");
            HideTransition();
            Status = "old screen: Microsoft Edge WebView2 is not installed";
            StepAside();
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Web kiosk ({_name}) could not start: {ex.Message}. Using the built-in screen.");
            Status = $"old screen: could not start ({Trim(ex.Message)})";
            if (!_disposed) Retry();
        }
        finally
        {
            _starting = false;
        }
    }

    /// <summary>
    /// Sends the latest state to the page. Safe from any thread; kept and sent
    /// again once the page (re)loads, so it always starts from the truth.
    /// </summary>
    public void PostState(KioskStateMessage state)
    {
        var json = JsonSerializer.Serialize(state, JsonOptions);

        if (_host.IsDisposed)
        {
            return;
        }

        if (_host.InvokeRequired)
        {
            _host.BeginInvoke(new Action(() => PostStateJson(json)));
            return;
        }

        PostStateJson(json);
    }

    /// <summary>
    /// Sends the pictures: icons and covers, keyed by game name. Large, so sent
    /// once and again only when the menu changes, never with every state.
    /// </summary>
    public void PostMedia(KioskMediaMessage media)
    {
        var json = JsonSerializer.Serialize(media, JsonOptions);

        if (_host.IsDisposed)
        {
            return;
        }

        if (_host.InvokeRequired)
        {
            _host.BeginInvoke(new Action(() => PostMediaJson(json)));
            return;
        }

        PostMediaJson(json);
    }

    private void PostMediaJson(string json)
    {
        _lastMediaJson = json;

        if (_loaded) TryPost(json);
    }

    private void PostStateJson(string json)
    {
        _lastStateJson = json;

        if (_loaded) TryPost(json);
    }

    // -----------------------------------------------------------------------

    private void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (_disposed || sender != _view?.CoreWebView2) return;
        // The kiosk page and nothing else. A link, a redirect or a typed address
        // that went anywhere else would put a browser on a locked PC.
        if (IsKioskAddress(e.Uri))
        {
            if (_loaded) ShowTransition();
            StepAside();
            _retryTimer.Start();
        }
        else
        {
            AgentLog.Warn($"Web kiosk ({_name}): blocked navigation to {e.Uri}.");
            if (!_loaded) Status = $"old screen: blocked a move to {Trim(e.Uri)}";
            e.Cancel = true;
        }
    }

    private void OnNavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (_disposed || sender != _view?.CoreWebView2) return;
        if (!e.IsSuccess || !IsOurPage())
        {
            AgentLog.Warn(
                $"Web kiosk ({_name}) did not load ({e.WebErrorStatus}). " +
                $"Using the built-in screen; trying again in {RetryAfter.TotalSeconds:0}s.");
            Status = $"old screen: the kiosk page did not load ({e.WebErrorStatus})";
            Retry();
            return;
        }

        // Shown only when the page says it is ready (see "ready" below), so a
        // half-drawn page is never what covers the built-in screen.
    }

    private void OnProcessFailed(object? sender, CoreWebView2ProcessFailedEventArgs e)
    {
        if (_disposed || sender != _view?.CoreWebView2) return;
        // Chromium restarts auxiliary processes itself. A GPU or utility
        // process exiting does not mean the kiosk document has gone away.
        if (e.ProcessFailedKind is not (CoreWebView2ProcessFailedKind.BrowserProcessExited
            or CoreWebView2ProcessFailedKind.RenderProcessExited
            or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)) return;
        AgentLog.Warn($"Web kiosk ({_name}) browser process failed ({e.ProcessFailedKind}). Using the built-in screen.");
        Status = $"old screen: the browser stopped ({e.ProcessFailedKind})";
        Retry();
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        // Only the kiosk page may talk to the agent.
        if (_disposed || sender != _view?.CoreWebView2 || !IsKioskAddress(e.Source))
        {
            return;
        }

        string type;
        string? id = null;
        int? value = null;
        bool? flag = null;

        try
        {
            using var document = JsonDocument.Parse(e.WebMessageAsJson);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object
                || !root.TryGetProperty("type", out var typeElement)
                || typeElement.ValueKind != JsonValueKind.String)
            {
                return;
            }

            type = typeElement.GetString() ?? string.Empty;
            if (root.TryGetProperty("id", out var idElement) && idElement.ValueKind == JsonValueKind.String)
            {
                id = idElement.GetString();
            }

            if (root.TryGetProperty("value", out var valueElement)
                && valueElement.ValueKind == JsonValueKind.Number
                && valueElement.TryGetInt32(out var number))
            {
                value = number;
            }

            if (root.TryGetProperty("flag", out var flagElement)
                && (flagElement.ValueKind == JsonValueKind.True || flagElement.ValueKind == JsonValueKind.False))
            {
                flag = flagElement.GetBoolean();
            }
        }
        catch (JsonException)
        {
            return;
        }

        if (type == "ready")
        {
            if (!SendHello() ||
                (_lastStateJson is not null && !TryPost(_lastStateJson)) ||
                (_lastMediaJson is not null && !TryPost(_lastMediaJson)))
            {
                Retry();
                return;
            }

            _retryTimer.Stop();
            _loaded = true;
            ApplySurface();
            HideTransition();
            AgentLog.Info($"Web kiosk ({_name}) is showing.");
            Status = "new kiosk showing";
            return;
        }

        Requested?.Invoke(this, new KioskRequest(type, id, value, flag));
    }

    /// <summary>Sends this page alone a one-off message, such as the settings it asked for.</summary>
    public void PostMessage(object message)
    {
        var json = JsonSerializer.Serialize(message, message.GetType(), JsonOptions);

        if (_host.IsDisposed)
        {
            return;
        }

        if (_host.InvokeRequired)
        {
            _host.BeginInvoke(new Action(() => PostMessage(message)));
            return;
        }

        if (_loaded) TryPost(json);
    }

    private bool TryPost(string json)
    {
        if (_disposed) return false;
        try
        {
            if (!IsOurPage()) return false;
            _view!.CoreWebView2.PostWebMessageAsJson(json);
            return true;
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.Runtime.InteropServices.COMException)
        {
            // A timer tick can arrive before WebView2 reports a dead renderer.
            AgentLog.Warn($"Web kiosk ({_name}) lost the page: {ex.Message}");
            Retry();
            return false;
        }
    }

    // Only called from the UI thread after the shell has rechecked the session.
    public void RefreshPage()
    {
        if (_disposed || !_loaded || _view?.CoreWebView2 is not { } core) return;
        try { core.Reload(); }
        catch (Exception ex) { AgentLog.Warn($"Kiosk refresh deferred: {Trim(ex.Message)}"); }
    }

    private bool SendHello()
    {
        // The station's own token, so the page can ask the website who is
        // playing. Only ever posted to our own page, checked just above.
        var hello = JsonSerializer.Serialize(new
        {
            type = "hello",
            cafeId = _config.Heartbeat.CafeId ?? string.Empty,
            stationName = _config.StationId,
            token = _config.Heartbeat.Token ?? string.Empty,
            agentVersion = AgentVersion.Current,
            webEndConfirmation = true,
            screen = _name == "lock screen" ? "lock" : "menu",
        });

        return TryPost(hello);
    }

    private void StepAside()
    {
        _loaded = false;
        ApplySurface();
    }

    private void Retry()
    {
        if (_disposed || _host.IsDisposed) return;
        _retryTimer.Stop();
        if (_loaded)
        {
            // One quick rebuild after a previously healthy browser fails.
            // Further failures leave the offline controls usable during backoff.
            ShowTransition();
            _retryTimer.Interval = 1500;
        }
        else
        {
            HideTransition();
            _retryTimer.Interval = (int)RetryAfter.TotalMilliseconds;
        }
        StepAside();
        _retryTimer.Start();
    }

    private bool IsOurPage() =>
        _view?.CoreWebView2 is { } core && IsKioskAddress(core.Source);

    private bool IsKioskAddress(string? address)
    {
        if (_origin is null || !Uri.TryCreate(address, UriKind.Absolute, out var uri))
        {
            return false;
        }

        return SameSite(uri.GetLeftPart(UriPartial.Authority), _origin)
            && (uri.AbsolutePath == "/kiosk" || uri.AbsolutePath.StartsWith("/kiosk/", StringComparison.Ordinal));
    }

    // The same site with or without www, so a redirect between the two is
    // never mistaken for leaving the kiosk.
    private static bool SameSite(string a, string b)
    {
        static string Bare(string origin) =>
            origin.Replace("://www.", "://", StringComparison.OrdinalIgnoreCase);

        return string.Equals(Bare(a), Bare(b), StringComparison.OrdinalIgnoreCase);
    }

    private static string Trim(string text) => text.Length > 120 ? text[..120] : text;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    public void Dispose()
    {
        _disposed = true;
        _host.VisibleChanged -= OnHostVisibilityChanged;
        _transitionTimer?.Dispose();
        _transition?.Dispose();
        _retryTimer.Stop();
        _retryTimer.Dispose();
        _view?.Dispose();
    }
}

/// <summary>Something the kiosk page asked for: "launch" (with a game id), "payNow", ...</summary>
internal sealed record KioskRequest(string Type, string? Id, int? Value = null, bool? Flag = null);

/// <summary>What the page needs to draw. Serialised in camelCase; see kioskBridge.ts.</summary>
internal sealed class KioskStateMessage
{
    public string Type { get; init; } = "state";
    public bool Locked { get; init; }
    public bool Connected { get; init; }
    public long SessionGeneration { get; init; }
    public int? SecondsLeft { get; init; }
    public int? SecondsPlayed { get; init; }
    public bool OpenEnded { get; init; }
    /// <summary>A guest session from the dashboard: no end, paid when they leave.</summary>
    public bool PayLater { get; init; }
    public string? ScanUrl { get; init; }
    public bool CanPayHere { get; init; } = true;
    public string? RunningGame { get; init; }

    /// <summary>What the customer has open, for the page's taskbar. Null while locked.</summary>
    public List<KioskWindowMessage>? Windows { get; init; }
    public List<KioskGameMessage> Games { get; init; } = [];
    public List<KioskPriceMessage> Prices { get; init; } = [];
}

internal sealed class KioskWindowMessage
{
    /// <summary>The window handle, as text; handed back to switch or close it.</summary>
    public string Id { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Process { get; init; } = string.Empty;

    /// <summary>Whether it belongs to the game being played.</summary>
    public bool Game { get; init; }
}

internal sealed class KioskGameMessage
{
    public string Id { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Category { get; init; } = "game";

    /// <summary>Times started on this PC, for "Popular on this PC".</summary>
    public int Plays { get; init; }

    /// <summary>The Steam app id, so the page can show Steam's cover even when
    /// this PC has not cached it.</summary>
    public string? SteamAppId { get; init; }
}

/// <summary>Pictures for the page, keyed by game name, as data: addresses.</summary>
internal sealed class KioskMediaMessage
{
    public string Type { get; init; } = "media";
    public Dictionary<string, string> Icons { get; init; } = new(StringComparer.Ordinal);
    public Dictionary<string, string> Covers { get; init; } = new(StringComparer.Ordinal);
}

internal sealed class KioskPriceMessage
{
    public string Label { get; init; } = string.Empty;
    public string Price { get; init; } = string.Empty;
}

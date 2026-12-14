using System.Runtime.InteropServices;

namespace PcLockAgent;

/// <summary>
/// The settings a customer may change from the web kiosk: sound output,
/// volume and mute, microphone level, screen brightness and night light,
/// and the mouse (speed, "enhance pointer precision", left-handed buttons,
/// double-click speed and wheel scroll lines).
/// </summary>
/// <remarks>
/// A customer cannot reach Windows' own settings on a café PC, and gamers
/// care about exactly these. Each is per-user and needs no admin rights.
/// <para>
/// Whatever the PC was set to when the agent started is the café's choice.
/// It is captured once, and <see cref="RestoreBaseline"/> puts it back when a
/// session ends, so the next customer never inherits the last one's mouse
/// speed or a muted PC. Mouse changes are also never written to the user's
/// profile, so even a crash cannot make them stick past a sign-out.
/// </para>
/// </remarks>
internal sealed class PcSettings
{
    private readonly string? _baselineOutputId;
    private readonly (int Percent, bool Muted)? _baselineVolume;
    private readonly int? _baselineMouseSpeed;
    private readonly int[]? _baselineMouse;
    private readonly (int Percent, bool Muted)? _baselineMic;
    private readonly bool _baselineSwap;
    private readonly int? _baselineDoubleClick;
    private readonly int? _baselineScrollLines;
    // The screen starts at the café's own colours; we only ever lay a ramp on top.
    private int _brightness = 100;
    private int _nightLight;
    private bool? _displayWorks;
    private bool _changed;

    public PcSettings()
    {
        _baselineOutputId = AudioDevices.CurrentOutput()?.Id;
        _baselineVolume = AudioDevices.GetVolume();
        _baselineMouseSpeed = GetMouseSpeed();
        _baselineMouse = GetMouseParams();
        _baselineMic = AudioDevices.GetMicVolume();
        _baselineSwap = GetSystemMetrics(SmSwapButton) != 0;
        _baselineDoubleClick = (int)GetDoubleClickTime();
        _baselineScrollLines = GetScrollLines();
        AgentLog.Info(
            $"PC settings to restore after each session: volume {_baselineVolume?.Percent.ToString() ?? "?"}%, "
            + $"mouse speed {_baselineMouseSpeed?.ToString() ?? "?"}, pointer precision {(_baselineMouse is { } m ? (m[2] != 0 ? "on" : "off") : "?")}.");
    }

    /// <summary>What the PC is set to now, for the page.</summary>
    public KioskSettingsMessage Read()
    {
        var volume = AudioDevices.GetVolume();
        var mic = AudioDevices.GetMicVolume();
        var mouse = GetMouseParams();
        return new KioskSettingsMessage
        {
            Outputs = AudioDevices.ListOutputs()
                .Select(o => new KioskOutputMessage { Id = o.Id, Name = o.Name, IsDefault = o.IsDefault })
                .ToList(),
            Volume = volume?.Percent,
            Muted = volume?.Muted ?? false,
            MouseSpeed = GetMouseSpeed(),
            PointerPrecision = mouse is null ? null : mouse[2] != 0,
            MicVolume = mic?.Percent,
            MicMuted = mic?.Muted ?? false,
            // Unknown until first tried; a PC whose driver refuses gamma ramps says so after one go.
            Brightness = _displayWorks == false ? null : _brightness,
            NightLight = _displayWorks == false ? null : _nightLight,
            SwapButtons = GetSystemMetrics(SmSwapButton) != 0,
            DoubleClickMs = (int)GetDoubleClickTime(),
            ScrollLines = GetScrollLines(),
        };
    }

    /// <summary>Applies one change from the page. Values out of range are clamped or ignored.</summary>
    public void Apply(KioskRequest request)
    {
        switch (request.Type)
        {
            case "setOutput" when !string.IsNullOrWhiteSpace(request.Id):
                // Only an output that is really there; never an id the page made up.
                if (AudioDevices.ListOutputs().Any(o => o.Id == request.Id))
                {
                    _changed |= AudioDevices.SetDefaultOutput(request.Id!);
                }
                break;

            case "setVolume" when request.Value is { } percent:
                _changed |= AudioDevices.SetVolume(Math.Clamp(percent, 0, 100));
                break;

            case "setMute" when request.Flag is { } muted:
                _changed |= AudioDevices.SetMute(muted);
                break;

            case "setMouseSpeed" when request.Value is { } speed:
                _changed |= SetMouseSpeed(Math.Clamp(speed, 1, 20));
                break;

            case "setPointerPrecision" when request.Flag is { } on:
                _changed |= SetPointerPrecision(on);
                break;

            case "setMicVolume" when request.Value is { } micPercent:
                _changed |= AudioDevices.SetMicVolume(Math.Clamp(micPercent, 0, 100));
                break;

            case "setMicMute" when request.Flag is { } micMuted:
                _changed |= AudioDevices.SetMicMute(micMuted);
                break;

            case "setBrightness" when request.Value is { } brightness:
                _brightness = Math.Clamp(brightness, MinBrightness, 100);
                _changed |= ApplyDisplay();
                break;

            case "setNightLight" when request.Value is { } warmth:
                _nightLight = Math.Clamp(warmth, 0, 100);
                _changed |= ApplyDisplay();
                break;

            case "setSwapButtons" when request.Flag is { } swap:
                _changed |= SetSwapButtons(swap);
                break;

            case "setDoubleClick" when request.Value is { } ms:
                _changed |= SetDoubleClick(Math.Clamp(ms, 200, 900));
                break;

            case "setScrollLines" when request.Value is { } lines:
                _changed |= SetScrollLines(Math.Clamp(lines, 1, 20));
                break;
        }
    }

    /// <summary>Puts back the café's settings, if a customer changed any.</summary>
    public void RestoreBaseline()
    {
        if (!_changed)
        {
            return;
        }

        _changed = false;

        if (_baselineOutputId is not null
            && AudioDevices.CurrentOutput()?.Id != _baselineOutputId
            && AudioDevices.ListOutputs().Any(o => o.Id == _baselineOutputId))
        {
            AudioDevices.SetDefaultOutput(_baselineOutputId);
        }

        if (_baselineVolume is { } volume)
        {
            AudioDevices.SetVolume(volume.Percent);
            AudioDevices.SetMute(volume.Muted);
        }

        if (_baselineMouseSpeed is { } speed)
        {
            SetMouseSpeed(speed);
        }

        if (_baselineMouse is { } mouse)
        {
            SetMouseParams(mouse);
        }

        if (_baselineMic is { } mic)
        {
            AudioDevices.SetMicVolume(mic.Percent);
            AudioDevices.SetMicMute(mic.Muted);
        }

        if (_brightness != 100 || _nightLight != 0)
        {
            _brightness = 100;
            _nightLight = 0;
            ApplyDisplay();
        }

        if (GetSystemMetrics(SmSwapButton) != 0 != _baselineSwap)
        {
            SetSwapButtons(_baselineSwap);
        }

        if (_baselineDoubleClick is { } doubleClick)
        {
            SetDoubleClick(doubleClick);
        }

        if (_baselineScrollLines is { } scrollLines)
        {
            SetScrollLines(scrollLines);
        }

        AgentLog.Info("Session over: PC settings put back to the café's.");
    }

    // -----------------------------------------------------------------------
    // Mouse, through SystemParametersInfo
    // -----------------------------------------------------------------------

    private const uint SpiGetMouse = 0x0003;
    private const uint SpiSetMouse = 0x0004;
    private const uint SpiGetMouseSpeed = 0x0070;
    private const uint SpiSetMouseSpeed = 0x0071;

    // Tell running apps, but do not write the profile: a change made for one
    // customer must not outlive the session, not even through a crash.
    private const uint SpifSendChange = 0x0002;

    private static int? GetMouseSpeed()
    {
        var speed = 0;
        return SystemParametersInfo(SpiGetMouseSpeed, 0, ref speed, 0) ? speed : null;
    }

    private static bool SetMouseSpeed(int speed)
    {
        var ok = SystemParametersInfo(SpiSetMouseSpeed, 0, (IntPtr)speed, SpifSendChange);
        if (!ok)
        {
            AgentLog.Warn($"Could not set mouse speed: error {Marshal.GetLastWin32Error()}");
        }
        return ok;
    }

    private static int[]? GetMouseParams()
    {
        var values = new int[3];
        return SystemParametersInfo(SpiGetMouse, 0, values, 0) ? values : null;
    }

    private static bool SetMouseParams(int[] values)
    {
        var ok = SystemParametersInfo(SpiSetMouse, 0, values, SpifSendChange);
        if (!ok)
        {
            AgentLog.Warn($"Could not set pointer precision: error {Marshal.GetLastWin32Error()}");
        }
        return ok;
    }

    /// <summary>Windows' "Enhance pointer precision": acceleration on, at its usual thresholds.</summary>
    private static bool SetPointerPrecision(bool on) =>
        SetMouseParams(on ? new[] { 6, 10, 1 } : new[] { 0, 0, 0 });

    // -----------------------------------------------------------------------
    // More mouse: buttons, double-click, wheel
    // -----------------------------------------------------------------------

    private const int SmSwapButton = 23;
    private const uint SpiSetMouseButtonSwap = 0x0021;
    private const uint SpiSetDoubleClickTime = 0x0020;
    private const uint SpiGetWheelScrollLines = 0x0068;
    private const uint SpiSetWheelScrollLines = 0x0069;

    private static bool SetSwapButtons(bool swap)
    {
        var ok = SystemParametersInfo(SpiSetMouseButtonSwap, swap ? 1u : 0u, IntPtr.Zero, SpifSendChange);
        if (!ok)
        {
            AgentLog.Warn($"Could not swap the mouse buttons: error {Marshal.GetLastWin32Error()}");
        }
        return ok;
    }

    private static bool SetDoubleClick(int ms)
    {
        var ok = SystemParametersInfo(SpiSetDoubleClickTime, (uint)ms, IntPtr.Zero, SpifSendChange);
        if (!ok)
        {
            AgentLog.Warn($"Could not set the double-click speed: error {Marshal.GetLastWin32Error()}");
        }
        return ok;
    }

    private static int? GetScrollLines()
    {
        var lines = 0;
        return SystemParametersInfo(SpiGetWheelScrollLines, 0, ref lines, 0) ? lines : null;
    }

    private static bool SetScrollLines(int lines)
    {
        var ok = SystemParametersInfo(SpiSetWheelScrollLines, (uint)lines, IntPtr.Zero, SpifSendChange);
        if (!ok)
        {
            AgentLog.Warn($"Could not set the scroll lines: error {Marshal.GetLastWin32Error()}");
        }
        return ok;
    }

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);

    [DllImport("user32.dll")]
    private static extern uint GetDoubleClickTime();

    // -----------------------------------------------------------------------
    // Screen: brightness and night light, through the gamma ramp
    // -----------------------------------------------------------------------

    /// <summary>
    /// Windows refuses ramps too far from normal unless a registry key is set;
    /// half brightness is about as low as it reliably allows.
    /// </summary>
    private const int MinBrightness = 50;

    /// <summary>
    /// Lays brightness and warmth over the screen as one gamma ramp. Works
    /// on monitors and drivers that accept ramps (most do); the ramp is gone
    /// after a reboot, and <see cref="RestoreBaseline"/> sets it back to plain.
    /// </summary>
    private bool ApplyDisplay()
    {
        var scale = _brightness / 100.0;
        var warmth = _nightLight / 100.0;
        // Night light keeps red, trims green a little and blue a lot.
        var red = scale;
        var green = scale * (1 - 0.18 * warmth);
        var blue = scale * (1 - 0.45 * warmth);

        var ramp = new ushort[3 * 256];
        for (var i = 0; i < 256; i++)
        {
            ramp[i] = (ushort)Math.Min(65535, i * 257 * red);
            ramp[256 + i] = (ushort)Math.Min(65535, i * 257 * green);
            ramp[512 + i] = (ushort)Math.Min(65535, i * 257 * blue);
        }

        var screen = GetDC(IntPtr.Zero);
        try
        {
            var ok = SetDeviceGammaRamp(screen, ramp);
            if (!ok)
            {
                AgentLog.Warn("This screen does not accept brightness or night light changes.");
            }
            _displayWorks = ok;
            return ok;
        }
        finally
        {
            ReleaseDC(IntPtr.Zero, screen);
        }
    }

    [DllImport("user32.dll")]
    private static extern IntPtr GetDC(IntPtr window);

    [DllImport("user32.dll")]
    private static extern int ReleaseDC(IntPtr window, IntPtr dc);

    [DllImport("gdi32.dll")]
    private static extern bool SetDeviceGammaRamp(IntPtr dc, ushort[] ramp);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SystemParametersInfo(uint action, uint param, ref int value, uint winIni);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SystemParametersInfo(uint action, uint param, IntPtr value, uint winIni);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SystemParametersInfo(uint action, uint param, int[] value, uint winIni);
}

/// <summary>The PC's settings, sent to the page when it asks and after each change.</summary>
internal sealed class KioskSettingsMessage
{
    public string Type { get; init; } = "settings";
    public List<KioskOutputMessage> Outputs { get; init; } = new();
    public int? Volume { get; init; }
    public bool Muted { get; init; }
    public int? MouseSpeed { get; init; }
    public bool? PointerPrecision { get; init; }
    public int? MicVolume { get; init; }
    public bool MicMuted { get; init; }
    /// <summary>50-100, or null when the screen refuses gamma changes.</summary>
    public int? Brightness { get; init; }
    /// <summary>0 (off) to 100 (warmest), or null as for brightness.</summary>
    public int? NightLight { get; init; }
    public bool SwapButtons { get; init; }
    public int? DoubleClickMs { get; init; }
    public int? ScrollLines { get; init; }
}

internal sealed class KioskOutputMessage
{
    public string Id { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public bool IsDefault { get; init; }
}

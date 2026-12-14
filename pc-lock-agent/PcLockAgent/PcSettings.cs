using System.Runtime.InteropServices;

namespace PcLockAgent;

/// <summary>
/// The settings a customer may change from the web kiosk: sound output,
/// volume and mute, mouse speed and "enhance pointer precision".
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
    private bool _changed;

    public PcSettings()
    {
        _baselineOutputId = AudioDevices.CurrentOutput()?.Id;
        _baselineVolume = AudioDevices.GetVolume();
        _baselineMouseSpeed = GetMouseSpeed();
        _baselineMouse = GetMouseParams();
        AgentLog.Info(
            $"PC settings to restore after each session: volume {_baselineVolume?.Percent.ToString() ?? "?"}%, "
            + $"mouse speed {_baselineMouseSpeed?.ToString() ?? "?"}, pointer precision {(_baselineMouse is { } m ? (m[2] != 0 ? "on" : "off") : "?")}.");
    }

    /// <summary>What the PC is set to now, for the page.</summary>
    public KioskSettingsMessage Read()
    {
        var volume = AudioDevices.GetVolume();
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
}

internal sealed class KioskOutputMessage
{
    public string Id { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public bool IsDefault { get; init; }
}

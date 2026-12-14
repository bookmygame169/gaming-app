using System.Runtime.InteropServices;

namespace PcLockAgent;

/// <summary>One place sound can come out of: speakers, headphones, a monitor.</summary>
internal sealed record AudioOutput(string Id, string Name, bool IsDefault);

/// <summary>
/// Lists the PC's sound outputs and switches between them.
/// </summary>
/// <remarks>
/// A customer cannot reach the taskbar's volume icon or Sound settings, so
/// without this a café PC plays through whatever was chosen last, and somebody
/// who plugs in headphones hears nothing.
/// <para>
/// Listing uses the documented Core Audio API. Windows has no documented way to
/// change the default device, so switching uses IPolicyConfig, the interface
/// Windows' own Sound panel uses. It has been stable since Windows 7 and is
/// what tools such as EarTrumpet and SoundSwitch rely on. It needs no admin
/// rights, so it works from the customer's account.
/// </para>
/// <para>
/// Every call catches its own failures. Sound is a convenience: nothing here
/// may take the menu down with it.
/// </para>
/// </remarks>
internal static class AudioDevices
{
    public static IReadOnlyList<AudioOutput> ListOutputs()
    {
        var outputs = new List<AudioOutput>();

        try
        {
            var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
            var defaultId = DefaultOutputId(enumerator);

            Check(enumerator.EnumAudioEndpoints(EDataFlow.Render, DeviceStateActive, out var collection));
            Check(collection.GetCount(out var count));

            for (uint i = 0; i < count; i++)
            {
                if (collection.Item(i, out var device) != 0 || device is null)
                {
                    continue;
                }

                if (device.GetId(out var id) != 0 || string.IsNullOrWhiteSpace(id))
                {
                    continue;
                }

                outputs.Add(new AudioOutput(id, FriendlyName(device) ?? "Sound device", id == defaultId));
            }
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not list sound outputs: {ex.Message}");
        }

        return outputs;
    }

    /// <summary>Makes <paramref name="id"/> the output every app plays through.</summary>
    public static bool SetDefaultOutput(string id)
    {
        try
        {
            var policy = (IPolicyConfig)new PolicyConfigComObject();

            // All three roles, so games, music and calls all move together.
            // Switching only the console role leaves Discord in the old place.
            Check(policy.SetDefaultEndpoint(id, ERole.Console));
            Check(policy.SetDefaultEndpoint(id, ERole.Multimedia));
            Check(policy.SetDefaultEndpoint(id, ERole.Communications));

            AgentLog.Info($"Sound output switched to {id}.");
            return true;
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not switch sound output: {ex.Message}");
            return false;
        }
    }

    public static AudioOutput? CurrentOutput() =>
        ListOutputs().FirstOrDefault(output => output.IsDefault);

    /// <summary>The default output's volume, 0-100, and whether it is muted. Null if there is none.</summary>
    public static (int Percent, bool Muted)? GetVolume() => GetLevel(EDataFlow.Render, "volume");

    /// <summary>The default microphone's level, 0-100, and whether it is muted. Null if there is none.</summary>
    public static (int Percent, bool Muted)? GetMicVolume() => GetLevel(EDataFlow.Capture, "microphone level");

    public static bool SetVolume(int percent) => SetLevel(EDataFlow.Render, percent, "volume");

    public static bool SetMicVolume(int percent) => SetLevel(EDataFlow.Capture, percent, "microphone level");

    public static bool SetMute(bool muted) => SetMuted(EDataFlow.Render, muted, "sound");

    public static bool SetMicMute(bool muted) => SetMuted(EDataFlow.Capture, muted, "the microphone");

    private static (int Percent, bool Muted)? GetLevel(EDataFlow flow, string what)
    {
        try
        {
            var volume = DefaultEndpointVolume(flow);
            if (volume is null)
            {
                return null;
            }

            Check(volume.GetMasterVolumeLevelScalar(out var level));
            Check(volume.GetMute(out var muted));
            return ((int)Math.Round(Math.Clamp(level, 0f, 1f) * 100), muted != 0);
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not read the {what}: {ex.Message}");
            return null;
        }
    }

    private static bool SetLevel(EDataFlow flow, int percent, string what)
    {
        try
        {
            var volume = DefaultEndpointVolume(flow);
            if (volume is null)
            {
                return false;
            }

            var context = Guid.Empty;
            Check(volume.SetMasterVolumeLevelScalar(Math.Clamp(percent, 0, 100) / 100f, ref context));
            return true;
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not set the {what}: {ex.Message}");
            return false;
        }
    }

    private static bool SetMuted(EDataFlow flow, bool muted, string what)
    {
        try
        {
            var volume = DefaultEndpointVolume(flow);
            if (volume is null)
            {
                return false;
            }

            var context = Guid.Empty;
            Check(volume.SetMute(muted ? 1 : 0, ref context));
            return true;
        }
        catch (Exception ex)
        {
            AgentLog.Warn($"Could not {(muted ? "mute" : "unmute")} {what}: {ex.Message}");
            return false;
        }
    }

    private static IAudioEndpointVolume? DefaultEndpointVolume(EDataFlow flow)
    {
        var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
        // E_NOTFOUND when there is no such device (no microphone): not an error.
        if (enumerator.GetDefaultAudioEndpoint(flow, ERole.Multimedia, out var device) != 0
            || device is null)
        {
            return null;
        }

        var iid = typeof(IAudioEndpointVolume).GUID;
        Check(device.Activate(ref iid, ClsctxAll, IntPtr.Zero, out var instance));
        return instance as IAudioEndpointVolume;
    }

    private static string? DefaultOutputId(IMMDeviceEnumerator enumerator)
    {
        // E_NOTFOUND when there are no outputs at all. Not an error here.
        if (enumerator.GetDefaultAudioEndpoint(EDataFlow.Render, ERole.Multimedia, out var device) != 0
            || device is null)
        {
            return null;
        }

        return device.GetId(out var id) == 0 ? id : null;
    }

    private static string? FriendlyName(IMMDevice device)
    {
        if (device.OpenPropertyStore(StgmRead, out var store) != 0 || store is null)
        {
            return null;
        }

        var key = FriendlyNameKey;
        if (store.GetValue(ref key, out var value) != 0)
        {
            return null;
        }

        try
        {
            return value.vt == VtLpwstr ? Marshal.PtrToStringUni(value.pointerValue) : null;
        }
        finally
        {
            PropVariantClear(ref value);
        }
    }

    private static void Check(int hresult)
    {
        if (hresult != 0)
        {
            Marshal.ThrowExceptionForHR(hresult);
        }
    }

    // -----------------------------------------------------------------------
    // COM interop
    // -----------------------------------------------------------------------

    private const int DeviceStateActive = 0x1;
    private const int ClsctxAll = 0x17;
    private const int StgmRead = 0x0;
    private const ushort VtLpwstr = 31;

    private static readonly PropertyKey FriendlyNameKey =
        new(new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), 14);

    private enum EDataFlow
    {
        Render = 0,
        Capture = 1,
    }

    private enum ERole
    {
        Console = 0,
        Multimedia = 1,
        Communications = 2,
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct PropertyKey(Guid fmtid, int pid)
    {
        public Guid fmtid = fmtid;
        public int pid = pid;
    }

    /// <summary>Only the parts of PROPVARIANT this reads: the type and a pointer.</summary>
    [StructLayout(LayoutKind.Explicit, Size = 24)]
    private struct PropVariant
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public IntPtr pointerValue;
    }

    [DllImport("ole32.dll")]
    private static extern int PropVariantClear(ref PropVariant value);

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class MMDeviceEnumeratorComObject
    {
    }

    [ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
    private class PolicyConfigComObject
    {
    }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(EDataFlow dataFlow, int stateMask, out IMMDeviceCollection devices);
        [PreserveSig] int GetDefaultAudioEndpoint(EDataFlow dataFlow, ERole role, out IMMDevice device);
        [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
        [PreserveSig] int RegisterEndpointNotificationCallback(IntPtr client);
        [PreserveSig] int UnregisterEndpointNotificationCallback(IntPtr client);
    }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceCollection
    {
        [PreserveSig] int GetCount(out uint count);
        [PreserveSig] int Item(uint index, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
        [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore properties);
        [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetState(out int state);
    }

    /// <summary>Documented Core Audio. Method order is the vtable order and must not change.</summary>
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IntPtr notify);
        [PreserveSig] int UnregisterControlChangeNotify(IntPtr notify);
        [PreserveSig] int GetChannelCount(out uint count);
        [PreserveSig] int SetMasterVolumeLevel(float levelDb, ref Guid eventContext);
        [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid eventContext);
        [PreserveSig] int GetMasterVolumeLevel(out float levelDb);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
        [PreserveSig] int SetChannelVolumeLevel(uint channel, float levelDb, ref Guid eventContext);
        [PreserveSig] int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid eventContext);
        [PreserveSig] int GetChannelVolumeLevel(uint channel, out float levelDb);
        [PreserveSig] int GetChannelVolumeLevelScalar(uint channel, out float level);
        [PreserveSig] int SetMute(int mute, ref Guid eventContext);
        [PreserveSig] int GetMute(out int mute);
    }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IPropertyStore
    {
        [PreserveSig] int GetCount(out uint count);
        [PreserveSig] int GetAt(uint index, out PropertyKey key);
        [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
        [PreserveSig] int SetValue(ref PropertyKey key, ref PropVariant value);
        [PreserveSig] int Commit();
    }

    /// <summary>
    /// Undocumented, Windows 7 and later. Method order is the vtable order and
    /// must not change; only SetDefaultEndpoint is called.
    /// </summary>
    [ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IPolicyConfig
    {
        [PreserveSig] int GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr format);
        [PreserveSig] int GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, int isDefault, IntPtr format);
        [PreserveSig] int ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr endpointFormat, IntPtr mixFormat);
        [PreserveSig] int GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, int isDefault, IntPtr defaultPeriod, IntPtr minimumPeriod);
        [PreserveSig] int SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr period);
        [PreserveSig] int GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr mode);
        [PreserveSig] int SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr mode);
        [PreserveSig] int GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr key, IntPtr value);
        [PreserveSig] int SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr key, IntPtr value);
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, ERole role);
        [PreserveSig] int SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string id, int visible);
    }
}

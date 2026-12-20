namespace PcLockAgent;

internal static class SessionWindows
{
    public static bool Allows(string name, IEnumerable<string> opened)
    {
        if (string.IsNullOrWhiteSpace(name)) return false;
        switch (name.ToLowerInvariant())
        {
            case "explorer": case "applicationframehost": case "shellexperiencehost":
            case "pclockagent": case "cmd": case "powershell": case "pwsh":
            case "taskmgr": case "systemsettings": case "msedgewebview2":
                return false;
        }
        return opened.Contains(name, StringComparer.OrdinalIgnoreCase);
    }
}

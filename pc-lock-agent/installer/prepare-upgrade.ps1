# Runs from the installer, including when invoked by older SYSTEM updaters.
param([Parameter(Mandatory)][string]$Exe)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:ProgramData 'BookMyGame'
function Report([string]$reason) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [prepare] $reason"
    Add-Content -LiteralPath (Join-Path $dir 'upgrade-detail.log') -Value $line
    Add-Content -LiteralPath (Join-Path $dir 'update.log') -Value $line -ErrorAction SilentlyContinue
}
function Defer([string]$reason) {
    Report $reason
    exit 12
}
try {
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    if (!(Test-Path -LiteralPath $Exe -PathType Leaf)) { Defer 'Missing agent in install directory. Check scheduled task path.' }
    $agents = @(Get-Process -Name PcLockAgent -ErrorAction SilentlyContinue)
    if (!$agents.Count) { Report 'No running kiosk after pausing startup tasks.'; exit 0 }
    if ($agents.Count -ne 1) { Defer "Found $($agents.Count) kiosk processes. Check duplicate installations." }
    $agent = $agents[0]
    if ($agent.Path -ne $Exe) { Defer 'Running kiosk path differs from installer. Check duplicate installations.' }
    $boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
    $now = Get-Date
    if ($boot -gt $now -or $boot -lt $now.AddMinutes(-10)) { Defer 'Kiosk running outside the reboot window. Retry at idle restart.' }
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($agent.Id)"
    $owner = Invoke-CimMethod -InputObject $process -MethodName GetOwnerSid
    if ($owner.ReturnValue -ne 0) { Defer 'Cannot verify kiosk account.' }
    $profile = Get-CimInstance Win32_UserProfile -Filter "SID = '$($owner.Sid)'"
    $data = Join-Path $profile.LocalPath 'AppData\Local\BookMyGame'
    $flag = Join-Path $data 'update-now.flag'
    if (!(Test-Path -LiteralPath $flag)) { Defer 'No update request from this kiosk account.' }
    $stamp = (Get-Item -LiteralPath $flag).LastWriteTime
    if ($stamp -gt $boot -or $stamp -lt $boot.AddMinutes(-10)) { Defer 'Update request does not match this boot.' }
    foreach ($folder in @($data, (Split-Path $Exe))) {
        if (Test-Path -LiteralPath (Join-Path $folder 'session.json')) { Defer 'Session state present. Wait until play ends.' }
    }
    if (!$agent.HasExited) {
        $agent.Kill()
        if (!$agent.WaitForExit(8000)) { Defer 'Kiosk did not exit in eight seconds.' }
    }
    Report 'Stopped the matching idle kiosk after a requested reboot.'
} catch {
    Report "Preparation failed at line $($_.InvocationInfo.ScriptLineNumber): $($_.Exception.GetType().Name)"
    exit 13
}

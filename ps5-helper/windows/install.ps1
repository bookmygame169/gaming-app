# Installs the BookMyGame PS5 helper on this PC so it starts with Windows.
#
# Run in PowerShell as Administrator, from the ps5-helper folder:
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1
#
# What it does:
#   1. Checks Node.js 22.18 or newer is installed.
#   2. Installs the helper's packages (npm ci).
#   3. Lets Node.js receive the PS5's replies on the network (firewall rule).
#   4. Registers a task that starts the helper at boot, as SYSTEM, and restarts
#      it if it ever stops.
#
# Set up each PS5 first (enroll, then pair) - see README.md - or after; the
# task just needs restarting once a PS5 is added.

$ErrorActionPreference = "Stop"
$TaskName = "BookMyGame PS5 Helper"
$HelperDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run this in PowerShell opened with 'Run as administrator'."
}

# 1. Node.js
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    throw "Node.js is not installed. Install Node.js 22 LTS from https://nodejs.org, then run this again."
}
$version = (& node -p "process.versions.node").Trim()
$parts = $version.Split(".") | ForEach-Object { [int]$_ }
if ($parts[0] -lt 22 -or ($parts[0] -eq 22 -and $parts[1] -lt 18)) {
    throw "Node.js $version is too old. Install Node.js 22.18 or newer (22 LTS) from https://nodejs.org."
}
$NodePath = $node.Source
Write-Host "Node.js $version at $NodePath"

# 2. Packages
Push-Location $HelperDir
try {
    & npm ci --omit=dev
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
} finally {
    Pop-Location
}

# 3. Firewall: the PS5 answers searches and wake-ups over UDP.
$RuleName = "BookMyGame PS5 Helper (Node.js)"
Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Program $NodePath -Action Allow `
    -Profile Private,Domain -Protocol UDP | Out-Null
New-NetFirewallRule -DisplayName "$RuleName TCP" -Direction Inbound -Program $NodePath -Action Allow `
    -Profile Private,Domain -Protocol TCP | Out-Null
Write-Host "Firewall rules added for Node.js (private networks only)."

# 4. Start-up task
$action = New-ScheduledTaskAction -Execute $NodePath `
    -Argument "`"$HelperDir\src\cli.ts`" run" -WorkingDirectory $HelperDir
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -StartWhenAvailable
$taskPrincipal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
    -Principal $taskPrincipal | Out-Null

$configFile = Join-Path $env:ProgramData "BookMyGame\ps5-helper\config.json"
if (Test-Path $configFile) {
    Start-ScheduledTask -TaskName $TaskName
    Write-Host "Installed and started. Log: $env:ProgramData\BookMyGame\ps5-helper\helper.log"
} else {
    Write-Host "Installed. No PS5 is set up yet: run windows\ps5-helper.cmd enroll ... and pair ..., then:"
    Write-Host "  Start-ScheduledTask -TaskName '$TaskName'"
}

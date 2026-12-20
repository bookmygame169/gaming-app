# Simulate the old updater handing off after auto-login. No real processes touched.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:RUNNER_TEMP 'upgrade-fixture'
$env:ProgramData = $root
$folder = Join-Path $root 'AppData\Local\BookMyGame'
New-Item -ItemType Directory -Force $folder | Out-Null
$path = Join-Path $root 'PcLockAgent.exe'
Set-Content $path 'fixture'
$bootTime = (Get-Date).AddMinutes(-1)
$fixture = [pscustomobject]@{ Path=$path; Id=123; HasExited=$false }
$fixture | Add-Member ScriptMethod Kill { $this.HasExited=$true }
$fixture | Add-Member ScriptMethod WaitForExit { $true }
function Get-Process { $fixture }
function Get-CimInstance { [pscustomobject]@{ LastBootUpTime=$bootTime; LocalPath=$root } }
function Invoke-CimMethod { [pscustomobject]@{ ReturnValue=0; Sid='fixture' } }
$scriptPath = Join-Path $PSScriptRoot 'prepare-upgrade.ps1'
$flagFile = Join-Path $folder 'update-now.flag'
Set-Content $flagFile 'request'
(Get-Item $flagFile).LastWriteTime = $bootTime.AddSeconds(-20)
$sessionFile = Join-Path $folder 'session.json'
Set-Content $sessionFile 'active'
& $scriptPath -Exe $path
if ($LASTEXITCODE -ne 12 -or $fixture.HasExited) { throw 'Active session interrupted' }
Remove-Item $sessionFile
& $scriptPath -Exe $path
if (!$fixture.HasExited) { throw 'Requested idle restart did not handle watchdog race' }
$fixture.HasExited=$false
Remove-Item $flagFile
& $scriptPath -Exe $path
if ($LASTEXITCODE -ne 12 -or $fixture.HasExited) { throw 'Stopped unrequested agent' }
exit 0

#Requires -Version 5.1
<#
.SYNOPSIS
    Updates the PC lock agent to the latest published version.

.DESCRIPTION
    Runs as SYSTEM on a schedule so cafe PCs pick up fixes without anyone
    visiting them. Installing by hand on every machine after every change does
    not scale past a few PCs, and the machines that most need a fix are the ones
    nobody has time to walk over to.

    The rule that matters is when it declines to run. Updating means replacing a
    running program, which means stopping it - and stopping the lock on a PC
    somebody is sitting at either interrupts a session they paid for or, worse,
    briefly hands them an unlocked desktop. So it updates only when the agent is
    not running at all, which on a cafe PC means between customers or after a
    reboot. A machine left signed in around the clock updates the next time it
    restarts, and that is the right trade: late is fine, unlocked is not.

.EXAMPLE
    .\update-agent.ps1

.EXAMPLE
    .\update-agent.ps1 -Force
#>
param(
    [string]$InstallPath = "C:\BookMyGame\PcLockAgent",

    # Fixed tag, so the URL never changes as versions come and go.
    [string]$ReleaseBase = "https://github.com/bookmygame169/gaming-app/releases/download/pc-lock-latest",

    # Installs even while the agent is running. For a machine you are standing
    # at - never for the scheduled run.
    [switch]$Force
)

$ErrorActionPreference = "Stop"

$logDir = "C:\ProgramData\BookMyGame"
$logFile = Join-Path $logDir "update.log"

function Write-Log {
    param([string]$Message, [string]$Level = "INFO")
    $line = "{0} [{1}] {2}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Level, $Message
    Write-Host $line
    try {
        if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
        Add-Content -Path $logFile -Value $line -ErrorAction SilentlyContinue
    } catch {
        # Never let logging be the reason an update fails.
    }
}

# How long an install may take before it counts as stuck. A normal one takes
# a minute or two; this leaves room for a slow WebView2 download.
$installMinutes = 15

# The installer pauses the lock's tasks while it replaces files and turns them
# back on as it finishes. One stopped part-way never does, so do it here: else
# nothing would bring the lock back if it closed.
#
# Never throws. Some PCs have no watchdog task, and with "Stop" in force
# schtasks' "does not exist" became the error the dashboard showed, hiding
# why the install itself failed.
function Resume-LockTasks {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        foreach ($name in "BookMyGame PC Lock Agent", "BookMyGame PC Lock Watchdog") {
            try { & schtasks.exe /Change /TN $name /ENABLE 2>$null | Out-Null } catch { }
        }
    } finally {
        $ErrorActionPreference = $previous
    }
}

function Stop-ProcessTree {
    param([int]$Id)
    Get-CimInstance Win32_Process -Filter "ParentProcessId = $Id" -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-ProcessTree ([int]$_.ProcessId) }
    Stop-Process -Id $Id -Force -ErrorAction SilentlyContinue
}

# The last step the installer logged, short enough for the dashboard.
function Get-SetupStep {
    param([string]$Path)
    try {
        $lines = Get-Content -Path $Path -Tail 40 -ErrorAction Stop |
            Where-Object { $_ -match '\S' -and $_ -notmatch 'Dest filename|Time stamp|Installing the file|Skipping due to' }
        if ($lines) {
            $last = ($lines | Select-Object -Last 1) -replace '^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d+\s+', ''
            if ($last.Length -gt 160) { $last = $last.Substring(0, 160) }
            return $last
        }
    } catch {
        # No log: the installer never started writing one.
    }
    return "unknown (no setup log)"
}

<#
.SYNOPSIS
    Downloads a small text file and returns it as text.

.DESCRIPTION
    Written because PowerShell 5.1 does not always give you a string.
    Invoke-WebRequest hands back .Content as a byte array whenever the server
    declines to label the response as text - and GitHub serves every release
    asset as application/octet-stream. Calling .Trim() on that throws

        [System.Byte] does not contain a method named 'Trim'

    which is the line every café PC had been logging on every check, several
    times a day, since the day auto-update was switched on. Nothing was ever
    downloaded and nothing was ever installed; four machines drifted twenty
    versions behind while the log said, accurately, that it could not check.
#>
function Get-TextFromUrl {
    param(
        [Parameter(Mandatory = $true)][string]$Url,
        [int]$TimeoutSec = 30
    )

    $body = (Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSec).Content

    if ($body -is [byte[]]) {
        $body = [System.Text.Encoding]::UTF8.GetString($body)
    }

    return "$body".Trim()
}

try {
    $exe = Join-Path $InstallPath "PcLockAgent.exe"
    if (-not (Test-Path $exe)) {
        Write-Log "No agent at $InstallPath - nothing to update." "WARN"
        exit 0
    }

    $installed = (Get-Item $exe).VersionInfo.FileVersion
    if (-not $installed) { $installed = "0.0.0" }
    # A file version is always four parts (1.3.0 is stored as 1.3.0.0), while
    # the published version is three. Compared as numbers so 1.10.0 is correctly
    # newer than 1.9.0 - as text it would not be.
    $installedVersion = [version]$installed

    # TLS 1.2 spelled out: Windows PowerShell 5.1 still defaults to older
    # protocols that GitHub refuses, and the failure looks like a network
    # problem rather than a settings one.
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

    $versionUrl = "$ReleaseBase/version.txt"
    # At boot this runs before the network is up more often than not, and one
    # failed check used to end it: the lock then started, and the updater never
    # replaces a running lock, so a restart asked for from the dashboard came
    # back on the old version. Keep trying for about five minutes instead.
    $latestText = $null
    for ($try = 1; $try -le 10 -and -not $latestText; $try++) {
        try {
            $latestText = Get-TextFromUrl -Url $versionUrl -TimeoutSec 30
        } catch {
            if ($try -eq 10) {
                Write-Log "Could not check for updates after 10 tries: $($_.Exception.Message)" "WARN"
                exit 0
            }
            Start-Sleep -Seconds 30
        }
    }
    if ($try -gt 2) { Write-Log "Reached the update server on try $($try - 1)." }

    if ($latestText -notmatch '^\d+\.\d+\.\d+$') {
        Write-Log "Version file did not look like a version: '$latestText'" "WARN"
        exit 0
    }

    $latestVersion = [version]"$latestText.0"

    if ($latestVersion -le $installedVersion) {
        Write-Log "Up to date (installed $installedVersion, published $latestText)."
        exit 0
    }

    Write-Log "Update available: $installedVersion -> $latestText"

    # Belt and braces against a build whose version was not stamped. Such an exe
    # reports an old version however many times it is installed, so every check
    # would download and reinstall it - forever, on every PC. If this exact
    # version has already been installed once and the exe still reads older,
    # stop and say so rather than loop.
    $attemptFile = Join-Path $logDir "last-update-attempt.txt"
    $alreadyTried = $false

    if (Test-Path $attemptFile) {
        $alreadyTried = ((Get-Content $attemptFile -Raw).Trim() -eq $latestText)
    }
    # An update somebody actually asked for.
    #
    # The rule below - never replace a running agent - is right, and on a cafe
    # PC it is also every time. These machines sign in automatically, so the
    # agent is back up within seconds of boot, long before this task gets to
    # look. Restarting the PC did not help, because the race is the same on the
    # way back up, and four machines sat a month behind because of it.
    #
    # So the agent leaves a note before it restarts to be updated, and a note
    # written in the last half hour is permission to stop it. It expires
    # because permission to interrupt somebody should not outlive the moment it
    # was given.
    $requested = $false
    $flags = @()

    try {
        $flags = @(Get-ChildItem "C:\Users\*\AppData\Local\BookMyGame\update-now.flag" -Force -ErrorAction SilentlyContinue)

        foreach ($flag in $flags) {
            $age = (Get-Date) - $flag.LastWriteTime
            if ($age.TotalMinutes -lt 30) {
                Write-Log ("Update was requested from the dashboard {0:0} minutes ago." -f $age.TotalMinutes)
                $requested = $true
            } else {
                Write-Log ("Ignoring an update request {0:0} minutes old." -f $age.TotalMinutes) "WARN"
            }
        }
    } catch {
        Write-Log "Could not check for an update request: $($_.Exception.Message)" "WARN"
    }

    # Never in the way of an update somebody asked for. This stranded pc-02: an
    # install failed, the attempt had already been recorded, and every restart
    # after that stopped here without even downloading - three of them, while
    # the machine sat two versions behind and the owner watched the same fault
    # on screen. A guard against a loop must not become a PC that can never
    # update again.
    if ($alreadyTried -and -not $Force -and -not $requested) {
        Write-Log ("Already installed $latestText once and the agent still reports " +
                   "$installedVersion. Waiting for somebody to ask, or for a newer version - " +
                   "that build's version was probably not stamped.") "WARN"
        exit 0
    }

    if ($alreadyTried) {
        Write-Log "$latestText was tried here before and did not take. Trying again, because this one was asked for."
    }

    $running = Get-Process -Name "PcLockAgent" -ErrorAction SilentlyContinue
    if ($running -and -not $Force -and -not $requested) {
        Write-Log "Agent is running, so somebody may be at this PC. Leaving it for now." "WARN"
        exit 0
    }

    $temp = Join-Path $env:TEMP "BookMyGame-PC-Lock-Setup-$latestText.exe"
    Write-Log "Downloading $ReleaseBase/BookMyGame-PC-Lock-Setup.exe"
    # A dropped connection part way through a 70 MB download is not a reason
    # to wait four more hours.
    for ($try = 1; $try -le 3; $try++) {
        try {
            Invoke-WebRequest -Uri "$ReleaseBase/BookMyGame-PC-Lock-Setup.exe" `
                -OutFile $temp -UseBasicParsing -TimeoutSec 600
            break
        } catch {
            if ($try -eq 3) { throw }
            Write-Log "Download failed (try $try of 3): $($_.Exception.Message)" "WARN"
            Start-Sleep -Seconds 20
        }
    }

    $sizeMb = [math]::Round((Get-Item $temp).Length / 1MB, 1)
    if ($sizeMb -lt 5) {
        # A few KB here means an error page was saved instead of the installer.
        Write-Log "Downloaded file is only $sizeMb MB - that is not the installer. Stopping." "ERROR"
        Remove-Item $temp -Force -ErrorAction SilentlyContinue
        exit 1
    }
    Write-Log "Downloaded $sizeMb MB."

    # This script runs the file it just downloaded, with administrator rights,
    # unattended, on every cafe PC. Checking it against the hash the build
    # published is what makes that something other than "run whatever arrives".
    # A missing hash file is not treated as a pass.
    $expectedHash = $null
    try {
        $expectedHash = (Get-TextFromUrl -Url "$ReleaseBase/setup.sha256" -TimeoutSec 60).ToLowerInvariant()
    } catch {
        Write-Log "Could not fetch setup.sha256: $_" "ERROR"
    }

    if (-not $expectedHash -or $expectedHash -notmatch '^[0-9a-f]{64}$') {
        Write-Log "No usable SHA-256 published for this release. Refusing to install." "ERROR"
        Remove-Item $temp -Force -ErrorAction SilentlyContinue
        exit 1
    }

    $actualHash = (Get-FileHash $temp -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $expectedHash) {
        Write-Log "Hash mismatch - refusing to install." "ERROR"
        Write-Log "  expected $expectedHash" "ERROR"
        Write-Log "  actual   $actualHash" "ERROR"
        Remove-Item $temp -Force -ErrorAction SilentlyContinue
        exit 1
    }

    Write-Log "Hash verified."

    # Let setup pause startup tasks and recheck the live process. Never kill
    # a process captured before a potentially long download.
    $detail = Join-Path $logDir 'upgrade-detail.log'
    $started = Get-Date

    # VERYSILENT because nobody is watching, SUPPRESSMSGBOXES so a prompt cannot
    # wedge it forever, NORESTART because deciding to reboot a cafe PC is not
    # this script's call.
    #
    # The installer writes its own log, so a failure can say which step it was
    # on: the last line of update.log is what the owner dashboard shows.
    $setupLog = Join-Path $logDir "setup.log"
    Remove-Item $setupLog -Force -ErrorAction SilentlyContinue
    Write-Log "Installing..."
    $process = Start-Process -FilePath $temp `
        -ArgumentList "/DIR=`"$InstallPath`"", "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/LOG=`"$setupLog`"" `
        -PassThru
    # Without touching Handle first, PowerShell loses the exit code of a
    # process it did not wait for.
    $null = $process.Handle

    # Never forever. Without a limit one install that hangs holds this task -
    # and every later update - until the PC restarts, and a restart runs the
    # same install again.
    $finished = $process.WaitForExit($installMinutes * 60 * 1000)
    if (-not $finished) {
        $step = Get-SetupStep $setupLog
        # Inno's setup.exe runs the real installer as a child (setup.tmp),
        # which may itself be waiting on one: stop the whole tree.
        Stop-ProcessTree $process.Id
        Resume-LockTasks
        Write-Log "Installer stopped after $installMinutes min, stuck at: $step" "ERROR"
        exit 1
    }

    if ($process.ExitCode -ne 0) {
        Resume-LockTasks
        $step = Get-SetupStep $setupLog
        if ($process.ExitCode -eq 7 -and (Test-Path $detail) -and (Get-Item $detail).LastWriteTime -ge $started) {
            $step = Get-Content $detail -Tail 1
        }
        Write-Log "Upgrade $installed -> $latestText failed (exit $($process.ExitCode)): $step" "ERROR"
        exit 1
    }

    # Recorded here, and nowhere earlier. The point of the guard is to catch a
    # build that installs cleanly and still reports the old version, so it has
    # to count installs that finished rather than attempts that started. Cleared
    # again below if the version did move.
    Set-Content -Path $attemptFile -Value $latestText -ErrorAction SilentlyContinue

    $nowInstalled = (Get-Item $exe).VersionInfo.FileVersion
    if (!$nowInstalled -or [version]$nowInstalled -lt $latestVersion) {
        Write-Log "Expected $latestText but found $nowInstalled after setup. Check installation path." "ERROR"
        exit 1
    }
    Write-Log "Updated to $nowInstalled."

    if ([version]$nowInstalled -ge $latestVersion) {
        # Clean slate: the next new version starts without an attempt recorded
        # against it.
        Remove-Item $attemptFile -Force -ErrorAction SilentlyContinue
    }

    Remove-Item $temp -Force -ErrorAction SilentlyContinue

    # Answered, so the note goes. Leaving it would have the next boot stop a
    # perfectly current agent for no reason.
    foreach ($flag in $flags) {
        Remove-Item $flag.FullName -Force -ErrorAction SilentlyContinue
    }

    # The watchdog task starts it again within a minute, so it is deliberately
    # not started here. Two reasons: doing both is how two agents end up
    # fighting over the same screen, and this script runs as SYSTEM - a process
    # it started would land in session 0, where the customer would never see it.
    Write-Log "Done. The startup task will bring the agent back up."
    exit 0
} catch {
    Write-Log "Update failed: $($_.Exception.Message)" "ERROR"
    exit 1
}

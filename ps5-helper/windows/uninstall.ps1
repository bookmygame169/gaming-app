# Removes the PS5 helper's start-up task and firewall rules.
# Leaves %ProgramData%\BookMyGame\ps5-helper (settings and pairing) in place;
# delete that folder too to forget the PS5s completely.
#
#   powershell -ExecutionPolicy Bypass -File windows\uninstall.ps1   (as Administrator)

$TaskName = "BookMyGame PS5 Helper"
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Get-NetFirewallRule -DisplayName "BookMyGame PS5 Helper (Node.js)*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host "PS5 helper removed. While it is not running, PS5s are no longer kept in rest mode."

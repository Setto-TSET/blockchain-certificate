# Share the local dev stack (web :5173, API :3000, Supabase :54321) with devices on the same LAN.
# WSL2 runs in NAT mode, so Windows forwards 5173/3000 into WSL; Supabase already listens on Windows (Docker Desktop).
# Firewall rules allow the LAN only (Private profile, LocalSubnet). Run as Administrator:
#   powershell -ExecutionPolicy Bypass -File scripts\lan-share.ps1 on
#   powershell -ExecutionPolicy Bypass -File scripts\lan-share.ps1 off
# The WSL IP changes after every reboot: run "on" again after restarting the machine.
param([ValidateSet('on', 'off')][string]$Mode = 'on')

$ports = 5173, 3000
$rule = 'CertChain LAN dev'

foreach ($p in $ports) { netsh interface portproxy delete v4tov4 listenport=$p listenaddress=0.0.0.0 2>$null | Out-Null }
Get-NetFirewallRule -DisplayName $rule -ErrorAction SilentlyContinue | Remove-NetFirewallRule

if ($Mode -eq 'on') {
  $wslIp = ((wsl.exe hostname -I) -split '\s+' | Where-Object { $_ -match '^\d+\.\d+\.\d+\.\d+$' } | Select-Object -First 1)
  if (-not $wslIp) { Write-Error 'WSL is not running (no IP).'; exit 1 }
  foreach ($p in $ports) { netsh interface portproxy add v4tov4 listenport=$p listenaddress=0.0.0.0 connectport=$p connectaddress=$wslIp | Out-Null }
  New-NetFirewallRule -DisplayName $rule -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173, 3000, 54321 -Profile Private -RemoteAddress LocalSubnet | Out-Null
  Write-Output "LAN sharing ON (WSL $wslIp). Open http://<this-PC-LAN-IP>:5173 from another device."
} else {
  Write-Output 'LAN sharing OFF.'
}
netsh interface portproxy show v4tov4

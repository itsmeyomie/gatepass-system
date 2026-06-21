# Dessra GatePass — End-to-End Test (Phone + PC)
# Starts the LAN test relay, web back-office, and Android app configured for cross-device sync.

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$WebApp = Join-Path $Root "gatepass-app"
$AndroidApp = Join-Path $Root "gatepass-android"
$RelayPort = 3456
$WebPort = 4200

function Get-LanIp {
    $all = Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
        $_.IPAddress -notlike "127.*" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.PrefixOrigin -ne "WellKnown"
    }

    # 1) Prefer Wi-Fi adapter
    $wifi = $all | Where-Object { $_.InterfaceAlias -match 'Wi-Fi|WLAN|Wireless' } | Select-Object -First 1
    if ($wifi) { return $wifi.IPAddress }

    # 2) Real LAN IPs (skip VPN 100.x and VirtualBox 192.168.56.x)
    $lan = $all | Where-Object {
        ($_.IPAddress -like "192.168.*" -and $_.IPAddress -ne "192.168.56.1") -or
        $_.IPAddress -like "10.*"
    } | Select-Object -First 1
    if ($lan) { return $lan.IPAddress }

    throw "Could not detect LAN IP. Connect PC to Wi-Fi (same network as phone) and retry."
}

function Ensure-FirewallRules {
    $rules = @(
        @{ Name = "GatePass E2E Relay"; Port = $RelayPort },
        @{ Name = "GatePass E2E Web"; Port = $WebPort }
    )
    foreach ($rule in $rules) {
        $existing = netsh advfirewall firewall show rule name="$($rule.Name)" 2>$null
        if ($LASTEXITCODE -ne 0) {
            netsh advfirewall firewall add rule name="$($rule.Name)" dir=in action=allow protocol=TCP localport=$($rule.Port) | Out-Null
            Write-Host "      Firewall: allowed port $($rule.Port)" -ForegroundColor Green
        }
    }
}

function Stop-PortProcess {
    param([int]$Port)
    Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue |
        ForEach-Object {
            Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
        }
}

Write-Host ""
Write-Host "=== Dessra GatePass E2E Test Mode ===" -ForegroundColor Magenta
Write-Host ""

$LanIp = Get-LanIp
$RelayUrl = "http://${LanIp}:${RelayPort}"
$WebUrl = "http://${LanIp}:${WebPort}"

Write-Host "PC Wi-Fi IP:   $LanIp"
Write-Host "Test relay:    $RelayUrl"
Write-Host "Web back-office: $WebUrl"
Write-Host ""
Write-Host "IMPORTANT: Phone must be on the SAME Wi-Fi as this PC." -ForegroundColor Yellow
Write-Host ""

Ensure-FirewallRules
Stop-PortProcess -Port $RelayPort
Stop-PortProcess -Port $WebPort
Start-Sleep -Seconds 1

# 1) Start test relay
Write-Host "[1/4] Starting test relay..." -ForegroundColor Cyan
$relayProc = Start-Process -FilePath "node" -ArgumentList "test-relay/server.mjs" -WorkingDirectory $WebApp -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2
try {
    $health = Invoke-RestMethod -Uri "http://localhost:$RelayPort/api/health" -TimeoutSec 5
    Write-Host "      Relay OK ($($health.mode))" -ForegroundColor Green
} catch {
    Stop-Process -Id $relayProc.Id -Force -ErrorAction SilentlyContinue
    throw "Test relay failed to start. Is Node.js installed?"
}

# 2) Start web app in E2E mode
Write-Host "[2/4] Starting web back-office (E2E mode)..." -ForegroundColor Cyan
$webProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run start:e2e -- --port $WebPort --host 0.0.0.0" -WorkingDirectory $WebApp -PassThru -WindowStyle Hidden

Write-Host "      Waiting for web app (up to 90s)..."
$webReady = $false
for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Seconds 2
    try {
        Invoke-WebRequest -Uri "http://localhost:$WebPort" -UseBasicParsing -TimeoutSec 3 | Out-Null
        $webReady = $true
        break
    } catch {}
}
if (-not $webReady) {
    Write-Host "      Web app still starting — try $WebUrl in a minute." -ForegroundColor Yellow
} else {
    Write-Host "      Web app ready at $WebUrl" -ForegroundColor Green
}

# 3) Build & install Android app with CORRECT relay URL
Write-Host "[3/4] Installing Android app (relay -> $RelayUrl)..." -ForegroundColor Cyan
Set-Location $AndroidApp
& .\gradlew.bat installDebug "-PTEST_RELAY_URL=$RelayUrl"
if ($LASTEXITCODE -ne 0) { throw "Android build/install failed." }
Write-Host "      Android app installed with E2E relay URL" -ForegroundColor Green

# 4) Launch app on phone
Write-Host "[4/4] Launching Android app..." -ForegroundColor Cyan
$Adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
if (Test-Path $Adb) {
    & $Adb shell am start -n com.dessra.gatepass/.MainActivity | Out-Null
    Write-Host "      App launched on connected phone" -ForegroundColor Green
} else {
    Write-Host "      Open GatePass manually on your phone" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== E2E TEST STEPS ===" -ForegroundColor Magenta
Write-Host ""
Write-Host "PHONE:"
Write-Host "  1. Sign in: security@dessra.com / demo123"
Write-Host "  2. Capture screen footer MUST show: E2E test mode -> $RelayUrl"
Write-Host "     If it says 'Demo mode (local only)' — wrong build, re-run this script."
Write-Host "  3. Take a plate photo"
Write-Host ""
Write-Host "PC:"
Write-Host "  1. Open: $WebUrl"
Write-Host "  2. Sign in: supervisor@dessra.com / demo123"
Write-Host "  3. Live Plate Captures — capture should appear in seconds"
Write-Host ""
Write-Host "TROUBLESHOOT upload failed on phone:"
Write-Host "  - Phone and PC on same Wi-Fi"
Write-Host "  - PC IP is $LanIp (not 192.168.1.x unless that is your network)"
Write-Host "  - Windows Firewall allowed ports $RelayPort and $WebPort"
Write-Host ""
Write-Host "Press Ctrl+C to stop relay and web server."
Write-Host ""

try {
    while ($true) { Start-Sleep -Seconds 3600 }
} finally {
    Stop-Process -Id $relayProc.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $webProc.Id -Force -ErrorAction SilentlyContinue
    Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $PID } | Stop-Process -Force -ErrorAction SilentlyContinue
}

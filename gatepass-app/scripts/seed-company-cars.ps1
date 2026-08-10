# Seed company fleet vehicles into Firestore (KDA 100D, KDB 220X, KDC 445M).
param(
  [string]$ApiKey = 'AIzaSyBCj6dOsM1dsaLInWx_EUVvzKLCgU7sYBY',
  [string]$ProjectId = 'gatepass-management-syst-a177d',
  [string]$AdminEmail = '',
  [string]$AdminPassword = ''
)

$ErrorActionPreference = 'Stop'

function Get-AuthToken {
  param([string]$Email, [string]$Password)
  $uri = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$ApiKey"
  $body = @{ email = $Email; password = $Password; returnSecureToken = $true } | ConvertTo-Json
  return Invoke-RestMethod -Method Post -Uri $uri -ContentType 'application/json' -Body $body
}

function Set-FirestoreDoc {
  param([string]$Token, [string]$DocPath, [hashtable]$Fields)
  $headers = @{ Authorization = "Bearer $Token" }
  $uri = "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/$DocPath"
  $body = @{ fields = $Fields } | ConvertTo-Json -Depth 10
  Invoke-RestMethod -Method Patch -Uri "$uri`?updateMask.fieldPaths=plateNumber&updateMask.fieldPaths=make&updateMask.fieldPaths=model&updateMask.fieldPaths=color&updateMask.fieldPaths=department&updateMask.fieldPaths=lastOdometerKm&updateMask.fieldPaths=active&updateMask.fieldPaths=lastUpdated&updateMask.fieldPaths=createdAt" -Headers $headers -ContentType 'application/json' -Body $body | Out-Null
}

if (-not $AdminEmail -or -not $AdminPassword) {
  Write-Host 'Usage: .\seed-company-cars.ps1 -AdminEmail you@dessra.com -AdminPassword ***'
  Write-Host 'Fleet also auto-bootstraps on first app load when companyCars collection is empty.'
  exit 1
}

$auth = Get-AuthToken -Email $AdminEmail -Password $AdminPassword
$token = $auth.idToken
$now = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')

$cars = @(
  @{ id = 'cc1'; plate = 'KDA 100D'; make = 'Toyota'; model = 'Hilux'; color = 'White'; dept = 'Operations'; km = 45230 },
  @{ id = 'cc2'; plate = 'KDB 220X'; make = 'Nissan'; model = 'Navara'; color = 'Silver'; dept = 'Procurement'; km = 78120 },
  @{ id = 'cc3'; plate = 'KDC 445M'; make = 'Isuzu'; model = 'D-Max'; color = 'Blue'; dept = 'Warehouse'; km = 120450 }
)

foreach ($car in $cars) {
  Set-FirestoreDoc -Token $token -DocPath "companyCars/$($car.id)" -Fields @{
    plateNumber    = @{ stringValue = $car.plate }
    make           = @{ stringValue = $car.make }
    model          = @{ stringValue = $car.model }
    color          = @{ stringValue = $car.color }
    department     = @{ stringValue = $car.dept }
    lastOdometerKm = @{ doubleValue = $car.km }
    active         = @{ booleanValue = $true }
    lastUpdated    = @{ timestampValue = $now }
    createdAt      = @{ timestampValue = $now }
  }
  Write-Host "Seeded $($car.plate) -> companyCars/$($car.id)"
}

Write-Host 'Done. Deploy firestore.rules if not already: firebase deploy --only firestore:rules,firestore:indexes'

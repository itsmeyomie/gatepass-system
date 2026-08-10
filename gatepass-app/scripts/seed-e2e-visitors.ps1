# End-to-end visitor + approval seed for all departments.
# Creates a disposable Security Officer test account if needed, then registers visitors.
param(
  [string]$SecurityEmail = "gatepass-e2e-security@dessra.com",
  [string]$SecurityPassword = "E2eTest123!",
  [string]$ApiKey = 'AIzaSyBCj6dOsM1dsaLInWx_EUVvzKLCgU7sYBY',
  [string]$ProjectId = 'gatepass-management-syst-a177d'
)

$ErrorActionPreference = 'Stop'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'

function Get-AuthSession {
  param([string]$Email, [string]$Password, [switch]$SignUp)
  $uri = if ($SignUp) {
    "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$ApiKey"
  } else {
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$ApiKey"
  }
  $body = @{ email = $Email; password = $Password; returnSecureToken = $true } | ConvertTo-Json
  return Invoke-RestMethod -Method Post -Uri $uri -ContentType 'application/json' -Body $body
}

function Ensure-SecurityProfile {
  param([string]$Token, [string]$Uid, [string]$Email)
  $headers = @{ Authorization = "Bearer $Token" }
  $profileUri = "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/users/$Uid"
  try {
    Invoke-RestMethod -Uri $profileUri -Headers $headers | Out-Null
    return
  } catch {
    $body = @{
      fields = @{
        fullName  = @{ stringValue = 'E2E Security Officer' }
        email     = @{ stringValue = $Email }
        role      = @{ stringValue = 'Security Officer' }
        department = @{ nullValue = $null }
        phone     = @{ nullValue = $null }
        active    = @{ booleanValue = $true }
        createdAt = @{ timestampValue = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
      }
    } | ConvertTo-Json -Depth 8
    $createUri = "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/users?documentId=$Uid"
    Invoke-RestMethod -Method Post -Uri $createUri -Headers $headers -ContentType 'application/json' -Body $body | Out-Null
  }
}

function New-FsString([string]$Value) { @{ stringValue = $Value } }
function New-FsNull { @{ nullValue = $null } }
function New-FsTimestamp([datetime]$Dt) { @{ timestampValue = $Dt.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') } }

function New-VisitorAndApproval {
  param(
    [string]$Token,
    [string]$Department,
    [string]$VisitorName,
    [string]$Plate,
    [string]$Purpose
  )
  $headers = @{ Authorization = "Bearer $Token" }
  $now = Get-Date
  $badge = "GP-$stamp-$([guid]::NewGuid().ToString('N').Substring(0,4).ToUpper())"

  $visitorBody = @{
    fields = @{
      fullName       = New-FsString $VisitorName
      idType         = New-FsString 'National ID'
      idNumber       = New-FsString ("E2E-$stamp-" + (Get-Random -Maximum 99999))
      company        = New-FsString 'E2E Test Co'
      phone          = New-FsString '+254700000001'
      email          = New-FsNull
      purpose        = New-FsString $Purpose
      department     = New-FsString $Department
      personVisited  = New-FsString 'Gate Test Host'
      photoUrl       = New-FsNull
      vehiclePlate   = if ($Plate) { New-FsString $Plate } else { New-FsNull }
      transportMode  = New-FsString $(if ($Plate) { 'Vehicle' } else { 'On foot' })
      vehicleMake    = if ($Plate) { New-FsString 'Toyota' } else { New-FsNull }
      vehicleModel   = if ($Plate) { New-FsString 'Hilux' } else { New-FsNull }
      vehicleColor   = if ($Plate) { New-FsString 'White' } else { New-FsNull }
      driverName     = New-FsNull
      registeredBy   = New-FsString 'E2E Security Officer'
      status         = New-FsString 'Pending'
      badgeNumber    = New-FsString $badge
      createdAt      = New-FsTimestamp $now
    }
  } | ConvertTo-Json -Depth 10

  $visitor = Invoke-RestMethod -Method Post -Uri "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/visitors" -Headers $headers -ContentType 'application/json' -Body $visitorBody
  $visitorId = $visitor.name.Split('/')[-1]

  $approvalBody = @{
    fields = @{
      visitorId     = New-FsString $visitorId
      visitorName   = New-FsString $VisitorName
      department    = New-FsString $Department
      personVisited = New-FsString 'Gate Test Host'
      purpose       = New-FsString $Purpose
      decision      = New-FsString 'Pending'
      requestedAt   = New-FsTimestamp $now
    }
  } | ConvertTo-Json -Depth 10

  $approval = Invoke-RestMethod -Method Post -Uri "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/approvals" -Headers $headers -ContentType 'application/json' -Body $approvalBody
  $approvalId = $approval.name.Split('/')[-1]

  [pscustomobject]@{
    Department = $Department
    VisitorId = $visitorId
    ApprovalId = $approvalId
    VisitorName = $VisitorName
    Plate = $Plate
  }
}

try {
  $auth = Get-AuthSession -Email $SecurityEmail -Password $SecurityPassword
} catch {
  $auth = Get-AuthSession -Email $SecurityEmail -Password $SecurityPassword -SignUp
}
Ensure-SecurityProfile -Token $auth.idToken -Uid $auth.localId -Email $SecurityEmail

$tests = @(
  @{ Department = 'Procurement'; Name = "Procurement Guest $stamp"; Plate = 'KDP 192E'; Purpose = 'E2E procurement delivery' }
  @{ Department = 'Finance'; Name = "Finance Guest $stamp"; Plate = 'KCA 100F'; Purpose = 'E2E finance meeting' }
  @{ Department = 'Human Resources'; Name = "HR Guest $stamp"; Plate = $null; Purpose = 'E2E HR interview walk-in' }
  @{ Department = 'ICT'; Name = "ICT Guest $stamp"; Plate = 'KDG 300T'; Purpose = 'E2E ICT maintenance' }
  @{ Department = 'Operations'; Name = "Ops Guest $stamp"; Plate = $null; Purpose = 'E2E operations visit' }
  @{ Department = 'Warehouse'; Name = "Warehouse Guest $stamp"; Plate = 'KBZ 900W'; Purpose = 'E2E warehouse pickup' }
)

$results = foreach ($t in $tests) {
  New-VisitorAndApproval -Token $auth.idToken -Department $t.Department -VisitorName $t.Name -Plate $t.Plate -Purpose $t.Purpose
}

Write-Output "Security test account: $SecurityEmail / $SecurityPassword"
$results | Format-Table -AutoSize
$proc = $results | Where-Object { $_.Department -eq 'Procurement' } | Select-Object -First 1
Write-Output "PROCUREMENT_APPROVAL_ID=$($proc.ApprovalId)"

param(
  [Parameter(Mandatory = $true)][string]$CandidateInstaller,
  [Parameter(Mandatory = $true)][string]$PreviousInstaller,
  [Parameter(Mandatory = $true)][string]$InstallRoot,
  [Parameter(Mandatory = $true)][string]$DatabasePath,
  [Parameter(Mandatory = $true)][string]$DatabaseBackupPath,
  [Parameter(Mandatory = $true)][string]$EnvironmentBackupPath,
  [Parameter(Mandatory = $true)][string]$ManifestBackupPath,
  [Parameter(Mandatory = $true)][string]$JournalPath,
  [Parameter(Mandatory = $true)][string]$PreviousVersion,
  [Parameter(Mandatory = $true)][string]$PreviousMsiVersion,
  [Parameter(Mandatory = $true)][string]$PreviousProductCode,
  [Parameter(Mandatory = $true)][string]$CandidateSha256,
  [Parameter(Mandatory = $true)][string]$PreviousSha256
)

$ErrorActionPreference = 'Stop'

function Write-Journal([string]$Phase, [string]$Message = '') {
  $journal = [ordered]@{
    schemaVersion = 1
    updatedAtUtc = [DateTime]::UtcNow.ToString('o')
    phase = $Phase
    previousVersion = $PreviousVersion
    previousMsiVersion = $PreviousMsiVersion
    candidateSha256 = $CandidateSha256.ToLowerInvariant()
    previousSha256 = $PreviousSha256.ToLowerInvariant()
    databaseBackup = $DatabaseBackupPath
    message = $Message
  }
  $parent = Split-Path -Parent $JournalPath
  [void](New-Item -ItemType Directory -Force -Path $parent)
  $temporary = "$JournalPath.$([guid]::NewGuid().ToString('N')).tmp"
  $journal | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $temporary -Encoding utf8
  Move-Item -LiteralPath $temporary -Destination $JournalPath -Force
}

function Assert-SignedBundle([string]$Path, [string]$ExpectedSha256) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Falta el bundle requerido: $Path" }
  $actualHash = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
  if ($actualHash -ne $ExpectedSha256) { throw "SHA-256 distinto para el bundle: $Path" }
  $signature = Get-AuthenticodeSignature -LiteralPath $Path
  if ($signature.Status -ne 'Valid' -or -not $signature.SignerCertificate) { throw "Firma Authenticode no válida: $Path" }
  return $signature.SignerCertificate.Thumbprint
}

function Invoke-Bundle([string]$Path, [string[]]$Arguments) {
  $process = Start-Process -FilePath $Path -ArgumentList $Arguments -WorkingDirectory $env:TEMP -WindowStyle Hidden -Wait -PassThru
  if ($process.ExitCode -notin @(0, 3010)) { throw "Bundle terminó con código $($process.ExitCode): $Path" }
  if ($process.ExitCode -eq 3010) { throw "Windows requiere reiniciar para completar la recuperación: $Path" }
}

try {
  $candidateHash = Assert-SignedBundle $CandidateInstaller $CandidateSha256
  $previousHash = Assert-SignedBundle $PreviousInstaller $PreviousSha256
  if ($candidateHash -ne $previousHash) { throw 'Los bundles no pertenecen al mismo firmante.' }
  if (-not (Test-Path -LiteralPath $DatabaseBackupPath -PathType Leaf)) { throw 'Falta el respaldo previo de SQLite.' }
  if (-not (Test-Path -LiteralPath $EnvironmentBackupPath -PathType Leaf)) { throw 'Falta el respaldo de configuración local.' }
  if (-not (Test-Path -LiteralPath $ManifestBackupPath -PathType Leaf)) { throw 'Falta el manifiesto de instalación previo.' }
  if (-not [IO.Path]::IsPathRooted($InstallRoot) -or -not [IO.Path]::IsPathRooted($DatabasePath)) { throw 'Las rutas de instalación/BD deben ser absolutas.' }

  Write-Journal 'uninstalling-candidate'
  Invoke-Bundle $CandidateInstaller @('/uninstall', '/quiet', '/norestart')

  $databaseParent = Split-Path -Parent $DatabasePath
  [void](New-Item -ItemType Directory -Force -Path $databaseParent)
  foreach ($sidecar in @("$DatabasePath-wal", "$DatabasePath-shm")) {
    if (Test-Path -LiteralPath $sidecar) { Remove-Item -LiteralPath $sidecar -Force }
  }
  Copy-Item -LiteralPath $DatabaseBackupPath -Destination $DatabasePath -Force

  Write-Journal 'installing-previous'
  Invoke-Bundle $PreviousInstaller @('/quiet', '/norestart')

  Copy-Item -LiteralPath $EnvironmentBackupPath -Destination (Join-Path $InstallRoot '.env') -Force
  Copy-Item -LiteralPath $ManifestBackupPath -Destination (Join-Path $InstallRoot 'logs\installation.manifest.json') -Force

  $registered = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -eq 'EvaluaPro Installer Hub' -and [string]$_.DisplayVersion -like "$PreviousVersion*" } |
    Select-Object -First 1
  if (-not $registered) { throw "El registro del Installer Hub no volvió a $PreviousVersion." }
  $msiKey = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$PreviousProductCode"
  $msiRegistration = Get-ItemProperty -LiteralPath $msiKey -ErrorAction SilentlyContinue
  if (-not $msiRegistration -or $msiRegistration.DisplayName -ne 'EvaluaPro' -or
      [string]$msiRegistration.DisplayVersion -notlike "$PreviousMsiVersion*") {
    throw "El ProductCode MSI $PreviousProductCode no volvió a registrarse como $PreviousMsiVersion."
  }

  Write-Journal 'rolled-back'
  [pscustomobject]@{
    ok = $true
    phase = 'rolled-back'
    version = $PreviousVersion
    displayVersion = [string]$registered.DisplayVersion
    msiProductCode = $PreviousProductCode
    msiDisplayVersion = [string]$msiRegistration.DisplayVersion
  } | ConvertTo-Json -Compress
  exit 0
} catch {
  $message = [string]$_.Exception.Message
  try { Write-Journal 'rollback-failed' $message } catch {}
  [Console]::Error.WriteLine($message)
  exit 1
}

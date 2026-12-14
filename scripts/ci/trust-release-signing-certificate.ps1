# trust-release-signing-certificate.ps1
#
# Verifica la integridad Authenticode y el certificado firmante esperado.
# Para autofirmas, no modifica almacenes: la confianza del usuario sigue siendo manual.
param(
  [string]$TargetPath = '',
  [string]$CertificatePath = '',
  [string]$ExpectedCertificateSha256 = '',
  [string]$OutputDir = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$hasTarget = -not [string]::IsNullOrWhiteSpace($TargetPath)
$hasCertificate = -not [string]::IsNullOrWhiteSpace($CertificatePath)
if (-not $hasTarget -and -not $hasCertificate) { throw 'Indique TargetPath, CertificatePath o ambos.' }
if (-not [string]::IsNullOrWhiteSpace($OutputDir) -and $env:GITHUB_ACTIONS -ne 'true') {
  throw 'La generación del paquete público de confianza se limita a runners efímeros de GitHub Actions.'
}

function Invoke-AuthenticodeSignatureBounded {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [int]$TimeoutSeconds = 60
  )

  $pathBase64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Path))
  $childScript = @'
$ErrorActionPreference = 'Stop'
try {
  $targetPath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('__PATH_BASE64__'))
  $result = Get-AuthenticodeSignature -FilePath $targetPath -ErrorAction Stop
  $certificateBase64 = ''
  $thumbprint = ''
  if ($null -ne $result.SignerCertificate) {
    $certificateBase64 = [Convert]::ToBase64String($result.SignerCertificate.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert))
    $thumbprint = [string]$result.SignerCertificate.Thumbprint
  }
  [pscustomobject]@{
    Status = [string]$result.Status
    StatusMessage = [string]$result.StatusMessage
    Thumbprint = $thumbprint
    CertificateBase64 = $certificateBase64
  } | ConvertTo-Json -Compress
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
'@
  $childScript = $childScript.Replace('__PATH_BASE64__', $pathBase64)
  $encodedCommand = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($childScript))
  $powershellPath = (Get-Process -Id $PID).Path
  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = New-Object System.Diagnostics.ProcessStartInfo
  $process.StartInfo.FileName = $powershellPath
  $process.StartInfo.Arguments = "-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand $encodedCommand"
  $process.StartInfo.UseShellExecute = $false
  $process.StartInfo.CreateNoWindow = $true
  $process.StartInfo.RedirectStandardOutput = $true
  $process.StartInfo.RedirectStandardError = $true
  if (-not $process.Start()) { throw "No se pudo iniciar la inspección Authenticode: $Path" }
  $stdoutTask = $process.StandardOutput.ReadToEndAsync()
  $stderrTask = $process.StandardError.ReadToEndAsync()
  if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
    try { $process.Kill() } catch {}
    $stopped = $process.WaitForExit(5000)
    $process.Dispose()
    if (-not $stopped) { throw "La inspección Authenticode excedió $TimeoutSeconds s y el proceso no terminó después de solicitar su cierre: $Path" }
    throw "Timeout de $TimeoutSeconds s al inspeccionar la firma Authenticode: $Path"
  }
  $stdout = $stdoutTask.Result.Trim()
  $stderr = $stderrTask.Result.Trim()
  $exitCode = $process.ExitCode
  $process.Dispose()
  if ($exitCode -ne 0) { throw "La inspección Authenticode terminó con código $exitCode para $Path. $stderr" }
  if ([string]::IsNullOrWhiteSpace($stdout)) { throw "La inspección Authenticode no produjo resultado para $Path." }
  try { return ($stdout | ConvertFrom-Json -ErrorAction Stop) } catch {
    throw "La inspección Authenticode produjo una respuesta inválida para $Path."
  }
}
$signature = $null
$certificate = $null
if ($hasTarget) {
  if (-not (Test-Path -LiteralPath $TargetPath -PathType Leaf)) { throw "No existe el ejecutable firmado: $TargetPath" }
  if (-not $hasCertificate) {
    Write-Host '[trust] Inspección inicial de firma (límite: 60 s).'
    $signature = Invoke-AuthenticodeSignatureBounded -Path $TargetPath
    if ([string]::IsNullOrWhiteSpace([string]$signature.CertificateBase64)) { throw "El artefacto no expone certificado firmante: $TargetPath (Status=$($signature.Status))." }
    $certificateBytes = [Convert]::FromBase64String([string]$signature.CertificateBase64)
    $certificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList @(,$certificateBytes)
  }
}
if ($hasCertificate) {
  if (-not (Test-Path -LiteralPath $CertificatePath -PathType Leaf)) { throw "No existe el certificado público: $CertificatePath" }
  $certificate = New-Object -TypeName System.Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList $CertificatePath
  if (-not [string]::IsNullOrWhiteSpace($ExpectedCertificateSha256)) {
    if ($ExpectedCertificateSha256 -notmatch '^(?i)[0-9a-f]{64}$') { throw 'ExpectedCertificateSha256 no tiene formato SHA-256.' }
    $actualCertificateSha256 = (Get-FileHash -LiteralPath $CertificatePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualCertificateSha256 -ne $ExpectedCertificateSha256.ToLowerInvariant()) { throw 'El certificado descargado no coincide con el SHA-256 esperado.' }
  }
}

$now = Get-Date
if ($certificate.NotBefore.ToUniversalTime() -gt $now.ToUniversalTime() -or $certificate.NotAfter.ToUniversalTime() -le $now.ToUniversalTime()) {
  throw "El certificado firmante está fuera de vigencia: $($certificate.NotBefore.ToString('o')) - $($certificate.NotAfter.ToString('o'))."
}
$thumbprint = ([string]$certificate.Thumbprint -replace '\s', '').ToUpperInvariant()
if ($thumbprint -notmatch '^[0-9A-F]{40}$') { throw 'Thumbprint SHA-1 del certificado inválido.' }
$isSelfSigned = [string]$certificate.Subject -eq [string]$certificate.Issuer
$mode = if ($isSelfSigned) { 'autofirma: requiere confianza manual por el usuario' } else { 'certificado con cadena de confianza de Windows' }

function Test-OnlyUntrustedSelfSignedRoot {
  param([Parameter(Mandatory = $true)][System.Security.Cryptography.X509Certificates.X509Certificate2]$Certificate)

  $chain = New-Object System.Security.Cryptography.X509Certificates.X509Chain
  try {
    $null = $chain.Build($Certificate)
    $statuses = @($chain.ChainStatus | ForEach-Object { $_.Status })
    if ($chain.ChainElements.Count -ne 1 -or $statuses.Count -ne 1 -or $statuses[0] -ne [System.Security.Cryptography.X509Certificates.X509ChainStatusFlags]::UntrustedRoot) {
      return $false
    }
    $rootThumbprint = ([string]$chain.ChainElements[0].Certificate.Thumbprint -replace '\s', '').ToUpperInvariant()
    return $rootThumbprint -eq $thumbprint
  } catch {
    return $false
  } finally {
    $chain.Dispose()
  }
}

if (-not $isSelfSigned -and -not $certificate.Verify()) {
  throw 'El certificado no es autofirmado y su cadena no es confiable en el runner; no se añadirá una CA desconocida.'
}

$signatureStatus = 'not-checked'
if ($hasTarget) {
  Write-Host '[trust] Verificación Authenticode y del certificado esperado (límite: 60 s).'
  $signature = Invoke-AuthenticodeSignatureBounded -Path $TargetPath
  $signatureStatus = [string]$signature.Status
  $signatureThumbprint = ([string]$signature.Thumbprint -replace '\s', '').ToUpperInvariant()
  $expectedThumbprint = ([string]$certificate.Thumbprint -replace '\s', '').ToUpperInvariant()
  $expectedUntrustedSelfSignedChain = $isSelfSigned -and
    $signatureStatus -in @('NotTrusted', 'UnknownError') -and
    (Test-OnlyUntrustedSelfSignedRoot -Certificate $certificate)
  $acceptedStatuses = @('Valid')
  # StatusMessage is localized. Accept an untrusted-root status only when the
  # chain has exactly the pinned self-signed certificate and no other error.
  if ($signatureStatus -notin $acceptedStatuses -and -not $expectedUntrustedSelfSignedChain) {
    throw "La firma Authenticode no es válida o no es verificable (Status=$signatureStatus). $($signature.StatusMessage)"
  }
  if ([string]::IsNullOrWhiteSpace($signatureThumbprint) -or $signatureThumbprint -ne $expectedThumbprint) {
    throw 'El certificado firmante no coincide con el certificado esperado.'
  }
  if ($expectedUntrustedSelfSignedChain) {
    Write-Host 'Firma y certificado esperado verificados; Windows aún requiere confianza manual para este firmante autofirmado.'
  }
}

if (-not [string]::IsNullOrWhiteSpace($OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
  $thumbprintPath = Join-Path $OutputDir '.release-signer-thumbprint'
  if (Test-Path -LiteralPath $thumbprintPath) {
    $priorThumbprint = (Get-Content -Raw -LiteralPath $thumbprintPath).Trim()
    if ($priorThumbprint -ne $thumbprint) { throw 'Los artefactos de release usan certificados firmantes distintos.' }
  } else {
    Set-Content -LiteralPath $thumbprintPath -Value $thumbprint -Encoding ascii
  }
  $publicCertPath = Join-Path $OutputDir 'EvaluaPro-CodeSigning-Certificate.cer'
  [System.IO.File]::WriteAllBytes($publicCertPath, $certificate.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert))
  $certificateSha256 = (Get-FileHash -LiteralPath $publicCertPath -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -LiteralPath ($publicCertPath + '.sha256') -Value "$certificateSha256 *EvaluaPro-CodeSigning-Certificate.cer" -Encoding ascii
  $manualTrust = if ($isSelfSigned) {
    @'
## Importación manual para el usuario actual

Compruebe primero que el SHA-256 del archivo CER coincide con el publicado en los assets oficiales de EvaluaPro. Después, en PowerShell:

```powershell
Import-Certificate -FilePath .\EvaluaPro-CodeSigning-Certificate.cer -CertStoreLocation Cert:\CurrentUser\Root
Get-AuthenticodeSignature .\EvaluaPro-InstallerHub-docente-local-*.exe | Format-List Status, StatusMessage, SignerCertificate
```

No ejecute el instalador si el estado no es `Valid` o si la huella no coincide.
'@
  } else {
    'La CA privada debe ser verificada por el administrador antes de instalar. No importe el certificado del firmante a una raíz local.'
  }
  $guide = @"
# Confianza de firma de Xadiva Pro

Modo: $mode
Emisor: $($certificate.Issuer)
Sujeto: $($certificate.Subject)
Thumbprint del certificado: $thumbprint
SHA-256 del archivo CER: $certificateSha256
Vigencia: $($certificate.NotBefore.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')) a $($certificate.NotAfter.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))

$manualTrust

SmartScreen puede mostrar advertencias para una autofirma. App Control puede bloquear el programa incluso después de importar el certificado. Este procedimiento no modifica ni desactiva políticas de App Control. La firma no tiene sello de tiempo externo y deja de validar cuando expire el certificado.
"@
  Set-Content -LiteralPath (Join-Path $OutputDir 'FIRMA-LEEME.md') -Value $guide -Encoding utf8
}
if (-not [string]::IsNullOrWhiteSpace($env:GITHUB_STEP_SUMMARY)) {
  Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Value "Firma Integridad Authenticode y certificado firmante verificados. Estado: $signatureStatus; modo: $mode; thumbprint: $thumbprint; la autofirma requiere confianza manual y App Control puede bloquearla."
}
Write-Host "Firma Authenticode y certificado esperado verificados; status=$signatureStatus; thumbprint=$thumbprint; selfSigned=$isSelfSigned"

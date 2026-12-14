#requires -Version 7.4
using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
param([string]$SignTool)
$ErrorActionPreference = 'Stop'
$base = Join-Path ([IO.Path]::GetTempPath()) ('xadiva-test-' + [guid]::NewGuid())
$certs = Join-Path $base 'certs'
$dir = New-Item -ItemType Directory -Path $base
$tool = Join-Path $PSScriptRoot '../signing/new-private-pki.ps1'
try {
  $env:XADIVA_ROOT_PASSWORD = [Convert]::ToBase64String([RandomNumberGenerator]::GetBytes(32))
  $env:XADIVA_PFX_PASSWORD = [Convert]::ToBase64String([RandomNumberGenerator]::GetBytes(32))
  $env:XADIVA_MANIFEST_PASSWORD = [Convert]::ToBase64String([RandomNumberGenerator]::GetBytes(32))
  & $tool -OutputDirectory $certs
  $root = [X509Certificate2]::new((Join-Path $certs 'root.cer'))
  $signer = [X509Certificate2]::new((Join-Path $certs 'signer.pfx'), $env:XADIVA_PFX_PASSWORD, [X509KeyStorageFlags]::EphemeralKeySet)
  $issuerPath = Join-Path $certs 'offline-root.pfx'
  $issuer = [X509Certificate2]::new($issuerPath, $env:XADIVA_ROOT_PASSWORD, [X509KeyStorageFlags]::EphemeralKeySet)
  $builder = [CertificateRevocationListBuilder]::new()
  $builder.AddEntry($signer, $null, $null)
  $previous = Join-Path $certs 'original.crl'
  $now = [DateTimeOffset]::UtcNow
  try {
    [IO.File]::WriteAllBytes($previous, $builder.Build($issuer, [bigint]7, $now.AddDays(1), [HashAlgorithmName]::SHA256, [RSASignaturePadding]::Pkcs1, $now))
  } finally { $issuer.Dispose() }
  $renewal = @{
    RootPfx = $issuerPath
    RootSha256 = $root.GetCertHashString('SHA256')
    PreviousCrl = $previous
    PreviousSha256 = (Get-FileHash $previous).Hash
    OutputPath = Join-Path $certs 'next.crl'
  }
  $renew = Join-Path $PSScriptRoot '../signing/renew-private-crl.ps1'
  $refresh = & $renew @renewal
  $number = [bigint]0
  $renewed = [CertificateRevocationListBuilder]::Load([IO.File]::ReadAllBytes($renewal.OutputPath), [ref]$number)
  $serial = $signer.GetSerialNumber()
  [Array]::Reverse($serial)
  if ($number -ne 8 -or $refresh.Number -ne 8 -or !$renewed.RemoveEntry($serial)) { throw 'Se perdió el historial de revocación.' }
  $renewal.PreviousSha256 = '0' * 64
  $renewal.OutputPath = Join-Path $certs 'rejected.crl'
  $rejected = $false
  try { & $renew @renewal } catch { $rejected = $_.Exception.Message -like '*inventario*' }
  if (!$rejected -or (Test-Path $renewal.OutputPath)) { throw 'Se aceptó una lista no autorizada.' }
  $chain = [X509Chain]::new()
  $chain.ChainPolicy.TrustMode = 'CustomRootTrust'
  $chain.ChainPolicy.RevocationMode = 'NoCheck'
  $chain.ChainPolicy.CustomTrustStore.Add($root) | Out-Null
  $chain.ChainPolicy.ApplicationPolicy.Add([Oid]::new('1.3.6.1.5.5.7.3.3')) | Out-Null
  if (!$chain.Build($signer) -or !$signer.HasPrivateKey -or $chain.ChainElements.Count -ne 2) { throw 'Cadena no válida' }
  if ($SignTool) {
    if ((Get-AuthenticodeSignature -LiteralPath $SignTool).Status -ne 'Valid') { throw 'SDK no confiable' }
    $sample = Join-Path $base 'sample.exe'
    Copy-Item (Join-Path $PSScriptRoot '../../packaging/wix/BurnBootstrapperApp/bin/Release/net8.0-windows/win-x64/publish/EvaluaPro.BurnBootstrapperApp.exe') $sample
    & $SignTool sign /fd SHA256 /f (Join-Path $certs 'signer.pfx') /p $env:XADIVA_PFX_PASSWORD $sample
    if ($LASTEXITCODE) { throw 'Fallo de firma del PE' }
    $signature = Get-AuthenticodeSignature -LiteralPath $sample
    if ($signature.SignerCertificate.Thumbprint -ne $signer.Thumbprint) { throw 'Firmante del PE incorrecto' }
    $bytes = [IO.File]::ReadAllBytes($sample)
    $peOffset = [BitConverter]::ToInt32($bytes, 60)
    $optional = $peOffset + 24
    $dirs = if ([BitConverter]::ToUInt16($bytes, $optional) -eq 0x20b) { 112 } else { 96 }
    $table = $optional + $dirs + 32
    $offset = [BitConverter]::ToInt32($bytes, $table)
    $length = [BitConverter]::ToInt32($bytes, $offset)
    $cms = [Security.Cryptography.Pkcs.SignedCms]::new()
    $cms.Decode([byte[]]$bytes[($offset+8)..($offset+$length-1)])
    $cms.CheckSignature($true)
    if ($cms.SignerInfos[0].Certificate.Thumbprint -ne $signer.Thumbprint) { throw 'Identidad CMS incorrecta' }
    $signedDigest = (Get-FileHash -Algorithm SHA256 -LiteralPath $sample).Hash.ToLowerInvariant()
    $hub = 'EvaluaPro-InstallerHub-docente-local-v1.2.34.exe'
    $output = Join-Path $base 'EvaluaPro-release-manifest.json'
    Copy-Item $sample (Join-Path $base $hub)
    Copy-Item $sample (Join-Path $base 'EvaluaPro-InstallerHub-docente-local.exe')
    Set-Content $output '{}'
    & (Join-Path $PSScriptRoot '../generate-installer-release-manifest.ps1') -OutputPath $output -Version '1.2.34' -AppVersion '1.2.34' -FlavorId 'docente-local' -CommitSha ('a'*40)
    $real = Get-Content $output -Raw | ConvertFrom-Json
    if ($real.artifacts.Count -ne 1 -or $real.artifacts[0].name -ne $hub -or $real.artifacts[0].sha256 -ne $signedDigest) {
      throw 'El manifiesto contiene un hash circular, un alias sin version o un digest incorrecto'
    }
    if ($real.artifacts[0].signed) { throw 'Windows no debe confiar en una raiz de prueba' }
    $bytes[1024] = $bytes[1024] -bxor 1
    [IO.File]::WriteAllBytes($sample, $bytes)
    $tamper = Get-AuthenticodeSignature -LiteralPath $sample
    if ($tamper.Status -ne 'HashMismatch') { throw "Alteracion PE no detectada ($($tamper.Status))" }
    Write-Output 'PE Authenticode y manipulacion comprobados'
  }
  $chain.ChainPolicy.VerificationTime = [DateTime]::Now.AddYears(3)
  if ($chain.Build($signer)) { throw 'Se aceptó un certificado vencido' }
  $chain.ChainPolicy.VerificationTime = [DateTime]::Now
  $renew = Join-Path $base 'renew'
  & $tool -OutputDirectory $renew -ExistingRootPfx (Join-Path $certs 'offline-root.pfx')
  $renewed = [X509Certificate2]::new((Join-Path $renew 'signer.cer'))
  if (!$chain.Build($renewed) -or $renewed.Thumbprint -eq $signer.Thumbprint) { throw 'Renovación no válida' }
  $chain.ChainPolicy.CustomTrustStore.Clear()
  if ($chain.Build($signer)) { throw 'Se aceptó una raíz desconocida' }
  $script = Join-Path $base 'scripts'
  $null = New-Item -ItemType Directory -Path (Join-Path $script 'signing') -Force
  Copy-Item (Join-Path $PSScriptRoot '../release-integrity.mjs') $script
  Copy-Item (Join-Path $PSScriptRoot '../signing/manifest-key.mjs') (Join-Path $script 'signing')
  Copy-Item (Join-Path $certs 'release-trust.json') $script
  $entry = Join-Path $base 'test.json'
  $env:XADIVA_MANIFEST_KEY_PATH = Join-Path $certs 'manifest-key.pem'
  node (Join-Path $script 'signing/manifest-key.mjs') check (Join-Path $certs 'signer.cer')
  if ($LASTEXITCODE) { throw 'El firmante aprobado fue rechazado' }
  node (Join-Path $script 'signing/manifest-key.mjs') check (Join-Path $renew 'signer.cer') 2>$null
  if (!$LASTEXITCODE) { throw 'Se acepto una rotacion no autorizada' }
  $exe = 'EvaluaPro-InstallerHub-docente-local-v1.2.34.exe'
  $digest = if ($SignTool) { $signedDigest } else { 'f'*64 }
  @{version='1.2.34';appVersion='1.2.34';hubVersion='1.2.34';build=@{commit='a'*40;version='1.2.34'}
    artifacts=@(@{name=$exe;signed=$true;sha256=$digest})
    flavors=@(@{assetName=$exe;sha256AssetName="$exe.sha256";flavorId='docente-local'})} |
    ConvertTo-Json -Depth 6 | Set-Content $entry
  node (Join-Path $script 'signing/manifest-key.mjs') sign $entry
  if ($LASTEXITCODE) { throw 'No se firmó el manifiesto' }
  Get-Content -Raw $entry | node (Join-Path $script 'release-integrity.mjs') 1.2.34 $digest
  if ($LASTEXITCODE) { throw 'Manifiesto rechazado' }
  if ($SignTool) {
    $altered = (Get-FileHash -Algorithm SHA256 -LiteralPath $sample).Hash
    Get-Content -Raw $entry | node (Join-Path $script 'release-integrity.mjs') 1.2.34 $altered 2>$null
    if (!$LASTEXITCODE) { throw 'Se acepto un archivo alterado' }
    Write-Output 'Manifiesto y hash del PE verificados'
  }
} finally {
  foreach ($item in @($renewed, $chain, $signer, $root)) { if ($item) { $item.Dispose() } }
  if ($dir.FullName -eq $base -and (Split-Path $base -Leaf) -match '^xadiva-test-[\da-f-]{36}$') {
    Remove-Item -LiteralPath $base -Recurse -Force
  }
}

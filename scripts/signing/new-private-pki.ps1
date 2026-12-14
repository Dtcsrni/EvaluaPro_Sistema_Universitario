#requires -Version 7.4
using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$OutputDirectory,
  [string]$ExistingRootPfx
)
$ErrorActionPreference = 'Stop'
$dir = [IO.Path]::GetFullPath($OutputDirectory)
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
if (!$IsWindows -or $dir.StartsWith($repo, [StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $dir)) {
  throw 'Usa un directorio nuevo y privado fuera del repositorio en Windows.'
}
$passwords = @($env:XADIVA_ROOT_PASSWORD, $env:XADIVA_PFX_PASSWORD, $env:XADIVA_MANIFEST_PASSWORD)
if (@($passwords | Where-Object { [string]::IsNullOrWhiteSpace($_) -or $_.Length -lt 20 }).Count -gt 0 -or
    ($passwords | Sort-Object -Unique).Count -ne 3 -or $passwords -contains $null) {
  throw 'Usa tres contraseñas independientes de al menos 20 caracteres.'
}
$folder = New-Item -ItemType Directory -Path $dir -ErrorAction Stop
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetAccessRuleProtection($true, $false)
$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
  [Security.Principal.WindowsIdentity]::GetCurrent().User, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'))
Set-Acl -LiteralPath $folder.FullName -AclObject $acl
if ((Resolve-Path -LiteralPath $dir).Path.StartsWith($repo, [StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta no privada' }

function New-SigningRequest([string]$subject, [RSA]$key, [bool]$ca) {
  $request = [CertificateRequest]::new($subject, $key, [HashAlgorithmName]::SHA256, [RSASignaturePadding]::Pkcs1)
  $request.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($ca, $ca, 0, $true))
  $usage = if ($ca) { 'KeyCertSign, CrlSign' } else { 'DigitalSignature' }
  $request.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]$usage, $true))
  $oids = [OidCollection]::new()
  [void]$oids.Add([Oid]::new('1.3.6.1.5.5.7.3.3'))
  $request.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($oids, $true))
  $request.CertificateExtensions.Add([X509SubjectKeyIdentifierExtension]::new($request.PublicKey, $false))
  return $request
}
$now = [DateTimeOffset]::UtcNow.AddMinutes(-5)
try {
  if ($ExistingRootPfx) {
    $root = [X509Certificate2]::new([IO.File]::ReadAllBytes($ExistingRootPfx), $passwords[0], [X509KeyStorageFlags]::EphemeralKeySet)
  } else {
    $rootKey = [RSA]::Create(4096)
    $root = (New-SigningRequest 'CN=Xadiva Pro Root CA' $rootKey $true).CreateSelfSigned($now, $now.AddYears(15))
    [IO.File]::WriteAllBytes((Join-Path $dir 'offline-root.pfx'), $root.Export([X509ContentType]::Pfx, $passwords[0]))
  }
  $key = [RSA]::Create(4096)
  $req = New-SigningRequest 'CN=Xadiva Pro' $key $false
  $issued = $req.Create($root, $now, $now.AddYears(2), [RandomNumberGenerator]::GetBytes(16))
  $leaf = [RSACertificateExtensions]::CopyWithPrivateKey($issued, $key)
  [IO.File]::WriteAllBytes((Join-Path $dir 'root.cer'), $root.RawData)
  [IO.File]::WriteAllBytes((Join-Path $dir 'signer.cer'), $leaf.RawData)
  [IO.File]::WriteAllBytes((Join-Path $dir 'signer.pfx'), $leaf.Export([X509ContentType]::Pfx, $passwords[1]))
  $proc = [Diagnostics.ProcessStartInfo]::new('node')
  $proc.UseShellExecute = $false
  $proc.Environment.Clear()
  $proc.Environment['SystemRoot'] = $env:SystemRoot
  $proc.Environment['XADIVA_MANIFEST_PASSWORD'] = $passwords[2]
  $proc.ArgumentList.Add((Join-Path $PSScriptRoot 'manifest-key.mjs'))
  $proc.ArgumentList.Add('generate')
  $proc.ArgumentList.Add($dir)
  $child = [Diagnostics.Process]::Start($proc)
  $child.WaitForExit()
  if ($child.ExitCode -ne 0) { throw 'No se pudo crear la clave Ed25519' }
  @{
    minimum = '1.2.34'
    keys = @((Get-Content (Join-Path $dir 'manifest-public.txt')))
    signers = @($leaf.GetCertHashString('SHA256'))
    revoked = @()
  } | ConvertTo-Json | Set-Content (Join-Path $dir 'release-trust.json') -Encoding utf8NoBOM
  Write-Output ('Root SHA256 ' + $root.GetCertHashString('SHA256'))
  Write-Output ('Signer SHA256 ' + $leaf.GetCertHashString('SHA256'))
} finally {
  foreach ($item in @($child, $leaf, $issued, $key, $root, $rootKey)) { if ($item) { $item.Dispose() } }
}

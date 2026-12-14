#requires -Version 7.4
using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$RootPfx,
  [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$RootSha256,
  [Parameter(Mandatory)][string]$PreviousCrl,
  [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$PreviousSha256,
  [Parameter(Mandatory)][string]$OutputPath
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or !$env:XADIVA_ROOT_PASSWORD) { throw 'Se requiere la contraseña de la raíz en el proceso de firma de Windows.' }
$previous = [IO.File]::ReadAllBytes($PreviousCrl)
if ([Convert]::ToHexString([SHA256]::HashData($previous)) -ne $PreviousSha256) {
  throw 'La CRL anterior difiere del inventario de confianza.'
}
$number = [bigint]0
$builder = [CertificateRevocationListBuilder]::Load($previous, [ref]$number)
$root = [X509Certificate2]::new([IO.File]::ReadAllBytes($RootPfx), $env:XADIVA_ROOT_PASSWORD, [X509KeyStorageFlags]::EphemeralKeySet)
try {
  if ($root.GetCertHashString('SHA256') -ne $RootSha256 -or !$root.HasPrivateKey) { throw 'Raíz incorrecta.' }
  $now = [DateTimeOffset]::UtcNow
  $expires = $now.AddDays(30)
  if ($now -lt $root.NotBefore -or $expires -ge $root.NotAfter) { throw 'Vigencia de raíz insuficiente.' }
  $next = $builder.Build($root, ($number + 1), $expires, [HashAlgorithmName]::SHA256, [RSASignaturePadding]::Pkcs1, $now.AddMinutes(-2))
  $stream = [IO.File]::Open($OutputPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
  try { $stream.Write($next); $stream.Flush($true) } finally { $stream.Dispose() }
  [pscustomobject]@{ Number = $number + 1; NextUpdate = $expires; SHA256 = [Convert]::ToHexString([SHA256]::HashData($next)) }
} finally { $root.Dispose() }

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$timestampUrl = [string]$env:EVALUAPRO_SIGN_TIMESTAMP_URL
if (-not [string]::IsNullOrWhiteSpace($timestampUrl)) {
  throw 'La preparación de release requiere firma local y rechaza EVALUAPRO_SIGN_TIMESTAMP_URL.'
}

$previousFlavor = $env:EVALUAPRO_RELEASE_FLAVOR
$previousLocalOnly = $env:EVALUAPRO_SIGN_LOCAL_ONLY
$tasks = @('installer:hub:build', 'installer:sign')

try {
  $env:EVALUAPRO_RELEASE_FLAVOR = 'docente-local'
  $env:EVALUAPRO_SIGN_LOCAL_ONLY = '1'
  Push-Location $root
  try {
    & npm run signing:doctor -- --profile=release
    $doctorExitCode = $LASTEXITCODE
    if ($doctorExitCode -ne 0) {
      throw "Falló la revisión previa de firmas (exit=$doctorExitCode); no se inició el build."
    }

    & node (Join-Path $PSScriptRoot 'signing/manifest-key.mjs') check
    if ($LASTEXITCODE -ne 0) { throw 'Falta la identidad Ed25519 aprobada; no se inicio el build.' }

    foreach ($task in $tasks) {
      & npm run $task
      $exitCode = $LASTEXITCODE
      if ($exitCode -ne 0) {
        throw "Falló npm run $task (exit=$exitCode)."
      }
    }
  } finally {
    Pop-Location
  }
} finally {
  if ($null -eq $previousFlavor) { Remove-Item Env:EVALUAPRO_RELEASE_FLAVOR -ErrorAction SilentlyContinue }
  else { $env:EVALUAPRO_RELEASE_FLAVOR = $previousFlavor }
  if ($null -eq $previousLocalOnly) { Remove-Item Env:EVALUAPRO_SIGN_LOCAL_ONLY -ErrorAction SilentlyContinue }
  else { $env:EVALUAPRO_SIGN_LOCAL_ONLY = $previousLocalOnly }
}

#requires -Version 7.4
# Ejecutar tras compilar el helper Release. Nunca usa la instalación del usuario.
$ErrorActionPreference = 'Stop'
$assembly = Join-Path $PSScriptRoot '../../packaging/wix/BurnBootstrapperApp/bin/Release/net8.0-windows/win-x64/EvaluaPro.BurnBootstrapperApp.dll'
$type = [Reflection.Assembly]::LoadFrom((Resolve-Path $assembly).Path).GetType('EvaluaPro.BurnBootstrapperApp.NativeInstallerHelper', $true)
$flags = [Reflection.BindingFlags]'NonPublic,Static'
$capture = $type.GetMethod('CaptureUpgradeEnvironment', $flags)
$restore = $type.GetMethod('RestoreUpgradeEnvironment', $flags)
$folder = [IO.Directory]::CreateTempSubdirectory('xadiva-burn-env-')
$path = Join-Path $folder.FullName '.env'
try {
  if ($null -ne $capture.Invoke($null, @($folder.FullName))) { throw 'No hay configuración previa' }
  $original = "TEST_SETTING=prueba-con-acentos-á"
  [IO.File]::WriteAllText($path, $original)
  $backup = $capture.Invoke($null, @($folder.FullName))
  [IO.File]::Delete($path)
  $restore.Invoke($null, @($backup))
  if ([IO.File]::ReadAllText($path) -cne $original -or [IO.File]::Exists($backup)) { throw 'Restauración incorrecta' }
  $backup = $capture.Invoke($null, @($folder.FullName))
  $restore.Invoke($null, @($backup))
  if ([IO.File]::Exists($backup)) { throw 'Respaldo residual' }
  $backup = $capture.Invoke($null, @($folder.FullName))
  [IO.File]::WriteAllText($path, 'TEST_SETTING=concurrent')
  $rejected = $false
  try { $restore.Invoke($null, @($backup)) }
  catch { $rejected = $_.Exception.GetBaseException() -is [IO.InvalidDataException] }
  if (!$rejected -or ![IO.File]::Exists($backup) -or [IO.File]::ReadAllText($path) -cne 'TEST_SETTING=concurrent') {
    throw 'No protegió el cambio concurrente'
  }
  Write-Output 'OK: instalación nueva, recuperación, conservación y conflicto.'
} finally {
  if ($folder.Parent.FullName -eq [IO.Path]::GetTempPath().TrimEnd('\') -and $folder.Name.StartsWith('xadiva-burn-env-')) {
    $folder.Delete($true)
  }
}

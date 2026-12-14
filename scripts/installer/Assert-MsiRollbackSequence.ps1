# Verifica el MSI compilado sin instalarlo ni iniciar una reparación.
function Assert-MsiRollbackSequence {
  param([Parameter(Mandatory = $true)][string]$MsiPath)

  $installer = New-Object -ComObject WindowsInstaller.Installer
  $database = $null
  $view = $null
  try {
    $database = $installer.OpenDatabase((Resolve-Path -LiteralPath $MsiPath).Path, 0)
    $view = $database.OpenView('SELECT Action, Sequence FROM InstallExecuteSequence')
    $view.Execute()
    $sequence = @{}
    while ($row = $view.Fetch()) {
      try { $sequence[$row.StringData(1)] = $row.IntegerData(2) }
      finally { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($row) }
    }
    foreach ($action in 'InstallInitialize', 'RemoveExistingProducts', 'InstallFiles', 'RegisterProduct', 'InstallFinalize') {
      if (-not $sequence.ContainsKey($action)) { throw "Falta la acción MSI $action." }
    }
    if ($sequence.InstallInitialize -ge $sequence.RemoveExistingProducts -or
        $sequence.RemoveExistingProducts -ge $sequence.InstallFiles -or
        $sequence.InstallFiles -ge $sequence.RegisterProduct -or
        $sequence.RegisterProduct -ge $sequence.InstallFinalize) {
      throw 'MSI sin retiro transaccional de la versión anterior antes de instalar archivos.'
    }
    Write-Host "[msi] Secuencia verificada: InstallInitialize=$($sequence.InstallInitialize), RemoveExistingProducts=$($sequence.RemoveExistingProducts), RegisterProduct=$($sequence.RegisterProduct), InstallFinalize=$($sequence.InstallFinalize)."
  } finally {
    if ($view) { $view.Close() }
    foreach ($item in @($view, $database, $installer)) {
      if ($null -ne $item) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($item) }
    }
  }
}

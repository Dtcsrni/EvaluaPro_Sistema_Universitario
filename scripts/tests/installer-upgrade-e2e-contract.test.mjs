import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const e2ePath = path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1');
const e2e = fs.readFileSync(e2ePath, 'utf8');
const workflowPath = path.join(root, '.github', 'workflows', 'ci-installer-windows.yml');
const workflow = fs.readFileSync(workflowPath, 'utf8');
const installerHubContractsPath = path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubContracts.psm1');
const installerHubContracts = fs.readFileSync(installerHubContractsPath, 'utf8');
const bootstrapperPath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaProBootstrapperApplication.cs');
const bootstrapper = fs.readFileSync(bootstrapperPath, 'utf8');
const nativeInstallerHelperPath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs');
const nativeInstallerHelper = fs.readFileSync(nativeInstallerHelperPath, 'utf8');
const appFilesWxs = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'AppFiles.wxs'), 'utf8');
const msiBuild = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
const mainWindowXamlPath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml');
const mainWindowXaml = fs.readFileSync(mainWindowXamlPath, 'utf8');
const mainWindowCodePath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs');
const mainWindowCode = fs.readFileSync(mainWindowCodePath, 'utf8');
const sameVersionFixturePath = path.join(root, 'packaging', 'wix', 'tests', 'SameVersionRelatedBundleFixture.wxs');
const sameVersionFixture = fs.readFileSync(sameVersionFixturePath, 'utf8');
const fixtureBuilderPath = path.join(root, 'scripts', 'tests', 'build-same-version-related-bundle-fixture.ps1');
const fixtureBuilder = fs.readFileSync(fixtureBuilderPath, 'utf8');

test('snapshot UIA reacquires the window and retries only transient stale elements', () => {
  const snapshotStart = e2e.indexOf('function Get-WindowTextSnapshot {');
  const snapshotEnd = e2e.indexOf('\nfunction Wait-InstallerStableState {', snapshotStart);
  const snapshot = e2e.slice(snapshotStart, snapshotEnd);

  assert.ok(snapshotStart >= 0 && snapshotEnd > snapshotStart, 'el runner debe definir el snapshot UIA');
  assert.match(snapshot, /for\s*\(\$attempt\s*=\s*0;\s*\$attempt\s*-lt\s*3;\s*\$attempt\+\+\)/);
  assert.match(snapshot, /\[System\.Windows\.Automation\.AutomationElement\]::FromHandle\(\$windowHandle\)/);
  assert.match(snapshot, /catch\s*\[System\.Windows\.Automation\.ElementNotAvailableException\]/);
  assert.match(snapshot, /Start-Sleep -Milliseconds 200/);
  assert.match(snapshot, /throw/);
});

test('el runner E2E docente conserva sintaxis válida de Windows PowerShell', { skip: process.platform !== 'win32' }, () => {
  const escapedPath = e2ePath.replace(/'/g, "''");
  const command = `$tokens = $null; $parseErrors = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${escapedPath}', [ref]$tokens, [ref]$parseErrors); if ($parseErrors.Count -gt 0) { $parseErrors | ForEach-Object { $_.ToString() }; exit 1 }`;
  const result = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
    encoding: 'utf8',
    timeout: 20_000,
    windowsHide: true
  });

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr || result.stdout || 'PowerShell no pudo parsear el runner E2E.');
});

test('timeouts del helper post-install conservan logs y el último hito estructurado', () => {
  const captureStart = e2e.indexOf('function Invoke-CaptureCommand');
  const captureEnd = e2e.indexOf('\nfunction ', captureStart + 1);
  assert.ok(captureStart >= 0 && captureEnd > captureStart, 'el runner debe definir una captura de comandos identificable');
  const capture = e2e.slice(captureStart, captureEnd);

  assert.match(capture, /if\s*\(-not\s*\$process\.WaitForExit\(\$TimeoutSec\s*\*\s*1000\)\)/);
  assert.match(capture, /Copy-ArtifactIfExists\s+-Path\s+\$stdout/);
  assert.match(capture, /Copy-ArtifactIfExists\s+-Path\s+\$stderr/);
  assert.match(capture, /EVALUAPRO_PROGRESS/);
  assert.match(capture, /ultimo_hito=/);
});

test('el conflicto Burn compara SQLite mediante snapshots online compatibles con archivos abiertos', () => {
  const snapshotHashPath = path.join(root, 'scripts', 'tests', 'sqlite-snapshot-hash.mjs');
  const snapshotHash = fs.readFileSync(snapshotHashPath, 'utf8');
  const conflictStart = e2e.indexOf('function Invoke-SameVersionRelatedBundleConflict');
  const conflictEnd = e2e.indexOf('\nfunction Invoke-PreviousVersionRelatedBundleUpgrade', conflictStart);
  assert.ok(conflictStart >= 0 && conflictEnd > conflictStart, 'el conflicto debe tener una región de verificación delimitada');
  const conflict = e2e.slice(conflictStart, conflictEnd);

  assert.match(e2e, /function Get-InstalledDatabaseSha256/);
  assert.equal((conflict.match(/Get-InstalledDatabaseSha256 -DatabasePath \$databasePath/g) ?? []).length, 2);
  assert.doesNotMatch(conflict, /Get-FileHash -LiteralPath \$databasePath/);
  assert.match(snapshotHash, /await database\.backup\(snapshotPath\)/);
  assert.match(snapshotHash, /readonly:\s*true/);
  assert.match(snapshotHash, /createReadStream\(snapshotPath\)/);
});

test('el E2E aislado reproduce y valida el conflicto de bundle relacionado de igual versión', () => {
  assert.match(sameVersionFixture, /Name="QA Bundle Relation Fixture"/);
  assert.match(sameVersionFixture, /UpgradeCode="\$\(var\.BundleUpgradeCode\)"/);
  assert.match(sameVersionFixture, /DetectCondition="0"/);
  assert.match(sameVersionFixture, /PerMachine="no"/, 'el fixture relacionado debe instalarse sin requerir elevación');
  assert.match(sameVersionFixture, /Permanent="no"/);
  assert.doesNotMatch(sameVersionFixture, /Permanent="yes"/, 'Burn debe conservar una relación registrable para el paquete inerte');
  assert.match(sameVersionFixture, /InstallArguments="\/c exit 0"/);
  assert.doesNotMatch(sameVersionFixture, /DetectCondition="1"/, 'el fixture no debe declarar detectado el paquete inerte');

  assert.match(e2e, /\[string\]\$SameVersionRelatedBundlePath\s*=\s*''/);
  assert.match(e2e, /Actualización detenida por conflicto de versión/);
  assert.match(e2e, /no se aplicaron cambios/);
  assert.match(mainWindowXaml, /<Label\s+x:Name="FailureSummaryTitleTextBlock"[^>]*AutomationProperties\.AutomationId="FailureSummaryTitleTextBlock"/,
    'el título de error debe usar un control Label localizable directamente por UI Automation');
  assert.doesNotMatch(mainWindowXaml, /AutomationProperties\.Name="\{Binding Text, RelativeSource=\{RelativeSource Self\}\}"/,
    'el nombre accesible no debe depender de un binding de TextBlock que el runtime no expone');
  assert.match(mainWindowCode, /FailureSummaryTitleTextBlock\.Content\s*=\s*workflow\.FailureTitle;\s*AutomationProperties\.SetName\(FailureSummaryTitleTextBlock,\s*workflow\.FailureTitle\);/,
    'el contenido y nombre UIA deben actualizarse explícitamente al renderizar el título dinámico');
  const resultPanelStart = mainWindowXaml.indexOf('x:Name="ResultStepPanel"');
  const resultPanelEnd = mainWindowXaml.indexOf('</Grid>', resultPanelStart);
  assert.ok(resultPanelStart >= 0 && resultPanelEnd > resultPanelStart, 'el resultado final debe tener un panel identificable');
  const resultPanel = mainWindowXaml.slice(resultPanelStart, resultPanelEnd);
  assert.match(resultPanel, /x:Name="ResultFailureSummaryBorder"[^>]*Visibility="Collapsed"/,
    'el resumen de error debe mostrarse solo para un resultado fallido');
  assert.match(resultPanel, /<TextBlock\s+x:Name="ResultFailureTitleTextBlock"[^>]*AutomationProperties\.AutomationId="ResultFailureTitleTextBlock"/,
    'el resultado final debe exponer el título específico del error en el contenido accesible');
  assert.match(resultPanel, /<TextBlock\s+x:Name="ResultFailureTextBlock"/,
    'el resultado final debe mostrar la explicación detallada del error');
  assert.match(mainWindowCode, /ResultFailureSummaryBorder\.Visibility\s*=\s*workflow\.ShowFailureSummary\s*\?\s*Visibility\.Visible\s*:\s*Visibility\.Collapsed;\s*ResultFailureTitleTextBlock\.Text\s*=\s*workflow\.FailureTitle;\s*AutomationProperties\.SetName\(ResultFailureTitleTextBlock,\s*workflow\.FailureTitle\);\s*ResultFailureTextBlock\.Text\s*=\s*workflow\.FailureText;/,
    'el resultado debe exponer título y explicación actualizados a UI Automation');
  const conflictWaitStart = e2e.indexOf('function Wait-InstallerSameVersionConflictState');
  const conflictWaitEnd = e2e.indexOf('\nfunction Get-LatestInstallerHelperState', conflictWaitStart);
  assert.ok(conflictWaitStart >= 0 && conflictWaitEnd > conflictWaitStart, 'el runner debe tener una espera terminal dedicada al conflicto');
  assert.match(e2e.slice(conflictWaitStart, conflictWaitEnd), /Estado con error/,
    'el conflicto debe estar en estado de error visible');
  assert.match(e2e.slice(conflictWaitStart, conflictWaitEnd), /Paso\\s\+5\\s\+de\\s\+5\\s\*\[·\\-\]\\s\*Resultado\\s\*\[·\\-\]\\s\*requiere atención/,
    'el runner debe reconocer la etiqueta accesible real del resultado con atención requerida');
  assert.match(e2e, /stateTextForDiagnostics\s*=\s*\[regex\]::Replace\(\[string\]\$state\.text/,
    'una espera agotada debe conservar texto UIA acotado para diagnosticar el estado real');
  assert.match(e2e, /stateTextForDiagnostics\.Length\s+-gt\s+2400/,
    'el texto UIA que se imprime en CI debe tener un límite explícito');
  assert.match(e2e, /Write-E2ELog .*UIA=\$stateTextForDiagnostics/,
    'el texto UIA debe quedar visible en el log del job cuando falla el estado terminal');
  assert.match(e2e, /burn-conflict-session-\{0\}\.log/,
    'el reporte conserva el log de sesión Burn de la operación de conflicto');
  assert.match(e2e, /LastWriteTime\s+-ge\s+\$operationStartedAt\.AddSeconds\(-2\)/,
    'el diagnóstico solo debe tomar logs escritos por la operación observada');
  assert.match(e2e, /Select-Object -First 3/,
    'el artefacto limita la cantidad de logs Burn copiados');
  assert.match(e2e, /Burn conflict trace: \$line/,
    'el job emite líneas Burn de detección y planificación para distinguir detección de UI');
  assert.match(e2e, /wpf-install-05-resultado-conflicto-version/);
  assert.match(e2e, /Invoke-BurnBundleQuiet -BundlePath \$fixturePath -Action '\/install'/);
  assert.match(e2e, /same-version-fixture-\{0\}-\{1\}\.log/);
  assert.match(e2e, /\$registeredCodes\s*=\s*@\(/);
  assert.match(e2e, /\$value\s+in\s+\@\(\$entry\.BundleUpgradeCode\)/);
  assert.match(e2e, /\$normalized\s*=\s*\$candidate\.Trim\(\)\.Trim\('\{', '\}'\)/);
  assert.match(e2e, /Invoke-InstallerHubMode -Mode 'install' -BundlePath \$script:bundlePath -ExpectSameVersionConflict/);
  assert.match(e2e, /msi-payload-and-data-unchanged-before-apply/);
  assert.match(e2e, /fixture-cleanup/);

  const baselineStart = e2e.indexOf('function Invoke-UpgradeBaselineFlow {');
  const baselineEnd = e2e.indexOf('\nfunction Resolve-InstalledSqlitePath {', baselineStart);
  const baselineFlow = e2e.slice(baselineStart, baselineEnd);
  assert.match(baselineFlow, /Invoke-SameVersionRelatedBundleConflict -DatabaseMarker \$marker/);
  assert.ok(baselineFlow.indexOf('Invoke-SameVersionRelatedBundleConflict') < baselineFlow.indexOf('Invoke-PreviousVersionRelatedBundleUpgrade'), 'los conflictos y la actualización con bundle previo se prueban antes de validar el candidato');

  const cleanInstallIndex = e2e.lastIndexOf('Backup-ExistingInstallDatabase');
  const cleanInstallFlow = e2e.slice(cleanInstallIndex, cleanInstallIndex + 900);
  assert.match(cleanInstallFlow, /Invoke-SameVersionRelatedBundleConflict\s*\n\s*Invoke-PreviousVersionRelatedBundleUpgrade/);

  assert.match(fixtureBuilder, /WixToolset\.Bal\.wixext\/7\.0\.0/);
  assert.match(fixtureBuilder, /SameVersionRelatedBundleFixture\.wxs/);
  assert.match(fixtureBuilder, /FixtureExePath=\$comSpec/);
  assert.match(fixtureBuilder, /EnvironmentVariableName = 'SAME_VERSION_RELATED_BUNDLE_PATH'/);
  assert.match(fixtureBuilder, /\$requestedFixtureVersion\s*=\s*\$FixtureVersion[\s\S]*?IsNullOrWhiteSpace\(\$requestedFixtureVersion\)[\s\S]*?TryParse\(\$requestedFixtureVersion/);
  assert.equal((workflow.match(/build-same-version-related-bundle-fixture\.ps1/g) ?? []).length, 4, 'los fixtures relacionados se compilan para los flujos local y draft que ejecutan la E2E completa');
  assert.equal((workflow.match(/'-SameVersionRelatedBundlePath', \$env:SAME_VERSION_RELATED_BUNDLE_PATH/g) ?? []).length, 2, 'los flujos local y draft prueban el conflicto');
  assert.equal((workflow.match(/'-PreviousVersionRelatedBundlePath', \$env:PREVIOUS_VERSION_RELATED_BUNDLE_PATH/g) ?? []).length, 2, 'los flujos local y draft prueban el bundle anterior');
  assert.equal((workflow.match(/Falta el fixture Burn relacionado de versión previa/g) ?? []).length, 2, 'cada flujo E2E completa falla cerrado si no recibe el fixture previo');
  assert.match(workflow, /\$runnerArgs \+= @\('-SameVersionRelatedBundlePath', \$env:SAME_VERSION_RELATED_BUNDLE_PATH\)/);
  assert.match(e2e, /\[string\]\$PreviousVersionRelatedBundlePath\s*=\s*''/);
  assert.match(e2e, /function Invoke-PreviousVersionRelatedBundleUpgrade/);
  assert.match(fixtureBuilder, /\[string\]\$FixtureVersion/);
  assert.match(fixtureBuilder, /\[string\]\$EnvironmentVariableName/);
  assert.match(fixtureBuilder, /-d "Version=\$fixtureVersion"/);
  assert.match(fixtureBuilder, /\$EnvironmentVariableName=\$output/);
  assert.match(e2e, /perUserDetectLines\s*=\s*@\(\$detectLines[\s\S]*?scope=PerUser/);
});

test('Burn deduplica la desinstalación de bundles relacionados y conserva instalación si limpieza falla', () => {
  assert.match(bootstrapper, /observedPlannedRelatedBundleCodes\s*=\s*new\(StringComparer\.OrdinalIgnoreCase\)/);
  assert.match(bootstrapper, /protected override void OnPlanBegin\(PlanBeginEventArgs args\)[\s\S]*?observedPlannedRelatedBundleCodes\.Clear\(\)/);
  const planStart = bootstrapper.indexOf('protected override void OnPlanRelatedBundle(');
  const planEnd = bootstrapper.indexOf('\n    protected override void ', planStart + 1);
  assert.ok(planStart >= 0 && planEnd > planStart, 'Burn debe interceptar la planificación de bundles relacionados');
  const planHandler = bootstrapper.slice(planStart, planEnd);
  assert.match(planHandler, /observedPlannedRelatedBundleCodes\.Add\(args\.BundleCode\)/);
  assert.match(planHandler, /args\.State = RequestState\.Present/);
  assert.match(planHandler, /effectiveState=\{args\.State\}/);
  assert.match(bootstrapper, /successfullyUninstalledRelatedBundleCodes\.Add\(successfulPackageId\)/);
  assert.match(bootstrapper, /0x80070003[\s\S]*?relatedBundleCodesPlannedForUninstall\.Contains\(failedPackageId\)[\s\S]*?successfullyUninstalledRelatedBundleCodes\.Contains\(failedPackageId\)/);
  assert.match(bootstrapper, /preserveInstallPayloadOnFailure: relatedBundleCleanupFailed && !applySawPackageFailure/);
  assert.match(bootstrapper, /RollbackFailureResidues\(bool preserveInstallPayload = false\)/);
});

test('Burn detiene antes de Apply si otro bundle relacionado tiene la misma versión', () => {
  const detectStart = bootstrapper.indexOf('protected override void OnDetectRelatedBundle(');
  const detectEnd = bootstrapper.indexOf('\n    protected override void OnDetectPackageComplete(', detectStart);
  const detectHandler = bootstrapper.slice(detectStart, detectEnd);
  const planStart = bootstrapper.indexOf('protected override void OnPlanComplete(');
  const planEnd = bootstrapper.indexOf('\n    protected override void OnProgress(', planStart);
  const planHandler = bootstrapper.slice(planStart, planEnd);

  assert.ok(detectStart >= 0 && detectEnd > detectStart, 'Burn inspecciona el bundle relacionado detectado');
  assert.match(detectHandler, /args\.RelationType\s*==\s*RelationType\.Upgrade/);
  assert.match(detectHandler, /ReadEngineVariableString\("WixBundleVersion"\)/);
  assert.match(detectHandler, /Version\.TryParse\(args\.Version/);
  assert.match(detectHandler, /candidateVersion\.Equals\(relatedVersion\)/);
  assert.match(detectHandler, /hasSameVersionRelatedBundle\s*=\s*true/);
  assert.match(detectHandler, /sameVersionRelatedBundleCodes\.Add\(args\.ProductCode\)/);
  assert.ok(planStart >= 0 && planEnd > planStart, 'el guard ocurre durante la planificación');
  const conflictGuard = planHandler.indexOf('if (hasSameVersionRelatedBundle');
  const apply = planHandler.indexOf('engineHandle?.Apply(');
  assert.ok(conflictGuard >= 0 && conflictGuard < apply, 'un bundle duplicado de igual versión se rechaza antes de Apply');
  assert.match(planHandler.slice(conflictGuard, apply), /currentOperation,\s*"uninstall"/);
  assert.match(planHandler.slice(conflictGuard, apply), /currentOperation,\s*"repair"/);
  assert.match(planHandler.slice(conflictGuard, apply), /FinalizeFailure/);
  assert.match(planHandler.slice(conflictGuard, apply), /no se aplicaron cambios/);
  assert.match(planHandler.slice(conflictGuard, apply), /failureDisplay\s*=\s*BuildFailureDisplay\("Actualización detenida por conflicto de versión"/,
    'el resumen de error visible debe mostrar el título semántico del conflicto');
});

test('Burn bloquea antes de Apply un Installer Hub anterior al relacionado instalado', () => {
  const detectStart = bootstrapper.indexOf('protected override void OnDetectRelatedBundle(');
  const detectEnd = bootstrapper.indexOf('\n    protected override void OnDetectPackageComplete(', detectStart);
  const detectHandler = bootstrapper.slice(detectStart, detectEnd);
  const planStart = bootstrapper.indexOf('protected override void OnPlanComplete(');
  const planEnd = bootstrapper.indexOf('\n    protected override void OnProgress(', planStart);
  const planHandler = bootstrapper.slice(planStart, planEnd);
  const modelStart = bootstrapper.indexOf('private void UpdateWindowFromDetection(');
  const modelEnd = bootstrapper.indexOf('\n    private IReadOnlyList<FlavorItem> LoadFlavorItems()', modelStart);
  const modelHandler = bootstrapper.slice(modelStart, modelEnd);

  assert.match(detectHandler, /relatedVersion\s*>\s*candidateVersion/);
  assert.match(detectHandler, /newerRelatedBundleVersion\s*=\s*relatedVersion/);
  const downgradeGuard = planHandler.indexOf('if (newerRelatedBundleVersion is not null');
  const apply = planHandler.indexOf('engineHandle?.Apply(');
  assert.ok(downgradeGuard >= 0 && downgradeGuard < apply, 'el downgrade se rechaza antes de Apply');
  assert.match(planHandler.slice(downgradeGuard, apply), /currentOperation,\s*"uninstall"/);
  assert.match(planHandler.slice(downgradeGuard, apply), /No se ejecutó el MSI/);
  assert.match(modelHandler, /blockedByOlderBundle/);
  assert.match(modelHandler, /Ready\s*=\s*payload\.Ready\s*&&\s*!blockedByOlderBundle/);
  assert.match(modelHandler, /"Paquete anterior detectado\."/);
});

test('Burn permite reparar y conserva el bundle relacionado de la misma versión', () => {
  const planStart = bootstrapper.indexOf('protected override void OnPlanRelatedBundle(');
  const planEnd = bootstrapper.indexOf('\n    protected override void ', planStart + 1);
  const planHandler = bootstrapper.slice(planStart, planEnd);
  const repairGuard = planHandler.indexOf('string.Equals(currentOperation, "repair"');
  const duplicateHandling = planHandler.indexOf('observedPlannedRelatedBundleCodes.Add(args.BundleCode)');

  assert.ok(repairGuard >= 0 && repairGuard < duplicateHandling, 'la reparación preserva el bundle antes de registrar limpiezas');
  assert.match(planHandler.slice(repairGuard, duplicateHandling), /sameVersionRelatedBundleCodes\.Contains\(args\.BundleCode\)/);
  assert.match(planHandler.slice(repairGuard, duplicateHandling), /args\.State = RequestState\.Present/);
  assert.match(bootstrapper, /sameVersionRelatedBundleCodes\s*=\s*new\(StringComparer\.OrdinalIgnoreCase\)/);
});

test('Burn permite retirar bundles anteriores durante actualizar y conserva la reparación de la misma versión', () => {
  const planStart = bootstrapper.indexOf('protected override void OnPlanRelatedBundle(');
  const planEnd = bootstrapper.indexOf('\n    protected override void ', planStart + 1);
  const planHandler = bootstrapper.slice(planStart, planEnd);
  const installPreserveGuard = planHandler.indexOf('string.Equals(currentOperation, "install"');
  const repairGuard = planHandler.indexOf('if (string.Equals(currentOperation, "repair"');
  const duplicateHandling = planHandler.indexOf('observedPlannedRelatedBundleCodes.Add(args.BundleCode)');

  assert.equal(installPreserveGuard, -1, 'una instalación de versión superior debe poder retirar el bundle previo');
  assert.ok(repairGuard >= 0 && duplicateHandling > repairGuard,
    'la reparación conserva solo el bundle de la misma versión antes de registrar limpiezas');
  assert.match(planHandler.slice(repairGuard, duplicateHandling), /sameVersionRelatedBundleCodes\.Contains\(args\.BundleCode\)/);
  assert.match(planHandler.slice(repairGuard, duplicateHandling), /args\.State = RequestState\.Present/);
});

test('Burn no lanza el helper post-install si falla la limpieza de un bundle relacionado', () => {
  const executeStart = bootstrapper.indexOf('protected override void OnExecutePackageComplete(');
  const executeEnd = bootstrapper.indexOf('\n    protected override void OnApplyComplete(', executeStart);
  const executeHandler = bootstrapper.slice(executeStart, executeEnd);
  const applyStart = bootstrapper.indexOf('protected override void OnApplyComplete(');
  const applyEnd = bootstrapper.indexOf('\n    protected override void ', applyStart + 1);
  const applyHandler = bootstrapper.slice(applyStart, applyEnd);

  assert.match(executeHandler, /relatedBundleCleanupFailed\s*=\s*true/);
  assert.match(executeHandler, /lastFailedPackageId\s*\?\?=/);
  const cleanupGuard = applyHandler.indexOf('if (relatedBundleCleanupFailed)');
  const postInstall = applyHandler.indexOf('RunPostInstallHelperAsync()');
  assert.ok(cleanupGuard >= 0 && cleanupGuard < postInstall, 'el cleanup fallido bloquea la declaración de éxito y el helper');
  assert.match(applyHandler.slice(cleanupGuard, postInstall), /FinalizeFailure/);
});

test('todos los flujos Installer Hub generan reportes bajo el perfil y publican la ruta calculada', () => {
  const flows = [
    ['installer-hub-e2e-docente-ci-', 'installer-hub-e2e-${{ github.run_id }}'],
    ['installer-hub-e2e-published-ci-', 'installer-hub-published-e2e-${{ github.run_id }}']
  ];

  for (const [folder, artifact] of flows) {
    assert.ok(workflow.includes(`Join-Path $env:USERPROFILE ('${folder}' + $env:INSTALLER_CI_RUN_ID + '-' + $env:INSTALLER_CI_RUN_ATTEMPT)`), `el flujo ${folder} prepara un reporte como hijo del perfil privado del runner y separa los reintentos`);
    assert.ok(workflow.includes('report_dir=$reportDir'), `el flujo ${folder} expone la ruta calculada para el upload`);
    assert.ok(workflow.includes(`name: ${artifact}`), `el flujo ${folder} mantiene el nombre del artefacto`);
    const artifactStart = workflow.indexOf(`name: ${artifact}`);
    const artifactBlock = workflow.slice(artifactStart, workflow.indexOf('\n      - name:', artifactStart + 1));
    assert.ok(artifactBlock.includes('path: ${{ steps.preparar_reporte_e2e.outputs.report_dir }}/'), `el upload ${folder} apunta al reporte que preparó el flujo`);
  }

  assert.doesNotMatch(workflow, /\$reportDir\s*=\s*["']reports[\\/]/);
  assert.doesNotMatch(workflow, /\$reportDir\s*=\s*Join-Path \$env:RUNNER_TEMP/);
  assert.equal((workflow.match(/id: preparar_reporte_e2e/g) ?? []).length, 2, 'cada E2E completa calcula una ruta privada una sola vez');
  assert.equal((workflow.match(/E2E_REPORT_DIR: \$\{\{ steps\.preparar_reporte_e2e\.outputs\.report_dir \}\}/g) ?? []).length, 3, 'los flujos local y draft y el E2E PDF consumen el reporte calculado');
  const evidenceUploads = workflow.match(/- name: Publicar evidencia[^\n]*\n\s+if: ([^\n]*)\n\s+uses: actions\/upload-artifact[^\n]*\n\s+with:\n\s+name: installer-hub-[^\n]*\n\s+path: \$\{\{ steps\.preparar_reporte_e2e\.outputs\.report_dir \}\}\//g) ?? [];
  assert.equal(evidenceUploads.length, 2, 'los dos flujos E2E completos conservan su upload de evidencia');
  assert.ok(evidenceUploads.every((block) => block.includes("steps.preparar_reporte_e2e.outputs.report_dir != ''")), 'nunca se pasa una ruta vacía al uploader de artefactos');
  assert.match(e2e, /Import-Module -Name \$reportDirectoryModule -Force -ErrorAction Stop/);
  assert.doesNotMatch(e2e, /Import-Module -LiteralPath/);
  assert.match(e2e, /Initialize-InstallerHubE2EReportDirectory -Path \$ReportDir/);
  assert.match(e2e, /GetTempPath\(\)/);
});

test('el módulo de reportes se importa con el parámetro real de Windows PowerShell', (t) => {
  if (process.platform !== 'win32') {
    t.skip('La validación de binding de Windows PowerShell se ejecuta en runner Windows.');
    return;
  }

  const modulePath = path.join(root, 'scripts', 'tests', 'installer-e2e-report-directory.psm1');
  const escapedModulePath = modulePath.replaceAll("'", "''");
  const command = [
    `$modulePath = '${escapedModulePath}'`,
    'Import-Module -Name $modulePath -Force -ErrorAction Stop',
    "if (-not (Get-Command Initialize-InstallerHubE2EReportDirectory -ErrorAction SilentlyContinue)) { exit 1 }"
  ].join('; ');
  const powershellPath = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(powershellPath, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command], {
    encoding: 'utf8',
    timeout: 20_000,
    windowsHide: true
  });

  assert.equal(result.error, undefined, `No se pudo validar Import-Module: ${result.error?.message ?? ''}`);
  assert.equal(result.status, 0, `Windows PowerShell no pudo cargar el módulo: ${result.stderr || result.stdout}`);
});

test('el guard del handoff conserva el rechazo de escritura para Users y grupos amplios', () => {
  assert.match(installerHubContracts, /\$untrustedSids = @\('S-1-1-0', 'S-1-5-11', 'S-1-5-32-545'\)/);
  assert.match(installerHubContracts, /\$rule\.AccessControlType -ne \[Security\.AccessControl\.AccessControlType\]::Allow/);
  assert.match(installerHubContracts, /permite escritura a una identidad local no confiable/);
});

test('upgrade E2E verifica el bundle oficial v1.2.3 y prepara su MSI extraído', () => {
  assert.match(e2e, /\[string\]\$BaselineBundlePath/);
  assert.match(e2e, /644984c84fc05c4ec1f3804bda9d20666d229f7bab23caeb3a9c767179c82913/);
  assert.match(e2e, /Get-FileHash -LiteralPath \$resolvedPath -Algorithm SHA256/);
  assert.match(e2e, /Assert-OfficialUpgradeBaseline -Path \$BaselinePath/);
  assert.match(e2e, /function Install-OfficialUpgradeBaselineMsi/);
  assert.match(e2e, /function Test-MsiPackageFile/);
  assert.match(e2e, /0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1/);
  assert.match(e2e, /wixCommand\.Source -ArgumentList @\('burn', 'extract'/);
  assert.match(e2e, /EvaluaPro-docente-local\.msi/);
  assert.match(e2e, /Where-Object \{ Test-MsiPackageFile -Path \$_.FullName \}/);
  assert.match(e2e, /Move-Item -LiteralPath \$baselineMsis\[0\]\.FullName -Destination \$baselineMsiPath/);
  assert.match(e2e, /REQUIRE_INSTALLER_HUB=1/);
  assert.match(e2e, /Install-OfficialUpgradeBaselineMsi -VerifiedBundlePath \$verifiedBaseline/);
  assert.match(e2e, /baselineVersion -ne \[version\]'1\.2\.3'/);
});

test('runner E2E recupera ExitCode del handle de Windows y falla si sigue siendo desconocido', () => {
  assert.match(e2e, /\$processHandle = \[IntPtr\]::Zero\s+try \{ \$processHandle = \[IntPtr\]\$process\.Handle \} catch \{\}\s+if \(-not \$process\.WaitForExit/);
  assert.match(e2e, /GetExitCodeProcess\(\$processHandle, \[ref\]\$nativeExitCode\)/);
  assert.match(e2e, /handle nativo del proceso no estuvo disponible antes de esperar su finalización/);
  assert.match(e2e, /No se pudo determinar ExitCode de \$Name mediante GetExitCodeProcess/);
  assert.doesNotMatch(e2e, /Falling back to 0 \(Success\)/);
});

test('el estado del App Host se inicializa antes de las lecturas y permite limpieza sin instancia', () => {
  const strictMode = e2e.indexOf('Set-StrictMode -Version Latest');
  const initialization = e2e.indexOf('$script:activeNativeAppHost = $null', strictMode);
  const firstRead = e2e.indexOf('if ($script:activeNativeAppHost)');
  const cleanupRead = e2e.indexOf('if ($script:activeNativeAppHost)', firstRead + 1);

  assert.ok(strictMode >= 0 && initialization > strictMode, 'el estado se define con StrictMode activo');
  assert.ok(firstRead > initialization && cleanupRead > firstRead, 'ninguna ruta lee el estado antes de inicializarlo');
  assert.match(e2e, /if \(-not \$identity\) \{\s*Add-Result -Area 'native-app-host' -Item \$Action -Ok \$true -Detail "no E2E-owned host was active/);
  assert.match(e2e, /if \(\$script:activeNativeAppHost\) \{\s*try \{\s*Invoke-InstalledAppHost -Action 'stop-all' -RunId 'finally-cleanup'/);
});

test('baseline legado valida version ARP sin InstallLocation solo con una entrada y payload aislado', () => {
  const getterStart = e2e.indexOf('function Get-InstalledProductVersion {');
  const getterEnd = e2e.indexOf('\nfunction Assert-OfficialUpgradeBaseline {', getterStart);
  const getter = e2e.slice(getterStart, getterEnd);

  assert.match(getter, /\$matchingEntries\.Count -gt 1/);
  assert.match(getter, /\$allEntries\.Count -eq 1[\s\S]{0,220}\[string\]::IsNullOrWhiteSpace\(\[string\]\$allEntries\[0\]\.installLocation\)/);
  assert.match(getter, /\$script:upgradingExistingInstall\s+-and\s+\$script:initialUninstallRegistryPaths -contains \[string\]\$allEntries\[0\]\.registryPath[\s\S]{0,300}evaluapro-native-dist-\*\.zip/);
  assert.match(getter, /\$script:isolatedBaselineUpgradeRun/);
  assert.match(getter, /\$newEntries\.Count -eq 1[\s\S]*?installLocation/);
  assert.match(getter, /Join-Path \$target 'EvaluaPro\.exe'/);
  assert.match(getter, /evaluapro-native-dist-\*\.zip/);
  assert.match(getter, /No existe una entrada MSI inequívoca/);
  assert.doesNotMatch(getter, /\)\[0\]/);
});

test('el upgrade aísla el archivo temporal de payload por versión de producto', () => {
  assert.match(appFilesWxs, /Name="\$\(var\.PayloadArchiveFileName\)"/);
  assert.match(msiBuild, /evaluapro-native-dist-\{0\}-\{1\}\.zip"\s*-f\s*\$payloadVersion,\s*\$effectiveVersionTag/);
  assert.match(msiBuild, /ExpectedNativePayloadArchiveName\s+\$docentePayloadArchiveFileName/);
  assert.match(nativeInstallerHelper, /GetVersionedPayloadArchiveName\(\)/);
  assert.match(nativeInstallerHelper, /AssemblyMetadataAttribute[\s\S]*?EvaluaProAppVersion[\s\S]*?AssemblyInformationalVersionAttribute[\s\S]*?evaluapro-native-dist-\{appVersion\}-\{hubVersion\}\.zip/);
  assert.match(e2e, /evaluapro-native-dist-\*\.zip/);
});

test('E2E conserva el log MSI verbose para diagnosticar propiedades de instalación del baseline', () => {
  assert.match(e2e, /upgrade-baseline-msi-install\.log/);
  assert.match(e2e, /'\/l\*v', \$quotedMsiInstallLog/);
  assert.match(e2e, /Copy-ArtifactIfExists -Path \$msiInstallLog/);
});

test('Copy-ArtifactIfExists tolera origen y destino iguales sin perder el artefacto', () => {
  const copyStart = e2e.indexOf('function Copy-ArtifactIfExists {');
  const copyEnd = e2e.indexOf('\nfunction Resolve-BundlePath {', copyStart);
  const copyHelper = e2e.slice(copyStart, copyEnd);

  assert.match(copyHelper, /\[IO\.Path\]::GetFullPath\(\(Resolve-Path -LiteralPath \$Path -ErrorAction Stop\)\.Path\)/);
  assert.match(copyHelper, /\[IO\.Path\]::GetFullPath\(\$target\)/);
  assert.match(copyHelper, /\[string\]::Equals\(\$sourceFullPath, \$targetFullPath, \[StringComparison\]::OrdinalIgnoreCase\)/);
  assert.match(copyHelper, /if \(-not \$script:artifacts\.Contains\(\$targetFullPath\)\) \{ \$script:artifacts\.Add\(\$targetFullPath\)/);
  assert.match(copyHelper, /return \$targetFullPath\s*\}\s*Copy-Item/);

  const responseStart = e2e.indexOf("$responsePath = Join-Path $ReportDir 'upgrade-baseline-post-install.response.json'");
  const responseEnd = e2e.indexOf("Add-Result -Area 'upgrade-baseline'", responseStart);
  const responseHandling = e2e.slice(responseStart, responseEnd);
  assert.match(responseHandling, /Copy-ArtifactIfExists -Path \$responsePath/);
  assert.match(responseHandling, /El helper escribe la respuesta directamente dentro de ReportDir/);
});

test('E2E normaliza la versión MSI de cuatro componentes al SemVer de tres', () => {
  assert.match(e2e, /function Normalize-InstallerProductVersion/);
  assert.match(e2e, /\[version\]::new\(\$Version\.Major, \$Version\.Minor, \$Version\.Build\)/);
  assert.match(e2e, /cuarto componente inesperado/);
  assert.match(e2e, /return \(Normalize-InstallerProductVersion -Version \$parsed\)/);
});

test('upgrade baseline construye un sobre v1 válido para post-install y conserva el payload QA aislado', () => {
  const requestPath = e2e.indexOf("$requestPath = Join-Path $ReportDir 'upgrade-baseline-post-install.request.json'");
  const requestStart = e2e.indexOf('$request = [ordered]@{', requestPath);
  const requestEnd = e2e.indexOf('[IO.File]::WriteAllText($requestPath', requestStart);
  assert.ok(requestPath >= 0 && requestStart > requestPath && requestEnd > requestStart, 'el runner genera la solicitud del baseline');
  const builder = e2e.slice(requestStart, requestEnd);
  const payloadStart = builder.indexOf('    payload = [ordered]@{');
  assert.ok(payloadStart > 0, 'los parámetros mutables deben quedar dentro de payload');
  const envelope = builder.slice(0, payloadStart);
  const payload = builder.slice(payloadStart);

  assert.match(envelope, /schemaVersion = 1/);
  assert.match(envelope, /operationId = \[guid\]::NewGuid\(\)\.ToString\('D'\)/);
  assert.match(envelope, /command = 'post-install'/);
  assert.match(envelope, /issuedAtUtc = \$now\.AddSeconds\(-1\)\.ToString\('o'\)/);
  assert.match(envelope, /expiresAtUtc = \$now\.AddMinutes\(5\)\.ToString\('o'\)/);
  assert.doesNotMatch(envelope, /^\s+(mode|flavorId|installDir|dataDir|config)\s*=/m);
  assert.match(payload, /mode = 'install'/);
  assert.match(payload, /flavorId = 'docente-local'/);
  assert.match(payload, /installDir = \[IO\.Path\]::GetFullPath\(\$installedRoot\)/);
  assert.match(payload, /dataDir = Join-Path \$installedRoot 'data'/);
  assert.match(payload, /config = \[ordered\]@\{/);
  assert.match(payload, /databaseUrl = 'file:C:\/ProgramData\/EvaluaPro\/data\/evaluapro\.db'/);
  assert.match(payload, /portalAlumnoApiKey = 'portal-key-shared'/);
  assert.match(e2e.slice(requestEnd, requestEnd + 200), /ConvertTo-Json -Depth 8/);
});

test('upgrade E2E prueba instalación baseline → versión candidata → datos SQLite conservados', () => {
  const baselineStart = e2e.indexOf('function Invoke-UpgradeBaselineFlow {');
  const baselineEnd = e2e.indexOf('\nfunction Resolve-InstalledSqlitePath {', baselineStart);
  const baselineFlow = e2e.slice(baselineStart, baselineEnd);
  const baselineInstall = baselineFlow.indexOf('Install-OfficialUpgradeBaselineMsi -VerifiedBundlePath $verifiedBaseline');
  const markerWrite = baselineFlow.indexOf("Invoke-UpgradeDataMarker -Action 'write' -Marker $marker");
  const candidateInstall = baselineFlow.indexOf('Invoke-PreviousVersionRelatedBundleUpgrade');
  const versionCheck = baselineFlow.indexOf("Get-InstalledProductVersion", candidateInstall);
  const markerVerify = baselineFlow.indexOf("Invoke-UpgradeDataMarker -Action 'verify' -Marker $marker", candidateInstall);
  assert.ok(baselineInstall >= 0 && baselineInstall < markerWrite);
  assert.doesNotMatch(baselineFlow, /Invoke-InstalledAppHost/, 'no inicia el App Host legado; prueba el ciclo de vida sobre el candidato');
  assert.match(baselineFlow, /Do not launch the legacy baseline App Host/);
  assert.match(e2e, /upgrade-baseline-post-install\.request\.json/);
  assert.match(e2e, /response\.ok/);
  assert.match(e2e, /official-msi-installed/);
  assert.ok(markerWrite < candidateInstall);
  assert.ok(candidateInstall < versionCheck && versionCheck < markerVerify);
  assert.match(e2e, /candidateVersion -gt \$baselineVersion/);
  assert.match(e2e, /finally\s*\{\s*try \{ Invoke-UpgradeDataMarker -Action 'remove'/);
  assert.match(e2e, /if \(\[string\]::IsNullOrWhiteSpace\(\$BaselineBundlePath\)\)/);
  assert.match(e2e, /Invoke-UpgradeBaselineFlow -BaselinePath \$BaselineBundlePath/);
  assert.match(e2e, /function Invoke-InstalledAppHost/);
  assert.match(e2e, /Wait-NativeDashboardHealth/);
  assert.doesNotMatch(baselineFlow, /Invoke-InstalledBroker/);
  assert.match(e2e, /\$databasePath = Resolve-InstalledSqlitePath/);
  assert.match(e2e, /Join-Path \$installedRoot 'runtime\\node\\node\.exe'/);
  assert.match(e2e, /function Get-ConfiguredInstalledSqlitePath/);
  assert.match(e2e, /BACKEND_DATABASE_URL\|DATABASE_URL/);
  assert.match(e2e, /Join-Path \$installedRoot 'data\\evaluapro\.db'/);
  assert.match(e2e, /La ruta SQLite del instalador está fuera de los destinos QA permitidos/);
  assert.match(e2e, /if \(\$databasePath -ne \$localDatabase\)/);
});

test('upgrade E2E acepta manifiesto legado solo antes de actualizar el baseline', () => {
  const installedStateStart = e2e.indexOf('function Test-InstalledState {');
  const installedStateEnd = e2e.indexOf('\nfunction ', installedStateStart + 1);
  const installedState = e2e.slice(installedStateStart, installedStateEnd);
  assert.match(installedState, /\$isLegacyBaseline = \$Phase -eq 'post-baseline-install'/);
  assert.match(installedState, /if \(\$isLegacyBaseline\) \{[\s\S]*?'scripts\\launcher-broker\.ps1'[\s\S]*?'EvaluaPro\.exe'[\s\S]*?\} else \{[\s\S]*?'apps\\backend\\dist\\index\.js'[\s\S]*?'scripts\\start-docente-native\.mjs'/);
  assert.match(installedState, /\$hasNoLegacyCritical = \$isLegacyBaseline -or/);
  assert.match(installedState, /expectation=\{1\}/);
});

test('upgrade E2E verifica keyring OMR instalado sin exponer secretos', () => {
  const installedStateStart = e2e.indexOf('function Test-InstalledState {');
  const installedStateEnd = e2e.indexOf('\nfunction ', installedStateStart + 1);
  const installedState = e2e.slice(installedStateStart, installedStateEnd);
  assert.match(installedState, /-Item 'omr-signing-config'/);
  assert.match(installedState, /activeKeyInRing/);
  assert.match(installedState, /\$activeSecret -cne \[string\]\$envValues\['JWT_SECRETO'\]/);
  const resultDetail = installedState.match(/-Detail \("activeKeyId=\{0\}[\s\S]*?\n\s*\$activeKeyId, \$keyRingValid, \$activeKeyInRing, \(\$activeSecret -cne \[string\]\$envValues\['JWT_SECRETO'\]\)\)/)?.[0] || '';
  assert.ok(resultDetail, 'el E2E reporta solo identificador y estados booleanos');
  assert.doesNotMatch(resultDetail, /"[^"\r\n]*\$activeSecret|OMR_QR_HMAC_SECRETS_JSON/);
});

test('CI descarga y verifica el baseline v1.2.3 oficial y lo pasa al runner upgrade', () => {
  assert.match(workflow, /- name: Determinar si aplica upgrade desde v1\.2\.3\s+id: upgrade_gate\s+if: github\.event_name == 'pull_request' \|\| startsWith\(github\.ref, 'refs\/tags\/hub-v'\) \|\| github\.event_name == 'workflow_dispatch' \|\| \(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\)/);
  assert.match(workflow, /releases\/download\/v1\.2\.3\/' \+ \$baselineName/);
  assert.match(workflow, /\$baselineName = 'EvaluaPro-InstallerHub-docente-local-v1\.2\.3\.exe'/);
  assert.match(workflow, /\$baselineVersion = \[version\]'1\.2\.3'/);
  assert.match(workflow, /steps\.upgrade_gate\.outputs\.required == 'true'/);
  assert.match(workflow, /download-github-release-asset\.ps1/);
  assert.match(workflow, /-ExpectedLength 249491600 -ExpectedSha256 \$expectedHash/);
  assert.doesNotMatch(workflow, /Invoke-WebRequest -Uri \$baselineUrl -OutFile/);
  assert.match(workflow, /Get-FileHash -LiteralPath \$baselinePath -Algorithm SHA256/);
  assert.match(workflow, /644984c84fc05c4ec1f3804bda9d20666d229f7bab23caeb3a9c767179c82913/);
  assert.match(workflow, /\$runnerArgs \+= @\('-BaselineBundlePath', \$env:BASELINE_BUNDLE_PATH\)/);
  assert.match(workflow, /\$required = \$candidateVersion -gt \$baselineVersion/);
});

test('smoke GUI cierra y confirma la salida de todo proceso Installer Hub que él mismo inició', () => {
  const smokeStart = workflow.indexOf('- name: Smoke GUI del bundle Burn publico empaquetado');
  const smokeEnd = workflow.indexOf('- name: Etapa hash/manifest de release instalador', smokeStart);
  const smoke = workflow.slice(smokeStart, smokeEnd);

  assert.ok(smokeStart >= 0 && smokeEnd > smokeStart, 'el workflow conserva el smoke GUI de empaquetado');
  assert.match(smoke, /Get-CimInstance Win32_Process -ErrorAction Stop/);
  assert.match(smoke, /EvaluaPro-InstallerHub\*\.exe/);
  assert.match(smoke, /EvaluaPro\.BurnBootstrapperApp\.exe/);
  assert.match(smoke, /runner ya tenía procesos Installer Hub antes del smoke/);
  assert.match(smoke, /\$startupDeadline = \(Get-Date\)\.AddSeconds\(15\)/);
  assert.match(smoke, /EvaluaPro\.BurnBootstrapperApp\.exe' -and \$_.ProcessId -notin/);
  assert.match(smoke, /no mantuvo activo EvaluaPro\.BurnBootstrapperApp\.exe tras el arranque/);
  assert.match(smoke, /La interfaz WPF del Installer Hub se cerró antes del smoke timeout/);
  assert.match(smoke, /taskkill\.exe \/PID \$\(\$proc\.Id\) \/T \/F/);
  assert.match(smoke, /\$deadline = \(Get-Date\)\.AddSeconds\(30\)/);
  assert.match(smoke, /taskkill\.exe \/PID \$\(\$smokeProcess\.ProcessId\) \/T \/F/);
  assert.match(smoke, /Get-ActiveInstallerHubProcess \| Where-Object \{ \$_.ProcessId -notin/);
  assert.match(smoke, /smoke dejó procesos Installer Hub activos tras el cierre del árbol/);
  assert.match(smoke, /SMOKE_BURN_REMAINING_PROCESSES:/);
  assert.match(smoke, /\$global:LASTEXITCODE = 0/);
});

test('preflight E2E identifica nombre y PID cuando detecta un Installer Hub activo', () => {
  assert.match(e2e, /\$activeInstallerHubProcessDetails = \(\$activeInstallerHubProcesses \| ForEach-Object \{ "\{0\}:\{1\}" -f \$_.ProcessName, \$_.Id \}\) -join ', '/);
  assert.match(e2e, /Add-Result -Area 'preflight' -Item 'no-active-installer-hub' -Ok \(\$activeInstallerHubProcesses\.Count -eq 0\) -Detail \$activeInstallerHubProcessDetails/);
  assert.match(e2e, /Hay procesos Installer Hub activos: \$activeInstallerHubProcessDetails/);
});

test('runner consume la ruta exacta del manifiesto validado y rechaza ausencia o esquema inválido', () => {
  assert.match(e2e, /\[string\]\$ReleaseManifestPath\s*=\s*''/);
  assert.match(e2e, /Resolve-Path -LiteralPath \$ReleaseManifestPath -ErrorAction Stop/);
  assert.match(e2e, /No existe el manifiesto de release validado/);
  assert.match(e2e, /no cumple el esquema esperado \(version\/build\/flavors\)/);
  assert.match(workflow, /'-ReleaseManifestPath', \(Join-Path \$env:GITHUB_WORKSPACE 'dist\\installer\\EvaluaPro-release-manifest\.json'\)/);
  assert.equal((workflow.match(/'-ReleaseManifestPath', \(Join-Path \$env:GITHUB_WORKSPACE/g) ?? []).length, 2,
    'las dos E2E completas consumen la ruta única del manifiesto del bundle probado');
});

test('runner acepta el EXE publicado con SHA obligatorio y CRC32 opcional', () => {
  assert.match(e2e, /\[string\]\$CandidateBundlePath/);
  assert.match(e2e, /Resolve-Path -LiteralPath \$CandidateBundlePath/);
  assert.match(e2e, /if \(Test-Path -LiteralPath \$crcPath\)/);
  assert.match(e2e, /No se publicó CRC32; SHA-256 es obligatorio y se verificó/);
  assert.doesNotMatch(e2e, /if \(-not \(Test-Path -LiteralPath \$crcPath\)\) \{ throw "No existe CRC32/);
});

test('runner protege ProgramData y aísla la SQLite recién creada por el baseline', () => {
  assert.match(e2e, /sharedProgramDataSqliteArtifactsAtStart = @\([\s\S]+?-wal'[\s\S]+?'-shm'[\s\S]+?'-journal'/);
  assert.match(e2e, /sharedProgramDataDatabaseExistedAtStart = \$script:sharedProgramDataSqliteArtifactsAtStart\.Count -gt 0/);
  assert.match(e2e, /shared-programdata-sqlite-unchanged/);
  assert.match(e2e, /Se rechaza mover una SQLite de ProgramData preexistente/);
  assert.match(e2e, /SQLite preexistente se preservará por SHA-256/);
  assert.match(e2e, /function Set-QAIsolatedSqlite/);
  assert.match(e2e, /sharedProgramDataDatabaseExistedAtStart\)\s*\{\s*throw/);
  assert.match(e2e, /foreach \(\$suffix in @\('', '-wal', '-shm', '-journal'\)\)/);
  const baselineInstall = e2e.indexOf('Install-OfficialUpgradeBaselineMsi -VerifiedBundlePath $verifiedBaseline');
  const isolateBaseline = e2e.indexOf('Set-QAIsolatedSqlite | Out-Null', baselineInstall);
  const baselineState = e2e.indexOf("Test-InstalledState -Phase 'post-baseline-install'", baselineInstall);
  assert.ok(baselineInstall >= 0 && isolateBaseline > baselineInstall && isolateBaseline < baselineState);
  assert.match(e2e, /operationalConfigOriginalBytes/);
  assert.match(e2e, /operationalConfigExistedAtStart -and \(-not \$currentProfileExists -or \$currentProfileOwnedByQa\)/);
  assert.match(e2e, /Perfil operativo previo restaurado tras la prueba QA/);
  assert.match(e2e, /Move-Item -LiteralPath \$move\.destination -Destination \$move\.source/);
});

test('tutorial y capturas de una E2E fallida se quedan dentro del reporte QA', () => {
  assert.match(e2e, /Set-Content -Path \$tutorialPath/);
  assert.doesNotMatch(e2e, /Copy-Item -LiteralPath \$tutorialPath -Destination .*installer-hub-docente-e2e\.md/);
});

test('la evidencia visual del Installer Hub valida PNG, dimensiones, píxeles y huella', () => {
  const xaml = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml'), 'utf8');
  assert.match(e2e, /function Get-VisualScreenshotEvidence/);
  assert.match(e2e, /System\.Drawing\.Bitmap\]::FromFile\(\$Path\)/);
  assert.match(e2e, /distinctSamples\.Count -lt 8/);
  assert.match(e2e, /requestedWindowSize/);
  assert.match(e2e, /actualCaptureSize/);
  assert.match(e2e, /requestHonored/);
  assert.match(e2e, /valid = \(-not \$requestedWindowSize -or \(\$bitmap\.Width -eq \$RequestedWidth -and \$bitmap\.Height -eq \$RequestedHeight\)\)/);
  assert.match(e2e, /Get-FileHash -LiteralPath \$Path -Algorithm SHA256/);
  assert.match(e2e, /Where-Object \{ -not \$_\.valid \}/);
  assert.match(e2e, /CopyFromScreen\(\$captureRect\.X, \$captureRect\.Y, 0, 0, \$bitmap\.Size\)/);
  assert.doesNotMatch(e2e, /PrintWindow/);
  assert.match(e2e, /Monitores: \$availableScreens/);
  assert.match(e2e, /sha256Required = \$true/);
  assert.match(e2e, /RequestedWidth 980 -RequestedHeight 700/);
  assert.match(e2e, /\[System\.Windows\.Automation\.AutomationElement\]\$Window/);
  assert.match(e2e, /\$handle = \[IntPtr\]\$Window\.Current\.NativeWindowHandle/);
  assert.match(e2e, /Resize-WindowForEvidence -Window \$window -Width 980 -Height 700/);
  assert.doesNotMatch(e2e, /Resize-WindowForEvidence -Process \$process/);
  assert.match(e2e, /ejecutar-solicitud-980x700/);
  assert.match(e2e, /viewport = \[ordered\]@\{ width = 980; height = 700; basis = 'minimum-documented-by-DESIGN\.md' \}/);
  assert.doesNotMatch(e2e, /Resize-WindowForEvidence -Process \$process -Width 1280 -Height 720/);
  assert.match(xaml, /Width="1320"/);
  assert.match(xaml, /Height="880"/);
  assert.match(xaml, /MinWidth="980"/);
  assert.match(xaml, /MinHeight="700"/);
});

test('E2E valida el preflight antes de instalar y reconoce la actualización aislada desde baseline', () => {
  assert.match(e2e, /\$candidateBundleVerified = -not \[string\]::IsNullOrWhiteSpace\(\$bundlePath\)/);
  assert.match(e2e, /\$script:isolatedBaselineUpgradeRun = \$candidateBundleVerified -and \$baselineBundleExists/);
  assert.match(e2e, /\$validInstallMode = \$isolatedCandidateRun -or \$isolatedBaselineUpgradeRun -or \$script:upgradingExistingInstall/);
  const invalidModeGuard = e2e.indexOf('if (-not $validInstallMode)');
  const installInvocation = e2e.indexOf('Invoke-PreviousVersionRelatedBundleUpgrade', invalidModeGuard);
  assert.ok(invalidModeGuard >= 0 && installInvocation > invalidModeGuard, 'un modo no reconocido debe abortar antes de cambiar la instalación');
  assert.match(e2e, /try \{ Save-Report -Status 'failed' \} catch/);
});

test('release valida el asset descargado desde GitHub antes de hacer público el release', () => {
  const releaseJob = workflow.match(/publish_installer_release:[\s\S]*?(?=\n  [a-z0-9_]+:|$)/)?.[0] ?? '';
  const checkoutIndex = releaseJob.indexOf('uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803');
  const artifactDownloadIndex = releaseJob.indexOf('uses: actions/download-artifact@');
  const manifestValidationIndex = releaseJob.indexOf('node scripts/release/installer-release-manifest.mjs');
  assert.ok(checkoutIndex >= 0 && checkoutIndex < artifactDownloadIndex, 'el publisher prepara el checkout antes de descargar artifacts');
  assert.match(releaseJob, /ref:\s*\$\{\{\s*inputs\.source_sha\s*\|\|\s*github\.sha\s*\}\}/, 'el checkout corresponde al SHA candidato explícito o al SHA del workflow');
  assert.ok(artifactDownloadIndex > checkoutIndex && manifestValidationIndex > artifactDownloadIndex, 'la validación usa script del checkout y manifest del artefacto');
  assert.match(workflow, /draft: true/);
  assert.match(workflow, /post_publish_installer_e2e:/);
  assert.match(workflow, /needs: \[installer_windows, publish_installer_release, reuse_installer_candidate, installer_windows_build\]/);
  assert.match(workflow, /outputs:\s+release_id: \$\{\{ steps\.publish_release\.outputs\.id \}\}/);
  assert.match(workflow, /if \("hub-v\$packageVersion" -ne \$tag\)/);
  assert.match(workflow, /CandidateBundlePath/);
  assert.match(workflow, /\$candidateAsset\.url/);
  assert.match(workflow, /-ExpectedLength \(\[long\]\$candidateAsset\.size\) -ExpectedSha256 \$digestMatch\.Groups\[1\]\.Value -GitHubApiAsset/);
  assert.match(workflow, /assetDigest/);
  assert.match(workflow, /SHA-256 del EXE no coincide con el digest de GitHub/);
  assert.match(workflow, /draft=false/);
  assert.match(workflow, /finalize_installer_release:/);
  assert.match(workflow, /needs: \[publish_installer_release, post_publish_installer_e2e\]/);
  assert.match(workflow, /Publicar evidencia E2E del asset descargado/);
});

test('las E2E de release descargan y validan el manifiesto antes de invocar el runner', () => {
  const jobs = workflow.split(/(?=^  [a-z0-9_]+:)/m);
  const cases = [
    ['post_publish_installer_e2e', 'Descargar y verificar EXE y sidecar desde el release draft']
  ];

  for (const [jobName, stepName] of cases) {
    const job = jobs.find((section) => section.startsWith(`  ${jobName}:`));
    assert.ok(job, `Debe existir el job ${jobName}`);
    const downloadStepStart = job.indexOf(`- name: ${stepName}`);
    const downloadStepEnd = job.indexOf('\n      - name:', downloadStepStart + 1);
    const downloadStep = job.slice(downloadStepStart, downloadStepEnd < 0 ? job.length : downloadStepEnd);
    const runnerStep = job.indexOf('E2E completa');

    assert.ok(downloadStepStart >= 0 && runnerStep > downloadStepStart, `${jobName} prepara manifiesto antes del E2E`);
    assert.match(downloadStep, /\$manifestAsset\s*=\s*@\(\$release\.assets\s*\|\s*Where-Object\s*\{\s*\$_.name\s*-eq\s*'EvaluaPro-release-manifest\.json'/);
    assert.match(downloadStep, /\$releaseManifestPath\s*=\s*Join-Path\s+\$env:GITHUB_WORKSPACE\s+'dist\\installer\\EvaluaPro-release-manifest\.json'/);
    assert.match(downloadStep, /-Destination\s+\$releaseManifestPath\s+-ExpectedLength\s+\(\[long\]\$manifestAsset\.size\)\s+-ExpectedSha256\s+\$manifestDigest\.Groups\[1\]\.Value/);
    assert.match(downloadStep, /\$releaseManifest\.version\s*-ne\s*\$packageVersion/);
    assert.match(downloadStep, /\$releaseManifest\.hubVersion\s*-ne\s*\$packageVersion/);
    assert.match(downloadStep, /\$releaseManifest\.appVersion\s*-ne\s*\[string\]\(Get-Content -Raw -LiteralPath 'config\/app-version\.json' \| ConvertFrom-Json\)\.version/);
    assert.match(downloadStep, /\$releaseManifest\.build\.commit\s*-ne\s*\[string\]\$release\.target_commitish/);
    assert.match(downloadStep, /\$releaseManifest\.flavors\[0\]\.flavorId\s*-ne\s*'docente-local'/);
  }
});

test('la E2E completa del borrador instala WiX para extraer el baseline', () => {
  const jobs = workflow.split(/(?=^  [a-z0-9_]+:)/m);
  for (const jobName of ['post_publish_installer_e2e']) {
    const job = jobs.find((section) => section.startsWith(`  ${jobName}:`));
    assert.ok(job, `Debe existir el job ${jobName}`);
    assert.match(job, /actions\/setup-dotnet@[a-f0-9]{40}/);
    assert.match(job, /dotnet-version:\s*10\.0\.x/);
    assert.match(job, /dotnet tool install --global wix --version 7\.0\.0/);
    assert.match(job, /wix eula accept wix7/);
    assert.match(job, /GITHUB_PATH/);
    assert.ok(job.indexOf('Instalar WiX CLI estable para la E2E') < job.indexOf('E2E completa'));
  }
});

test('las PR ejecutan y conservan la E2E GUI real del Installer Hub y la descarga PDF en Edge', () => {
  const pullRequestGate = /github\.event_name\s*==\s*'pull_request'\s*\|\|\s*startsWith\(github\.ref,\s*'refs\/tags\/hub-v'\)\s*\|\|\s*github\.event_name\s*==\s*'workflow_dispatch'\s*\|\|\s*\(github\.event_name\s*==\s*'push'\s*&&\s*github\.ref\s*==\s*'refs\/heads\/main'\)/;
  for (const stepName of [
    'Instalar Chromium para la E2E docente completa',
    'Instalar Microsoft Edge para validar el PDF en GUI',
    'Determinar si aplica upgrade desde v1.2.3',
    'Preparar ruta privada para evidencia E2E',
    'E2E completa sobre el bundle docente que se publicará',
    'E2E visual de vista y descarga PDF en Edge'
  ]) {
    const stepStart = workflow.indexOf(`- name: ${stepName}`);
    assert.ok(stepStart >= 0, `Debe existir el paso ${stepName}`);
    const stepEnd = workflow.indexOf('\n      - name:', stepStart + 1);
    const step = workflow.slice(stepStart, stepEnd < 0 ? workflow.length : stepEnd);
    assert.match(step, pullRequestGate, `La PR debe ejecutar ${stepName}`);
  }
  const evidenceUpload = workflow.slice(workflow.indexOf('- name: Publicar evidencia de la E2E completa'));
  assert.match(evidenceUpload, /github\.event_name\s*==\s*'pull_request'/, 'la evidencia GUI debe conservarse para revisión del PR');
});

test('el E2E PDF instala Poppler fijado y valida pdftoppm antes de abrir Edge', () => {
  const stepName = 'Instalar Poppler fijado para renderizar la vista previa PDF';
  const stepStart = workflow.indexOf(`- name: ${stepName}`);
  assert.ok(stepStart >= 0, 'la E2E PDF debe instalar explícitamente su renderizador');
  const stepEnd = workflow.indexOf('\n      - name:', stepStart + 1);
  const step = workflow.slice(stepStart, stepEnd < 0 ? workflow.length : stepEnd);
  const visualStep = workflow.indexOf('- name: E2E visual de vista y descarga PDF en Edge');

  assert.ok(stepStart < visualStep, 'Poppler debe estar disponible antes de invocar Playwright');
  assert.match(step, /event_name\s*==\s*'pull_request'[\s\S]*workflow_dispatch/);
  assert.match(step, /26\.09\.0-0/);
  assert.match(step, /\$downloadUri\s*=\s*"https:\/\/github\.com\/oschwartz10612\/poppler-windows\/releases\/download\/v\$version\/Release-\$version\.zip"/);
  assert.match(step, /7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0/);
  assert.match(step, /Get-FileHash[\s\S]*SHA256/);
  assert.match(step, /Expand-Archive/);
  assert.match(step, /pdftoppm\.exe/);
  assert.match(step, /Start-Process[\s\S]*-ArgumentList\s*'-v'[\s\S]*-RedirectStandardOutput[\s\S]*-RedirectStandardError/);
  assert.match(step, /versionProcess\.ExitCode[\s\S]*pdftoppm version/);
  assert.match(step, /GITHUB_PATH/);
});

test('el build candidato y QA caben en la ventana del gate estable previo a publicación', () => {
  const tagGuard = fs.readFileSync(path.join(root, '.github', 'workflows', 'tag-release-guard.yml'), 'utf8');
  const stableGate = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-stable-gate.yml'), 'utf8');
  const installerBuildTimeout = Number(workflow.match(/installer_windows_build:[\s\S]*?timeout-minutes:\s*(\d+)/)?.[1]);
  const publishTimeout = Number(workflow.match(/publish_installer_release:[\s\S]*?timeout-minutes:\s*(\d+)/)?.[1]);
  const releaseWindow = installerBuildTimeout + publishTimeout;
  const tagAttempts = Number(tagGuard.match(/max_attempts=(\d+)/)?.[1]);
  const tagTimeout = Number(tagGuard.match(/timeout-minutes:\s*(\d+)/)?.[1]);
  const stableTimeout = Number(stableGate.match(/timeout-minutes:\s*(\d+)/)?.[1]);

  assert.equal(installerBuildTimeout, 180);
  assert.ok(tagAttempts * 30 / 60 >= releaseWindow, 'tag guard debe esperar build/E2E y publicación');
  assert.ok(tagTimeout >= tagAttempts * 30 / 60 + 10, 'timeout del tag guard debe incluir margen');
  assert.ok(stableTimeout >= installerBuildTimeout + 90, 'gate estable debe dejar margen para build candidato y QA completa');
  assert.match(stableGate, /run-id:\s*\$\{\{ steps\.candidate\.outputs\.installer_run_id \}\}/);
  assert.doesNotMatch(stableGate.slice(0, stableGate.indexOf('validate-stable-promotion.mjs')), /gh release download/);
});

test('Burn omite únicamente la restauración forzada del Hub anterior en el upgrade MSI local', () => {
  const start = bootstrapper.indexOf('protected override void OnPlanRestoreRelatedBundle(');
  assert.ok(start >= 0);
  const handler = bootstrapper.slice(start, bootstrapper.indexOf('\n    protected override void ', start + 1));
  for (const condition of [
    'args.State == RequestState.ForcePresent', 'currentOperation == "install"',
    'ResolveRequestedFlavorId() == "docente-local"', 'installationExistedBeforeOperation',
    '!msiInstalled', 'upgradeProducts.Count == 1', 'olderBundleCodes.Count == 1',
    'olderBundleCodes.Contains(args.BundleCode)'
  ]) {
    assert.ok(handler.includes(condition) && handler.indexOf(condition) < handler.indexOf('args.State = RequestState.None;'), condition);
  }
  assert.doesNotMatch(handler, /args\.State = RequestState\.(Absent|ForceAbsent)/);
});

test('SPEC-184 REQ-003: el manifiesto nativo exige el verificador y rechaza otros PS1 y VBS', { skip: process.platform !== 'win32' }, () => {
  const start = e2e.indexOf('$requiredCriticalPaths = if ($isLegacyBaseline)');
  const end = e2e.indexOf('$buildAligned = $isLegacyBaseline', start);
  assert.ok(start >= 0 && end > start);
  const command = String.raw`
    $ErrorActionPreference = 'Stop'
    function Test-ManifestPaths($paths, $isLegacyBaseline) {
      $critical = @($paths | ForEach-Object { [pscustomobject]@{ path = $_; exists = $true } })
      ${e2e.slice(start, end)}
      return ($hasRequiredCritical -and $hasNoLegacyCritical)
    }
    $installedManifest = @{ app = @{ version = '1.2.37' } }
    $isLegacyBaseline = $false
    ${e2e.slice(start, e2e.indexOf('$missingCritical =', start))}
    $native = @($requiredCriticalPaths | ForEach-Object { $_.Replace('\','/') })
    if (!(Test-ManifestPaths $native $false)) { throw 'rechazo del manifiesto nativo' }
    $withoutVerifier = @($native | Where-Object { $_ -ne 'scripts/verify-update-installer-signature.ps1' })
    if (Test-ManifestPaths $withoutVerifier $false) { throw 'verificador ausente' }
    foreach ($extra in 'scripts/launcher-tray.ps1','scripts/legacy.VBS','other/verify-update-installer-signature.ps1') {
      if (Test-ManifestPaths ($native + $extra) $false) { throw $extra }
    }
    $withoutBackup = @($native | Where-Object { $_ -ne 'scripts/backup-update-sqlite.mjs' })
    if (Test-ManifestPaths $withoutBackup $false) { throw 'copia SQLite ausente en 1.2.37' }
    $installedManifest.app.version = '1.2.36'
    if (!(Test-ManifestPaths $withoutBackup $false)) { throw 'rechazo de 1.2.36' }
    $isLegacyBaseline = $true
    ${e2e.slice(start, e2e.indexOf('$missingCritical =', start))}
    if (!(Test-ManifestPaths $requiredCriticalPaths $true)) { throw 'rechazo de la base anterior' }
  `;
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    windowsHide: true, encoding: 'utf8', timeout: 15000
  });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const appHost = fs.readFileSync(path.join(root, 'packaging/app-host/MainWindow.xaml.cs'), 'utf8');
const appEntry = fs.readFileSync(path.join(root, 'packaging/app-host/App.xaml.cs'), 'utf8');
const bootstrapper = fs.readFileSync(path.join(root, 'packaging/wix/BurnBootstrapperApp/EvaluaProBootstrapperApplication.cs'), 'utf8');
const nativeHelper = fs.readFileSync(path.join(root, 'packaging/wix/BurnBootstrapperApp/NativeInstallerHelper.cs'), 'utf8');

test('el Hub confiable y la descarga usan staging fuera de la instalación', () => {
  const resolver = appHost.match(/private static IReadOnlyList<string> GetTrustedStagedHubPaths\(\)[\s\S]*?\n    \}/)?.[0] ?? '';
  const download = appHost.match(/private async Task<bool> DownloadAndOpenLatestInstallerHubAsync\(string requestedVersion\)[\s\S]*?\n    private static Uri ResolveReleaseAsset/)?.[0] ?? '';
  assert.match(resolver, /"EvaluaProInstaller",\s*"installer-hub",\s*"updates"/);
  assert.match(download, /"EvaluaProInstaller",\s*"installer-hub",\s*"updates",\s*requestedVersion/);
  assert.doesNotMatch(download, /"EvaluaPro",\s*"updates"/);
});

test('el Hub detiene de forma verificada el AppHost antes de aplicar el plan', () => {
  const planComplete = bootstrapper.match(/protected override void OnPlanComplete\(PlanCompleteEventArgs args\)[\s\S]*?\n    protected override void OnProgress/)?.[0] ?? '';
  const continuation = bootstrapper.match(/private void BeginApplyAfterDesktopShutdown\(\)[\s\S]*?\n    private void StartPlannedApply/)?.[0] ?? '';
  const apply = bootstrapper.match(/private void StartPlannedApply\(\)[\s\S]*?\n    protected override void OnProgress/)?.[0] ?? '';
  assert.match(planComplete, /BeginApplyAfterDesktopShutdown\(\)/);
  assert.match(continuation, /Task\.Run\(\(\) => NativeInstallerHelper\.RequestAndWaitForDesktopHost\(/);
  assert.match(continuation, /StartPlannedApply\(\)/);
  assert.match(apply, /engineHandle\?\.Apply\(/);
  assert.match(continuation, /FinalizeFailure\(/);
});

test('el helper vuelve a verificar el AppHost propio antes de tocar el payload', () => {
  const install = nativeHelper.match(/private static object InstallOrRepair\([\s\S]*?\n    private static object PreserveAfterUninstall/)?.[0] ?? '';
  const uninstall = nativeHelper.match(/private static object PreserveAfterUninstall\([\s\S]*?\n    private static /)?.[0] ?? '';
  const shutdown = nativeHelper.match(/internal static void RequestAndWaitForDesktopHost\(string root\)[\s\S]*?\n    private static bool IsExpectedDesktopHostRunning/)?.[0] ?? '';
  assert.match(install, /RequestAndWaitForDesktopHost\(targetDir\);[\s\S]*?StopOwnedNodeProcesses\(targetDir\);/);
  assert.match(uninstall, /RequestAndWaitForDesktopHost\(targetDir\);[\s\S]*?StopOwnedNodeProcesses\(targetDir\);/);
  assert.match(shutdown, /NamedPipeClientStream\("\."/);
  assert.match(shutdown, /writer\.WriteLine\("shutdown"\)/);
  assert.match(shutdown, /CloseMainWindow\(\)/);
  assert.match(shutdown, /WaitForDesktopHostExit\(/);
  assert.match(appEntry, /EvaluaPro-Desktop-\{digest\}/);
  assert.match(shutdown, /EvaluaPro-Desktop-\{digest\}/);
  assert.match(shutdown, /MainModule\?\.FileName/);
  assert.match(shutdown, /StartTime\.ToUniversalTime\(\)\.Ticks/);
  assert.doesNotMatch(shutdown, /process\.Kill\(|target\.Kill\(/);
});

test('un commit aplicado no entra en rollback si solo falla la limpieza del respaldo', () => {
  const install = nativeHelper.match(/private static object InstallOrRepair\([\s\S]*?\n    private static object PreserveAfterUninstall/)?.[0] ?? '';
  const cleanup = nativeHelper.match(/private static bool TryDeleteCommittedTransaction\(string transactionDir\)[\s\S]*?\n    private static /)?.[0] ?? '';
  const recovery = nativeHelper.match(/private static void RecoverTransaction\(string root\)[\s\S]*?\n    private static void WriteJournal/)?.[0] ?? '';
  assert.match(install, /State = "committed"[\s\S]*?transactionStarted = false;[\s\S]*?TryDeleteCommittedTransaction\(transactionDir\)/);
  assert.match(install, /"transactionPending"\]\s*=\s*transactionPending/);
  assert.match(cleanup, /Directory\.Delete\(backupPath, recursive: true\)[\s\S]*?File\.Delete\(journalPath\)/);
  assert.match(cleanup, /catch \(IOException\)[\s\S]*?return false/);
  assert.match(cleanup, /catch \(UnauthorizedAccessException\)[\s\S]*?return false/);
  assert.match(recovery, /journal\.State is "committed" or "recovered"[\s\S]*?TryDeleteCommittedTransaction\(transactionDir\)/);
});

test('el generador del manifiesto dispone el stream del que calcula el hash', () => {
  const manifest = nativeHelper.match(/private static object CreateInstallationManifest\([\s\S]*?\n    private static void ValidateInstallationManifest/)?.[0] ?? '';
  assert.match(manifest, /using var stream = File\.OpenRead\(full\)/);
  assert.match(manifest, /SHA256\.HashData\(stream\)/);
  assert.doesNotMatch(manifest, /SHA256\.HashData\(File\.OpenRead\(full\)\)/);
});

/**
 * installer-hub-contract.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const burnBootstrapperProjectPath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaPro.BurnBootstrapperApp.csproj');
const burnBootstrapperSourcePath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaProBootstrapperApplication.cs');
const burnBootstrapperWindowPath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml');
const burnBootstrapperWindowCodePath = path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs');
const designDocPath = path.join(root, 'docs', 'DESIGN.md');
const installerHubUiLifecyclePath = path.join(root, 'scripts', 'tests', 'installer-hub-ui-lifecycle.ps1');
const installerHubE2eDocentePath = path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1');
const vmE2eLauncherPath = path.join(root, 'scripts', 'ci', 'run-e2e-launcher.ps1');
const vmE2eInVmPath = path.join(root, 'scripts', 'ci', 'run-e2e-in-vm.ps1');
const hostCanaryLauncherPath = path.join(root, 'scripts', 'ci', 'run-e2e-host-canary.ps1');
const autoE2eLauncherPath = path.join(root, 'scripts', 'ci', 'run-e2e-auto.ps1');
const qaSecretSetupPath = path.join(root, 'scripts', 'ci', 'set-e2e-qa-secret.ps1');
const burnHelperPath = path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1');
const installerHubContractsModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubContracts.psm1');
const installerE2EReportDirectoryModulePath = path.join(root, 'scripts', 'tests', 'installer-e2e-report-directory.psm1');
const installerHubTransactionModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubTransaction.psm1');
const installerHubPayloadModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubPayload.psm1');
const installerHubVerificationModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubVerification.psm1');

function contrastRatio(foreground, background) {
  const luminance = (color) => {
    const hex = color.slice(1);
    const channels = (hex.length === 8 ? hex.slice(2) : hex).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255);
    const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}
const installerHubBundleGuardPath = path.join(root, 'scripts', 'assert-installer-hub-bundle.ps1');
const operationalConfigModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'OperationalConfig.psm1');
const licenseSecurityModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'LicenseClientSecurity.psm1');
const prereqInstallerModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqInstaller.psm1');

function getAvailablePowerShell() {
  const candidates = process.platform === 'win32'
    ? ['pwsh.exe', 'pwsh', 'powershell.exe']
    : ['pwsh', 'powershell'];

  for (const command of candidates) {
    try {
      const versionOutput = execFileSync(command, ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 12_000
      });
      const major = Number.parseInt(String(versionOutput || '').trim(), 10);
      if (!Number.isFinite(major) || major < 5) {
        continue;
      }
      return command;
    } catch {
      // try next candidate
    }
  }

  return '';
}

function runPowerShellArgs(args, { nonInteractive = false } = {}) {
  const shell = getAvailablePowerShell();
  if (!shell) {
    return { skipped: true, stdout: '', stderr: '', status: 0 };
  }

  const powerShellArgs = ['-NoProfile'];
  if (nonInteractive) powerShellArgs.push('-NonInteractive');
  powerShellArgs.push('-ExecutionPolicy', 'Bypass', ...args);

  try {
    const stdout = execFileSync(shell, powerShellArgs, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 20_000
    });
    return { skipped: false, stdout: String(stdout || '').trim(), stderr: '', status: 0 };
  } catch (error) {
    return {
      skipped: false,
      stdout: String(error.stdout || '').trim(),
      stderr: String(error.stderr || '').trim(),
      status: Number(error.status || 1)
    };
  }
}

function runPowerShell(command) {
  return runPowerShellArgs(['-Command', command]);
}

test('el directorio de reporte E2E se crea con ACL privado y rechaza rutas preexistentes', { skip: process.platform !== 'win32' }, () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installer-e2e-report-acl-'));
  const privatePath = path.join(tempRoot, 'private-report');
  const existingPath = path.join(tempRoot, 'preexisting-report');
  const unsafeParentPath = path.join(tempRoot, 'unsafe-parent');
  const escapedModulePath = installerE2EReportDirectoryModulePath.replace(/'/g, "''");
  const escapedPrivatePath = privatePath.replace(/'/g, "''");
  const escapedExistingPath = existingPath.replace(/'/g, "''");
  const escapedUnsafeParentPath = unsafeParentPath.replace(/'/g, "''");
  try {
    const script = `
Import-Module '${escapedModulePath}' -Force
$privatePath = Initialize-InstallerHubE2EReportDirectory -Path '${escapedPrivatePath}'
$acl = Get-Acl -LiteralPath $privatePath
$currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$systemSid = 'S-1-5-18'
$untrusted = @('S-1-1-0', 'S-1-5-11', 'S-1-5-32-545')
$unsafe = @($acl.Access | Where-Object {
  $_.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow -and
  $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -in $untrusted
})
if (-not $acl.AreAccessRulesProtected -or $unsafe.Count -gt 0) { throw 'El directorio no quedó protegido.' }
if (@($acl.Access | Where-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -eq $currentSid }).Count -eq 0) { throw 'La identidad del runner perdió acceso.' }
$systemAccess = @($acl.Access | Where-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -eq $systemSid -and $_.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow })
if ($systemAccess.Count -eq 0) { throw 'SYSTEM perdió acceso al reporte.' }
New-Item -ItemType Directory -Path '${escapedExistingPath}' | Out-Null
$existingAcl = Get-Acl -LiteralPath '${escapedExistingPath}'
$usersSid = [Security.Principal.SecurityIdentifier]::new('S-1-5-32-545')
$modify = [Security.AccessControl.FileSystemRights]::Modify
$inheritance = [Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit
$existingAcl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($usersSid, $modify, $inheritance, [Security.AccessControl.PropagationFlags]::None, [Security.AccessControl.AccessControlType]::Allow))
Set-Acl -LiteralPath '${escapedExistingPath}' -AclObject $existingAcl
try {
  Initialize-InstallerHubE2EReportDirectory -Path '${escapedExistingPath}' | Out-Null
  throw 'Se aceptó una ruta de reporte preexistente.'
} catch {
  if ($_.Exception.Message -notmatch 'ya existe') { throw }
}
if (@((Get-Acl -LiteralPath '${escapedExistingPath}').Access | Where-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -eq $usersSid.Value }).Count -eq 0) { throw 'Se modificó el ACL de un reporte preexistente.' }
New-Item -ItemType Directory -Path '${escapedUnsafeParentPath}' | Out-Null
$unsafeParentAcl = Get-Acl -LiteralPath '${escapedUnsafeParentPath}'
$unsafeParentAcl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($usersSid, $modify, $inheritance, [Security.AccessControl.PropagationFlags]::None, [Security.AccessControl.AccessControlType]::Allow))
Set-Acl -LiteralPath '${escapedUnsafeParentPath}' -AclObject $unsafeParentAcl
try {
  Initialize-InstallerHubE2EReportDirectory -Path (Join-Path '${escapedUnsafeParentPath}' 'report') | Out-Null
  throw 'Se aceptó un padre escribible por Users.'
} catch {
  if ($_.Exception.Message -notmatch 'padre.*no confiable') { throw }
}
if (Test-Path -LiteralPath (Join-Path '${escapedUnsafeParentPath}' 'report')) { throw 'Se creó reporte bajo un padre inseguro.' }
Write-Output 'PRIVATE_ACL_CREATED_AND_EXISTING_PATH_REJECTED'
`.trim();
    const result = runPowerShell(script);
    assert.equal(result.skipped, false, 'PowerShell 5+ está disponible en el runner Windows');
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /PRIVATE_ACL_CREATED_AND_EXISTING_PATH_REJECTED/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('el contrato PowerShell acepta protectedSecrets opcional y rechaza extensiones desconocidas', {
  skip: process.platform !== 'win32'
    ? 'Este contrato de runtime se valida con Windows PowerShell en el job Windows del instalador.'
    : false
}, () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-request-contract-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const escapedRequestPath = requestPath.replace(/'/g, "''");
  try {
    const parseScript = `
Import-Module -Force -WarningAction SilentlyContinue '${installerHubContractsModulePath.replace(/'/g, "''")}'
$now = [DateTimeOffset]::UtcNow
$envelope = [ordered]@{ schemaVersion=1; operationId='44a1e0aa-661d-42b8-a7f0-8a58b4e0d7c5'; command='detect-prereqs'; issuedAtUtc=$now.AddSeconds(-1).ToString('o'); expiresAtUtc=$now.AddMinutes(20).ToString('o'); payload=@{} }
[IO.File]::WriteAllText('${escapedRequestPath}', ($envelope | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
$r = Read-EvaluaProInstallerRequest -Path '${escapedRequestPath}' -ExpectedCommand 'detect-prereqs'
[pscustomobject]@{ schemaVersion=$r.SchemaVersion; operationId=$r.OperationId } | ConvertTo-Json -Compress
`.trim();
    const validResult = runPowerShell(parseScript);
    if (validResult.skipped) return;
    assert.equal(validResult.status, 0, `${validResult.stderr}\n${validResult.stdout}`);
    const parsed = JSON.parse(validResult.stdout);
    assert.equal(parsed.schemaVersion, 1);

    const unknownFieldScript = parseScript.replace(
      "$r = Read-EvaluaProInstallerRequest",
      `$envelope['unsolicited'] = $true; [IO.File]::WriteAllText('${escapedRequestPath}', ($envelope | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false));
$r = Read-EvaluaProInstallerRequest`
    );
    const rejectedResult = runPowerShell(unknownFieldScript);
    assert.notEqual(rejectedResult.status, 0, 'el helper debe rechazar campos que el contrato no declara');
    assert.match(rejectedResult.stderr + rejectedResult.stdout, /campos no permitidos/i);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('el contrato valida el snapshot elevado desde memoria sin volver a leer una ruta', { skip: process.platform !== 'win32' }, () => {
  const operationId = '9e27c568-1f58-4d68-9fa2-5f52a811e77d';
  const requestJson = JSON.stringify({
    schemaVersion: 1,
    operationId,
    command: 'post-install',
    issuedAtUtc: new Date(Date.now() - 1000).toISOString(),
    expiresAtUtc: new Date(Date.now() + 5 * 60_000).toISOString(),
    payload: { mode: 'install', installDir: 'C:\\Program Files\\EvaluaPro' }
  }).replace(/'/g, "''");
  const modulePath = installerHubContractsModulePath.replace(/'/g, "''");
  const result = runPowerShell(`
Import-Module '${modulePath}' -Force
$request = Read-EvaluaProInstallerRequest -JsonContent '${requestJson}' -ExpectedCommand 'post-install'
[pscustomobject]@{ operationId=$request.OperationId; schemaVersion=$request.SchemaVersion; payloadMode=$request.Payload.mode } | ConvertTo-Json -Compress
`.trim());
  if (result.skipped) return;
  assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
  const response = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
  assert.equal(response.operationId, operationId);
  assert.equal(response.schemaVersion, 1);
  assert.equal(response.payloadMode, 'install');
});

test('el contrato rechaza un snapshot vacío sin volver a leer el archivo de solicitud', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-empty-snapshot-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const escapedRequestPath = requestPath.replace(/'/g, "''");
  const modulePath = installerHubContractsModulePath.replace(/'/g, "''");
  try {
    const script = `
Import-Module '${modulePath}' -Force
$now = [DateTimeOffset]::UtcNow
$envelope = [ordered]@{ schemaVersion=1; operationId='c352b3b6-a9a9-4f1c-9479-d5ae977344ed'; command='post-install'; issuedAtUtc=$now.AddSeconds(-1).ToString('o'); expiresAtUtc=$now.AddMinutes(5).ToString('o'); payload=@{ mode='install'; installDir='C:\\Program Files\\EvaluaPro' } }
[IO.File]::WriteAllText('${escapedRequestPath}', ($envelope | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
try {
  Read-EvaluaProInstallerRequest -Path '${escapedRequestPath}' -JsonContent '' -ExpectedCommand 'post-install' | Out-Null
  throw 'El snapshot vacío fue aceptado.'
} catch {
  if ($_.Exception.Message -notmatch 'snapshot JSON inmutable.*vacío') { throw }
  Write-Output 'EMPTY_SNAPSHOT_REJECTED'
}
`.trim();
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /EMPTY_SNAPSHOT_REJECTED/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('el helper conserva la correlación al responder errores de contrato', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-error-correlation-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  const operationId = '44a1e0aa-661d-42b8-a7f0-8a58b4e0d7c5';
  const helperPath = burnHelperPath.replace(/'/g, "''");
  const escapedRequestPath = requestPath.replace(/'/g, "''");
  const escapedResponsePath = responsePath.replace(/'/g, "''");
  try {
    const script = `
$now = [DateTimeOffset]::UtcNow
$envelope = [ordered]@{ schemaVersion=1; operationId='${operationId}'; command='detect-prereqs'; issuedAtUtc=$now.AddSeconds(-1).ToString('o'); expiresAtUtc=$now.AddMinutes(20).ToString('o'); payload=@{}; unsolicited=$true }
[IO.File]::WriteAllText('${escapedRequestPath}', ($envelope | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
& '${helperPath}' -Mode detect-prereqs -RequestPath '${escapedRequestPath}' -ResponsePath '${escapedResponsePath}'
`.trim();
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(fs.existsSync(responsePath), true, `${result.stderr}\n${result.stdout}`);
    const response = JSON.parse(fs.readFileSync(responsePath, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(response.ok, false);
    assert.equal(response.operationId, operationId);
    assert.match(response.message, /campos no permitidos/i);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('el helper descifra protectedSecrets desde un proceso PowerShell independiente', { skip: process.platform !== 'win32' }, () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-dpapi-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  const operationId = '0e58e8fc-a4bf-4199-b761-6a15ae47de90';
  const secret = 'test-installerhub-dpapi-secret';
  const escapedRequestPath = requestPath.replace(/'/g, "''");
  const escapedResponsePath = responsePath.replace(/'/g, "''");
  const helperPath = burnHelperPath.replace(/'/g, "''");
  try {
    const createRequestScript = `
Add-Type -AssemblyName System.Security -ErrorAction Stop
$secretJson = ConvertTo-Json -InputObject @{ portalApiKey='${secret}' } -Compress
$bytes = [Text.Encoding]::UTF8.GetBytes($secretJson)
$cipher = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::LocalMachine)
$now = [DateTimeOffset]::UtcNow
$envelope = [ordered]@{ schemaVersion=1; operationId='${operationId}'; command='detect-prereqs'; issuedAtUtc=$now.AddSeconds(-1).ToString('o'); expiresAtUtc=$now.AddMinutes(20).ToString('o'); payload=@{}; protectedSecrets=[Convert]::ToBase64String($cipher) }
[IO.File]::WriteAllText('${escapedRequestPath}', ($envelope | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
`.trim();
    const createResult = runPowerShell(createRequestScript);
    if (createResult.skipped) return;
    assert.equal(createResult.status, 0, `${createResult.stderr}\n${createResult.stdout}`);

    const helperScript = `& '${helperPath}' -Mode detect-prereqs -RequestPath '${escapedRequestPath}' -ResponsePath '${escapedResponsePath}'`;
    const helperResult = runPowerShell(helperScript);
    assert.equal(fs.existsSync(responsePath), true, `${helperResult.stderr}\n${helperResult.stdout}`);
    const response = JSON.parse(fs.readFileSync(responsePath, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(response.ok, true, response.message);
    assert.equal(response.operationId, operationId);
    assert.doesNotMatch(JSON.stringify(response), new RegExp(secret));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('post-install alcanza la validación del payload con dependencias modulares explícitas', { skip: process.platform !== 'win32' }, () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-postinstall-contract-'));
  const targetDir = path.join(tempRoot, 'install-target');
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  const operationId = '71d1e079-bfc9-45d2-bc20-3c3942c77f3b';
  const helperPath = burnHelperPath.replace(/'/g, "''");
  const escapedRequestPath = requestPath.replace(/'/g, "''");
  const escapedResponsePath = responsePath.replace(/'/g, "''");
  const escapedTargetDir = targetDir.replace(/'/g, "''");
  try {
    const createRequestScript = `
Add-Type -AssemblyName System.Security -ErrorAction Stop
$bytes = [Text.Encoding]::UTF8.GetBytes('{"portalApiKey":"contract-test"}')
$cipher = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::LocalMachine)
$now = [DateTimeOffset]::UtcNow
$payload = [ordered]@{ mode='install'; flavorId='docente-local'; installDir='${escapedTargetDir}'; dataDir=(Join-Path '${escapedTargetDir}' 'data'); config=@{ flavorId='docente-local' } }
$envelope = [ordered]@{ schemaVersion=1; operationId='${operationId}'; command='post-install'; issuedAtUtc=$now.AddSeconds(-1).ToString('o'); expiresAtUtc=$now.AddMinutes(20).ToString('o'); payload=$payload; protectedSecrets=[Convert]::ToBase64String($cipher) }
[IO.File]::WriteAllText('${escapedRequestPath}', ($envelope | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
`.trim();
    const createResult = runPowerShell(createRequestScript);
    if (createResult.skipped) return;
    assert.equal(createResult.status, 0, `${createResult.stderr}\n${createResult.stdout}`);

    const helperScript = `
function Get-CimInstance { param([string]$ClassName, [string]$Filter); @() }
& '${helperPath}' -Mode post-install -RequestPath '${escapedRequestPath}' -ResponsePath '${escapedResponsePath}'
`.trim();
    const helperResult = runPowerShell(helperScript);
    assert.equal(fs.existsSync(responsePath), true, `${helperResult.stderr}\n${helperResult.stdout}`);
    const response = JSON.parse(fs.readFileSync(responsePath, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(response.ok, false);
    assert.equal(response.operationId, operationId);
    assert.match(response.message, /No existe el payload instalado por el MSI/i);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('la transacción real reemplaza el journal y restaura el payload anterior', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-transaction-'));
  const escapedModulePath = installerHubTransactionModulePath.replace(/'/g, "''");
  const escapedRoot = tempRoot.replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Import-Module -Force -WarningAction SilentlyContinue '${escapedModulePath}'
$root = '${escapedRoot}'
$transactionDir = Join-Path $root '.evaluapro-payload-transaction'
$backupDir = Join-Path $transactionDir 'backup'
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'service.txt'), 'new-payload')
[IO.File]::WriteAllText((Join-Path $backupDir 'service.txt'), 'previous-payload')
Set-EvaluaProTransactionLockedRoot -RootPath $root
$journal = [ordered]@{ schemaVersion=1; root=$root; state='promoting'; transactionId='test'; entries=@([ordered]@{ name='service.txt'; existed=$true; snapshot=$false }) }
Write-PayloadTransactionJournal -TransactionDir $transactionDir -Journal $journal
$journal.note = 'second atomic write'
Write-PayloadTransactionJournal -TransactionDir $transactionDir -Journal $journal
Recover-PayloadTransaction -TargetDir $root
$payload = [IO.File]::ReadAllText((Join-Path $root 'service.txt'))
if ($payload -ne 'previous-payload') { throw "Rollback dejó payload inesperado: $payload" }
if (Test-Path -LiteralPath $transactionDir) { throw 'La transacción recuperada no se limpió.' }
Write-Output 'OK: journal reemplazado y payload restaurado'
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /journal reemplazado y payload restaurado/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('la limpieza poscommit fallida conserva el journal y se reintenta sin reportar rollback', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-postcommit-'));
  const escapedModulePath = installerHubTransactionModulePath.replace(/'/g, "''");
  const escapedRoot = fs.realpathSync.native(tempRoot).replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Import-Module -Force -WarningAction SilentlyContinue '${escapedModulePath}'
$root = '${escapedRoot}'
$transactionDir = Join-Path $root '.evaluapro-payload-transaction'
$backupDir = Join-Path $transactionDir 'backup'
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
[IO.File]::WriteAllText((Join-Path $backupDir 'service.txt'), 'previous-payload')
$journal = [ordered]@{ schemaVersion=1; root=$root; state='verifying'; transactionId='postcommit-test'; entries=@([ordered]@{ name='service.txt'; existed=$true; snapshot=$false }) }
Write-PayloadTransactionJournal -TransactionDir $transactionDir -Journal $journal
$global:blockedTransactionDir = $transactionDir
$global:blockedBackupDir = $backupDir
function global:Remove-Item {
  param([string]$LiteralPath, [switch]$Recurse, [switch]$Force, [System.Management.Automation.ActionPreference]$ErrorAction = 'Continue')
  if ($LiteralPath -eq $global:blockedTransactionDir -or $LiteralPath -eq $global:blockedBackupDir) { throw 'synthetic postcommit cleanup failure' }
  Microsoft.PowerShell.Management\\Remove-Item -LiteralPath $LiteralPath -Recurse:$Recurse -Force:$Force -ErrorAction $ErrorAction
}
$interceptConfirmed = $false
try { Remove-Item -LiteralPath $backupDir -Recurse -Force -ErrorAction Stop } catch { $interceptConfirmed = $_.Exception.Message -match 'synthetic postcommit cleanup failure' }
if (-not $interceptConfirmed) { throw 'La inyección de fallo de limpieza no quedó activa.' }
$completionOutput = @(Complete-PayloadTransaction -TargetDir $root)
if ($completionOutput.Count -ne 0) { throw 'La finalización no debe agregar objetos a la salida existente del helper.' }
$persisted = Get-Content -LiteralPath (Join-Path $transactionDir 'journal.json') -Raw | ConvertFrom-Json
if ($persisted.state -ne 'committed') { throw 'El diario poscommit no se conservó en estado committed.' }
if (-not (Test-Path -LiteralPath (Join-Path $backupDir 'service.txt'))) { throw 'La limpieza parcial eliminó el respaldo previo.' }
$recoveryReturned = $true
try { Recover-PayloadTransaction -TargetDir $root } catch { $recoveryReturned = $false }
if (-not $recoveryReturned) { throw 'La limpieza poscommit pendiente no debe presentarse como rollback fallido.' }
if (-not (Test-Path -LiteralPath (Join-Path $transactionDir 'journal.json'))) { throw 'El journal debe conservarse mientras falle la limpieza.' }
$global:blockedTransactionDir = ''
$global:blockedBackupDir = ''
Recover-PayloadTransaction -TargetDir $root
if (Test-Path -LiteralPath $transactionDir) { throw 'La limpieza poscommit no se reintentó al quitar el fallo.' }
Write-Output 'OK: commit confirmado, journal preservado y limpieza reintentada'
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /commit confirmado, journal preservado y limpieza reintentada/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('la limpieza posterior a recuperar el payload no convierte una restauración exitosa en fallo', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-recovered-cleanup-'));
  const escapedModulePath = installerHubTransactionModulePath.replace(/'/g, "''");
  const escapedRoot = fs.realpathSync.native(tempRoot).replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Import-Module -Force -WarningAction SilentlyContinue '${escapedModulePath}'
$root = '${escapedRoot}'
$transactionDir = Join-Path $root '.evaluapro-payload-transaction'
$backupDir = Join-Path $transactionDir 'backup'
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'service.txt'), 'partially-promoted')
[IO.File]::WriteAllText((Join-Path $backupDir 'service.txt'), 'previous-payload')
$journal = [ordered]@{ schemaVersion=1; root=$root; state='recovery_required'; transactionId='recovery-cleanup-test'; entries=@([ordered]@{ name='service.txt'; existed=$true; snapshot=$false }) }
Write-PayloadTransactionJournal -TransactionDir $transactionDir -Journal $journal
$global:blockedTransactionDir = $transactionDir
$global:blockedBackupDir = $backupDir
function global:Remove-Item {
  param([string]$LiteralPath, [switch]$Recurse, [switch]$Force, [System.Management.Automation.ActionPreference]$ErrorAction = 'Continue')
  if ($LiteralPath -eq $global:blockedTransactionDir -or $LiteralPath -eq $global:blockedBackupDir) { throw 'synthetic recovered cleanup failure' }
  Microsoft.PowerShell.Management\\Remove-Item -LiteralPath $LiteralPath -Recurse:$Recurse -Force:$Force -ErrorAction $ErrorAction
}
$recoveryReturned = $true
$recoveryError = ''
try { Recover-PayloadTransaction -TargetDir $root } catch { $recoveryReturned = $false; $recoveryError = $_.Exception.Message }
if (-not $recoveryReturned) { throw "La limpieza no debe marcar como fallida una restauración ya terminada. $recoveryError" }
$restored = [IO.File]::ReadAllText((Join-Path $root 'service.txt'))
if ($restored -ne 'previous-payload') { throw 'La recuperación no restauró el payload anterior.' }
$persisted = Get-Content -LiteralPath (Join-Path $transactionDir 'journal.json') -Raw | ConvertFrom-Json
if ($persisted.state -ne 'recovered') { throw 'El diario recuperado debe permanecer para reintentar su limpieza.' }
$global:blockedTransactionDir = ''
$global:blockedBackupDir = ''
Recover-PayloadTransaction -TargetDir $root
if (Test-Path -LiteralPath $transactionDir) { throw 'La limpieza de recuperación no se reintentó correctamente.' }
if ([IO.File]::ReadAllText((Join-Path $root 'service.txt')) -ne 'previous-payload') { throw 'El reintento de limpieza modificó el payload restaurado.' }
Write-Output 'OK: restauración confirmada, cleanup reintentado sin rollback falso'
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /restauración confirmada, cleanup reintentado sin rollback falso/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('el módulo de payload promueve desde staging y revierte sin tocar .env ni data', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-payload-'));
  const escapedModulePath = installerHubPayloadModulePath.replace(/'/g, "''");
  const escapedRoot = tempRoot.replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Import-Module -Force -WarningAction SilentlyContinue '${escapedModulePath}'
Import-Module -Force -WarningAction SilentlyContinue '${installerHubTransactionModulePath.replace(/'/g, "''")}'
$root = '${escapedRoot}'
$source = Join-Path $root 'fixture'
$payloadFiles = @{
  'apps/backend/dist/index.js' = 'new-backend'
  'apps/backend/dist/prisma/schema.sql' = 'CREATE TABLE sample(id INTEGER);'
  'apps/backend/package.json' = '{"name":"evaluapro","version":"1.2.3"}'
  'runtime/node/node.exe' = 'synthetic-node'
  'scripts/start-docente-native.mjs' = 'start'
  'scripts/runtime-env.mjs' = 'env'
}
foreach ($file in $payloadFiles.GetEnumerator()) {
  $parent = Split-Path -Parent (Join-Path $source $file.Key)
  New-Item -ItemType Directory -Path $parent -Force | Out-Null
  [IO.File]::WriteAllText((Join-Path $source $file.Key), $file.Value, [Text.UTF8Encoding]::new($false))
}
$zipPath = Join-Path $root 'evaluapro-native-dist.zip'
[System.IO.Compression.ZipFile]::CreateFromDirectory($source, $zipPath)
$oldApps = Join-Path $root 'apps'
New-Item -ItemType Directory -Path $oldApps -Force | Out-Null
[IO.File]::WriteAllText((Join-Path $oldApps 'old.txt'), 'previous-app')
New-Item -ItemType Directory -Path (Join-Path $root 'data') -Force | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'data/user.db'), 'keep-data')
[IO.File]::WriteAllText((Join-Path $root '.env'), 'KEEP=configuration')
$result = Invoke-EvaluaProPayloadPromotion -TargetDir $root -PayloadZip $zipPath -LockedRoot $root -OperationId 'test-operation'
if (-not $result.transactionPending) { throw 'La promoción no dejó transacción pendiente de verificación.' }
if ([IO.File]::ReadAllText((Join-Path $root 'apps/backend/dist/index.js')) -ne 'new-backend') { throw 'El payload no se promovió.' }
if ([IO.File]::ReadAllText((Join-Path $root '.env')) -ne 'KEEP=configuration') { throw '.env cambió durante la promoción.' }
Recover-PayloadTransaction -TargetDir $root
if ([IO.File]::ReadAllText((Join-Path $root 'apps/old.txt')) -ne 'previous-app') { throw 'El rollback no restauró el payload previo.' }
if (Test-Path -LiteralPath (Join-Path $root 'runtime')) { throw 'El rollback no retiró el runtime recién promovido.' }
if ([IO.File]::ReadAllText((Join-Path $root 'data/user.db')) -ne 'keep-data') { throw 'El rollback modificó data del usuario.' }
if ([IO.File]::ReadAllText((Join-Path $root '.env')) -ne 'KEEP=configuration') { throw 'El rollback modificó .env.' }
$faultObserved = $false
try {
  $null = Invoke-EvaluaProPayloadPromotion -TargetDir $root -PayloadZip $zipPath -LockedRoot $root -OperationId 'fault-operation' -OnBeforePromoteEntry {
    param($name)
    if ($name -eq 'apps') { throw 'synthetic promotion fault' }
  }
} catch { $faultObserved = $_.Exception.Message -match 'synthetic promotion fault' }
if (-not $faultObserved) { throw 'La inyección no alcanzó el punto intermedio de promoción.' }
if ([IO.File]::ReadAllText((Join-Path $root 'apps/old.txt')) -ne 'previous-app') { throw 'El rollback automático no restauró la aplicación anterior.' }
if (Test-Path -LiteralPath (Join-Path $root '.evaluapro-payload-transaction')) { throw 'Quedó journal después de completar correctamente el rollback automático.' }
if ([IO.File]::ReadAllText((Join-Path $root 'data/user.db')) -ne 'keep-data') { throw 'La falla de promoción alteró data del usuario.' }
Write-Output 'OK: promoción, rollback, .env y data verificados'
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /promoción, rollback, \.env y data verificados/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('la verificación rechaza manifiestos que no corresponden a la raíz, runtime o puerto activos', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-manifest-'));
  const manifestPath = path.join(tempRoot, 'installation.manifest.json');
  const escapedModulePath = installerHubVerificationModulePath.replace(/'/g, "''");
  const escapedManifestPath = manifestPath.replace(/'/g, "''");
  const escapedRoot = tempRoot.replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Import-Module -Force -WarningAction SilentlyContinue '${escapedModulePath}'
$manifest = [ordered]@{
  app = [ordered]@{ version = '1.2.7' }
  installation = [ordered]@{ root = '${escapedRoot}'; installed = $true; flavor = 'docente-local'; port = 4519 }
  runtime = [ordered]@{ embeddedNode = [ordered]@{ present = $true; version = 'v24.11.0' } }
  criticalFiles = @([ordered]@{ path = 'EvaluaPro.exe'; exists = $true; sha256 = ('a' * 64) })
}
[IO.File]::WriteAllText('${escapedManifestPath}', ($manifest | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
$null = Test-EvaluaProInstallationManifest -ManifestPath '${escapedManifestPath}' -ExpectedRoot '${escapedRoot}' -ExpectedPort 4519 -ExpectedNodeVersion 'v24.11.0'
$manifest.installation.port = 4520
[IO.File]::WriteAllText('${escapedManifestPath}', ($manifest | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
$rejected = $false
try { $null = Test-EvaluaProInstallationManifest -ManifestPath '${escapedManifestPath}' -ExpectedRoot '${escapedRoot}' -ExpectedPort 4519 -ExpectedNodeVersion 'v24.11.0' } catch { $rejected = $_.Exception.Message -match 'puerto distinto' }
if (-not $rejected) { throw 'El verificador aceptó un puerto discrepante.' }
Write-Output 'OK: manifiesto validado y discrepancia rechazada'
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, `${result.stderr}\n${result.stdout}`);
    assert.match(result.stdout, /manifiesto validado y discrepancia rechazada/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

function parseJsonOutput(stdout, startMarker = '', endMarker = '') {
  const text = String(stdout || '').trim();
  if (!text) return {};
  if (startMarker && endMarker) {
    const start = text.lastIndexOf(startMarker);
    const end = start < 0 ? -1 : text.indexOf(endMarker, start + startMarker.length);
    if (start >= 0 && end >= 0) {
      return JSON.parse(text.slice(start + startMarker.length, end).trim()) || {};
    }
  }
  try {
    return JSON.parse(text) || {};
  } catch {
    const start = text.lastIndexOf('{');
    if (start < 0) return {};
    return JSON.parse(text.slice(start)) || {};
  }
}

test('installer prereq manifest incluye contrato minimo', () => {
  const manifestPath = path.join(root, 'config', 'installer-prereqs.manifest.json');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(typeof manifest.version, 'string');
  assert.equal(typeof manifest.defaultProfile, 'string');
  assert.equal(Array.isArray(manifest.profiles), true);
  assert.deepEqual(manifest.profiles.map((item) => item.profileId), ['docente-local']);
  assert.equal(Array.isArray(manifest.prerequisites), true);
  assert.deepEqual(manifest.prerequisites.map((item) => item.name), ['Node.js']);

  for (const item of manifest.prerequisites) {
    assert.equal(typeof item.name, 'string');
    assert.equal(typeof item.version, 'string');
    assert.equal(typeof item.downloadUrl, 'string');
    assert.equal(typeof item.sha256, 'string');
    assert.equal(typeof item.silentArgs, 'string');
    assert.equal(typeof item.detectRule, 'object');
    assert.equal(typeof item.detectRule.type, 'string');
  }

  const docenteProfile = manifest.profiles.find((item) => item.profileId === 'docente-local');
  assert.ok(docenteProfile);
  assert.equal(docenteProfile.prerequisites.includes('Node.js'), true);
});

test('canal update por defecto es stable en config y scripts', () => {
  const updateConfig = JSON.parse(fs.readFileSync(path.join(root, 'config', 'update-config.json'), 'utf8'));
  assert.equal(updateConfig.channel, 'stable');
  assert.equal(updateConfig.flavorId, 'docente-local');
  assert.equal(updateConfig.assetName, 'EvaluaPro-InstallerHub-docente-local.exe');

  const updateManager = fs.readFileSync(path.join(root, 'scripts', 'update-manager.mjs'), 'utf8');
  assert.match(updateManager, /channel:\s*'stable'/);
  assert.match(updateManager, /flavorId/);

  const launcherDashboard = fs.readFileSync(path.join(root, 'scripts', 'launcher-dashboard.mjs'), 'utf8');
  assert.match(launcherDashboard, /channel:\s*'stable'/);
  assert.match(launcherDashboard, /flavorId/);
});

test('workflow de installer publica contratos nuevos de release', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci-installer-windows.yml'), 'utf8');
  const stableGateWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-stable-gate.yml'), 'utf8');

  assert.match(workflow, /actions\/setup-dotnet@[0-9a-f]{40} # v4/);
  assert.match(workflow, /dotnet-version:\s*10\.0\.x/);
  assert.match(workflow, /generate-installer-hashes\.ps1/);
  assert.match(workflow, /sign-installer-artifacts\.ps1/);
  assert.match(workflow, /name: Etapa signing gate\s+if: github\.event_name != 'pull_request'/);
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /source_sha:[\s\S]*?required: true/);
  assert.match(workflow, /build-msi\.ps1 -SkipStabilityChecks -IncludeBundle -Flavor docente-local/);
  assert.match(workflow, /-FlavorId docente-local/);
  assert.match(workflow, /retention-days: 90/);
  assert.match(workflow.match(/^on:\n([\s\S]*?)^concurrency:/m)?.[1] ?? '', /push:\s*\n\s+branches:\s*\n\s+- main\s*\n\s+tags:\s*\n\s+- ["']?hub-v\*["']?/);
  assert.match(workflow, /github\.event_name == 'push' && startsWith\(github\.ref, 'refs\/tags\/hub-v'\)/);
  assert.match(workflow, /RELEASE_IS_CANDIDATE:[\s\S]*?github\.event_name == 'push' && startsWith\(github\.ref, 'refs\/tags\/hub-v'\)/);
  assert.match(workflow, /github\.event_name == 'workflow_dispatch' && inputs\.release_tag != ''/);
  assert.doesNotMatch(workflow, /build-msi\.ps1 -SkipStabilityChecks -IncludeBundle -Flavor all/);
  assert.match(workflow, /installer-windows-internal/);
  assert.match(workflow, /dist\/installer\/_internal\/\*\*/);
  assert.match(workflow, /publish_installer_release:[\s\S]*?needs:\s*\[installer_windows_build, reuse_installer_candidate\]/);
  assert.match(workflow, /name: Descargar artefactos del build validado[\s\S]*?actions\/download-artifact@[0-9a-f]{40} # v6/);
  assert.match(workflow, /name: Preparar release como borrador hasta validar el asset descargado[\s\S]*?softprops\/action-gh-release@[0-9a-f]{40} # v2/);
  assert.match(workflow, /make_latest:\s*false/);
  assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(workflow, /publish_installer_release:[\s\S]*?permissions:\s*\n\s*contents:\s*write/);
  assert.doesNotMatch(workflow, /stable_release_assets/);
  assert.match(stableGateWorkflow, /publish_after_go:[\s\S]*?if: needs\.stable_gate\.result == 'success'/);
  assert.match(stableGateWorkflow, /mark_latest:[\s\S]*?permissions:\s*\n\s*contents:\s*write/);
  assert.match(stableGateWorkflow, /gh release edit "hub-v\$TARGET_VERSION" --repo "\$GITHUB_REPOSITORY" --latest/);
  assert.match(workflow, /RELEASE_TAG:\s*\$\{\{ inputs\.release_tag \|\| github\.ref_name \}\}/);
  assert.match(workflow, /RELEASE_REPOSITORY:\s*\$\{\{ github\.repository \}\}/);
  assert.match(workflow, /INSTALLER_CI_RUN_ID:\s*\$\{\{ github\.run_id \}\}/);
  assert.match(workflow, /dist\/installer\/docente-local\/EvaluaPro-InstallerHub-docente-local-v\*\.exe/);
  assert.match(workflow, /dist\/installer\/_internal\/docente-local\/EvaluaPro-docente-local\.msi/);
  assert.doesNotMatch(workflow, /saas-completo\/EvaluaPro-InstallerHub-saas-completo/);
  assert.match(workflow, /Smoke GUI del bundle Burn publico empaquetado/);
  assert.match(workflow, /dist\/installer\/EvaluaPro-release-manifest\.json/);
  assert.doesNotMatch(workflow, /dist\/installer\/EvaluaPro-InstallerHub\.exe/);
  assert.doesNotMatch(workflow, /build-installer-hub\.ps1/);
});

test('workflow beta publica solo hubs en assets de prerelease', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-beta.yml'), 'utf8');

  assert.match(workflow, /actions\/setup-dotnet@[0-9a-f]{40} # v4/);
  assert.match(workflow, /Smoke GUI del bundle Burn publico empaquetado/);
  assert.match(workflow, /steps\.beta_assets\.outputs\.files/);
  assert.match(workflow, /dist\/installer\/docente-local\/EvaluaPro-InstallerHub-docente-local-v\*\.exe/);
  assert.match(workflow, /dist\/installer\/EvaluaPro-release-manifest\.json/);
  assert.match(workflow, /build-msi\.ps1 -SkipStabilityChecks -IncludeBundle -Flavor docente-local/);
  assert.doesNotMatch(workflow, /dist\/installer\/EvaluaPro-InstallerHub\.exe/);
  assert.doesNotMatch(workflow, /build-installer-hub\.ps1/);
});

test('docente-local ejecuta SQLite nativo sin runtime de contenedor', () => {
  const launcherDashboard = fs.readFileSync(path.join(root, 'scripts', 'launcher-dashboard.mjs'), 'utf8');
  const productWxs = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Product.wxs'), 'utf8');
  const bundleWxs = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Bundle.wxs'), 'utf8');
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

  assert.match(launcherDashboard, /native-node-sqlite/);
  assert.match(launcherDashboard, /prod: 'npm run docente:prod:native'/);
  assert.doesNotMatch(productWxs, /WSLINSTALLED|DOCKERINSTALLED64|DOCKERINSTALLEDUSER|SKIP_DOCKER_RUNTIME_CHECK/);
  assert.doesNotMatch(productWxs, /Docker|Docker Desktop|WSL2/i);
  assert.match(productWxs, /Installed OR REQUIRE_INSTALLER_HUB = 1 OR BURNMSIINSTALL = 1/);
  assert.match(productWxs, /Distribucion docente local[\s\S]*persistencia SQLite/);
  assert.match(productWxs, /<Directory Id="INSTALLFOLDER" Name="\$\(var\.InstallFolderName\)" \/>/);
  assert.match(bundleWxs, /MsiProperty Name="REQUIRE_INSTALLER_HUB" Value="1"/);
  assert.match(bundleWxs, /if \$\(var\.FlavorId\) = docente-local \?>[\s\S]*Variable Name="InstallFolder" Type="string" Value="\[LocalAppDataFolder\]EvaluaPro" bal:Overridable="yes" \/>[\s\S]*else\?>/);
  assert.doesNotMatch(bundleWxs, /Variable Name="InstallFolder" Type="string" Value="\[LocalAppDataFolder\]EvaluaPro" Persisted="yes"/);
  assert.equal(packageJson.scripts['docker:runtime:check'], undefined);
  assert.equal(packageJson.scripts['dev:backend'], 'npm -C apps/backend run dev');
});

test('build-msi valida contenedor adjunto Burn antes de publicar bundle', () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const bundleGuard = fs.readFileSync(installerHubBundleGuardPath, 'utf8');

  assert.match(buildMsi, /function Assert-BurnBundleAttachedContainer/);
  assert.match(buildMsi, /EVALUAPRO_WIX_PROCESS_TIMEOUT_SECONDS/);
  assert.match(buildMsi, /WiX excedio timeout/);
  assert.match(buildMsi, /ParentProcessId -eq \$proc\.Id/);
  assert.match(buildMsi, /'burn', 'extract'/);
  assert.match(buildMsi, /MinimumPayloadBytes/);
  assert.match(buildMsi, /Assert-BurnBundleAttachedContainer -WixExecutable \$wixExe -BundlePath \$bundleOut/);
  assert.match(buildMsi, /function Assert-InstallerHubBundleVersion/);
  assert.match(buildMsi, /assert-installer-hub-bundle\.ps1/);
  assert.match(buildMsi, /Assert-InstallerHubBundleVersion -BundlePath \$bundleOut -ExpectedVersion \$effectiveVersionTag -WixExecutable \$wixExe/);
  assert.match(buildMsi, /IsolateBundleIdentity/);
  assert.match(buildMsi, /UpgradeCode y BundleUpgradeCode son temporales/);
  assert.match(bundleGuard, /Bootstrapper Application FileVersion/);
  assert.match(bundleGuard, /Bootstrapper Application ProductVersion/);
  assert.match(bundleGuard, /Regex\]::Escape\(\$Expected\)/);
  assert.match(bundleGuard, /\^\{0\}\(\$\|\[\.\+-\]\)/);
  assert.match(bundleGuard, /WixExecutable/);
  assert.match(bundleGuard, /'burn', 'extract'/);
  assert.match(buildMsi, /function Assert-MsiAdministrativeExtractionContainsAppPayload/);
  assert.match(buildMsi, /Assert-MsiAdministrativeExtractionContainsAppPayload -MsiPath \$productOut -InstallFolderName \$installFolderName/);
  assert.doesNotMatch(buildMsi, /docker-compose(?:\.prod-build)?\.yml/);
  assert.match(buildMsi, /-p:AssemblyVersion=\$dotNetNumericVersion/);
  assert.match(buildMsi, /-p:FileVersion=\$dotNetNumericVersion/);
  assert.match(buildMsi, /-p:InformationalVersion=\$VersionTag/);
  assert.match(buildMsi, /Bootstrapper Application Burn publicada con version invalida/);
  assert.match(buildMsi, /Compilando Bootstrapper Application con versión/);
  assert.match(buildMsi, /Reutilizando Bootstrapper Application Burn ya publicada/);
});

test('build MSI docente recompila frontend y backend antes de copiar el payload', () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const match = buildMsi.match(/function Add-DocenteNativeCompiledPayload\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'Debe existir el empaquetado compilado docente-local.');

  const frontendBuild = match[0].indexOf("-C 'apps/frontend' run 'build:docente'");
  const backendBuild = match[0].indexOf("-C 'apps/backend' run 'build'");
  const frontendCopy = match[0].indexOf('Copy-Item -Path (Join-Path $frontendSource');
  const backendCopy = match[0].indexOf('Copy-Item -Path (Join-Path $backendSource');
  const payloadGuard = match[0].indexOf('& $embeddedNodeTarget $bundleVerifierSource --dist $frontendTarget');
  assert.ok(frontendBuild >= 0 && frontendBuild < frontendCopy, 'Frontend debe compilarse antes de copiarse al staging.');
  assert.ok(backendBuild >= 0 && backendBuild < backendCopy, 'Backend debe compilarse antes de copiarse al staging.');
  assert.ok(payloadGuard > frontendCopy, 'La verificación debe inspeccionar el bundle ya copiado al payload.');
  assert.match(match[0], /run 'build:docente'[\s\S]*?if \(\$LASTEXITCODE -ne 0\) \{ throw[\s\S]*?run 'build'[\s\S]*?if \(\$LASTEXITCODE -ne 0\) \{ throw/);
  assert.doesNotMatch(match[0], /Reutilizando build (docente|backend) existente/);
  assert.match(match[0], /No inferir frescura por la presencia de archivos/);
});

test('build-msi valida el payload por extracción y nunca registra ni desinstala MSI en el host', () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const match = buildMsi.match(/function Assert-MsiAdministrativeExtractionContainsAppPayload\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'Debe existir la validación de MSI mediante extracción administrativa.');
  assert.match(match[0], /Start-Process -FilePath 'msiexec\.exe' -ArgumentList @\('\/a'/);
  assert.match(match[0], /TARGETDIR=\$extractRoot/);
  assert.match(match[0], /Get-ChildItem -LiteralPath \$extractRoot -Recurse -File/);
  assert.match(match[0], /Expand-Archive -LiteralPath \$nativePayloadArchive\.FullName/);
  assert.match(match[0], /apps\\frontend\\dist-docente\\index\.html/);
  assert.match(match[0], /scripts\\docente-bundle-guard\.mjs/);
  assert.match(match[0], /scripts\\verify-docente-bundle\.mjs/);
  assert.match(match[0], /& \$payloadNode \$bundleVerifier --dist \$frontendBundle/);
  assert.match(match[0], /El CSS del bundle docente dentro del MSI no superó la guardia/);
  assert.match(match[0], /no se registró en el host/);
  assert.doesNotMatch(match[0], /['"]\/i['"]|['"]\/x['"]/i);
  assert.doesNotMatch(match[0], /Uninstall|Desinstal/);
  assert.match(match[0], /if \(\$validated -and \(Test-Path -LiteralPath \$extractRoot\)\)/);
  assert.match(match[0], /Se conserva la extracción parcial y el log para diagnóstico/);
});

test('ConvertTo-DotNetNumericVersion convierte versiones semver y prerelease a cuadruplete numerico .NET', () => {
  const buildMsiSource = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const funcMatch = buildMsiSource.match(/function ConvertTo-DotNetNumericVersion\s*\{[\s\S]*?\n\}/);
  assert.ok(funcMatch, 'Debe existir la función ConvertTo-DotNetNumericVersion en build-msi.ps1');

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-dotnet-version-'));
  const scriptPath = path.join(tempRoot, 'version-contract.ps1');
  const psScript = `${funcMatch[0]}\nConvertTo-DotNetNumericVersion -VersionTag '1.1.0-beta.5'\nConvertTo-DotNetNumericVersion -VersionTag '0.0.0-dev'\nConvertTo-DotNetNumericVersion -VersionTag '2.3.4.5'\n`;
  let psRes;
  try {
    fs.writeFileSync(scriptPath, `\uFEFF${psScript}`, 'utf8');
    psRes = runPowerShellArgs(['-File', scriptPath], { nonInteractive: true });
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
  if (psRes.skipped) return;
  assert.equal(psRes.status, 0, `PowerShell falló. stderr: ${psRes.stderr || '(vacío)'}; stdout: ${psRes.stdout || '(vacío)'}`);
  const lines = psRes.stdout.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  assert.deepEqual(lines, ['1.1.0.0', '0.0.0.0', '2.3.4.5']);
});

test('docente-local no reutiliza rutas per-machine detectadas por Burn', () => {
  const source = fs.readFileSync(burnBootstrapperSourcePath, 'utf8');

  assert.match(source, /El flavor nativo docente nunca debe reutilizar una instalación per-machine/);
  assert.match(source, /Environment\.SpecialFolder\.LocalApplicationData/);
  assert.match(source, /Path\.GetFullPath\(installDir\)/);
  assert.match(source, /docenteRoot/);
});

test('E2E docente aísla destino bajo LOCALAPPDATA sin cambiar ruta normal', () => {
  const windowCode = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs'), 'utf8');
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  assert.match(windowCode, /EVALUAPRO_QA_INSTALL_DIR/);
  assert.match(windowCode, /StartsWith\(localRoot, StringComparison\.OrdinalIgnoreCase\)/);
  assert.match(windowCode, /Path\.Combine\(localAppData, "EvaluaPro"\)/);
  assert.match(runner, /\$env:EVALUAPRO_QA_INSTALL_DIR = \$installedRoot/);
});

test('MSI docente perUser no escribe marcadores en HKLM', () => {
  const product = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Product.wxs'), 'utf8');
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const shortcuts = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'Shortcuts.wxs'), 'utf8');
  const cleanup = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'Cleanup.wxs'), 'utf8');
  assert.match(build, /productRegistryRoot = if \(\$flavorId -eq 'docente-local'\) \{ 'HKCU' \} else \{ 'HKLM' \}/);
  assert.match(build, /ProductRegistryRoot=\$productRegistryRoot/);
  assert.doesNotMatch(shortcuts, /Root="HKLM"/);
  assert.doesNotMatch(cleanup, /Root="HKLM"/);
  assert.match(shortcuts, /Root="\$\(var\.ProductRegistryRoot\)"/);
  assert.match(cleanup, /Root="\$\(var\.ProductRegistryRoot\)"/);
});

test('MSI docente instala los ICO de alta resolución que usa el reconciliador nativo', () => {
  const appFiles = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'AppFiles.wxs'), 'utf8');
  const shortcutReconciler = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'ShortcutReconciler.cs'), 'utf8');
  const packagedIcons = [
    { component: 'CMP.ShortcutDashboardIcon', file: 'F.ShortcutDashboardIcon', name: 'dashboard-prod.ico' },
    { component: 'CMP.ShortcutHubIcon', file: 'F.ShortcutHubIcon', name: 'installer-canonical.ico' },
  ];

  for (const { component, file, name } of packagedIcons) {
    assert.ok(appFiles.includes(`<Component Id="${component}" Guid="*">`), `${component} debe instalarse en el payload docente`);
    assert.ok(appFiles.includes(`<File Id="${file}" Source="$(var.SourceRoot)/scripts/icons/${name}" Name="${name}" KeyPath="yes" />`));
    const icon = fs.readFileSync(path.join(root, 'scripts', 'icons', name));
    assert.equal(icon.readUInt16LE(0), 0, `${name}: cabecera ICO reservada`);
    assert.equal(icon.readUInt16LE(2), 1, `${name}: tipo ICO`);
    const count = icon.readUInt16LE(4);
    assert.ok(count > 0, `${name}: debe incluir al menos un frame`);
    const has256Frame = Array.from({ length: count }, (_, index) => 6 + index * 16)
      .some((offset) => icon[offset] === 0 && icon[offset + 1] === 0);
    assert.ok(has256Frame, `${name}: debe incluir frame de 256 x 256 px`);
  }

  assert.match(shortcutReconciler, /Path\.Combine\(root, iconName\)/);
});

test('build MSI elimina avisos Prisma del esquema SQL nativo', () => {
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  assert.match(build, /schemaSqlText = \$sqlLines -join/);
  assert.match(build, /lastSqlTerminator = \$schemaSqlText\.LastIndexOf\(';\'\)/);
  assert.match(build, /schemaSqlText = \$schemaSqlText\.Substring\(0, \$lastSqlTerminator \+ 1\)/);
  assert.match(build, /Update available\|major update/);
  assert.match(build, /Falló saneamiento del esquema SQL nativo/);
});

test('build MSI bloquea MSI docente sin bootstrap y esquema SQLite nativos', () => {
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  assert.match(build, /RequireDocenteNativePayload/);
  assert.match(build, /prepare-docente-sqlite\.mjs/);
  assert.match(build, /schema\.sql/);
  assert.match(build, /RequireDocenteNativePayload:.*flavorId/);
});

test('tag guard solo permite versiones semver estables o prerelease canonicas', () => {
  const guard = fs.readFileSync(path.join(root, '.github/workflows/tag-release-guard.yml'), 'utf8');
  const guardPattern = guard.match(/tag_release_guard:[\s\S]*?if \[\[ ! "\$TAG_NAME" =~ (.+?) \]\]; then/)?.[1];
  const cleanupPattern = guard.match(/cleanup_invalid_tag:[\s\S]*?if \[\[ "\$TAG_NAME" =~ (.+?) \]\]; then/)?.[1];
  assert.ok(guardPattern, 'el gate debe declarar el formato canónico');
  assert.ok(cleanupPattern, 'el cleanup debe validar tags válidas antes de borrar');
  const canonicalPattern = guardPattern.split(' || ')[0];
  assert.equal(cleanupPattern.split(' || ')[0], canonicalPattern, 'el cleanup debe reconocer la misma versión canónica');
  const canonicalTag = new RegExp(canonicalPattern);
  for (const tag of ['hub-v0.0.0', 'hub-v1.2.3', 'hub-v1.2.3-alpha.1', 'hub-v1.2.3-beta.2', 'hub-v1.2.3-rc.3']) {
    assert.equal(canonicalTag.test(tag), true, `${tag} debe ser válida`);
  }
  for (const tag of ['hub-v01.2.3', 'hub-v1.02.3', 'hub-v1.2.03', 'hub-v1.2.3-beta.01', 'hub-v1.2.3-preview.1']) {
    assert.equal(canonicalTag.test(tag), false, `${tag} debe ser rechazada`);
  }
  const cleanupCondition = guard.match(/cleanup_invalid_tag:[\s\S]*?if \[\[ (.+?) \]\]; then/)?.[1] ?? '';
  assert.match(cleanupCondition, /"\$TAG_NAME" =~/);
  assert.match(cleanupCondition, /! "\$REPOSITORY" =~/);
  assert.doesNotMatch(cleanupCondition, /! "\$TAG_NAME" =~/);
  assert.match(guard, /Formato de tag no permitido/);
});

test('tag guard espera la ventana completa y conserva la tag si el release se retrasa', () => {
  const guard = fs.readFileSync(path.join(root, '.github/workflows/tag-release-guard.yml'), 'utf8');
  assert.match(guard, /timeout-minutes: 205/);
  assert.match(guard, /max_attempts=390/);
  assert.match(guard, /sleep_seconds=30/);
  assert.match(guard, /La tag se conserva para permitir reintento y diagnostico/);
  assert.doesNotMatch(guard, /No se encontro release.*Eliminando tag remoto/);
});

test('helper SQLite aísla solo raíces QA y conserva datos normales', () => {
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  assert.match(helper, /EvaluaPro-QA-Isolated-/);
  assert.match(helper, /programDataRoot/);
  assert.match(helper, /Join-Path \$programDataRoot 'EvaluaPro'/);
  assert.match(helper, /StartsWith\(\$qaRootPrefix/);
  assert.match(helper, /if \(\$isQaInstall\) \{ \$requestedDatabaseUrl = \$localDatabaseUrl \}/);
  assert.match(helper, /localDataDir = Join-Path \$localDataRoot 'data'/);
  assert.match(helper, /StartsWith\(\$qaRootPrefix,[\s\S]*?\$effectiveDatabaseUrl = \$defaultDatabaseUrl/);
});

test('runner dummy usa API docente y no confunde puerto web del dashboard', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  assert.match(runner, /E2E_DOCENTE_API_BASE_URL/);
  assert.match(runner, /http:\/\/127\.0\.0\.1:4000\/api/);
  assert.match(runner, /Dashboard port sirve UI\/control/);
  assert.match(runner, /E2E_DOCENTE_SQLITE_PATH/);
  assert.match(runner, /Start-Process -FilePath 'node\.exe'.*RedirectStandardOutput \$stdoutPath -RedirectStandardError \$stderrPath/);
  assert.match(runner, /dummy-data-cycle\.stderr\.log/);
  assert.match(runner, /WaitForExit\(180000\)/);
  assert.match(runner, /\$seedResult\.verificado -eq \$true/);
  assert.match(runner, /Resolve-InstalledSqlitePath/);
  assert.match(runner, /EVALUAPRO_DATABASE_URL/);
  assert.match(runner, /\$seedResult\.cleanupVerified -eq \$true/);
  assert.doesNotMatch(runner, /\$cleanup -contains 'alumnos-local:3'/);
  assert.doesNotMatch(runner, /\$cleanup -contains 'materias-local:3'/);
  assert.match(runner, /\$cleanup -contains 'cuenta:local-db'/);
});

test('fallback dummy queda confinado a SQLite bajo LOCALAPPDATA', () => {
  const seed = fs.readFileSync(path.join(root, 'scripts/tests/seed-docente-dummy.mjs'), 'utf8');
  assert.doesNotMatch(seed, /V:\/Software\/EvaluaPro\/apps\/backend\/data\/evaluapro\.db/);
  assert.match(seed, /E2E_DOCENTE_SQLITE_PATH/);
  assert.match(seed, /LOCALAPPDATA/);
  assert.match(seed, /realpath\(sqlitePath\)/);
  assert.match(seed, /cleanupVerified = true/);
  assert.match(seed, /prisma\.papeleraItem\.deleteMany/);
  assert.match(seed, /await cleanupLocalFallback\(\)/);
  assert.match(seed, /cuentasRestantes/);
});

test('build-msi bloquea helper Burn obsoleto en el staging del bundle', () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  assert.match(buildMsi, /staging contiene acceso obsoleto/);
  assert.match(buildMsi, /stagedBurnSource -match '\\\$requestJson\\\.TargetDir'/);
  assert.ok(buildMsi.includes("Get-RequestValue\\s+-Request\\s+\\$Request"));
  assert.match(buildMsi, /Add-DocenteNativeCompiledPayload/);
  assert.match(buildMsi, /apps\/frontend\/dist-docente/);
  assert.match(buildMsi, /apps\/backend\/dist/);
  assert.match(buildMsi, /Node \+ SQLite; sin VM\/Mongo/);
  assert.match(buildMsi, /package-lock\.json/);
  assert.ok(buildMsi.includes("npmCommand ci --workspace=apps/backend --include-workspace-root=false --omit=dev --ignore-scripts"));
  assert.ok(buildMsi.includes("Get-ChildItem -LiteralPath $workspaceNodeModules -Recurse -File -Force"));
  assert.ok(buildMsi.includes("Copy-Item -LiteralPath $_.FullName -Destination $destinationModulePath -Force"));
  assert.ok(buildMsi.includes("$backendPackageManifest.dependencies.PSObject.Properties.Name"));
  assert.ok(buildMsi.includes("Falta dependencia de runtime declarada en package.json"));
  assert.match(buildMsi, /requiredRuntimeModule in @\('pdf-parse', 'pdfjs-dist', '\@napi-rs\/canvas'/);
  assert.match(buildMsi, /\.pdf-runtime-smoke\.mjs/);
  assert.match(buildMsi, /PDF TEST/);
  assert.match(buildMsi, /if \(\$reusePrebuiltDependencies\) \{[\s\S]*?npmCommand prune --omit=dev --ignore-scripts --package-lock=false/);
  assert.match(buildMsi, /prismaCliPath = Join-Path \$RootPath 'node_modules\/prisma\/build\/index\.js'/);
  assert.match(buildMsi, /apps\/backend\/package-lock\.json/); // El lockfile hijo solo participa en la verificación de versiones.
  assert.doesNotMatch(buildMsi, /Copy-Item -LiteralPath \(Join-Path \$RootPath 'apps\/backend\/package-lock\.json'\)/);
  assert.match(buildMsi, /InstallerBurnHelper\.ps1/);
});

test('Installer Hub exige resolución mínima y recomienda 1080p', () => {
  const xaml = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml'), 'utf8');
  const code = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs'), 'utf8');
  assert.match(xaml, /Width="1320"[\s\S]*Height="880"[\s\S]*MinWidth="980"[\s\S]*MinHeight="700"/);
  assert.match(xaml, /FontFamily="Segoe UI, Segoe UI Variable Text, Aptos, Arial"/);
  assert.match(xaml, /<Style TargetType="TextBlock">[\s\S]*FontSize" Value="14\.5"/);
  assert.match(xaml, /x:Key="HelpTextStyle"[\s\S]*FontSize" Value="13\.5"[\s\S]*LineHeight" Value="20"/);
  assert.match(code, /MinimumScreenWidth = 1024/);
  assert.match(code, /MinimumScreenHeight = 576/);
  assert.match(code, /1920×1080/);
  assert.match(xaml, /x:Name="BrandStatementTextBlock"[^>]*Text="Instala, actualiza, repara o desinstala EvaluaPro\."/);
  assert.doesNotMatch(xaml, /HeaderFeature|ShowIntroButton|SplashOverlay|SplashPreviousButton|SplashNextButton|SplashCloseButton/);
  assert.match(xaml, /x:Name="TermsStepPanel" Visibility="Visible"/);
  assert.match(xaml, /x:Name="WorkflowProgressTextBlock"/);
  assert.match(xaml, /x:Name="WorkflowProgressBar"/);
  assert.match(code, /MinWidth = Math\.Min\(980, availableWidth\);[\s\S]*MinHeight = Math\.Min\(700, availableHeight\);[\s\S]*Width = Math\.Min\(Width, availableWidth\);[\s\S]*Height = Math\.Min\(Height, availableHeight\);/);
});

test('Installer Hub separa aceptación de licencia y privacidad', () => {
  const xaml = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml'), 'utf8');
  const code = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs'), 'utf8');
  assert.match(xaml, /x:Name="AcceptTermsCheckBox"/);
  assert.match(xaml, /x:Name="AcceptPrivacyCheckBox"/);
  assert.match(code, /AreTermsAccepted/);
  assert.match(code, /AcceptTermsCheckBox\?\.IsChecked ===? true/);
  assert.match(code, /AcceptPrivacyCheckBox\?\.IsChecked ===? true/);
});

test('Installer Hub usa superficies legibles, controles accesibles y estados anunciables', () => {
  const xaml = fs.readFileSync(burnBootstrapperWindowPath, 'utf8');
  const tokenColor = (key) => {
    const match = xaml.match(new RegExp(`x:Key="${key}" Color="(#[0-9A-Fa-f]{6,8})"`));
    assert.ok(match, `Falta el token visual ${key}`);
    return match[1];
  };
  const surface = tokenColor('SurfaceBrush');
  const text = tokenColor('TextBrush');
  const muted = tokenColor('MutedTextBrush');
  const focus = tokenColor('FocusBrush');
  const primaryButton = tokenColor('PrimaryButtonBrush');

  assert.ok(contrastRatio(text, surface) >= 4.5, 'Texto principal: contraste AA mínimo');
  assert.ok(contrastRatio(muted, surface) >= 4.5, 'Texto secundario: contraste AA mínimo');
  assert.ok(contrastRatio('#FFFFFF', primaryButton) >= 4.5, 'Texto del botón primario: contraste AA mínimo');
  assert.ok(contrastRatio(focus, surface) >= 3, 'Foco de teclado: contraste no textual mínimo');
  const comboBackground = '#FF0C1728';
  const comboHighlighted = '#FF263B52';
  assert.ok(contrastRatio(text, comboBackground) >= 4.5, 'Selector cerrado: texto con contraste AA mínimo');
  assert.ok(contrastRatio(text, comboHighlighted) >= 4.5, 'Opción enfocada: texto con contraste AA mínimo');
  assert.ok(contrastRatio(text, primaryButton) >= 4.5, 'Opción seleccionada: texto con contraste AA mínimo');
  assert.ok(contrastRatio(focus, comboBackground) >= 3, 'Selector: indicador de foco con contraste no textual mínimo');
  const disabledComboBackground = '#FF0C1728';
  const disabledComboText = '#FFF8FAFC';
  const disabledComboBorder = '#FF70849A';
  assert.ok(contrastRatio(disabledComboText, disabledComboBackground) >= 4.5, 'Selector deshabilitado: texto con contraste AA mínimo');
  assert.ok(contrastRatio(disabledComboBorder, disabledComboBackground) >= 3, 'Selector deshabilitado: borde no textual mínimo');
  assert.match(xaml, /<Style TargetType="ComboBox">[\s\S]*?<ControlTemplate TargetType="ComboBox">[\s\S]*?x:Name="SelectionPresenter"[\s\S]*?TextElement\.Foreground="\{TemplateBinding Foreground\}"/);
  assert.match(xaml, /<ControlTemplate\.Triggers>[\s\S]*?<Trigger Property="IsEnabled" Value="False">[\s\S]*?TargetName="SelectionBorder" Property="Background" Value="#FF0C1728"[\s\S]*?TargetName="SelectionPresenter" Property="TextElement\.Foreground" Value="#FFF8FAFC"[\s\S]*?TargetName="SelectionPresenter" Property="Opacity" Value="1"/);
  assert.doesNotMatch(xaml, /<\/Style>\s*<\/Style>/, "La plantilla del selector debe cerrar una sola vez su estilo");
  assert.match(xaml, /x:Key="SecondaryButtonStyle"[\s\S]*?MinHeight" Value="40"/);
  assert.match(xaml, /<Style TargetType="CheckBox">[\s\S]*?MinHeight" Value="40"/);
  assert.match(xaml, /<Style TargetType="TextBox">[\s\S]*?IsKeyboardFocused[\s\S]*?FocusBrush/);
  assert.match(xaml, /<Style TargetType="ComboBox">[\s\S]*?IsKeyboardFocusWithin[\s\S]*?FocusBrush/);
  assert.match(xaml, /<Style TargetType="ComboBox">[\s\S]*?Background" Value="#FF0C1728"[\s\S]*?Foreground" Value="\{StaticResource TextBrush\}"/);
  assert.match(xaml, /<Style TargetType="ComboBoxItem">[\s\S]*?Background" Value="#FF0C1728"[\s\S]*?Foreground" Value="\{StaticResource TextBrush\}"[\s\S]*?IsHighlighted[\s\S]*?Background" Value="#FF263B52"[\s\S]*?IsSelected[\s\S]*?Background" Value="\{StaticResource PrimaryButtonBrush\}"/);
  assert.doesNotMatch(xaml, /GlassPatternBrush|GlassAtmosphereBrush|BlurEffect|LinearGradientBrush/);
  assert.doesNotMatch(xaml, /[\u{1F300}-\u{1FAFF}]/u, 'La iconografía no usa emoji');
  assert.doesNotMatch(xaml, /HeaderFeature|ShowIntroButton|SplashOverlay|SplashPreviousButton|SplashNextButton|SplashCloseButton/);
  assert.ok((xaml.match(/AutomationProperties\.LiveSetting="Polite"/g) ?? []).length >= 7);
});

test('Installer Hub mantiene legibilidad en timeline y bitácora', () => {
  const xaml = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml'), 'utf8');
  const code = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs'), 'utf8');

  assert.doesNotMatch(code, /#49616F/);
  assert.match(code, /FontSize = 12,[\s\S]*LineHeight = 18,[\s\S]*Foreground = ToBrush\("#D7E8F5"\),[\s\S]*TextWrapping = TextWrapping\.Wrap/);
  assert.match(code, /Text = stage\.Summary,[\s\S]*FontSize = 13,[\s\S]*TextWrapping = TextWrapping\.Wrap/);
  assert.match(xaml, /x:Name="HardwareOsTextBlock"[\s\S]*FontSize="12"/);
  assert.match(xaml, /x:Name="LogTextBox"[\s\S]*FontSize="12"/);
});

test('launcher docente usa invocación Windows compatible con npm.cmd y Node 24', () => {
  const launcher = fs.readFileSync(path.join(root, 'scripts', 'start-docente-native.mjs'), 'utf8');
  assert.match(launcher, /const nodeCommand/);
  assert.match(launcher, /shell: false/);
  assert.match(launcher, /apps', 'backend', 'dist', 'index\.js'/);
  assert.match(launcher, /serve-docente-static\.mjs/);
  assert.match(launcher, /loadRuntimeEnv/);
  assert.match(launcher, /start \$\{name\}: node/);
  assert.match(launcher, /proc\.stdout\.on\('data'/);
  assert.match(launcher, /proc\.stderr\.on\('data'/);
});

test('launcher docente aísla el ciclo E2E con build sin PWA y SQLite preparado', () => {
  const launcher = fs.readFileSync(path.join(root, 'scripts', 'start-docente-native.mjs'), 'utf8');
  assert.match(launcher, /EVALUAPRO_E2E_BUILD/);
  assert.match(launcher, /VITE_DISABLE_PWA/);
  assert.match(launcher, /VITE_API_BASE_URL/);
  assert.match(launcher, /prepareE2EDatabase/);
  assert.match(launcher, /migrate[\s\S]*diff/);
  assert.match(launcher, /prepare-docente-sqlite\.mjs/);
  assert.match(launcher, /E2E_DOCENTE_SQLITE_PATH/);
});

test('servidor docente nativo no depende de Vite y bloquea traversal', () => {
  const server = fs.readFileSync(path.join(root, 'scripts', 'serve-docente-static.mjs'), 'utf8');
  assert.match(server, /http\.createServer/);
  assert.match(server, /decodeURIComponent/);
  assert.match(server, /buildAssetIndex|assetIndex\.get/);
  assert.match(server, /includes\('\.\.'\)/);
  assert.match(server, /fallback/);
  assert.doesNotMatch(server, /vite|npm run/i);
});

test('bootstrap SQLite docente usa Node nativo y esquema SQL empaquetado', () => {
  const bootstrap = fs.readFileSync(path.join(root, 'scripts', 'prepare-docente-sqlite.mjs'), 'utf8');
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  assert.match(bootstrap, /node:sqlite/);
  assert.match(bootstrap, /DatabaseSync/);
  assert.match(build, /migrate diff --from-empty --to-schema/);
  assert.match(build, /schema\.sql/);
  assert.match(helper, /prepare-docente-sqlite\.mjs/);
  assert.match(helper, /Esquema SQLite local preparado con Node nativo/);
});

test('install y repair detienen procesos Node propios antes de configurar y reemplazar el payload', () => {
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  const start = helper.indexOf('function Invoke-PostInstall');
  const end = helper.indexOf('function Invoke-Update', start);
  assert.ok(start >= 0 && end > start, 'debe localizar el flujo post-install');
  const postInstall = helper.slice(start, end);
  const requestMode = postInstall.indexOf("$installMode = [string](Get-RequestValue -Request $requestJson -Names @('mode', 'Mode') -DefaultValue 'install')");
  const installOrRepairGuard = postInstall.indexOf("if ($installMode.Trim().ToLowerInvariant() -in @('install', 'repair'))");
  const stopProcesses = postInstall.indexOf("-ModuleName Processes -FunctionName 'Stop-EvaluaProOwnedNodeProcesses'", installOrRepairGuard);
  const runtimeConfiguration = postInstall.indexOf('Ensure-InstallerRuntimeContract -TargetDir $targetDir', installOrRepairGuard);
  const expandPayload = postInstall.indexOf('Expand-NativePayload -TargetDir $targetDir -PayloadZip $payloadZip', installOrRepairGuard);

  assert.ok(requestMode >= 0 && requestMode < installOrRepairGuard, 'el modo install/repair debe obtenerse del request; el argumento CLI solo admite post-install');
  assert.ok(installOrRepairGuard >= 0 && stopProcesses > installOrRepairGuard, 'install y repair deben detener los procesos propios');
  assert.ok(runtimeConfiguration > stopProcesses, 'los procesos deben terminar antes de modificar configuración');
  assert.ok(expandPayload > stopProcesses, 'los procesos deben terminar antes de reemplazar archivos');
  assert.match(postInstall, /No se pudieron detener todos los procesos Node de esta instalaci[oó]n antes de aplicar el payload/);
});

test('E2E bloquea payload docente incompleto antes de abrir broker', () => {
  const runner = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1'), 'utf8');
  assert.match(runner, /apps\\backend\\dist\\index\.js/);
  assert.match(runner, /apps\\frontend\\dist-docente\\index\.html/);
  assert.match(runner, /Wait-InstalledPayload/);
});

test('runner E2E PowerShell conserva UTF-8 en Windows PowerShell 5.1', () => {
  const runnerPath = path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1');
  const runnerBytes = fs.readFileSync(runnerPath);
  assert.deepEqual(runnerBytes.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]));
  assert.match(runnerBytes.toString('utf8'), /Instalar \/ Actualizar versión/);
});

test('E2E docente exige elevación solo para el destino per-machine real', () => {
  const runner = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1'), 'utf8');
  assert.match(runner, /targetMachineEntries/);
  assert.match(runner, /foreignMachineEntries/);
  assert.match(runner, /foreign-install-warning/);
  assert.match(runner, /targetMachineInstall=\{0\}/);
});

test('captura web del Installer Hub valida UX y conserva diagnóstico de pantalla ante fallo', () => {
  const runner = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1'), 'utf8');
  const capture = fs.readFileSync(path.join(root, 'scripts', 'tests', 'capture-installer-web.mjs'), 'utf8');

  assert.match(runner, /capture-installer-web\.mjs/);
  assert.match(runner, /-FilePath 'node\.exe' -ArgumentList \$args -TimeoutSec 75/);
  assert.match(runner, /\$Name -like 'playwright-\*'.*Get-Content -LiteralPath \$stderr -Tail 12/s);
  assert.match(runner, /Diagnostico visual \{0\}: \{1\}/);
  assert.match(capture, /\.app-loading'\)\.waitFor\(\{ state: 'hidden', timeout: 30_000 \}\)/);
  assert.match(capture, /getByRole\('heading', \{ name: 'Plataforma Docente', exact: true \}\)/);
  assert.match(capture, /responseStatus !== 200/);
  assert.match(capture, /mainScrollWidth > layout\.mainClientWidth/);
  assert.match(capture, /unnamedVisibleControls > 0/);
  assert.match(capture, /primaryActionInViewport/);
  assert.match(capture, /page\.screenshot\(\{ path: outputPath, fullPage: false \}\)/);
  assert.match(capture, /\.failure\.png/);
  assert.match(capture, /\.failure\.json/);
  assert.match(capture, /diagnostics\.pageErrors/);
  assert.match(capture, /estado=\$\{JSON\.stringify\(summary\)\}/);
});

test('E2E protege datos e instalaciones preexistentes y limpia solo su destino QA', () => {
  const runner = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1'), 'utf8');
  const preflightDatabase = runner.indexOf("if ($script:sharedProgramDataDatabaseExistedAtStart -and -not ($isolatedCandidateRun -or $script:upgradingExistingInstall))");
  const preflightInstall = runner.indexOf("if (-not $AllowExistingInstall -and $existing.Count -gt 0)");
  const activeProcessGuard = runner.indexOf("$activeInstallerHubProcesses = @(");
  const installFlow = runner.indexOf("if ([string]::IsNullOrWhiteSpace($BaselineBundlePath))");
  const startInstaller = runner.indexOf('Invoke-PreviousVersionRelatedBundleUpgrade', installFlow);

  assert.ok(preflightDatabase >= 0 && preflightInstall > preflightDatabase);
  assert.ok(activeProcessGuard > preflightInstall, 'primero se deben validar base e instalaciones existentes');
  assert.ok(installFlow > activeProcessGuard && startInstaller > installFlow, 'el instalador solo se inicia después de las guardas previas');
  assert.match(runner, /Get-FileHash -LiteralPath \$path -Algorithm SHA256/);
  assert.match(runner, /function Assert-SharedProgramDataSqliteUnchanged/);
  assert.match(runner, /-Item 'shared-programdata-sqlite-unchanged'/);
  assert.match(runner, /\$targetInsideLocalAppData/);
  assert.match(runner, /\$normalizedTargetRoot -ne \$defaultInstallRoot/);
  assert.match(runner, /\$script:initialUninstallRegistryPaths = @\(\$existing \| ForEach-Object/);
  assert.match(runner, /\$newRemainingEntries\.Count -eq 0 -and \$preservedInitialEntries\.Count/);
  assert.match(runner, /\$script:upgradingExistingInstall = \$registryInventoryCompatible -and \$targetHasPriorPayload[\s\S]*?stableCandidate/);
  assert.match(runner, /\$installedPackagePath = Join-Path \$normalizedTargetRoot 'package\.json'/);
  assert.match(runner, /\$installedVersionMetadataPath = Join-Path \$normalizedTargetRoot 'config\\app-version\.json'/);
  assert.match(runner, /\$targetHasPriorPayload = \$payloadIsBehind -or \$versionMetadataIsBehind/);
  assert.match(runner, /\$registryInventoryCompatible = \$existing\.Count -le 1/);
  assert.match(runner, /\$registeredPayloadVersion -ge \(Normalize-InstallerProductVersion/);
  assert.match(runner, /\$validInstallMode = \$isolatedCandidateRun -or \$isolatedBaselineUpgradeRun -or \$script:upgradingExistingInstall/);
  assert.match(runner, /\$installMode = if \(\$script:upgradingExistingInstall\)[\s\S]*?'stable-upgrade-existing-install'[\s\S]*?\$isolatedBaselineUpgradeRun[\s\S]*?'isolated-baseline-upgrade'[\s\S]*?\$isolatedCandidateRun[\s\S]*?'isolated-candidate'/);
  assert.match(runner, /if \(-not \$validInstallMode\) \{[\s\S]*?Modo E2E de instalación inválido/);
  assert.match(runner, /-Item 'valid-install-mode' -Ok \$validInstallMode/);
  assert.match(runner, /\$singleCurrentRegistration = \$postUpgradeEntries\.Count -eq 1/);
  assert.match(runner, /-Item 'version-updated'/);
  assert.match(runner, /pre-upgrade-database-backup\.json/);
  assert.match(runner, /\$databasePath = if \(\$script:upgradingExistingInstall\) \{\s*Get-ConfiguredInstalledSqlitePath/);
  assert.doesNotMatch(runner, /Stop-InstallerHubProcesses/);
  assert.match(runner, /taskkill\.exe \/PID \$process\.Id \/T \/F/);
  assert.match(runner, /Hay procesos Installer Hub activos(?:: [^\r\n]+)?\. El runner no los cerrará/);
  assert.match(runner, /\$script:qaMutationStarted = \$false/);
  assert.match(runner, /\$script:qaMutationStarted = \$true[\s\S]*?Invoke-PreviousVersionRelatedBundleUpgrade/);
  assert.match(runner, /function Invoke-PreviousVersionRelatedBundleUpgrade[\s\S]*?Invoke-InstallerHubMode -Mode 'install' -BundlePath/);
  assert.match(runner, /if \(\$script:qaMutationStarted -and -not \$script:upgradingExistingInstall\) \{\s*try \{\s*\$currentProfileExists/);
});

test('E2E verifica el Node empaquetado y no cuenta procesos Node ajenos del host', () => {
  const runner = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1'), 'utf8');
  const processResolver = runner.slice(runner.indexOf('function Get-InstalledNodeProcesses'), runner.indexOf('function Assert-NativeStable'));
  const nativeCheck = runner.slice(runner.indexOf('function Assert-NativeStable'), runner.indexOf('function Capture-UrlWithPlaywright'));
  const nativeEvidence = runner.slice(runner.indexOf('function Export-NativeEvidence'), runner.indexOf('function Get-InstalledNodeProcesses'));

  assert.match(processResolver, /Join-Path \$installedRoot 'runtime\\node\\node\.exe'/);
  assert.match(processResolver, /Get-CimInstance Win32_Process -Filter "Name='node\.exe'"/);
  assert.match(processResolver, /ExecutablePath/);
  assert.match(processResolver, /StringComparison\]::OrdinalIgnoreCase/);
  assert.match(nativeCheck, /\$running = @\(Get-InstalledNodeProcesses\)/);
  assert.doesNotMatch(nativeCheck, /Get-Process -Name "node"/);
  assert.match(nativeEvidence, /Get-InstalledNodeProcesses/);
});

test('helper post-install eleva escritura de configuración per-machine', () => {
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  assert.match(helper, /WindowsBuiltInRole\]::Administrator/);
  assert.match(helper, /Start-Process -FilePath 'powershell\.exe' -Verb RunAs/);
  assert.match(helper, /RequestJsonBase64/);
  assert.match(helper, /InstallerRequestJson/);
  assert.doesNotMatch(helper, /'-Mode', 'post-install', '-RequestPath', \$RequestPath/);
});

test('installer hub WPF publica timeline por etapas y resumen de error MSI visible', () => {
  const bootstrapper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaProBootstrapperApplication.cs'), 'utf8');
  const mainWindowXaml = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml'), 'utf8');
  const mainWindowCodeBehind = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs'), 'utf8');

  assert.match(bootstrapper, /StageDetection = "detection"/);
  assert.match(bootstrapper, /TryExtractMsiFailureReason/);
  assert.match(bootstrapper, /FailureDisplay/);
  assert.match(bootstrapper, /GetShellWindow/);
  assert.match(bootstrapper, /GetDesktopWindow/);
  assert.match(mainWindowXaml, /StageTimelineHost/);
  assert.match(mainWindowXaml, /FailureSummaryBorder/);
  assert.match(mainWindowCodeBehind, /UpdateWorkflow\(InstallerWorkflowView workflow\)/);
});

test('bootstrapper Burn WPF implementa resiliencia ante errores, msiInstalled y obtencion de version', () => {
  const bootstrapperCode = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaProBootstrapperApplication.cs'), 'utf8');
  const mainWindowCode = fs.readFileSync(burnBootstrapperWindowCodePath, 'utf8');

  assert.match(mainWindowCode, /AssemblyInformationalVersionAttribute/);
  assert.match(bootstrapperCode, /OnDetectPackageComplete/);
  assert.match(bootstrapperCode, /PackageState\.Present/);
  assert.match(bootstrapperCode, /olderRelatedBundleVersion/);
  assert.match(bootstrapperCode, /private string ResolveOperationMode\(DetectionPayload payload, bool isGenuinelyInstalled\)/);
  assert.ok(bootstrapperCode.includes('var diagnosticsHealthy = payload.Ready'));
  assert.ok(bootstrapperCode.includes('payload.System?.Issues is { Count: 0 }'));
  assert.ok(bootstrapperCode.includes('payload.Lifecycle?.State, "repairable"'));
  assert.ok(bootstrapperCode.includes('payload.Prerequisites.All(prerequisite => prerequisite.Installed)'));
  assert.ok(bootstrapperCode.includes('var remediationHealthy = payload.Remediation is null'));
  assert.match(bootstrapperCode, /versionUpgradeAvailable/);
  assert.match(bootstrapperCode, /GetAssemblyMetadataVersion\("EvaluaProAppVersion"\)/);
  assert.match(bootstrapperCode, /GetHubVersion\(\)/);
  assert.match(bootstrapperCode, /public string HubVersion \{ get; set; \}/);
  assert.match(bootstrapperCode, /fallbackBundleUpgradeAvailable/);
  assert.match(bootstrapperCode, /appVersionKnown && targetApp > currentApp/);
  assert.match(bootstrapperCode, /targetApp >= currentApp && targetHub > currentHub/);
  const installerHelper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  assert.match(installerHelper, /\["hubVersion"\]\s*=\s*ReadConfigVersion/);
  assert.match(installerHelper, /private static string ReadConfigVersion\(/);
  assert.match(bootstrapperCode, /ResolveOperationMode\(payload, isGenuinelyInstalledHeadless\)/);
  assert.match(bootstrapperCode, /DispatcherUnhandledException/);
  assert.match(bootstrapperCode, /UnhandledException/);
  assert.match(bootstrapperCode, /MessageBox\.Show/);
});

test('Installer Hub cumple contrato DESIGN.md de layout y accesibilidad WPF', () => {
  const design = fs.readFileSync(designDocPath, 'utf8');
  const uxCriteria = fs.readFileSync(path.join(root, 'docs', 'UX_QUALITY_CRITERIA.md'), 'utf8');
  const installerHubDocs = fs.readFileSync(path.join(root, 'docs', 'INSTALLER_HUB.md'), 'utf8');
  const mainWindowXaml = fs.readFileSync(burnBootstrapperWindowPath, 'utf8');
  const mainWindowCode = fs.readFileSync(burnBootstrapperWindowCodePath, 'utf8');
  const bootstrapperCode = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaProBootstrapperApplication.cs'), 'utf8');
  const bootstrapperProject = fs.readFileSync(burnBootstrapperProjectPath, 'utf8');

  assert.match(design, /Fuente de verdad visual y UX para las superficies operativas de EvaluaPro/);
  assert.match(design, /frontend docente, portal alumno, admin negocio, Dashboard local e Installer Hub/);
  assert.match(design, /## Layout Wizard Moderno/);
  assert.match(design, /1024x768/);
  assert.match(design, /AutomationProperties\.Name/);
  assert.match(design, /Desinstalacion estandar|Desinstalación estandar|Desinstalación estándar/);
  assert.match(design, /Layout Wizard Moderno/);
  assert.match(design, /Preparar, Revisar, Ejecutar y Resultado/);
  assert.match(design, /#F6F8FA/);
  assert.match(uxCriteria, /docs\/DESIGN\.md/);
  assert.match(installerHubDocs, /`DESIGN\.md`/);

  assert.match(mainWindowXaml, /Width="1320"/);
  assert.match(mainWindowXaml, /Height="880"/);
  assert.match(mainWindowXaml, /MinWidth="980"/);
  assert.match(mainWindowXaml, /MinHeight="700"/);
  assert.match(mainWindowXaml, /CardShadow.*BlurRadius="24".*ShadowDepth="4".*Opacity="0\.24"/);
  assert.match(mainWindowXaml, /x:Name="ProgressPulseTransform"/);
  assert.match(mainWindowCode, /StartProgressPulseAnimation/);
  assert.match(mainWindowCode, /StopProgressPulseAnimation/);
  assert.doesNotMatch(mainWindowXaml, /Canvas IsHitTestVisible="False"/);
  // El Hub nativo conserva radios contenidos para distinguir paneles y controles.
  assert.doesNotMatch(mainWindowXaml, /CornerRadius="(?:1[9]|[2-9][0-9])"/);
  assert.match(mainWindowXaml, /KeyboardNavigation\.TabNavigation="Cycle"/);
  assert.match(mainWindowXaml, /x:Name="StepperHost"/);
  assert.match(mainWindowXaml, /x:Name="StepHost"/);
  assert.match(mainWindowCode, /textBlock\.Text = label;\s*AutomationProperties\.SetName\(textBlock, \$"\{label\} · \{state\}"\);/);
  assert.match(mainWindowXaml, /x:Name="PrepareStepPanel"/);
  assert.match(mainWindowXaml, /<ScrollViewer x:Name="ReviewStepPanel"[\s\S]*?VerticalScrollBarVisibility="Auto"/);
  assert.match(mainWindowXaml, /x:Name="ExecuteStepPanel"/);
  assert.match(mainWindowXaml, /x:Name="ResultStepPanel"/);
  assert.match(mainWindowXaml, /PrimaryButtonStyle/);
  assert.match(mainWindowXaml, /SecondaryButtonStyle/);
  assert.match(mainWindowXaml, /DangerButtonStyle/);
  assert.match(mainWindowXaml, /FieldLabelStyle/);
  assert.match(mainWindowXaml, /HelpTextStyle/);
  assert.match(mainWindowXaml, /StepCardStyle/);
  assert.match(mainWindowXaml, /StatusBadgeStyle/);
  assert.match(mainWindowXaml, /#(?:FF)?0F766E/);
  assert.match(mainWindowXaml, /#(?:FF)?2563EB/);
  assert.match(mainWindowXaml, /#B45309/);
  assert.match(mainWindowXaml, /#B42318/);
  assert.match(mainWindowXaml, /#15803D/);
  assert.doesNotMatch(mainWindowXaml, /#F3EFE7|#F7F2E9|#F4F1EA/);
  assert.match(mainWindowXaml, /x:Key="SurfaceBrush" Color="#FF142237"/);
  assert.doesNotMatch(mainWindowXaml, /GlassPatternBrush|GlassAtmosphereBrush|BlurEffect|LinearGradientBrush/);
  assert.match(bootstrapperCode, /Guid\.NewGuid\(\)/);
  assert.match(bootstrapperCode, /correlationId/);
  assert.doesNotMatch(mainWindowXaml, /x:Name="AdvancedConfigExpander"/);
  assert.doesNotMatch(mainWindowXaml, /Configuración avanzada|Mongo URI|MongoDB/i);
  assert.doesNotMatch(mainWindowXaml, /x:Name="MongoUriTextBox"|x:Name="NodeEnvTextBox"|x:Name="ApiPortTextBox"/);
  assert.match(mainWindowXaml, /x:Name="HardwareOsTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="HardwareCpuRamTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="HardwareDiskSpaceTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="HardwarePackageModeTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="SummaryInstallDirTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="EstimatedTimeTextBlock"/);
  assert.match(mainWindowCode, /RefreshHardwareMetrics/);
  assert.match(mainWindowXaml, /x:Name="LogExpander"[\s\S]*?IsExpanded="False"/);
  assert.match(mainWindowXaml, /Text="Evidencia técnica"[\s\S]*?%ProgramData%\\EvaluaPro\\installer-hub\\logs/);
  assert.match(mainWindowXaml, /AutomationProperties\.Name="Ruta de bitácoras técnicas"/);
  assert.doesNotMatch(mainWindowXaml, /ToolTip="Detalle por requisito\."/);
  assert.match(mainWindowXaml, /<Style TargetType="ToolTip">[\s\S]*?<Setter Property="MaxWidth" Value="360"/);
  assert.match(mainWindowXaml, /x:Name="ModeImpactBorder"/);
  assert.match(mainWindowXaml, /x:Name="ModeImpactTitleTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="ModeImpactChecklistTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="PrereqSummaryBorder"/);
  assert.match(mainWindowXaml, /x:Name="PrereqSummaryTextBlock"/);
  assert.match(mainWindowCode, /Listo: requisitos cubiertos para EvaluaPro/);
  assert.doesNotMatch(mainWindowCode, /100% optimizado/);
  assert.match(mainWindowXaml, /x:Name="PrereqSummaryHintTextBlock"/);
  assert.match(mainWindowXaml, /AutomationProperties\.HelpText="Carpeta destino donde se instalará EvaluaPro\. Mantén el puntero para consultar la ruta completa\.[^"]*"/);
  assert.match(mainWindowXaml, /PlacementTarget\.Text, RelativeSource=\{RelativeSource AncestorType=ToolTip\}/);
  assert.match(mainWindowXaml, /x:Name="FooterNextActionTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="InstallerLogoFrame"/);
  assert.match(mainWindowXaml, /x:Name="InstallerLogoImage"[\s\S]*?evaluapro-installer-logo\.png[\s\S]*?RenderOptions\.BitmapScalingMode="HighQuality"/);
  assert.doesNotMatch(mainWindowXaml, /SplashInstallerLogoImage/);
  assert.doesNotMatch(mainWindowXaml, /x:Name="OfficialLogoFrame"/);
  assert.doesNotMatch(mainWindowXaml, /x:Name="OfficialLogoImage"/);
  assert.doesNotMatch(mainWindowXaml, /x:Name="BrandGraphicStrip"/);
  assert.doesNotMatch(mainWindowXaml, /x:Name="SplashOfficialLogoImage"/);
  assert.match(mainWindowXaml, /Icon="pack:\/\/application:,,,\/assets\/evaluapro-installer-logo\.png"/);
  assert.match(bootstrapperProject, /ApplicationIcon>[\s\S]*installer-logo-contrast\.ico/);
  assert.match(bootstrapperProject, /logos\\evaluapro-installer-logo-contrast\.png" Link="assets\/evaluapro-installer-logo\.png"/);
  assert.doesNotMatch(bootstrapperProject, /logos\\evaluapro-official-hero\.png" Link="assets\/evaluapro-installer-logo\.png"/);
  assert.doesNotMatch(bootstrapperProject, /logos\\logo_sys\.png" Link="assets\/evaluapro-official-imagotipo\.png"/);
  assert.doesNotMatch(bootstrapperProject, /oauth-logo-evaluapro-512\.png" Link="assets\/evaluapro-installer-logo\.png"/);
  assert.doesNotMatch(mainWindowXaml, /evaluapro-official-(hero|imagotipo)\.png/);
  assert.doesNotMatch(mainWindowXaml, />Docente local</);
  assert.doesNotMatch(mainWindowXaml, />Evidencia</);
  assert.doesNotMatch(mainWindowXaml, />Guiado</);
  assert.doesNotMatch(mainWindowXaml, /x:Name="SplashGraphicIndicators"/);
  assert.doesNotMatch(mainWindowXaml, /HeaderFeature|SplashFeature|SplashOverlay|ShowIntroButton/);
  assert.match(mainWindowXaml, /x:Key="TermsTextBrush" Color="#FFE6EDF5"/);
  assert.match(mainWindowXaml, /x:Name="TermsText"[\s\S]*Foreground="\{StaticResource TermsTextBrush\}"/);
  assert.match(mainWindowXaml, /x:Name="TermsStepPanel" Visibility="Visible"/);
  assert.match(mainWindowXaml, /x:Name="TermsStepPanel"[\s\S]*?<RowDefinition Height="\*" \/>[\s\S]*?<RowDefinition Height="Auto" \/>[\s\S]*?<RowDefinition Height="Auto" \/>[\s\S]*?x:Name="AcceptTermsCheckBox" Grid.Row="1"[\s\S]*?x:Name="AcceptPrivacyCheckBox" Grid.Row="2"/);
  assert.match(mainWindowXaml, /BrandTileStyle/);
  assert.match(mainWindowXaml, /x:Name="StepConnectorTermsPrepare"/);
  assert.match(mainWindowXaml, /x:Name="StepConnectorExecuteResult"/);
  assert.match(mainWindowXaml, /x:Name="StatusVisualPlate"/);
  assert.match(mainWindowXaml, /x:Name="StatusVisualIcon"/);
  assert.match(mainWindowXaml, /x:Name="LogExpander"[\s\S]*?Background="#FF18324A"[\s\S]*?BorderBrush="#4C7894"/);
  assert.match(mainWindowXaml, /x:Name="LogExpander"[\s\S]*?Header="Bitácora técnica"[\s\S]*?HeaderTemplate/);
  assert.match(mainWindowXaml, /HeaderTemplate[\s\S]*?Text="\{Binding\}"[\s\S]*?Foreground="\{StaticResource TextBrush\}"/);
  assert.match(mainWindowXaml, /x:Name="ModeImpactIconPlate"/);
  assert.match(mainWindowXaml, /x:Name="ModeImpactIcon"/);
  assert.match(mainWindowXaml, /x:Name="PrereqSummaryIconPlate"/);
  assert.match(mainWindowXaml, /x:Name="PrereqSummaryIcon"/);
  assert.match(mainWindowXaml, /IconPlateStyle/);
  assert.match(mainWindowXaml, /x:Name="LiveExplanationBorder"/);
  assert.match(mainWindowXaml, /x:Name="LiveExplanationTitleTextBlock"/);
  assert.match(mainWindowXaml, /x:Name="LiveExplanationTextBlock"/);
  assert.match(mainWindowXaml, /Qué está pasando/);

  for (const controlName of [
    'FlavorComboBox',
    'ModeComboBox',
    'InstallDirTextBox',
    'PrereqListView',
    'InstallProgressBar',
    'LogTextBox',
    'BackButton',
    'NextButton',
    'DetectButton',
    'StartButton',
    'RestartNowButton',
    'CloseButton'
  ]) {
    const controlPattern = new RegExp(`x:Name="${controlName}"[\\s\\S]*?AutomationProperties\\.Name=`);
    assert.match(mainWindowXaml, controlPattern, `${controlName} debe tener AutomationProperties.Name`);
  }

  assert.match(mainWindowXaml, /Content="_Revisar equipo"/);
  assert.match(mainWindowXaml, /Content="_Atrás"/);
  assert.match(mainWindowXaml, /Content="_Siguiente"/);
  assert.match(mainWindowXaml, /Content="_Continuar"/);
  assert.match(mainWindowXaml, /Content="Reiniciar _ahora"/);
  assert.match(mainWindowXaml, /Content="_Cerrar"/);
  assert.match(mainWindowXaml, /x:Name="AcceptTermsCheckBox"[\s\S]*?Checked="AcceptTermsCheckBox_OnClick"[\s\S]*?Unchecked="AcceptTermsCheckBox_OnClick"/);
  assert.doesNotMatch(mainWindowXaml, /x:Name="AcceptTermsCheckBox"[\s\S]*?Click="AcceptTermsCheckBox_OnClick"/);
  assert.match(mainWindowCode, /DetectButton\.Focus\(\)/);
  assert.match(mainWindowCode, /GetModeActionLabel\(normalizedMode\)\.Replace\("_", string\.Empty\)/);
  assert.match(mainWindowCode, /enum WizardStep/);
  assert.match(mainWindowCode, /SetWizardStep\(WizardStep\.Prepare\)/);
  assert.match(mainWindowCode, /BackButton_OnClick/);
  assert.match(mainWindowCode, /NextButton_OnClick/);
  assert.match(mainWindowCode, /RefreshModeImpact\(normalizedMode\)/);
  assert.match(mainWindowCode, /RefreshPrerequisiteSummary\(rows\)/);
  assert.match(mainWindowCode, /RefreshFooterGuidance\(\)/);
  assert.match(mainWindowCode, /RefreshStatusVisual\(workflow\)/);
  assert.match(mainWindowCode, /RefreshStepConnectors\(hasFailure\)/);
  assert.match(mainWindowCode, /SetStepConnector\(Rectangle connector/);
  assert.match(mainWindowCode, /ModeImpactIcon\.Data = RepairGeometry/);
  assert.match(mainWindowCode, /PrereqSummaryIcon\.Data = CrossGeometry/);
  assert.match(mainWindowCode, /RefreshLiveExplanationForStep\(\)/);
  assert.match(mainWindowCode, /SetLiveExplanation\(string title, string description\)/);
  assert.match(mainWindowCode, /SetLiveExplanation\("Revisión en curso"/);
  assert.match(mainWindowCode, /SetLiveExplanation\("Ejecución iniciada"/);
  assert.match(mainWindowCode, /ToolTipText =>/);
  assert.match(mainWindowCode, /AccessibleSummary =>/);
});

test('Installer Hub tiene QA UIAutomation no destructivo para ciclo de vida visual', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const runner = fs.readFileSync(installerHubUiLifecyclePath, 'utf8');
  const bootstrapper = fs.readFileSync(burnBootstrapperSourcePath, 'utf8');

  assert.equal(
    packageJson.scripts['test:installer-hub:ui'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tests/installer-hub-ui-lifecycle.ps1'
  );

  assert.match(runner, /UIAutomationClient/);
  assert.match(runner, /dist\\installer\\installer-local-paths\.json/);
  assert.match(runner, /reports\\qa\\installer-hub-ui/);
  assert.match(runner, /installer-hub-ui-automation-report\.json/);
  assert.match(runner, /installer-hub-ui-automation\.log/);
  assert.match(runner, /installer-hub-burn\.log/);
  assert.match(runner, /ArgumentList @\('\/repair', '-l', \$burnLogArgument\)/);
  assert.match(runner, /burnLogPath = \$burnLogPath/);
  assert.match(runner, /EVALUAPRO_INSTALLER_UI_QA_NO_PRODUCT_ACTION/);
  assert.match(runner, /EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP/);
  assert.match(runner, /EVALUAPRO_INSTALLER_SIMULATE_AUTO_BOOTSTRAP/);
  assert.match(runner, /EVALUAPRO_INSTALLER_SIMULATE_PRODUCT_ACTION/);
  assert.match(runner, /EVALUAPRO_INSTALLER_ASSUME_INTERNET/);
  assert.match(runner, /Capture-Window/);
  assert.match(runner, /01-splash/);
  assert.match(runner, /02-preparar/);
  assert.match(runner, /03-revisar/);
  assert.match(runner, /04-ejecutar-busy/);
  assert.match(runner, /05-resultado/);
  assert.match(runner, /06-avanzado/);
  assert.match(runner, /07-min-980x700/);
  assert.match(runner, /RequestedWidth 980 -RequestedHeight 700/);
  assert.match(runner, /IsWindowAtPoint\(IntPtr expectedWindow, int x, int y\)/);
  assert.match(runner, /\[EvaluaProQaNativeWindow\]::IsWindowAtPoint\(\$handle/);
  assert.match(runner, /CopyFromScreen\(\$x, \$y, 0, 0, \$bitmap\.Size\)/);
  assert.match(runner, /IsWindowVisible\(\$handle\)/);
  assert.doesNotMatch(runner, /SetForegroundWindow|GetForegroundWindow|PrintWindow|SetCursorPos/);
  assert.match(runner, /MoveWindow/);
  assert.match(runner, /Select-ComboItem/);
  assert.match(runner, /Test-ScrollPattern/);
  assert.match(runner, /StartButton/);
  assert.match(runner, /RestartNowButton/);
  assert.match(runner, /CloseButton/);
  assert.match(runner, /Stop-OwnedProcessTree -RootProcess \$process -ExpectedRootPath \$bundlePath/);
  assert.doesNotMatch(runner, /Stop-Process -Id \$process\.Id -Force/);

  assert.match(bootstrapper, /EVALUAPRO_INSTALLER_UI_QA_NO_PRODUCT_ACTION/);
  assert.match(bootstrapper, /SimulateUiQaProductActionAsync/);
  assert.match(bootstrapper, /No se ejecuto la transaccion Burn\/MSI/);
  assert.match(bootstrapper, /El producto real no fue modificado/);
});

test.skip('Legacy: Installer Hub tenía runner E2E docente con guardas remotas', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  const readiness = fs.readFileSync(path.join(root, 'scripts', 'installer-hub-vm-readiness.ps1'), 'utf8');
  const elevatedLauncher = fs.readFileSync(path.join(root, 'scripts', 'start-installer-hub-e2e-elevated.ps1'), 'utf8');
  const vmLauncher = fs.readFileSync(vmE2eLauncherPath, 'utf8');
  const vmInVm = fs.readFileSync(vmE2eInVmPath, 'utf8');
  const hostCanaryLauncher = fs.readFileSync(hostCanaryLauncherPath, 'utf8');
  const autoE2eLauncher = fs.readFileSync(autoE2eLauncherPath, 'utf8');
  const qaSecretSetup = fs.readFileSync(qaSecretSetupPath, 'utf8');

  assert.equal(
    packageJson.scripts['test:installer-hub:e2e:docente'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tests/installer-hub-e2e-docente.ps1'
  );
  assert.equal(
    packageJson.scripts['installer:hub:vm-readiness'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/installer-hub-vm-readiness.ps1'
  );
  assert.equal(
    packageJson.scripts['installer:hub:e2e:elevated'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-installer-hub-e2e-elevated.ps1'
  );
  assert.equal(
    packageJson.scripts['installer:hub:e2e:host-canary'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/run-e2e-host-canary.ps1'
  );
  assert.equal(
    packageJson.scripts['installer:hub:e2e:auto'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/run-e2e-auto.ps1'
  );
  assert.equal(
    packageJson.scripts['installer:hub:e2e:set-qa-secret'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/set-e2e-qa-secret.ps1'
  );

  assert.match(runner, /IUnderstandThisMutatesVm/);
  assert.match(runner, /ExpectedSnapshotName = 'pre-evaluapro-installer-e2e'/);
  assert.match(runner, /ExpectedVmComputerName = 'EVALPRO-E2E'/);
  assert.match(runner, /ExpectedHostCanaryComputerName = 'TEZKATLI'/);
  assert.match(runner, /\[switch\]\$AllowHostCanary/);
  assert.match(runner, /host-canary-identity/);
  assert.match(runner, /Host canary autorizado/);
  assert.match(runner, /Assert-RunningInsideExpectedVm/);
  assert.match(runner, /COMPUTERNAME=\$current expected=\$expected/);
  assert.match(runner, /EVALUAPRO_E2E_VM_SNAPSHOT/);
  assert.match(runner, /dist\\installer\\installer-local-paths\.json/);
  assert.match(runner, /EvaluaPro-InstallerHub-docente-local/);
  assert.match(runner, /function Get-Sha256Hash/);
  assert.match(runner, /System\.Security\.Cryptography\.SHA256/);
  assert.match(runner, /Assert-Hash/);
  assert.match(runner, /Captura omitida/);
  assert.match(runner, /detectionTimeoutSec = if \(\$AllowHostCanary\) \{ 420 \} else \{ 240 \}/);
  assert.match(runner, /function Get-LatestDetectPrereqsState/);
  assert.match(runner, /detect-response-ready/);
  assert.match(runner, /Get-EvaluaProUninstallEntries/);
  assert.doesNotMatch(runner, /Invoke-DockerStableStack|Assert-DockerStable|Export-DockerEvidence/);
  assert.doesNotMatch(runner, /LastDockerExitCode|docker compose|docker-ps|docker-inspect|docker-logs|docker-context|docker-images/);
  assert.match(runner, /Capture-DocenteEntryScreenshots/);
  assert.match(runner, /Test-UpdateSmoke/);
  assert.match(runner, /\/api\/update\/status/);
  assert.match(runner, /update-status\.json/);
  assert.match(runner, /\$Name -match 'manifest\|config\|update-status'/);
  assert.match(runner, /RestartNowButton/);
  assert.match(runner, /restart-required/);
  assert.match(runner, /Write-TutorialMarkdown/);
  assert.match(runner, /Assert-NoActiveEvaluaProAfterUninstall/);
  assert.doesNotMatch(runner, /mongo_local|api_docente_prod|web_docente_prod/);
  assert.match(runner, /runtime-audit-before\.json/);
  assert.match(runner, /runtime-audit-after\.json/);
  assert.match(runner, /healthchecks\.json/);
  assert.match(runner, /\/api\/salud/);
  assert.match(runner, /\/api\/status/);
  assert.match(runner, /playwright.*screenshot/s);
  assert.match(runner, /screenshots/);
  assert.match(runner, /manifest/);
  assert.match(runner, /processes/);
  assert.match(runner, /report\.json/);
  assert.match(runner, /tutorial\.md/);
  assert.match(runner, /Invoke-InstallerHubMode -Mode 'install'/);
  assert.match(runner, /Invoke-InstallerHubMode -Mode 'repair'/);
  assert.match(runner, /Invoke-InstallerHubMode -Mode 'uninstall'/);
  assert.match(runner, /Invoke-InstalledAppHost -Action 'verify-installation'/);
  assert.match(runner, /Invoke-InstalledAppHost -Action 'open-dashboard'/);
  assert.match(runner, /Test-UpdateSmoke -BaseUrl \$dashboardBase/);
  assert.match(runner, /Wait-NativeDashboardHealth/);
  assert.match(runner, /\$freshWindow = Find-Window -TimeoutSec 1/);
  assert.match(runner, /\$lastText = Get-WindowTextSnapshot -Window \$Window/);
  assert.match(runner, /installation\.manifest\.json/);
  assert.match(runner, /update-config\.json/);
  assert.match(runner, /programdata-installer-hub-logs/);
  assert.match(runner, /processes-before\.json/);
  assert.match(runner, /processes-after\.json/);
  assert.match(runner, /installer-hub-e2e-docente-report\.json/);

  const tutorial = fs.readFileSync(path.join(root, 'docs', 'tutoriales', 'installer-hub-docente-e2e.md'), 'utf8');
  assert.match(tutorial, /Tutorial visual E2E Installer Hub docente-local/);
  assert.match(tutorial, /Plataforma docente nativa/);
  assert.match(tutorial, /Update smoke/);
  assert.match(tutorial, /run-e2e-launcher\.ps1 -DryRun/);
  assert.match(tutorial, /acceptsCredentialParameter=true/);
  assert.match(tutorial, /-Credential/);
  assert.match(tutorial, /-QaPassSecureString/);
  assert.match(tutorial, /powershell-direct-e2e-launch\.json/);
  assert.match(tutorial, /no guardar passwords/i);
  assert.doesNotMatch(tutorial, /Docker stable|docker compose|docker\//i);
  assert.doesNotMatch(runner, /docker compose --profile prod up --no-build -d/);
  assert.match(tutorial, /report\.json/);
  assert.match(tutorial, /## Capturas/);

  assert.match(readiness, /No instala, no repara, no arranca el Hub y no modifica la VM/);
  assert.match(readiness, /Test-WSMan -ComputerName \$ComputerName/);
  assert.match(readiness, /Get-VM -Name \$VmName/);
  assert.match(readiness, /EVALUAPRO_E2E_VM_SNAPSHOT/);
  assert.match(readiness, /installer-hub-vm-readiness\.json/);

  assert.match(elevatedLauncher, /Start-Process[\s\S]*-Verb RunAs/);
  assert.match(elevatedLauncher, /Start-VM -Name '\$VmName'/);
  assert.match(elevatedLauncher, /Test-WSMan -ComputerName '\$ExpectedVmComputerName'/);
  assert.match(elevatedLauncher, /WinRmTimeoutSeconds = 180/);
  assert.match(elevatedLauncher, /installer-hub-vm-readiness\.ps1/);
  assert.match(elevatedLauncher, /if \(\`\$LASTEXITCODE -ne 0\) \{ throw 'VM readiness fallo; no se ejecuta E2E mutante\.' \}/);
  assert.match(elevatedLauncher, /ExpectedVmComputerName = 'EVALPRO-E2E'/);
  assert.match(elevatedLauncher, /Readiness OK\. Ejecuta el runner mutante dentro de la VM/);
  assert.doesNotMatch(elevatedLauncher, /installer-hub-e2e-docente\.ps1/);
  assert.doesNotMatch(elevatedLauncher, /-IUnderstandThisMutatesVm/);
  assert.match(elevatedLauncher, /\[switch\]\$DryRun/);
  assert.match(elevatedLauncher, /if \(\$DryRun\)/);

  assert.match(vmLauncher, /Read-Host -AsSecureString -Prompt 'Password QA evaluaqa'/);
  assert.match(vmLauncher, /\[System\.Management\.Automation\.PSCredential\]\$Credential/);
  assert.match(vmLauncher, /\[System\.Security\.SecureString\]\$QaPassSecureString/);
  assert.match(vmLauncher, /if \(-not \$Credential\)/);
  assert.match(vmLauncher, /if \(-not \$QaPassSecureString\)/);
  assert.match(vmLauncher, /acceptsCredentialParameter = \$true/);
  assert.match(vmLauncher, /acceptsQaPassSecureString = \$true/);
  assert.match(vmLauncher, /\[switch\]\$DryRun/);
  assert.match(vmLauncher, /function Get-ReadinessReport/);
  assert.match(vmLauncher, /installer-hub-vm-readiness\.json/);
  assert.match(vmLauncher, /VM readiness no esta verde/);
  assert.match(vmLauncher, /State=Running/);
  assert.match(vmLauncher, /SecureStringToBSTR/);
  assert.match(vmLauncher, /ZeroFreeBSTR/);
  assert.match(vmLauncher, /Invoke-Command -VMName \$VMName -Credential \$Credential/);
  assert.match(vmLauncher, /ArgumentList \$qaPass, \$ExpectedSnapshotName, \$ExpectedVmComputerName/);
  assert.doesNotMatch(vmLauncher, /ArgumentList\s+'[^']+'/);
  assert.doesNotMatch(vmLauncher, /EVALUAPRO_QA_PASS=.*[A-Za-z0-9]/);
  assert.match(vmInVm, /\[Parameter\(Mandatory=\$true\)\]/);
  assert.match(vmInVm, /QaPass requerido/);
  assert.match(vmInVm, /ProjectRoot = 'C:\\EvaluaPro'/);
  assert.match(vmInVm, /function Write-LaunchReport/);
  assert.match(vmInVm, /powershell-direct-e2e-launch\.json/);
  assert.match(vmInVm, /missing-project-root/);
  assert.match(vmInVm, /missing-e2e-runner/);
  assert.match(vmInVm, /COMPUTERNAME\.Equals\(\$ExpectedVmComputerName/);
  assert.match(vmInVm, /EVALUAPRO_E2E_VM_SNAPSHOT = \$ExpectedSnapshotName/);
  assert.doesNotMatch(vmInVm, /installer:hub:vm-readiness/);
  assert.doesNotMatch(vmInVm, /QaPass\s*=\s*'[^']+'/);

  assert.match(hostCanaryLauncher, /ExpectedHostCanaryComputerName = 'TEZKATLI'/);
  assert.match(hostCanaryLauncher, /requiresQaPassSecureString = \$true/);
  assert.match(hostCanaryLauncher, /supportsEnvQaPass = \$true/);
  assert.match(hostCanaryLauncher, /autoGeneratesEphemeralQaPass = \$true/);
  assert.match(hostCanaryLauncher, /RandomNumberGenerator/);
  assert.match(hostCanaryLauncher, /PromptForQaPass/);
  assert.match(hostCanaryLauncher, /New-SecureStringFromPlainText/);
  assert.match(hostCanaryLauncher, /System\.Security\.SecureString/);
  assert.match(hostCanaryLauncher, /qaPassSecretConfigured/);
  assert.match(hostCanaryLauncher, /Resolve-QaPassSecureString/);
  assert.match(hostCanaryLauncher, /EVALUAPRO_QA_PASS/);
  assert.match(hostCanaryLauncher, /ConvertTo-SecureString/);
  assert.match(hostCanaryLauncher, /mutatesHost = \$true/);
  assert.match(hostCanaryLauncher, /Read-Host -AsSecureString -Prompt 'Password QA evaluaqa'/);
  assert.doesNotMatch(hostCanaryLauncher, /EVALUAPRO_DOCKER_RUNTIME/);
  assert.doesNotMatch(vmInVm, /EVALUAPRO_DOCKER_RUNTIME/);
  assert.match(hostCanaryLauncher, /-AllowHostCanary/);
  assert.match(hostCanaryLauncher, /-SkipSnapshotCheck/);
  assert.match(hostCanaryLauncher, /ZeroFreeBSTR/);
  assert.doesNotMatch(hostCanaryLauncher, /EVALUAPRO_QA_PASS\s*=\s*'[^']+'/);

  assert.match(autoE2eLauncher, /ValidateSet\('host-canary', 'vm', 'all'\)/);
  assert.match(autoE2eLauncher, /run-e2e-host-canary\.ps1/);
  assert.match(autoE2eLauncher, /run-e2e-launcher\.ps1/);
  assert.match(autoE2eLauncher, /start-installer-hub-e2e-elevated\.ps1/);
  assert.match(autoE2eLauncher, /Invoke-HostCanary/);
  assert.match(autoE2eLauncher, /Invoke-VmE2E/);
  assert.match(autoE2eLauncher, /QaPassSecureString/);
  assert.match(autoE2eLauncher, /QaPassSecretPath/);
  assert.match(autoE2eLauncher, /PromptForQaPass/);
  assert.doesNotMatch(autoE2eLauncher, /EVALUAPRO_QA_PASS\s*=\s*'[^']+'/);

  assert.match(qaSecretSetup, /ConvertFrom-SecureString/);
  assert.match(qaSecretSetup, /current-windows-user-dpapi/);
  assert.match(qaSecretSetup, /FromEnvironment/);
  assert.match(qaSecretSetup, /Clear/);
  assert.doesNotMatch(qaSecretSetup, /EVALUAPRO_QA_PASS\s*=\s*'[^']+'/);
});

test('build-msi publica BA personalizada y conserva contrato de asset publico por flavor', () => {
  const buildScript = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'config', 'installer-flavors.json'), 'utf8'));

  assert.match(buildScript, /solo se soporta en Windows/);
  assert.match(buildScript, /RuntimeInformation/);
  assert.match(buildScript, /Publish-BurnBootstrapperApp/);
  assert.match(buildScript, /Remove-StaleInstallerArtifacts/);
  assert.match(buildScript, /Write-InstallerLocalPathsManifest/);
  assert.match(buildScript, /_internal/);
  assert.match(buildScript, /Assert-CanonicalInstallerIcon/);
  assert.match(buildScript, /MsiSourcePath/);
  assert.match(buildScript, /\$DotNetExecutable publish/);
  assert.match(buildScript, /BootstrapperApp/);
  assert.match(buildScript, /Invoke-InstallerHashesGeneration/);
  assert.match(buildScript, /\$manifestChannel\s*=\s*if \(\$IsolateBundleIdentity\) \{ 'qa' \} else \{ 'stable' \}/);
  assert.match(buildScript, /-RequestedVersion \$effectiveVersionTag -RequestedAppVersion \$payloadVersion -Channel \$manifestChannel -FlavorId \$manifestFlavorId/);
  assert.match(buildScript, /\$args \+= @\('-Channel', \$Channel\)/);
  assert.match(buildScript, /\$args \+= @\('-FlavorId', \$FlavorId\)/);
  assert.equal(catalog.flavors.every((flavor) => flavor.bundleName === flavor.installerHubExeName), true);
});

test('generador de hashes publica SHASUMS256 agregado por directorio contractual', () => {
  const hashScript = fs.readFileSync(path.join(root, 'scripts', 'generate-installer-hashes.ps1'), 'utf8');

  assert.match(hashScript, /SHASUMS256\.txt/);
  assert.match(hashScript, /\$shasumsByDirectory/);
  assert.match(hashScript, /GetEnumerator\(\)/);
  assert.match(hashScript, /\[string\]\$FlavorId/);
  assert.match(hashScript, /\$flavors\s*=\s*@\(\$flavors \| Where-Object/);
  assert.match(hashScript, /\$requestedFlavorId = \$FlavorId/);
  assert.match(hashScript, /\$manifestParams\.FlavorId = \$requestedFlavorId/);
});

test('firma de instaladores regenera hashes y manifest despues de mutar binarios', () => {
  const signScript = fs.readFileSync(path.join(root, 'scripts', 'sign-installer-artifacts.ps1'), 'utf8');

  assert.match(signScript, /generate-installer-hashes\.ps1/);
  assert.match(signScript, /Test-AlreadySignedValid/);
  assert.match(signScript, /Ya firmado y valido; se omite/);
  assert.match(signScript, /'-InstallerDir'[\s\S]*\$InstallerDir/);
  assert.match(signScript, /\$hashArgs = @\([\s\S]*'-File'[\s\S]*\$hashScript/);
  assert.match(signScript, /\$hashProcess\s*=\s*Start-Process[\s\S]*-ArgumentList\s+\$hashArgs[\s\S]*-PassThru/);
  assert.match(signScript, /\$hashProcess\.ExitCode/);
  assert.match(signScript, /EVALUAPRO_RELEASE_FLAVOR/);
  assert.match(signScript, /EVALUAPRO_RELEASE_COMMIT/);
  assert.match(signScript, /config\\hub-version\.json/);
  assert.doesNotMatch(signScript, /package\.json/);
  assert.match(signScript, /sin certificado de firma configurado/);
  assert.match(signScript, /Falta artefacto requerido para firmar el release/);
  assert.doesNotMatch(signScript, /& \$hashScript -InstallerDir \$InstallerDir\s+if \(\$LASTEXITCODE -ne 0\)/);
  assert.match(signScript, /post-firma/);
});

test('wrapper Install-EvaluaPro lanza el Hub sin forzar RunAs', () => {
  const wrapper = fs.readFileSync(path.join(root, 'scripts', 'Install-EvaluaPro.ps1'), 'utf8');

  assert.match(wrapper, /Start-Process -FilePath \$targetPath -WorkingDirectory \$InstallersDir \| Out-Null/);
  assert.doesNotMatch(wrapper, /-Verb RunAs/);
});

test.skip('installer burn ejecuta MSI con msiexec y deja trazabilidad de errores de Node', () => {
  const commonModule = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1'), 'utf8');
  const prereqInstaller = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqInstaller.psm1'), 'utf8');
  const prereqDetector = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1'), 'utf8');

  assert.match(commonModule, /msiexec\.exe/);
  assert.match(commonModule, /\/L\*v/);
  assert.match(commonModule, /Get-InstallerHubLastProcessResult/);

  assert.match(prereqInstaller, /Log MSI:/);
  assert.match(prereqInstaller, /codigo 1603 \(MSI\)/);

  assert.match(prereqDetector, /Node no detectado o no ejecutable/);
});

test.skip('helper Burn detecta prerequisitos con contrato JSON estable', () => {
  if (process.platform !== 'win32') {
    return;
  }

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-burn-helper-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  fs.writeFileSync(requestPath, JSON.stringify({ flavorId: 'saas-completo' }, null, 2), 'utf8');

  try {
    const shell = getAvailablePowerShell();
    if (!shell) {
      return;
    }

    execFileSync(shell, [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      burnHelperPath,
      '-Mode',
      'detect-prereqs',
      '-RequestPath',
      requestPath,
      '-ResponsePath',
      responsePath
    ], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000
    });

    const payload = JSON.parse(fs.readFileSync(responsePath, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(payload.ok, true);
    assert.equal(payload.phase, 'detect-prereqs');
    assert.equal(typeof payload.exitCode, 'number');
    assert.equal(typeof payload.message, 'string');
    assert.equal(Array.isArray(payload.logs), true);
    assert.equal(typeof payload.data.recommendedMode, 'string');
    assert.equal(typeof payload.data.system.internetOk, 'boolean');
    assert.equal(Array.isArray(payload.data.prerequisites), true);
    if (payload.data.remediation) {
      assert.equal(typeof payload.data.remediation.requiresRestart, 'boolean');
      assert.equal(typeof payload.data.remediation.restartReason, 'string');
      assert.equal(typeof payload.data.remediation.resumeToken, 'string');
      assert.equal(typeof payload.data.remediation.phase, 'string');
    }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test.skip('helper Burn respeta EVALUAPRO_INSTALLER_ASSUME_INTERNET en deteccion', () => {
  if (process.platform !== 'win32') {
    return;
  }

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-burn-helper-internet-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  fs.writeFileSync(requestPath, JSON.stringify({ flavorId: 'saas-completo' }, null, 2), 'utf8');

  try {
    const shell = getAvailablePowerShell();
    if (!shell) {
      return;
    }

    execFileSync(shell, [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      burnHelperPath,
      '-Mode',
      'detect-prereqs',
      '-RequestPath',
      requestPath,
      '-ResponsePath',
      responsePath
    ], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000,
      env: {
        ...process.env,
        EVALUAPRO_INSTALLER_ASSUME_INTERNET: '1'
      }
    });

    const payload = JSON.parse(fs.readFileSync(responsePath, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(payload.ok, true);
    assert.equal(payload.data.system.internetOk, true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test.skip('helper Burn prioriza runtime Node host valido antes de descarga remota', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');

  assert.match(helper, /EVALUAPRO_INSTALLER_USE_HOST_NODE_RUNTIME/);
  assert.match(helper, /Get-Command\s+'node\.exe'/);
  assert.match(helper, /\$hostMajor -ge \$requiredMajor/);
  assert.match(helper, /Copy-Item[\s\S]+Get-EmbeddedNodeMajorVersion/);
  assert.match(helper, /source\s+=\s+'host-node'/);
});

test.skip('helper Burn alinea rutas de shortcuts con verificacion post-install', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');

  assert.match(helper, /EVALUAPRO_DESKTOP_PATH[\s\S]+USERPROFILE[\s\S]+Desktop/);
  assert.match(helper, /EVALUAPRO_STARTMENU_PATH[\s\S]+APPDATA[\s\S]+Start Menu\\Programs\\EvaluaPro/);
  assert.match(helper, /& \$shortcutsScript -Port 4519 -IncludeDevShortcut \(\[bool\]\$includeDevShortcut\)/);
  assert.match(helper, /No se pudieron regenerar accesos directos oficiales/);
});

test.skip('bootstrapper Burn WPF .NET 8 orquesta deteccion, MSI y helper post-install', () => {
  const project = fs.readFileSync(burnBootstrapperProjectPath, 'utf8');
  const program = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'Program.cs'), 'utf8');
  const source = fs.readFileSync(burnBootstrapperSourcePath, 'utf8');
  const windowXaml = fs.readFileSync(burnBootstrapperWindowPath, 'utf8');
  const windowCode = fs.readFileSync(burnBootstrapperWindowCodePath, 'utf8');
  const helper = fs.readFileSync(burnHelperPath, 'utf8');

  assert.match(project, /<TargetFramework>net8\.0-windows<\/TargetFramework>/);
  assert.match(project, /<UseWPF>true<\/UseWPF>/);
  assert.match(project, /WixToolset\.BootstrapperApplicationApi/);

  assert.doesNotMatch(program, /\[STAThread\]/);
  assert.match(program, /ManagedBootstrapperApplication\.Run/);
  assert.match(program, /--native-helper/);
  assert.match(program, /NativeInstallerHelper\.Run/);

  assert.match(source, /engineHandle\?\.Detect\(\)/);
  assert.match(source, /var exitCode = operationFinished\.Task\.GetAwaiter\(\)\.GetResult\(\)/);
  assert.match(source, /engineHandle\?\.Quit\(exitCode\)/);
  assert.match(source, /StartNativeHelperProcess/);
  assert.match(source, /ArgumentList\.Add\("--native-helper"\)/);
  assert.doesNotMatch(source, /StartPowerShellHelperProcess|CreatePowerShellHelperStartInfo|GetPowerShellExecutableCandidates/);
  assert.doesNotMatch(source, /LaunchApprovedExe/);
  assert.match(source, /detect-prereqs/);
  assert.match(source, /RunAutomaticRemediationFromDetectionAsync/);
  assert.match(source, /EnsurePrerequisitesReadyAsync/);
  assert.match(source, /RemediationPayload/);
  assert.match(source, /RequiresRestart/);
  assert.match(source, /RegisterRunOnceForResume/);
  assert.match(source, /GetOperationTitle/);
  assert.match(source, /GetWorkflowHint/);
  assert.match(source, /GetStageDisplayLabel/);
  assert.match(source, /PersistResumeState/);
  assert.match(source, /RequestSystemRestart/);
  assert.match(source, /post-install/);
  assert.match(source, /GetOperationProgressVerb/);
  assert.match(source, /GetStageDisplayLabel/);
  assert.match(source, /GetPostOperationStageTitle/);
  assert.match(source, /GetOperationCompletedTitle/);
  assert.match(source, /EvaluaPro", "installer-hub", "logs"/);
  assert.match(source, /InstallFolder/);
  assert.match(source, /SelectedFlavorId/);
  assert.match(source, /DispatcherUnhandledException/);
  assert.match(source, /StartUiThread fatal exception/);
  assert.match(source, /ConfigureInitialFlavorLayout/);
  assert.match(source, /NotifyInitialDetectionCompleted/);

  assert.match(windowXaml, /install/);
  assert.match(windowXaml, /repair/);
  assert.match(windowXaml, /uninstall/);
  assert.match(windowXaml, /SelectionChanged="ModeComboBox_OnSelectionChanged"/);
  assert.doesNotMatch(windowXaml, /BrandModeBadgeTextBlock/);
  assert.doesNotMatch(windowXaml, /BrandFlavorBadgeTextBlock/);
  assert.match(windowXaml, /BrandVersionBadgeTextBlock/);
  assert.match(windowXaml, /BrandStatementTextBlock/);
  assert.match(windowXaml, /Analizando prerequisitos\.\.\./);
  assert.doesNotMatch(windowXaml, /Configuración avanzada|Mongo URI|MongoDB/i);
  assert.doesNotMatch(windowXaml, /Requerir activación de licencia/);
  assert.doesNotMatch(windowXaml, /SplashOverlay|SplashCloseButton|ShowIntroButton/);
  assert.match(windowXaml, /RestartNowButton/);
  assert.match(windowXaml, /evaluapro-installer-logo\.png/);
  assert.doesNotMatch(windowXaml, /evaluapro-official-(hero|imagotipo)\.png/);
  assert.match(windowCode, /ConfigureInitialFlavorLayout/);
  assert.match(windowCode, /NotifyInitialDetectionCompleted/);
  assert.match(windowCode, /SetRestartActionVisible/);
  assert.match(windowCode, /RestartRequested/);
  assert.match(windowCode, /ModeChanged/);
  assert.match(windowCode, /RefreshOperationalChrome/);
  assert.doesNotMatch(windowCode, /StartSplashFallbackWatcher|DismissSplashOverlay|ShowIntroButton_OnClick|SplashNextButton_OnClick/);
  assert.match(windowXaml, /WorkflowHeaderTitleTextBlock/);

  assert.match(helper, /ValidateSet\('detect-prereqs', 'post-install', 'update', 'uninstall'\)/);
  assert.match(helper, /Mode -eq 'update'/);
  assert.match(helper, /Mode -eq 'uninstall'/);
  assert.match(helper, /configuracion_operativa/);
  assert.match(helper, /verificacion_final/);
  assert.match(helper, /blindaje_licencia_local/);
  assert.match(helper, /portable-license\.mjs/);
  assert.match(helper, /mode -ne 'uninstall' -and \[string\]\$flavor\.flavorId -eq 'saas-completo'/);
});

test('resolucion de flavors funciona en layout plano del bundle Burn', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installer-flat-'));
  const commonModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1');
  try {
    const flatCatalogPath = path.join(tempRoot, 'installer-flavors.json');
    fs.writeFileSync(flatCatalogPath, JSON.stringify({
      version: 1,
      defaultFlavorId: 'saas-completo',
      flavors: [
        {
          flavorId: 'saas-completo',
          installerHubExeName: 'EvaluaPro-InstallerHub-saas-completo.exe',
          requireLocalPortal: false
        }
      ]
    }, null, 2), 'utf8');

    const script = `
Import-Module -Force -WarningAction SilentlyContinue '${commonModulePath.replace(/'/g, "''")}'
$catalog = Get-InstallerFlavorCatalog -RootPath '${tempRoot.replace(/'/g, "''")}'
$catalog | ConvertTo-Json -Depth 8
`.trim();

    const result = runPowerShell(script);
    if (result.skipped) {
      return;
    }

    const parsed = parseJsonOutput(result.stdout);
    assert.equal(parsed.defaultFlavorId, 'saas-completo');
    assert.equal(Array.isArray(parsed.flavors), true);
    assert.equal(parsed.flavors.length, 1);
    assert.equal(parsed.flavors[0].flavorId, 'saas-completo');
    assert.equal(parsed.flavors[0].requireLocalPortal, false);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('resolver SHASUMS soporta pattern preferido y fallback dinamico por canal', () => {
  const commonModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1');
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${commonModulePath.replace(/'/g, "''")}'
$text = @'
aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  node-v24.11.1-x64.msi
bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb  node-v24.14.1-x64.msi
cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc  node-v24.14.1-win-x64.zip
'@
$preferred = Resolve-InstallerHubPackageFromShasums -Text $text -PreferredPattern 'node-v24.11.1-x64.msi' -FallbackRegex '^node-v24\\.\\d+\\.\\d+-x64\\.msi$'
$fallback = Resolve-InstallerHubPackageFromShasums -Text $text -PreferredPattern 'node-v24.99.9-x64.msi' -FallbackRegex '^node-v24\\.\\d+\\.\\d+-x64\\.msi$'
[pscustomobject]@{
  preferred = $preferred
  fallback = $fallback
} | ConvertTo-Json -Depth 10
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.preferred.matchedBy, 'preferred-pattern');
  assert.equal(parsed.preferred.fileName, 'node-v24.11.1-x64.msi');
  assert.equal(parsed.fallback.matchedBy, 'fallback-regex');
  assert.equal(parsed.fallback.fileName, 'node-v24.14.1-x64.msi');
});

test.skip('runtime Burn concentra configuracion operativa, prerequisitos y blindaje de licencia', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');
  const operationalConfig = fs.readFileSync(operationalConfigModulePath, 'utf8');
  const license = fs.readFileSync(licenseSecurityModulePath, 'utf8');
  const prereqInstaller = fs.readFileSync(prereqInstallerModulePath, 'utf8');

  assert.match(helper, /configuracion_operativa/);
  assert.match(helper, /verificacion_final/);
  assert.match(helper, /blindaje_licencia_local/);
  assert.match(helper, /FlavorId|flavorId/);
  assert.match(operationalConfig, /DATABASE_URL|databaseUrl/);
  assert.doesNotMatch(operationalConfig, /MONGODB_URI|mongoUri/);
  assert.match(operationalConfig, /NODE_ENV|nodeEnv/);
  assert.match(operationalConfig, /PUERTO_API|puertoApi/);
  assert.match(operationalConfig, /PUERTO_PORTAL|puertoPortal/);
  assert.match(operationalConfig, /PORTAL_ALUMNO_API_KEY|portalAlumnoApiKey/);
  assert.match(operationalConfig, /GOOGLE_OAUTH_CLIENT_ID|requireGoogleOAuth/);
  assert.match(operationalConfig, /UpdateChannel|updateChannel/);
  assert.match(operationalConfig, /UpdateOwner|updateOwner/);
  assert.match(operationalConfig, /UpdateRepo|updateRepo/);
  assert.match(operationalConfig, /UpdateAssetName|updateAssetName/);
  assert.match(operationalConfig, /UpdateShaAssetName|updateShaAssetName/);
  assert.match(operationalConfig, /UpdateRequireSha256|updateRequireSha256/);
  assert.match(operationalConfig, /New-Item -ItemType Directory -Force -Path \$updateConfigDir/);
  assert.match(license, /Initialize-EvaluaProPortableAdminLicense/);
  assert.match(prereqInstaller, /Invoke-PrerequisiteInstallationFlow/);
});

test.skip('runtime embebido rehace runtime y evita Move-Item frágil', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');

  assert.match(helper, /Runtime Node embebido preparado desde Node host/);
  assert.match(helper, /source = 'host-node'/);
  assert.match(helper, /\$hostMajor -ge \$requiredMajor/);
  assert.match(helper, /Remove-Item -LiteralPath \$runtimeRoot -Recurse -Force -ErrorAction Stop/);
  assert.match(helper, /New-Item -ItemType Directory -Path \$runtimeRoot -Force \| Out-Null/);
  assert.match(helper, /Copy-Item -Path \(Join-Path \$expandedRoot\.FullName '\*'\) -Destination \$stagingRoot -Recurse -Force/);
  assert.match(helper, /New-Item -ItemType Directory -Path \$nodeRoot -Force \| Out-Null/);
  assert.match(helper, /Copy-Item -Path \(Join-Path \$stagingRoot '\*'\) -Destination \$nodeRoot -Recurse -Force/);
  assert.doesNotMatch(helper, /Move-Item -LiteralPath \$stagingRoot -Destination \$nodeRoot -Force/);
});

test.skip('helper Burn limpia residuos de uninstall y omite refresh/verification restringida', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');
  const operationalConfig = fs.readFileSync(operationalConfigModulePath, 'utf8');

  assert.match(helper, /Invoke-DesktopAssetRefresh -InstallDir \$installDir -FlavorId \(\[string\]\$flavor\.flavorId\) -SkipManifestUpdate/);
  assert.match(helper, /if \(\$mode -eq 'uninstall'\) \{/);
  assert.match(helper, /Remove-InstallerInstallDirectory -InstallDir \$installDir/);
  assert.match(helper, /Blindaje de licencia omitido en uninstall\./);
  assert.match(operationalConfig, /if \(\$Mode -eq 'uninstall'\) \{/);
  assert.match(operationalConfig, /Configuracion operativa omitida en desinstalacion\./);
});

test('solo Burn queda soportado y el legado WinForms desaparece del arbol', () => {
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'installer-hub', 'InstallerHub.ps1')), false);
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'installer-hub', 'modules', 'WizardUi.psm1')), false);
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'installer-hub', 'modules', 'ProductInstaller.psm1')), false);
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'installer-hub', 'modules', 'ReleaseResolver.psm1')), false);
});

test('scripts del runtime Burn no usan operadores exclusivos de PowerShell 7', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');
  const common = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1'), 'utf8');
  const license = fs.readFileSync(licenseSecurityModulePath, 'utf8');
  const prereqInstaller = fs.readFileSync(prereqInstallerModulePath, 'utf8');
  assert.doesNotMatch(helper, /\?\?/);
  assert.doesNotMatch(common, /\?\?/);
  assert.doesNotMatch(license, /\?\?/);
  assert.doesNotMatch(prereqInstaller, /\?\?/);
});

test('helper Burn acepta installDir moderno sin romper StrictMode de PowerShell 5', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');

  assert.match(helper, /function Get-RequestValue/);
  assert.match(helper, /function Get-TargetInstallDir/);
  assert.match(helper, /'TargetDir', 'targetDir', 'InstallDir', 'installDir'/);
  assert.doesNotMatch(helper, /\$requestJson\.TargetDir/);
});

test('helper Burn prepara contrato runtime instalado para dashboard docente', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');

  assert.match(helper, /function Ensure-InstallerRuntimeContract/);
  assert.match(helper, /apps\\backend\\data\\examenes_dev/);
  assert.match(helper, /apps\\backend\\data\\examenes_prod/);
  assert.match(helper, /apps\\backend\\data\\examenes_test/);
  assert.match(helper, /runtime\\node\\node\.exe/);
  assert.match(helper, /scripts\\launcher-broker\.ps1/);
  assert.match(helper, /ConvertTo-VbsStringLiteralContent/);
  assert.match(helper, /function Write-InstallerRuntimeEnv/);
  assert.match(helper, /JWT_SECRETO/);
  assert.match(helper, /Ensure-OmrSigningConfig/);
  assert.match(helper, /New-InstallerSecret/);
  assert.match(helper, /DATABASE_URL/);
  assert.match(helper, /BACKEND_DATABASE_URL/);
  assert.match(helper, /EVALUAPRO_API_DOCENTE_IMAGE/);
  assert.match(helper, /BACKEND_SQLITE_DATA_DIR_DOCKER/);
  assert.match(helper, /BACKEND_DATABASE_URL_DOCKER/);
  assert.doesNotMatch(helper, /EVALUAPRO_IMAGE_TAG/);
  assert.match(helper, /Write-InstallerEnvMap/);
  assert.match(helper, /Import-Module \$operationalConfigModule(?: -DisableNameChecking)? -Force/);
  assert.match(helper, /Invoke-EvaluaProOperationalConfiguration/);
  assert.match(helper, /function Assert-InstallerRuntimeEnv/);
  assert.match(helper, /Contrato runtime incompleto en \.env/);
  assert.match(helper, /db push --schema/);
  assert.match(helper, /Payload docente incompleto: no existe Prisma CLI o schema/);
  assert.match(helper, /LOCALAPPDATA/);
  assert.match(helper, /docente-local/);
  assert.match(helper, /reaplicar el contrato docente/);
  assert.match(helper, /runtimeEnv = Read-InstallerEnvMap -Path \$envPath/);
  assert.match(helper, /Ruta SQLite docente/);
  assert.match(helper, /apps\\backend\\dist\\index\.js/);
});

test('descarga de prerequisitos usa fallback HttpClient -> BITS -> Invoke-WebRequest', () => {
  const common = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1'), 'utf8');
  assert.match(common, /Add-Type -AssemblyName 'System\.Net\.Http'/);
  assert.match(common, /Start-BitsTransfer/);
  assert.match(common, /Invoke-WebRequest -Uri \$Url -OutFile \$Destination/);
  assert.match(common, /Descarga fallida por todos los metodos/);
});

test('elevacion UAC relanza con ruta absoluta y working directory del script', () => {
  const common = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1'), 'utf8');
  assert.match(common, /Resolve-InstallerElevationScriptPath/);
  assert.match(common, /Split-Path -Parent \$resolvedScriptPath/);
  assert.match(common, /WorkingDirectory = \$workingDirectory/);
  assert.match(common, /ArgumentList = \(\$quotedArgs -join ' '\)/);
});

test('elevacion UAC prepara copia estable cuando el script vive en IXP temp', () => {
  if (process.platform !== 'win32') {
    return;
  }

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-ixp-'));
  const ixpDir = path.join(tempRoot, 'IXP123.TMP');
  fs.mkdirSync(ixpDir, { recursive: true });
  fs.writeFileSync(path.join(ixpDir, 'installer-hub.ps1'), 'Write-Host "hub"', 'utf8');
  fs.writeFileSync(path.join(ixpDir, 'Common.psm1'), 'Write-Host "common"', 'utf8');
  try {
    const script = `
Import-Module -Force -WarningAction SilentlyContinue '${path.join(root, 'scripts', 'installer-burn', 'modules', 'Common.psm1').replace(/'/g, "''")}'
$resolved = Resolve-InstallerElevationScriptPath -ScriptPath '${path.join(ixpDir, 'installer-hub.ps1').replace(/'/g, "''")}'
[pscustomobject]@{
  resolved = $resolved
  exists = Test-Path -LiteralPath $resolved
  parentName = Split-Path -Leaf (Split-Path -Parent $resolved)
  commonExists = Test-Path -LiteralPath (Join-Path (Split-Path -Parent $resolved) 'Common.psm1')
  originalParentName = Split-Path -Leaf '${ixpDir.replace(/'/g, "''")}'
} | ConvertTo-Json -Depth 6
`.trim();
    const result = runPowerShell(script);
    if (result.skipped) {
      return;
    }
    const parsed = parseJsonOutput(result.stdout);
    assert.equal(parsed.exists, true);
    assert.equal(parsed.commonExists, true);
    assert.notEqual(parsed.parentName, parsed.originalParentName);
    assert.match(String(parsed.resolved || ''), /EvaluaProInstallerHub-Elevated/i);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('smoke del bundle Burn publico queda declarado en workflows post-build', () => {
  const stableWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci-installer-windows.yml'), 'utf8');
  const betaWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-beta.yml'), 'utf8');

  assert.match(stableWorkflow, /Smoke GUI del bundle Burn publico empaquetado/);
  assert.match(stableWorkflow, /dist\/installer\/docente-local\/EvaluaPro-InstallerHub-docente-local-v\*\.exe/);
  assert.match(betaWorkflow, /Smoke GUI del bundle Burn publico empaquetado/);
  assert.match(betaWorkflow, /dist\/installer\/docente-local\/EvaluaPro-InstallerHub-docente-local-v\*\.exe/);
  for (const workflow of [stableWorkflow, betaWorkflow]) {
    assert.match(workflow, /Start-Process -FilePath \$exe(\.FullName)? -PassThru/);
    assert.match(workflow, /El bundle Burn publico se cerro antes del smoke timeout|El Installer Hub empaquetado se cerro antes del smoke timeout|El bundle Burn no mantuvo activo EvaluaPro\.BurnBootstrapperApp\.exe tras el arranque|La interfaz WPF del Installer Hub se cerró antes del smoke timeout/);
  }
  assert.match(stableWorkflow, /SMOKE_BURN_FAILURE:/);
  assert.match(stableWorkflow, /SMOKE_BURN_SESSION_LOG:/);
  assert.match(stableWorkflow, /SMOKE_BURN_DIAGNOSTIC_CAPTURE_FAILURE:/);
  assert.match(stableWorkflow, /resume\\s\*token.*REDACTED/);
  assert.match(stableWorkflow, /EvaluaPro-InstallerHub-fatal\.log/);
});

test('launcher broker unifica shortcuts, hub y splash state', () => {
  const broker = fs.readFileSync(path.join(root, 'scripts', 'launcher-broker.ps1'), 'utf8');
  const dashboard = fs.readFileSync(path.join(root, 'scripts', 'launcher-dashboard.mjs'), 'utf8');
  assert.match(dashboard, /nativeDocenteCommand/);
  assert.match(dashboard, /start-docente-native\.mjs/);
  assert.doesNotMatch(dashboard, /'docente-native':\s*'npm run/);
  const trayHidden = fs.readFileSync(path.join(root, 'scripts', 'launcher-tray-hidden.vbs'), 'utf8');
  const shortcuts = fs.readFileSync(path.join(root, 'scripts', 'create-shortcuts.ps1'), 'utf8');
  const manifestScript = fs.readFileSync(path.join(root, 'scripts', 'generate-installation-manifest.ps1'), 'utf8');

  assert.match(broker, /booting_dashboard/);
  assert.match(broker, /booting_stack/);
  assert.match(broker, /Test-RequiresLocalPortal/);
  assert.match(broker, /healthy/);
  assert.match(broker, /degraded/);
  assert.match(broker, /failed/);
  assert.match(trayHidden, /launcher-broker\.ps1/);
  assert.match(trayHidden, /runId/);
  const shortcutManifest = JSON.parse(fs.readFileSync(path.join(root, 'config', 'shortcuts-manifest.json'), 'utf8'));
  const shortcutNames = shortcutManifest.shortcuts.map((entry) => entry.name);
  assert.equal(shortcutNames.includes('EvaluaPro - Hub'), true);
  assert.equal(shortcutNames.includes('EvaluaPro - Desinstalar'), true);
  assert.equal(shortcutManifest.shortcuts.some((entry) => entry.operation === 'open-hub'), true);
  assert.equal(shortcutManifest.shortcuts.some((entry) => entry.operation === 'uninstall'), true);
  assert.match(shortcuts, /\$targetPowerShell\s*=\s*Join-Path \$env:WINDIR/);
  assert.match(shortcuts, /if \(\$operation -eq 'open-hub'\)/);
  assert.match(shortcuts, /-NonInteractive -ExecutionPolicy Bypass -STA -WindowStyle Hidden/);
  assert.match(shortcuts, /-Action open-hub -Port \$Port -Mode auto/);
  assert.match(broker, /Iniciando desinstalacion guiada/);
  assert.match(shortcuts, /shortcuts-manifest\.json/);
  assert.match(shortcuts, /Resolve-InstalledShortcutIconPath/);
  assert.match(shortcuts, /Remove-LegacyShortcutIcons/);
  assert.match(shortcuts, /shortcut-reconciliation\.json/);
  assert.match(manifestScript, /targetExists/);
  assert.match(manifestScript, /dependencyExists/);
  assert.match(manifestScript, /iconExists/);
  assert.doesNotMatch(shortcuts, /Save-IcoFromPngImages/);
  assert.doesNotMatch(shortcuts, /New-MultiSizeIcon/);
  assert.match(dashboard, /resolveInstallerHubExecutablePath/);
  assert.match(dashboard, /kind === 'uninstall'/);
  assert.match(dashboard, /installer-local-paths\.json/);
  assert.match(dashboard, /requireLocalPortal/);
  assert.match(manifestScript, /installer-canonical\.ico/);
  assert.match(manifestScript, /EvaluaPro - Desinstalar/);
  assert.doesNotMatch(manifestScript, /dashboard-hub\.ico/);
  assert.doesNotMatch(dashboard, /scripts[\\/]+installer-hub[\\/]+InstallerHub\.ps1/);
});

test('shortcut reconciler evita duplicados y conserva iconos de alta resolucion', () => {
  const reconciler = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'ShortcutReconciler.cs'), 'utf8');
  assert.match(reconciler, /Path\.Combine\(startMenu, "Programs", "EvaluaPro"\)/);
  assert.match(reconciler, /RemoveManagedRootShortcut\(Path\.Combine\(startMenu, "Programs"\), "EvaluaPro"/);
  assert.match(reconciler, /RemoveManagedRootShortcut\(Path\.Combine\(startMenu, "Programs"\), "EvaluaPro - Hub"/);
  assert.match(reconciler, /string\.Equals\(Path\.GetFullPath\(target\), Path\.GetFullPath\(executable\)/);
  assert.match(reconciler, /ResolveIcon\(root, "dashboard-prod\.ico", executable\)/);
  assert.match(reconciler, /ResolveIcon\(root, "installer-canonical\.ico", executable\)/);
  assert.match(reconciler, /Has256PixelFrame/);

  const shortcutManifest = JSON.parse(fs.readFileSync(path.join(root, 'config', 'shortcuts-manifest.json'), 'utf8'));
  const iconNames = [...new Set(shortcutManifest.shortcuts.map((entry) => entry.icon))];
  for (const iconName of iconNames) {
    const icon = fs.readFileSync(path.join(root, 'scripts', 'icons', iconName));
    assert.equal(icon.readUInt16LE(0), 0, `${iconName}: reserved header`);
    assert.equal(icon.readUInt16LE(2), 1, `${iconName}: icon type`);
    const count = icon.readUInt16LE(4);
    const frames = Array.from({ length: count }, (_, index) => {
      const width = icon[6 + index * 16];
      const height = icon[7 + index * 16];
      return [width || 256, height || 256];
    });
    assert.ok(frames.some(([width, height]) => width === 256 && height === 256), `${iconName}: 256x256 frame`);
  }
});

test('dashboard protege operaciones privilegiadas de soporte con step-up y allowlist', () => {
  const dashboard = fs.readFileSync(path.join(root, 'scripts', 'launcher-dashboard.mjs'), 'utf8');

  assert.match(dashboard, /privilegedSupportActions/);
  assert.match(dashboard, /hub-install/);
  assert.match(dashboard, /hub-repair/);
  assert.match(dashboard, /hub-update-apply/);
  assert.match(dashboard, /hub-uninstall/);
  assert.match(dashboard, /resolveSupportAuthorization/);
  assert.match(dashboard, /readVerifiedStepUpStatus/);
  assert.match(dashboard, /Get-EvaluaProStepUpStatus/);
  assert.match(dashboard, /step_up_required/);
  assert.match(dashboard, /support_action_not_allowed/);
  assert.match(dashboard, /support_confirmation_required/);
  assert.match(dashboard, /\/api\/support\/privileged\/status/);
  assert.match(dashboard, /\/api\/support\/privileged\/run/);
});

test('configuracion operativa rechaza ajustes inseguros o invalidos (fail-fast)', () => {
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$cfg = @{
  databaseUrl='file:C:/ProgramData/EvaluaPro/data/evaluapro.db'
  jwtSecreto='synthetic-test-jwtSecreto'
  nodeEnv='production'
  puertoApi='0'
  puertoPortal='4518'
  corsOrigenes='*'
  portalAlumnoUrl='https://portal-alumno.example.edu'
  portalAlumnoApiKey='synthetic-test-portalAlumnoApiKey'
  portalApiKey='synthetic-test-portalApiKey'
  passwordResetEnabled='0'
  requireGoogleOAuth='0'
  backupCifradoSecreto='synthetic-test-backupCifradoSecreto'
  correoModuloActivo='0'
  requireLicenseActivation='0'
  updateChannel='stable'
  updateOwner='Dtcsrni'
  updateRepo='EvaluaPro_Sistema_Universitario'
}
$normalized = Normalize-OperationalConfig -InputConfig $cfg
$r = Test-OperationalConfig -Mode install -Config $normalized
$r | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.ok, false);
  assert.equal(Array.isArray(parsed.errors), true);
  assert.equal(parsed.errors.some((entry) => String(entry).includes('Puerto invalido para puertoApi')), true);
  assert.equal(parsed.errors.some((entry) => String(entry).includes('CORS no puede ser "*"')), true);
});

test.skip('detector PowerShell expone estado abstracto de runtime Docker Windows', () => {
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
$status = Get-DockerRuntimeStatus
$status | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(typeof parsed.preference, 'string');
  assert.equal(typeof parsed.mode, 'string');
  assert.equal(typeof parsed.installed, 'boolean');
  assert.equal(Array.isArray(parsed.manualActions), true);
});

test.skip('docker_runtime_windows exige daemon operativo para marcar prerequisito como instalado', () => {
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE='wsl2-engine-daemon-down'
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
$prereq = [pscustomobject]@{
  name = 'Docker Runtime Windows'
  detectRule = [pscustomobject]@{ type = 'docker_runtime_windows' }
}
$status = Test-PrerequisiteStatus -Prerequisite $prereq
$runtime = Get-DockerRuntimeStatus
[pscustomobject]@{
  prereq = $status
  runtime = $runtime
} | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.runtime.installed, true);
  assert.equal(parsed.runtime.ready, false);
  assert.equal(parsed.prereq.installed, false);
  assert.match(String(parsed.prereq.reason || ''), /daemon no responde/i);
});

test.skip('docker_runtime_windows acepta Docker Desktop operativo como runtime compatible', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-burn-helper-docker-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  fs.writeFileSync(requestPath, JSON.stringify({ flavorId: 'saas-completo' }, null, 2), 'utf8');

  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE='desktop'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_NODE_MAJOR='0'
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
$dockerPrereq = [pscustomobject]@{
  name = 'Docker Runtime Windows'
  detectRule = [pscustomobject]@{ type = 'docker_runtime_windows' }
}
$nodeWslPrereq = [pscustomobject]@{
  name = 'Node.js WSL2'
  detectRule = [pscustomobject]@{ type = 'node_major_wsl'; minMajor = 24 }
}
[pscustomobject]@{
  docker = Test-PrerequisiteStatus -Prerequisite $dockerPrereq
  nodeWsl = Test-PrerequisiteStatus -Prerequisite $nodeWslPrereq
  runtime = Get-DockerRuntimeStatus
} | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.runtime.mode, 'desktop');
  assert.equal(parsed.docker.installed, true);
  assert.equal(parsed.nodeWsl.installed, true);
  assert.match(String(parsed.nodeWsl.reason || ''), /no es requerido/i);
});

test.skip('runtime Docker legacy prioriza WSL2 si Docker Desktop existe pero daemon no responde', () => {
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
$env:EVALUAPRO_DOCKER_RUNTIME='wsl2-engine'
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE='desktop-daemon-down-wsl-ready'
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
$runtime = Get-DockerRuntimeStatus
$runtime | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.preference, 'wsl2-engine');
  assert.equal(parsed.mode, 'wsl2-bootstrap-required');
  assert.equal(parsed.desktopInstalled, true);
  assert.equal(parsed.ready, false);
  assert.match(String(parsed.reason || ''), /prioriza bootstrap WSL2|WSL2 detectado/i);
});

test('CLOUD-DOCKER-PACKAGING-RETIRED: la publicación cloud no se configura', () => {
  assert.equal(fs.existsSync(path.join(root, '.github', 'workflows', 'package.yml')), false);
});

test.skip('bootstrap guiado WSL2 genera guia local y permite simulacion de cierre', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-wsl-bootstrap-'));
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE='missing'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP='1'
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
Import-Module -Force -WarningAction SilentlyContinue '${prereqInstallerModulePath.replace(/'/g, "''")}'
$manifest = [pscustomobject]@{
  prerequisites = @(
    [pscustomobject]@{
      name = 'Docker Runtime Windows'
      version = 'wsl2-engine-default'
      downloadUrl = 'https://learn.microsoft.com/windows/wsl/install'
      sha256 = 'GUIDED_BOOTSTRAP'
      sha256Url = ''
      sha256Pattern = ''
      silentArgs = 'bootstrap-guided'
      detectRule = [pscustomobject]@{ type = 'docker_runtime_windows' }
    }
  )
}
$r = Invoke-PrerequisiteInstallationFlow -Manifest $manifest -DownloadRoot '${tempRoot.replace(/'/g, "''")}'
$r | ConvertTo-Json -Depth 10
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) {
      return;
    }
    const parsed = parseJsonOutput(result.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(Array.isArray(parsed.installed), true);
    assert.equal(parsed.installed.length, 1);
    assert.equal(typeof parsed.installed[0].guidePath, 'string');
    assert.equal(fs.existsSync(parsed.installed[0].guidePath), true);
    assert.equal(fs.existsSync(parsed.installed[0].scriptPath), true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test.skip('bootstrap semiautomatico WSL2 ejecuta pasos host y reporta trazabilidad', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-wsl-autobootstrap-'));
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE='missing'
$env:EVALUAPRO_INSTALLER_AUTO_BOOTSTRAP_WSL='1'
$env:EVALUAPRO_INSTALLER_SIMULATE_AUTO_BOOTSTRAP='1'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP='0'
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE_AFTER_AUTO='wsl2-engine'
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
Import-Module -Force -WarningAction SilentlyContinue '${prereqInstallerModulePath.replace(/'/g, "''")}'
$manifest = [pscustomobject]@{
  prerequisites = @(
    [pscustomobject]@{
      name = 'Docker Runtime Windows'
      version = 'wsl2-engine-default'
      downloadUrl = 'https://learn.microsoft.com/windows/wsl/install'
      sha256 = 'GUIDED_BOOTSTRAP'
      sha256Url = ''
      sha256Pattern = ''
      silentArgs = 'bootstrap-guided'
      detectRule = [pscustomobject]@{ type = 'docker_runtime_windows' }
    }
  )
}
$r = Invoke-PrerequisiteInstallationFlow -Manifest $manifest -DownloadRoot '${tempRoot.replace(/'/g, "''")}'
$r | ConvertTo-Json -Depth 10
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) {
      return;
    }
    const parsed = parseJsonOutput(result.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(Array.isArray(parsed.installed), true);
    assert.equal(parsed.installed.length, 1);
    assert.equal(typeof parsed.installed[0].guidePath, 'string');
    assert.equal(fs.existsSync(parsed.installed[0].guidePath), true);
    assert.equal(fs.existsSync(parsed.installed[0].scriptPath), true);
    assert.equal(typeof parsed.installed[0].autoBootstrap, 'object');
    assert.equal(Array.isArray(parsed.installed[0].autoBootstrap.executed), true);
    assert.equal(parsed.installed[0].autoBootstrap.executed.length >= 1, true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('bootstrap semiautomatico WSL2 no reinstala distro ya registrada', () => {
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_DISTROS='Ubuntu'
$env:EVALUAPRO_INSTALLER_SIMULATE_AUTO_BOOTSTRAP='0'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP='0'
$module = Import-Module -Force -WarningAction SilentlyContinue '${prereqInstallerModulePath.replace(/'/g, "''")}' -PassThru
$global:EvaluaProWslBootstrapLogs = @()
$plan = [pscustomobject]@{
  distro = 'Ubuntu'
  requiresReboot = $true
  steps = @(
    [pscustomobject]@{
      title = 'Instalar distro soportada para WSL2'
      executor = 'host'
      autoRunnable = $true
      command = 'wsl --install -d Ubuntu'
    }
  )
}
$result = & $module {
  param($plan)
  Invoke-DockerRuntimeBootstrapAuto -Plan $plan -OnLog { param($level, $message) $global:EvaluaProWslBootstrapLogs += "$level|$message" } -OnProgress { param($activity, $percent, $status, $meta) }
} $plan
[pscustomobject]@{ result = $result; logs = $global:EvaluaProWslBootstrapLogs } | ConvertTo-Json -Depth 10
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.result.executed.length, 1);
  assert.equal(parsed.result.failed.length, 0);
  assert.match(parsed.logs.join('\n'), /distro WSL ya registrada/i);
});

test('bootstrap WSL2 conserva nombre completo cuando userDistros llega como string', () => {
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
$module = Import-Module -Force -WarningAction SilentlyContinue '${prereqInstallerModulePath.replace(/'/g, "''")}' -PassThru
& $module {
  $status = [pscustomobject]@{
    defaultDistro = 'docker-desktop'
    userDistros = 'Ubuntu'
    wslAvailable = $true
  }
  New-DockerRuntimeWindowsBootstrapPlan -Status $status | ConvertTo-Json -Depth 8
}
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.distro, 'Ubuntu');
  assert.equal(parsed.steps.some((step) => String(step.command || '').includes('wsl -d Ubuntu ')), true);
  assert.equal(parsed.steps.some((step) => String(step.command || '').includes('wsl -d U ')), false);
});

test('bootstrap WSL2 marca fallido un comando host con exit code no cero', () => {
  const mockCommand = process.platform === 'win32' ? 'cmd /c exit 7' : 'sh -c "exit 7"';
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_AUTO_BOOTSTRAP='0'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP='0'
$module = Import-Module -Force -WarningAction SilentlyContinue '${prereqInstallerModulePath.replace(/'/g, "''")}' -PassThru
$plan = [pscustomobject]@{
  distro = 'Ubuntu'
  requiresReboot = $false
  steps = @(
    [pscustomobject]@{
      title = 'Fallo controlado'
      executor = 'host'
      autoRunnable = $true
      command = '${mockCommand}'
    }
  )
}
& $module {
  param($plan)
  Invoke-DockerRuntimeBootstrapAuto -Plan $plan -OnLog { param($level, $message) } -OnProgress { param($activity, $percent, $status, $meta) }
} $plan | ConvertTo-Json -Depth 10
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) {
    return;
  }

  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.executed.length, 0);
  assert.equal(parsed.failed.length, 1);
  assert.match(String(parsed.failed[0].error || ''), /exit code 7/i);
});

test.skip('helper detect-prereqs propaga requiresRestart/restartReason en remediacion', () => {
  if (process.platform !== 'win32') {
    return;
  }

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-helper-restart-'));
  const requestPath = path.join(tempRoot, 'request.json');
  const responsePath = path.join(tempRoot, 'response.json');
  fs.writeFileSync(requestPath, JSON.stringify({
    flavorId: 'saas-completo',
    autoRemediate: true
  }, null, 2), 'utf8');

  const shell = getAvailablePowerShell();
  if (!shell) {
    fs.rmSync(tempRoot, { recursive: true, force: true });
    return;
  }

  const command = [
    '$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE=\'missing\'',
    '$env:EVALUAPRO_INSTALLER_AUTO_BOOTSTRAP_WSL=\'1\'',
    '$env:EVALUAPRO_INSTALLER_SIMULATE_AUTO_BOOTSTRAP=\'1\'',
    '$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP=\'0\'',
    '$env:EVALUAPRO_INSTALLER_SIMULATE_NODE_MAJOR=\'24\'',
    `& '${burnHelperPath.replace(/'/g, "''")}' -Mode detect-prereqs -RequestPath '${requestPath.replace(/'/g, "''")}' -ResponsePath '${responsePath.replace(/'/g, "''")}'`
  ].join('; ');

  try {
    execFileSync(shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000
    });
    const payload = JSON.parse(fs.readFileSync(responsePath, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(payload.ok, true);
    assert.equal(payload.phase, 'helper_detect');
    assert.equal(typeof payload.data?.remediation, 'object');
    assert.equal(payload.data.remediation.attempted, true);
    assert.equal(payload.data.remediation.requiresRestart, true);
    assert.match(String(payload.data.remediation.restartReason || ''), /reiniciar windows/i);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test.skip('detector e instalador soportan Node 24 dentro de WSL2 con simulacion contractual', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-wsl-node-bootstrap-'));
  const detectorModulePath = path.join(root, 'scripts', 'installer-burn', 'modules', 'PrereqDetector.psm1');
  const script = `
$env:EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE='wsl2-engine'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_NODE_BOOTSTRAP='1'
$env:EVALUAPRO_INSTALLER_SIMULATE_WSL_NODE_MAJOR='0'
Import-Module -Force -WarningAction SilentlyContinue '${detectorModulePath.replace(/'/g, "''")}'
Import-Module -Force -WarningAction SilentlyContinue '${prereqInstallerModulePath.replace(/'/g, "''")}'
$manifest = [pscustomobject]@{
  prerequisites = @(
    [pscustomobject]@{
      name = 'Node.js WSL2'
      version = '24.x'
      downloadUrl = 'https://deb.nodesource.com/setup_24.x'
      sha256 = 'GUIDED_BOOTSTRAP'
      sha256Url = ''
      sha256Pattern = ''
      silentArgs = 'bootstrap-guided'
      detectRule = [pscustomobject]@{ type = 'node_major_wsl'; minMajor = 24 }
    }
  )
}
$before = Test-PrerequisiteStatus -Prerequisite $manifest.prerequisites[0]
$r = Invoke-PrerequisiteInstallationFlow -Manifest $manifest -DownloadRoot '${tempRoot.replace(/'/g, "''")}'
$after = Test-PrerequisiteStatus -Prerequisite $manifest.prerequisites[0]
[pscustomobject]@{
  before = $before
  after = $after
  result = $r
} | ConvertTo-Json -Depth 12
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) {
      return;
    }
    const parsed = parseJsonOutput(result.stdout);
    assert.equal(parsed.before.installed, false);
    assert.equal(parsed.after.installed, true);
    assert.equal(parsed.after.actualVersion, '24.x');
    assert.equal(parsed.result.ok, true);
    assert.equal(Array.isArray(parsed.result.installed), true);
    assert.equal(parsed.result.installed.length, 1);
    assert.equal(parsed.result.installed[0].mode, 'wsl2-node');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('configuracion operativa escribe .env y update-config endurecido para docente', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-'));
  const installDir = path.join(tempRoot, 'EvaluaPro');
  fs.mkdirSync(path.join(installDir, 'config'), { recursive: true });
  const installedPackageVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  fs.writeFileSync(path.join(installDir, 'package.json'), JSON.stringify({ version: installedPackageVersion }), 'utf8');

  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$cfg = @{
  databaseUrl='file:C:/ProgramData/EvaluaPro/data/evaluapro.db'
  jwtSecreto='synthetic-test-jwtSecreto'
  nodeEnv='production'
  puertoApi='4000'
  puertoPortal='4518'
  corsOrigenes='http://localhost:4173,http://127.0.0.1:4173'
  portalAlumnoUrl='https://portal.ejemplo.edu'
  portalAlumnoApiKey='synthetic-test-portalAlumnoApiKey'
  portalApiKey='synthetic-test-portalApiKey'
  passwordResetEnabled='0'
  passwordResetTokenMinutes='30'
  passwordResetUrlBase=''
  requireGoogleOAuth='0'
  backupCifradoSecreto='synthetic-test-backupCifradoSecreto'
  correoModuloActivo='0'
  requireLicenseActivation='0'
  updateChannel='stable'
  updateOwner='Dtcsrni'
  updateRepo='EvaluaPro_Sistema_Universitario'
  flavorId='docente-local'
  updateAssetName='EvaluaPro-InstallerHub-docente-local.exe'
  updateShaAssetName='EvaluaPro-InstallerHub-docente-local.exe.sha256'
  updateRequireSha256='1'
}
$r = Invoke-EvaluaProOperationalConfiguration -Mode install -InstallDir '${installDir.replace(/'/g, "''")}' -Config $cfg
$r | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  try {
    if (result.skipped) {
      return;
    }
    const parsed = parseJsonOutput(result.stdout);
    if (parsed && Object.prototype.hasOwnProperty.call(parsed, 'ok')) {
      assert.equal(parsed.ok, true, JSON.stringify(parsed));
    }
    const envPath = typeof parsed?.envPath === 'string' && parsed.envPath
      ? parsed.envPath
      : path.join(installDir, '.env');
    assert.equal(fs.existsSync(envPath), true, JSON.stringify({ stdout: result.stdout, stderr: result.stderr }));

    const envRaw = fs.readFileSync(envPath, 'utf8');
    assert.match(envRaw, /DATABASE_URL=/);
    assert.match(envRaw, /BACKEND_DATABASE_URL=/);
    assert.match(envRaw, /JWT_SECRETO=/);
    assert.match(envRaw, /OMR_QR_HMAC_KEY_ID=qr-h1-v1/);
    assert.match(envRaw, /OMR_QR_HMAC_SECRET=/);
    assert.match(envRaw, /OMR_QR_HMAC_SECRETS_JSON=/);
    const installedEnv = Object.fromEntries(envRaw.split(/\r?\n/).filter(Boolean).map((line) => {
      const separator = line.indexOf('=');
      return [line.slice(0, separator), line.slice(separator + 1)];
    }));
    assert.notEqual(installedEnv.OMR_QR_HMAC_SECRET, installedEnv.JWT_SECRETO);
    assert.equal(JSON.parse(installedEnv.OMR_QR_HMAC_SECRETS_JSON)['qr-h1-v1'], installedEnv.OMR_QR_HMAC_SECRET);
    assert.match(envRaw, /EVALUAPRO_BACKUP_CIFRADO_SECRETO=synthetic-test-backupCifradoSecreto/);
    assert.match(envRaw, /EVALUAPRO_FLAVOR=docente-local/);
    assert.doesNotMatch(envRaw, /EVALUAPRO_IMAGE_TAG=/);
    assert.match(envRaw, /BACKEND_DATA_DIR_DEV=\.\/apps\/backend\/data\/examenes_dev/);
    assert.match(envRaw, /BACKEND_DATA_DIR_PROD=\.\/apps\/backend\/data\/examenes_prod/);
    assert.match(envRaw, /BACKEND_SQLITE_DATA_DIR_DOCKER=C:\/ProgramData\/EvaluaPro\/data/);
    assert.match(envRaw, /DATABASE_URL_DOCKER=file:\/app\/data\/sqlite\/evaluapro\.db/);
    assert.match(envRaw, /BACKEND_DATABASE_URL_DOCKER=file:\/app\/data\/sqlite\/evaluapro\.db/);
    assert.match(envRaw, new RegExp(`EVALUAPRO_API_DOCENTE_IMAGE=ghcr\\.io/dtcsrni/evaluapro-api-docente:${installedPackageVersion.replaceAll('.', '\\.')}`));
    assert.match(envRaw, new RegExp(`EVALUAPRO_WEB_DOCENTE_IMAGE=ghcr\\.io/dtcsrni/evaluapro-web-docente:${installedPackageVersion.replaceAll('.', '\\.')}`));
    assert.match(envRaw, /PORTAL_SYNC_REQUIRED=1/);
    assert.match(envRaw, /PORTAL_ALUMNO_API_KEY=synthetic-test-portalAlumnoApiKey/);
    assert.match(envRaw, /PORTAL_API_KEY=synthetic-test-portalApiKey/);

    const updateConfigPath = path.join(path.dirname(envPath), 'config', 'update-config.json');
    const updateConfigRaw = fs.readFileSync(updateConfigPath, 'utf8').replace(/^\uFEFF/, '');
    const updateConfig = JSON.parse(updateConfigRaw);
    assert.equal(updateConfig.channel, 'stable');
    assert.equal(updateConfig.flavorId, 'docente-local');
    assert.equal(updateConfig.owner, 'Dtcsrni');
    assert.equal(updateConfig.repo, 'EvaluaPro_Sistema_Universitario');
    assert.equal(updateConfig.requireSha256, true);
    assert.equal(updateConfig.assetName, 'EvaluaPro-InstallerHub-docente-local.exe');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('la migración conserva JWT como candidato histórico y firma con una clave OMR independiente', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-jwt-omr-stability-'));
  const installDir = path.join(tempRoot, 'EvaluaPro');
  const programDataDir = path.join(tempRoot, 'ProgramData');
  fs.mkdirSync(installDir, { recursive: true });
  const envPath = path.join(installDir, '.env');
  fs.writeFileSync(envPath, 'JWT_SECRETO=legacy-test-jwt\nNODE_ENV=production\nEVALUAPRO_FLAVOR=docente-local\n', 'utf8');

  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$env:ProgramData = '${programDataDir.replace(/'/g, "''")}'
$config = @{
  databaseUrl='file:C:/ProgramData/EvaluaPro/data/evaluapro.db'
  jwtSecreto=''
  nodeEnv='production'
  puertoApi='4000'
  puertoPortal='4518'
  corsOrigenes='http://localhost:4173,http://127.0.0.1:4173'
  flavorId='docente-local'
  updateChannel='stable'
  updateOwner='Dtcsrni'
  updateRepo='EvaluaPro_Sistema_Universitario'
  updateAssetName='EvaluaPro-InstallerHub-docente-local.exe'
  updateShaAssetName='EvaluaPro-InstallerHub-docente-local.exe.sha256'
  updateRequireSha256='1'
}
$first = Invoke-EvaluaProOperationalConfiguration -Mode install -InstallDir '${installDir.replace(/'/g, "''")}' -Config $config
function Read-TestEnv([string]$path) {
  $values = @{}
  foreach ($line in Get-Content -LiteralPath $path) {
    $at = $line.IndexOf('=')
    if ($at -gt 0) { $values[$line.Substring(0, $at)] = $line.Substring($at + 1) }
  }
  return $values
}
$before = Read-TestEnv '${envPath.replace(/'/g, "''")}'
$config.jwtSecreto = 'rotated-test-jwt'
$second = Invoke-EvaluaProOperationalConfiguration -Mode repair -InstallDir '${installDir.replace(/'/g, "''")}' -Config $config
$after = Read-TestEnv '${envPath.replace(/'/g, "''")}'
$ring = $after['OMR_QR_HMAC_SECRETS_JSON'] | ConvertFrom-Json
$legacyCandidate = $ring.PSObject.Properties | Where-Object { $_.Name -ieq 'QR-H1-V1' } | Select-Object -First 1
[pscustomobject]@{
  ok = [bool]$first.ok -and [bool]$second.ok
  legacyJwtPreserved = $before['JWT_SECRETO'] -eq 'legacy-test-jwt'
  requestedJwtRotationApplied = $after['JWT_SECRETO'] -eq 'rotated-test-jwt'
  omrSecretSurvivedJwtRotation = $before['OMR_QR_HMAC_SECRET'] -eq $after['OMR_QR_HMAC_SECRET']
  activeKeyIdStable = $before['OMR_QR_HMAC_KEY_ID'] -eq $after['OMR_QR_HMAC_KEY_ID']
  activeKeyIdIsVersion2 = $after['OMR_QR_HMAC_KEY_ID'] -eq 'qr-h1-v2'
  activeKeyInRing = $ring.($after['OMR_QR_HMAC_KEY_ID']) -eq $after['OMR_QR_HMAC_SECRET']
  legacyJwtRetainedOnlyAsCandidate = ($null -ne $legacyCandidate) -and ($legacyCandidate.Value -eq 'legacy-test-jwt')
  secretsWereSeparated = $after['OMR_QR_HMAC_SECRET'] -ne $after['JWT_SECRETO']
} | ConvertTo-Json -Compress
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) return;
    const parsed = parseJsonOutput(result.stdout);
    assert.deepEqual(parsed, {
      ok: true,
      legacyJwtPreserved: true,
      requestedJwtRotationApplied: true,
      omrSecretSurvivedJwtRotation: true,
      activeKeyIdStable: true,
      activeKeyIdIsVersion2: true,
      activeKeyInRing: true,
      legacyJwtRetainedOnlyAsCandidate: true,
      secretsWereSeparated: true
    });
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('la migración se detiene si una instalación existente declara keyId pero perdió la clave', () => {
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$envMap = @{ OMR_QR_HMAC_KEY_ID='qr-h1-v1' }
$errorMessage = ''
try {
  Ensure-OmrSigningConfig -EnvMap $envMap -LegacyJwtSecret 'legacy-test-jwt' | Out-Null
} catch {
  $errorMessage = $_.Exception.Message
}
[pscustomobject]@{
  stopped = -not [string]::IsNullOrWhiteSpace($errorMessage)
  noReplacementSecretCreated = -not $envMap.ContainsKey('OMR_QR_HMAC_SECRET')
  errorMessage = $errorMessage
} | ConvertTo-Json -Compress
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) return;
  const parsed = parseJsonOutput(result.stdout);
  assert.deepEqual(parsed, {
    stopped: true,
    noReplacementSecretCreated: true,
    errorMessage: 'Falta la clave OMR activa en una instalación con configuración previa; se cancela para no reemplazar una firma histórica.'
  });
});

test('configuracion operativa difiere portal cloud en instalacion minima docente', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-minimo-'));
  const installDir = path.join(tempRoot, 'EvaluaPro');
  fs.mkdirSync(path.join(installDir, 'config'), { recursive: true });

  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$cfg = @{
  flavorId='docente-local'
  updateChannel='stable'
  updateOwner='Dtcsrni'
  updateRepo='EvaluaPro_Sistema_Universitario'
}
$r = Invoke-EvaluaProOperationalConfiguration -Mode install -InstallDir '${installDir.replace(/'/g, "''")}' -Config $cfg
$r | ConvertTo-Json -Depth 8
`.trim();

  const result = runPowerShell(script);
  try {
    if (result.skipped) {
      return;
    }
    const parsed = parseJsonOutput(result.stdout);
    if (parsed && Object.prototype.hasOwnProperty.call(parsed, 'ok')) {
      assert.equal(parsed.ok, true);
    }

    const envRaw = fs.readFileSync(path.join(installDir, '.env'), 'utf8');
    assert.match(envRaw, /EVALUAPRO_FLAVOR=docente-local/);
    assert.match(envRaw, /PORTAL_SYNC_REQUIRED=0/);
    assert.match(envRaw, /PORTAL_ALUMNO_URL=\r?\n/);
    assert.match(envRaw, /PASSWORD_RESET_ENABLED=0/);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('configuracion operativa conserva OAuth existente cuando repair no recibe esos campos', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installerhub-oauth-preserve-'));
  const installDir = path.join(tempRoot, 'EvaluaPro');
  const programDataRoot = path.join(tempRoot, 'ProgramData');
  fs.mkdirSync(path.join(installDir, 'config'), { recursive: true });
  const cipherKey = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

  const script = `
$env:ProgramData = '${programDataRoot.replace(/'/g, "''")}'
New-Item -ItemType Directory -Path $env:ProgramData -Force | Out-Null
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$envPath = '${path.join(installDir, '.env').replace(/'/g, "''")}'
@(
  'GOOGLE_OAUTH_CLIENT_ID=oauth-existing',
  'GOOGLE_CLASSROOM_CLIENT_ID=classroom-existing',
  'GOOGLE_CLASSROOM_CLIENT_SECRET=TEST_ONLY_CLASSROOM_SECRET',
  'GOOGLE_CLASSROOM_REDIRECT_URI=https://example.edu/oauth/callback',
  'CLASSROOM_TOKEN_CIPHER_KEY=${cipherKey}',
  'CLASSROOM_ENABLED=1',
  'EVALUAPRO_BACKUP_CIFRADO_SECRETO=TEST_ONLY_BACKUP_SECRET',
  'REQUIRE_GOOGLE_OAUTH=1'
) | Set-Content -LiteralPath $envPath -Encoding utf8
$cfg = @{ flavorId='docente-local'; nodeEnv='production'; puertoApi='4000'; puertoPortal='4518'; corsOrigenes='http://localhost:4173'; updateChannel='stable'; updateOwner='Dtcsrni'; updateRepo='EvaluaPro_Sistema_Universitario' }
Invoke-EvaluaProOperationalConfiguration -Mode repair -InstallDir '${installDir.replace(/'/g, "''")}' -Config $cfg | Out-Null
$raw = Get-Content -LiteralPath $envPath -Raw
[pscustomobject]@{
  oauth = [bool]($raw -match '(?m)^GOOGLE_OAUTH_CLIENT_ID=oauth-existing\r?$')
  classroomId = [bool]($raw -match '(?m)^GOOGLE_CLASSROOM_CLIENT_ID=classroom-existing\r?$')
  classroomSecret = [bool]($raw -match '(?m)^GOOGLE_CLASSROOM_CLIENT_SECRET=TEST_ONLY_CLASSROOM_SECRET\r?$')
  redirect = [bool]($raw -match '(?m)^GOOGLE_CLASSROOM_REDIRECT_URI=https://example.edu/oauth/callback\r?$')
  cipher = [bool]($raw -match '(?m)^CLASSROOM_TOKEN_CIPHER_KEY=${cipherKey}\r?$')
  enabled = [bool]($raw -match '(?m)^CLASSROOM_ENABLED=1\r?$')
  required = [bool]($raw -match '(?m)^REQUIRE_GOOGLE_OAUTH=1\r?$')
  backup = [bool]($raw -match '(?m)^EVALUAPRO_BACKUP_CIFRADO_SECRETO=TEST_ONLY_BACKUP_SECRET\r?$')
} | ConvertTo-Json -Compress
`.trim();

  const result = runPowerShell(script);
  try {
    if (result.skipped) return;
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const parsed = parseJsonOutput(result.stdout);
    assert.equal(parsed.oauth, true);
    assert.equal(parsed.classroomId, true);
    assert.equal(parsed.classroomSecret, true);
    assert.equal(parsed.redirect, true);
    assert.equal(parsed.cipher, true);
    assert.equal(parsed.enabled, true);
    assert.equal(parsed.required, true);
    assert.equal(parsed.backup, true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('configuracion operativa separa Google login de Classroom y no requiere secretos OAuth por instalación', () => {
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${operationalConfigModulePath.replace(/'/g, "''")}'
$login = Normalize-OperationalConfig -InputConfig @{ flavorId='docente-local'; requireGoogleOAuth='1'; updateChannel='stable'; updateOwner='Dtcsrni'; updateRepo='EvaluaPro_Sistema_Universitario' }
$classroom = Normalize-OperationalConfig -InputConfig @{ flavorId='docente-local'; classroomEnabled='1'; updateChannel='stable'; updateOwner='Dtcsrni'; updateRepo='EvaluaPro_Sistema_Universitario' }
$loginResult = Test-OperationalConfig -Mode install -Config $login
$classroomResult = Test-OperationalConfig -Mode install -Config $classroom
[pscustomobject]@{ loginOk=$loginResult.ok; loginHasClassroomClient=[bool](-not [string]::IsNullOrWhiteSpace($login.googleClassroomClientId)); classroomOk=$classroomResult.ok; classroomEnabled=[bool]$classroom.classroomEnabled; classroomClientInput=[string]$classroom.googleClassroomClientId; classroomSecretInput=[string]$classroom.googleClassroomClientSecret } | ConvertTo-Json -Compress
`.trim();

  const result = runPowerShell(script);
  if (result.skipped) return;
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const parsed = parseJsonOutput(result.stdout);
  assert.equal(parsed.loginOk, true);
  assert.equal(parsed.loginHasClassroomClient, false);
  assert.equal(parsed.classroomOk, true);
  assert.equal(parsed.classroomEnabled, true);
  assert.equal(parsed.classroomClientInput, '');
  assert.equal(parsed.classroomSecretInput, '');
});

test('los contratos de post-instalacion invocan validacion OAuth efectiva', () => {
  const helper = fs.readFileSync(burnHelperPath, 'utf8');
  const verifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PostInstallVerifier.psm1'), 'utf8');
  const operationalConfig = fs.readFileSync(operationalConfigModulePath, 'utf8');

  assert.match(operationalConfig, /function Test-InstallerOAuthValues/);
  assert.match(operationalConfig, /CLASSROOM_TOKEN_CIPHER_KEY/);
  assert.match(operationalConfig, /CLASSROOM_ENABLED/);
  assert.match(helper, /Test-InstallerOAuthEnv/);
  assert.match(verifier, /Import-Module .*OperationalConfig\.psm1/);
  assert.match(verifier, /Test-InstallerOAuthEnv/);
  assert.match(verifier, /Invoke-InstalledClassroomDoctor/);
  assert.match(verifier, /classroom-doctor\.mjs/);
});

test('launcher nativo no deja un override vacio ocultar el .env instalado', () => {
  const launcher = fs.readFileSync(path.join(root, 'scripts', 'start-docente-native.mjs'), 'utf8');
  const runtimeEnv = fs.readFileSync(path.join(root, 'scripts', 'runtime-env.mjs'), 'utf8');

  assert.match(launcher, /cargarVariablesEnvDesdeArchivo/);
  assert.match(runtimeEnv, /target\[key\] === undefined \|\| String\(target\[key\]\)\.trim\(\) === ''/);
});

test('el verificador conserva baseline 1.2.3 y exige native-process-log desde 1.2.32', { skip: process.platform !== 'win32' }, () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-installer-legacy-payload-'));
  const runtimeNodePath = process.execPath;
  const modulePath = installerHubVerificationModulePath.replace(/'/g, "''");
  const escapedRoot = tempRoot.replace(/'/g, "''");

  try {
    assert.ok(fs.existsSync(runtimeNodePath), 'El test requiere un Node ejecutable para validar el contrato del runtime.');
    for (const relativePath of [
      'scripts/start-docente-native.mjs',
      'scripts/runtime-env.mjs',
      'scripts/launcher-dashboard.mjs',
      'scripts/generate-installation-manifest.ps1',
      'scripts/prepare-docente-sqlite.mjs',
      'apps/backend/dist/prisma/schema.sql'
    ]) {
      const targetPath = path.join(tempRoot, relativePath);
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, 'fixture');
    }
    const fixtureNodePath = path.join(tempRoot, 'runtime', 'node', 'node.exe');
    fs.mkdirSync(path.dirname(fixtureNodePath), { recursive: true });
    fs.copyFileSync(runtimeNodePath, fixtureNodePath);
    fs.writeFileSync(path.join(tempRoot, 'package.json'), JSON.stringify({ version: '1.2.3' }));

    const script = `
Import-Module '${modulePath}' -Force
$root = '${escapedRoot}'
Assert-EvaluaProNativeRuntime -InstallDir $root | Out-Null
$legacyAccepted = $true
Set-Content -LiteralPath (Join-Path $root 'package.json') -Value '{"version":"1.2.32"}' -Encoding UTF8
$candidateRejected = $false
try { Assert-EvaluaProNativeRuntime -InstallDir $root | Out-Null }
catch { $candidateRejected = $_.Exception.Message -match 'scripts\\\\native-process-log\\.mjs' }
if (-not $candidateRejected) { throw 'Un payload 1.2.32 sin native-process-log.mjs debe rechazarse.' }
@{ legacyAccepted=$legacyAccepted; candidateRejected=$candidateRejected } | ConvertTo-Json -Compress
`.trim();
    const result = runPowerShell(script);
    if (result.skipped) return;
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.deepEqual(parseJsonOutput(result.stdout), { legacyAccepted: true, candidateRejected: true });
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('payload nativo incluye las dependencias directas del launcher docente', () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const payload = fs.readFileSync(installerHubPayloadModulePath, 'utf8');
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const archiveContract = buildMsi.match(/function New-DocentePayloadArchive[\s\S]*?\$required\s*=\s*@\(([\s\S]*?)\n\s*\)/)?.[1] || '';

  assert.equal(packageJson.scripts['build:native'], 'npm run msi:build -- -Flavor docente-local');
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'build-native-dist.ps1')), false);
  assert.match(buildMsi, /runtime-env\.mjs/);
  assert.match(payload, /scripts\\runtime-env\.mjs/);
  assert.match(buildMsi, /Join-Path \$RootPath 'runtime\/node\/node\.exe'/);
  for (const requiredPath of [
    'apps/backend/dist/index.js',
    'apps/backend/dist/prisma/schema.sql',
    'runtime/node/node.exe',
    'scripts/start-docente-native.mjs',
    'scripts/runtime-env.mjs'
  ]) {
    assert.ok(archiveContract.includes("'" + requiredPath + "'"), "El ZIP debe validar " + requiredPath + " antes de crearse.");
  }
});

test('helper conserva compatibilidad con payloads previos y exige migraciones desde 1.2.4', () => {
  const payload = fs.readFileSync(installerHubPayloadModulePath, 'utf8');
  assert.match(payload, /apps\\backend\\package\.json/);
  assert.match(payload, /\$payloadVersion -ge \[version\]'1\.2\.4'/);
  for (const migration of [
    'migrate-calificacion-origen-inferida-sqlite.mjs',
    'migrate-preferencias-retencion-parcial-sqlite.mjs',
    'migrate-resultados-extra-externos-sqlite.mjs',
    'migrate-banco-taxonomia-temario-sqlite.mjs',
    'migrate-api-local-credentials-sqlite.mjs'
  ]) {
    assert.ok(payload.includes(migration), `El módulo de payload debe validar ${migration} en payloads nuevos.`);
  }
});

test('manifiesto y post-instalacion versionan los archivos agregados al payload nativo', () => {
  const postInstallVerifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PostInstallVerifier.psm1'), 'utf8');
  const installationManifest = fs.readFileSync(path.join(root, 'scripts', 'generate-installation-manifest.ps1'), 'utf8');
  const nativeInstallerHelper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  const nativeManifestGenerator = nativeInstallerHelper.slice(
    nativeInstallerHelper.indexOf('private static object CreateInstallationManifest'),
    nativeInstallerHelper.indexOf('private static void ValidateInstallationManifest')
  );

  assert.match(postInstallVerifier, /\$installedVersion -ge \[version\]'1\.2\.32'[\s\S]{0,120}native-process-log\.mjs/);
  assert.match(installationManifest, /\[version\]::Parse\(\$pkgVersion\) -ge \[version\]'1\.2\.32'[\s\S]{0,100}native-process-log\.mjs/);
  assert.match(postInstallVerifier, /\$installedVersion -ge \[version\]'1\.2\.33'[\s\S]{0,100}build-info\.json/);
  assert.match(installationManifest, /\[version\]::Parse\(\$pkgVersion\) -ge \[version\]'1\.2\.33'[\s\S]{0,160}build-info\.json/);
  assert.ok(nativeManifestGenerator.includes('"scripts/runtime-env.mjs"'), 'El manifiesto nativo debe declarar runtime-env como crítico.');
  assert.match(nativeManifestGenerator, /appVersion >= new Version\(1, 2, 32\)[\s\S]{0,140}criticalPaths\.Add\("scripts\/native-process-log\.mjs"\)/);
});

test('blindaje de licencia exige DPAPI local machine e integridad MAC', () => {
  const securityModule = fs.readFileSync(licenseSecurityModulePath, 'utf8');
  assert.match(securityModule, /System\.Security\.Cryptography\.ProtectedData/);
  assert.match(securityModule, /function Import-DpapiProtectedDataType/);
  assert.match(securityModule, /Add-Type -AssemblyName \$assemblyName/);
  assert.match(securityModule, /DataProtectionScope\]::LocalMachine/);
  assert.match(securityModule, /Get-HmacSha256Hex/);
  assert.match(securityModule, /Envelope de licencia alterado \(MAC invalido\)/);
  assert.match(securityModule, /Baseline alterado \(MAC invalido\)/);
  assert.match(securityModule, /Initialize-EvaluaProAdminStepUp/);
  assert.match(securityModule, /Invoke-EvaluaProStepUp/);
  assert.match(securityModule, /Get-EvaluaProCurrentTotpCode/);
  assert.match(securityModule, /recovery_code/);
  assert.match(securityModule, /Get-EvaluaProCommercialLicenseState/);
  assert.match(securityModule, /Invoke-EvaluaProLicenseHeartbeatSecure/);
  assert.match(securityModule, /featureLevel = 'community'/);
  assert.match(securityModule, /graciaDias = 90/);
});

test('runner E2E tolera estados finales sin propiedad timeout', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');

  assert.match(runner, /PSObject\.Properties\.Match\('timeout'\)\.Count -gt 0/);
  assert.match(runner, /stateTimedOut/);
});

test('runner E2E exige resultado terminal visible incluso cuando el helper reporta éxito', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');

  assert.match(runner, /function Get-LatestInstallerHelperState/);
  assert.match(runner, /MinLastWriteTime/);
  assert.match(runner, /LastWriteTime -ge \$MinLastWriteTime/);
  assert.match(runner, /\$responsePrefix = if \(\$Mode -eq 'uninstall'\) \{ 'uninstall' \} else \{ 'post-install' \}/);
  assert.match(runner, /\$responsePrefix \+ '-\*\.response\.json'/);
  assert.match(runner, /Get-LatestInstallerHelperState -Mode \$Mode/);
  assert.match(runner, /Installer helper OK, pero el Hub se cerró sin mostrar el resultado satisfactorio requerido/);
  assert.match(runner, /Installer Hub UI terminal success/);
  assert.match(runner, /Estado completado/);
  assert.match(runner, /La operaci\[oó\]n termin\[oó\] y el resultado queda disponible para revisi\[oó\]n/);
  assert.doesNotMatch(runner, /\$uiReportsCompleted[\s\S]{0,260}El flujo finaliz\[oó\] correctamente/);
  assert.match(runner, /Operaci\[oó\]n finalizada correctamente/);
  assert.match(runner, /Paso\\s\+5\\s\+de\\s\+5\\s\*\[·\\-\]\\s\*Resultado/);
  assert.doesNotMatch(runner, /5 Resultado\\s\*\[·\\-\]\\s\*activo/);
  const start = runner.indexOf('function Wait-InstallerStableState');
  const end = runner.indexOf('function Get-LatestInstallerHelperState', start);
  const stableWait = runner.slice(start, end);
  assert.doesNotMatch(stableWait, /return \[pscustomobject\]@\{ ok = \$true; text = "Installer helper OK/);
});

test('Installer Hub mantiene visible el panel activo y bloquea progreso tardío sobre Resultado', () => {
  const code = fs.readFileSync(burnBootstrapperWindowCodePath, 'utf8');
  assert.match(code, /currentStep == WizardStep\.Result && isBusy == true/);
  assert.match(code, /NextButton\.Visibility = currentStep is WizardStep\.Terms or WizardStep\.Prepare \? Visibility\.Visible : Visibility\.Collapsed;/);
  assert.match(code, /WorkflowProgressTextBlock\.Text = \$"Paso \{stepNumber\} de 5 · \{stepLabel\}";/);
  assert.match(code, /private static void ShowStepPanel\(FrameworkElement panel\)/);
  assert.match(code, /panel\.BeginAnimation\(UIElement\.OpacityProperty, null\);/);
  assert.match(code, /panel\.BeginAnimation\(UIElement\.RenderTransformProperty, null\);/);
  assert.match(code, /panel\.Opacity = 1\.0;/);
  assert.match(code, /panel\.RenderTransform = Transform\.Identity;/);
  assert.doesNotMatch(code, /private void AnimatePanelTransition\(FrameworkElement panel\)/);
});

test('runner valida que Prepare y Review dibujan contenido antes de avanzar al siguiente paso', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  assert.match(runner, /function Assert-InstallerStepScreenshot/);
  assert.match(runner, /function Wait-InstallerStepStableForCapture/);
  assert.match(runner, /\$stableReads -ge 2/);
  assert.match(runner, /Start-Sleep -Milliseconds 500/);
  assert.match(runner, /Wait-InstallerStepStableForCapture -Window \$window -StepLabel 'Paso 2 de 5 · Preparar'/);
  assert.match(runner, /Wait-InstallerStepStableForCapture -Window \$window -StepLabel 'Paso 3 de 5 · Revisar'/);
  assert.match(runner, /\$StepLabel no dibujó contenido legible en el panel central/);
  assert.match(runner, /Assert-InstallerStepScreenshot -Window \$window -Path \$prepareScreenshot -StepLabel 'Paso 2 de 5 · Preparar'/);
  assert.match(runner, /Assert-InstallerStepScreenshot -Window \$window -Path \$reviewScreenshot -StepLabel 'Paso 3 de 5 · Revisar'/);
  assert.match(runner, /\$pixel\.R -ge 228 -and \$pixel\.G -ge 228 -and \$pixel\.B -ge 228/);
});

test('runner E2E no confunde una etapa previa con "ok" con la finalización', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  const start = runner.indexOf('function Wait-InstallerStableState');
  const end = runner.indexOf('function Get-LatestInstallerHelperState', start);
  assert.ok(start >= 0 && end > start, 'debe localizar el contrato de espera estable');
  const stableWait = runner.slice(start, end);

  assert.doesNotMatch(stableWait, /instalaci[oó]n\.\*ok/i);
  assert.match(stableWait, /\$uiReportsCompleted/);
  assert.match(stableWait, /Estado completado/);
  assert.match(stableWait, /Paso\\s\+5\\s\+de\\s\+5\\s\*\[·\\-\]\\s\*Resultado/);
  assert.match(stableWait, /Installer Hub desapareció antes de mostrar el resultado terminal/);
});

test('SPEC-094 REQ-008: runner E2E arranca y cierra el App Host nativo por identidad', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  const start = runner.indexOf('function Invoke-InstalledAppHost');
  const end = runner.indexOf('\nfunction Invoke-CaptureCommand', start);
  assert.ok(start >= 0 && end > start, 'debe localizar el ciclo nativo del App Host instalado');
  const appHost = runner.slice(start, end);

  assert.match(runner, /function Wait-NativeDashboardHealth/);
  assert.match(appHost, /Start-Process -FilePath \$appHostPath/);
  assert.match(appHost, /Get-VerifiedInstalledAppHostProcess/);
  assert.match(appHost, /CloseMainWindow\(\)/);
  assert.match(appHost, /Get-InstalledNodeProcesses/);
  assert.doesNotMatch(appHost, /powershell\.exe|launcher-broker\.ps1|taskkill\.exe/i);
  assert.doesNotMatch(runner, /Wait-BootstrapState|Invoke-InstalledBroker/);
});

test('SPEC-094 REQ-007: payload de docente-local no declara launchers retirados como requeridos', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  const payloadStart = runner.indexOf('function Wait-InstalledPayload');
  const payloadEnd = runner.indexOf('\nfunction Get-VerifiedInstalledAppHostProcess', payloadStart);
  const payload = runner.slice(payloadStart, payloadEnd);
  const verifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PostInstallVerifier.psm1'), 'utf8');
  const localBranch = verifier.match(/if \(\[string\]\$Flavor\.flavorId -eq 'docente-local'\) \{([\s\S]*?)\n    \} else \{/)?.[1] || '';

  assert.match(payload, /EvaluaPro\.exe/);
  assert.match(payload, /start-docente-native\.mjs/);
  assert.doesNotMatch(payload, /launcher-broker\.ps1|launcher-tray-hidden\.vbs/);
  assert.match(localBranch, /EvaluaPro\.exe/);
  assert.match(localBranch, /start-docente-native\.mjs/);
  assert.doesNotMatch(localBranch, /launcher-broker\.ps1|launcher-tray-hidden\.vbs|launcher-dashboard-hidden\.vbs/);
});

test('runner E2E local falla temprano si memoria o pagefile no alcanzan', () => {
  const runner = fs.readFileSync(installerHubE2eDocentePath, 'utf8');

  assert.match(runner, /function Get-SystemMemorySnapshot/);
  assert.match(runner, /Win32_OperatingSystem/);
  assert.match(runner, /Win32_PageFileUsage/);
  assert.match(runner, /preflight-memory\.json/);
  assert.match(runner, /memory-pagefile/);
  assert.match(runner, /freeVirtualMB -ge 1536/);
});

test('launcher broker arranca dashboard preservando rutas instaladas con espacios', () => {
  const broker = fs.readFileSync(path.join(root, 'scripts', 'launcher-broker.ps1'), 'utf8');

  assert.match(broker, /function ConvertTo-NativeArgumentString/);
  assert.match(broker, /Start-Process -FilePath \$psExe -ArgumentList \(ConvertTo-NativeArgumentString -Arguments \$args\)/);
});

test('launcher broker conserva el lock de un dashboard vivo durante su primera respuesta HTTP', () => {
  const broker = fs.readFileSync(path.join(root, 'scripts', 'launcher-broker.ps1'), 'utf8');

  assert.match(broker, /function Test-DashboardProcessAlive\(\[int\]\$processId\)/);
  assert.match(broker, /if \(Test-DashboardProcessAlive \$ownerPid\)\s*\{[\s\S]*?return \$candidate/);
  assert.match(broker, /Lockfile stale: dashboard no responde en puerto/);
});

test('runtime nativo y catálogo se limitan a la instalación local', () => {
  const dashboard = fs.readFileSync(path.join(root, 'scripts', 'launcher-dashboard.mjs'), 'utf8');
  const flavors = JSON.parse(fs.readFileSync(path.join(root, 'config', 'installer-flavors.json'), 'utf8'));

  assert.deepEqual(flavors.flavors.map((flavor) => flavor.flavorId), ['docente-local']);
  assert.equal(flavors.flavors[0].requireDockerRuntime, false);
  assert.match(dashboard, /native-node-sqlite/);
  assert.match(dashboard, /nativeDocenteCommand/);
  assert.match(dashboard, /start-docente-native\.mjs/);
  assert.match(dashboard, /not-required/);
});

test('baseline docente publica solo el runtime nativo y los límites del bundle', () => {
  const baseline = fs.readFileSync(path.join(root, 'scripts', 'installer-docente-baseline.mjs'), 'utf8');
  assert.match(baseline, /runtimeTarget: 'native-node-sqlite'/);
  assert.doesNotMatch(baseline, /docker|compose|requiresDockerRuntime/i);
  assert.match(baseline, /const maxPayloadBytes = 205 \* 1024 \* 1024/);
  assert.match(baseline, /const maxBundleBytes = 270 \* 1024 \* 1024/);
  assert.match(baseline, /Baseline histórica v1\.2\.6/);
});

test('step-up local inicializa TOTP y permite sesion elevada con recovery/TOTP', () => {
  if (process.platform !== 'win32') {
    return;
  }
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-stepup-'));
  const script = `
Import-Module -Force -WarningAction SilentlyContinue '${licenseSecurityModulePath.replace(/'/g, "''")}'
$portable = Initialize-EvaluaProPortableAdminLicense -RootDir '${tempRoot.replace(/'/g, "''")}' -HolderName 'Test Admin'
$step = Initialize-EvaluaProAdminStepUp -RootDir '${tempRoot.replace(/'/g, "''")}' -HolderName 'Test Admin'
$before = Get-EvaluaProStepUpStatus -RootDir '${tempRoot.replace(/'/g, "''")}'
$totp = Get-EvaluaProCurrentTotpCode -RootDir '${tempRoot.replace(/'/g, "''")}'
$auth = Invoke-EvaluaProStepUp -RootDir '${tempRoot.replace(/'/g, "''")}' -TotpCode $totp
$after = Get-EvaluaProStepUpStatus -RootDir '${tempRoot.replace(/'/g, "''")}'
Write-Output 'EVALUAPRO_JSON_START'
[pscustomobject]@{
  before = $before
  after = $after
  methods = $step.methods
} | ConvertTo-Json -Depth 10
Write-Output 'EVALUAPRO_JSON_END'
`.trim();

  try {
    const result = runPowerShell(script);
    if (result.skipped) {
      return;
    }
    if (/The term 'node' is not recognized/i.test(String(result.stderr || ''))) {
      test();
      return;
    }
    const parsed = parseJsonOutput(result.stdout, 'EVALUAPRO_JSON_START', 'EVALUAPRO_JSON_END');
    assert.equal(parsed.before.licenseValid, true);
    assert.equal(parsed.before.required, true);
    assert.equal(Array.isArray(parsed.methods), true);
    assert.equal(parsed.methods.includes('totp'), true);
    assert.equal(parsed.methods.includes('recovery_code'), true);
    assert.equal(parsed.after.active, true);
    assert.equal(parsed.after.required, false);
    assert.equal(Number(parsed.after.recoveryCodesRemaining) > 0, true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('script de release manifest incluye contrato extendido de build/deployment/artifacts', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'generate-installer-release-manifest.ps1'), 'utf8');
  assert.match(script, /build\s*=\s*\[ordered\]@{/);
  assert.match(script, /commit\s*=\s*\$commit/);
  assert.match(script, /hubVersion\s*=\s*\$Version/);
  assert.match(script, /appVersion\s*=\s*\$AppVersion/);
  assert.match(script, /artifacts\s*=\s*\$artifacts/);
  assert.match(script, /flavors\s*=\s*\$flavors/);
  assert.match(script, /\[string\]\$FlavorId/);
  assert.match(script, /\$selectedFlavors\s*=\s*@\(\$selectedFlavors \| Where-Object/);
  assert.match(script, /target\s*=\s*if \(\$DeploymentTarget\) \{ \$DeploymentTarget \} elseif \(\$FlavorId\)/);
  assert.match(script, /flavorId\s*=/);
  assert.match(script, /\$publishedAssetPath\s*=\s*\$versionedHubName/);
  assert.match(script, /\$publishedAssetShaPath\s*=\s*"\$versionedHubName\.sha256"/);
  assert.match(script, /Join-UrlPath -BaseUrl \$ReleaseBaseUrl -RelativePath \$publishedAssetPath/);
  assert.match(script, /Join-UrlPath -BaseUrl \$ReleaseBaseUrl -RelativePath \$publishedAssetShaPath/);
  assert.match(script, /deployment\s*=\s*\[ordered\]@{/);
  assert.match(script, /target\s*=\s*if \(\$DeploymentTarget\)/);
  assert.match(script, /\$status\s+-eq\s+'Valid'/);
  assert.match(script, /if \(\$status -eq 'Valid'\) \{\s*return \$true\s*\}\s*return \$false/s);
  assert.doesNotMatch(script, /\$null\s+-ne\s+\$signature\.SignerCertificate[\s\S]{0,160}\$status\s+-ne\s+'NotSigned'/);
});

test('el manifest post-firma verifica contra el certificado exacto aunque Windows no confíe en la autofirma', () => {
  const manifest = fs.readFileSync(path.join(root, 'scripts', 'generate-installer-release-manifest.ps1'), 'utf8');
  const hashes = fs.readFileSync(path.join(root, 'scripts', 'generate-installer-hashes.ps1'), 'utf8');
  const signer = fs.readFileSync(path.join(root, 'scripts', 'sign-installer-artifacts.ps1'), 'utf8');

  assert.match(manifest, /\[string\]\$SigningCertificatePath/);
  assert.match(manifest, /trust-release-signing-certificate\.ps1/);
  assert.match(manifest, /-CertificatePath\s+\$SigningCertificatePath/);
  assert.match(manifest, /Test-ArtifactSigned\s+-Path\s+\$artifactPath\s+-CertificatePath\s+\$SigningCertificatePath/);
  assert.match(hashes, /\[string\]\$SigningCertificatePath/);
  assert.match(hashes, /manifestParams\.SigningCertificatePath\s*=\s*\$SigningCertificatePath/);
  assert.match(signer, /'-SigningCertificatePath',\s*\$releaseCertificatePath/);
});

test('firma de release valida integridad y certificado firmante sin modificar almacenes', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'sign-installer-artifacts.ps1'), 'utf8');
  const helper = fs.readFileSync(path.join(root, 'scripts', 'ci', 'trust-release-signing-certificate.ps1'), 'utf8');
  assert.match(script, /function Assert-ReleaseArtifactTrusted/);
  assert.match(script, /trust-release-signing-certificate\.ps1/);
  assert.match(script, /Assert-ReleaseArtifactTrusted\s+-TargetPath\s+\$target/);
  assert.match(script, /-CertificatePath \$releaseCertificatePath @publicPackage/);
  assert.match(script, /if \(\$env:GITHUB_ACTIONS -eq 'true'\) \{ \$publicPackage.OutputDir = \$InstallerDir \}/);
  assert.match(script, /X509KeyStorageFlags\]::EphemeralKeySet/);
  assert.match(helper, /function Invoke-AuthenticodeSignatureBounded/);
  assert.match(helper, /WaitForExit\(\$TimeoutSeconds \* 1000\)/);
  assert.match(helper, /Timeout de \$TimeoutSeconds s al inspeccionar/);
  assert.match(helper, /Get-AuthenticodeSignature -FilePath \$targetPath -ErrorAction Stop/);
  assert.match(helper, /Write-Host '\[trust\] Verificación Authenticode y del certificado esperado/);
  assert.match(helper, /\$signatureStatus -notin \$acceptedStatuses -and -not \$expectedUntrustedSelfSignedChain/);
  assert.match(helper, /function Test-OnlyUntrustedSelfSignedRoot/);
  assert.match(helper, /X509ChainStatusFlags\]::UntrustedRoot/);
  assert.doesNotMatch(helper, /StatusMessage\s+-match/);
  assert.match(helper, /\$signatureThumbprint -ne \$expectedThumbprint/);
  assert.doesNotMatch(helper, /StoreName\]::Root[\s\S]{0,180}StoreLocation\]::CurrentUser/);
  assert.match(helper, /GITHUB_ACTIONS/);
  assert.doesNotMatch(helper, /EVALUAPRO_TEMP_TRUST_THUMBPRINT/);
  assert.match(helper, /EvaluaPro-CodeSigning-Certificate\.cer/);
  assert.match(helper, /FIRMA-LEEME\.md/);
  assert.match(helper, /App Control puede bloquear/);
});

test('workflow adjunta certificado público, hash e instrucciones y limpia la confianza temporal', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci-installer-windows.yml'), 'utf8');
  assert.match(workflow, /dist\/installer\/EvaluaPro-CodeSigning-Certificate\.cer/);
  assert.match(workflow, /dist\/installer\/EvaluaPro-CodeSigning-Certificate\.cer\.sha256/);
  assert.match(workflow, /dist\/installer\/FIRMA-LEEME\.md/);
  // La confianza temporal solo se agrega en los dos runners Windows que
  // validan los assets antes de publicar; la verificación pública es ligera.
  assert.equal((workflow.match(/Limpiar confianza temporal de firma en runner/g) || []).length, 2);
  assert.match(workflow, /\$trustHelper -TargetPath \$candidatePath -CertificatePath \$certificatePath/);
});


test('firma de release usa Authenticode local y no recurre a un TSA externo', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'sign-installer-artifacts.ps1'), 'utf8');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci-installer-windows.yml'), 'utf8');
  const signingStep = workflow.slice(workflow.indexOf('- name: Etapa signing gate'));

  assert.match(script, /EVALUAPRO_SIGN_LOCAL_ONLY/);
  assert.match(script, /El release requiere EVALUAPRO_SIGN_LOCAL_ONLY=1/);
  assert.match(script, /El release no permite EVALUAPRO_SIGN_TIMESTAMP_URL/);
  assert.doesNotMatch(script, /timestamp\.digicert\.com/);
  assert.match(signingStep, /EVALUAPRO_SIGN_LOCAL_ONLY:\s*'1'/);
  assert.doesNotMatch(signingStep.split('        run:')[0], /EVALUAPRO_SIGN_TIMESTAMP_URL/);
});

test('generador de hashes conserva el FlavorId solicitado durante el ciclo del catálogo', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'generate-installer-hashes.ps1'), 'utf8');
  assert.match(script, /\$requestedFlavorId\s*=\s*\$FlavorId/);
  assert.match(script, /Where-Object\s*\{\s*\[string\]\$_.flavorId\s+-eq\s+\$requestedFlavorId\s*\}/);
  assert.match(script, /\$manifestParams\.FlavorId\s*=\s*\$requestedFlavorId/);
  assert.doesNotMatch(script, /\$manifestParams\.FlavorId\s*=\s*\$FlavorId/);
  assert.match(script, /\$flavorId\s*=\s*\[string\]\$flavor\.flavorId/);
});

test('SPEC-050: host nativo EvaluaPro.exe cuenta con definicion de proyecto WPF, WebView2 y single file host', () => {
  const csprojPath = path.join(root, 'packaging', 'app-host', 'EvaluaPro.AppHost.csproj');
  assert.equal(fs.existsSync(csprojPath), true, 'EvaluaPro.AppHost.csproj debe existir');
  const content = fs.readFileSync(csprojPath, 'utf8');

  assert.match(content, /<TargetFramework>net8\.0-windows<\/TargetFramework>/);
  assert.match(content, /<UseWPF>true<\/UseWPF>/);
  assert.match(content, /<AssemblyName>EvaluaPro<\/AssemblyName>/);
  assert.match(content, /<PackageReference Include="Microsoft\.Web\.WebView2"/);
  assert.match(content, /<SelfContained>true<\/SelfContained>/);
  assert.match(content, /<RuntimeIdentifier>win-x64<\/RuntimeIdentifier>/);
  assert.match(content, /<PublishSingleFile>true<\/PublishSingleFile>/);
});

test('SPEC-050: host nativo MainWindow.xaml cuenta con splash nativo, WebView2 y custom dark window chrome', () => {
  const xamlPath = path.join(root, 'packaging', 'app-host', 'MainWindow.xaml');
  const csPath = path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs');
  assert.equal(fs.existsSync(xamlPath), true, 'MainWindow.xaml debe existir');
  assert.equal(fs.existsSync(csPath), true, 'MainWindow.xaml.cs debe existir');

  const xaml = fs.readFileSync(xamlPath, 'utf8');
  const cs = fs.readFileSync(csPath, 'utf8');

  assert.match(xaml, /wpf:WebView2 x:Name="AppWebView"/);
  assert.match(xaml, /x:Name="SplashOverlay"/);
  assert.match(xaml, /x:Name="SplashProgressBar"/);
  assert.match(xaml, /TitleBar_MouseDown/);

  assert.match(cs, /EnsureBackendRunningAsync/);
  assert.match(cs, /EnsureCoreWebView2Async/);
  assert.match(cs, /http:\/\/127\.0\.0\.1:4173\//);
  assert.match(cs, /EVALUAPRO_OPEN_EXTERNAL_URL/);
  assert.match(cs, /accounts\.google\.com/);
  assert.match(cs, /EsAutorizacionGoogleDesktopConfiable\(rawUrl\)/);
  assert.match(cs, /GoogleDesktopClientId/);
  assert.match(cs, /redirectUri\.Host, "127\.0\.0\.1"/);
  assert.ok(cs.includes('redirectUri.AbsolutePath, "/", StringComparison.Ordinal'));
  assert.match(cs, /code_challenge_method/);
  assert.match(cs, /SetEquals\(\["openid", "email", "profile"\]\)/);
  assert.match(cs, /UseShellExecute\s*=\s*true/);
  assert.match(cs, /process\.Kill\((?:true|entireProcessTree\s*:\s*true)\)/);
});

test('OAuth Desktop del host conserva el Client ID de login y separa el de Classroom', () => {
  const cs = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs'), 'utf8');
  const backendConfig = fs.readFileSync(path.join(root, 'apps', 'backend', 'src', 'configuracion.ts'), 'utf8');
  const hostClientId = cs.match(/GoogleDesktopClientId\s*=\s*"([^"]+)"/)?.[1];
  const backendClientId = backendConfig.match(/googleDesktopClientId\s*=\s*'([^']+)'/)?.[1];
  const classroomClientId = backendConfig.match(/googleClassroomClientId\s*=\s*'([^']+)'/)?.[1];

  assert.ok(hostClientId, 'el host debe fijar el Client ID Desktop autorizado');
  assert.equal(hostClientId, backendClientId, 'host y backend deben aceptar el mismo Client ID');
  assert.ok(classroomClientId, 'Classroom debe configurar su Client ID Desktop');
  assert.notEqual(classroomClientId, backendClientId, 'Classroom conserva su cliente OAuth aislado del login docente');
});

test('SPEC-050: create-shortcuts usa el manifiesto y falla cerrado sin host nativo', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'create-shortcuts.ps1'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'config', 'shortcuts-manifest.json'), 'utf8'));
  assert.match(script, /\$nativeAppHostExe\s*=\s*Join-Path \$root 'EvaluaPro\.exe'/);
  assert.match(script, /\$isNativeHostAvailable/);
  assert.match(script, /shortcuts-manifest\.json/);
  assert.match(script, /AllowLegacyLauncherFallback/);
  assert.match(script, /Payload incompleto: no existe EvaluaPro\.exe/);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.shortcuts.some((entry) => entry.name === 'EvaluaPro' && entry.launcher === 'native'), true);
});

test('SPEC-050: MSI docente-local no deja el acceso principal dependiendo de un VBS', () => {
  const shortcuts = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'Shortcuts.wxs'), 'utf8');
  const desktopProd = shortcuts.match(/<Component Id="CMP\.ShortcutDesktopProd"[\s\S]*?<\/Component>/)?.[0] || '';
  const menuProd = shortcuts.match(/<Component Id="CMP\.ShortcutMenuProd"[\s\S]*?<\/Component>/)?.[0] || '';

  for (const component of [desktopProd, menuProd]) {
    assert.match(component, /\$\(var\.FlavorId\) = docente-local/);
    const docenteBranch = component.match(/<\?if \$\(var\.FlavorId\) = docente-local \?>[\s\S]*?<\?else\?>/)?.[0] || '';
    assert.match(docenteBranch, /Target="\[INSTALLFOLDER\]EvaluaPro\.exe"/);
    assert.doesNotMatch(docenteBranch, /launcher-tray-hidden\.vbs/);
  }
});

test('SPEC-094 REQ-002: los accesos del Hub docente-local abren el AppHost nativo', () => {
  const shortcuts = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'Shortcuts.wxs'), 'utf8');
  const desktopHub = shortcuts.match(/<Component Id="CMP\.ShortcutDesktopHub"[\s\S]*?<\/Component>/)?.[0] || '';
  const menuHub = shortcuts.match(/<Component Id="CMP\.ShortcutMenuHub"[\s\S]*?<\/Component>/)?.[0] || '';

  for (const component of [desktopHub, menuHub]) {
    const docenteBranch = component.match(/<\?if \$\(var\.FlavorId\) = docente-local \?>([\s\S]*?)<\?else\?>/)?.[1] || '';
    assert.match(docenteBranch, /Target="\[INSTALLFOLDER\]EvaluaPro\.exe"/);
    assert.match(docenteBranch, /Arguments="--installer-hub"/);
    assert.doesNotMatch(docenteBranch, /powershell\.exe|wscript\.exe|\.ps1|\.vbs/i);
  }
});

test('SPEC-094 REQ-005: el launcher Hub nativo usa timeout y fallback verificado', () => {
  const appHost = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'App.xaml.cs'), 'utf8');

  assert.match(app, /--installer-hub/);
  assert.match(appHost, /OpenInstallerHubFromShortcutAsync/);
  assert.match(appHost, /Timeout = TimeSpan\.FromSeconds\(25\)/);
  assert.match(appHost, /LaunchVerifiedInstallerHub\(fallbackPath\)/);
  assert.match(appHost, /File\.Exists\(fallbackPath\) && IsTrustedInstallerHub\(fallbackPath\)/);
  const trustVerifier = appHost.slice(appHost.indexOf('private static bool IsTrustedInstallerHub'), appHost.indexOf('private static Version? ReadTrustedHubVersion'));
  assert.match(trustVerifier, /VerifyAuthenticode\(path\)/);
  assert.match(trustVerifier, /foreach \(var recordPath in TrustedHubRecordPaths\)/);
  assert.match(trustVerifier, /TryReadTrustedHubRecord\(recordPath, out var sha256, out _\) && HashMatches\(path, sha256\)/);
  assert.match(appHost, /No se pudo comprobar si hay una actualización/);
});

test('SPEC-094: el botón de cuenta regenera los accesos mediante el host nativo', () => {
  const app = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'App.xaml.cs'), 'utf8');
  const reconciler = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'ShortcutReconciler.cs'), 'utf8');
  const controller = fs.readFileSync(path.join(root, 'apps', 'backend', 'src', 'modulos', 'modulo_autenticacion', 'controladorAutenticacion.ts'), 'utf8');
  const account = fs.readFileSync(path.join(root, 'apps', 'frontend', 'src', 'apps', 'app_docente', 'SeccionCuenta.tsx'), 'utf8');

  assert.match(app, /--regenerate-shortcuts/);
  assert.match(app, /ShortcutReconciler\.EnsureCurrent\(\)/);
  assert.match(controller, /spawn\(\s*hostPath,\s*\['--regenerate-shortcuts'\]/);
  assert.doesNotMatch(controller, /powershell|create-shortcuts\.ps1|wscript/i);
  assert.match(reconciler, /Environment\.SpecialFolder\.DesktopDirectory/);
  assert.match(reconciler, /SpecialFolder\.StartMenu/);
  assert.match(reconciler, /OneDrive/);
  assert.match(reconciler, /ResolveUserInstallRoot/);
  assert.match(reconciler, /Path\.Combine\(Environment\.GetFolderPath\(Environment\.SpecialFolder\.LocalApplicationData\), "EvaluaPro"\)/);
  assert.match(reconciler, /ResolveIcon\(root, "dashboard-prod\.ico", executable\)/);
  assert.match(reconciler, /Has256PixelFrame\(iconPath\)/);
  assert.match(reconciler, /link\.SetIconLocation\(iconPath, 0\)/);
  assert.doesNotMatch(reconciler, /PersistIcon|shortcut-icons|ReadAndValidateIcon/);
  assert.match(reconciler, /SHChangeNotify/);
  assert.match(reconciler, /ShcneUpdateItem/);
  assert.match(reconciler, /ShcnfPathW/);
  assert.match(reconciler, /SHChangeNotify\(ShcneUpdateItem, ShcnfPathW \| ShcnfFlush, linkPath/);
  assert.match(reconciler, /success \? "ok" : "degraded"/);
  assert.match(reconciler, /CreateShortcutIfOwned\(directory, "EvaluaPro - Hub"/);
  assert.match(reconciler, /name \+ "\.lnk"/);
  assert.match(reconciler, /--installer-hub/);
  assert.match(reconciler, /shortcut-reconciliation\.json/);
  assert.match(account, /Regenerar iconos y accesos directos/);
  assert.match(account, /\/autenticacion\/accesos-directos\/regenerar/);
});

test('SPEC-094: el postinstall y el manifiesto usan el mismo reconciliador nativo', () => {
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  const manifest = fs.readFileSync(path.join(root, 'scripts', 'generate-installation-manifest.ps1'), 'utf8');

  assert.match(helper, /Join-Path \$TargetDir 'EvaluaPro\.exe'/);
  assert.match(helper, /\$startInfo\.Arguments = '--regenerate-shortcuts'/);
  assert.doesNotMatch(helper, /Invoke-ShortcutReconciliation[^\n]*PowerShellPath|create-shortcuts\.ps1/);
  assert.match(manifest, /'EvaluaPro - Hub'[\s\S]*?arguments = '--installer-hub'[\s\S]*?iconLocation = \$nativeHostPath/);
});
test('SPEC-094: el Hub guía a la descarga oficial si no hay bundle verificado ni red', () => {
  const appHost = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs'), 'utf8');
  assert.match(appHost, /TryOpenOfficialReleasesPage\(\)/);
  assert.match(appHost, /https:\/\/github\.com\/Dtcsrni\/EvaluaPro_Sistema_Universitario\/releases\/latest/);
  assert.match(appHost, /Installer Hub oficial instalado/);
});

test('el primer arranque del Hub acepta el tag oficial y fija el paquete por SHA-256 de release', () => {
  const appHost = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs'), 'utf8');
  const openFlow = appHost.slice(appHost.indexOf('private async Task OpenInstallerHubFromShortcutAsync'));
  const downloadFlow = appHost.slice(appHost.indexOf('private async Task<bool> DownloadAndOpenLatestInstallerHubAsync'));

  assert.match(openFlow, /TryResolveHubPathForLaunch\(\)/);
  assert.match(openFlow, /installedHubPath is null \|\| installedHubVersion is null \|\| releaseVersion > installedHubVersion/);
  assert.match(appHost, /tag\.StartsWith\("hub-v"/);
  assert.match(appHost, /ReadReleaseManifestHashAsync/);
  assert.match(appHost, /VerifyManifestAsync\(client, manifest, latest\.ToString\(3\), expectedHash\)/);
  assert.match(downloadFlow, /RegisterTrustedInstallerHub\(targetPath, latest, expectedHash\)/);
  assert.match(appHost, /trusted-bundle\.json/);
  assert.match(appHost, /HashMatches\(path, sha256\.GetString\(\)!\)/);
  assert.match(appHost, /VerifySameTrustedPublisher\(targetPath\)/);
});
test('SPEC-094 REQ-003: el arranque docente no lanza PowerShell para reconciliar accesos', () => {
  const appHost = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs'), 'utf8');
  assert.doesNotMatch(appHost, /ReconcileShortcutsAsync|powershell\.exe|create-shortcuts\.ps1/i);
  assert.match(appHost, /start-docente-native\.mjs/);
});

test('SPEC-094 REQ-003: Burn ejecuta el helper .NET incluido sin buscar hosts de scripting', () => {
  const program = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'Program.cs'), 'utf8');
  const bootstrapper = fs.readFileSync(burnBootstrapperSourcePath, 'utf8');
  const bundle = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Bundle.wxs'), 'utf8');
  const appFiles = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'AppFiles.wxs'), 'utf8');

  assert.match(program, /--native-helper/);
  assert.match(program, /NativeInstallerHelper\.Run/);
  assert.match(bootstrapper, /StartNativeHelperProcess/);
  assert.match(bootstrapper, /Environment\.ProcessPath/);
  assert.doesNotMatch(bootstrapper, /StartPowerShellHelperProcess|GetPowerShellExecutableCandidates|ExecutionPolicy/);
  const docenteBundle = bundle.match(/<\?if \$\(var\.FlavorId\) = docente-local \?>[\s\S]*?<\?else\?>/)?.[0] || '';
  assert.doesNotMatch(docenteBundle, /PowerShellHost|InstallerBurnHelper\.ps1|\.psm1/);
  assert.doesNotMatch(appFiles, /InstallerBurnHelper\.ps1|\.psm1/);
});

test('SPEC-094 REQ-002: el payload docente excluye scripts Windows de runtime', () => {
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const payloadArchive = build.match(/function New-DocentePayloadArchive[\s\S]*?\n}/)?.[0] || '';
  assert.match(payloadArchive, /Add-Type -AssemblyName System\.IO\.Compression\r?\n\s*Add-Type -AssemblyName System\.IO\.Compression\.FileSystem/);
  assert.doesNotMatch(payloadArchive, /Path\.GetRelativePath/);
  assert.match(payloadArchive, /fullFilePath\.StartsWith\(\$stagingPrefix, \[StringComparison\]::OrdinalIgnoreCase\)/);
  assert.match(payloadArchive, /scripts\/installer-burn/);
  assert.match(payloadArchive, /\(ps1\|psm1\|vbs\)/);
});

test('SPEC-094: el helper nativo conserva la base existente y aísla instalaciones QA', () => {
  const helper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  const config = helper.match(/private static void ConfigureRuntime\([\s\S]*?\n    private static void EnsureSqlite/)?.[0] || '';
  assert.match(config, /GetString\(values, "DATABASE_URL"\)/);
  assert.match(config, /if \(string\.IsNullOrWhiteSpace\(databaseUrl\) \|\| isQaInstall\)/);
  assert.match(config, /EvaluaPro-QA-Isolated-/);
  assert.match(config, /Path\.Combine\(fullRoot, "data"\)/);
  assert.match(config, /Path\.Combine\(Environment\.GetFolderPath\(Environment\.SpecialFolder\.CommonApplicationData\), "EvaluaPro", "data"\)/);
  assert.match(config, /BACKEND_DATA_DIR_DEV/);
  assert.match(config, /BACKEND_DATA_DIR_PROD/);
});

test('SPEC-094 REQ-010: el helper nativo crea y conserva el keyring OMR separado del JWT', () => {
  const helper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  const config = helper.match(/private static void ConfigureRuntime\([\s\S]*?\n    private static void EnsureOmrSigningConfig/)?.[0] || '';
  const signing = helper.match(/private static void EnsureOmrSigningConfig\([\s\S]*?\n    private static void EnsureSqlite/)?.[0] || '';

  assert.match(config, /EnsureOmrSigningConfig\(values\)/, 'la ruta nativa de post-install debe configurar la firma OMR');
  assert.match(signing, /RandomNumberGenerator\.GetBytes\(48\)/, 'una clave nueva debe ser aleatoria y de alta entropía');
  assert.match(signing, /OMR_QR_HMAC_KEY_ID/);
  assert.match(signing, /OMR_QR_HMAC_SECRET/);
  assert.match(signing, /OMR_QR_HMAC_SECRETS_JSON/);
  assert.match(signing, /entry\.Name, "\^\[A-Za-z0-9_-\]\{1,20\}\$"/, 'el keyring debe respetar el contrato de keyId del backend');
  assert.match(signing, /keyRing\[keyId\] = activeSecret/);
  assert.match(signing, /legacyKeyId = "QR-H1-V1"[\s\S]*?keyId = "qr-h1-v2"/,
    'el JWT preexistente solo se conserva como candidato histórico y nunca como clave activa de firma');
  assert.match(signing, /keyRing\.Count > 0 \|\| keyIdWasConfigured[\s\S]*?throw new InvalidDataException/,
    'una configuración incompleta debe abortar sin reemplazar claves anteriores');
  assert.doesNotMatch(signing, /activeSecret\s*=\s*legacyJwt/);
});

test('SPEC-102 REQ-004: el backup de desinstalación respeta la opción GUI y comprueba el ZIP privado', () => {
  const helper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  const window = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml'), 'utf8');
  const requestBuilder = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'MainWindow.xaml.cs'), 'utf8');
  const bootstrapper = fs.readFileSync(burnBootstrapperSourcePath, 'utf8');
  const e2e = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-e2e-docente.ps1'), 'utf8');
  const uninstall = helper.match(/private static object PreserveAfterUninstall\([\s\S]*?\n    private static void ConfigureRuntime/)?.[0] || '';

  assert.match(window, /AutomationProperties\.AutomationId="ExportDataCheckBox"/);
  assert.match(window, /EvaluaPro\\Backups/);
  assert.match(requestBuilder, /ExportDataCheckBox\.Visibility = string\.Equals\(normalized, "uninstall"[\s\S]*Visibility\.Visible/);
  assert.match(requestBuilder, /DataDir = ResolveDataDirectory\(DefaultDatabaseUrl, installDir\)/);
  assert.match(bootstrapper, /\["dataDir"\] = currentRequest\.DataDir/);
  assert.match(uninstall, /var exportData = GetBool\(payload, "exportData"\)/);
  assert.match(uninstall, /StopOwnedNodeProcesses\(targetDir\);[\s\S]*CreateDataBackup\(dataDir\)/);
  assert.match(helper, /PreservedRootEntries[\s\S]*"data"[\s\S]*"validation"[\s\S]*"backups"/,
    'la desinstalación debe conservar las carpetas locales de datos, validación y respaldos');
  assert.match(uninstall, /!PreservedRootEntries\.Contains\(name\)/,
    'la limpieza no debe mover bases de validación ni respaldos aunque no se solicite exportación');
  assert.match(uninstall, /\["exportedBackup"\] = exportedBackup/);
  assert.match(helper, /var appDataDir = Path\.Combine\(localAppData, "EvaluaPro"\)[\s\S]*var backupDir = Path\.Combine\(appDataDir, "Backups"\)/);
  assert.match(helper, /ApplyPrivateBackupAcl\(backupDir\)/);
  assert.match(helper, /ZipFile\.CreateFromDirectory\(dataDir, backupPath/);
  assert.match(e2e, /ExportDataCheckBox debe estar visible y accesible/);
  assert.match(e2e, /no expone TogglePattern/);
  assert.match(e2e, /payload-removed-user-data-preserved/);
  assert.match(e2e, /validation\\uninstall-preserve-sentinel\.txt[\s\S]*backups\\uninstall-preserve-sentinel\.txt/,
    'el uninstall E2E debe comprobar que validation y backups conservan sus datos');
  assert.match(e2e, /privateBackupDir/);
  assert.match(e2e, /contains_database/);
  assert.match(e2e, /backup-private-acl/);
  assert.match(e2e, /broadAllowSids/);
  assert.doesNotMatch(e2e, /C:\\\\Users\\\\Public\\\\Documents\\\\EvaluaPro_Backup/);
});

test('SPEC-INSTALL-PAYLOAD-UPGRADE: el ZIP nativo sobrevive al cleanup de bundles anteriores', () => {
  const product = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Product.wxs'), 'utf8');
  const appFiles = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'AppFiles.wxs'), 'utf8');
  const helper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  const e2e = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  const waitInstalledPayload = e2e.match(/function Wait-InstalledPayload\s*\{[\s\S]*?\n\}/)?.[0] || '';
  const spec = fs.readFileSync(path.join(root, 'docs', 'specs', 'payload-nativo-aislado-upgrade.spec.md'), 'utf8');

  assert.match(product, /Directory Id="EvaluaProInstallerDataFolder" Name="EvaluaProInstaller"[\s\S]*Directory Id="EvaluaProInstallerHubFolder" Name="installer-hub"[\s\S]*Directory Id="PAYLOADFOLDER" Name="payloads"/);
  assert.match(appFiles, /Component Id="CMP\.AppPayloadArchive" Guid="\*" Directory="PAYLOADFOLDER"/);
  assert.match(helper, /Environment\.SpecialFolder\.LocalApplicationData[\s\S]*"EvaluaProInstaller"[\s\S]*"installer-hub"[\s\S]*"payloads"[\s\S]*GetVersionedPayloadArchiveName\(\)/);
  assert.doesNotMatch(helper, /Path\.Combine\(targetDir, GetVersionedPayloadArchiveName\(\)\)/);
  assert.match(waitInstalledPayload, /\[switch\]\$RequireVersionedArchive/);
  assert.match(waitInstalledPayload, /if \(\$RequireVersionedArchive\)[\s\S]*?\$required \+= Join-Path \$env:LOCALAPPDATA "EvaluaProInstaller\\installer-hub\\payloads/);
  const baselineUpgradeFlow = e2e.match(/function Invoke-UpgradeBaselineFlow\s*\{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(baselineUpgradeFlow, /Install-OfficialUpgradeBaselineMsi[\s\S]*?Wait-InstalledPayload -TimeoutSec 240\s*\r?\n/);
  assert.match(baselineUpgradeFlow, /Invoke-PreviousVersionRelatedBundleUpgrade\s*\r?\n\s*Wait-InstalledPayload -TimeoutSec 240 -RequireVersionedArchive/);
  assert.match(e2e, /Invoke-PreviousVersionRelatedBundleUpgrade\s*\r?\n\s*Wait-InstalledPayload -TimeoutSec 240 -RequireVersionedArchive/);
  assert.match(e2e, /evaluapro-native-dist-\{0\}-\{1\}\.zip" -f \[string\]\$releaseManifest\.appVersion, \[string\]\$releaseManifest\.version/);
  assert.match(e2e, /Join-Path \$env:LOCALAPPDATA "EvaluaProInstaller\\installer-hub\\payloads\\\$payloadArchiveName"/);
  assert.match(e2e, /El ZIP nativo no debe quedar en el directorio compartido que limpia un bundle anterior/);
  assert.match(spec, /REQ-001/);
  assert.match(spec, /REQ-004/);
});

test('SPEC-099 REQ-001/002/003/007: el helper tolera carreras, PID reutilizado y su propio proceso descendiente', () => {
  const helper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  const stopOwnedProcesses = helper.match(/private static void StopOwnedNodeProcesses\(string root\)[\s\S]*?\n    private static bool IsProcessRunning/)?.[0] || '';

  assert.match(stopOwnedProcesses, /StartTimeUtcTicks/);
  assert.match(stopOwnedProcesses, /catch \(InvalidOperationException\) when \(process\.HasExited\)[\s\S]*?continue;/);
  assert.match(stopOwnedProcesses, /try \{ process = Process\.GetProcessById\(processIdentity\.ProcessId\); \}[\s\S]*?catch \(ArgumentException\)[\s\S]*?continue;/);
  assert.match(stopOwnedProcesses, /currentStartTimeUtcTicks != processIdentity\.StartTimeUtcTicks/);
  assert.match(stopOwnedProcesses, /process\.Kill\(entireProcessTree: true\);[\s\S]*?catch \(InvalidOperationException\) when \(process\.HasExited\)/);
  assert.match(stopOwnedProcesses, /catch \(InvalidOperationException\) when \(!process\.HasExited\)[\s\S]*?process\.Kill\(\);/,
    'si terminar el árbol incluye al helper, detiene solo el Node de identidad ya verificada');
  assert.match(helper, /private static bool IsProcessRunning\(int pid, long expectedStartTimeUtcTicks\)/);
});

test('SPEC-050: el generador de iconos no puede crear shortcuts', () => {
  const generator = fs.readFileSync(path.join(root, 'scripts', 'icons', 'generate-all-icons.mjs'), 'utf8');
  assert.doesNotMatch(generator, /CreateShortcut|WScript\.Shell|\.lnk/i);
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(packageJson.scripts['icons:generate'], 'node scripts/icons/generate-all-icons.mjs');
});

test('SPEC-050: una copia de staging no puede sobrescribir accesos de la instalación canónica', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'create-shortcuts.ps1'), 'utf8');
  assert.match(script, /AppData\\\\Local\\\\Packages/);
  assert.match(script, /LocalCache\\\\Local\\\\EvaluaPro/);
  assert.match(script, /reconciliación desde una copia de staging/);
  assert.match(script, /shortcuts-manifest\.json/);
});

test('SPEC-050: una caída de configuración OAuth no puede ocultar silenciosamente el acceso Google', () => {
  const appDocente = fs.readFileSync(path.join(root, 'apps', 'frontend', 'src', 'apps', 'app_docente', 'AppDocente.tsx'), 'utf8');
  const auth = fs.readFileSync(path.join(root, 'apps', 'frontend', 'src', 'apps', 'app_docente', 'SeccionAutenticacion.tsx'), 'utf8');
  assert.match(appDocente, /const oauthGoogleDisponible = googleFrontendConfigurado/);
  assert.match(appDocente, /oauthGoogleBackendDisponible/);
  assert.match(auth, /googleBackendNoDisponible/);
  assert.match(auth, /role="status"/);
});

test('SPEC-050: cada acceso declarado tiene launcher e icono canónicos', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'config', 'shortcuts-manifest.json'), 'utf8'));
  const allowedLaunchers = new Set(['native', 'tray', 'operation']);
  const names = new Set();
  for (const shortcut of manifest.shortcuts) {
    assert.equal(allowedLaunchers.has(shortcut.launcher), true, shortcut.name);
    assert.equal(typeof shortcut.icon, 'string');
    assert.equal(fs.existsSync(path.join(root, manifest.iconRoot, shortcut.icon)), true, shortcut.icon);
    if (!names.has(shortcut.name)) names.add(shortcut.name);
  }
  assert.equal(names.has('EvaluaPro'), true);
  assert.equal(names.has('EvaluaPro - Hub'), true);
});

test('SPEC-050-POST-INSTALL-NATIVE-SHORTCUTS: actualiza accesos locales y evita empaquetar .lnk absolutos', () => {
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const appHost = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'App.xaml.cs'), 'utf8');
  const reconciler = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'ShortcutReconciler.cs'), 'utf8');
  const trackedLinks = execFileSync('git', ['ls-files', '-z', '--', 'accesos-directos/*.lnk'], { cwd: root, encoding: 'utf8' });

  assert.match(helper, /-TargetDir \$targetDir -TimeoutSeconds 90/);
  assert.match(helper, /\$startInfo\.Arguments = '--regenerate-shortcuts'/);
  assert.match(appHost, /ShortcutReconciler\.Regenerate\(\)/);
  assert.match(reconciler, /Environment\.SpecialFolder\.DesktopDirectory/);
  assert.match(reconciler, /Environment\.SpecialFolder\.Startup/);
  assert.match(buildMsi, /\$relativePath -match '\^accesos-directos\/\[\^\/\]\+\\\.lnk\$'/);
  assert.equal(trackedLinks, '', 'Los accesos .lnk generados no deben versionarse.');
});

test('SPEC-INSTALLER-ROLLBACK-CLEANUP: un fallo de shortcuts conserva la instalación funcional y el updater', () => {
  const helper = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'InstallerBurnHelper.ps1'), 'utf8');
  const verifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PostInstallVerifier.psm1'), 'utf8');
  const hubVerification = fs.readFileSync(installerHubVerificationModulePath, 'utf8');

  assert.match(helper, /\$startInfo\.Arguments = '--regenerate-shortcuts'/);
  assert.match(helper, /function Invoke-ShortcutReconciliation/);
  assert.match(helper, /WaitForExit\(\$TimeoutSeconds \* 1000\)/);
  assert.match(helper, /\$process\.Kill\(\)/);
  assert.match(helper, /\$stopped = \$process\.WaitForExit\(5000\)/);
  const shortcutReconciliation = helper.slice(
    helper.indexOf('function Invoke-ShortcutReconciliation {'),
    helper.indexOf('\nfunction Get-RequestValue {')
  );
  assert.doesNotMatch(shortcutReconciliation, /RedirectStandard(Output|Error)\s*=\s*\$true/);
  assert.doesNotMatch(shortcutReconciliation, /ReadToEndAsync|GetAwaiter\(\)\.GetResult\(\)/,
    'el timeout de proceso no debe esperar EOF de pipes que puedan seguir abiertos');
  assert.match(shortcutReconciliation, /finally\s*\{\s*\$process\.Dispose\(\)\s*\}/);
  assert.match(helper, /El proceso no terminó después de solicitar su cierre/);
  assert.match(helper, /-TimeoutSeconds 90/);
  assert.match(helper, /excedió 90 segundos; se conserva la instalación/);
  assert.doesNotMatch(helper, /& \$powerShellPath -NoProfile -ExecutionPolicy Bypass -File \$shortcutScript/);
  assert.match(helper, /shortcutWarnings\.Add\(/);
  assert.match(helper, /state = 'degraded'/);
  assert.match(hubVerification, /generate-installation-manifest\.ps1/);
  assert.match(helper, /Instalacion funcional; accesos directos degradados/);
  assert.match(helper, /degraded = \(-not \$backgroundTaskRegistered\) -or \(\$shortcutWarnings\.Count -gt 0\)/);
  assert.match(helper, /warnings = @\(@\(\$licenseWarning, \$backgroundTaskWarning\)/);
  assert.match(verifier, /Falta acceso directo opcional/);
  assert.match(verifier, /warnings = @\(\$warnings\)/);
  assert.doesNotMatch(verifier, /\$issues \+= "Falta acceso directo esperado/);
});

test('SPEC-050: shortcut principal usa el icono embebido del host nativo', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'create-shortcuts.ps1'), 'utf8');

  assert.match(script, /\$shortcutDef\.Name -eq 'EvaluaPro' -and \$isNativeHostAvailable/);
  assert.match(script, /\$shortcutIconPath = \$nativeAppHostExe/);
  assert.match(script, /\$lnk\.IconLocation = "\$shortcutIconPath,0"/);
});

test('SPEC-050: WiX conserva la extension de los iconos y publica ARPPRODUCTICON', () => {
  const product = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Product.wxs'), 'utf8');
  const shortcuts = fs.readFileSync(path.join(root, 'packaging', 'wix', 'Fragments', 'Shortcuts.wxs'), 'utf8');

  assert.match(product, /<Icon Id="EvaluaProIconHub\.ico"/);
  assert.match(product, /<Property Id="ARPPRODUCTICON" Value="EvaluaProIconHub\.ico"\s*\/>/);
  assert.doesNotMatch(shortcuts, /Icon="EvaluaProIcon(?:Prod|Hub|Dev|Open|Restart|Stop|Repair)"/);
  assert.match(shortcuts, /Icon="EvaluaProIconProd\.ico"/);
});

test('SPEC-050: bootstrapper hub y build-msi integran lanzamiento y empaquetado de EvaluaPro.exe', () => {
  const bootstrapper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'EvaluaProBootstrapperApplication.cs'), 'utf8');
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');

  assert.match(bootstrapper, /var appExe = Path\.Combine\(installDir, "EvaluaPro\.exe"\);/);
  assert.match(bootstrapper, /if \(File\.Exists\(appExe\)\)/);

  assert.match(buildMsi, /EvaluaPro\.AppHost\.csproj/);
  assert.match(buildMsi, /EvaluaPro\.exe/);
});
test('build-msi limpia el workspace npm opcional sin Remove-Item', { skip: process.platform !== 'win32' }, () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const cleanupHelper = fs.readFileSync(path.join(root, 'scripts', 'installer', 'Remove-NpmWorkspaceLink.ps1'), 'utf8');
  const cleanupTest = path.join(root, 'scripts', 'tests', 'remove-npm-workspace-link.test.ps1');

  assert.match(buildMsi, /installer\\Remove-NpmWorkspaceLink\.ps1/);
  assert.match(buildMsi, /Remove-NpmWorkspaceLink -LiteralPath \$backendWorkspaceLink/);
  assert.match(cleanupHelper, /FileAttributes\]::ReparsePoint/);
  assert.match(cleanupHelper, /\[System\.IO\.Directory\]::Delete\(\$entry\.FullName, -not \$isReparsePoint\)/);
  assert.doesNotMatch(cleanupHelper, /Remove-Item/);
  execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', cleanupTest], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30_000
  });
});

test('SPEC-050: la identidad del dashboard tolera arranques en frío con un timeout acotado', () => {
  const appHost = fs.readFileSync(path.join(root, 'packaging', 'app-host', 'MainWindow.xaml.cs'), 'utf8');

  assert.match(appHost, /DashboardIdentityHttpClient\s*=\s*new\(\)\s*\{\s*Timeout\s*=\s*TimeSpan\.FromSeconds\(10\)\s*\}/);
  assert.match(appHost, /DashboardIdentityHttpClient\.GetAsync/);
  const adoption = appHost.match(/private async Task TryAdoptDashboardAsync\(int dashboardPort\)[\s\S]*?\n    private async Task<bool> VerifyDashboardIdentityAsync/)?.[0] || '';
  assert.match(adoption, /DashboardIdentityHttpClient\.GetAsync\([^\n]*\/api\/install/);
});

test('SPEC-172 REQ-006: el instalador incluye y verifica las importaciones locales del supervisor nativo', () => {
  const startupPath = path.join(root, 'scripts', 'start-docente-native.mjs');
  const scriptsRoot = path.join(root, 'scripts');
  const pendingModules = [startupPath, path.join(scriptsRoot, 'launcher-dashboard.mjs')];
  const visitedModules = new Set();
  const localRuntimeFiles = new Set(['launcher-dashboard.mjs', 'dashboard.html', 'release-trust.json', 'verify-update-installer-signature.ps1']);
  const helper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');
  while (pendingModules.length > 0) {
    const modulePath = pendingModules.pop();
    if (visitedModules.has(modulePath)) continue;
    visitedModules.add(modulePath);
    const source = fs.readFileSync(modulePath, 'utf8');
    for (const [, specifier] of source.matchAll(/(?:\bfrom\s+|\bimport\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const dependencyPath = path.resolve(path.dirname(modulePath), specifier);
      const relativePath = path.relative(scriptsRoot, dependencyPath);
      assert.ok(relativePath && !relativePath.startsWith('..'), `import fuera del payload nativo: ${specifier}`);
      assert.ok(fs.existsSync(dependencyPath), `import local ausente: ${specifier}`);
      localRuntimeFiles.add(relativePath.split(path.sep).join('/'));
      if (/\.(?:mjs|cjs|js)$/i.test(dependencyPath)) pendingModules.push(dependencyPath);
    }
  }
  const packageBuilder = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const payloadContract = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubPayload.psm1'), 'utf8');
  const runtimeVerifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubVerification.psm1'), 'utf8');
  const postInstallVerifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PostInstallVerifier.psm1'), 'utf8');
  const installationManifest = fs.readFileSync(path.join(root, 'scripts', 'generate-installation-manifest.ps1'), 'utf8');
  const installerE2e = fs.readFileSync(installerHubE2eDocentePath, 'utf8');

  for (const fileName of localRuntimeFiles) {
    const relativeWindowsPath = `scripts\\${fileName.replaceAll('/', '\\')}`;
    assert.ok(packageBuilder.includes(`'${path.basename(fileName)}'`), `build-msi debe copiar ${relativeWindowsPath}`);
    assert.ok(helper.includes(`"scripts/${fileName}"`), `el manifiesto nativo debe incluir ${fileName}`);
    assert.ok(payloadContract.includes(`'${relativeWindowsPath}'`), `el extractor debe exigir ${relativeWindowsPath}`);
    assert.ok(runtimeVerifier.includes(`'${relativeWindowsPath}'`), `el runtime instalado debe verificar ${relativeWindowsPath}`);
    assert.ok(postInstallVerifier.includes(`'${relativeWindowsPath}'`), `la verificación posinstalación debe exigir ${relativeWindowsPath}`);
    assert.ok(installationManifest.includes(`'${relativeWindowsPath}'`), `el manifiesto debe registrar ${relativeWindowsPath}`);
    assert.ok(installerE2e.includes(`'${relativeWindowsPath}'`), `la E2E debe revisar ${relativeWindowsPath}`);
  }
});

test('SPEC-172 REQ-007: la identidad del build permanece alineada en instalador, manifiesto y API', () => {
  const buildMsi = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const startup = fs.readFileSync(path.join(root, 'scripts', 'start-docente-native.mjs'), 'utf8');
  const payload = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubPayload.psm1'), 'utf8');
  const verifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'InstallerHubVerification.psm1'), 'utf8');
  const postInstallVerifier = fs.readFileSync(path.join(root, 'scripts', 'installer-burn', 'modules', 'PostInstallVerifier.psm1'), 'utf8');
  const manifestGenerator = fs.readFileSync(path.join(root, 'scripts', 'generate-installation-manifest.ps1'), 'utf8');
  const installerE2e = fs.readFileSync(installerHubE2eDocentePath, 'utf8');
  const backendRoutes = fs.readFileSync(path.join(root, 'apps', 'backend', 'src', 'rutas.ts'), 'utf8');
  const nativeHelper = fs.readFileSync(path.join(root, 'packaging', 'wix', 'BurnBootstrapperApp', 'NativeInstallerHelper.cs'), 'utf8');

  assert.match(buildMsi, /config[\\/]build-info\.json/);
  assert.match(buildMsi, /coordinatedBuildId/);
  assert.match(buildMsi, /GITHUB_SHA|rev-parse/);
  assert.match(payload, /1\.2\.33/);
  assert.match(payload, /config\\build-info\.json/);
  assert.match(verifier, /config\\build-info\.json/);
  assert.match(postInstallVerifier, /config\\build-info\.json/);
  assert.match(manifestGenerator, /config\\build-info\.json/);
  assert.match(manifestGenerator, /payload\['build'\]/);
  assert.match(manifestGenerator, /sourceDirty/);
  assert.match(startup, /EVALUAPRO_BUILD_COMMIT/);
  assert.match(backendRoutes, /EVALUAPRO_BUILD_COMMIT/);
  assert.match(nativeHelper, /build-info\.json/);
  assert.match(nativeHelper, /ReadBuildIdentity/);
  assert.match(installerE2e, /build-info\.json/);
  assert.match(installerE2e, /installedManifest\.build/);
});

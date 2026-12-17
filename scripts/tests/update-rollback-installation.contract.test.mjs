import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('SPEC-091 REQ-006: el rollback post-salud restaura bundle, MSI, SQLite y configuración', () => {
  const manager = read('scripts/update-manager.mjs');
  const launcher = read('scripts/launcher-dashboard.mjs');
  const helper = read('scripts/rollback-update-installation.ps1');
  const build = read('scripts/build-msi.ps1');

  assert.match(manager, /opts\.rollbackInstallation\(/);
  assert.match(manager, /await healthCheck\(runningBefore\)/);
  assert.match(manager, /phase: 'rolled-back'/);
  assert.match(launcher, /rollbackInstallation: rollbackInstallationAfterUpdate/);
  assert.match(launcher, /createUpdateSqliteBackup\(databasePath, localAppData\)/);
  assert.match(launcher, /previousProductCode/);
  assert.match(helper, /Get-AuthenticodeSignature/);
  assert.match(helper, /Get-FileHash/);
  assert.match(helper, /Invoke-Bundle \$CandidateInstaller @\('\/uninstall', '\/quiet', '\/norestart'\)/);
  assert.match(helper, /Invoke-Bundle \$PreviousInstaller @\('\/quiet', '\/norestart'\)/);
  assert.match(helper, /Copy-Item -LiteralPath \$DatabaseBackupPath -Destination \$DatabasePath/);
  assert.match(helper, /environment\.env|EnvironmentBackupPath/);
  assert.match(helper, /installation\.manifest\.json|ManifestBackupPath/);
  assert.match(helper, /HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall/);
  assert.match(build, /scripts\/rollback-update-installation\.ps1/);
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const apiClientFiles = [
  'scripts/api/evaluapro-client.mjs',
  'scripts/api/credential-store.windows.mjs',
  'scripts/api/credential-manager.ps1',
  'scripts/api/sesion-local.mjs',
  'scripts/api/sesion-local-auth.mjs',
  'scripts/api/sesion-local-permissions.mjs'
];

function containsPath(source, relativePath) {
  const escaped = relativePath
    .split('/')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[/\\\\]');
  return new RegExp(`['\"]${escaped}['\"]`, 'i').test(source);
}

test('el payload Windows exige todos los archivos runtime del cliente API local', async () => {
  const [buildMsi, installerPayload, credentialStore] = await Promise.all([
    readFile(path.join(root, 'scripts/build-msi.ps1'), 'utf8'),
    readFile(path.join(root, 'scripts/installer-burn/modules/InstallerHubPayload.psm1'), 'utf8'),
    readFile(path.join(root, 'scripts/api/credential-store.windows.mjs'), 'utf8')
  ]);

  const archiveRequired = buildMsi.match(
    /function New-DocentePayloadArchive[\s\S]*?\$required\s*=\s*@\(([\s\S]*?)\)\s*\r?\n\s*foreach\s*\(\$relativePath\s+in\s+\$required\)/
  );
  assert.ok(archiveRequired, 'el empaquetador debe conservar una lista de archivos obligatorios');
  const archiveFunction = buildMsi.slice(buildMsi.indexOf('function New-DocentePayloadArchive'));
  assert.ok(
    archiveFunction.indexOf('foreach ($relativePath in $required)') < archiveFunction.indexOf('[System.IO.Compression.ZipFile]::Open'),
    'el empaquetador debe validar el staging antes de crear el ZIP'
  );
  const archiveFilter = archiveFunction.match(
    /\$isInstallerOnlyScript\s*=\s*([^\r\n]+)[\s\S]*?\$isRequiredRuntimeScript\s*=\s*([^\r\n]+)[\s\S]*?if\s*\(\$isInstallerOnlyScript\s*-and\s*-not\s+\$isRequiredRuntimeScript\)\s*\{\s*continue\s*\}/
  );
  assert.ok(archiveFilter, 'el empaquetador debe excluir scripts de instalación y preservar el helper API runtime');
  assert.match(
    archiveFilter[2],
    /\$required\s+-contains\s+\$relative/,
    'el helper del cliente API debe sobrevivir al filtro de scripts de instalación'
  );

  assert.ok(containsPath(archiveRequired[1], 'scripts/verify-update-installer-signature.ps1'));
  assert.match(archiveFunction, /\$archive\.GetEntry\(\$relativePath\)/);

  const versionedApiRequirements = installerPayload.match(
    /if\s*\(\$payloadVersion\s*-ge\s*\[version\]'1\.2\.32'\)\s*\{\s*\$requiredPayloadFiles\s*\+=\s*@\(([\s\S]*?)\)\s*\}/
  );
  assert.ok(versionedApiRequirements, 'el Installer Hub debe validar el conjunto API desde 1.2.32');
  const validationIndex = installerPayload.indexOf('foreach ($relativePath in $requiredPayloadFiles)');
  const transactionIndex = installerPayload.indexOf("$transactionDir = Join-Path $root '.evaluapro-payload-transaction'");
  assert.ok(validationIndex >= 0 && transactionIndex > validationIndex, 'el payload se valida antes de comenzar la transacción');

  for (const relativePath of apiClientFiles) {
    assert.ok(containsPath(archiveRequired[1], relativePath), `el archivo debe validarse antes de archivar: ${relativePath}`);
    assert.ok(containsPath(versionedApiRequirements[1], relativePath), `el Installer Hub debe exigir: ${relativePath}`);
    await readFile(path.join(root, relativePath));
  }

  assert.match(
    credentialStore,
    /path\.join\(path\.dirname\(fileURLToPath\(import\.meta\.url\)\),\s*'credential-manager\.ps1'\)/,
    'el cliente debe resolver el helper PowerShell desde su carpeta instalada'
  );
});

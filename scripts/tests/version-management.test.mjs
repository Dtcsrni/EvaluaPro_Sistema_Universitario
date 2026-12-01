import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { aplicarVersion, compararVersiones, verificarVersiones, validarSemver } from '../version-management.mjs';

async function crearFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-version-policy-'));
  const writeJson = async (relative, value) => {
    const target = path.join(root, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, `${JSON.stringify(value, null, 2)}\n`);
  };
  const packages = [
    ['apps/backend', '@evaluapro/backend'],
    ['apps/frontend', '@evaluapro/frontend'],
    ['apps/portal_alumno_cloud', '@evaluapro/portal-alumno-cloud']
  ];
  const rootPackage = { name: 'evaluapro', version: '1.2.31', workspaces: packages.map(([dir]) => dir) };
  const rootLock = { name: 'evaluapro', version: rootPackage.version, lockfileVersion: 3, packages: { '': { name: 'evaluapro', version: rootPackage.version } } };
  for (const [dir, name] of packages) {
    rootLock.packages[dir] = { name, version: rootPackage.version };
    await writeJson(`${dir}/package.json`, { name, version: rootPackage.version });
    await writeJson(`${dir}/package-lock.json`, { name, version: rootPackage.version, lockfileVersion: 3, packages: { '': { name, version: rootPackage.version } } });
  }
  await writeJson('package.json', rootPackage);
  await writeJson('package-lock.json', rootLock);
  await writeJson('config/app-version.json', { version: rootPackage.version, displayVersion: rootPackage.version });
  await writeJson('config/hub-version.json', { version: rootPackage.version, displayVersion: rootPackage.version });
  await writeJson('docs/contracts/module-contracts.v2.json', { host: { version: rootPackage.version } });
  await writeJson('scripts/api/openapi.json', { info: { version: rootPackage.version } });
  await writeJson('docs/release/version-history.json', { schemaVersion: 1, baselineVersion: rootPackage.version, currentVersion: rootPackage.version, decisions: [] });
  const specPath = path.join(root, 'docs/specs/SPEC-001_release-significance.spec.md');
  await fs.mkdir(path.dirname(specPath), { recursive: true });
  await fs.writeFile(specPath, '---\nid: SPEC-001\ntitulo: Cambio significativo\nestado: approved\n---\n\nContexto.\n', 'utf8');
  return root;
}

const patchIntent = {
  impact: 'patch',
  specId: 'SPEC-001',
  reason: 'Corrige estabilidad y compatibilidad verificables para el usuario docente.'
};

test('acepta SemVer estable y prerelease controlada, y rechaza formas ambiguas', () => {
  assert.equal(validarSemver('1.2.31'), '1.2.31');
  assert.equal(validarSemver('1.3.0-rc.2'), '1.3.0-rc.2');
  for (const value of ['01.2.3', '1.02.3', '1.2', 'v1.2.3', '1.2.3-beta', '1.2.3+meta']) {
    assert.throws(() => validarSemver(value), /SemVer/i, value);
  }
  assert.ok(compararVersiones('1.3.0-rc.2', '1.2.31') > 0);
  assert.ok(compararVersiones('1.3.0', '1.3.0-rc.9') > 0);
});

test('incrementa en una operación todos los manifiestos y lockfiles del producto', async () => {
  const root = await crearFixture();
  try {
    assert.equal(await verificarVersiones(root), '1.2.31');
    await assert.rejects(aplicarVersion(root, '1.2.32'), /impact|spec|justificaci[oó]n/i);
    const malformed = path.join(root, 'docs/contracts/module-contracts.v2.json');
    await fs.writeFile(malformed, '{');
    await assert.rejects(aplicarVersion(root, '1.2.32-rc.1', patchIntent), /docs\/contracts\/module-contracts\.v2\.json/i);
    assert.equal(JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')).version, '1.2.31');
    assert.equal(JSON.parse(await fs.readFile(path.join(root, 'docs/release/version-history.json'), 'utf8')).decisions.length, 0);
    await fs.writeFile(malformed, JSON.stringify({ host: { version: '1.2.31' } }));
    await aplicarVersion(root, '1.2.32-rc.1', patchIntent);
    assert.equal(await verificarVersiones(root), '1.2.32-rc.1');
    const history = JSON.parse(await fs.readFile(path.join(root, 'docs/release/version-history.json'), 'utf8'));
    assert.equal(history.currentVersion, '1.2.32-rc.1');
    assert.deepEqual(history.decisions.map(({ fromVersion, toVersion, impact, specId, reason }) => ({ fromVersion, toVersion, impact, specId, reason })), [{
      fromVersion: '1.2.31',
      toVersion: '1.2.32-rc.1',
      impact: 'patch',
      specId: 'SPEC-001',
      reason: patchIntent.reason
    }]);
    const lock = JSON.parse(await fs.readFile(path.join(root, 'package-lock.json'), 'utf8'));
    assert.equal(lock.packages['apps/backend'].version, '1.2.32-rc.1');
    const metadata = JSON.parse(await fs.readFile(path.join(root, 'config/hub-version.json'), 'utf8'));
    assert.deepEqual(metadata, { version: '1.2.32-rc.1', displayVersion: '1.2.32-rc.1' });
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('rechaza retroceso y sincroniza solo desde la fuente canónica', async () => {
  const root = await crearFixture();
  try {
    await assert.rejects(aplicarVersion(root, '1.2.31', patchIntent), /posterior/i);
    await assert.rejects(aplicarVersion(root, '1.2.30', patchIntent), /posterior/i);
    const configPath = path.join(root, 'config/hub-version.json');
    await fs.writeFile(configPath, JSON.stringify({ version: '1.2.0', displayVersion: '1.2.0' }));
    await assert.rejects(verificarVersiones(root), /config\/hub-version\.json/i);
    await aplicarVersion(root);
    assert.equal(await verificarVersiones(root), '1.2.31');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('un incremento requiere spec vigente, justificación y clasificación compatible con SemVer', async () => {
  const root = await crearFixture();
  try {
    await assert.rejects(aplicarVersion(root, '1.3.0', { ...patchIntent, impact: 'patch' }), /no corresponde|patch/i);
    await assert.rejects(aplicarVersion(root, '1.2.32', { ...patchIntent, specId: 'SPEC-404' }), /spec/i);
    await assert.rejects(aplicarVersion(root, '1.2.32', { ...patchIntent, reason: 'fix' }), /reason|justificaci[oó]n/i);
    const specPath = path.join(root, 'docs/specs/SPEC-001_release-significance.spec.md');
    await fs.writeFile(specPath, '---\nid: SPEC-001\ntitulo: Cambio significativo\nestado: draft\n---\n\nContexto.\n', 'utf8');
    await assert.rejects(aplicarVersion(root, '1.2.32', patchIntent), /approved|implemented|aprobada|implementada/i);
    assert.equal(JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')).version, '1.2.31');
    const historyPath = path.join(root, 'docs/release/version-history.json');
    const history = JSON.parse(await fs.readFile(historyPath, 'utf8'));
    history.currentVersion = '1.2.30';
    await fs.writeFile(historyPath, JSON.stringify(history), 'utf8');
    await assert.rejects(verificarVersiones(root), /historial/i);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('major, minor, prerelease y promoción estable respetan el tipo SemVer declarado', async () => {
  const majorRoot = await crearFixture();
  try {
    await aplicarVersion(majorRoot, '2.0.0', { ...patchIntent, impact: 'major' });
    assert.equal(await verificarVersiones(majorRoot), '2.0.0');
  } finally { await fs.rm(majorRoot, { recursive: true, force: true }); }

  const root = await crearFixture();
  try {
    await assert.rejects(aplicarVersion(root, '2.0.0', { ...patchIntent, impact: 'patch' }), /no corresponde/i);
    await aplicarVersion(root, '1.3.0-rc.1', { ...patchIntent, impact: 'minor' });
    await aplicarVersion(root, '1.3.0-rc.2', { ...patchIntent, impact: 'prerelease' });
    await aplicarVersion(root, '1.3.0', { ...patchIntent, impact: 'promotion' });
    assert.equal(await verificarVersiones(root), '1.3.0');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

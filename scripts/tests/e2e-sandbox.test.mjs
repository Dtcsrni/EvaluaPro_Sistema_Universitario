import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  assertFreshE2ESandboxFile,
  createE2ESandbox,
  resolveE2EPorts,
  verifyE2EApiIdentity
} from '../testing/e2e-sandbox.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function makeTempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-e2e-sandbox-test-'));
}

test('crea un namespace de run marcado y mantiene sus destinos bajo TEMP', (t) => {
  const parent = makeTempRoot();
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const baseRoot = path.join(parent, 'runs');
  const sandbox = createE2ESandbox({ baseRoot, allowedRoots: [parent], runId: 'run-test-0001' });

  assert.equal(sandbox.root, path.join(baseRoot, 'run-run-test-0001'));
  assert.deepEqual(JSON.parse(fs.readFileSync(sandbox.markerPath, 'utf8')), {
    schemaVersion: 1,
    runId: 'run-test-0001'
  });
  assert.equal(assertFreshE2ESandboxFile({
    root: sandbox.root,
    runId: sandbox.runId,
    targetPath: path.join(sandbox.root, 'evaluapro.db'),
    fileName: 'evaluapro.db',
    allowedRoots: [parent]
  }), path.join(sandbox.root, 'evaluapro.db'));
});

test('rechaza un scratch root fuera de las raíces temporales antes de crearlo', (t) => {
  const parent = makeTempRoot();
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const allowedRoot = path.join(parent, 'allowed');
  const outsideRoot = path.join(parent, 'outside');
  fs.mkdirSync(allowedRoot);

  assert.throws(() => createE2ESandbox({
    baseRoot: outsideRoot,
    allowedRoots: [allowedRoot],
    runId: 'run-test-0002'
  }), /fuera de las raíces temporales permitidas/);
  assert.equal(fs.existsSync(outsideRoot), false);
});

test('rechaza identidad incorrecta, rutas externas y archivos previos sin borrarlos', (t) => {
  const parent = makeTempRoot();
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const sandbox = createE2ESandbox({
    baseRoot: path.join(parent, 'runs'),
    allowedRoots: [parent],
    runId: 'run-test-0003'
  });
  const externalPath = path.join(parent, 'production.db');
  fs.writeFileSync(externalPath, 'preserve-me');

  assert.throws(() => assertFreshE2ESandboxFile({
    root: sandbox.root,
    runId: 'wrong-run-id',
    targetPath: path.join(sandbox.root, 'evaluapro.db'),
    fileName: 'evaluapro.db',
    allowedRoots: [parent]
  }), /no coincide con el marcador/);
  assert.throws(() => assertFreshE2ESandboxFile({
    root: sandbox.root,
    runId: sandbox.runId,
    targetPath: externalPath,
    fileName: 'evaluapro.db',
    allowedRoots: [parent]
  }), /fuera del sandbox/);

  const existingPath = path.join(sandbox.root, 'evaluapro.db');
  fs.writeFileSync(existingPath, 'preserve-existing-run');
  assert.throws(() => assertFreshE2ESandboxFile({
    root: sandbox.root,
    runId: sandbox.runId,
    targetPath: existingPath,
    fileName: 'evaluapro.db',
    allowedRoots: [parent]
  }), /ya existe/);
  assert.equal(fs.readFileSync(existingPath, 'utf8'), 'preserve-existing-run');
  assert.equal(fs.readFileSync(externalPath, 'utf8'), 'preserve-me');
});

test('asigna puertos aislados y rechaza puertos reservados del runtime local', () => {
  const ports = resolveE2EPorts('run-test-0004');
  assert.equal(new Set(Object.values(ports)).size, 4);
  assert.ok(Object.values(ports).every((port) => port >= 20_000 && port <= 45_002));
  assert.equal(Object.values(ports).some((port) => [4000, 4173, 4174, 4519, 8080].includes(port)), false);

  assert.throws(() => resolveE2EPorts('run-test-0005', {
    docenteApi: 4000,
    docenteWeb: 4173,
    portalApi: 8080,
    alumnoWeb: 4174
  }), /puerto reservado/i);
  assert.throws(() => resolveE2EPorts('run-test-0006', { docenteApi: 43001 }), /deben configurarse juntos/);
});

test('exige una API E2E con identidad coincidente antes de permitir pruebas', async () => {
  const matchingFetch = async (url) => {
    assert.equal(String(url), 'http://127.0.0.1:43000/api/salud/e2e-identity');
    return { ok: true, status: 200, json: async () => ({ e2e: true, runId: 'run-test-0007' }) };
  };
  await assert.doesNotReject(() => verifyE2EApiIdentity({
    baseUrl: 'http://127.0.0.1:43000',
    expectedRunId: 'run-test-0007',
    fetchImpl: matchingFetch
  }));

  await assert.rejects(() => verifyE2EApiIdentity({
    baseUrl: 'http://127.0.0.1:43000',
    expectedRunId: 'run-test-0007',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ e2e: true, runId: 'another-run' }) })
  }), /no coincide con E2E_RUN_ID/);
  await assert.rejects(() => verifyE2EApiIdentity({
    baseUrl: 'http://127.0.0.1:43000',
    expectedRunId: 'run-test-0007',
    fetchImpl: async () => ({ ok: false, status: 404 })
  }), /no confirmó identidad E2E/);
});

test('solo reintenta fallos de conexión y deja fallar de inmediato una API ajena', async () => {
  let calls = 0;
  const payload = await verifyE2EApiIdentity({
    baseUrl: 'http://127.0.0.1:43000',
    expectedRunId: 'run-test-0008',
    attempts: 3,
    delayImpl: async () => {},
    fetchImpl: async () => {
      calls += 1;
      if (calls < 3) throw new Error('connection refused');
      return { ok: true, status: 200, json: async () => ({ e2e: true, runId: 'run-test-0008' }) };
    }
  });
  assert.deepEqual(payload, { e2e: true, runId: 'run-test-0008' });
  assert.equal(calls, 3);

  calls = 0;
  await assert.rejects(() => verifyE2EApiIdentity({
    baseUrl: 'http://127.0.0.1:43000',
    expectedRunId: 'run-test-0008',
    attempts: 3,
    delayImpl: async () => {},
    fetchImpl: async () => {
      calls += 1;
      return { ok: false, status: 404 };
    }
  }), /no confirmó identidad E2E/);
  assert.equal(calls, 1);
});

test('el arranque E2E valida cada SQLite aislada y no borra archivos de una corrida anterior', () => {
  const startup = fs.readFileSync(path.join(rootDir, 'scripts', 'start-docente-native.mjs'), 'utf8');
  const preparaDocente = startup.match(/function prepareE2EDatabase\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
  const preparaPortal = startup.match(/function prepareE2EPortalDatabase\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';

  assert.match(preparaDocente, /assertFreshE2ESandboxFile/);
  assert.match(preparaPortal, /assertFreshE2ESandboxFile/);
  assert.doesNotMatch(preparaDocente, /fs\.rmSync/);
  assert.doesNotMatch(preparaPortal, /fs\.rmSync/);

  const playwright = fs.readFileSync(path.join(rootDir, 'tests', 'gui-responsive', 'playwright.ciclo.config.mjs'), 'utf8');
  assert.match(playwright, /createE2ESandbox/);
  assert.match(playwright, /resolveE2EPorts/);
  assert.match(playwright, /e2e-global-setup\.mjs/);
  assert.match(startup, /process\.env\.DOTENV_CONFIG_PATH = emptyDotenvPath/);
  assert.match(startup, /E2E_JWT_SECRETO/);
  assert.match(startup, /delete process\.env\[key\]/);

  const frontendServer = fs.readFileSync(path.join(rootDir, 'scripts', 'testing', 'start-frontend-e2e-server.mjs'), 'utf8');
  assert.match(frontendServer, /assertE2ESandboxPath/);
  assert.match(frontendServer, /if \(buildRoot\)[\s\S]*?assertE2ESandboxPath/);
});

test('el supervisor E2E aborta ante una SQLite existente y conserva sus bytes', (t) => {
  const parent = makeTempRoot();
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const sandbox = createE2ESandbox({
    baseRoot: path.join(parent, 'runs'),
    allowedRoots: [parent],
    runId: 'run-startup-preserve-01'
  });
  const databasePath = path.join(sandbox.root, 'evaluapro.db');
  const envDir = path.join(sandbox.root, 'frontend-env');
  fs.mkdirSync(envDir);
  fs.writeFileSync(databasePath, 'preexisting-database-must-survive');
  const startup = path.join(rootDir, 'scripts', 'start-docente-native.mjs');
  const result = spawnSync(process.execPath, [startup], {
    cwd: rootDir,
    encoding: 'utf8',
    timeout: 5_000,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      EVALUAPRO_E2E_BUILD: '1',
      E2E_JWT_SECRETO: 'test-only-secret-0123456789-abcdef',
      E2E_RUN_ID: sandbox.runId,
      E2E_SCRATCH_ROOT: sandbox.root,
      E2E_ENV_DIR: envDir,
      E2E_LOGS_DIR: path.join(sandbox.root, 'logs'),
      E2E_DOCENTE_SQLITE_PATH: databasePath,
      E2E_DOCENTE_API_PORT: '34010',
      E2E_DOCENTE_WEB_PORT: '34011',
      E2E_PORTAL_API_PORT: '34012',
      E2E_ALUMNO_WEB_PORT: '34013'
    }
  });

  assert.notEqual(result.status, 0);
  assert.match(`${result.stdout}\n${result.stderr}`, /ya existe/);
  assert.equal(fs.readFileSync(databasePath, 'utf8'), 'preexisting-database-must-survive');
});

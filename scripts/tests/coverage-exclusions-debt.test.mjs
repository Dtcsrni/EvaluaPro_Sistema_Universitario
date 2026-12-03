import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const checkerPath = path.join(repoRoot, 'scripts/testing/check-coverage-exclusions-debt.mjs');

async function createProject(t, {
  exclusions = ['src/main.tsx'],
  activeExclusions = exclusions.map((pattern) => ({
    config: 'apps/frontend/vitest.config.ts',
    pattern,
    owner: '@frontend-core',
    reason: 'Exclusión de contrato del fixture.',
    test: 'apps/frontend/tests/example.test.mjs'
  })),
  entry = {}
} = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-coverage-debt-'));
  const outsidePath = path.resolve(root, '..', `${path.basename(root)}-outside.txt`);
  t.after(async () => {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(outsidePath, { force: true });
  });

  const checkerCopy = path.join(root, 'scripts/testing/check-coverage-exclusions-debt.mjs');
  await fs.mkdir(path.dirname(checkerCopy), { recursive: true });
  await fs.copyFile(checkerPath, checkerCopy);
  await fs.mkdir(path.join(root, 'docs'), { recursive: true });
  await fs.mkdir(path.join(root, 'apps/frontend/tests'), { recursive: true });
  await fs.mkdir(path.join(root, 'apps/frontend/src'), { recursive: true });
  await fs.writeFile(path.join(root, 'apps/frontend/tests/example.test.mjs'), 'test setup marker');
  await fs.writeFile(path.join(root, 'apps/frontend/src/main.tsx'), 'export {};');

  const exclusionLiterals = exclusions.map((pattern) => `'${pattern}'`).join(', ');
  await fs.writeFile(
    path.join(root, 'apps/frontend/vitest.config.ts'),
    `export default { test: { coverage: { exclude: ['**/tests/**', ${exclusionLiterals}] } } };`
  );

  const resolvedEntry = {
    id: 'resolved-fixture',
    file: 'apps/frontend/tests/example.test.mjs',
    pattern: 'test setup marker',
    owner: '@test',
    dueDate: '2020-01-01',
    status: 'resolved',
    reason: 'Fixture de exclusión ya retirada.',
    ...entry
  };
  if (resolvedEntry.file === '@outside') resolvedEntry.file = path.relative(root, outsidePath);
  const registry = {
    version: 2,
    description: 'Fixture de deuda TDD.',
    entries: [resolvedEntry],
    activeExclusions
  };
  await fs.writeFile(path.join(root, 'docs/tdd-exclusions-debt.json'), JSON.stringify(registry));

  return { root, outsidePath, checkerCopy };
}

function runChecker(root, checkerCopy) {
  return spawnSync(process.execPath, [checkerCopy], {
    cwd: root,
    encoding: 'utf8',
    timeout: 5000
  });
}

test('rechaza una exclusión de código activa que no está registrada', async (t) => {
  const { root, checkerCopy } = await createProject(t, { activeExclusions: [] });
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /sin registro activo/i);
});

test('rechaza estados desconocidos en la deuda', async (t) => {
  const { root, checkerCopy } = await createProject(t, { entry: { status: 'permanent' } });
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /estado inválido/i);
});

test('rechaza una exclusión registrada sin prueba existente', async (t) => {
  const { root, checkerCopy } = await createProject(t, {
    activeExclusions: [{
      config: 'apps/frontend/vitest.config.ts',
      pattern: 'src/main.tsx',
      owner: '@frontend-core',
      reason: 'La configuración conserva una cobertura parcial.',
      test: 'apps/frontend/tests/missing.test.mjs'
    }]
  });
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Prueba no encontrada/);
});

test('rechaza una entrada activa que ya no existe en Vitest', async (t) => {
  const { root, checkerCopy } = await createProject(t, {
    exclusions: [],
    activeExclusions: [{
      config: 'apps/frontend/vitest.config.ts',
      pattern: 'src/main.tsx',
      owner: '@frontend-core',
      reason: 'Registro temporal para probar detección de filas obsoletas.',
      test: 'apps/frontend/tests/example.test.mjs'
    }]
  });
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /obsolet[oa]/i);
});

test('rechaza rutas de deuda que salen del repositorio', async (t) => {
  const { root, outsidePath, checkerCopy } = await createProject(t, {
    entry: { file: '@outside', pattern: 'outside marker' }
  });
  await fs.writeFile(outsidePath, 'outside marker');
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /fuera del repositorio/i);
});

test('rechaza deuda temporal vencida y fechas calendario inválidas', async (t) => {
  const { root, checkerCopy } = await createProject(t, {
    entry: { status: 'temporary', dueDate: '2000-01-01' }
  });
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Deuda vencida/);

  const registryPath = path.join(root, 'docs/tdd-exclusions-debt.json');
  const registry = JSON.parse(await fs.readFile(registryPath, 'utf8'));
  registry.entries[0].dueDate = '2026-02-30';
  await fs.writeFile(registryPath, JSON.stringify(registry));
  const invalidDateResult = runChecker(root, checkerCopy);

  assert.notEqual(invalidDateResult.status, 0);
  assert.match(invalidDateResult.stderr, /dueDate inválida/);
});

test('rechaza IDs duplicados en el registro histórico', async (t) => {
  const { root, checkerCopy } = await createProject(t);
  const registryPath = path.join(root, 'docs/tdd-exclusions-debt.json');
  const registry = JSON.parse(await fs.readFile(registryPath, 'utf8'));
  registry.entries.push({ ...registry.entries[0] });
  await fs.writeFile(registryPath, JSON.stringify(registry));
  const result = runChecker(root, checkerCopy);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ID de deuda duplicado/);
});

test('acepta exclusión justificada, exclusiones base y deuda resuelta vencida', async (t) => {
  const { root, checkerCopy } = await createProject(t);
  const result = runChecker(root, checkerCopy);

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /OK/);
});

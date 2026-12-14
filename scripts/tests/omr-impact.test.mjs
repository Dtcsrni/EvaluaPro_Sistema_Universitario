import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { extendedTests, planOmr, selectBatches, significantDiff, significantFiles, isOmrTest } from '../testing/omr-impact.mjs';
import { buildCoveragePlan } from '../testing/run-backend-coverage-batches.mjs';

const src = 'apps/backend/src/modulos/modulo_escaneo_omr/';
test('instalador, documentación, pruebas, frontend y backend ajeno no ejecutan OMR', () => {
  const plan = planOmr(['scripts/signing/manifest-key.mjs', 'package.json', src + 'README.md',
    'apps/frontend/src/Omr.tsx', 'apps/backend/tests/omr.test.ts', 'apps/backend/src/app.ts']);
  assert.deepEqual(plan.tests, []);
  assert.equal(plan.extended, false);
  const batches = selectBatches(buildCoveragePlan().batches, plan);
  assert.ok(batches.length > 0);
  for (const batch of batches) {
    assert.ok(batch.args.some(arg => arg.startsWith('tests/')), 'nunca iniciar vitest sin filtros');
    assert.ok(!batch.args.some(isOmrTest));
  }
});
test('cambios triviales no activan el motor y las eliminaciones sí cuentan', () => {
  assert.equal(significantDiff('--- a/file\n+++ b/file\n@@ -1 +1 @@\n-// antes\n+// ahora\n+ '), false);
  assert.equal(significantDiff('-return false;'), true);
});
test('cada módulo selecciona pruebas existentes sin expandir a baterías ajenas', () => {
  for (const [file, expected] of [
    ['archivoTemporalOmr', 'archivoTemporalOmr'], ['etapaQr', 'omr.recuperarQrIngesta'],
    ['ocrPieOmr', 'omr.ocrPie'], ['etapaScoring', 'omr.etapaScoring.fallback'],
    ['controladorJobsOmr', 'omr.jobs.policy'], ['ajusteFiducialesLocal', 'omr.fiduciales.local'],
    ['exportadorDatasetOmr', 'omrDatasetExport'], ['omrCore', 'omr.core.decision']
  ]) {
    const plan = planOmr([src + file + '.ts']);
    assert.ok(plan.tests.includes('tests/' + expected + '.test.ts'), file);
    assert.ok(plan.tests.length <= 5);
    assert.ok(plan.tests.every(t => existsSync('apps/backend/' + t)), file);
    assert.ok(!plan.tests.some(t => /omr\.test\.ts$|tv4\.synthetic|omrJobsWorkflow/.test(t)));
  }
});
test('una solicitud extendida no puede ejecutar otra familia ni un lote sin impacto', () => {
  const plan = planOmr([src + 'controladorJobsOmr.ts']);
  assert.deepEqual(extendedTests(plan, 'jobs'), ['tests/integracion/omrJobsWorkflow.test.ts']);
  assert.throws(() => extendedTests(plan, 'motor'), /no justificada/);
  assert.throws(() => extendedTests(planOmr([]), 'jobs'), /no justificada/);
});

test('solo el núcleo óptico activa validación extendida y las rutas se deduplican', () => {
  assert.equal(planOmr([src + 'archivoTemporalOmr.ts']).extended, false);
  assert.equal(planOmr([src + 'etapaDeteccion.ts']).extended, true);
  const qr = src + 'etapaQr.ts';
  assert.deepEqual(planOmr([qr, qr]), planOmr([qr]));
});

test('Git distingue comentarios, código nuevo, índice y cambios confirmados', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'xadiva-impact-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  const commit = () => git('-c', 'user.name=QA', '-c', 'user.email=qa@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', 'fixture');
  commit();
  const base = git('rev-parse', 'HEAD');
  mkdirSync(join(cwd, src), { recursive: true });
  const file = src + 'etapaQr.ts';
  const changed = (head = '') => significantFiles([file], base, head, cwd);
  writeFileSync(join(cwd, file), '// comentario\n');
  assert.deepEqual(changed(), []);
  writeFileSync(join(cwd, file), 'export const qr = true;\n');
  assert.deepEqual(changed(), [file]);
  git('add', file);
  assert.deepEqual(changed(), [file]);
  commit();
  assert.deepEqual(changed('HEAD'), [file]);
});

test('npm test excluye todo OMR fuera del módulo', async () => {
  const { excludedOmrTests } = await import('../testing/run-backend-test-batches.mjs');
  const excludes = excludedOmrTests(planOmr([]));
  assert.ok(excludes.includes('tests/omr.test.ts'));
  const qr = excludedOmrTests(planOmr([src + 'etapaQr.ts']));
  assert.ok(!qr.includes('tests/omr.recuperarQrIngesta.test.ts'));
  assert.ok(qr.includes('tests/omr.test.ts'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoveragePlan,
  buildDifferentialCoveragePlan
} from '../testing/run-backend-coverage-batches.mjs';

test('la cobertura diferencial de la política de autocalificación OMR selecciona sus pruebas y mide solo archivos cambiados', () => {
  const sourceFiles = [
    'apps/backend/src/modulos/modulo_escaneo_omr/politicaAutoCalificacionOmr.ts',
    'apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts'
  ];
  const plan = buildDifferentialCoveragePlan('HEAD^', sourceFiles);

  assert.equal(plan.mode, 'diferencial enfocado');
  assert.deepEqual(plan.args.slice(0, 6), [
    'vitest',
    'run',
    '--coverage',
    'tests/omr.politicaAutoCalificacion.test.ts',
    'tests/calificacion.omr.local.test.ts',
    'tests/omr.tv4.synthetic.metrics.test.ts'
  ]);
  assert.ok(plan.args.includes('tests/omr.etapaScoring.fallback.test.ts'));
  assert.ok(plan.args.includes('tests/integracion/evaluaciones.modulo.test.ts'));
  assert.ok(plan.args.includes('--coverage.include=src/modulos/modulo_escaneo_omr/politicaAutoCalificacionOmr.ts'));
  assert.ok(plan.args.includes('--coverage.include=src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts'));
  assert.ok(!plan.args.some((arg) => arg.startsWith('--changed=')), 'evita expandir la cobertura a todo el grafo de imports');
});

test('suites OMR costosas en cobertura corren aisladas con plazo suficiente', () => {
  const batches = buildCoveragePlan().batches;
  const expectedTimeouts = new Map([
    ['tests/omr.test.ts', 12 * 60 * 1000],
    ['tests/omr.geometry.reference.test.ts', 5 * 60 * 1000],
    ['tests/omr.tv4.synthetic.metrics.test.ts', 12 * 60 * 1000]
  ]);

  for (const [file, timeoutMs] of expectedTimeouts) {
    const batch = batches.find(({ args }) => args.includes(file));
    assert.ok(batch, `falta el lote de cobertura para ${file}`);
    assert.equal(batch.exclusive, true, `${file} debe esperar a que terminen los workers paralelos`);
    assert.equal(batch.timeoutMs, timeoutMs, `${file} debe conservar un timeout con margen medido`);
  }
});

test('omrJobsWorkflow publica progreso por caso y conserva el artefacto blob de cobertura', () => {
  const batch = buildCoveragePlan().batches.find(({ args }) => args.includes('tests/integracion/omrJobsWorkflow.test.ts'));

  assert.ok(batch, 'falta el lote de cobertura de omrJobsWorkflow');
  assert.equal(batch.exclusive, true, 'la suite OMR debe seguir ejecutándose aislada');
  assert.equal(batch.timeoutMs, 35 * 60 * 1000, 'se conserva el límite existente sin ampliarlo');
  assert.ok(batch.args.includes('--reporter=verbose'), 'cada caso debe reportarse al completarse');
  assert.ok(batch.args.includes('--reporter=blob'), 'se conserva el artefacto para merge de cobertura');
  assert.ok(!batch.args.includes('--reporter=default'), 'evita duplicar reportes de suite');
});

test('plantillas CRUD y preview corren aisladas sin ampliar el timeout de sus pruebas', () => {
  const batches = buildCoveragePlan().batches;
  const file = 'tests/integracion/plantillasCrudYPreview.test.ts';
  const matches = batches.filter(({ args }) => args.includes(file));

  assert.equal(matches.length, 1, `${file} debe conservarse una sola vez en cobertura`);
  assert.equal(matches[0].exclusive, true, `${file} debe correr cuando hayan drenado los otros lotes`);
  assert.ok(matches[0].args.includes('--maxWorkers=1'), `${file} debe ejecutarse con un worker`);
  assert.equal(matches[0].timeoutMs, undefined, 'el límite general del lote debe mantenerse');
});

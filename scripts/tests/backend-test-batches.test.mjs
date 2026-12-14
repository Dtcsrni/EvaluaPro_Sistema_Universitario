/**
 * backend-test-batches.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildBackendTestSelection, buildChangedTestArgs, collectBackendChangedFiles, resolveBatchConcurrency, runBatches, toTestArgs } from '../testing/run-backend-test-batches.mjs';
import {
  buildCoveragePlan,
  buildFocusedTestArgsForFiles,
  buildDifferentialCoveragePlan,
  formatProgressHeartbeat,
  getDefaultBatchConcurrency as getCoverageDefaultConcurrency,
  resolveBatchConcurrency as resolveCoverageConcurrency,
  runBatches as runCoverageBatches
} from '../testing/run-backend-coverage-batches.mjs';

test('todos los resúmenes del runner conservan la identidad capturada antes de ejecutar pruebas', () => {
  const source = readFileSync(new URL('../testing/run-backend-coverage-batches.mjs', import.meta.url), 'utf8');
  const summaryWrites = source.match(/JSON\.stringify\(\{\s*startedAt,\s*sourceIdentity,/gu) ?? [];

  assert.match(source, /async function requireSourceIdentity\(startedAt, startedAtMs\)/);
  assert.match(source, /const sourceIdentity = await requireSourceIdentity\(startedAt, startedAtMs\)/);
  assert.match(source, /const sourceIdentity = await captureSourceTreeIdentity\(rootDir\)/);
  assert.match(source, /if \(sourceIdentity\.available\) return sourceIdentity/);
  assert.equal(summaryWrites.length, 4, 'las rutas full, differential, skip y failure deben persistir la identidad');
});

test('backend test batches valida concurrencia acotada para runners reproducibles', () => {
  assert.equal(resolveBatchConcurrency(undefined), 2);
  assert.equal(resolveBatchConcurrency('1'), 1);
  assert.equal(resolveBatchConcurrency('4'), 4);
  assert.throws(() => resolveBatchConcurrency('0'), /entero entre 1 y 4/);
  assert.throws(() => resolveBatchConcurrency('5'), /entero entre 1 y 4/);
  assert.throws(() => resolveBatchConcurrency('auto'), /entero entre 1 y 4/);
});

test('selección local incluye cambios de commits, índice, worktree y archivos nuevos', () => {
  const outputs = ['apps/backend/src/a.ts\0', 'apps/backend/tests/b.test.ts\0', 'apps/backend/src/c.ts\0', 'apps/backend/tests/new.test.ts\0'];
  const calls = [];
  const result = collectBackendChangedFiles('origin/main', (args) => {
    calls.push(args);
    return { status: 0, stdout: outputs.shift() };
  });
  assert.equal(calls.length, 4);
  assert.deepEqual(result, { resolved: true, files: ['apps/backend/src/a.ts', 'apps/backend/tests/b.test.ts', 'apps/backend/src/c.ts', 'apps/backend/tests/new.test.ts'] });
});

test('selección local no oculta fallos de Git', () => {
  const result = collectBackendChangedFiles('origin/main', () => ({ status: 1, stdout: '' }));
  assert.equal(result.resolved, false);
  assert.equal(buildBackendTestSelection(result.files, result.resolved).mode, 'full');
});

test('coverage batches permite concurrencia acotada y predeterminada reproducible', async () => {
  assert.equal(getCoverageDefaultConcurrency({ totalMemoryBytes: 16 * 1024 ** 3, logicalCpus: 8 }), 3);
  assert.equal(getCoverageDefaultConcurrency({ totalMemoryBytes: 8 * 1024 ** 3, logicalCpus: 8 }), 2);
  assert.equal(getCoverageDefaultConcurrency({ totalMemoryBytes: 16 * 1024 ** 3, logicalCpus: 2 }), 2);
  assert.equal(resolveCoverageConcurrency(undefined), getCoverageDefaultConcurrency({
    totalMemoryBytes: os.totalmem(),
    logicalCpus: os.availableParallelism?.() ?? os.cpus().length
  }));
  assert.equal(resolveCoverageConcurrency('1'), 1);
  assert.equal(resolveCoverageConcurrency('4'), 4);
  assert.throws(() => resolveCoverageConcurrency('0'), /entero entre 1 y 4/);
  assert.throws(() => resolveCoverageConcurrency('5'), /entero entre 1 y 4/);
  assert.throws(() => resolveCoverageConcurrency('auto'), /entero entre 1 y 4/);
  await assert.rejects(runCoverageBatches([], 0), /entero entre 1 y 4/);
});

test('coverage heartbeat informa tiempo y tamaño sin filtrar contenido del log', () => {
  const message = formatProgressHeartbeat('backend-integracion-omr 1/1', 91_999, 4096);
  assert.equal(message, '[backend-coverage] activo backend-integracion-omr 1/1: 91s, log=4096 bytes');
  assert.doesNotMatch(message, /token|secret|respuesta|calificación/i);
});

test('coverage batches repone dinámicamente el worker libre y registra duraciones', async () => {
  const started = [];
  const beforeSlowCompletes = [];
  let slowFinished = false;
  const batches = ['slow', 'short-a', 'short-b', 'short-c'].map((name) => ({ name }));
  const result = await runCoverageBatches(batches, 2, async ({ name }) => {
    started.push(name);
    if (name !== 'slow' && !slowFinished) beforeSlowCompletes.push(name);
    await delay(name === 'slow' ? 30 : 2);
    if (name === 'slow') slowFinished = true;
    return 0;
  });

  assert.equal(result.exitCode, 0);
  assert.deepEqual(started.slice(0, 2), ['slow', 'short-a']);
  assert.deepEqual(beforeSlowCompletes, ['short-a', 'short-b', 'short-c']);
  assert.equal(started.length, 4);
  assert.deepEqual(result.results.map(({ name }) => name), ['slow', 'short-a', 'short-b', 'short-c']);
  assert.ok(result.results.every(({ durationMs }) => durationMs >= 0));
});

test('coverage batches deja de asignar lotes nuevos tras un fallo', async () => {
  const started = [];
  const result = await runCoverageBatches(
    ['failure', 'in-flight', 'not-started'].map((name) => ({ name })),
    2,
    async ({ name }) => {
      started.push(name);
      await delay(name === 'failure' ? 1 : 10);
      return name === 'failure' ? 9 : 0;
    }
  );

  assert.equal(result.exitCode, 9);
  assert.deepEqual(started, ['failure', 'in-flight']);
  assert.equal(result.results.length, 2);
});

test('backend test batches procesa en paralelo con el límite indicado y para despachos al fallar', async () => {
  let active = 0;
  let peak = 0;
  const started = [];
  const batches = ['a', 'b', 'c', 'd', 'e'].map((name) => ({ name }));
  const code = await runBatches(batches, 2, async ({ name }) => {
    started.push(name);
    active += 1;
    peak = Math.max(peak, active);
    await delay(name === 'b' ? 10 : 0);
    active -= 1;
    return name === 'a' ? 7 : 0;
  });

  assert.equal(code, 7);
  assert.equal(peak, 2);
  assert.equal(started.length, 2);
});

test('backend test batches drena workers antes de ejecutar lotes exclusivos', async () => {
  let active = 0;
  const overlaps = [];
  const starts = [];
  const batches = [{ name: 'a' }, { name: 'exclusive', exclusive: true }, { name: 'b' }, { name: 'exclusive-2', exclusive: true }];
  const code = await runBatches(batches, 2, async (batch) => {
    starts.push(batch.name);
    if (batch.exclusive && active !== 0) overlaps.push(batch.name);
    active += 1;
    await delay(5);
    active -= 1;
    return 0;
  });
  assert.equal(code, 0);
  assert.deepEqual(overlaps, []);
  assert.deepEqual(starts, ['a', 'b', 'exclusive', 'exclusive-2']);
});

test('backend test batches detiene exclusivos posteriores tras un fallo', async () => {
  const starts = [];
  const code = await runBatches([{ name: 'a', exclusive: true }, { name: 'b', exclusive: true }], 2, async ({ name }) => {
    starts.push(name);
    return 7;
  });
  assert.equal(code, 7);
  assert.deepEqual(starts, ['a']);
});

test('backend test batches conserva filtros y elimina flags de coverage', () => {
  const args = toTestArgs({
    name: 'backend-root',
    args: [
      'vitest',
      'run',
      '--coverage',
      '--exclude',
      'tests/integracion/**',
      '--reporter=blob',
      '--outputFile.blob=.vitest-reports/backend-coverage-batches/backend-root.blob.json',
      '--fsModuleCachePath=.vitest-reports/backend-coverage-batches-run-1/module-cache/backend-root',
      '--coverage.thresholds.lines=0',
      'tests/unitario.test.ts'
    ]
  });

  assert.deepEqual(args, [
    'run',
    '--exclude',
    'tests/integracion/**',
    '--fsModuleCachePath=.vitest-reports/backend-coverage-batches-run-1/module-cache/backend-root',
    'tests/unitario.test.ts',
    '--pool=forks',
    '--reporter=default'
  ]);
});

test('backend test batches aisla la caché filesystem por ejecución, lote y namespace', () => {
  const backendPlan = buildCoveragePlan({ cacheNamespace: 'backend-tests', cacheRunId: 'backend-run-one' });
  const coveragePlan = buildCoveragePlan({ cacheRunId: 'coverage-run-one' });
  const backendCachePaths = backendPlan.batches.map(({ args, name }) => {
    const value = args.find((arg) => arg.startsWith('--fsModuleCachePath='));
    assert.ok(value, `falta caché filesystem para ${name}`);
    const cachePath = path.resolve(value.slice('--fsModuleCachePath='.length));
    assert.equal(path.basename(cachePath), name);
    const cacheRoot = path.resolve('apps/backend/.vitest-cache/evaluapro');
    const relative = path.relative(cacheRoot, cachePath);
    assert.ok(!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`));
    assert.deepEqual(relative.split(path.sep).slice(0, 2), ['backend-tests', 'backend-run-one']);
    return cachePath;
  });
  const coverageCachePath = path.resolve(coveragePlan.batches[0].args.find((arg) => arg.startsWith('--fsModuleCachePath=')).slice('--fsModuleCachePath='.length));
  const anotherBackendRun = buildCoveragePlan({ cacheNamespace: 'backend-tests' });
  const anotherBackendCachePath = path.resolve(anotherBackendRun.batches[0].args.find((arg) => arg.startsWith('--fsModuleCachePath=')).slice('--fsModuleCachePath='.length));

  assert.equal(new Set(backendCachePaths).size, backendPlan.batches.length);
  assert.ok(backendCachePaths.every((cachePath) => !cachePath.includes(`${path.sep}node_modules${path.sep}`)));
  assert.notEqual(backendCachePaths[0], coverageCachePath, 'los dos runners nunca deben compartir caché');
  assert.notEqual(backendCachePaths[0], anotherBackendCachePath, 'dos ejecuciones normales concurrentes nunca deben compartir caché');
  assert.ok(toTestArgs(backendPlan.batches[0]).some((arg) => arg.startsWith('--fsModuleCachePath=')));
});

test('backend test batches conserva progreso verbose solicitado por un lote largo', () => {
  const args = toTestArgs({
    name: 'backend-root-pdf-layout',
    args: [
      'vitest',
      'run',
      '--coverage',
      'tests/pdf.layout.visual.guard.test.ts',
      '--reporter=verbose',
      '--reporter=blob',
      '--outputFile.blob=.vitest-reports/backend-coverage-batches/backend-root-pdf-layout.blob.json'
    ]
  });

  assert.deepEqual(args, [
    'run',
    'tests/pdf.layout.visual.guard.test.ts',
    '--pool=forks',
    '--reporter=verbose'
  ]);
});

test('backend test batches aísla sincronización E2E en forks sobre Windows', () => {
  const args = toTestArgs({
    name: 'backend-sync',
    args: [
      'vitest',
      'run',
      'tests/sincronizacion.dos-equipos.e2e.test.ts',
      '--pool=threads',
      '--reporter=blob'
    ]
  });

  assert.deepEqual(args, [
    'run',
    'tests/sincronizacion.dos-equipos.e2e.test.ts',
    '--pool=forks',
    '--reporter=default'
  ]);
});

test('backend changed test selection validates the ref and avoids coverage instrumentation', () => {
  assert.deepEqual(buildChangedTestArgs('origin/main'), ['run', '--changed=origin/main', '--pool=forks', '--reporter=default']);
  assert.deepEqual(buildChangedTestArgs('0123456789abcdef'), ['run', '--changed=0123456789abcdef', '--pool=forks', '--reporter=default']);
  assert.throws(() => buildChangedTestArgs('--inject'), /referencia Git válida/);
  assert.throws(() => buildChangedTestArgs('origin/../main'), /referencia Git válida/);
});

test('backend focused test selection avoids broad import-graph fan-out', () => {
  const args = buildFocusedTestArgsForFiles([
    'apps/backend/src/app.ts',
    'apps/backend/src/configuracion.ts',
    'apps/backend/src/modulos/modulo_banco_preguntas/sanitizarContenidoRico.ts',
    'apps/backend/src/modulos/modulo_escaneo_omr/archivoTemporalOmr.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/infra/pdfKitRenderer.ts'
  ], [
    'apps/backend/tests/app.cors.test.ts',
    'apps/backend/tests/configuracion.produccion.test.ts',
    'apps/backend/tests/sanitizarContenidoRico.test.ts',
    'apps/backend/tests/archivoTemporalOmr.test.ts',
    'apps/backend/tests/pdfKitRenderer.security.test.ts'
  ]);

  assert.equal(args[0], 'run');
  assert.equal(args.includes('--coverage'), false);
  assert.equal(args.filter((arg) => arg.endsWith('.test.ts')).length, 9);
  assert.equal(args.includes('tests/app.cors.test.ts'), true);
  assert.equal(args.includes('tests/archivoTemporalOmr.test.ts'), true);
  assert.equal(args.includes('tests/integracion/omrJobsWorkflow.test.ts'), false);
  assert.equal(args.includes('tests/pdfKitRenderer.security.test.ts'), true);
  assert.equal(args.includes('tests/pdf.canonico.test.ts'), true);
  assert.equal(args.includes('tests/pdf.paridad.test.ts'), true);
  assert.equal(args.includes('tests/pdf.layout.visual.guard.test.ts'), true);
  assert.deepEqual(buildFocusedTestArgsForFiles(['apps/backend/src/no-exact-profile.ts'], []), null);
  assert.deepEqual(buildFocusedTestArgsForFiles([], ['apps/backend/tests/app.cors.test.ts']), [
    'run', 'tests/app.cors.test.ts', '--pool=forks', '--reporter=default'
  ]);
});

test('backend test selection runs only profiled tests and falls back safely', () => {
  const focused = buildBackendTestSelection([
    'apps/backend/src/configuracion.ts',
    'apps/backend/tests/configuracion.produccion.test.ts'
  ]);
  assert.equal(focused.mode, 'focused');
  assert.equal(focused.args.filter((arg) => arg === 'tests/configuracion.produccion.test.ts').length, 1);

  assert.deepEqual(buildBackendTestSelection(['docs/PRUEBAS.md']), { mode: 'skip', args: null });
  assert.deepEqual(buildBackendTestSelection(['apps/backend/src/nuevo-modulo.ts']), { mode: 'related', args: null });
  assert.deepEqual(buildBackendTestSelection([], false), { mode: 'full', args: null });
});

test('el cambio del lector XLSX selecciona su contrato focal en pruebas y cobertura', () => {
  const source = 'apps/backend/src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.ts';
  const testFile = 'apps/backend/tests/analiticas.xlsx.plantilla.test.ts';
  const selection = buildBackendTestSelection([source, testFile]);
  assert.equal(selection.mode, 'focused');
  assert.ok(selection.args.includes('tests/analiticas.xlsx.plantilla.test.ts'));
  assert.equal(selection.args.filter((arg) => arg.endsWith('.test.ts')).length, 1);

  const coverage = buildDifferentialCoveragePlan('HEAD', [source]);
  assert.equal(coverage.mode, 'diferencial enfocado');
  assert.ok(coverage.args.includes('tests/analiticas.xlsx.plantilla.test.ts'));
  assert.ok(coverage.args.includes('--coverage.include=src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.ts'));
  assert.equal(coverage.args.some((arg) => arg.startsWith('--changed=')), false);
});

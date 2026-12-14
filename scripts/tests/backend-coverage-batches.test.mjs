import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  buildCoveragePlan,
  buildDifferentialCoveragePlan,
  createSafeVitestProgressForwarder,
  resolveChangedSourceFiles
} from '../testing/run-backend-coverage-batches.mjs';

test('el progreso verbose transmite solo eventos sanitizados y conserva chunks completos en log', () => {
  const log = [];
  const progress = [];
  const forwarder = createSafeVitestProgressForwarder({
    writeLog: (chunk) => log.push(Buffer.from(chunk)),
    writeProgress: (line) => progress.push(line)
  });
  const first = Buffer.from('\u001b[32m     ✓ tests/suite.test.ts > caso con dato sensible 123ms\u001b[0m\n      × caso fallido con detalle secreto 8ms\n');
  const splitA = Buffer.from('     ✓ otro caso 4');
  const splitB = Buffer.from('2ms\n');

  forwarder.write('stdout', first);
  forwarder.write('stderr', splitA);
  forwarder.write('stderr', splitB);
  forwarder.end();

  assert.deepEqual(Buffer.concat(log), Buffer.concat([first, splitA, splitB]));
  assert.deepEqual(progress, [
    '[backend-coverage] caso 1 aprobado (123 ms)',
    '[backend-coverage] caso 2 fallido (8 ms)',
    '[backend-coverage] caso 3 aprobado (42 ms)'
  ]);
  assert.ok(progress.every((line) => !/dato sensible|detalle secreto|suite\.test\.ts/.test(line)));
});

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
    'tests/omr.etapaScoring.fallback.test.ts'
  ]);
  assert.ok(!plan.args.includes('tests/omr.tv4.synthetic.metrics.test.ts'));
  assert.ok(plan.args.includes('tests/omr.etapaScoring.fallback.test.ts'));
  assert.ok(plan.args.includes('tests/integracion/evaluaciones.modulo.test.ts'));
  assert.ok(plan.args.includes('--coverage.include=src/modulos/modulo_escaneo_omr/politicaAutoCalificacionOmr.ts'));
  assert.ok(plan.args.includes('--coverage.include=src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts'));
  assert.ok(!plan.args.some((arg) => arg.startsWith('--changed=')), 'evita expandir la cobertura a todo el grafo de imports');
});

test('la selección diferencial de cobertura incluye índice, worktree y fuentes nuevas', async () => {
  const outputs = [
    'apps/backend/src/committed.ts\0',
    'apps/backend/src/staged.ts\0',
    'apps/backend/src/working.ts\0apps/backend/src/committed.ts\0',
    'apps/backend/src/new.ts\0'
  ];
  const calls = [];
  const result = await resolveChangedSourceFiles('HEAD', async (args) => {
    calls.push(args);
    return { stdout: outputs.shift() };
  });

  assert.equal(result.resolved, true);
  assert.deepEqual(result.files, [
    'apps/backend/src/committed.ts',
    'apps/backend/src/staged.ts',
    'apps/backend/src/working.ts',
    'apps/backend/src/new.ts'
  ]);
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.map(([command, ...args]) => [command, ...args.slice(0, 3)]), [
    ['diff', '--name-only', '-z', 'HEAD...HEAD'],
    ['diff', '--cached', '--name-only', '-z'],
    ['diff', '--name-only', '-z', '--'],
    ['ls-files', '--others', '--exclude-standard', '-z']
  ]);
});

test('si Git no resuelve los cambios, cobertura exige fallback completo', async () => {
  const result = await resolveChangedSourceFiles('HEAD', async () => {
    throw new Error('Git no disponible');
  });
  assert.deepEqual(result, { resolved: false, files: [] });

  const plan = buildDifferentialCoveragePlan('HEAD', result.files, { resolved: result.resolved });
  assert.deepEqual(plan, { mode: 'full-fallback', args: null, skipReason: null });

  const unknownProfile = buildDifferentialCoveragePlan('HEAD', ['apps/backend/src/no-exact-profile.ts']);
  assert.deepEqual(unknownProfile, { mode: 'full-fallback', args: null, skipReason: null });
});

test('una referencia base que parece una opción de Git no omite cobertura', async () => {
  const result = await resolveChangedSourceFiles('--all', async () => {
    throw new Error('no debe invocar Git con opciones no confiables');
  });
  assert.deepEqual(result, { resolved: false, files: [] });
  assert.deepEqual(buildDifferentialCoveragePlan('--all', result.files, { resolved: result.resolved }), {
    mode: 'full-fallback', args: null, skipReason: null
  });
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

test('el lote PDF visual publica progreso por caso y conserva aislamiento y blob', () => {
  const batch = buildCoveragePlan().batches.find(({ args }) => args.includes('tests/pdf.layout.visual.guard.test.ts'));

  assert.ok(batch, 'falta el lote de geometría PDF visual');
  assert.equal(batch.exclusive, true, 'la suite PDF debe seguir ejecutándose aislada');
  assert.equal(batch.timeoutMs, 2_100_000, 'se conserva el timeout vigente');
  assert.ok(batch.args.includes('--maxWorkers=1'), 'la suite PDF debe conservar un worker');
  assert.ok(batch.args.includes('--reporter=verbose'), 'cada caso PDF debe reportarse al concluir');
  assert.ok(batch.args.includes('--reporter=blob'), 'se conserva el artefacto para merge de cobertura');
  assert.ok(!batch.args.includes('--reporter=default'), 'evita duplicar reportes de suite');
});

test('cada ejecución de coverage aísla sus blobs y fusiona solo su propio directorio', () => {
  const plan = buildCoveragePlan();
  const blobPaths = plan.batches.map(({ args, name }) => {
    const value = args.find((arg) => arg.startsWith('--outputFile.blob='));
    assert.ok(value, `falta blob para ${name}`);
    return value.slice('--outputFile.blob='.length);
  });
  const mergeValue = plan.merge.args.find((arg) => arg.startsWith('--merge-reports='));
  assert.ok(mergeValue, 'falta directorio de merge');
  const mergePath = mergeValue.slice('--merge-reports='.length);
  const blobDirectories = new Set(blobPaths.map((file) => path.resolve(path.dirname(file))));

  assert.equal(blobDirectories.size, 1, 'todos los lotes deben escribir en un solo directorio del run');
  const blobDirectory = [...blobDirectories][0];
  assert.equal(blobDirectory, path.resolve(mergePath), 'el merge debe leer el directorio de blobs del run actual');
  assert.equal(path.basename(blobDirectory), 'blobs');
  assert.equal(
    path.dirname(path.dirname(blobDirectory)),
    path.resolve('apps/backend/.vitest-reports'),
    'los blobs deben quedar dentro del directorio aislado del run'
  );
  assert.notEqual(blobDirectory, path.resolve('.vitest-reports/backend-coverage-batches'));
});

test('cada lote de Vitest aísla su caché filesystem por ejecución y namespace de runner', () => {
  const plan = buildCoveragePlan({ cacheRunId: 'coverage-run-one' });
  const cachePaths = plan.batches.map(({ args, name }) => {
    const value = args.find((arg) => arg.startsWith('--fsModuleCachePath='));
    assert.ok(value, `falta caché de módulos aislada para ${name}`);
    const cachePath = path.resolve(value.slice('--fsModuleCachePath='.length));
    assert.equal(path.basename(cachePath), name, `${name} debe tener su propio subdirectorio`);
    const cacheRoot = path.resolve('apps/backend/.vitest-cache/evaluapro');
    const relative = path.relative(cacheRoot, cachePath);
    assert.ok(!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`));
    assert.equal(cachePath.includes(`${path.sep}node_modules${path.sep}`), false,
      'la caché backend no debe atravesar el junction node_modules');
    assert.deepEqual(relative.split(path.sep).slice(0, 2), ['backend-coverage', 'coverage-run-one']);
    return cachePath;
  });

  assert.equal(new Set(cachePaths).size, plan.batches.length, 'ningún proceso debe compartir la caché filesystem de otro lote');
  const nextRun = buildCoveragePlan({ cacheRunId: 'coverage-run-two' });
  assert.notEqual(
    cachePaths[0],
    path.resolve(nextRun.batches[0].args.find((arg) => arg.startsWith('--fsModuleCachePath=')).slice('--fsModuleCachePath='.length)),
    'ejecuciones simultáneas no deben compartir su caché aunque usen el mismo lote'
  );
  assert.throws(() => buildCoveragePlan({ cacheNamespace: '../escape' }), /cacheNamespace/);
  assert.throws(() => buildCoveragePlan({ cacheRunId: '../escape' }), /cacheRunId/);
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

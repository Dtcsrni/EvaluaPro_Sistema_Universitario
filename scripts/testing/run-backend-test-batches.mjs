#!/usr/bin/env node
import { readdirSync } from 'node:fs';
import { extendedTests, isOmrTest, planOmr, selectBatches, significantFiles } from './omr-impact.mjs';
/**
 * run-backend-test-batches
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * run-backend-test-batches
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * run-backend-test-batches
 *
 * Responsabilidad: Ejecutar la suite backend por lotes para evitar crashes de
 * workers en Windows sin reducir la seleccion de pruebas.
 * Limites: No cambia assertions ni filtros funcionales; solo particiona la ejecucion.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildCoveragePlan, buildFocusedTestArgsForFiles } from './run-backend-coverage-batches.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');
const backendDir = path.join(rootDir, 'apps', 'backend');
const vitestEntry = path.join(rootDir, 'node_modules', 'vitest', 'vitest.mjs');
const defaultBatchConcurrency = 2;
const maximumBatchConcurrency = 4;

function resolveBatchConcurrency(value, fallback = defaultBatchConcurrency) {
  if (value == null || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximumBatchConcurrency) {
    throw new RangeError(`BACKEND_TEST_BATCH_CONCURRENCY debe ser un entero entre 1 y ${maximumBatchConcurrency}`);
  }
  return parsed;
}

const batchConcurrency = resolveBatchConcurrency(process.env.BACKEND_TEST_BATCH_CONCURRENCY);

function toTestArgs(batch) {
  const args = Array.isArray(batch?.args) ? batch.args : [];
  const reporter = args.includes('--reporter=verbose') ? 'verbose' : 'default';
  const filters = [];
  for (const arg of args.slice(2)) {
    if (String(arg).startsWith('--coverage')) continue;
    if (String(arg).startsWith('--pool=')) continue;
    if (String(arg).startsWith('--reporter=')) continue;
    if (String(arg).startsWith('--outputFile.')) continue;
    filters.push(arg);
  }
  // `forks` aísla mejor los módulos nativos en Windows. El E2E de dos
  // equipos ya crea sus procesos independientes y no necesita compartir
  // workers de Vitest mediante `threads`.
  return ['run', ...filters, '--pool=forks', `--reporter=${reporter}`];
}

function buildChangedTestArgs(baseRef) {
  const normalized = String(baseRef ?? '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(normalized) || normalized.includes('..') || normalized.includes('//') || normalized.endsWith('/')) {
    throw new TypeError('BACKEND_TEST_CHANGED_FROM debe ser una referencia Git válida');
  }
  return ['run', `--changed=${normalized}`, '--pool=forks', '--reporter=default'];
}

function buildBackendTestSelection(changedFiles, diffResolved = true) {
  if (!diffResolved) return { mode: 'full', args: null };
  if (!Array.isArray(changedFiles) || changedFiles.length === 0) return { mode: 'skip', args: null };

  const sourceFiles = changedFiles.filter((file) => file.startsWith('apps/backend/src/'));
  const changedTestFiles = changedFiles.filter((file) => file.startsWith('apps/backend/tests/'));
  if (sourceFiles.length === 0 && changedTestFiles.every(file => isOmrTest(file.slice('apps/backend/'.length)))) return { mode: 'skip', args: null };
  const focusedArgs = buildFocusedTestArgsForFiles(sourceFiles, changedTestFiles);
  return focusedArgs
    ? { mode: 'focused', args: focusedArgs }
    : { mode: 'related', args: null };
}

function collectBackendChangedFiles(baseRef, runGit = (args) => spawnSync('git', args, {
  cwd: rootDir, encoding: 'utf8', windowsHide: true
})) {
  const paths = ['apps/backend/src', 'apps/backend/tests'];
  const queries = [
    ['diff', '--name-only', '-z', `${baseRef}...HEAD`, '--', ...paths],
    ['diff', '--cached', '--name-only', '-z', '--', ...paths],
    ['diff', '--name-only', '-z', '--', ...paths],
    ['ls-files', '--others', '--exclude-standard', '-z', '--', ...paths]
  ];
  const files = new Set();
  for (const args of queries) {
    const result = runGit(args);
    if (result.status !== 0 || typeof result.stdout !== 'string') return { resolved: false, files: [] };
    for (const file of result.stdout.split('\0')) if (file) files.add(file);
  }
  return { resolved: true, files: [...files] };
}
function runVitest(args, name) {
  return new Promise((resolve) => {
    process.stdout.write(`[backend-tests] ${name}\n`);
    const child = spawn(process.execPath, [vitestEntry, ...args], {
      cwd: backendDir,
      env: process.env,
      stdio: 'inherit'
    });
    child.on('error', () => resolve(1));
    child.on('close', (code) => resolve(typeof code === 'number' ? code : 1));
  });
}

async function runBatch(batch) {
  const args = toTestArgs(batch);
  // Una falla funcional o de infraestructura permanece visible en esta pasada.
  // Repetir manualmente conserva la evidencia original y no convierte una falla en verde.
  return runVitest(args, batch.name);
}

async function runBatches(batches, concurrency, executeBatch = runBatch) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > maximumBatchConcurrency) {
    throw new RangeError(`concurrency debe ser un entero entre 1 y ${maximumBatchConcurrency}`);
  }
  const ordinaryBatches = batches.filter((batch) => !batch.exclusive);
  const exclusiveBatches = batches.filter((batch) => batch.exclusive);
  let nextIndex = 0;
  let failureCode = 0;
  const worker = async () => {
    while (failureCode === 0) {
      const batch = ordinaryBatches[nextIndex++];
      if (!batch) return;
      const code = await executeBatch(batch);
      if (code !== 0) failureCode = code;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, ordinaryBatches.length) }, () => worker()));
  if (failureCode === 0) {
    for (const batch of exclusiveBatches) {
      const code = await executeBatch(batch);
      if (code !== 0) return code;
    }
  }
  return failureCode;
}

export function defaultTestExcludes(base = process.env.BACKEND_TEST_CHANGED_FROM || 'HEAD') {
  const changes = collectBackendChangedFiles(base);
  if (!changes.resolved) throw new Error('No se pudo determinar el alcance OMR');
  return excludedOmrTests(planOmr(significantFiles(changes.files, base)));
}

export function excludedOmrTests(impact) {
  const excludes = readdirSync(path.join(backendDir, 'tests'), { recursive: true })
    .map(file => 'tests/' + file.replaceAll('\\', '/'))
    .filter(file => isOmrTest(file) && !impact.tests.includes(file));
  return excludes;
}

async function main() {
  const baseArgument = process.argv.find(s => s.startsWith('--base='));
  const changedFrom = baseArgument
    ? execFileSync('git', ['rev-parse', '--verify', '--end-of-options', baseArgument.slice(7) + '^{commit}'],
      { cwd: rootDir, encoding: 'utf8' }).trim()
    : process.env.BACKEND_TEST_CHANGED_FROM?.trim();
  if (changedFrom) buildChangedTestArgs(changedFrom);
  const changes = collectBackendChangedFiles(changedFrom || 'HEAD');
  if (!changes.resolved) throw new Error('No se pudo verificar el alcance de pruebas. Revisa la base Git.');
  const files = significantFiles(changes.files, changedFrom || 'HEAD');
  const impact = planOmr(files);
  process.stdout.write('[backend-tests] OMR: ' + (impact.modules.join(', ') || 'sin impacto') + '\n');
  if (process.argv.includes('--omr-only')) {
    const suite = process.argv.find(arg => arg.startsWith('--extended='));
    const tests = suite ? extendedTests(impact, suite.slice(11)) : impact.tests;
    if (!tests.length) return;
    process.stdout.write(JSON.stringify({ ...impact, tests }) + '\n');
    if (process.argv.includes('--plan')) return;
    process.exitCode = await runVitest(['run', ...tests, '--pool=forks', '--reporter=default'], 'omr-affected');
    return;
  }
  if (changedFrom || impact.modules.length) {
    const selection = buildBackendTestSelection(files, changes.resolved);
    if (selection.mode === 'skip') {
      process.stdout.write('[backend-tests] sin cambios backend en src/tests; pruebas omitidas\n');
      return;
    }
    if (selection.mode === 'focused') {
      process.stdout.write(`[backend-tests] modo focal; base=${changedFrom}; tests=${selection.args.length - 3}\n`);
      process.exitCode = await runVitest(selection.args, 'backend-focused');
      return;
    }
    if (selection.mode === 'related') {
      process.stdout.write(`[backend-tests] sin perfil focal completo; fallback a suite con filtro OMR; base=${changedFrom}; paths=${files.length}\n`);
    }
  }

  const plan = buildCoveragePlan({ cacheNamespace: 'backend-tests' });
  plan.batches = selectBatches(plan.batches, impact);
  process.stdout.write(`[backend-tests] concurrencia=${batchConcurrency}; lotes=${plan.batches.length}\n`);
  const code = await runBatches(plan.batches, batchConcurrency);
  process.exit(code);
}

export { buildBackendTestSelection, buildChangedTestArgs, collectBackendChangedFiles, resolveBatchConcurrency, runBatches, toTestArgs };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`[backend-tests] ERROR: ${String(error?.message || error)}\n`);
    process.exit(1);
  });
}

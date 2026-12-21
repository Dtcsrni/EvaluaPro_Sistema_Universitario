import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { plan, run } from '../testing/agent-check.mjs';

test('CLI combina índice, cambios locales y pruebas nuevas sin ejecutar el plan', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'agent-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd });
  git('init', '-q');
  mkdirSync(join(cwd, 'ci'));
  copyFileSync('ci/affected-test-map.json', join(cwd, 'ci/affected-test-map.json'));
  writeFileSync(join(cwd, 'README.md'), 'base\n');
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--no-gpg-sign', '-qm', 'base');
  writeFileSync(join(cwd, 'AGENTS.md'), 'guide\n');
  git('add', 'AGENTS.md');
  writeFileSync(join(cwd, 'README.md'), 'updated\n');
  mkdirSync(join(cwd, 'scripts/tests'), { recursive: true });
  const file = 'scripts/tests/new.test.mjs';
  writeFileSync(join(cwd, file), 'throw new Error("sentinel");\n');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const invoke = (...args) => spawnSync(process.execPath, [resolve('scripts/testing/agent-check.mjs'), ...args],
    { cwd, env, encoding: 'utf8' });
  const result = invoke('HEAD');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.files.sort(), ['AGENTS.md', 'README.md', file]);
  assert.deepEqual(report.scriptTests, [file]);
  assert.equal(invoke('HEAD', '--ru').status, 1);
  const failure = invoke('HEAD', '--run');
  assert.equal(failure.status, 1);
  assert.match(failure.stdout + failure.stderr, /sentinel/);
});

test('rechaza una revisión vacía, conflictos y archivos sin clasificar', () => {
  assert.throws(() => plan([]), /vacío/);
  assert.throws(() => plan(['README.md'], ['x']), /conflicto/);
  assert.throws(() => plan(['ruta-desconocida.xyz']), /clasificar/);
});

test('clasifica las skills del agente como documentación revisable', () => {
  const result = plan(['.agents/skills/evaluapro-exam-grading/SKILL.md']);
  assert.ok(result.additionalReview.includes('npm run docs:check'));
});

test('un cambio del panel ejecuta los controles de actualización y empaquetado', () => {
  const { checks } = plan(['scripts/dashboard.html']);
  for (const task of ['test:release:integrity', 'test:wix:policy', 'test:installer-hub:contract', 'test:update', 'test:dashboard:refresh']) {
    assert.ok(checks.includes(task), task);
  }
});

test('un cambio de implementación requiere prueba y spec del mismo corte', () => {
  const src = 'apps/backend/src/demo.ts';
  const spec = 'docs/specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md';
  assert.throws(() => plan([src, spec]), /prueba/);
  assert.throws(() => plan([src, 'apps/backend/tests/demo.test.ts']), /spec/);
  assert.throws(() => plan([src, spec, 'apps/frontend/tests/demo.test.ts']), /prueba/);
  const files = [src, spec, 'apps/backend/tests/demo.test.ts'];
  assert.throws(() => plan([...files, 'unknown.xyz']), /clasificar/);
  assert.throws(() => plan(files, [], [files[2]]), /prueba/);
  assert.throws(() => plan(files, [], [spec]), /spec/);
  assert.ok(plan([src, spec, 'apps/backend/tests/demo.test.ts']).checks.includes('test:backend:ci'));
});

test('interrumpe el plan en el primer error y no acepta procesos sin código de salida', () => {
  for (const status of [1, null]) {
    const calls = [];
    assert.throws(() => run(['lint', 'typecheck'], (task) => { calls.push(task); return { status }; }), /lint/);
    assert.deepEqual(calls, ['lint']);
  }
});

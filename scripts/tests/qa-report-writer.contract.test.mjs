/**
 * Contrato del escritor de reportes QA.
 * Evita que un archivo de evidencia bloqueado convierta un gate verde en EPERM.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { getCurrentCommit } from '../testing/run-gate-with-report.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

test('el escritor QA usa reemplazo atómico y fallback ante archivos bloqueados', async () => {
  const source = await readFile(resolve(root, 'scripts/testing/run-gate-with-report.mjs'), 'utf8');

  assert.match(source, /\.tmp/);
  assert.match(source, /fs\.rename\(temporary, absolute\)/);
  assert.match(source, /esErrorPermiso/);
  assert.match(source, /reporte alterno/);
  assert.match(source, /os\.tmpdir\(\)/);
  assert.match(source, /commit,/);
});

test('el wrapper registra el SHA del checkout que ejecuta el gate', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-qa-commit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['config', 'user.name', 'EvaluaPro Test'], { cwd: root });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: root });
  fs.writeFileSync(path.join(root, 'source.txt'), 'qa provenance\n');
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync('git', ['commit', '-qm', 'test fixture'], { cwd: root });

  const commit = getCurrentCommit(root);
  assert.match(commit, /^[a-f0-9]{40}$/);
  assert.equal(commit, execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim());
});

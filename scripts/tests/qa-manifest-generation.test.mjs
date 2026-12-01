import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REQUIRED_QA_ARTIFACTS } from '../release/required-qa-artifacts.mjs';
import { crearQaManifest, getInfo } from '../testing/generar-qa-manifest.mjs';

const commit = 'a'.repeat(40);

function itemsForReports(reportCommit = commit) {
  return REQUIRED_QA_ARTIFACTS.map((id) => ({
    archivo: `reports/qa/latest/${id}.json`,
    existe: true,
    bytes: 32,
    actualizadoEn: '2026-12-01T00:00:00.000Z',
    commit: id === 'global-grade' ? reportCommit : commit
  }));
}

test('el manifiesto solo acepta todos los reportes con SHA de la revisión candidata', () => {
  const result = crearQaManifest(itemsForReports(), commit, '2026-12-01T00:00:00.000Z');
  assert.deepEqual(result.obsoletos, []);
  assert.equal(result.payload.resumen.estado, 'ok');
  assert.equal(result.payload.resumen.obsoletos, 0);
});

test('el manifiesto detecta reportes sin procedencia o de otro commit', () => {
  for (const reportCommit of ['b'.repeat(40), undefined]) {
    const items = itemsForReports(reportCommit);
    if (reportCommit === undefined) delete items.find((item) => item.archivo.endsWith('/global-grade.json')).commit;
    const result = crearQaManifest(items, commit, '2026-12-01T00:00:00.000Z');
    assert.deepEqual(result.obsoletos, ['reports/qa/latest/global-grade.json']);
    assert.equal(result.payload.resumen.estado, 'stale-artifacts');
  }
});

test('el manifiesto rechaza un commit candidato que no sea un SHA Git', () => {
  const result = crearQaManifest(itemsForReports(), 'candidato-invalido', '2026-12-01T00:00:00.000Z');
  assert.equal(result.payload.commit, null);
  assert.equal(result.obsoletos.length, REQUIRED_QA_ARTIFACTS.length);
  assert.equal(result.payload.resumen.estado, 'stale-artifacts');
});

test('el generador extrae la procedencia del archivo y no infiere frescura desde mtime', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-qa-manifest-info-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const relativePath = 'reports/qa/latest/global-grade.json';
  const absolutePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, JSON.stringify({ ok: true, commit }));

  const item = await getInfo(relativePath, root);
  assert.equal(item.commit, commit);
  assert.equal(item.existe, true);
});

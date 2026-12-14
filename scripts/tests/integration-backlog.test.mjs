import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const docs = new URL('../../docs/', import.meta.url);
const read = (file) => readFileSync(new URL(file, docs), 'utf8');
const board = read('PENDIENTES_INTEGRACION.md');
const lots = read('LOTES_INTEGRACION.md');
const spec = 'specs/SPEC-186_integracion_incremental.spec.md';

test('SPEC-186 conserva los lotes originales por prioridad y SHA', () => {
  const ids = new Set();
  const counts = {};
  let priority;
  for (const line of lots.split(/\r?\n/)) {
    if (line.startsWith('## ')) priority = line.slice(3);
    if (!line.startsWith('| INT-')) continue;
    const [, id, sha, , , , refs, state] = line.split('|').map((s) => s.trim());
    assert.match(sha, /^`[0-9a-f]{40}`$/);
    assert.equal(id, 'INT-' + sha.slice(1, 9));
    assert.ok(!ids.has(id), id);
    ids.add(id);
    counts[priority] = (counts[priority] ?? 0) + 1;
    assert.ok(refs.includes(spec), id);
    if (!['pendiente', 'en revisión', 'bloqueado'].includes(state)) {
      assert.ok(state.includes('(PENDIENTES_INTEGRACION.md#' + id.toLowerCase() + ')'), id);
      assert.ok(board.includes('### ' + id), id);
    }
  }
  assert.deepEqual(counts, { P0: 20, P1: 60, P2: 38, P3: 7 });
});

test('SPEC-186 enlaza las tareas y separa el retiro de ramas del borrado local', () => {
  const tasks = board.split(/\r?\n/).filter((line) => /^- \[[ x]\]/i.test(line));
  for (const id of ['P0.1', 'P0.2', 'P0.3', 'P0.4', 'P1.1', 'P1.2', 'P2.1', 'P3.1', 'P4.1', 'M.1']) {
    const task = tasks.find((line) => line.includes('**' + id + ' '));
    assert.ok(task?.includes(spec), id);
    if (/^- \[x\]/i.test(task)) assert.ok(board.includes('### ' + id), id);
  }
  for (const text of [board, lots, read(spec)]) {
    const base = text === read(spec) ? new URL(spec, docs) : docs;
    for (const [, href] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (!href.startsWith('https://')) assert.ok(existsSync(new URL(href, base)), href);
    }
    assert.doesNotMatch(text, /[A-Z]:[\\/]Users[\\/]/i);
  }
});

function checkClosure(evidence) {
  const results = ['habilitada', 'estandarizada', 'estabilizada'].map((field) => {
    const line = evidence.split('\n').find((row) => row.startsWith(field + ':'));
    const result = line?.slice(field.length + 1).trim();
    assert.ok(result && !/^(pendiente|sin verificar|n\/a)$/i.test(result), field);
    return result;
  });
  assert.equal(new Set(results).size, 3);
  assert.match(evidence, /\bSHA: [a-f0-9]{7,40}\b/);
  assert.match(evidence, /\bSPEC-\d{3}\b/);
  assert.match(evidence, /\bREQ-\d{3}\b/);
}

test('SPEC-186 no permite confundir disponibilidad y recuperación', () => {
  const example = 'SHA: 12345ab SPEC-186 REQ-006\nhabilitada: lectura correcta\nestandarizada: acceso rechazado';
  assert.throws(() => checkClosure(example), /estabilizada/);
  assert.throws(() => checkClosure(example + '\nestabilizada: pendiente'), /estabilizada/);
  assert.throws(() => checkClosure(example + '\nestabilizada: lectura correcta'));
  checkClosure(example + '\nestabilizada: reintento sin duplicados');
});

test('SPEC-186 ordena las funciones por dependencias y exige evidencia al cerrar', () => {
  const seen = new Set();
  for (const line of board.split(/\r?\n/).filter((row) => row.startsWith('| F'))) {
    const [, id, entry, result, refs, candidates, state] = line.split('|').map((s) => s.trim());
    assert.match(id, /^F\d{2}$/);
    assert.ok(!seen.has(id) && entry.includes(' · ') && result && refs.includes('[SPEC-'), id);
    const dependencies = entry.match(/F\d{2}/g) ?? [];
    for (const dependency of dependencies) assert.ok(seen.has(dependency), dependency);
    if (id === 'F02') {
      for (const critical of ['F10', 'F11', 'F09']) assert.ok(seen.has(critical), critical);
    }
    if (id === 'F10' || id === 'F09') assert.deepEqual(dependencies, []);
    if (id === 'F11') {
      assert.deepEqual(dependencies, ['F01']);
      assert.ok(refs.includes('[SPEC-091]') && refs.includes('[SPEC-184]'));
    }
    if (id === 'F06') assert.deepEqual(dependencies, ['F03']);
    if (['F05', 'F07', 'F08'].includes(id)) assert.ok(seen.has('F06'), id);
    for (const lot of candidates.match(/INT-[a-f0-9]{8}/g) ?? []) assert.ok(lots.includes('| ' + lot + ' |'), lot);
    if (state === 'cerrada') {
      const evidence = board.replaceAll('\r\n', '\n').split('### ' + id + '\n')[1]?.split('\n#')[0] ?? '';
      checkClosure(evidence);
    } else {
      assert.ok(['pendiente', 'en revisión', 'bloqueada'].includes(state), id);
    }
    seen.add(id);
  }
  for (const id of ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07', 'F08', 'F09']) assert.ok(seen.has(id), id);
});

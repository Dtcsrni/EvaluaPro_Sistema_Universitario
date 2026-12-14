import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createUpdateSqliteBackup } from '../backup-update-sqlite.mjs';

test('SPEC-091 REQ-005: copia y restaura cambios confirmados en el WAL', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'update-backup-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const sourcePath = path.join(root, 'fixture.db');
  const source = new DatabaseSync(sourcePath);
  try {
    source.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE notas (valor INTEGER); INSERT INTO notas VALUES (467)');
    assert.ok((await fs.stat(sourcePath + '-wal')).size > 0);
    const snapshot = await createUpdateSqliteBackup(sourcePath, root);
    source.exec('UPDATE notas SET valor = 500');
    const restoredPath = path.join(root, 'restored.db');
    await fs.copyFile(snapshot, restoredPath);
    const restored = new DatabaseSync(restoredPath, { readOnly: true });
    try {
      assert.equal(restored.prepare('SELECT valor FROM notas').get().valor, 467);
      assert.equal(source.prepare('SELECT valor FROM notas').get().valor, 500);
    } finally {
      restored.close();
    }
  } finally {
    source.close();
  }
});

test('una base inexistente no crea un archivo ni un respaldo vacío', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'update-backup-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await assert.rejects(createUpdateSqliteBackup(path.join(root, 'ausente.db'), root));
  assert.deepEqual(await fs.readdir(root), []);
});

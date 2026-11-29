import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const execFileAsync = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..', '..');

test('la migración de verificaciones es aditiva, respalda datos e idempotente', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-reactivo-verificaciones-'));
  const database = path.join(dir, 'evaluapro.db');
  const db = new DatabaseSync(database);
  try {
    db.exec(`
      CREATE TABLE reactivo_versiones (id TEXT PRIMARY KEY NOT NULL);
      CREATE TABLE calificaciones (id TEXT PRIMARY KEY NOT NULL, nota REAL NOT NULL);
      INSERT INTO reactivo_versiones (id) VALUES ('version-conservada');
      INSERT INTO calificaciones (id, nota) VALUES ('nota-historica', 8.5);
    `);
  } finally {
    db.close();
  }

  const script = path.join(root, 'scripts', 'migrate-reactivo-verificaciones-sqlite.mjs');
  const first = JSON.parse((await execFileAsync(process.execPath, [script, '--database', database], { cwd: root })).stdout);
  assert.equal(first.applied, true);
  assert.equal(fs.existsSync(first.backupPath), true);
  const second = JSON.parse((await execFileAsync(process.execPath, [script, '--database', database], { cwd: root })).stdout);
  assert.equal(second.applied, false);
  const verify = new DatabaseSync(database);
  try {
    const columns = verify.prepare('PRAGMA table_info(reactivo_verificaciones)').all().map((row) => row.name);
    assert.deepEqual(columns, ['id', 'reactivoVersionId', 'legacyPreguntaId', 'legacyVersion', 'contentHash', 'revisorId', 'clientRequestId', 'respuestaDerivada', 'razonamiento', 'opcionesRevisionJson', 'fuentesJson', 'disposicion', 'createdAt']);
    assert.equal(verify.prepare("SELECT nota FROM calificaciones WHERE id='nota-historica'").get().nota, 8.5);
    assert.equal(verify.prepare("SELECT id FROM reactivo_versiones WHERE id='version-conservada'").get().id, 'version-conservada');
  } finally {
    verify.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * Migración aditiva: conserva evidencia append-only de revisión por versión.
 * No modifica preguntas, notas ni exámenes históricos.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function argumento(nombre) {
  const indice = process.argv.indexOf(nombre);
  return indice >= 0 ? String(process.argv[indice + 1] || '') : '';
}

const databasePath = path.resolve(argumento('--database'));
if (!argumento('--database') || databasePath === path.parse(process.cwd()).root) {
  throw new Error('Uso: migrate-reactivo-verificaciones-sqlite.mjs --database <ruta>');
}
if (!fs.existsSync(databasePath)) {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  fs.closeSync(fs.openSync(databasePath, 'a'));
}

const database = new DatabaseSync(databasePath);
const migrationId = '20261125-reactivo-verificaciones-v1';

try {
  database.exec('PRAGMA foreign_keys = ON;');
  database.exec('CREATE TABLE IF NOT EXISTS evaluapro_schema_migrations (id TEXT PRIMARY KEY NOT NULL, appliedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);');
  const applied = database.prepare('SELECT id FROM evaluapro_schema_migrations WHERE id = ?').get(migrationId);
  if (!applied) {
    const backupPath = `${databasePath}.bak-reactivo-verificaciones-${Date.now()}`;
    fs.copyFileSync(databasePath, backupPath);
    database.exec('BEGIN IMMEDIATE;');
    try {
      database.exec(`
        CREATE TABLE IF NOT EXISTS reactivo_verificaciones (
          id TEXT PRIMARY KEY NOT NULL,
          reactivoVersionId TEXT,
          legacyPreguntaId TEXT,
          legacyVersion INTEGER,
          contentHash TEXT NOT NULL,
          revisorId TEXT NOT NULL,
          clientRequestId TEXT NOT NULL,
          respuestaDerivada TEXT NOT NULL,
          razonamiento TEXT NOT NULL,
          opcionesRevisionJson TEXT NOT NULL,
          fuentesJson TEXT NOT NULL,
          disposicion TEXT NOT NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (reactivoVersionId) REFERENCES reactivo_versiones(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS reactivo_verificaciones_version_created_idx ON reactivo_verificaciones(reactivoVersionId, createdAt);
        CREATE INDEX IF NOT EXISTS reactivo_verificaciones_legacy_created_idx ON reactivo_verificaciones(legacyPreguntaId, legacyVersion, createdAt);
        CREATE INDEX IF NOT EXISTS reactivo_verificaciones_contentHash_idx ON reactivo_verificaciones(contentHash);
        CREATE UNIQUE INDEX IF NOT EXISTS reactivo_verificaciones_revisor_request_key ON reactivo_verificaciones(revisorId, clientRequestId);
      `);
      database.prepare('INSERT INTO evaluapro_schema_migrations (id) VALUES (?)').run(migrationId);
      database.exec('COMMIT;');
      console.log(JSON.stringify({ migrationId, applied: true, backupPath }));
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  } else {
    console.log(JSON.stringify({ migrationId, applied: false }));
  }
} finally {
  database.close();
}

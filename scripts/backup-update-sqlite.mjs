import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// SQLite's online backup includes committed WAL pages without stopping the API.
export async function createUpdateSqliteBackup(sourcePath, privateBackupRoot) {
  const { DatabaseSync, backup } = await import('node:sqlite');
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  let directory;
  try {
    directory = await fs.promises.mkdtemp(path.join(privateBackupRoot, 'sqlite-update-'));
    const destination = path.join(directory, 'evaluapro.db');
    await backup(source, destination);
    const copy = new DatabaseSync(destination, { readOnly: true });
    try {
      const results = copy.prepare('PRAGMA integrity_check').all();
      if (results.length !== 1 || results[0].integrity_check !== 'ok') {
        throw new Error('La copia SQLite no supera la comprobación de integridad.');
      }
    } finally {
      copy.close();
    }
    return destination;
  } catch (error) {
    if (directory) {
      try {
        await fs.promises.rm(path.join(directory, 'evaluapro.db'), { force: true });
        await fs.promises.rmdir(directory);
      } catch {
        // Keep any remaining files for diagnosis and report the original error.
      }
    }
    throw error;
  } finally {
    source.close();
  }
}

export function resolveUpdateSqlitePath(config) {
  const url = String(config.BACKEND_DATABASE_URL || config.DATABASE_URL || '').trim();
  const sqlitePath = url.startsWith('file:') ? url.slice(5).split('?')[0] : '';
  if (!sqlitePath || !path.isAbsolute(sqlitePath) || /^(?:[\\/]{2})/.test(sqlitePath)) {
    throw new Error('La instalación no indica una ruta SQLite local absoluta para respaldar.');
  }
  return path.normalize(sqlitePath);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [sourcePath, privateBackupRoot, ...extra] = process.argv.slice(2);
  if (!sourcePath || !privateBackupRoot || extra.length || !path.isAbsolute(sourcePath) || !path.isAbsolute(privateBackupRoot)) {
    throw new Error('Uso: node scripts/backup-update-sqlite.mjs <ruta absoluta SQLite> <directorio privado de respaldo existente>');
  }
  const destination = await createUpdateSqliteBackup(sourcePath, privateBackupRoot);
  process.stdout.write(destination + '\n');
}

import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function getVitestFsModuleCachePath(configUrl) {
  const configPath = fileURLToPath(configUrl);
  return path.resolve(path.dirname(configPath), '.vitest-cache');
}

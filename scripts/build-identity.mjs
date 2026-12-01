import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const placeholder = '__EVALUAPRO_BUILD_ID__';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const markerPattern = /EP_BUILD_ID:([a-z0-9-]+)/gi;

function normalizeId(id) {
  const value = String(id ?? '').trim().toLowerCase();
  if (!uuidPattern.test(value)) throw new Error('Identificador de build inválido.');
  return value;
}

export async function stampBackendBuild(file, rawId) {
  const id = normalizeId(rawId);
  const source = await fs.readFile(file, 'utf8');
  if (source.split(placeholder).length !== 2) throw new Error('Marcador de build ausente o duplicado en backend.');
  await fs.writeFile(file, source.replace(placeholder, `EP_BUILD_ID:${id}`), 'utf8');
}

async function listJavascript(dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listJavascript(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(full);
  }
  return files;
}

export async function verifyCoordinatedBuild(backendFile, frontendDir, rawId) {
  const id = normalizeId(rawId);
  const backend = await fs.readFile(backendFile, 'utf8');
  const frontendFiles = await listJavascript(frontendDir);
  const frontend = (await Promise.all(frontendFiles.map((file) => fs.readFile(file, 'utf8')))).join('\n');
  for (const source of [backend, frontend]) {
    const ids = [...source.matchAll(markerPattern)].map((match) => match[1].toLowerCase());
    if (!ids.length || ids.some((value) => value !== id) || source.includes(placeholder)) {
      throw new Error('Identificador de build ausente o discrepante en componentes.');
    }
  }
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, backendFile, frontendDir, id] = process.argv;
  try {
    if (command === 'stamp') await stampBackendBuild(backendFile, id);
    else if (command === 'verify') await verifyCoordinatedBuild(backendFile, frontendDir, id);
    else throw new Error('Comando de identidad desconocido.');
  } catch (error) {
    process.stderr.write(`[build-identity] ${error.message}\n`);
    process.exitCode = 1;
  }
}

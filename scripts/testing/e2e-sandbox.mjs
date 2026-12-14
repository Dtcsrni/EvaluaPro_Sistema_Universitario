import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const MARKER_FILE = '.evaluapro-e2e-sandbox.json';
const RESERVED_RUNTIME_PORTS = new Set([4000, 4173, 4174, 4519, 8080]);

function canonicalCandidate(targetPath) {
  const resolved = path.resolve(targetPath);
  let ancestor = resolved;
  const missingParts = [];
  while (!fs.existsSync(ancestor)) {
    const parent = path.dirname(ancestor);
    if (parent === ancestor) throw new Error('No se pudo resolver el directorio temporal del E2E.');
    missingParts.unshift(path.basename(ancestor));
    ancestor = parent;
  }
  return path.join(fs.realpathSync(ancestor), ...missingParts);
}

function isWithin(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative === '' || (
    relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative)
  );
}

function normalizeAllowedRoots(roots) {
  return [...new Set(roots.filter((root) => typeof root === 'string' && root.trim()))]
    .map((root) => canonicalCandidate(root));
}

function assertInsideAllowedRoots(candidatePath, allowedRoots, label) {
  if (!allowedRoots.some((root) => isWithin(root, candidatePath))) {
    throw new Error(`${label} queda fuera de las raíces temporales permitidas.`);
  }
}

function validateRunId(runId) {
  const value = String(runId ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(value)) {
    throw new Error('E2E_RUN_ID debe tener entre 8 y 100 caracteres seguros.');
  }
  return value;
}

export function createE2ESandbox({
  baseRoot = path.join(os.tmpdir(), 'evaluapro-e2e-cycle'),
  allowedRoots = [os.tmpdir(), process.env.RUNNER_TEMP, process.env.TEMP, process.env.TMP],
  runId = randomUUID()
} = {}) {
  const id = validateRunId(runId);
  const allowed = normalizeAllowedRoots(allowedRoots);
  if (allowed.length === 0) throw new Error('No hay una raíz temporal permitida para el E2E.');

  const baseCandidate = canonicalCandidate(baseRoot);
  assertInsideAllowedRoots(baseCandidate, allowed, 'E2E_SCRATCH_ROOT');
  fs.mkdirSync(baseRoot, { recursive: true });
  const baseCanonical = fs.realpathSync(path.resolve(baseRoot));
  assertInsideAllowedRoots(baseCanonical, allowed, 'E2E_SCRATCH_ROOT');

  const root = path.join(baseCanonical, `run-${id}`);
  fs.mkdirSync(root, { recursive: false });
  const canonicalRoot = fs.realpathSync(root);
  assertInsideAllowedRoots(canonicalRoot, allowed, 'Sandbox E2E');
  const markerPath = path.join(canonicalRoot, MARKER_FILE);
  fs.writeFileSync(markerPath, `${JSON.stringify({ schemaVersion: 1, runId: id }, null, 2)}\n`, { flag: 'wx' });

  return { runId: id, root: canonicalRoot, markerPath };
}

export function assertE2ESandboxPath({
  root,
  runId,
  targetPath,
  allowedRoots = [os.tmpdir(), process.env.RUNNER_TEMP, process.env.TEMP, process.env.TMP]
}) {
  const id = validateRunId(runId);
  const allowed = normalizeAllowedRoots(allowedRoots);
  if (allowed.length === 0) throw new Error('No hay una raíz temporal permitida para el E2E.');

  const canonicalRoot = fs.realpathSync(path.resolve(root));
  assertInsideAllowedRoots(canonicalRoot, allowed, 'Sandbox E2E');
  const markerPath = path.join(canonicalRoot, MARKER_FILE);
  if (!fs.existsSync(markerPath) || fs.lstatSync(markerPath).isSymbolicLink()) {
    throw new Error('El sandbox E2E no tiene un marcador regular de identidad.');
  }
  let marker;
  try {
    marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
  } catch {
    throw new Error('El marcador de identidad del sandbox E2E no es válido.');
  }
  if (marker?.schemaVersion !== 1 || marker?.runId !== id) {
    throw new Error('La identidad E2E_RUN_ID no coincide con el marcador del sandbox.');
  }

  const resolvedTarget = path.resolve(targetPath);
  if (!isWithin(canonicalRoot, resolvedTarget) || resolvedTarget === canonicalRoot) {
    throw new Error('El destino E2E queda fuera del sandbox.');
  }
  const parentCanonical = fs.realpathSync(path.dirname(resolvedTarget));
  if (!isWithin(canonicalRoot, parentCanonical)) {
    throw new Error('El directorio canónico del destino E2E queda fuera del sandbox.');
  }
  if (fs.existsSync(resolvedTarget) && fs.lstatSync(resolvedTarget).isSymbolicLink()) {
    throw new Error('El destino E2E no puede ser un enlace simbólico.');
  }
  return resolvedTarget;
}

export function assertFreshE2ESandboxFile({ fileName, ...options }) {
  const resolvedTarget = assertE2ESandboxPath(options);
  if (path.basename(resolvedTarget) !== fileName) {
    throw new Error(`El archivo E2E debe llamarse ${fileName}.`);
  }
  for (const candidate of [resolvedTarget, `${resolvedTarget}-wal`, `${resolvedTarget}-shm`, `${resolvedTarget}-journal`]) {
    if (fs.existsSync(candidate)) {
      throw new Error(`El destino del sandbox E2E ya existe: ${path.basename(candidate)}; usa un E2E_RUN_ID nuevo.`);
    }
  }
  return resolvedTarget;
}

export async function verifyE2EApiIdentity({
  baseUrl,
  expectedRunId,
  fetchImpl = globalThis.fetch,
  attempts = 40,
  retryDelayMs = 250,
  delayImpl = (duration) => new Promise((resolve) => setTimeout(resolve, duration))
}) {
  const runId = validateRunId(expectedRunId);
  if (typeof fetchImpl !== 'function') throw new Error('No hay cliente HTTP para validar la identidad E2E.');
  const identityUrl = new URL('/api/salud/e2e-identity', baseUrl);
  let response;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      response = await fetchImpl(identityUrl);
      break;
    } catch {
      if (attempt === attempts - 1) {
        throw new Error('La API local no confirmó la identidad E2E antes de iniciar las pruebas.');
      }
      await delayImpl(retryDelayMs);
    }
  }
  if (!response.ok) throw new Error(`La API local no confirmó identidad E2E (HTTP ${response.status}).`);
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('La respuesta de identidad E2E no es JSON válido.');
  }
  if (payload?.e2e !== true || payload?.runId !== runId) {
    throw new Error('La identidad de la API no coincide con E2E_RUN_ID; se bloquean las pruebas con escritura.');
  }
  return payload;
}

export function resolveE2EPorts(runId, overrides = {}) {
  const names = ['docenteApi', 'docenteWeb', 'portalApi', 'alumnoWeb'];
  const supplied = names.filter((name) => overrides[name] !== undefined && overrides[name] !== null && String(overrides[name]).trim() !== '');
  let ports;

  if (supplied.length > 0) {
    if (supplied.length !== names.length) throw new Error('Los cuatro puertos E2E deben configurarse juntos.');
    ports = Object.fromEntries(names.map((name) => [name, Number(overrides[name])]));
  } else {
    const seed = createHash('sha256').update(validateRunId(runId)).digest().readUInt32BE(0);
    const base = 20_000 + (seed % 25_000);
    ports = {
      docenteApi: base,
      docenteWeb: base + 1,
      portalApi: base + 2,
      alumnoWeb: base + 3
    };
  }

  const values = Object.values(ports);
  if (values.some((port) => !Number.isInteger(port) || port < 1024 || port > 65_535)) {
    throw new Error('Los puertos E2E deben ser enteros entre 1024 y 65535.');
  }
  if (new Set(values).size !== names.length) throw new Error('Los puertos E2E deben ser distintos.');
  const reserved = values.find((port) => RESERVED_RUNTIME_PORTS.has(port));
  if (reserved !== undefined) throw new Error(`Puerto reservado del runtime local: ${reserved}.`);
  return ports;
}

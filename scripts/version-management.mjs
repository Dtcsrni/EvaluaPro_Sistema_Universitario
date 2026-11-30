import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/;
const WORKSPACES = [
  'apps/backend',
  'apps/frontend',
  'apps/portal_alumno_cloud'
];

export function validarSemver(raw) {
  const value = String(raw ?? '').trim();
  if (!VERSION_PATTERN.test(value)) {
    throw new Error(`SemVer inválido: "${value}". Usa MAJOR.MINOR.PATCH o MAJOR.MINOR.PATCH-(alpha|beta|rc).N.`);
  }
  return value;
}

function parseVersion(raw) {
  const value = validarSemver(raw);
  const [, major, minor, patch, channel, sequence] = value.match(VERSION_PATTERN);
  return { major: BigInt(major), minor: BigInt(minor), patch: BigInt(patch), channel, sequence: sequence ? BigInt(sequence) : null };
}

export function compararVersiones(leftRaw, rightRaw) {
  const left = parseVersion(leftRaw);
  const right = parseVersion(rightRaw);
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] > right[key] ? 1 : -1;
  }
  if (!left.channel || !right.channel) {
    if (left.channel === right.channel) return 0;
    return left.channel ? -1 : 1;
  }
  const order = { alpha: 0, beta: 1, rc: 2 };
  if (order[left.channel] !== order[right.channel]) return order[left.channel] > order[right.channel] ? 1 : -1;
  if (left.sequence === right.sequence) return 0;
  return left.sequence > right.sequence ? 1 : -1;
}

async function readJson(root, relative) {
  const target = path.join(root, relative);
  let raw;
  let parsed;
  try {
    raw = await fs.readFile(target, 'utf8');
    parsed = JSON.parse(raw);
  }
  catch (error) { throw new Error(`No se pudo leer JSON válido en ${relative}.`, { cause: error }); }
  return { target, parsed, original: raw };
}

function assertVersion(value, expected, relative, field) {
  let actual;
  try { actual = validarSemver(value); }
  catch (error) { throw new Error(`${relative} (${field}): ${error.message}`, { cause: error }); }
  if (actual !== expected) throw new Error(`${relative} (${field}) está en ${actual}; la versión canónica es ${expected}.`);
}

export async function verificarVersiones(root = process.cwd()) {
  const canonical = await readJson(root, 'package.json');
  const version = validarSemver(canonical.parsed?.version);
  const checks = [
    ['package-lock.json', (data) => [['version', data.version], ['packages[""].version', data.packages?.['']?.version]]],
    ['config/app-version.json', (data) => [['version', data.version], ['displayVersion', data.displayVersion]]],
    ['config/hub-version.json', (data) => [['version', data.version], ['displayVersion', data.displayVersion]]],
    ['docs/contracts/module-contracts.v2.json', (data) => [['host.version', data.host?.version]]],
    ['scripts/api/openapi.json', (data) => [['info.version', data.info?.version]]]
  ];
  for (const workspace of WORKSPACES) {
    checks.push([`${workspace}/package.json`, (data) => [['version', data.version]]]);
    checks.push([`${workspace}/package-lock.json`, (data) => [['version', data.version], ['packages[""].version', data.packages?.['']?.version]]]);
  }
  for (const [relative, fields] of checks) {
    const { parsed } = await readJson(root, relative);
    for (const [field, value] of fields(parsed)) assertVersion(value, version, relative, field);
  }
  const rootLock = (await readJson(root, 'package-lock.json')).parsed;
  for (const workspace of WORKSPACES) {
    assertVersion(rootLock.packages?.[workspace]?.version, version, 'package-lock.json', `packages["${workspace}"].version`);
  }
  return version;
}

export async function aplicarVersion(root = process.cwd(), requestedVersion) {
  const canonicalEntry = await readJson(root, 'package.json');
  const canonical = canonicalEntry.parsed;
  const current = validarSemver(canonical.version);
  let version = current;
  if (requestedVersion !== undefined) {
    version = validarSemver(requestedVersion);
    if (compararVersiones(version, current) <= 0) throw new Error(`La versión destino ${version} debe ser posterior a ${current}.`);
    canonical.version = version;
  }
  const prepared = [{ ...canonicalEntry, parsed: canonical }];
  const targets = [
    ['package-lock.json', (data) => {
      data.version = version;
      data.packages[''].version = version;
      for (const workspace of WORKSPACES) data.packages[workspace].version = version;
    }],
    ['config/app-version.json', (data) => { data.version = version; data.displayVersion = version; }],
    ['config/hub-version.json', (data) => { data.version = version; data.displayVersion = version; }],
    ['docs/contracts/module-contracts.v2.json', (data) => { data.host.version = version; }],
    ['scripts/api/openapi.json', (data) => { data.info.version = version; }]
  ];
  for (const workspace of WORKSPACES) {
    targets.push([`${workspace}/package.json`, (data) => { data.version = version; }]);
    targets.push([`${workspace}/package-lock.json`, (data) => {
      data.version = version;
      data.packages[''].version = version;
    }]);
  }
  for (const [relative, mutate] of targets) {
    const { target, parsed } = await readJson(root, relative);
    mutate(parsed);
    prepared.push({ target, parsed });
  }
  await writeJsonBatch(prepared);
  return version;
}

async function writeJsonBatch(entries) {
  const staged = entries.map(({ target, parsed, original }) => ({ target, parsed, original, temporary: `${target}.${randomUUID()}.tmp` }));
  const committed = [];
  try {
    await Promise.all(staged.map(({ temporary, parsed }) => fs.writeFile(temporary, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8')));
    for (const entry of staged) {
      await fs.rename(entry.temporary, entry.target);
      committed.push(entry);
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const entry of committed.reverse()) {
      try { await fs.writeFile(entry.target, entry.original, 'utf8'); }
      catch (rollbackError) { rollbackErrors.push(rollbackError); }
    }
    if (rollbackErrors.length) {
      throw new AggregateError([error, ...rollbackErrors], `Falló la actualización de versiones y no fue posible restaurar ${rollbackErrors.length} archivo(s).`);
    }
    throw error;
  } finally {
    await Promise.all(staged.map(({ temporary }) => fs.rm(temporary, { force: true })));
  }
}

async function main() {
  const [command, requestedVersion] = process.argv.slice(2);
  if (command === 'check') {
    process.stdout.write(`Versiones alineadas: ${await verificarVersiones()}\n`);
  } else if (command === 'sync' && !requestedVersion) {
    process.stdout.write(`Destinos sincronizados desde package.json: ${await aplicarVersion()}\n`);
  } else if (command === 'set' && requestedVersion) {
    process.stdout.write(`Versión actualizada uniformemente: ${await aplicarVersion(process.cwd(), requestedVersion)}\n`);
  } else {
    throw new Error('Uso: node scripts/version-management.mjs check | sync | set MAJOR.MINOR.PATCH[-alpha|beta|rc.N]');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`[version-management] ${error.message}\n`);
    process.exitCode = 1;
  });
}

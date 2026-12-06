import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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

function validateVersionIntent(current, requested, intent) {
  const impact = String(intent?.impact ?? '').trim().toLowerCase();
  const specId = String(intent?.specId ?? '').trim();
  const reason = String(intent?.reason ?? '').trim();
  if (!['major', 'minor', 'patch', 'prerelease', 'promotion'].includes(impact)) {
    throw new Error('Para elevar versión indica --impact=major|minor|patch|prerelease|promotion.');
  }
  if (!/^SPEC-\d{3,}$/.test(specId)) throw new Error('Para elevar versión indica --spec=SPEC-NNN aprobado o implementado.');
  if (reason.length < 20 || reason.length > 280 || /[\r\n]/.test(reason)) {
    throw new Error('Para elevar versión indica --reason en una sola línea de 20 a 280 caracteres.');
  }

  if (!versionImpactMatches(current, requested, impact)) {
    throw new Error(`El impacto ${impact} no corresponde al cambio ${current} → ${requested}.`);
  }
  return { impact, specId, reason };
}

function versionImpactMatches(current, requested, impact) {
  const from = parseVersion(current);
  const to = parseVersion(requested);
  if (impact === 'major') return to.major > from.major && to.minor === 0n && to.patch === 0n;
  if (impact === 'minor') return to.major === from.major && to.minor > from.minor && to.patch === 0n;
  if (impact === 'patch') return to.major === from.major && to.minor === from.minor && to.patch > from.patch;
  if (impact === 'prerelease') return Boolean(to.channel) && compararVersiones(requested, current) > 0;
  if (impact === 'promotion') {
    return Boolean(from.channel) && !to.channel
      && to.major === from.major && to.minor === from.minor && to.patch === from.patch;
  }
  return false;
}

function validateVersionHistory(history, expectedCurrent) {
  if (history?.schemaVersion !== 1 || !Array.isArray(history.decisions)) {
    throw new Error('Historial de versiones inválido: schemaVersion=1 y decisions[] son obligatorios.');
  }
  let previous;
  try { previous = validarSemver(history.baselineVersion); }
  catch (error) { throw new Error(`Historial de versiones: baselineVersion inválida. ${error.message}`, { cause: error }); }
  let current;
  try { current = validarSemver(history.currentVersion); }
  catch (error) { throw new Error(`Historial de versiones: currentVersion inválida. ${error.message}`, { cause: error }); }
  for (const [index, decision] of history.decisions.entries()) {
    const prefix = `Historial de versiones: decisions[${index}]`;
    let fromVersion;
    let toVersion;
    try {
      fromVersion = validarSemver(decision?.fromVersion);
      toVersion = validarSemver(decision?.toVersion);
    } catch (error) { throw new Error(`${prefix} contiene una versión inválida.`, { cause: error }); }
    if (fromVersion !== previous || compararVersiones(toVersion, fromVersion) <= 0) {
      throw new Error(`${prefix} rompe la secuencia ${previous} → ${toVersion}.`);
    }
    if (!versionImpactMatches(fromVersion, toVersion, decision.impact)) {
      throw new Error(`${prefix} declara un impacto SemVer incongruente.`);
    }
    if (!/^SPEC-\d{3,}$/.test(String(decision.specId ?? ''))
        || String(decision.reason ?? '').trim().length < 20
        || String(decision.reason).length > 280
        || !Number.isFinite(Date.parse(decision.recordedAt))) {
      throw new Error(`${prefix} requiere specId, justificación y recordedAt válidos.`);
    }
    previous = toVersion;
  }
  if (previous !== current || current !== expectedCurrent) {
    throw new Error(`Historial de versiones desalineado: historial=${current}, última=${previous}, versión canónica=${expectedCurrent}.`);
  }
}

async function assertApprovedSpec(root, specId) {
  const directory = path.join(root, 'docs/specs');
  let files;
  try { files = await fs.readdir(directory); }
  catch (error) { throw new Error('No se pudo localizar docs/specs para verificar la spec de versión.', { cause: error }); }
  const matches = [];
  for (const file of files.filter((name) => name.endsWith('.spec.md'))) {
    const content = await fs.readFile(path.join(directory, file), 'utf8');
    const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? '';
    const id = frontmatter.match(/^id:\s*(\S+)\s*$/m)?.[1];
    if (id === specId) matches.push({ file, status: frontmatter.match(/^estado:\s*(\S+)\s*$/m)?.[1] });
  }
  if (matches.length !== 1) throw new Error(`La spec ${specId} debe existir exactamente una vez en docs/specs.`);
  if (!['approved', 'implemented'].includes(matches[0].status)) {
    throw new Error(`La spec ${specId} debe estar approved o implemented; estado actual=${matches[0].status || 'ausente'}.`);
  }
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
  const history = (await readJson(root, 'docs/release/version-history.json')).parsed;
  validateVersionHistory(history, version);
  return version;
}

export async function aplicarVersion(root = process.cwd(), requestedVersion, intent) {
  const canonicalEntry = await readJson(root, 'package.json');
  const canonical = canonicalEntry.parsed;
  const current = validarSemver(canonical.version);
  const historyEntry = await readJson(root, 'docs/release/version-history.json');
  validateVersionHistory(historyEntry.parsed, current);
  let version = current;
  if (requestedVersion !== undefined) {
    version = validarSemver(requestedVersion);
    if (compararVersiones(version, current) <= 0) throw new Error(`La versión destino ${version} debe ser posterior a ${current}.`);
    const validatedIntent = validateVersionIntent(current, version, intent);
    await assertApprovedSpec(root, validatedIntent.specId);
    historyEntry.parsed.decisions.push({
      fromVersion: current,
      toVersion: version,
      impact: validatedIntent.impact,
      specId: validatedIntent.specId,
      reason: validatedIntent.reason,
      recordedAt: new Date().toISOString()
    });
    historyEntry.parsed.currentVersion = version;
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
  if (requestedVersion !== undefined) prepared.push({ ...historyEntry, parsed: historyEntry.parsed });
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

function regenerarHuellaOmr(root) {
  const generator = path.join(root, 'apps/backend/scripts/omr-evaluator-code-hash.mjs');
  const result = spawnSync(process.execPath, [generator, '--write'], {
    cwd: root,
    encoding: 'utf8'
  });
  if (result.error || result.status !== 0) {
    const detail = result.error?.message || result.stderr?.trim() || `exit ${result.status}`;
    throw new Error(`No se pudo regenerar la huella OMR después de sincronizar versiones: ${detail}.`);
  }
}

async function main() {
  const [command, requestedVersion] = process.argv.slice(2);
  const args = process.argv.slice(2);
  const root = process.cwd();
  const option = (name) => args.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (command === 'check') {
    process.stdout.write(`Versiones alineadas: ${await verificarVersiones()}\n`);
  } else if (command === 'sync' && !requestedVersion) {
    const version = await aplicarVersion(root);
    regenerarHuellaOmr(root);
    process.stdout.write(`Destinos sincronizados desde package.json: ${version}\n`);
  } else if (command === 'set' && requestedVersion) {
    const version = await aplicarVersion(root, requestedVersion, {
      impact: option('impact'),
      specId: option('spec'),
      reason: option('reason')
    });
    regenerarHuellaOmr(root);
    process.stdout.write(`Candidata de versión alineada: ${version}\n`);
  } else {
    throw new Error('Uso: node scripts/version-management.mjs check | sync | set MAJOR.MINOR.PATCH[-alpha|beta|rc.N] --impact=major|minor|patch|prerelease|promotion --spec=SPEC-NNN --reason="justificación"');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`[version-management] ${error.message}\n`);
    process.exitCode = 1;
  });
}

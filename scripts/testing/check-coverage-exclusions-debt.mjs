#!/usr/bin/env node
/**
 * check-coverage-exclusions-debt
 *
 * Responsabilidad: validar deuda TDD y exclusiones activas de cobertura.
 * Límites: no calcula cobertura ni pretende probar retrospectivamente el orden Rojo-Verde.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(scriptPath), '..', '..');
const debtFile = path.join(rootDir, 'docs', 'tdd-exclusions-debt.json');
const VALID_DEBT_STATUSES = new Set(['temporary', 'resolved']);
const BASELINE_COVERAGE_EXCLUDES = new Set([
  '**/dist/**',
  '**/node_modules/**',
  '**/tests/**',
  '**/*.d.ts'
]);
const IGNORED_DIRECTORY_NAMES = new Set([
  '.git',
  '.next',
  '.turbo',
  '.vite',
  'build',
  'coverage',
  'dist',
  'node_modules'
]);

function parseIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed;
}

function todayUtcDate() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function normalizeRelativePath(value) {
  return String(value ?? '').trim().replaceAll('\\', '/');
}

function resolveLexicallyInsideRepo(repositoryRoot, relativePath) {
  const normalized = normalizeRelativePath(relativePath);
  if (!normalized || path.isAbsolute(normalized) || /^[a-z]:/i.test(normalized)) return null;

  const absolutePath = path.resolve(repositoryRoot, normalized);
  const relative = path.relative(repositoryRoot, absolutePath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null;
  return absolutePath;
}

function isRealPathInsideRepo(repositoryRoot, candidatePath) {
  const relative = path.relative(repositoryRoot, candidatePath);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function resolveExistingPathInsideRepo(repositoryRoot, relativePath) {
  const absolutePath = resolveLexicallyInsideRepo(repositoryRoot, relativePath);
  if (!absolutePath) return null;

  try {
    const [realRoot, realCandidate] = await Promise.all([
      fs.realpath(repositoryRoot),
      fs.realpath(absolutePath)
    ]);
    return isRealPathInsideRepo(realRoot, realCandidate) ? realCandidate : null;
  } catch {
    return absolutePath;
  }
}

function findMatchingDelimiter(source, openingIndex, openingDelimiter, closingDelimiter) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = openingIndex; index < source.length; index += 1) {
    const current = source[index];
    const next = source[index + 1];

    if (lineComment) {
      if (current === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (current === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (current === '\\') {
        escaped = true;
      } else if (current === quote) {
        quote = null;
      }
      continue;
    }
    if (current === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }
    if (current === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }
    if (current === "'" || current === '"' || current === '`') {
      quote = current;
      continue;
    }
    if (current === openingDelimiter) depth += 1;
    if (current === closingDelimiter) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function stripComments(value) {
  let output = '';
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = 0; index < value.length; index += 1) {
    const current = value[index];
    const next = value[index + 1];
    if (lineComment) {
      if (current === '\n') {
        lineComment = false;
        output += current;
      }
      continue;
    }
    if (blockComment) {
      if (current === '*' && next === '/') {
        blockComment = false;
        index += 1;
      } else if (current === '\n') {
        output += current;
      }
      continue;
    }
    if (quote) {
      output += current;
      if (escaped) escaped = false;
      else if (current === '\\') escaped = true;
      else if (current === quote) quote = null;
      continue;
    }
    if (current === "'" || current === '"' || current === '`') {
      quote = current;
      output += current;
      continue;
    }
    if (current === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }
    if (current === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }
    output += current;
  }
  return output;
}

function extractCoverageExclusions(source, configPath, failures) {
  const exclusions = [];
  const coverageOpenings = /\bcoverage\s*:\s*\{/g;
  let coverageMatch;

  while ((coverageMatch = coverageOpenings.exec(source)) !== null) {
    const openingIndex = coverageMatch.index + coverageMatch[0].lastIndexOf('{');
    const closingIndex = findMatchingDelimiter(source, openingIndex, '{', '}');
    if (closingIndex < 0) {
      failures.push(`[${configPath}] Objeto coverage sin cierre válido.`);
      break;
    }

    const coverageBody = source.slice(openingIndex + 1, closingIndex);
    const arrayPattern = /\bexclude\s*:\s*\[/g;
    let arrayMatch;
    let foundArray = false;

    while ((arrayMatch = arrayPattern.exec(coverageBody)) !== null) {
      foundArray = true;
      const openingArrayIndex = arrayMatch.index + arrayMatch[0].lastIndexOf('[');
      const closingArrayIndex = findMatchingDelimiter(coverageBody, openingArrayIndex, '[', ']');
      if (closingArrayIndex < 0) {
        failures.push(`[${configPath}] Array exclude sin cierre válido.`);
        break;
      }
      const arrayBody = stripComments(coverageBody.slice(openingArrayIndex + 1, closingArrayIndex));
      const values = [...arrayBody.matchAll(/(['"])(.*?)\1/g)].map((match) => match[2].trim());
      const unsupported = arrayBody
        .replace(/(['"])(.*?)\1/g, '')
        .replace(/\.\.\.\s*\(\s*baseVitestConfig\.coverage(?:\?)?\.exclude\s*(?:\?\?|\|\|)\s*\[\s*\]\s*\)/g, '')
        .replace(/\.\.\.\s*\(?\s*baseVitestConfig\.coverage(?:\?)?\.exclude\s*\)?/g, '')
        .replace(/\?\?\s*\[\s*\]/g, '')
        .replace(/\|\|\s*\[\s*\]/g, '')
        .replace(/[\s,]/g, '');

      if (unsupported) {
        failures.push(`[${configPath}] Exclusion de cobertura no estática; use patrones literales y registre la justificación.`);
      }

      for (const pattern of values) {
        if (pattern && !BASELINE_COVERAGE_EXCLUDES.has(pattern)) {
          exclusions.push({ config: configPath, pattern });
        }
      }
      arrayPattern.lastIndex = closingArrayIndex + 1;
    }

    if (!foundArray && /\bexclude\b/.test(coverageBody)) {
      failures.push(`[${configPath}] Exclude de coverage debe ser un array literal auditable.`);
    }
    coverageOpenings.lastIndex = closingIndex + 1;
  }

  return exclusions;
}

async function listVitestConfigs(repositoryRoot) {
  const configPaths = [];
  const baseConfigPath = path.join(repositoryRoot, 'vitest.base.ts');
  try {
    await fs.access(baseConfigPath);
    configPaths.push(baseConfigPath);
  } catch {
    // La configuración base es opcional en fixtures aislados.
  }

  async function visit(directory) {
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error?.code === 'ENOENT') return;
      throw error;
    }

    for (const entry of entries) {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORY_NAMES.has(entry.name)) await visit(absolutePath);
      } else if (entry.isFile() && /^vitest\.config\.(?:[cm]?[jt]s)$/.test(entry.name)) {
        configPaths.push(absolutePath);
      }
    }
  }

  for (const directory of ['apps', 'packages']) {
    await visit(path.join(repositoryRoot, directory));
  }
  return [...new Set(configPaths)].sort();
}

function validateDebtEntry(entry, index, repositoryRoot, today, failures, ids) {
  const id = String(entry?.id ?? '').trim();
  const file = normalizeRelativePath(entry?.file);
  const pattern = String(entry?.pattern ?? '').trim();
  const owner = String(entry?.owner ?? '').trim();
  const reason = String(entry?.reason ?? '').trim();
  const status = String(entry?.status ?? '').trim();
  const dueDate = String(entry?.dueDate ?? '').trim();

  if (!id || !file || !pattern || !owner || !reason || !status) {
    failures.push(`[entry ${index + 1}] Entrada incompleta (id, file, pattern, owner, status y reason son obligatorios).`);
    return;
  }
  if (!VALID_DEBT_STATUSES.has(status)) {
    failures.push(`[${id}] Estado inválido: ${status}. Use temporary o resolved.`);
    return;
  }
  if (ids.has(id)) failures.push(`[${id}] ID de deuda duplicado.`);
  ids.add(id);

  const absolutePath = resolveLexicallyInsideRepo(repositoryRoot, file);
  if (!absolutePath) {
    failures.push(`[${id}] La ruta está fuera del repositorio: ${file}`);
    return;
  }
  if (status === 'temporary') {
    const parsedDueDate = parseIsoDate(dueDate);
    if (!parsedDueDate) {
      failures.push(`[${id}] dueDate inválida: ${dueDate}`);
    } else if (today > parsedDueDate) {
      failures.push(`[${id}] Deuda vencida (${dueDate}) owner=${owner} file=${file}`);
    }
  } else if (dueDate && !parseIsoDate(dueDate)) {
    failures.push(`[${id}] dueDate inválida: ${dueDate}`);
  }

}

async function validateDebtFiles(entries, repositoryRoot, failures) {
  for (const entry of entries) {
    const id = String(entry?.id ?? '').trim() || 'sin-id';
    const file = normalizeRelativePath(entry?.file);
    const pattern = String(entry?.pattern ?? '').trim();
    const absolutePath = await resolveExistingPathInsideRepo(repositoryRoot, file);
    if (!absolutePath) {
      failures.push(`[${id}] La ruta resuelve fuera del repositorio: ${file}`);
      continue;
    }
    let content;
    try {
      content = await fs.readFile(absolutePath, 'utf8');
    } catch {
      failures.push(`[${id}] Archivo no encontrado: ${file}`);
      continue;
    }
    if (!pattern || !content.includes(pattern)) {
      failures.push(`[${id}] Patrón no encontrado en ${file}: ${pattern}`);
    }
  }
}

async function collectConfiguredExclusions(repositoryRoot, failures) {
  const files = await listVitestConfigs(repositoryRoot);
  const exclusions = [];
  for (const absolutePath of files) {
    const relativePath = path.relative(repositoryRoot, absolutePath).split(path.sep).join('/');
    let source;
    try {
      source = await fs.readFile(absolutePath, 'utf8');
    } catch (error) {
      failures.push(`[${relativePath}] No se pudo leer configuración Vitest: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    exclusions.push(...extractCoverageExclusions(source, relativePath, failures));
  }
  return exclusions;
}

async function validateActiveExclusions(registry, repositoryRoot, failures) {
  const actual = await collectConfiguredExclusions(repositoryRoot, failures);
  const declaredByKey = new Map();

  for (const [index, record] of registry.entries()) {
    const config = normalizeRelativePath(record?.config);
    const pattern = String(record?.pattern ?? '').trim();
    const owner = String(record?.owner ?? '').trim();
    const reason = String(record?.reason ?? '').trim();
    const test = normalizeRelativePath(record?.test);
    if (!config || !pattern || !owner || !reason || !test) {
      failures.push(`[active exclusion ${index + 1}] config, pattern, owner, reason y test son obligatorios.`);
      continue;
    }

    const key = `${config}::${pattern}`;
    if (declaredByKey.has(key)) failures.push(`[${key}] Registro activo duplicado.`);
    declaredByKey.set(key, record);

    const configPath = await resolveExistingPathInsideRepo(repositoryRoot, config);
    if (!configPath) {
      failures.push(`[${key}] Configuración no encontrada o fuera del repositorio.`);
    } else {
      try {
        await fs.access(configPath);
      } catch {
        failures.push(`[${key}] Configuración no encontrada: ${config}`);
      }
    }
    const testPath = await resolveExistingPathInsideRepo(repositoryRoot, test);
    if (!testPath) {
      failures.push(`[${key}] Prueba no encontrada o fuera del repositorio: ${test}`);
    } else if (!/\.(?:test|spec)\.(?:[cm]?[jt]sx?)$/.test(test)) {
      failures.push(`[${key}] La ruta de verificación no es un archivo test/spec: ${test}`);
    } else {
      try {
        await fs.access(testPath);
      } catch {
        failures.push(`[${key}] Prueba no encontrada: ${test}`);
      }
    }
  }

  const actualKeys = new Set(actual.map(({ config, pattern }) => `${config}::${pattern}`));
  for (const { config, pattern } of actual) {
    const key = `${config}::${pattern}`;
    if (!declaredByKey.has(key)) failures.push(`[${key}] Exclusión de código activa sin registro activo.`);
  }
  for (const key of declaredByKey.keys()) {
    if (!actualKeys.has(key)) failures.push(`[${key}] Registro de exclusión activo obsoleto: ya no aparece en Vitest.`);
  }
  return actual.length;
}

export async function validateCoverageExclusions({ repositoryRoot = rootDir, debt, today = todayUtcDate() } = {}) {
  const failures = [];
  if (!debt || typeof debt !== 'object' || Array.isArray(debt)) {
    return { ok: false, failures: ['El registro de deuda debe ser un objeto JSON.'], entryCount: 0, activeExclusionCount: 0 };
  }
  if (debt.version !== 2) failures.push(`Versión de registro inválida: ${String(debt.version)}; se requiere 2.`);
  if (!Array.isArray(debt.entries)) failures.push('El registro entries debe ser un array.');
  if (!Array.isArray(debt.activeExclusions)) failures.push('El registro activeExclusions debe ser un array.');

  const entries = Array.isArray(debt.entries) ? debt.entries : [];
  const activeExclusions = Array.isArray(debt.activeExclusions) ? debt.activeExclusions : [];
  const seenIds = new Set();
  entries.forEach((entry, index) => validateDebtEntry(entry, index, repositoryRoot, today, failures, seenIds));
  await validateDebtFiles(entries, repositoryRoot, failures);
  const activeExclusionCount = await validateActiveExclusions(activeExclusions, repositoryRoot, failures);

  return {
    ok: failures.length === 0,
    failures,
    entryCount: entries.length,
    activeExclusionCount
  };
}

async function main() {
  let debt;
  try {
    const raw = await fs.readFile(debtFile, 'utf8');
    debt = JSON.parse(raw);
  } catch (error) {
    console.error(`[coverage-exclusions-debt] No se pudo leer ${path.relative(rootDir, debtFile)}: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }

  const result = await validateCoverageExclusions({ repositoryRoot: rootDir, debt });
  if (!result.ok) {
    console.error('[coverage-exclusions-debt] FALLO: deuda o exclusiones activas inválidas.');
    for (const failure of result.failures) console.error(`  - ${failure}`);
    process.exitCode = 1;
    return;
  }

  console.log(`[coverage-exclusions-debt] OK (${result.entryCount} deudas históricas; ${result.activeExclusionCount} exclusiones activas verificadas)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('[coverage-exclusions-debt] Error fatal:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

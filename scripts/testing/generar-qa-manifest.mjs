#!/usr/bin/env node
/**
 * generar-qa-manifest
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * generar-qa-manifest
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * generar-qa-manifest
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REQUIRED_QA_ARTIFACTS } from '../release/required-qa-artifacts.mjs';

const outPath = path.resolve(process.cwd(), 'reports/qa/latest/manifest.json');

const artefactosBase = [
  'reports/qa/latest/dataset-prodlike.json',
  'reports/qa/latest/e2e-docente-alumno.json',
  'reports/qa/latest/global-grade.json',
  'reports/qa/latest/evaluaciones-policy.json',
  'reports/qa/latest/evaluaciones-e2e.json',
  'reports/qa/latest/pdf-print.json',
  'reports/qa/latest/ux-visual.json',
  'reports/qa/latest/clean-architecture.json'
];

const artefactosVisuales = [
  'reports/qa/latest/gui-screen-matrix.json',
  ...[
    'gui-admin-dashboard-desktop-lg.png',
    'gui-admin-dashboard-mobile.png',
    'gui-admin-tenants-desktop-lg.png',
    'gui-admin-tenants-mobile.png',
    'gui-alumno-login-desktop-lg.png',
    'gui-alumno-login-mobile.png',
    'gui-alumno-resultados-desktop-lg.png',
    'gui-alumno-resultados-mobile.png',
    'gui-docente-alumnos-desktop-lg.png',
    'gui-docente-alumnos-mobile.png',
    'gui-docente-banco-desktop-lg.png',
    'gui-docente-banco-mobile.png',
    'gui-docente-calificaciones-desktop-lg.png',
    'gui-docente-calificaciones-mobile.png',
    'gui-docente-cuenta-desktop-lg.png',
    'gui-docente-cuenta-mobile.png',
    'gui-docente-entrega-desktop-lg.png',
    'gui-docente-entrega-mobile.png',
    'gui-docente-evaluaciones-desktop-lg.png',
    'gui-docente-evaluaciones-mobile.png',
    'gui-docente-login-desktop-lg.png',
    'gui-docente-login-mobile.png',
    'gui-docente-periodos-desktop-lg.png',
    'gui-docente-periodos-mobile.png',
    'gui-docente-plantillas-desktop-lg.png',
    'gui-docente-plantillas-mobile.png',
    'gui-docente-rehidratacion-desktop-lg.png',
    'gui-docente-rehidratacion-mobile.png',
    'gui-docente-sincronizacion-desktop-lg.png',
    'gui-docente-sincronizacion-mobile.png'
  ].map((name) => `reports/qa/latest/${name}`)
];

const artefactos = [...artefactosBase, ...artefactosVisuales];
const rutasReportesRequeridos = new Set(REQUIRED_QA_ARTIFACTS.map((id) => `reports/qa/latest/${id}.json`));
const esShaGitValido = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value);

export function crearQaManifest(
  items,
  commit,
  generadoEn = new Date().toISOString(),
  sourceTree = { workingTreeClean: false, dirtyPathCount: null }
) {
  const faltantes = items.filter((item) => !item.existe).map((item) => item.archivo);
  const obsoletos = items
    .filter((item) => rutasReportesRequeridos.has(item.archivo)
      && item.existe
      && (!esShaGitValido(commit) || !esShaGitValido(item.commit) || item.commit.toLowerCase() !== commit.toLowerCase()))
    .map((item) => item.archivo);
  const estado = faltantes.length > 0
    ? 'missing-artifacts'
    : obsoletos.length > 0
      ? 'stale-artifacts'
      : 'ok';
  return {
    faltantes,
    obsoletos,
    payload: {
      version: '1',
      generadoEn,
      commit: esShaGitValido(commit) ? commit.toLowerCase() : null,
      workingTreeClean: sourceTree.workingTreeClean === true,
      dirtyPathCount: sourceTree.dirtyPathCount,
      obsoletos,
      artefactos: items,
      resumen: {
        total: items.length,
        presentes: items.length - faltantes.length,
        faltantes: faltantes.length,
        obsoletos: obsoletos.length,
        estado
      }
    }
  };
}

export function contarCambiosFuente(paths) {
  return paths.filter((filePath) => {
    const normalized = String(filePath).replace(/\\/g, '/').replace(/^\.\//, '');
    return !/(^|\/)reports\/qa\/latest\//.test(normalized)
      && !/(^|\/)output\/qa\//.test(normalized)
      && !/(^|\/)storage\/omr_debug\//.test(normalized);
  }).length;
}

export function inspectSourceTree(cwd = process.cwd()) {
  const staged = spawnSync('git', ['diff', '--cached', '--name-only', '-z', 'HEAD', '--'], { cwd, encoding: 'utf8' });
  const unstagedSemantic = spawnSync('git', ['diff', '--ignore-cr-at-eol', '--name-only', '-z'], { cwd, encoding: 'utf8' });
  const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], { cwd, encoding: 'utf8' });
  if (staged.status !== 0 || unstagedSemantic.status !== 0 || untracked.status !== 0) {
    return { workingTreeClean: false, dirtyPathCount: null };
  }
  const changedPaths = [staged.stdout || '', unstagedSemantic.stdout || '', untracked.stdout || '']
    .flatMap((output) => output.split('\0'))
    .filter(Boolean);
  const dirtyPathCount = contarCambiosFuente([...new Set(changedPaths)]);
  return { workingTreeClean: dirtyPathCount === 0, dirtyPathCount };
}

export async function getInfo(file, cwd = process.cwd()) {
  const abs = path.resolve(cwd, file);
  try {
    const stat = await fs.stat(abs);
    const item = {
      archivo: file,
      existe: true,
      bytes: stat.size,
      actualizadoEn: stat.mtime.toISOString()
    };
    if (rutasReportesRequeridos.has(file)) {
      try {
        const report = JSON.parse(await fs.readFile(abs, 'utf8'));
        item.commit = typeof report?.commit === 'string' ? report.commit.trim().toLowerCase() : null;
      } catch {
        item.commit = null;
      }
    }
    return item;
  } catch {
    return {
      archivo: file,
      existe: false
    };
  }
}

async function main() {
  const revision = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
  const commit = revision.status === 0 ? (revision.stdout || '').trim() : null;
  const sourceTree = inspectSourceTree();
  const items = [];
  for (const file of artefactos) {
    items.push(await getInfo(file));
  }
  const generadoEn = new Date().toISOString();
  const { payload, faltantes, obsoletos } = crearQaManifest(items, commit, generadoEn, sourceTree);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  if (faltantes.length > 0) {
    process.stderr.write(`[qa-manifest] ERROR missing artifacts (${faltantes.length}): ${faltantes.join(', ')}\n`);
    process.stderr.write(`[qa-manifest] Manifest generated -> ${outPath}\n`);
    process.exit(1);
  }
  if (obsoletos.length > 0) {
    process.stderr.write(`[qa-manifest] ERROR stale artifacts (${obsoletos.length}): ${obsoletos.join(', ')}\n`);
    process.stderr.write(`[qa-manifest] Manifest generated -> ${outPath}\n`);
    process.exit(1);
  }
  process.stdout.write(`[qa-manifest] OK -> ${outPath}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`[qa-manifest] ERROR: ${String(error?.message || error)}\n`);
    process.exit(1);
  });
}

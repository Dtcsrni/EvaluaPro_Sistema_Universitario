#!/usr/bin/env node
/**
 * start-frontend-e2e-server
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * start-frontend-e2e-server
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * start-frontend-e2e-server
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { assertE2ESandboxPath } from './e2e-sandbox.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');
const frontendDir = path.join(rootDir, 'apps', 'frontend');

function getArg(name, fallback = '') {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  return process.argv[index + 1] ?? fallback;
}

const port = String(getArg('--port', '4173')).trim() || '4173';
const destino = String(getArg('--destino', 'docente')).trim() || 'docente';
const safeDestino = destino.replace(/[^a-z0-9_-]/gi, '-');
// Cada servidor E2E necesita una salida propia: Vite no debe compartir ni
// sobrescribir estáticos entre builds concurrentes de docente/alumno/admin.
const outDir = `dist-e2e-${safeDestino}-${process.pid}-${Date.now()}`;
const buildRoot = String(process.env.E2E_FRONTEND_BUILD_ROOT || '').trim();
const outPath = buildRoot ? path.join(path.resolve(buildRoot), outDir) : path.join(frontendDir, outDir);
const scratchRoot = String(process.env.E2E_SCRATCH_ROOT || '').trim();
const runId = String(process.env.E2E_RUN_ID || '').trim();
const envDir = String(process.env.E2E_ENV_DIR || '').trim();
if (buildRoot) {
  if (!scratchRoot || !runId || !envDir) throw new Error('El build frontend E2E requiere sandbox marcado y E2E_ENV_DIR.');
  assertE2ESandboxPath({ root: scratchRoot, runId, targetPath: path.resolve(buildRoot) });
  fs.mkdirSync(buildRoot, { recursive: false });
  assertE2ESandboxPath({ root: scratchRoot, runId, targetPath: path.resolve(envDir) });
  assertE2ESandboxPath({ root: scratchRoot, runId, targetPath: path.resolve(buildRoot, outDir) });
}
let activeProcess = null;

const npmCommand = process.platform === 'win32' ? process.execPath : 'npm';
const npmPrefix = process.platform === 'win32'
  ? [path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')]
  : [];
const env = { ...process.env };
if (buildRoot) {
  for (const key of Object.keys(env)) {
    if (key.startsWith('VITE_')) delete env[key];
  }
  env.DOTENV_CONFIG_PATH = path.join(scratchRoot, 'e2e-empty.env');
  env.VITE_EVALUAPRO_MODE = 'test';
  if (process.env.VITE_PORTAL_BASE_URL) env.VITE_PORTAL_BASE_URL = process.env.VITE_PORTAL_BASE_URL;
  if (process.env.VITE_API_BASE_URL) env.VITE_API_BASE_URL = process.env.VITE_API_BASE_URL;
}
env.VITE_APP_DESTINO = destino;
env.VITE_DISABLE_PWA = '1';

function cleanOutput() {
  try {
    if (buildRoot) assertE2ESandboxPath({ root: scratchRoot, runId, targetPath: outPath });
    fs.rmSync(outPath, { recursive: true, force: true });
  } catch {
    // La limpieza es best-effort; nunca oculta el resultado del proceso E2E.
  }
}

process.once('exit', cleanOutput);
process.once('SIGINT', () => {
  if (activeProcess && !activeProcess.killed) activeProcess.kill('SIGINT');
  cleanOutput();
  process.exit(130);
});
process.once('SIGTERM', () => {
  if (activeProcess && !activeProcess.killed) activeProcess.kill('SIGTERM');
  cleanOutput();
  process.exit(143);
});

const npmArgs = ['-C', frontendDir];

const build = spawn(npmCommand, [...npmPrefix, ...npmArgs, 'run', 'build', '--', '--outDir', outPath, ...(buildRoot ? ['--mode', 'test'] : [])], {
  stdio: 'inherit',
  shell: false,
  env
});
activeProcess = build;

build.on('exit', (code, signal) => {
  if (signal) {
    process.exit(1);
  }
  if ((code ?? 1) !== 0) {
    cleanOutput();
    process.exit(code ?? 1);
  }

  const previewArgs = [...npmPrefix, ...npmArgs, 'run', 'preview', '--', '--host', '127.0.0.1', '--port', port, '--outDir', outPath];
  // Permite aislar una ejecución local si Vite dejó un lock huérfano que no
  // puede validar por permisos del proceso; el puerto sigue siendo explícito.
  if (process.env.E2E_VITE_BYPASS_LOCK === '1') previewArgs.push('--bypass-lock');
  const child = spawn(npmCommand, previewArgs, {
    stdio: 'inherit',
    shell: false,
    env
  });
  activeProcess = child;

  child.on('exit', (childCode, childSignal) => {
    cleanOutput();
    if (childSignal) {
      process.exit(1);
    }
    process.exit(childCode ?? 0);
  });
});

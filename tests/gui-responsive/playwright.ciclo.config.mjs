import path from 'node:path';
import fs from 'node:fs';
import process from 'node:process';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { assertE2ESandboxPath, createE2ESandbox, resolveE2EPorts } from '../../scripts/testing/e2e-sandbox.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sandbox = createE2ESandbox({
  baseRoot: process.env.E2E_SCRATCH_ROOT || path.join(process.env.TEMP || os.tmpdir(), 'evaluapro-e2e-cycle'),
  allowedRoots: [os.tmpdir(), process.env.RUNNER_TEMP, process.env.TEMP, process.env.TMP],
  ...(process.env.E2E_RUN_ID ? { runId: process.env.E2E_RUN_ID } : {})
});
const ports = resolveE2EPorts(sandbox.runId, {
  docenteApi: process.env.E2E_DOCENTE_API_PORT,
  docenteWeb: process.env.E2E_DOCENTE_WEB_PORT,
  portalApi: process.env.E2E_PORTAL_API_PORT,
  alumnoWeb: process.env.E2E_ALUMNO_WEB_PORT
});
const docenteWebPort = ports.docenteWeb;
const docenteApiPort = ports.docenteApi;
const portalApiPort = ports.portalApi;
const alumnoWebPort = ports.alumnoWeb;
const scratchRoot = sandbox.root;
const e2eJwtSecret = randomBytes(32).toString('hex');
process.env.E2E_RUN_ID = sandbox.runId;
process.env.E2E_SCRATCH_ROOT = scratchRoot;
process.env.E2E_JWT_SECRETO = e2eJwtSecret;
process.env.E2E_DOCENTE_API_PORT = String(docenteApiPort);
process.env.E2E_DOCENTE_WEB_PORT = String(docenteWebPort);
process.env.E2E_PORTAL_API_PORT = String(portalApiPort);
process.env.E2E_ALUMNO_WEB_PORT = String(alumnoWebPort);
const e2eDatabasePath = path.join(scratchRoot, 'evaluapro.db');
const e2ePortalDatabasePath = path.join(scratchRoot, 'portal.db');
const e2eDocenteWebDist = path.join(scratchRoot, 'dist-docente');
const e2eLogsRoot = path.join(scratchRoot, 'logs');
const e2eScreenshotRoot = path.join(scratchRoot, 'screenshots');
const e2eEnvDir = path.join(scratchRoot, 'frontend-env');
assertE2ESandboxPath({ root: scratchRoot, runId: sandbox.runId, targetPath: e2eEnvDir });
fs.mkdirSync(e2eEnvDir, { recursive: false });
process.env.E2E_ENV_DIR = e2eEnvDir;
fs.mkdirSync(e2eScreenshotRoot, { recursive: true });
process.env.E2E_SCREENSHOT_DIR = e2eScreenshotRoot;

export default defineConfig({
  testDir: __dirname,
  testMatch: ['**/ciclo-completo.spec.ts', '**/journey-docente-integral.spec.ts', '**/banco-reactivos.spec.ts'],
  outputDir: process.env.E2E_PLAYWRIGHT_OUTPUT_DIR ?? path.join(scratchRoot, `results-${process.pid}`),
  timeout: 90_000,
  retries: 0,
  workers: 1,
  globalSetup: path.join(__dirname, 'e2e-global-setup.mjs'),
  use: { baseURL: `http://127.0.0.1:${docenteWebPort}`, browserName: 'chromium', ...(process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {}), headless: true, viewport: { width: 1920, height: 1080 }, actionTimeout: 20_000, navigationTimeout: 30_000 },
  reporter: [['list']],
  webServer: [
    {
      command: 'node ../../scripts/start-docente-native.mjs',
      url: `http://127.0.0.1:${docenteWebPort}`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        EVALUAPRO_E2E_BUILD: '1',
        E2E_RUN_ID: sandbox.runId,
        E2E_SCRATCH_ROOT: scratchRoot,
        E2E_ENV_DIR: e2eEnvDir,
        REQUIRE_GOOGLE_OAUTH: '0',
        E2E_DOCENTE_SQLITE_PATH: e2eDatabasePath,
        E2E_PORTAL_DATABASE_PATH: e2ePortalDatabasePath,
        E2E_PORTAL_API_PORT: String(portalApiPort),
        E2E_DOCENTE_WEB_DIST: e2eDocenteWebDist,
        E2E_LOGS_DIR: e2eLogsRoot,
        E2E_SCREENSHOT_DIR: e2eScreenshotRoot,
        E2E_DISABLE_PORTAL: process.env.E2E_DISABLE_PORTAL || '0',
        E2E_SKIP_BACKEND_BUILD: process.env.E2E_SKIP_BACKEND_BUILD || '0',
        PUERTO_API: String(docenteApiPort),
        PUERTO_WEB: String(docenteWebPort),
        CORS_ORIGENES: `http://127.0.0.1:${docenteWebPort},http://localhost:${docenteWebPort},http://127.0.0.1:${alumnoWebPort}`,
        E2E_JWT_SECRETO: e2eJwtSecret
      },
      stdout: 'pipe',
      stderr: 'pipe'
    },
    ...(process.env.E2E_START_ALUMNO_SERVER === '0' ? [] : [{
      command: `node ../../scripts/testing/start-frontend-e2e-server.mjs --port ${alumnoWebPort} --destino alumno`,
      url: `http://127.0.0.1:${alumnoWebPort}`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        VITE_PORTAL_BASE_URL: `http://127.0.0.1:${portalApiPort}/api/portal`,
        E2E_PORTAL_DATABASE_PATH: e2ePortalDatabasePath,
        E2E_FRONTEND_BUILD_ROOT: path.join(scratchRoot, 'dist-alumno'),
        E2E_ENV_DIR: e2eEnvDir,
        E2E_RUN_ID: sandbox.runId,
        E2E_SCRATCH_ROOT: scratchRoot,
        E2E_SCREENSHOT_DIR: e2eScreenshotRoot
      },
      stdout: 'pipe',
      stderr: 'pipe'
    }])
  ]
});

#!/usr/bin/env node
/**
 * start-docente-native
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * start-docente-native
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * Arranca el flavor docente-local con API Node + Web docente preview.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  cargarVariablesEnvDesdeArchivo,
  leerVariablesEnvDesdeArchivo,
  obtenerClavesEnvAutoritativas,
  obtenerClavesEnvIgnorar,
  obtenerClavesEnvLimpiarSiAusentes,
  leerBuildInfoInstalado,
  resolverContextoEnvRuntime
} from './runtime-env.mjs';
import { createNativeProcessLog } from './native-process-log.mjs';
import {
  assertE2ESandboxPath,
  assertFreshE2ESandboxFile,
  resolveE2EPorts
} from './testing/e2e-sandbox.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const esE2E = process.env.EVALUAPRO_E2E_BUILD === '1';
const e2eRunId = String(process.env.E2E_RUN_ID || '').trim();
const e2eScratchRoot = String(process.env.E2E_SCRATCH_ROOT || '').trim();
const e2ePorts = esE2E ? resolveE2EPorts(e2eRunId, {
  docenteApi: process.env.E2E_DOCENTE_API_PORT,
  docenteWeb: process.env.E2E_DOCENTE_WEB_PORT,
  portalApi: process.env.E2E_PORTAL_API_PORT,
  alumnoWeb: process.env.E2E_ALUMNO_WEB_PORT
}) : null;

function assertE2ERunDirectory(targetPath) {
  if (!esE2E || !e2eScratchRoot) throw new Error('El E2E requiere E2E_SCRATCH_ROOT y un run marcado.');
  return assertE2ESandboxPath({ root: e2eScratchRoot, runId: e2eRunId, targetPath });
}

function resolveFreshE2EDatabase(configuredPath, fileName) {
  const databasePath = path.resolve(String(configuredPath || path.join(e2eScratchRoot, fileName)));
  if (path.dirname(databasePath) !== path.resolve(e2eScratchRoot)) {
    throw new Error(`La base E2E ${fileName} debe estar directamente dentro del sandbox de esta corrida.`);
  }
  return assertFreshE2ESandboxFile({
    root: e2eScratchRoot,
    runId: e2eRunId,
    targetPath: databasePath,
    fileName
  });
}

if (esE2E) {
  if (process.env.NODE_ENV !== 'test') throw new Error('EVALUAPRO_E2E_BUILD requiere NODE_ENV=test.');
  assertE2ERunDirectory(path.join(e2eScratchRoot, '.identity-check'));
  const logsTarget = path.resolve(String(process.env.E2E_LOGS_DIR || path.join(e2eScratchRoot, 'logs')));
  assertE2ERunDirectory(logsTarget);
  const envDir = path.resolve(String(process.env.E2E_ENV_DIR || ''));
  if (!process.env.E2E_ENV_DIR) throw new Error('El E2E requiere E2E_ENV_DIR aislado.');
  assertE2ERunDirectory(envDir);
  if (fs.existsSync(envDir)) {
    const stat = fs.lstatSync(envDir);
    if (!stat.isDirectory() || stat.isSymbolicLink() || fs.readdirSync(envDir).length > 0) {
      throw new Error('E2E_ENV_DIR debe ser un directorio aislado vacío.');
    }
  } else {
    fs.mkdirSync(envDir, { recursive: false });
  }
  process.env.E2E_ENV_DIR = envDir;
  const emptyDotenvPath = path.join(e2eScratchRoot, 'e2e-empty.env');
  assertFreshE2ESandboxFile({ root: e2eScratchRoot, runId: e2eRunId, targetPath: emptyDotenvPath, fileName: 'e2e-empty.env' });
  fs.writeFileSync(emptyDotenvPath, '', { flag: 'wx' });
  process.env.DOTENV_CONFIG_PATH = emptyDotenvPath;
}

const logsDir = path.resolve(esE2E ? (process.env.E2E_LOGS_DIR || path.join(e2eScratchRoot, 'logs')) : path.join(root, 'logs'));
fs.mkdirSync(logsDir, { recursive: true });

function loadRuntimeEnv() {
  // Los E2E usan solo variables explícitas del runner y nunca leen el `.env`
  // del checkout, que puede contener credenciales o rutas del entorno docente.
  if (esE2E) {
    const e2eJwt = String(process.env.E2E_JWT_SECRETO || '').trim();
    if (e2eJwt.length < 32) throw new Error('El E2E requiere un secreto JWT temporal independiente de producción.');
    for (const key of Object.keys(process.env)) {
      if (/(SECRET|SECRETO|TOKEN|API_KEY|PASSWORD|PRIVATE_KEY|CREDENTIAL|DATABASE_URL)$/i.test(key) && key !== 'E2E_JWT_SECRETO') {
        delete process.env[key];
      }
    }
    // El ID OAuth es público y no coincide con el filtro de secretos, pero en E2E
    // no debe habilitar el proveedor que carga el script remoto de Google.
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    process.env.JWT_SECRETO = e2eJwt;
    process.env.CLASSROOM_ENABLED = '0';
    process.env.REQUIRE_GOOGLE_OAUTH = '0';
    delete process.env.E2E_JWT_SECRETO;
    process.env.NODE_ENV = 'test';
    process.env.EVALUAPRO_FLAVOR = 'docente-local-test';
    return;
  }
  const envPath = path.join(root, '.env');
  // El supervisor de escritorio puede vivir más que el `.env` instalado y
  // heredar valores ya obsoletos. En producción nativa local, el archivo es la
  // fuente de verdad para persistencia, autenticación y firmas OMR.
  const valoresInstalados = leerVariablesEnvDesdeArchivo(envPath);
  const runtime = resolverContextoEnvRuntime(valoresInstalados, process.env, {
    installedEnvPresent: fs.existsSync(envPath)
  });
  process.env.NODE_ENV = runtime.nodeEnv;
  process.env.EVALUAPRO_FLAVOR = runtime.flavor;
  cargarVariablesEnvDesdeArchivo(envPath, process.env, {
    overrideKeys: obtenerClavesEnvAutoritativas(runtime),
    clearMissingKeys: obtenerClavesEnvLimpiarSiAusentes(runtime),
    ignoreKeys: obtenerClavesEnvIgnorar(runtime)
  });
}

function loadBuildProvenance() {
  const buildInfo = leerBuildInfoInstalado(root);
  if (buildInfo) process.env.EVALUAPRO_BUILD_COMMIT = buildInfo.commit;
}

loadRuntimeEnv();
loadBuildProvenance();

// Una ejecución productiva siempre usa el SQLite canónico del equipo, incluso
// si el launcher se inició desde otro checkout. Dev y E2E reciben bases aisladas.
process.env.DATABASE_URL = runtimeConfig.databaseUrl;
process.env.BACKEND_DATABASE_URL = runtimeConfig.databaseUrl;
process.env.PUERTO_API = runtimeProfile === 'test'
  ? String(process.env.E2E_DOCENTE_API_PORT || runtimeConfig.puertos.api)
  : String(runtimeConfig.puertos.api);
process.env.PUERTO_WEB = runtimeProfile === 'test'
  ? String(process.env.E2E_DOCENTE_WEB_PORT || runtimeConfig.puertos.web)
  : String(runtimeConfig.puertos.web);

const origenesConfigurados = String(process.env.CORS_ORIGENES || `http://localhost:${runtimeConfig.puertos.web},http://127.0.0.1:${runtimeConfig.puertos.web}`)
  .split(',')
  .map((origen) => origen.trim())
  .filter(Boolean);
if (esE2E) {
  for (const port of [e2ePorts.docenteWeb, e2ePorts.alumnoWeb]) {
    const origin = `http://127.0.0.1:${port}`;
    if (!origenesConfigurados.includes(origin)) origenesConfigurados.push(origin);
  }
}

const env = {
  ...process.env,
  NODE_ENV: esE2E ? 'test' : (process.env.NODE_ENV || 'production'),
  EVALUAPRO_FLAVOR: esE2E ? 'docente-local-test' : (process.env.EVALUAPRO_FLAVOR || 'docente-local'),
  PUERTO_API: String(e2ePorts?.docenteApi ?? process.env.PUERTO_API ?? process.env.PORT ?? '4000'),
  PUERTO_WEB: String(e2ePorts?.docenteWeb ?? process.env.PUERTO_WEB ?? '4173'),
  CORS_ORIGENES: origenesConfigurados.join(',')
};

const embeddedNode = path.join(root, 'runtime', 'node', process.platform === 'win32' ? 'node.exe' : 'node');
const nodeCommand = fs.existsSync(embeddedNode) ? embeddedNode : process.execPath;
const children = new Map();
let stopping = false;

function prepareE2EDatabase() {
  if (process.env.EVALUAPRO_E2E_BUILD !== '1') return Promise.resolve();
  const databasePath = resolveFreshE2EDatabase(process.env.E2E_DOCENTE_SQLITE_PATH, 'evaluapro.db');
  const databaseUrl = `file:${databasePath.replace(/\\/g, '/')}`;
  const schemaPath = path.join(root, 'apps', 'backend', 'prisma', 'schema.prisma');
  const prismaEntry = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
  process.env.DATABASE_URL = databaseUrl;
  process.env.BACKEND_DATABASE_URL = databaseUrl;
  env.DATABASE_URL = databaseUrl;
  env.BACKEND_DATABASE_URL = databaseUrl;
  const schemaSqlPath = `${databasePath}.schema.sql`;
  assertFreshE2ESandboxFile({ root: e2eScratchRoot, runId: e2eRunId, targetPath: schemaSqlPath, fileName: 'evaluapro.db.schema.sql' });
  const bootstrapPath = path.join(root, 'scripts', 'prepare-docente-sqlite.mjs');
  return new Promise((resolve, reject) => {
    const diff = spawn(process.execPath, [
      prismaEntry,
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema',
      schemaPath,
      '--config',
      path.join(root, 'apps', 'backend', 'prisma.config.mjs'),
      '--script'
    ], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: databaseUrl, BACKEND_DATABASE_URL: databaseUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell: false
    });
    let stdout = '';
    let stderr = '';
    diff.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    diff.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    diff.once('error', reject);
    diff.once('exit', (code, signal) => {
      if (signal || code !== 0) {
        reject(new Error(`generación de esquema SQLite E2E falló (code=${code ?? 'null'} signal=${signal ?? 'none'}): ${stderr.trim()}`));
        return;
      }
      const start = stdout.indexOf('-- CreateTable');
      const end = stdout.lastIndexOf(';');
      const schemaSql = start >= 0 && end >= start ? stdout.slice(start, end + 1).trim() : stdout.trim();
      if (!schemaSql || !schemaSql.includes('CREATE TABLE')) {
        reject(new Error('generación de esquema SQLite E2E no produjo SQL válido'));
        return;
      }
      fs.writeFileSync(schemaSqlPath, schemaSql, 'utf8');
      const bootstrap = spawn(process.execPath, [bootstrapPath, '--database', databasePath, '--schema-sql', schemaSqlPath], {
        cwd: root,
        env: { ...process.env, DATABASE_URL: databaseUrl, BACKEND_DATABASE_URL: databaseUrl },
        stdio: 'inherit',
        windowsHide: true,
        shell: false
      });
      bootstrap.once('error', reject);
      bootstrap.once('exit', (bootstrapCode, bootstrapSignal) => {
        if (bootstrapSignal || bootstrapCode !== 0) {
          reject(new Error(`bootstrap SQLite E2E falló (code=${bootstrapCode ?? 'null'} signal=${bootstrapSignal ?? 'none'})`));
          return;
        }
        resolve();
      });
    });
  });
}

function prepareE2EPortalDatabase() {
  if (process.env.EVALUAPRO_E2E_BUILD !== '1' || process.env.E2E_DISABLE_PORTAL === '1') return Promise.resolve();
  const databasePath = resolveFreshE2EDatabase(process.env.E2E_PORTAL_DATABASE_PATH, 'portal.db');
  const databaseUrl = `file:${databasePath.replace(/\\/g, '/')}`;
  const schemaPath = path.join(root, 'apps', 'portal_alumno_cloud', 'prisma', 'schema.prisma');
  const prismaEntry = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
  process.env.PORTAL_DATABASE_URL = databaseUrl;
  env.PORTAL_DATABASE_URL = databaseUrl;
  const schemaSqlPath = `${databasePath}.schema.sql`;
  assertFreshE2ESandboxFile({ root: e2eScratchRoot, runId: e2eRunId, targetPath: schemaSqlPath, fileName: 'portal.db.schema.sql' });
  return new Promise((resolve, reject) => {
    const diff = spawn(process.execPath, [
      prismaEntry,
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema',
      schemaPath,
      '--config',
      path.join(root, 'apps', 'portal_alumno_cloud', 'prisma.config.mjs'),
      '--script'
    ], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: databaseUrl, PORTAL_DATABASE_URL: databaseUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell: false
    });
    let stdout = '';
    let stderr = '';
    diff.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    diff.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    diff.once('error', reject);
    diff.once('exit', (code, signal) => {
      if (signal || code !== 0) {
        reject(new Error(`generación de esquema portal E2E falló (code=${code ?? 'null'} signal=${signal ?? 'none'}): ${stderr.trim()}`));
        return;
      }
      const end = stdout.lastIndexOf(';');
      const schemaSql = end >= 0 ? stdout.slice(0, end + 1).trim() : stdout.trim();
      if (!schemaSql.includes('CREATE TABLE')) {
        reject(new Error('generación de esquema portal E2E no produjo SQL válido'));
        return;
      }
      fs.writeFileSync(schemaSqlPath, schemaSql, 'utf8');
      const execute = spawn(process.execPath, [prismaEntry, 'db', 'execute', '--file', schemaSqlPath, '--config', path.join(root, 'apps', 'portal_alumno_cloud', 'prisma.config.mjs')], {
        cwd: root,
        env: { ...process.env, DATABASE_URL: databaseUrl, PORTAL_DATABASE_URL: databaseUrl },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false
      });
      let executeErr = '';
      execute.stderr.on('data', (chunk) => { executeErr += chunk.toString(); });
      execute.once('error', reject);
      execute.once('exit', (executeCode, executeSignal) => {
        if (executeSignal || executeCode !== 0) reject(new Error(`bootstrap SQLite portal E2E falló (code=${executeCode ?? 'null'} signal=${executeSignal ?? 'none'}): ${executeErr.trim()}`));
        else resolve();
      });
    });
  });
}

function buildE2EFrontend() {
  if (process.env.EVALUAPRO_E2E_BUILD !== '1') return Promise.resolve();
  const npmCommand = process.platform === 'win32' ? process.execPath : 'npm';
  const npmArgsPrefix = process.platform === 'win32'
    ? [path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')]
    : [];
  const destino = 'docente';
  const outputDir = path.resolve(String(process.env.E2E_DOCENTE_WEB_DIST || path.join(e2eScratchRoot, 'dist-docente')).trim());
  assertE2ERunDirectory(outputDir);
  const frontendEnv = { ...process.env };
  for (const key of Object.keys(frontendEnv)) {
    if (key.startsWith('VITE_')) delete frontendEnv[key];
  }
  Object.assign(frontendEnv, {
    NODE_ENV: 'production',
    VITE_APP_DESTINO: destino,
    VITE_EVALUAPRO_MODE: 'test',
    VITE_DISABLE_PWA: '1',
    VITE_DISABLE_UPDATE_CHECK: '1',
    VITE_API_BASE_URL: `http://127.0.0.1:${env.PUERTO_API}/api`
  });
  return new Promise((resolve, reject) => {
    const build = spawn(npmCommand, [...npmArgsPrefix, '-C', path.join(root, 'apps', 'frontend'), 'run', 'build', '--', '--outDir', outputDir], {
      cwd: root,
      env: frontendEnv,
      stdio: 'inherit',
      windowsHide: true,
      shell: false
    });
    build.once('error', reject);
    build.once('exit', (code, signal) => {
      if (signal || code !== 0) {
        reject(new Error(`build E2E docente falló (code=${code ?? 'null'} signal=${signal ?? 'none'})`));
        return;
      }
      resolve();
    });
  });
}

function buildE2EBackend() {
  if (process.env.EVALUAPRO_E2E_BUILD !== '1' || process.env.E2E_SKIP_BACKEND_BUILD === '1') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const build = spawn(process.execPath, [
      path.join(root, 'node_modules', '@typescript', 'native', 'bin', 'tsc'),
      '--project',
      path.join(root, 'apps', 'backend', 'tsconfig.json')
    ], {
      cwd: root,
      env: { ...process.env },
      stdio: 'inherit',
      windowsHide: true,
      shell: false
    });
    build.once('error', reject);
    build.once('exit', (code, signal) => {
      if (signal || code !== 0) {
        reject(new Error(`build E2E backend falló (code=${code ?? 'null'} signal=${signal ?? 'none'})`));
        return;
      }
      resolve();
    });
  });
}

function launch(name, args, options = {}) {
  const proc = spawn(options.command || nodeCommand, args, {
    cwd: options.cwd || root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    shell: false
  });
  children.set(name, proc);
  const logPath = path.join(logsDir, `docente-native-${name}.log`);
  const log = createNativeProcessLog(logPath, {
    onError: ({ code }) => {
      try { process.stderr.write(`[docente-native] persistencia de log desactivada (${code}); los servicios continuaran.\n`); } catch { /* no detener servicios por el canal de diagnóstico */ }
    }
  });
  void log.write(`\n[${new Date().toISOString()}] start ${name}: node ${args.join(' ')}\n`);
  proc.stdout.on('data', (chunk) => {
    process.stdout.write(`[${name}] ${chunk}`);
    void log.write(chunk);
  });
  proc.stderr.on('data', (chunk) => {
    process.stderr.write(`[${name}] ${chunk}`);
    void log.write(chunk);
  });
  proc.on('exit', (code, signal) => {
    children.delete(name);
    void log.write(`[${new Date().toISOString()}] exit ${name}: code=${code ?? ''} signal=${signal ?? ''}\n`).then(() => log.close());
    if (!stopping) {
      console.error(`[docente-native] ${name} finalizo inesperadamente (code=${code ?? 'null'} signal=${signal ?? 'none'}).`);
      stopAll(code || 1);
    }
  });
  proc.on('error', (error) => {
    children.delete(name);
    void log.write(`[${new Date().toISOString()}] error ${name}: ${error.message}\n`).then(() => log.close());
    if (!stopping) stopAll(1);
  });
}

function stopAll(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const proc of children.values()) {
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/T', '/F', '/PID', String(proc.pid)], { windowsHide: true, stdio: 'ignore' });
      } else {
        proc.kill('SIGTERM');
      }
    } catch { /* el proceso puede haber terminado entre la comprobación y el cierre */ }
  }
  setTimeout(() => process.exit(exitCode), 700).unref();
}

function probeHttpEndpoint(url, timeoutMs = 900) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (responding, statusCode = 0) => {
      if (settled) return;
      settled = true;
      resolve({ responding, statusCode });
    };
    const request = http.get(url, { timeout: timeoutMs }, (response) => {
      response.resume();
      finish(true, Number(response.statusCode || 0));
    });
    request.once('timeout', () => request.destroy());
    request.once('error', () => finish(false));
  });
}

function isPortInUse(port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    let settled = false;
    const finish = (inUse) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(inUse);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(timeoutMs, () => finish(false));
  });
}

async function canLaunchHttpService(name, url, port) {
  const endpoint = await probeHttpEndpoint(url);
  if (endpoint.responding) {
    if (name === 'api') {
      let identidadActiva = '';
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/salud/ready`, { signal: AbortSignal.timeout(1500) });
        const payload = await response.json();
        identidadActiva = String(payload?.runtime?.databaseIdentity || '');
      } catch { /* versión antigua o servicio distinto: no se adopta */ }
      const identidadEsperada = createHash('sha256')
        .update(`${runtimeProfile}\n${runtimeConfig.databaseUrl}`)
        .digest('hex')
        .slice(0, 16);
      if (identidadActiva !== identidadEsperada) {
        throw new Error(`[docente-native] API activa en ${port} sin identidad de base coincidente; se rechaza adoptarla para evitar leer o escribir otra SQLite.`);
      }
    }
    console.warn(`[docente-native] ${name} ya responde en ${url}; se evita un segundo proceso.`);
    return false;
  }
  if (await isPortInUse(port)) {
    console.warn(`[docente-native] puerto ${port} ocupado para ${name}; se espera al proceso existente.`);
    return false;
  }
  return true;
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

async function main() {
  await prepareE2EDatabase();
  await prepareE2EPortalDatabase();
  await buildE2EBackend();
  await buildE2EFrontend();
  if (process.env.EVALUAPRO_E2E_BUILD === '1') {
    process.env.DOCENTE_WEB_DIST = process.env.E2E_DOCENTE_WEB_DIST || 'apps/frontend/dist-e2e-docente';
    env.DOCENTE_WEB_DIST = process.env.DOCENTE_WEB_DIST;
    const portalApiPort = String(e2ePorts.portalApi);
    env.PUERTO_PORTAL = portalApiPort;
    env.PORTAL_API_KEY = 'e2e-local-portal-key';
    env.PORTAL_ALUMNO_URL = `http://127.0.0.1:${portalApiPort}`;
    env.PORTAL_ALUMNO_API_KEY = 'e2e-local-portal-key';
    env.PORTAL_DATABASE_URL = process.env.PORTAL_DATABASE_URL;
  }
  const apiPort = Number(env.PUERTO_API || 4000) || 4000;
  const webPort = Number(env.PUERTO_WEB || 4173) || 4173;
  // E2E prepara una base aislada y necesita ser dueño de sus procesos aunque
  // exista otro servicio local en los puertos por defecto.
  const reuseExistingServices = process.env.EVALUAPRO_E2E_BUILD !== '1';
  const launchApi = reuseExistingServices
    ? await canLaunchHttpService('api', `http://127.0.0.1:${apiPort}/api/salud`, apiPort)
    : true;
  if (launchApi) launch('api', [path.join('apps', 'backend', 'dist', 'index.js')]);
  if (process.env.EVALUAPRO_E2E_BUILD === '1' && process.env.E2E_DISABLE_PORTAL !== '1') {
    launch('portal', [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), path.join('apps', 'portal_alumno_cloud', 'src', 'index.ts')]);
  }
  const launchWeb = reuseExistingServices
    ? await canLaunchHttpService('web', `http://127.0.0.1:${webPort}/`, webPort)
    : true;
  if (launchWeb) launch('web', [path.join('scripts', 'serve-docente-static.mjs')]);
  if (children.size === 0 && process.env.EVALUAPRO_E2E_BUILD !== '1') {
    console.warn('[docente-native] API y web ya estaban ocupadas; se mantiene el supervisor activo.');
  }
}

main().catch((error) => {
  console.error(`[docente-native] ${error instanceof Error ? error.message : String(error)}`);
  stopAll(1);
});

// Mantener vivo el supervisor incluso si los servicios ya estaban levantados.
// El dashboard puede reiniciarlo si una de esas instancias deja de responder.
setInterval(() => {}, 60_000);

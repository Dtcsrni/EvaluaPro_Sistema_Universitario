/**
 * Endpoint de salud para monitoreo de API y base de datos.
 */
import { Router } from 'express';
import { createHash } from 'node:crypto';
import { prisma } from '../../infraestructura/baseDatos/sqlite.js';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import type { RespuestaLiveness, RespuestaReadiness, RespuestaSalud } from '../tipos/observabilidad.js';
import { exportarMetricasPrometheus } from '../observabilidad/metrics.js';
import {
  OMR_CANONICAL_CONTRACT_ID,
  OMR_CANONICAL_DISPLAY_LABEL,
  OMR_LAYOUT_RELEASE_VERSION,
  TEMPLATE_VERSION_CANONICA
} from '../../modulos/modulo_generacion_pdf/index.js';

const router = Router();
type TecnologiaVersion = { id: string; label: string; logoUrl: string; website: string };
type VersionMetadata = { appVersion: string; displayVersion: string };

function obtenerIdentidadRuntime() {
  const perfil = String(process.env.EVALUAPRO_RUNTIME_PROFILE || (process.env.NODE_ENV === 'production' ? 'prod' : 'dev'));
  const databaseUrl = String(process.env.BACKEND_DATABASE_URL || process.env.DATABASE_URL || '');
  const databaseIdentity = createHash('sha256').update(`${perfil}\n${databaseUrl}`).digest('hex').slice(0, 16);
  return { profile: perfil, databaseIdentity };
}

function leerPackageMetadata(raiz: string) {
  let appName = 'evaluapro';
  let appVersion = '0.0.0';
  let authorName = '';
  let repositoryUrl = '';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
    appName = String(pkg?.name || appName);
    appVersion = String(pkg?.version || appVersion);
    authorName = typeof pkg?.author === 'string'
      ? String(pkg.author)
      : String(pkg?.author?.name || '');
    repositoryUrl = String(pkg?.repository?.url || '').trim();
  } catch {
    // fallback
  }
  return { appName, appVersion, authorName, repositoryUrl };
}

function mapTecnologias(raw: unknown[]): TecnologiaVersion[] {
  return raw
    .map((item: unknown) => {
      const entry = item as Record<string, unknown>;
      return {
        id: String(entry.id || '').trim(),
        label: String(entry.label || '').trim(),
        logoUrl: String(entry.logoUrl || '').trim(),
        website: String(entry.website || '').trim()
      };
    })
    .filter((item: TecnologiaVersion) => item.id && item.label && item.logoUrl);
}

function leerCatalogoVersion(raiz: string, fallbackRepositoryUrl: string) {
  let repositoryUrl = fallbackRepositoryUrl;
  let technologies: TecnologiaVersion[] = [];
  try {
    const catalog = JSON.parse(fs.readFileSync(path.join(raiz, 'config', 'version-catalog.json'), 'utf8'));
    repositoryUrl = String(catalog?.repositoryUrl || repositoryUrl || '').trim();
    const rawTech = Array.isArray(catalog?.technologies) ? catalog.technologies : [];
    technologies = mapTecnologias(rawTech as unknown[]);
  } catch {
    // fallback
  }
  return { repositoryUrl, technologies };
}

function leerVersionMetadata(raiz: string, fallbackVersion: string): VersionMetadata {
  try {
    const raw = fs.readFileSync(path.join(raiz, 'config', 'app-version.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      appVersion: String(parsed?.version || fallbackVersion || '0.0.0'),
      displayVersion: String(parsed?.displayVersion || parsed?.version || fallbackVersion || '0.0.0')
    };
  } catch {
    return {
      appVersion: fallbackVersion || '0.0.0',
      displayVersion: fallbackVersion || '0.0.0'
    };
  }
}

function leerChangelog(raiz: string) {
  try {
    return fs.readFileSync(path.join(raiz, 'CHANGELOG.md'), 'utf8').slice(0, 24_000);
  } catch {
    return '';
  }
}

function buscarRaizRepo(inicio: string) {
  let actual = inicio;
  for (let i = 0; i < 10; i += 1) {
    const hasPkg = fs.existsSync(path.join(actual, 'package.json'));
    const hasChangelog = fs.existsSync(path.join(actual, 'CHANGELOG.md'));
    const hasVersionMetadata = fs.existsSync(path.join(actual, 'config', 'app-version.json'));
    if (hasPkg && (hasChangelog || hasVersionMetadata)) return actual;
    const next = path.dirname(actual);
    if (next === actual) break;
    actual = next;
  }
  return path.resolve(inicio, '../../../../..');
}

const raizRuntime = buscarRaizRepo(process.cwd());
const paqueteRuntime = leerPackageMetadata(raizRuntime);
const versionRuntime = leerVersionMetadata(raizRuntime, paqueteRuntime.appVersion);

export function obtenerVersionInfo() {
  const raiz = raizRuntime;
  const pkg = paqueteRuntime;
  const versionMeta = versionRuntime;
  const catalogo = leerCatalogoVersion(raiz, pkg.repositoryUrl);
  const changelog = leerChangelog(raiz);

  const developerName = String(process.env.EVALUAPRO_DEVELOPER_NAME || pkg.authorName || 'Equipo EvaluaPro').trim();
  const developerRole = String(process.env.EVALUAPRO_DEVELOPER_ROLE || 'Desarrollo').trim();

  return {
    app: {
      name: pkg.appName,
      version: versionMeta.appVersion,
      displayVersion: versionMeta.displayVersion
    },
    repositoryUrl: catalogo.repositoryUrl || 'https://github.com/Dtcsrni',
    technologies: catalogo.technologies,
    developer: {
      nombre: developerName || 'Equipo EvaluaPro',
      rol: developerRole || 'Desarrollo'
    },
    system: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      hostname: os.hostname(),
      env: process.env.NODE_ENV ?? 'production',
      uptimeSec: Math.floor(process.uptime()),
      generatedAt: new Date().toISOString()
    },
    omr: {
      contractId: OMR_CANONICAL_CONTRACT_ID,
      templateVersion: TEMPLATE_VERSION_CANONICA,
      layoutVersion: OMR_LAYOUT_RELEASE_VERSION,
      displayLabel: OMR_CANONICAL_DISPLAY_LABEL,
      oldVersionsOperational: false
    },
    changelog
  };
}

async function obtenerEstadoDb(): Promise<{ estado: number; textoEstado: string; lista: boolean }> {
  try {
    await prisma.$queryRawUnsafe("SELECT 1;");
    return { estado: 1, textoEstado: 'conectado', lista: true };
  } catch {
    return { estado: 0, textoEstado: 'desconectado', lista: false };
  }
}

router.get('/', async (_req, res) => {
  const { estado, textoEstado } = await obtenerEstadoDb();
  const payload: RespuestaSalud & { db: { estado: number; descripcion: string } } = {
    estado: 'ok',
    tiempoActivo: process.uptime(),
    db: { estado, descripcion: textoEstado }
  };
  res.json(payload);
});

router.get('/live', (_req, res) => {
  const payload: RespuestaLiveness = {
    estado: 'ok',
    tiempoActivo: process.uptime(),
    servicio: 'api-docente',
    env: process.env.NODE_ENV ?? 'production'
  };
  res.json(payload);
});

router.get('/e2e-identity', (_req, res) => {
  const runId = String(process.env.E2E_RUN_ID || '').trim();
  if (
    process.env.NODE_ENV !== 'test'
    || process.env.EVALUAPRO_E2E_BUILD !== '1'
    || !/^[a-zA-Z0-9_-]{8,100}$/.test(runId)
  ) {
    res.status(404).json({ error: { codigo: 'NO_ENCONTRADO', mensaje: 'Recurso no encontrado.' } });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ e2e: true, runId });
});

router.get('/ready', async (_req, res) => {
  const { estado, textoEstado, lista } = await obtenerEstadoDb();
  const ciclo = _req.app.locals.apiLifecycle as { state?: string } | undefined;
  const estadosValidos = ['starting', 'ready', 'draining', 'stopped'] as const;
  const estadoHost = estadosValidos.find((estadoValido) => estadoValido === ciclo?.state) ?? 'ready';
  const hostListo = estadoHost === 'ready';
  const listaTotal = lista && hostListo;
  const payload: RespuestaReadiness = {
    estado: listaTotal ? 'ok' : 'degradado',
    tiempoActivo: process.uptime(),
    dependencies: {
      host: { state: estadoHost, ready: hostListo },
      sqlite: {
        status: lista ? 'ok' : 'fail',
        ready: lista,
        state: estado,
        description: textoEstado
      }
    },
    dependencias: {
      db: {
        estado,
        descripcion: textoEstado,
        lista
      }
    }
  };
  res.status(listaTotal ? 200 : 503).json({ ...payload, runtime: obtenerIdentidadRuntime() });
});

router.get('/metrics', async (_req, res) => {
  const { estado } = await obtenerEstadoDb();
  const payload = `${exportarMetricasPrometheus()}\n\n# HELP evaluapro_db_ready_state Estado de conexión SQLite (0-1)\n# TYPE evaluapro_db_ready_state gauge\nevaluapro_db_ready_state ${estado}\n`;
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(payload);
});

router.get('/version-info', (_req, res) => {
  res.json(obtenerVersionInfo());
});

function esIpPrivada(ip: string) {
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (ip.startsWith('172.')) {
    const seg = Number(ip.split('.')[1] ?? -1);
    return seg >= 16 && seg <= 31;
  }
  return false;
}

function obtenerIpsLocales() {
  const hostEnv = String(process.env.HOST_IP || '').trim();
  const hostIp = /^[0-9.]+$/.test(hostEnv) ? hostEnv : '';
  const redes = os.networkInterfaces();
  const ips: string[] = [];
  for (const entradas of Object.values(redes)) {
    for (const item of entradas ?? []) {
      if (!item || item.internal) continue;
      if (item.family !== 'IPv4') continue;
      ips.push(item.address);
    }
  }
  const unicas = Array.from(new Set(ips));
  if (hostIp && !unicas.includes(hostIp)) {
    unicas.unshift(hostIp);
  }
  const privadas = unicas.filter((ip) => esIpPrivada(ip));
  const publicas = unicas.filter((ip) => !esIpPrivada(ip));
  const preferida = hostIp || privadas[0] || publicas[0] || null;
  return { ips: [...privadas, ...publicas], preferida };
}

router.get('/ip-local', (_req, res) => {
  res.json(obtenerIpsLocales());
});

router.get('/qr', async (req, res) => {
  const texto = typeof req.query.texto === 'string' ? req.query.texto.trim() : '';
  if (!texto) {
    res.status(400).json({ error: { codigo: 'QR_TEXTO_VACIO', mensaje: 'texto requerido' } });
    return;
  }
  try {
    const buffer = await QRCode.toBuffer(texto, {
      margin: 1,
      width: 360,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#FFFFFF' }
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buffer);
  } catch (error) {
    res.status(500).json({ error: { codigo: 'QR_FALLO', mensaje: error instanceof Error ? error.message : 'Error' } });
  }
});

export default router;

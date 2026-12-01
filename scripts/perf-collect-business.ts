/**
 * perf-collect-business
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { prepararEntornoPerfAislado } from './perf-test-env';

type Medicion = {
  service: 'backend';
  route: string;
  method: 'GET' | 'POST';
  iterations: number;
  warmup: number;
  failures: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
};

type DefRuta = {
  route: string;
  method: 'GET' | 'POST';
  expectedStatus: number;
  body?: Record<string, unknown>;
};

type Resultado = {
  generatedAt: string;
  node: string;
  iterations: number;
  warmup: number;
  profile: 'business-auth';
  results: Medicion[];
};

const rutasBase: DefRuta[] = [
  { route: '/api/examenes/plantillas', method: 'GET', expectedStatus: 200 },
  { route: '/api/examenes/generados', method: 'GET', expectedStatus: 200 },
  { route: '/api/periodos', method: 'GET', expectedStatus: 200 },
  { route: '/api/sincronizaciones', method: 'GET', expectedStatus: 200 },
  { route: '/api/omr/prevalidar-lote', method: 'POST', expectedStatus: 200 },
  { route: '/api/analiticas/lista-academica-csv?periodoId=507f1f77bcf86cd799439011', method: 'GET', expectedStatus: 200 }
];

function percentil(valores: number[], q: number): number {
  if (valores.length === 0) return 0;
  const idx = Math.max(0, Math.min(valores.length - 1, Math.ceil(q * valores.length) - 1));
  return valores[idx] ?? 0;
}

async function registrarDocente(app: { (): unknown } | unknown): Promise<string> {
  const correo = `perf_${Date.now()}_${randomUUID().slice(0, 8)}@evaluapro.mx`;
  const password = 'Perf_Valid_2026!';
  const respuesta = await request(app).post('/api/autenticacion/registrar').send({
    correo,
    contrasena: password,
    nombres: 'Perf',
    apellidos: 'Business'
  });
  if (respuesta.status !== 201 || !respuesta.body?.token) {
    throw new Error(`No se pudo autenticar docente perf: status=${respuesta.status}`);
  }
  return String(respuesta.body.token);
}

async function crearCapturaBase64(): Promise<string> {
  const buffer = await sharp({
    create: {
      width: 1600,
      height: 1100,
      channels: 3,
      background: { r: 235, g: 235, b: 235 }
    }
  })
    .png()
    .toBuffer();
  return buffer.toString('base64');
}

async function medirRuta(
  app: ReturnType<typeof crearAppBackend>,
  token: string,
  def: DefRuta,
  iterations: number,
  warmup: number,
  capturaBase64: string
): Promise<Medicion> {
  const tiempos: number[] = [];
  let failures = 0;

  for (let i = 0; i < warmup + iterations; i += 1) {
    const inicio = process.hrtime.bigint();
    const metodo = request(app)[def.method.toLowerCase() as 'get' | 'post'](def.route)
      .set('Authorization', `Bearer ${token}`);

    let cuerpo = def.body;
    if (def.route === '/api/omr/prevalidar-lote') {
      cuerpo = { capturas: [{ nombreArchivo: 'perf.jpg', imagenBase64: capturaBase64 }] };
    }

    const resp = cuerpo ? await metodo.send(cuerpo) : await metodo;
    const fin = process.hrtime.bigint();
    const ms = Number(fin - inicio) / 1_000_000;

    if (i >= warmup) {
      tiempos.push(ms);
      if (resp.status !== def.expectedStatus) failures += 1;
    }
  }

  const ordenados = [...tiempos].sort((a, b) => a - b);
  const total = ordenados.reduce((acc, v) => acc + v, 0);
  const min = ordenados[0] ?? 0;
  const max = ordenados[ordenados.length - 1] ?? 0;
  const avg = ordenados.length ? total / ordenados.length : 0;

  return {
    service: 'backend',
    route: def.route,
    method: def.method,
    iterations,
    warmup,
    failures,
    minMs: Number(min.toFixed(2)),
    maxMs: Number(max.toFixed(2)),
    avgMs: Number(avg.toFixed(2)),
    p50Ms: Number(percentil(ordenados, 0.5).toFixed(2)),
    p95Ms: Number(percentil(ordenados, 0.95).toFixed(2)),
    p99Ms: Number(percentil(ordenados, 0.99).toFixed(2))
  };
}

async function run() {
  prepararEntornoPerfAislado(process.env);

  const iterations = Math.max(6, Number.parseInt(process.env.PERF_BUSINESS_ITERATIONS || '20', 10));
  const warmup = Math.max(1, Number.parseInt(process.env.PERF_BUSINESS_WARMUP || '3', 10));
  const output = path.resolve(
    process.cwd(),
    process.env.PERF_BUSINESS_REPORT_PATH || 'reports/perf/business.latest.json'
  );

  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-perf-business-'));
  const dbPath = path.join(dataDir, 'perf_business.db');
  const dbUrl = `file:${dbPath.replace(/\\/g, '/')}`;

  process.env.DATABASE_URL = dbUrl;
  process.env.BACKEND_DATABASE_URL = dbUrl;

  let prismaCli = path.resolve(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');
  const fsSync = await import('node:fs');
  if (!fsSync.existsSync(prismaCli)) {
    prismaCli = path.resolve(process.cwd(), 'apps', 'backend', 'node_modules', 'prisma', 'build', 'index.js');
  }
  const schemaPath = path.resolve(process.cwd(), 'apps', 'backend', 'prisma', 'schema.prisma');
  const prismaConfigPath = path.resolve(process.cwd(), 'apps', 'backend', 'prisma.config.mjs');

  let desconectarSqlite: (() => Promise<void>) | undefined;
  try {
    let schemaSql: string;
    try {
      schemaSql = execFileSync(process.execPath, [
        prismaCli,
        'migrate',
        'diff',
        '--from-empty',
        '--to-schema',
        schemaPath,
        '--config',
        prismaConfigPath,
        '--script'
      ], {
        env: { ...process.env, DATABASE_URL: dbUrl },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch (error: any) {
      process.stderr.write(`Error generating temporary perf schema: ${String(error.stderr?.toString() || error.message)}\n`);
      throw error;
    }

    const { DatabaseSync } = await import('node:sqlite');
    const database = new DatabaseSync(dbPath);
    try {
      database.exec(schemaSql);
    } finally {
      database.close();
    }

    const sqlite = await import('../apps/backend/src/infraestructura/baseDatos/sqlite');
    const { crearApp: crearAppBackend } = await import('../apps/backend/src/app');

    desconectarSqlite = sqlite.desconectarSqlite;
    await sqlite.conectarSqlite();
    const app = crearAppBackend();
    const token = await registrarDocente(app);
    const capturaBase64 = await crearCapturaBase64();

    const resultados: Medicion[] = [];
    for (const ruta of rutasBase) {
      resultados.push(await medirRuta(app, token, ruta, iterations, warmup, capturaBase64));
    }

    const payload: Resultado = {
      generatedAt: new Date().toISOString(),
      node: process.version,
      iterations,
      warmup,
      profile: 'business-auth',
      results: resultados
    };

    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(output, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    process.stdout.write(`[perf-collect-business] Reporte generado en ${output}\n`);
  } finally {
    try {
      await desconectarSqlite?.();
    } finally {
      await fs.rm(dataDir, { recursive: true, force: true });
    }
  }
}

run().catch((error) => {
  process.stderr.write(`[perf-collect-business] Error: ${String((error as Error)?.message || error)}\n`);
  process.exit(1);
});

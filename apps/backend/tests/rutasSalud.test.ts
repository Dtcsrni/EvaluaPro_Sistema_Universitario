/**
 * rutasSalud.test
 *
 * Responsabilidad: cubrir el contrato HTTP y utilitario de salud/versionado.
 * Limites: no alterar el contrato público `/api/salud/*`.
 */
import express from 'express';
import { createHash } from 'node:crypto';
import os from 'node:os';
import fs from 'node:fs';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/infraestructura/baseDatos/sqlite.js';
import rutasSalud, { obtenerVersionInfo } from '../src/compartido/salud/rutasSalud.js';

function crearApp() {
  const app = express();
  app.locals.apiLifecycle = { state: 'ready' };
  app.use('/salud', rutasSalud);
  return app;
}

describe('rutasSalud', () => {
  const app = crearApp();
  const networkInterfacesSpy = vi.spyOn(os, 'networkInterfaces');

  it('conserva la versión del proceso si cambian los metadatos en disco', () => {
    const versionInicial = obtenerVersionInfo().app;
    const leer = fs.readFileSync.bind(fs);
    const spy = vi.spyOn(fs, 'readFileSync').mockImplementation(((file: Parameters<typeof fs.readFileSync>[0], ...args: unknown[]) => {
      if (String(file).replaceAll('\\', '/').endsWith('/config/app-version.json')) {
        return '{"version":"9.9.9","displayVersion":"9.9.9"}';
      }
      return (leer as (...params: unknown[]) => unknown)(file, ...args);
    }) as typeof fs.readFileSync);
    try {
      expect(obtenerVersionInfo().app).toEqual(versionInicial);
    } finally {
      spy.mockRestore();
    }
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.HOST_IP;
    delete process.env.EVALUAPRO_DEVELOPER_NAME;
    delete process.env.EVALUAPRO_DEVELOPER_ROLE;
  });

  afterEach(() => {
    app.locals.apiLifecycle = { state: 'ready' };
    networkInterfacesSpy.mockReset();
  });

  it('expone salud general y describe el estado de la base de datos', async () => {
    prisma.$queryRawUnsafe = vi.fn().mockResolvedValue(1) as any;

    const respuesta = await request(app).get('/salud').expect(200);

    expect(respuesta.body.estado).toBe('ok');
    expect(respuesta.body.db).toEqual({
      estado: 1,
      descripcion: 'conectado'
    });
  });

  it('reporta readiness degradado cuando SQLite no está lista', async () => {
    prisma.$queryRawUnsafe = vi.fn().mockRejectedValue(new Error('DB Error')) as any;

    const respuesta = await request(app).get('/salud/ready').expect(503);

    expect(respuesta.body.estado).toBe('degradado');
    expect(respuesta.body.dependencies.sqlite).toMatchObject({
      status: 'fail',
      ready: false,
      state: 0,
      description: 'desconectado'
    });
    expect(respuesta.body.dependencias.db.lista).toBe(false);
  });

  it('marca readiness no lista durante el drenado sin alterar salud ni liveness', async () => {
    prisma.$queryRawUnsafe = vi.fn().mockResolvedValue(1) as any;
    app.locals.apiLifecycle.state = 'draining';

    const ready = await request(app).get('/salud/ready').expect(503);
    expect(ready.body.estado).toBe('degradado');
    expect(ready.body.dependencies.host).toEqual({ state: 'draining', ready: false });
    expect(ready.body.dependencies.sqlite.ready).toBe(true);

    await request(app).get('/salud').expect(200);
    await request(app).get('/salud/live').expect(200);
  });

  it('publica identidad de perfil y base para impedir adoptar otra SQLite', async () => {
    const previousProfile = process.env.EVALUAPRO_RUNTIME_PROFILE;
    const previousDatabaseUrl = process.env.BACKEND_DATABASE_URL;
    const previousFallbackUrl = process.env.DATABASE_URL;
    process.env.EVALUAPRO_RUNTIME_PROFILE = 'dev';
    process.env.BACKEND_DATABASE_URL = 'file:C:/checkout/data-dev/evaluapro.db';
    delete process.env.DATABASE_URL;
    prisma.$queryRawUnsafe = vi.fn().mockResolvedValue(1) as any;

    try {
      const ready = await request(app).get('/salud/ready').expect(200);
      expect(ready.body.runtime).toEqual({
        profile: 'dev',
        databaseIdentity: createHash('sha256').update('dev\nfile:C:/checkout/data-dev/evaluapro.db').digest('hex').slice(0, 16)
      });
    } finally {
      if (previousProfile === undefined) delete process.env.EVALUAPRO_RUNTIME_PROFILE;
      else process.env.EVALUAPRO_RUNTIME_PROFILE = previousProfile;
      if (previousDatabaseUrl === undefined) delete process.env.BACKEND_DATABASE_URL;
      else process.env.BACKEND_DATABASE_URL = previousDatabaseUrl;
      if (previousFallbackUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousFallbackUrl;
    }
  });

  it('expone liveness y métricas Prometheus con el gauge de SQLite', async () => {
    prisma.$queryRawUnsafe = vi.fn().mockResolvedValue(1) as any;

    const live = await request(app).get('/salud/live').expect(200);
    expect(live.body).toMatchObject({
      estado: 'ok',
      servicio: 'api-docente'
    });

    const metrics = await request(app).get('/salud/metrics').expect(200);
    expect(String(metrics.headers['content-type'])).toContain('text/plain');
    expect(metrics.text).toContain('evaluapro_db_ready_state 1');
  });

  it('expone version-info con displayVersion, catálogo y datos del desarrollador', async () => {
    process.env.EVALUAPRO_DEVELOPER_NAME = 'QA Bot';
    process.env.EVALUAPRO_DEVELOPER_ROLE = 'Automatizacion';

    const info = obtenerVersionInfo();
    expect(info.app.version).toBeTruthy();
    expect(info.app.displayVersion).toBeTruthy();
    expect(info.repositoryUrl).toBeTruthy();
    expect(info.omr).toEqual({
      contractId: 'omr-canonical-1.0.0',
      templateVersion: 4,
      layoutVersion: '1.1.0-dev.1',
      displayLabel: 'OMR · 1.1.0-dev.1',
      oldVersionsOperational: false
    });
    expect(Array.isArray(info.technologies)).toBe(true);
    expect(info.developer).toEqual({
      nombre: 'QA Bot',
      rol: 'Automatizacion'
    });
    expect(typeof info.changelog).toBe('string');

    const respuesta = await request(app).get('/salud/version-info').expect(200);
    expect(respuesta.body.app.displayVersion).toBe(info.app.displayVersion);
    expect(respuesta.body.developer.nombre).toBe('QA Bot');
    expect(respuesta.body.omr).toEqual(info.omr);
  });

  it('prioriza HOST_IP y ordena IPs privadas antes que públicas', async () => {
    process.env.HOST_IP = '10.10.10.5';
    networkInterfacesSpy.mockReturnValue({
      Ethernet0: [
        {
          address: '52.10.10.10',
          netmask: '255.255.255.0',
          family: 'IPv4',
          mac: '00:00:00:00:00:01',
          internal: false,
          cidr: '52.10.10.10/24'
        },
        {
          address: '192.168.1.20',
          netmask: '255.255.255.0',
          family: 'IPv4',
          mac: '00:00:00:00:00:02',
          internal: false,
          cidr: '192.168.1.20/24'
        }
      ]
    } as ReturnType<typeof os.networkInterfaces>);

    const respuesta = await request(app).get('/salud/ip-local').expect(200);

    expect(respuesta.body.preferida).toBe('10.10.10.5');
    expect(respuesta.body.ips[0]).toBe('10.10.10.5');
    expect(Array.isArray(respuesta.body.ips)).toBe(true);
    expect(respuesta.body.ips.length).toBeGreaterThan(0);
  });

  it('genera QR PNG y valida cuando falta el texto', async () => {
    const invalida = await request(app).get('/salud/qr').expect(400);
    expect(invalida.body.error.codigo).toBe('QR_TEXTO_VACIO');

    const valida = await request(app).get('/salud/qr').query({ texto: 'FOLIO-123' }).expect(200);
    expect(String(valida.headers['content-type'])).toContain('image/png');
    expect(String(valida.headers['cache-control'])).toContain('no-store');
    expect(valida.body).toBeInstanceOf(Buffer);
    expect(valida.body.byteLength).toBeGreaterThan(0);
  });
});

/** Regression: API-local authorization bootstrap must not require an existing bearer. */
import request from 'supertest';
import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { configuracion } from '../../src/configuracion.js';
import { prisma } from '../../src/infraestructura/baseDatos/sqlite.js';
import { hashRefreshApi } from '../../src/modulos/modulo_autenticacion/servicioApiDelegado.js';
import { cerrarSqliteTest, conectarSqliteTest, limpiarSqliteTest } from '../utils/sqliteTestDatabase.js';

describe('bootstrap de clientes API locales', () => {
  const app = crearApp();

  beforeAll(async () => { await conectarSqliteTest(); });
  beforeEach(async () => { await limpiarSqliteTest(); });
  afterAll(async () => { await cerrarSqliteTest(); });

  it('valida la solicitud de autorización sin sesión bearer previa', async () => {
    const response = await request(app)
      .post('/api/autenticacion/api-clientes/solicitudes')
      .send({})
      .expect(400);

    expect(response.body.error?.mensaje).not.toBe('Token requerido');
  });

  it('valida el intercambio PKCE sin sesión bearer previa', async () => {
    const response = await request(app)
      .post('/api/autenticacion/api-clientes/solicitudes/intercambiar')
      .send({})
      .expect(400);

    expect(response.body.error?.mensaje).not.toBe('Token requerido');
  });

  it('publica scopes delegables sin exponer permisos de administración de cuenta', async () => {
    const response = await request(app).get('/api/autenticacion/api-clientes/permisos').expect(200);

    expect(response.body.permisos).toContain('classroom:conectar');
    expect(response.body.permisos).toContain('classroom:pull');
    expect(response.body.permisos.some((permiso: string) => permiso.startsWith('cuenta:'))).toBe(false);
  });

  it('completa solicitud anónima, consentimiento docente, intercambio y refresh delegado', async () => {
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const permisos = [
      'periodos:leer', 'periodos:gestionar', 'periodos:archivar', 'alumnos:gestionar',
      'examenes:leer', 'omr:analizar', 'calificaciones:calificar', 'classroom:pull'
    ];

    const solicitud = await request(app)
      .post('/api/autenticacion/api-clientes/solicitudes')
      .send({ codeChallenge, nombreCliente: 'EvaluaPro API CLI', permisos })
      .expect(201);

    const registro = await request(app)
      .post('/api/autenticacion/registrar')
      .send({ nombreCompleto: 'Docente API', correo: 'docente-api-delegado@prueba.test', contrasena: 'Secreto123!' })
      .expect(201);
    const auth = { Authorization: `Bearer ${registro.body.token as string}` };

    await request(app)
      .post('/api/autenticacion/api-clientes/solicitudes/inspeccionar')
      .set(auth)
      .send({ codigo: solicitud.body.codigo })
      .expect(200);
    const aprobacion = await request(app)
      .post('/api/autenticacion/api-clientes/solicitudes/resolver')
      .set(auth)
      .send({ codigo: solicitud.body.codigo, permitir: true, permisos })
      .expect(200);
    expect(aprobacion.body).not.toHaveProperty('refreshToken');

    const intercambio = await request(app)
      .post('/api/autenticacion/api-clientes/solicitudes/intercambiar')
      .send({ solicitudId: solicitud.body.solicitudId, codeVerifier })
      .expect(200);
    expect(intercambio.body.refreshToken).toMatch(/^epr_/);
    expect(intercambio.body.credencialId).toBe(aprobacion.body.credencialId);

    const refresh = await request(app)
      .post('/api/autenticacion/api-clientes/refrescar')
      .send({ refreshToken: intercambio.body.refreshToken })
      .expect(200);
    expect(refresh.body.token).toBeTruthy();
    expect(refresh.body.permisos).toEqual(permisos);

    await request(app)
      .get('/api/preflight')
      .set({ Authorization: `Bearer ${refresh.body.token}` })
      .expect(200);
    const estadoClassroom = await request(app)
      .get('/api/evaluaciones/v2/classroom/estado')
      .set({ Authorization: `Bearer ${refresh.body.token}` })
      .expect(200);
    expect(estadoClassroom.body?.estado?.conectado).toBe(false);
    await request(app)
      .get('/api/autenticacion/credenciales')
      .set({ Authorization: `Bearer ${refresh.body.token}` })
      .expect(403);

    const listado = await request(app)
      .get('/api/autenticacion/api-clientes/credenciales')
      .set(auth)
      .expect(200);
    expect(JSON.stringify(listado.body)).not.toContain('refreshToken');

    const where = { id: aprobacion.body.credencialId };
    const renovar = () => request(app).post('/api/autenticacion/api-clientes/refrescar')
      .send({ refreshToken: intercambio.body.refreshToken });
    await prisma.credencialApiDocente.update({
      where, data: { permisos: JSON.stringify(['periodos:leer', 'recuperacion:leer']) }
    });
    const parcial = await renovar().expect(200);
    expect(parcial.body.permisos).toEqual(['periodos:leer']);
    for (const valor of ['["recuperacion:leer"]', 'null', '{', '["periodos:leer",42]']) {
      const previa = await prisma.credencialApiDocente.update({ where, data: { permisos: valor } });
      await renovar().expect(403);
      await request(app).get('/api/preflight')
        .set({ Authorization: `Bearer ${parcial.body.token}` }).expect(403);
      const actual = await prisma.credencialApiDocente.findUniqueOrThrow({ where });
      expect(actual.expiresAt).toEqual(previa.expiresAt);
    }
  });

  it('reutiliza una credencial de cliente, consolida duplicadas y desliza su expiración al renovarla', async () => {
    const registro = await request(app)
      .post('/api/autenticacion/registrar')
      .send({ nombreCompleto: 'Docente API', correo: 'docente-api-reuso@prueba.test', contrasena: 'Secreto123!' })
      .expect(201);
    const auth = { Authorization: `Bearer ${registro.body.token as string}` };
    const docente = await prisma.docente.findFirst({ where: { correo: 'docente-api-reuso@prueba.test' }, select: { id: true } });
    expect(docente).not.toBeNull();

    async function aprobar(permisos: string[]) {
      const codeVerifier = randomBytes(32).toString('base64url');
      const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
      const solicitud = await request(app)
        .post('/api/autenticacion/api-clientes/solicitudes')
        .send({ codeChallenge, nombreCliente: 'EvaluaPro API CLI', permisos })
        .expect(201);
      const inspeccion = await request(app)
        .post('/api/autenticacion/api-clientes/solicitudes/inspeccionar')
        .set(auth)
        .send({ codigo: solicitud.body.codigo })
        .expect(200);
      return { solicitud: solicitud.body, inspeccion: inspeccion.body, codeVerifier };
    }

    async function confirmar(ctx: { solicitud: { solicitudId: string; codigo: string }; codeVerifier: string }, permisos: string[]) {
      const aprobacion = await request(app)
        .post('/api/autenticacion/api-clientes/solicitudes/resolver')
        .set(auth)
        .send({ codigo: ctx.solicitud.codigo, permitir: true, permisos })
        .expect(200);
      const intercambio = await request(app)
        .post('/api/autenticacion/api-clientes/solicitudes/intercambiar')
        .send({ solicitudId: ctx.solicitud.solicitudId, codeVerifier: ctx.codeVerifier })
        .expect(200);
      return { credencialId: aprobacion.body.credencialId as string, refreshToken: intercambio.body.refreshToken as string };
    }

    const primeraSolicitud = await aprobar(['classroom:pull']);
    const primera = await confirmar(primeraSolicitud, ['classroom:pull']);
    const tokenDuplicado = `epr_${randomBytes(32).toString('base64url')}`;
    const credencialDuplicadaId = randomBytes(16).toString('hex');
    await prisma.credencialApiDocente.create({
      data: {
        id: credencialDuplicadaId,
        docenteId: docente!.id,
        nombre: 'EvaluaPro API CLI',
        permisos: JSON.stringify(['periodos:leer']),
        refreshTokenHash: hashRefreshApi(tokenDuplicado),
        createdAt: new Date(Date.now() + 10_000),
        expiresAt: new Date(Date.now() - 60_000)
      }
    });

    const segundaSolicitud = await aprobar(['classroom:conectar', 'classroom:pull']);
    expect(segundaSolicitud.inspeccion.credencialesActivas).toBe(1);
    const segunda = await confirmar(segundaSolicitud, ['classroom:conectar', 'classroom:pull']);
    expect(segunda.credencialId).toBe(primera.credencialId);

    const credenciales = await prisma.credencialApiDocente.findMany({ where: { docenteId: docente!.id, nombre: 'EvaluaPro API CLI' } });
    const activas = credenciales.filter((credencial) => !credencial.revokedAt);
    expect(activas).toHaveLength(1);
    expect(activas[0].id).toBe(primera.credencialId);
    expect(JSON.parse(activas[0].permisos)).toEqual(['classroom:conectar', 'classroom:pull']);

    await request(app).post('/api/autenticacion/api-clientes/refrescar').send({ refreshToken: primera.refreshToken }).expect(401);
    await request(app).post('/api/autenticacion/api-clientes/refrescar').send({ refreshToken: tokenDuplicado }).expect(401);
    await prisma.credencialApiDocente.update({ where: { id: segunda.credencialId }, data: { expiresAt: new Date(Date.now() + 60_000) } });
    await request(app).post('/api/autenticacion/api-clientes/refrescar').send({ refreshToken: segunda.refreshToken }).expect(200);
    const renovada = await prisma.credencialApiDocente.findUniqueOrThrow({ where: { id: segunda.credencialId } });
    expect(renovada.expiresAt.getTime()).toBeGreaterThan(Date.now() + configuracion.refreshTokenDias * 24 * 60 * 60 * 1000 - 5_000);
  });
});

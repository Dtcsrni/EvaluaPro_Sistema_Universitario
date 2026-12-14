/**
 * listaAcademicaContratos.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import request from 'supertest';
import JSZip from 'jszip';
import { crearPlantilla } from '../utils/plantillaCalificacionesXlsx.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../src/app.js';
import { prisma } from '../../src/infraestructura/baseDatos/sqlite.js';
import { Docente } from '../../src/modulos/modulo_autenticacion/modeloDocente.js';
import { crearTokenDocente } from '../../src/modulos/modulo_autenticacion/servicioTokens.js';
import { cerrarSqliteTest, conectarSqliteTest, limpiarSqliteTest } from '../utils/sqliteTestDatabase.js';
import { prepararEscenarioFlujo, registrarDocente } from './_flujoDocenteHelper.js';

function parsearBinario(res: NodeJS.ReadableStream & { setEncoding: (encoding: string) => void }, cb: (error: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}

describe('contratos de seguridad y observabilidad de lista academica', () => {
  const app = crearApp();

  beforeAll(async () => {
    await conectarSqliteTest();
  });

  beforeEach(async () => {
    await limpiarSqliteTest();
  });

  afterAll(async () => {
    await cerrarSqliteTest();
  });

  it('requiere permiso analiticas:leer y periodoId para exportar', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-contrato-lista@prueba.test');
    const docenteSinPermisos = await Docente.create({
      nombreCompleto: 'Gestor Comercial Lista',
      correo: 'gestor-comercial-lista@prueba.test',
      roles: ['gestor_comercial'],
      activo: true
    });

    const tokenSinPermisos = crearTokenDocente({
      docenteId: String(docenteSinPermisos._id),
      roles: ['gestor_comercial']
    });

    await request(app)
      .get(`/api/analiticas/lista-academica-csv?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set({ Authorization: `Bearer ${tokenSinPermisos}` })
      .expect(403);

    await request(app).get('/api/analiticas/lista-academica-csv').set(escenario.auth).expect(400);
    await request(app).get('/api/analiticas/lista-academica-docx').set(escenario.auth).expect(400);
    await request(app).get('/api/analiticas/lista-academica-firma').set(escenario.auth).expect(400);
    await request(app).get('/api/analiticas/lista-academica').set(escenario.auth).expect(400);
  });

  it('publica contadores de exportacion en /api/metrics', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'global', 'docente-metricas-lista@prueba.test');

    await request(app)
      .get(`/api/analiticas/lista-academica-csv?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);

    const consulta = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);
    expect(Array.isArray(consulta.body?.filas)).toBe(true);

    await request(app)
      .get(`/api/analiticas/lista-academica-docx?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);

    await request(app)
      .get(`/api/analiticas/lista-academica-firma?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);

    const metricas = await request(app).get('/api/metrics').expect(200);
    const cuerpo = String(metricas.text ?? '');
    expect(cuerpo).toContain('evaluapro_lista_export_csv_total');
    expect(cuerpo).toContain('evaluapro_lista_export_docx_total');
    expect(cuerpo).toContain('evaluapro_lista_export_firma_total');
    expect(cuerpo).toContain('evaluapro_lista_export_error_total');
  });

  it('permite consultar la lista de un periodo archivado sin reactivarlo', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'global', 'docente-lista-archivada@prueba.test');
    await request(app)
      .post(`/api/periodos/${encodeURIComponent(escenario.periodoId)}/archivar`)
      .set(escenario.auth)
      .send({})
      .expect(200);

    await request(app)
      .post('/api/analiticas/lista-academica/calificaciones')
      .set(escenario.auth)
      .send({
        periodoId: escenario.periodoId,
        alumnoId: escenario.alumnoId,
        componente: 'Practica 2do Parcial',
        calificacion: 7.5,
        clientRequestId: '40e93b0e-4803-4728-a940-e2f1e66f8cbe'
      })
      .expect(201);

    const archivados = await request(app).get('/api/periodos?activo=false').set(escenario.auth).expect(200);
    expect(archivados.body.periodos.map((periodo: { _id: string }) => periodo._id)).toContain(escenario.periodoId);

    const consulta = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);
    expect(consulta.body.filas.map((fila: { alumnoId: string }) => fila.alumnoId)).toContain(escenario.alumnoId);
    expect(consulta.body.filas).toHaveLength(1);
    expect(consulta.body.filas[0].practica2doParcial).toBe('7.5');

    const tokenOtroDocente = await registrarDocente(app, 'docente-ajeno-lista-archivada@prueba.test');
    const consultaAjena = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set({ Authorization: `Bearer ${tokenOtroDocente}` })
      .expect(200);
    expect(consultaAjena.body.filas).toHaveLength(0);

    const activos = await request(app).get('/api/periodos?activo=true').set(escenario.auth).expect(200);
    expect(activos.body.periodos.map((periodo: { _id: string }) => periodo._id)).not.toContain(escenario.periodoId);
  });

  it('captura y modifica las columnas manuales por API y conserva versiones y escalas físicas', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-lista-fisica@prueba.test');
    const ruta = '/api/analiticas/lista-academica/calificaciones';
    const clientRequestIdAlta = 'e919a2f1-2de4-4c4a-b21a-d9271a252e3d';
    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial', calificacion: 7.5,
      clientRequestId: 'not-a-uuid'
    }).expect(400);
    const creada = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial',
      calificacion: 7.5,
      clientRequestId: clientRequestIdAlta
    }).expect(201);
    expect(creada.body.calificacion).toMatchObject({ calificacion: 7.5, version: 1 });
    const altaRepetida = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial', calificacion: 7.5,
      clientRequestId: clientRequestIdAlta
    }).expect(200);
    expect(altaRepetida.body).toMatchObject({ repetida: true, calificacion: { calificacion: 7.5, version: 1 } });

    const clientRequestIdCambio = 'a359e1ab-bce1-4e3a-95d2-6c0f91c7d7f9';
    const actualizada = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial',
      calificacion: 8,
      version: 1,
      clientRequestId: clientRequestIdCambio
    }).expect(200);
    expect(actualizada.body.calificacion).toMatchObject({ calificacion: 8, version: 2 });
    const cambioRepetido = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial', calificacion: 8, version: 1,
      clientRequestId: clientRequestIdCambio
    }).expect(200);
    expect(cambioRepetido.body).toMatchObject({ repetida: true, calificacion: { calificacion: 8, version: 2 } });
    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial', calificacion: 8.1, version: 1,
      clientRequestId: clientRequestIdCambio
    }).expect(409);

    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Exámen 2do Parcial',
      calificacion: 5.26,
      clientRequestId: 'f90c2856-0ea3-4a75-b37d-9af4b8676e75'
    }).expect(400);
    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Practica 2do Parcial',
      calificacion: 6,
      version: 1,
      clientRequestId: '026afbdd-306b-487d-a6af-6cbf7a7b98df'
    }).expect(409);
    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Exámen Global',
      calificacion: 4.5
    }).expect(400);

    const consulta = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);
    expect(consulta.body.filas).toEqual(expect.arrayContaining([
      expect.objectContaining({ alumnoId: escenario.alumnoId, practica2doParcial: '8', practica2doParcialVersion: 2 })
    ]));

    const examenP1 = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Exámen 1er Parcial',
      calificacion: 4.67,
      clientRequestId: '06d901d5-268d-49c4-8593-36bacccf71cc'
    }).expect(201);
    expect(examenP1.body.calificacion).toMatchObject({ calificacion: 4.67, version: 1 });
    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Exámen 1er Parcial',
      calificacion: 5.26,
      clientRequestId: '9cde3317-8a9c-4798-b101-1c7989d716be'
    }).expect(400);
    const consultaP1 = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);
    expect(consultaP1.body.filas).toEqual(expect.arrayContaining([
      expect.objectContaining({ alumnoId: escenario.alumnoId, examenPrimerParcialLista: '4.67', examenPrimerParcialListaVersion: 1 })
    ]));
    const exportada = await request(app)
      .post('/api/analiticas/calificaciones-xlsx/plantilla/descargar')
      .query({ periodoId: escenario.periodoId })
      .set(escenario.auth)
      .attach('archivo', await crearPlantilla('CUH512410168'), 'lista.xlsx')
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const resultado = await JSZip.loadAsync(exportada.body);
    const hojaExportada = await resultado.file('xl/worksheets/sheet1.xml')?.async('string');
    expect(hojaExportada).toContain('<x:c r="AM11" s="39"><x:v>4.67</x:v></x:c>');
    expect(hojaExportada).toContain('<x:f>SUM(AJ11,AK11)</x:f>');

    const historialCapturaP1 = await request(app)
      .get(`/api/analiticas/lista-academica/calificaciones/historial?periodoId=${encodeURIComponent(escenario.periodoId)}&alumnoId=${encodeURIComponent(escenario.alumnoId)}&componente=${encodeURIComponent('Exámen 1er Parcial')}`)
      .set(escenario.auth)
      .expect(200);
    expect(historialCapturaP1.body.eventos).toHaveLength(1);
    expect(historialCapturaP1.body.eventos[0]).toMatchObject({
      componente: 'Exámen 1er Parcial', valorAnterior: null, valorNuevo: 4.67,
      version: 1, escalaMaxima: 5.25, canalCaptura: 'api', metodoCaptura: 'captura_manual'
    });
  });

  it('rechaza la solicitud de Extra si la final vigente no es reprobatoria', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-solicitud-extra-lista@prueba.test');
    await request(app)
      .post('/api/analiticas/lista-academica/calificaciones')
      .set(escenario.auth)
      .send({
        periodoId: escenario.periodoId,
        alumnoId: escenario.alumnoId,
        componente: 'Solicitud Extra',
        calificacion: 1,
        clientRequestId: '145a06b7-8f6c-4aaf-b86e-dad6a9a8ee29'
      })
      .expect(409);

    await request(app)
      .post('/api/analiticas/lista-academica/calificaciones')
      .set(escenario.auth)
      .send({
        periodoId: escenario.periodoId,
        alumnoId: escenario.alumnoId,
        componente: 'Solicitud Extra',
        calificacion: 0.5,
        clientRequestId: '9d15d3e7-0449-4f6a-a6bd-9a9ae1cf9e8f'
      })
      .expect(400);
  });

  it('registra solicitud Extra solo para final menor a 6 con versión, auditoría e idempotencia', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-extra-elegible-lista@prueba.test');
    const periodo = await prisma.periodo.findUniqueOrThrow({ where: { id: escenario.periodoId }, select: { docenteId: true } });
    const base = {
      docenteId: periodo.docenteId,
      periodoId: escenario.periodoId,
      examenGeneradoId: escenario.examenId,
      alumnoId: escenario.alumnoId,
      totalReactivos: 5,
      aciertos: 2,
      fraccion: JSON.stringify({ numerador: '10', denominador: '5' }),
      calificacionExamenTexto: '2',
      bonoTexto: '0',
      calificacionExamenFinalTexto: '2',
      calificacionParcialTexto: '4'
    };
    await prisma.calificacion.createMany({ data: [
      { ...base, tipoExamen: 'parcial' },
      { ...base, tipoExamen: 'parcial' },
      { ...base, tipoExamen: 'global', calificacionParcialTexto: null, calificacionGlobalTexto: '4' }
    ] });

    const ruta = '/api/analiticas/lista-academica/calificaciones';
    const clientRequestId = '4ff057af-bc9d-4fa0-aef8-2b3206bf4c9a';
    const respuesta = await request(app).get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`).set(escenario.auth).expect(200);
    expect(respuesta.body.filas[0]).toMatchObject({ calificacionFinalCurso: '5.2', calificacionFinalCursoActa: '5', extraDisponible: true, solicitaExtra: false });

    const creada = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Solicitud Extra', calificacion: 1, clientRequestId
    }).expect(201);
    expect(creada.body.calificacion).toMatchObject({ componente: 'Solicitud Extra', calificacion: 1, version: 1 });
    expect(JSON.parse(creada.body.calificacion.auditoria).eventos).toHaveLength(1);

    const repetida = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Solicitud Extra', calificacion: 1, clientRequestId
    }).expect(200);
    expect(repetida.body.repetida).toBe(true);

    const posterior = await request(app).get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`).set(escenario.auth).expect(200);
    expect(posterior.body.filas[0]).toMatchObject({ calificacionFinalCurso: '5.2', solicitaExtra: true, solicitudExtraVersion: 1 });
  });

  it('registra resultado externo Extra con procedencia, escalas exactas e idempotencia, aislado de la final', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-extra-externo@prueba.test');
    const periodo = await prisma.periodo.findUniqueOrThrow({ where: { id: escenario.periodoId }, select: { docenteId: true } });
    const base = {
      docenteId: periodo.docenteId,
      periodoId: escenario.periodoId,
      examenGeneradoId: escenario.examenId,
      alumnoId: escenario.alumnoId,
      totalReactivos: 5,
      aciertos: 2,
      fraccion: JSON.stringify({ numerador: '10', denominador: '5' }),
      calificacionExamenTexto: '2',
      bonoTexto: '0',
      calificacionExamenFinalTexto: '2'
    };
    await prisma.calificacion.createMany({ data: [
      { ...base, tipoExamen: 'parcial', calificacionParcialTexto: '4' },
      { ...base, tipoExamen: 'parcial', calificacionParcialTexto: '4' },
      { ...base, tipoExamen: 'global', calificacionParcialTexto: null, calificacionGlobalTexto: '4' }
    ] });
    await request(app).post('/api/analiticas/lista-academica/calificaciones').set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Solicitud Extra', calificacion: 1,
      clientRequestId: '69ae589d-24bb-4d85-8b3f-97cf8a3e1e01'
    }).expect(201);

    const payload = {
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      solicitaExtra: true,
      folio: '88DC8464',
      loteId: 'lote-externo-01',
      fuenteArchivo: 'extra-externo-prueba.pdf',
      documentoSha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      aciertos: 16,
      totalReactivos: 35,
      criteriosAplicados: 'Revisión manual en dos pasadas; seis reactivos no contestables se excluyen del denominador.',
      clientRequestId: '5488c0f4-271e-4748-9d8b-1a66bbbe38fc'
    };
    const ruta = '/api/analiticas/lista-academica/resultados-extra-externos';
    await prisma.calificacionListaManual.deleteMany({ where: {
      docenteId: periodo.docenteId,
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Solicitud Extra'
    } });
    await request(app).post(ruta).set(escenario.auth).send(payload).expect(409);
    await request(app).post('/api/analiticas/lista-academica/calificaciones').set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Solicitud Extra',
      calificacion: 1,
      clientRequestId: 'be391a40-137d-4dbc-8fc6-38c2be6a327b'
    }).expect(201);
    await request(app).post(ruta).set(escenario.auth).send({ ...payload, aciertos: 36, clientRequestId: '018f2f9d-99a6-46c5-bf5a-8d2a3793af80' }).expect(400);
    const alta = await request(app).post(ruta).set(escenario.auth).send(payload).expect(201);
    expect(alta.body.resultado).toMatchObject({
      folio: '88DC8464',
      loteId: 'LOTE-EXTERNO-01',
      aciertos: 16,
      totalReactivos: 35,
      calificacionSobre5Texto: '2.29',
      calificacionSobre10Texto: '4.57',
      estadoAprobatorio: 'No aprobatoria',
      origen: 'inferida manualmente',
      capturadoPor: periodo.docenteId
    });
    expect(alta.body.resultado.examenGeneradoId).toBeUndefined();
    expect(JSON.parse(alta.body.resultado.evidencia)).toMatchObject({ claseResultado: 'externo', folio: '88DC8464' });

    const repetida = await request(app).post(ruta).set(escenario.auth).send(payload).expect(200);
    expect(repetida.body.repetido).toBe(true);
    await request(app).post(ruta).set(escenario.auth).send({ ...payload, aciertos: 17 }).expect(409);

    const consulta = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth).expect(200);
    expect(consulta.body.filas[0]).toMatchObject({
      solicitaExtra: true,
      calificacionFinalCurso: '5.2',
      resultadosExtraordinarios: [expect.objectContaining({
        claseRegistro: 'externo', folio: '88DC8464', loteId: 'LOTE-EXTERNO-01', calificacionSobre5: '2.29',
        calificacionSobre10: '4.57', estadoAprobatorio: 'No aprobatoria', origen: 'inferida manualmente'
      })]
    });
    await request(app).post(ruta).set(escenario.auth).send({ ...payload, clientRequestId: '38bccaa0-2e4b-43d1-9c4b-6f9d41406fbd' }).expect(409);
  });

  it('rechaza resultado externo cuando la calificación final ya no da derecho a Extra', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-extra-no-disponible@prueba.test');
    const respuesta = await request(app)
      .post('/api/analiticas/lista-academica/resultados-extra-externos')
      .set(escenario.auth)
      .send({
        periodoId: escenario.periodoId,
        alumnoId: escenario.alumnoId,
        solicitaExtra: true,
        folio: 'FOLIO-EXTRA-01',
        fuenteArchivo: 'acta-extra.pdf',
        documentoSha256: 'b'.repeat(64),
        aciertos: 4,
        totalReactivos: 5,
        criteriosAplicados: 'Revisión manual del documento y cotejo de reactivos contestables.',
        clientRequestId: '6ca25ca0-6821-4718-8fe5-88bc4d8f2b9d'
      })
      .expect(409);
    expect(respuesta.body.error.codigo).toBe('EXTRA_NO_DISPONIBLE');
  });

  it('captura Exámen Global manual en escala física sin crear desglose teórico/práctico', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'global', 'docente-global-manual-lista@prueba.test');
    const ruta = '/api/analiticas/lista-academica/calificaciones';
    await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Exámen Global',
      calificacion: 5.26,
      clientRequestId: 'fd6a22f0-20d5-4355-a7a5-e30b3259c710'
    }).expect(400);

    const alta = await request(app).post(ruta).set(escenario.auth).send({
      periodoId: escenario.periodoId,
      alumnoId: escenario.alumnoId,
      componente: 'Exámen Global',
      calificacion: 4.5,
      clientRequestId: '18764893-3262-4fb1-a521-081e23dd09d8'
    }).expect(201);
    expect(alta.body.calificacion).toMatchObject({ componente: 'Exámen Global', calificacion: 4.5, version: 1 });

    const consulta = await request(app)
      .get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth)
      .expect(200);
    expect(consulta.body.filas).toEqual(expect.arrayContaining([
      expect.objectContaining({ alumnoId: escenario.alumnoId, examenGlobalComponente: '', examenGlobalLista: '4.5', examenGlobalListaVersion: 1 })
    ]));
  });

  it('previsualiza el bono sin escribir y lo guarda de forma versionada por API', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'global', 'docente-bono-lista@prueba.test');
    const rutaPreview = '/api/analiticas/lista-academica/bono/preview';
    const rutaGuardar = '/api/analiticas/lista-academica/calificaciones';
    const previa = await request(app).post(rutaPreview).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, bono: 0.5
    }).expect(200);
    expect(previa.body.preview).toMatchObject({
      alumnoId: escenario.alumnoId, bonoSolicitado: '0.5', regla: 'global-tercer-parcial-aprobado; maximo-10',
      escalaMaxima: 10, requiereConfirmacion: true,
      bonoDistribucion: {
        solicitado: 0.5, aplicado: 0, noAplicado: 0.5,
        calificacionGlobalBase: 10, calificacionGlobalResultante: 10,
        omitidoPorGlobalReprobatorio: false, omitidoPorGlobalDiez: true
      }
    });

    const listaSinEscritura = await request(app).get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth).expect(200);
    const filaSinEscritura = listaSinEscritura.body.filas.find((fila: { alumnoId: string }) => fila.alumnoId === escenario.alumnoId);
    expect(filaSinEscritura.bonoExtracurricularSolicitado).toBe('0');

    const clientRequestId = 'c0f79945-9c65-4599-b36a-a23cd9c08ec2';
    const guardado = await request(app).post(rutaGuardar).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Bono extracurricular',
      calificacion: 0.5, clientRequestId
    }).expect(201);
    expect(guardado.body.calificacion).toMatchObject({ calificacion: 0.5, version: 1 });
    const repetida = await request(app).post(rutaGuardar).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Bono extracurricular',
      calificacion: 0.5, clientRequestId
    }).expect(200);
    expect(repetida.body).toMatchObject({ repetida: true, calificacion: { calificacion: 0.5, version: 1 } });
    await request(app).post(rutaGuardar).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Bono extracurricular',
      calificacion: 0, clientRequestId
    }).expect(409);

    await request(app).post(rutaGuardar).set(escenario.auth).send({
      periodoId: escenario.periodoId, alumnoId: escenario.alumnoId, componente: 'Bono extracurricular',
      calificacion: 0.25, clientRequestId: 'cbe44529-0bec-4086-ae4f-915683bba8d7'
    }).expect(400);

    const consulta = await request(app).get(`/api/analiticas/lista-academica?periodoId=${encodeURIComponent(escenario.periodoId)}`)
      .set(escenario.auth).expect(200);
    expect(consulta.body.filas).toEqual(expect.arrayContaining([
      expect.objectContaining({ alumnoId: escenario.alumnoId, bonoExtracurricularSolicitado: '0.5', bonoExtracurricularVersion: 1 })
    ]));
  });

  it('no expone token o secretos en logs durante exportacion', async () => {
    const escenario = await prepararEscenarioFlujo(app, 'parcial', 'docente-seguridad-lista@prueba.test');
    const token = escenario.token;
    const espiaLog = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const espiaWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const espiaError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    let lineas: string;
    try {
      await request(app)
        .get(`/api/analiticas/lista-academica-firma?periodoId=${encodeURIComponent(escenario.periodoId)}`)
        .set(escenario.auth)
        .expect(200);
      lineas = [...espiaLog.mock.calls, ...espiaWarn.mock.calls, ...espiaError.mock.calls]
        .flat()
        .map((item) => String(item ?? ''))
        .join('\n');
    } finally {
      espiaLog.mockRestore();
      espiaWarn.mockRestore();
      espiaError.mockRestore();
    }
    expect(lineas).not.toContain(token);
    if (process.env.JWT_SECRETO) {
      expect(lineas).not.toContain(process.env.JWT_SECRETO);
    }
  });
});

/**
 * calificacion.omr.payload.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { createHmac, randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app.js';
import { configuracion } from '../src/configuracion.js';
import { prisma } from '../src/infraestructura/baseDatos/sqlite.js';
import { construirTextoQrExamenPagina, extraerResumenQrExamen } from '../src/modulos/modulo_generacion_pdf/domain/qrExamen.js';
import { cerrarSqliteTest, conectarSqliteTest, limpiarSqliteTest } from './utils/sqliteTestDatabase.js';

function refirmarQr(textoQr: string) {
  const limpio = String(textoQr ?? '').trim();
  const firmaCorta = /:S:[A-Z0-9_-]{16}$/i.test(limpio);
  const sinFirma = limpio.replace(/:(?:SG:[A-Z0-9]+|S:[A-Z0-9_-]{16})$/i, '');
  const qrResumen = extraerResumenQrExamen(limpio);
  const keyId = String(qrResumen?.keyId ?? '').trim();
  const secreto =
    (keyId
      ? configuracion.omrQrHmacSecrets[keyId] ??
        configuracion.omrQrHmacSecrets[keyId.toLowerCase()] ??
        configuracion.omrQrHmacSecrets[keyId.toUpperCase()]
      : null) ?? configuracion.omrQrHmacSecret;
  const hmac = createHmac('sha256', secreto).update(sinFirma).digest();
  if (firmaCorta) return `${sinFirma}:S:${hmac.subarray(0, 12).toString('base64url')}`;
  const firma = `H1${hmac.toString('hex').slice(0, 24).toUpperCase()}`;
  return `${sinFirma}:SG:${firma}`;
}

async function crearPreguntaCanonica(
  app: ReturnType<typeof crearApp>,
  auth: { Authorization: string },
  periodoId: string
) {
  const tema = await request(app)
    .post('/api/banco-preguntas/temas')
    .set(auth)
    .send({ periodoId, nombre: 'Payload OMR' })
    .expect(201);
  const temaId = String(tema.body.tema._id);
  const lote = {
    contract: 'evaluapro.reactivos.batch',
    schemaVersion: 1,
    batchId: `omr-payload-${Date.now()}`,
    target: { periodoId, temaIds: [temaId] },
    source: {
      kind: 'ai_generated',
      generator: 'EvaluaPro',
      generatorModel: 'vitest',
      generatedAt: '2026-09-24T00:00:00Z',
      sourceDocumentSha256: null
    },
    items: [{
      externalKey: `omr-payload-${Date.now()}`,
      itemId: null,
      expectedVersion: null,
      format: 'omr.mcq5',
      stem: { format: 'richtext', value: 'Pregunta payload' },
      options: ['A', 'B', 'C', 'D', 'E'].map((key, index) => ({
        key,
        value: key,
        isCorrect: index === 0
      })),
      metadata: { difficultyHypothesis: 'medium' },
      provenance: { origin: 'generated', confidence: 1, notes: 'fixture OMR payload' }
    }]
  };

  const preview = await request(app)
    .post('/api/banco-preguntas/importaciones/preview')
    .set(auth)
    .send(lote)
    .expect(200);
  const confirmado = await request(app)
    .post(`/api/banco-preguntas/importaciones/${preview.body.importId}/confirmar`)
    .set(auth)
    .send({ planHash: preview.body.planHash, payload: lote })
    .expect(200);
  const reactivoId = String(confirmado.body.reactivoIds[0]);

  const detalle = await request(app)
    .get(`/api/banco-preguntas/reactivos/${reactivoId}`)
    .set(auth)
    .expect(200);
  const opciones = detalle.body.reactivo.version.opciones as Array<{ clave: string }>;
  await request(app)
    .post(`/api/banco-preguntas/reactivos/${reactivoId}/verificaciones`)
    .set(auth)
    .send({
      clientRequestId: randomUUID(),
      contentHash: detalle.body.reactivo.version.contentHash,
      respuestaDerivada: 'A',
      razonamiento: 'La opción A coincide con la solución derivada para este reactivo de prueba.',
      opcionesRevision: opciones.map((opcion) => ({ clave: opcion.clave, evaluacion: `Evaluación de control de ${opcion.clave}.` })),
      fuentes: [{ titulo: 'Referencia de fixture', referencia: 'Respuesta de control conocida para las pruebas del payload OMR.' }]
    })
    .expect(201);

  await request(app)
    .post(`/api/banco-preguntas/reactivos/${reactivoId}/revisar`)
    .set(auth)
    .send({})
    .expect(200);
  const publicado = await request(app)
    .post(`/api/banco-preguntas/reactivos/${reactivoId}/publicar`)
    .set(auth)
    .send({})
    .expect(200);

  return String(publicado.body.legacyPreguntaId);
}

async function crearEscenarioBase(app: ReturnType<typeof crearApp>) {
  const registro = await request(app)
    .post('/api/autenticacion/registrar')
    .send({
      nombreCompleto: 'Docente OMR Payload',
      correo: 'docente-omr-payload@cuh.mx',
      contrasena: 'Secreto123!'
    })
    .expect(201);
  const token = registro.body.token as string;
  const auth = { Authorization: `Bearer ${token}` };

  const periodo = await request(app)
    .post('/api/periodos')
    .set(auth)
    .send({
      nombre: 'Periodo Payload',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-01',
      grupos: ['A']
    })
    .expect(201);
  const periodoId = periodo.body.periodo._id as string;

  const alumno = await request(app)
    .post('/api/alumnos')
    .set(auth)
    .send({
      periodoId,
      matricula: 'CUH512410168',
      nombreCompleto: 'Alumno Payload',
      correo: 'alumno-omr-payload@cuh.mx',
      grupo: 'A'
    })
    .expect(201);

  const preguntaId = await crearPreguntaCanonica(app, auth, periodoId);

  const plantilla = await request(app)
    .post('/api/examenes/plantillas')
    .set(auth)
    .send({
      periodoId,
      tipo: 'parcial',
      titulo: 'Plantilla payload',
      numeroPaginas: 2,
      preguntasIds: [preguntaId]
    })
    .expect(201);
  const plantillaId = String(plantilla.body.plantilla._id);
  await request(app)
    .get(`/api/examenes/plantillas/${plantillaId}/previsualizar/pdf/visual`)
    .set(auth)
    .expect(200);

  const examen = await request(app)
    .post('/api/examenes/generados')
    .set(auth)
    .send({ plantillaId })
    .expect(201);

  await request(app)
    .post('/api/entregas/vincular-folio')
    .set(auth)
    .send({
      folio: examen.body.examenGenerado.folio,
      alumnoId: alumno.body.alumno._id
    })
    .expect(201);

  return {
    auth,
    examenGeneradoId: examen.body.examenGenerado._id as string,
    folio: examen.body.examenGenerado.folio as string,
    alumnoId: alumno.body.alumno._id as string,
    qrTexto: String(examen.body.examenGenerado.paginas?.[0]?.qrTexto ?? ''),
    paginasQr: (examen.body.examenGenerado.paginas as Array<{ numero: number; qrTexto: string }>).map((pagina) => ({
      numeroPagina: Number(pagina.numero),
      qrTexto: String(pagina.qrTexto ?? '')
    })),
    templateVersion: Number(examen.body.examenGenerado.mapaOmr?.templateVersion ?? 4) as 4
  };
}

async function crearCapturasQr(base: Awaited<ReturnType<typeof crearEscenarioBase>>) {
  return Promise.all(base.paginasQr.map(async (pagina) => ({
    numeroPagina: pagina.numeroPagina,
    imagenBase64: await QRCode.toDataURL(pagina.qrTexto, { margin: 1, width: 512 })
  })));
}

async function prepararPlantillaInline(base: Awaited<ReturnType<typeof crearEscenarioBase>>) {
  const examen = await prisma.examenGenerado.findUnique({ where: { id: base.examenGeneradoId } });
  if (!examen) throw new Error('No se encontró el examen de prueba para configurar la plantilla inline');

  const mapaOmr = JSON.parse(String(examen.mapaOmr ?? '{}')) as Record<string, any>;
  const paginas = JSON.parse(String(examen.paginas ?? '[]')) as Array<Record<string, any>>;
  const qrTextoPorPagina = new Map(paginas.map((pagina) => [Number(pagina.numero), construirTextoQrExamenPagina({
    folio: base.folio,
    numeroPagina: Number(pagina.numero),
    templateVersion: 4,
    templateId: 'omr-inline-exam-v1',
    compacto: true,
    examId: base.examenGeneradoId
  })]));
  const qrTexto = qrTextoPorPagina.get(1);
  if (!qrTexto) throw new Error('No se encontró la página 1 para configurar el QR inline');

  mapaOmr.templateId = 'omr-inline-exam-v1';
  for (const pagina of Array.isArray(mapaOmr.paginas) ? mapaOmr.paginas : []) {
    pagina.templateId = 'omr-inline-exam-v1';
  }
  for (const pagina of paginas) {
    const qrPagina = qrTextoPorPagina.get(Number(pagina.numero));
    if (qrPagina) pagina.qrTexto = qrPagina;
  }

  await prisma.examenGenerado.update({
    where: { id: base.examenGeneradoId },
    data: { mapaOmr: JSON.stringify(mapaOmr), paginas: JSON.stringify(paginas) }
  });
  base.paginasQr = paginas.map((pagina) => ({ numeroPagina: Number(pagina.numero), qrTexto: String(pagina.qrTexto ?? '') }));
  return qrTexto;
}

describe('calificación OMR payload estricto', () => {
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

  it('rechaza payload OMR con longitud de respuestas inconsistente', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [
          { numeroPregunta: 1, opcion: 'A', confianza: 0.9 },
          { numeroPregunta: 1, opcion: 'A', confianza: 0.88 }
        ],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.9,
          confianzaPromedioPagina: 0.89,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          engineVersion: 'omr-cv',
          geomQuality: 0.91,
          photoQuality: 0.92,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: base.qrTexto
        }
      })
      .expect(422);

    expect(respuesta.body.error.codigo).toBe('OMR_PAYLOAD_INCOMPLETO');
  });

  it('no bloquea solo por una respuesta ambigua, pero exige las capturas originales antes de autocalificar', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        bonoSolicitado: 0.25,
        confirmarBonoAcordeonManual: true,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: null, confianza: 0.99, estadoRespuesta: 'ambigua' }],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.99,
          confianzaPromedioPagina: 0.99,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          engineVersion: 'omr-cv',
          geomQuality: 0.99,
          photoQuality: 0.99,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: base.qrTexto
        }
      })
      .expect(422);

    expect(respuesta.body.error.codigo).toBe('OMR_CAPTURAS_ORIGINALES_REQUERIDAS');
  }, 60_000);

  it('no guarda una doble marca hasta que la revisión resuelva explícitamente el reactivo', async () => {
    const base = await crearEscenarioBase(app);
    const capturasQr = await crearCapturasQr(base);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: null, confianza: 0.55, estadoRespuesta: 'doble_marca', flags: ['doble_marca'] }],
        paginasOmr: capturasQr,
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.99,
          confianzaPromedioPagina: 0.99,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          bonoVisibleConfirmado: false,
          engineVersion: 'omr-cv',
          geomQuality: 0.99,
          photoQuality: 0.99,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: base.qrTexto
        }
      })
      .expect(422);

    expect(respuesta.body.error.codigo).toBe('OMR_RESPUESTAS_PENDIENTES_REVISION');
    expect(respuesta.body.error.detalles.preguntas).toEqual([1]);
  });

  it('rechaza folio de payload que no coincide', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: 'FOLIO-INCORRECTO',
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.9 }],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.9,
          confianzaPromedioPagina: 0.9,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          engineVersion: 'omr-cv',
          geomQuality: 0.91,
          photoQuality: 0.92,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: base.qrTexto
        }
      })
      .expect(409);

    expect(respuesta.body.error.codigo).toBe('OMR_FOLIO_NO_COINCIDE');
  });

  it('registra metadata de revisión con el docente autenticado cuando el análisis requiere revisión', async () => {
    const base = await crearEscenarioBase(app);
    const capturasQr = await crearCapturasQr(base);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.9 }],
        paginasOmr: capturasQr,
        omrAnalisis: {
          estadoAnalisis: 'requiere_revision',
          calidadPagina: 0.7,
          confianzaPromedioPagina: 0.65,
          ratioAmbiguas: 0.15,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          bonoVisibleConfirmado: false,
          engineVersion: 'omr-cv',
          geomQuality: 0.71,
          photoQuality: 0.74,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: ['bajo_contraste'],
          qrTexto: base.qrTexto
        }
      })
      .expect(201);

    expect(respuesta.body.calificacion.omrAuditoria).toMatchObject({ revisionConfirmada: true });
    expect(respuesta.body.calificacion.omrAuditoria.usuarioRevisor).toBeTruthy();
    expect(respuesta.body.calificacion.omrAuditoria.revisionTimestamp).toBeTruthy();
  });

  it('exige confirmación docente del bono en una revisión manual TV4', async () => {
    const base = await crearEscenarioBase(app);
    const capturasQr = await crearCapturasQr(base);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.9 }],
        paginasOmr: capturasQr,
        omrAnalisis: {
          estadoAnalisis: 'requiere_revision',
          calidadPagina: 0.7,
          confianzaPromedioPagina: 0.65,
          ratioAmbiguas: 0.15,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          engineVersion: 'omr-cv',
          geomQuality: 0.71,
          photoQuality: 0.74,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: ['bajo_contraste'],
          qrTexto: base.qrTexto
        }
      })
      .expect(422);

    expect(respuesta.body.error.codigo).toBe('OMR_BONO_CONFIRMACION_MANUAL_REQUERIDA');
  });

  it('bloquea guardado automatico cuando estadoAnalisis!=ok y no hay revisionConfirmada', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.72 }],
        omrAnalisis: {
          estadoAnalisis: 'requiere_revision',
          calidadPagina: 0.75,
          confianzaPromedioPagina: 0.72,
          ratioAmbiguas: 0.2,
          templateVersionDetectada: base.templateVersion,
          engineVersion: 'omr-cv',
          geomQuality: 0.79,
          photoQuality: 0.73,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: ['bajo_contraste'],
          qrTexto: base.qrTexto
        }
      })
      .expect(422);

    expect(respuesta.body.error.codigo).toBe('OMR_REQUIERE_REVISION_MANUAL');
  });

  it('permite calificar la plantilla inline solo después de confirmar la revisión humana', async () => {
    const base = await crearEscenarioBase(app);
    const qrTexto = await prepararPlantillaInline(base);
    const capturasQr = await crearCapturasQr(base);
    const payload = {
      examenGeneradoId: base.examenGeneradoId,
      folio: base.folio,
      alumnoId: base.alumnoId,
      respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.97 }],
      paginasOmr: capturasQr,
      omrAnalisis: {
        estadoAnalisis: 'requiere_revision' as const,
        calidadPagina: 0.48,
        confianzaPromedioPagina: 0.41,
        ratioAmbiguas: 0,
        templateVersionDetectada: base.templateVersion,
        engineVersion: 'omr-cv',
        geomQuality: 0.96,
        photoQuality: 0.96,
        decisionPolicy: 'conservadora_v1',
        motivosRevision: [],
        qrTexto
      }
    };

    const sinRevision = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send(payload)
      .expect(422);
    expect(sinRevision.body.error.codigo).toBe('OMR_REQUIERE_REVISION_MANUAL');

    const revisada = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({ ...payload, omrAnalisis: { ...payload.omrAnalisis, revisionConfirmada: true, bonoVisibleConfirmado: false } })
      .expect(201);
    expect(revisada.body.calificacion.respuestasDetectadas[0].opcion).toBe('A');
    expect(revisada.body.calificacion.omrAuditoria.revisionConfirmada).toBe(true);
    expect(revisada.body.calificacion.omrAuditoria.autoCalificableOmr).toBe(false);
    expect(revisada.body.calificacion.omrAuditoria.usuarioRevisor).toBeTruthy();
    expect(revisada.body.calificacion.omrAuditoria.revisionTimestamp).toBeTruthy();
    expect(revisada.body.calificacion.omrAuditoria.qrValidationMode).toBe('manifest-exact');
  });

  it('rechaza paginasOmr sin omrAnalisis completo', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        paginasOmr: [
          {
            numeroPagina: 1,
            imagenBase64: 'data:image/png;base64,AQIDBA=='
          }
        ]
      })
      .expect(400);

    expect(respuesta.body.error.codigo).toBe('VALIDACION');
  });

  it('rechaza un QR corto firmado cuya página no existe en el manifiesto local', async () => {
    const base = await crearEscenarioBase(app);
    const qrMutado = refirmarQr(String(base.qrTexto).replace(':P1:', ':P3:'));
    const capturasQr = await crearCapturasQr(base);
    capturasQr[0]!.imagenBase64 = await QRCode.toDataURL(qrMutado, { margin: 1, width: 512 });

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.97, estadoRespuesta: 'respondida' }],
        paginasOmr: capturasQr,
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.98,
          confianzaPromedioPagina: 0.97,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          engineVersion: 'omr-cv',
          geomQuality: 0.96,
          photoQuality: 0.96,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: qrMutado
        }
      })
      .expect(409);

    expect(respuesta.body.error.codigo).toBe('OMR_QR_NO_COINCIDE_MANIFIESTO');
  });

  it('rechaza QR corto cuando el examen no conserva páginas/manifiesto locales', async () => {
    const base = await crearEscenarioBase(app);
    await prisma.examenGenerado.update({
      where: { id: base.examenGeneradoId },
      data: { paginas: '[]' }
    });

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.97 }],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.98,
          confianzaPromedioPagina: 0.97,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          engineVersion: 'omr-cv',
          geomQuality: 0.96,
          photoQuality: 0.96,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: base.qrTexto
        }
      })
      .expect(409);

    expect(respuesta.body.error.codigo).toBe('OMR_QR_MANIFIESTO_REQUERIDO');
  });

  it('rechaza un QR corto cuya identidad no coincide byte a byte con el manifiesto', async () => {
    const base = await crearEscenarioBase(app);
    const qrMutado = String(base.qrTexto).replace('EXAMEN:', 'examen:');

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.97 }],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.98,
          confianzaPromedioPagina: 0.97,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          engineVersion: 'omr-cv',
          geomQuality: 0.96,
          photoQuality: 0.96,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: qrMutado
        }
      })
      .expect(409);

    expect(respuesta.body.error.codigo).toBe('OMR_QR_NO_COINCIDE_MANIFIESTO');
  });

  it('rechaza qrTexto con firma invalida aunque el resto del payload parezca consistente', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.97 }],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.98,
          confianzaPromedioPagina: 0.97,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          revisionConfirmada: true,
          engineVersion: 'omr-cv',
          geomQuality: 0.96,
          photoQuality: 0.96,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: String(base.qrTexto)
            .replace(/:S:[A-Z0-9_-]{16}$/i, ':S:AAAAAAAAAAAAAAAA')
            .replace(/:SG:H1[A-Z0-9]{24}$/i, `:SG:H1${'A'.repeat(24)}`)
        }
      })
      .expect(409);

    expect(respuesta.body.error.codigo).toBe('OMR_QR_FIRMA_INVALIDA');
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: base.examenGeneradoId } })).toBe(0);
  });

  it('valida el QR corto exacto, pero exige las capturas originales antes de calificar', async () => {
    const base = await crearEscenarioBase(app);

    const respuesta = await request(app)
      .post('/api/calificaciones/calificar')
      .set(base.auth)
      .send({
        examenGeneradoId: base.examenGeneradoId,
        folio: base.folio,
        alumnoId: base.alumnoId,
        respuestasDetectadas: [{ numeroPregunta: 1, opcion: 'A', confianza: 0.97, estadoRespuesta: 'respondida' }],
        omrAnalisis: {
          estadoAnalisis: 'ok',
          calidadPagina: 0.98,
          confianzaPromedioPagina: 0.97,
          ratioAmbiguas: 0,
          templateVersionDetectada: base.templateVersion,
          engineVersion: 'omr-cv',
          geomQuality: 0.96,
          photoQuality: 0.96,
          decisionPolicy: 'conservadora_v1',
          motivosRevision: [],
          qrTexto: base.qrTexto
        }
      })
      .expect(422);

    expect(respuesta.body.error.codigo).toBe('OMR_CAPTURAS_ORIGINALES_REQUERIDAS');
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: base.examenGeneradoId } })).toBe(0);
  });
});


/**
 * omrJobsWorkflow.test
 *
 * Responsabilidad: verificar el contrato HTTP del workflow OMR moderno.
 */
import request from 'supertest';
import express from 'express';
import QRCode from 'qrcode';
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { prisma } from '../../src/infraestructura/baseDatos/sqlite.js';
import { resolverRutaPdfExamen } from '../../src/infraestructura/archivos/almacenLocal.js';
import { ErrorAplicacion } from '../../src/compartido/errores/errorAplicacion.js';
import { extraerResumenQrExamen } from '../../src/modulos/modulo_generacion_pdf/domain/qrExamen.js';
import { crearCargadorArchivosPdfOmr } from '../../src/modulos/modulo_escaneo_omr/rutasEscaneoOmr.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cerrarSqliteTest, conectarSqliteTest, limpiarSqliteTest } from '../utils/sqliteTestDatabase.js';
import { verificarReactivoPrueba } from '../utils/verificarReactivoPrueba.js';

const controlLectorQr = vi.hoisted(() => ({ forzarFalloLecturaDirecta: false, confirmarSinBonoEnPrueba: false }));
vi.mock('../../src/modulos/modulo_escaneo_omr/servicioOmr.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/modulos/modulo_escaneo_omr/servicioOmr.js')>();
  return {
    ...actual,
    leerQrDesdeImagen: vi.fn(async (imagenBase64: string) => (
      controlLectorQr.forzarFalloLecturaDirecta ? undefined : actual.leerQrDesdeImagen(imagenBase64)
    ))
  };
});

vi.mock('../../src/modulos/modulo_escaneo_omr/infra/ocrPieOmr.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/modulos/modulo_escaneo_omr/infra/ocrPieOmr.js')>();
  return {
    ...actual,
    leerBonoVisibleOmr: vi.fn(async (...args: Parameters<typeof actual.leerBonoVisibleOmr>) => (
      controlLectorQr.confirmarSinBonoEnPrueba ? { bono: 0 as const, confianza: 100 } : actual.leerBonoVisibleOmr(...args)
    ))
  };
});

describe('límite agregado multipart OMR', () => {
  it('corta la escritura al superar el tamaño total y limpia los temporales', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-omr-limit-test-'));
    const appCarga = express();
    appCarga.post('/ingesta', crearCargadorArchivosPdfOmr(10, root), async (req, res) => {
      const cargados = req.files as Record<string, Express.Multer.File[]> | undefined;
      const files = cargados ? Object.values(cargados).flat() : [];
      await Promise.all(files.map((file) => fs.rm(path.dirname(file.path), { recursive: true, force: true })));
      res.status(201).json({ sizes: files.map((file) => file.size) });
    });
    appCarga.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (error instanceof ErrorAplicacion) {
        res.status(error.estadoHttp).json({ error: { codigo: error.codigo } });
        return;
      }
      next(error);
    });

    try {
      const dentroDelLimite = await request(appCarga)
        .post('/ingesta')
        .attach('archivos', Buffer.from('12345'), { filename: 'a.pdf', contentType: 'application/pdf' })
        .attach('archivos', Buffer.from('67890'), { filename: 'b.pdf', contentType: 'application/pdf' })
        .expect(201);
      expect(dentroDelLimite.body.sizes).toEqual([5, 5]);

      const referenciaIncluida = await request(appCarga)
        .post('/ingesta')
        .attach('archivos', Buffer.from('12345'), { filename: 'capturas.pdf', contentType: 'application/pdf' })
        .attach('referencia', Buffer.from('67890'), { filename: 'referencia.pdf', contentType: 'application/pdf' })
        .expect(201);
      expect(referenciaIncluida.body.sizes).toEqual([5, 5]);

      const excedido = await request(appCarga)
        .post('/ingesta')
        .attach('archivos', Buffer.from('123456'), { filename: 'a.pdf', contentType: 'application/pdf' })
        .attach('archivos', Buffer.from('78901'), { filename: 'b.pdf', contentType: 'application/pdf' })
        .expect(413);
      expect(excedido.body.error.codigo).toBe('OMR_PDF_TAMANO_INVALIDO');
      expect(await fs.readdir(root)).toEqual([]);

      const excedidoConReferencia = await request(appCarga)
        .post('/ingesta')
        .attach('archivos', Buffer.from('123456'), { filename: 'capturas.pdf', contentType: 'application/pdf' })
        .attach('referencia', Buffer.from('78901'), { filename: 'referencia.pdf', contentType: 'application/pdf' })
        .expect(413);
      expect(excedidoConReferencia.body.error.codigo).toBe('OMR_PDF_TAMANO_INVALIDO');
      expect(await fs.readdir(root)).toEqual([]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

function parsearBinario(res: NodeJS.ReadableStream, cb: (error: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}

function extraerEntradasZip(buffer: Buffer) {
  const entries = new Map<string, Buffer>();
  let offset = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  while (offset >= 0 && offset + 46 <= buffer.length && buffer.readUInt32LE(offset) === 0x02014b50) {
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const name = buffer.toString('utf8', nameStart, nameStart + nameLength);
    if (method !== 0) throw new Error(`Método ZIP inesperado: ${method}`);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    entries.set(name, buffer.subarray(dataStart, dataStart + compressedSize));
    offset = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), offset + 46 + nameLength + extraLength + commentLength);
  }
  return entries;
}

describe('workflow OMR por jobs', () => {
  let app: import('express').Express;
  let recuperarIngestasPdfOmrInterrumpidas: () => Promise<number>;
  let directorioGatePiloto: string | undefined;
  const preguntasPorEscenario = 5;

  beforeAll(async () => {
    vi.stubEnv('EVALUAPRO_OMR_TV4_REAL_PILOT_REPORT', '');
    vi.resetModules();
    const { OMR_RUNTIME_CONFIG_SHA256 } = await import('../../src/modulos/modulo_escaneo_omr/politicaAutoCalificacionOmr.js');
    const { EVALUAPRO_OMR_EVALUATOR_CODE_SHA256 } = await import('../../src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.js');
    directorioGatePiloto = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-omr-test-gate-'));
    const reporteGatePath = path.join(directorioGatePiloto, 'pilot-report.json');
    // Reporte sintético de fixture para habilitar las rutas de integración; nunca se usa en runtime.
    await fs.writeFile(reporteGatePath, JSON.stringify({
      datasetType: 'tv4_pilot_real',
      status: 'passed',
      ok: true,
      checks: {
        precision: true,
        falsePositiveRate: true,
        invalidDetectionRate: true,
        pagePassRate: true,
        autoGradeTrustRate: true,
        autoCoverageRate: true,
        gradeConsistencyObserved: true,
        bonusConsistencyObserved: true
      },
      thresholds: { gradeConsistencyObservedMin: 1, autoCoverageMin: 1 },
      metrics: {
        totalCaptures: 24,
        pagePassRate: 1,
        autoGradeTrustRate: 1,
        gradeComparisons: 149,
        bonusComparisons: 149,
        gradeConsistency: 1,
        bonusConsistency: 1,
        automaticGradeDiscordances: 0,
        bonusDiscordances: 0,
        gradeConsistencyLower95: 0.980095,
        bonusConsistencyLower95: 0.980095,
        autoCoverageRate: 1,
        humanReviewedRows: 24,
        humanReviewerCount: 2
      },
      batchGate: { status: 'passed', minimumIndependentExams: 12, gradeComparisons: 149, bonusComparisons: 149, passed: true },
      populationGate: {
        status: 'passed',
        method: 'clopper_pearson_one_sided_exact_binomial_lower_bound',
        confidenceLevel: 0.95,
        minimumLowerBound: 0.98,
        minimumIndependentExamsAtZeroDiscordances: 149,
        grade: { independentExams: 149, discordances: 0, lowerBound: 0.980095 },
        bonus: { independentExams: 149, discordances: 0, lowerBound: 0.980095 },
        passed: true
      },
      evidenceHashes: {
        manifestSha256: 'a'.repeat(64),
        groundTruthSha256: 'b'.repeat(64),
        answerKeySha256: 'c'.repeat(64),
        captureAssetsSha256: 'd'.repeat(64),
        evaluatorCodeSha256: EVALUAPRO_OMR_EVALUATOR_CODE_SHA256,
        omrRuntimeConfigSha256: OMR_RUNTIME_CONFIG_SHA256
      }
    }), 'utf8');
    vi.stubEnv('EVALUAPRO_OMR_TV4_REAL_PILOT_REPORT', reporteGatePath);
    await conectarSqliteTest();
    vi.resetModules();
    const [{ crearApp }, controladorIngesta] = await Promise.all([
      import('../../src/app.js'),
      import('../../src/modulos/modulo_escaneo_omr/controladorIngestaPdfOmr.js')
    ]);
    app = crearApp();
    recuperarIngestasPdfOmrInterrumpidas = controladorIngesta.recuperarIngestasPdfOmrInterrumpidas;
  });

  beforeEach(async () => {
    controlLectorQr.forzarFalloLecturaDirecta = false;
    controlLectorQr.confirmarSinBonoEnPrueba = false;
    await limpiarSqliteTest();
  });

  afterEach(() => {
    controlLectorQr.forzarFalloLecturaDirecta = false;
    controlLectorQr.confirmarSinBonoEnPrueba = false;
  });

  afterAll(async () => {
    await cerrarSqliteTest();
    vi.unstubAllEnvs();
    if (directorioGatePiloto) await fs.rm(directorioGatePiloto, { recursive: true, force: true });
  });

  async function registrar(correo: string) {
    const respuesta = await request(app)
      .post('/api/autenticacion/registrar')
      .send({ nombreCompleto: 'Docente OMR', correo, contrasena: 'Secreto123!' })
      .expect(201);
    return respuesta.body.token as string;
  }

  async function prepararExamen(
    auth: { Authorization: string },
    nombrePeriodo = 'Periodo OMR',
    opciones: { totalReactivos?: number; numeroPaginas?: number } = {}
  ) {
    const periodo = await request(app)
      .post('/api/periodos')
      .set(auth)
      .send({ nombre: nombrePeriodo, fechaInicio: '2025-01-01', fechaFin: '2025-06-01', grupos: ['A'] })
      .expect(201);
    const periodoId = periodo.body.periodo._id as string;
    const tema = await request(app)
      .post('/api/banco-preguntas/temas')
      .set(auth)
      .send({ periodoId, nombre: 'OMR jobs' })
      .expect(201);
    const temaId = String(tema.body.tema._id);
    const sufijo = Date.now();
    const lote = {
      contract: 'evaluapro.reactivos.batch',
      schemaVersion: 1,
      batchId: `omr-jobs-${sufijo}`,
      target: { periodoId, temaIds: [temaId] },
      source: {
        kind: 'manual',
        generator: 'integracion-backend',
        generatedAt: '2026-09-24T00:00:00Z',
        sourceDocumentSha256: null
      },
      items: Array.from({ length: opciones.totalReactivos ?? preguntasPorEscenario }, (_, index) => ({
        externalKey: `omr-jobs-${sufijo}-${index + 1}`,
        itemId: null,
        expectedVersion: null,
        format: 'omr.mcq5',
        stem: { format: 'richtext', value: `Pregunta OMR ${index + 1}` },
        options: ['A', 'B', 'C', 'D', 'E'].map((key, optionIndex) => ({
          key,
          value: key,
          isCorrect: optionIndex === 0
        })),
        metadata: { difficultyHypothesis: 'medium' },
        provenance: { origin: 'authored', confidence: 1, notes: 'fixture OMR jobs' }
      }))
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
    const preguntasIds: string[] = [];
    for (const reactivoId of confirmado.body.reactivoIds as string[]) {
      await verificarReactivoPrueba(app, auth, String(reactivoId));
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
      preguntasIds.push(String(publicado.body.legacyPreguntaId));
    }
    const plantilla = await request(app)
      .post('/api/examenes/plantillas')
      .set(auth)
      .send({ periodoId, tipo: 'parcial', titulo: 'Plantilla OMR jobs', numeroPaginas: opciones.numeroPaginas ?? 2, preguntasIds })
      .expect(201);
    await request(app)
      .get(`/api/examenes/plantillas/${plantilla.body.plantilla._id}/previsualizar/pdf/visual`)
      .set(auth)
      .expect(200);
    const examen = await request(app)
      .post('/api/examenes/generados')
      .set(auth)
      .send({ plantillaId: plantilla.body.plantilla._id })
      .expect(201);
    return {
      examenId: examen.body.examenGenerado._id as string,
      plantillaId: plantilla.body.plantilla._id as string,
      periodoId,
      folio: examen.body.examenGenerado.folio as string,
      qrTexto: String(examen.body.examenGenerado.paginas?.[0]?.qrTexto ?? '')
    };
  }

  it('publica huellas de clave y variante y distingue el estado del manifiesto firmado', async () => {
    const token = await registrar('omr-jobs-manifest-candidate@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const exam = await prisma.examenGenerado.findUniqueOrThrow({
      where: { id: escenario.examenId },
      include: { alumno: { select: { id: true, nombreCompleto: true, grupo: true } } }
    });
    const { candidatosIngestaOmr } = await import('../../src/modulos/modulo_escaneo_omr/controladorIngestaPdfOmr.js');
    const [candidate] = candidatosIngestaOmr([exam as never]);

    expect(escenario.qrTexto).toContain(':LI:');
    expect(candidate?.variantHashes).toHaveLength(1);
    expect(candidate?.variantHashes[0]).toMatch(/^[A-Z0-9]{12}$/);
    expect(candidate?.answerKeyHashes).toHaveLength(1);
    expect(candidate?.answerKeyHashes[0]).toMatch(/^[A-Z0-9]{12}$/);
    expect(candidate?.answerKeySnapshotQuestions).toBe(preguntasPorEscenario);
    expect(candidate?.variantVerified).toBe(true);
    expect(candidate?.answerKeySnapshotVerified).toBe(true);

    const manifest = JSON.parse(String(exam.recoveryManifest)) as Record<string, unknown>;
    const invalidExam = { ...exam, recoveryManifest: JSON.stringify({ ...manifest, answerKeyHash: 'INVALIDO' }) };
    const [invalidCandidate] = candidatosIngestaOmr([invalidExam as never]);
    expect(invalidCandidate?.variantHashes).toHaveLength(0);
    expect(invalidCandidate?.answerKeyHashes).toHaveLength(0);
    expect(invalidCandidate?.variantVerified).toBe(false);
    expect(invalidCandidate?.answerKeySnapshotVerified).toBe(false);

    const variantMap = JSON.parse(String(exam.mapaVariante)) as { ordenPreguntas: string[]; ordenOpcionesPorPregunta: Record<string, number[]> };
    const firstQuestionId = variantMap.ordenPreguntas[0]!;
    const alteredOptions = [...variantMap.ordenOpcionesPorPregunta[firstQuestionId]!].reverse();
    const inconsistentExam = { ...exam, mapaVariante: JSON.stringify({
      ...variantMap,
      ordenOpcionesPorPregunta: { ...variantMap.ordenOpcionesPorPregunta, [firstQuestionId]: alteredOptions }
    }) };
    const [inconsistentCandidate] = candidatosIngestaOmr([inconsistentExam as never]);
    expect(inconsistentCandidate?.variantVerified).toBe(false);
    expect(inconsistentCandidate?.answerKeySnapshotVerified).toBe(false);
  }, 300_000);

  it('finaliza idempotentemente un job persistido que cubre mapa, respuestas e identidad', async () => {
    const token = await registrar('omr-jobs-finalize-complete@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const sufijoAlumno = Date.now();
    const alumno = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({
        periodoId: escenario.periodoId,
        matricula: `CUH${String(sufijoAlumno % 1_000_000_000).padStart(9, '0')}`,
        nombreCompleto: 'Alumno OMR finalización completa',
        correo: `omr-finalize-${sufijoAlumno}@prueba.test`,
        grupo: 'A'
      })
      .expect(201);
    const alumnoId = String(alumno.body.alumno._id);
    await prisma.examenGenerado.update({ where: { id: escenario.examenId }, data: { alumnoId } });

    const [examen, periodo] = await Promise.all([
      prisma.examenGenerado.findUniqueOrThrow({ where: { id: escenario.examenId } }),
      prisma.periodo.findUniqueOrThrow({ where: { id: escenario.periodoId }, select: { docenteId: true } })
    ]);
    const mapaOmr = JSON.parse(String(examen.mapaOmr)) as {
      paginas: Array<{
        numeroPagina: number;
        tipoPagina?: string;
        preguntas: Array<{ numeroPregunta: number }>;
      }>;
    };
    const manifiestoRecuperacion = JSON.parse(String(examen.recoveryManifest)) as {
      pages: Array<{ numeroPagina: number; qrTexto: string }>;
    };
    const qrTextoPorPagina = new Map(manifiestoRecuperacion.pages.map((pagina) => [pagina.numeroPagina, pagina.qrTexto]));
    const paginas = mapaOmr.paginas
      .filter((pagina) => pagina.tipoPagina !== 'reverso-vacio')
      .map((pagina) => {
        const observedQrText = qrTextoPorPagina.get(pagina.numeroPagina);
        if (!observedQrText) throw new Error(`El manifiesto no incluye QR firmado para la página ${pagina.numeroPagina}.`);
        return {
          sheetSerial: `${examen.folio}-P${pagina.numeroPagina}`,
          pageIndex: pagina.numeroPagina,
          ...(pagina.tipoPagina ? { pageType: pagina.tipoPagina } : {}),
          scanStatus: 'accepted',
          confidence: 1,
          autoGradable: true,
          manualReviewRequired: false,
          identityResult: { studentId: alumnoId },
          resultado: { qrTexto: observedQrText },
          responses: pagina.preguntas.map((pregunta) => ({
            numeroPregunta: pregunta.numeroPregunta,
            opcion: 'A',
            estadoRespuesta: 'respondida',
            flags: []
          })),
          exceptions: []
        };
      });
    expect(paginas.length).toBeGreaterThan(0);

    const jobId = randomUUID();
    await prisma.omrScanJob.create({
      data: {
        id: jobId,
        docenteId: periodo.docenteId,
        periodoId: escenario.periodoId,
        plantillaId: escenario.plantillaId,
        estado: 'completed',
        totalHojas: paginas.length,
        procesadas: paginas.length,
        metadata: JSON.stringify({
          version: 1,
          assessmentId: escenario.examenId,
          folio: examen.folio,
          sourceType: 'image_batch',
          pages: paginas,
          errors: [],
          reviewResolutions: []
        })
      }
    });
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });

    const finalizado = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({});
    expect(finalizado.status, JSON.stringify(finalizado.body)).toBe(200);
    expect(finalizado.body.job).toMatchObject({ jobId, status: 'finalized', pagesTotal: paginas.length });
    expect(finalizado.body.job.summary.finalizedAt).toEqual(expect.any(String));

    const repetido = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({})
      .expect(200);
    expect(repetido.body.job.status).toBe('finalized');
    expect(repetido.body.job.summary.finalizedAt).toBe(finalizado.body.job.summary.finalizedAt);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);

    const manifiesto = JSON.parse(String(examen.recoveryManifest)) as { signature: string };
    const { verificarRecoveryManifest } = await import('../../src/modulos/modulo_generacion_pdf/domain/recoveryManifest.js');
    expect(verificarRecoveryManifest(manifiesto as never)).toBe(true);
    const manifiestoAlterado = {
      ...manifiesto,
      signature: (manifiesto.signature.startsWith('A') ? 'B' : 'A') + manifiesto.signature.slice(1)
    };
    expect(verificarRecoveryManifest(manifiestoAlterado as never)).toBe(false);
    await prisma.examenGenerado.update({
      where: { id: escenario.examenId },
      data: { recoveryManifest: JSON.stringify(manifiestoAlterado) }
    });
    const jobManifiestoCorruptoId = randomUUID();
    await prisma.omrScanJob.create({
      data: {
        id: jobManifiestoCorruptoId,
        docenteId: periodo.docenteId,
        periodoId: escenario.periodoId,
        plantillaId: escenario.plantillaId,
        estado: 'completed',
        totalHojas: paginas.length,
        procesadas: paginas.length,
        metadata: JSON.stringify({
          version: 1,
          assessmentId: escenario.examenId,
          folio: examen.folio,
          sourceType: 'image_batch',
          pages: paginas,
          errors: [],
          reviewResolutions: []
        })
      }
    });
    const cierreManifiestoCorrupto = await request(app)
      .post('/api/omr/jobs/' + jobManifiestoCorruptoId + '/finalize')
      .set(auth)
      .send({});
    expect(cierreManifiestoCorrupto.body.error.codigo).toBe('OMR_MANIFIESTO_RECUPERACION_INVALIDO');
    const jobManifiestoCorrupto = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobManifiestoCorruptoId } });
    const finalizedAtManifiestoCorrupto = JSON.parse(String(jobManifiestoCorrupto.metadata)).finalizedAt;
    const calificacionesDespuesDeManifiestoCorrupto = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });
    expect({
      httpStatus: cierreManifiestoCorrupto.status,
      estado: jobManifiestoCorrupto.estado,
      finalizedAt: finalizedAtManifiestoCorrupto,
      calificaciones: calificacionesDespuesDeManifiestoCorrupto
    }).toEqual({ httpStatus: 409, estado: 'completed', finalizedAt: undefined, calificaciones: calificacionesAntes });

    await prisma.examenGenerado.update({
      where: { id: escenario.examenId },
      data: { recoveryManifest: null, recoveryManifestHash: null }
    });
    const cierreManifiestoAusente = await request(app)
      .post('/api/omr/jobs/' + jobManifiestoCorruptoId + '/finalize')
      .set(auth)
      .send({})
      .expect(409);
    expect(cierreManifiestoAusente.body.error.codigo).toBe('OMR_MANIFIESTO_RECUPERACION_INVALIDO');
    const jobSigueAbiertoSinManifiesto = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobManifiestoCorruptoId } });
    expect(jobSigueAbiertoSinManifiesto.estado).toBe('completed');
    expect(JSON.parse(String(jobSigueAbiertoSinManifiesto.metadata)).finalizedAt).toBeUndefined();
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);

    const mapaOmrValido = String(examen.mapaOmr);
    const mapaOmrAlterado = { ...JSON.parse(mapaOmrValido), integridadProbe: true };
    await prisma.examenGenerado.update({
      where: { id: escenario.examenId },
      data: {
        recoveryManifest: String(examen.recoveryManifest),
        recoveryManifestHash: String(examen.recoveryManifestHash),
        mapaOmr: JSON.stringify(mapaOmrAlterado)
      }
    });
    const cierreMapaDiscrepante = await request(app)
      .post('/api/omr/jobs/' + jobManifiestoCorruptoId + '/finalize')
      .set(auth)
      .send({})
      .expect(409);
    expect(cierreMapaDiscrepante.body.error.codigo).toBe('OMR_MANIFIESTO_RECUPERACION_INVALIDO');
    const jobSigueAbiertoConMapaDiscrepante = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobManifiestoCorruptoId } });
    expect(jobSigueAbiertoConMapaDiscrepante.estado).toBe('completed');
    expect(JSON.parse(String(jobSigueAbiertoConMapaDiscrepante.metadata)).finalizedAt).toBeUndefined();
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);

    const hashValido = String(examen.recoveryManifestHash);
    const hashPersistidoAlterado = (hashValido.startsWith('A') ? 'B' : 'A') + hashValido.slice(1);
    await prisma.examenGenerado.update({
      where: { id: escenario.examenId },
      data: { recoveryManifest: String(examen.recoveryManifest), recoveryManifestHash: hashPersistidoAlterado, mapaOmr: mapaOmrValido }
    });
    const cierreHashPersistidoAlterado = await request(app)
      .post('/api/omr/jobs/' + jobManifiestoCorruptoId + '/finalize')
      .set(auth)
      .send({})
      .expect(409);
    expect(cierreHashPersistidoAlterado.body.error.codigo).toBe('OMR_MANIFIESTO_RECUPERACION_INVALIDO');
    const jobSigueAbiertoTrasHashAlterado = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobManifiestoCorruptoId } });
    expect(jobSigueAbiertoTrasHashAlterado.estado).toBe('completed');
    expect(JSON.parse(String(jobSigueAbiertoTrasHashAlterado.metadata)).finalizedAt).toBeUndefined();
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);
  }, 300_000);

  it('bloquea un QR de otro examen del mismo alumno aunque la hoja se resuelva manualmente', async () => {
    const token = await registrar('omr-jobs-foreign-qr-same-student@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth, 'Periodo OMR QR mismo alumno');
    const otroExamen = await request(app)
      .post('/api/examenes/generados')
      .set(auth)
      .send({ plantillaId: escenario.plantillaId })
      .expect(201);
    const sufijo = Date.now();
    const alumno = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({
        periodoId: escenario.periodoId,
        matricula: `CUH${String(sufijo % 1_000_000_000).padStart(9, '0')}`,
        nombreCompleto: 'Alumno QA QR ajeno',
        correo: `omr-foreign-qr-same-student-${sufijo}@prueba.test`,
        grupo: 'A'
      })
      .expect(201);
    const alumnoId = String(alumno.body.alumno._id);
    await prisma.examenGenerado.updateMany({
      where: { id: { in: [escenario.examenId, String(otroExamen.body.examenGenerado._id)] } },
      data: { alumnoId }
    });

    const [examen, examenAjeno, periodo] = await Promise.all([
      prisma.examenGenerado.findUniqueOrThrow({ where: { id: escenario.examenId } }),
      prisma.examenGenerado.findUniqueOrThrow({ where: { id: String(otroExamen.body.examenGenerado._id) } }),
      prisma.periodo.findUniqueOrThrow({ where: { id: escenario.periodoId }, select: { docenteId: true } })
    ]);
    const mapa = JSON.parse(String(examen.mapaOmr)) as {
      paginas: Array<{ numeroPagina: number; tipoPagina?: string; preguntas: Array<{ numeroPregunta: number }> }>;
    };
    const paginasExamen = JSON.parse(String(examen.paginas)) as Array<{ numero: number; qrTexto: string }>;
    const paginasAjeno = JSON.parse(String(examenAjeno.paginas)) as Array<{ numero: number; qrTexto: string }>;
    const paginas = mapa.paginas
      .filter((page) => page.tipoPagina !== 'reverso-vacio')
      .map((page) => ({
        sheetSerial: `${examen.folio}-P${page.numeroPagina}`,
        pageIndex: page.numeroPagina,
        ...(page.tipoPagina ? { pageType: page.tipoPagina } : {}),
        scanStatus: 'accepted',
        confidence: 1,
        autoGradable: true,
        manualReviewRequired: false,
        identityResult: { studentId: alumnoId },
        resultado: {
          estadoAnalisis: 'ok',
          calidadPagina: 1,
          ratioAmbiguas: 0,
          confianzaPromedioPagina: 1,
          qrTexto: String(paginasExamen.find((candidate) => candidate.numero === page.numeroPagina)?.qrTexto ?? '')
        },
        responses: page.preguntas.map((pregunta) => ({
          numeroPregunta: pregunta.numeroPregunta,
          opcion: 'A',
          estadoRespuesta: 'respondida',
          flags: []
        })),
        exceptions: [] as Array<{ code: string; severity: string; message: string }>
      }));
    const paginaAjena = paginas.find((page) => page.pageIndex === 1)!;
    const qrDeOtroExamen = String(paginasAjeno.find((page) => page.numero === 1)?.qrTexto ?? '');
    expect(qrDeOtroExamen).not.toBe('');
    expect(qrDeOtroExamen).not.toBe(paginaAjena.resultado.qrTexto);
    expect(extraerResumenQrExamen(qrDeOtroExamen)?.payloadSignatureValid).toBe(true);
    paginaAjena.scanStatus = 'needs_review';
    paginaAjena.autoGradable = false;
    paginaAjena.manualReviewRequired = true;
    paginaAjena.resultado.qrTexto = qrDeOtroExamen;
    paginaAjena.responses = paginaAjena.responses.map((response) => ({
      ...response,
      opcion: null,
      estadoRespuesta: 'ambigua'
    }));
    paginaAjena.exceptions = [{
      code: 'OMR_QR_FUERA_DEL_LOTE_SELECCIONADO',
      severity: 'blocking',
      message: 'QR firmado de otro examen del mismo alumno.'
    }];

    const jobId = randomUUID();
    await prisma.omrScanJob.create({
      data: {
        id: jobId,
        docenteId: periodo.docenteId,
        periodoId: escenario.periodoId,
        plantillaId: escenario.plantillaId,
        estado: 'completed',
        totalHojas: paginas.length,
        procesadas: paginas.length,
        metadata: JSON.stringify({
          version: 1,
          assessmentId: escenario.examenId,
          folio: examen.folio,
          sourceType: 'image_batch',
          pages: paginas,
          errors: [],
          reviewResolutions: []
        })
      }
    });
    await request(app)
      .post(`/api/omr/jobs/${jobId}/exceptions/${encodeURIComponent(paginaAjena.sheetSerial)}/resolve`)
      .set(auth)
      .send({
        resolutionReason: 'Cotejo sintético de respuestas con el examen seleccionado.',
        finalIdentity: { studentId: alumnoId },
        finalResponses: paginaAjena.responses.map((response) => ({ numeroPregunta: response.numeroPregunta, opcion: 'A' })),
        overrides: { versionCode: 'A' }
      })
      .expect(200);

    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });
    const cierre = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({})
      .expect(409);
    expect(cierre.body.error.codigo).toBe('OMR_JOB_PENDIENTE_REVISION');
    expect(cierre.body.error.detalles.reasonCodes).toContain('OMR_QR_NO_CORRESPONDE');
    const job = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    expect(job.estado).toBe('completed');
    expect(JSON.parse(String(job.metadata)).finalizedAt).toBeUndefined();
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);
  }, 300_000);

  it('carga detalle, procesa captura, resuelve una hoja y bloquea el cierre con páginas faltantes', async () => {
    const token = await registrar('omr-jobs-a@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const sufijoAlumno = Date.now();
    const alumno = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({
        periodoId: escenario.periodoId,
        matricula: `CUH${String(sufijoAlumno % 1_000_000_000).padStart(9, '0')}`,
        nombreCompleto: 'Alumno OMR de prueba',
        correo: `omr-jobs-${sufijoAlumno}@prueba.test`,
        grupo: 'A'
      })
      .expect(201);
    const alumnoId = String(alumno.body.alumno._id);
    await prisma.examenGenerado.update({ where: { id: escenario.examenId }, data: { alumnoId } });

    const detalle = await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}`)
      .set(auth)
      .expect(200);
    expect(detalle.body.assessment._id).toBe(escenario.examenId);
    expect(detalle.body.assessment.omrSheetPdfUrl).toContain(`/examenes/generados/${escenario.examenId}/pdf`);

    const imagenBase64 = await QRCode.toDataURL(escenario.qrTexto, { margin: 1, width: 512 });
    const creado = await request(app)
      .post('/api/omr/jobs')
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        clientRequestId: 'c0d2d9b4-a7b5-4c87-9b9d-2ab9be381238',
        sourceType: 'image_batch',
        capturas: [{ nombreArchivo: 'hoja.png', imagenBase64 }]
      })
      .expect(201);
    expect(creado.body.job.status).toBe('completed');
    expect(creado.body.job.pages).toHaveLength(1);
    expect(creado.body.job.pages[0].responses[0]).toMatchObject({
      numeroPregunta: 1,
      estadoRespuesta: expect.any(String),
      flags: expect.any(Array),
      candidatas: expect.any(Array)
    });
    expect(creado.body.job.pages[0].responses[0]).toHaveProperty('opcionDetectada');
    expect(creado.body.job.pages[0].responses[0].candidatas).toHaveLength(3);
    const sheetSerial = creado.body.job.pages[0].sheetSerial as string;
    const jobId = creado.body.job.jobId as string;

    const reintentado = await request(app)
      .post('/api/omr/jobs')
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        clientRequestId: 'c0d2d9b4-a7b5-4c87-9b9d-2ab9be381238',
        sourceType: 'image_batch',
        capturas: [{ nombreArchivo: 'hoja.png', imagenBase64 }]
      })
      .expect(200);
    expect(reintentado.body.job.jobId).toBe(jobId);
    await request(app)
      .post('/api/omr/jobs')
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        clientRequestId: 'c0d2d9b4-a7b5-4c87-9b9d-2ab9be381238',
        sourceType: 'image_batch',
        capturas: [{ nombreArchivo: 'otro.png', imagenBase64 }]
      })
      .expect(409);

    const recuperado = await request(app)
      .get(`/api/omr/jobs/${jobId}`)
      .set(auth)
      .expect(200);
    expect(recuperado.body.job).toMatchObject({ jobId, status: 'completed', pagesTotal: 1 });
    const examenOmr = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: escenario.examenId } });
    const mapaOmr = JSON.parse(String(examenOmr.mapaOmr)) as { paginas: Array<{ numeroPagina: number; preguntas: Array<{ numeroPregunta: number }> }> };
    const preguntasEsperadas = mapaOmr.paginas.find((pagina) => pagina.numeroPagina === 1)!.preguntas.map((pregunta) => pregunta.numeroPregunta);
    const cierrePendiente = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({})
      .expect(409);
    expect(cierrePendiente.body.error.codigo).toBe('OMR_JOB_PENDIENTE_REVISION');
    const resolucionIncompleta = await request(app)
      .post(`/api/omr/jobs/${jobId}/exceptions/${encodeURIComponent(sheetSerial)}/resolve`)
      .set(auth)
      .send({
        resolutionReason: 'La resolución debe cubrir todos los reactivos de la página.',
        finalIdentity: { studentId: alumnoId },
        finalResponses: preguntasEsperadas.slice(0, -1).map((numeroPregunta) => ({ numeroPregunta, opcion: 'A' })),
        overrides: { versionCode: 'A' }
      })
      .expect(422);
    expect(resolucionIncompleta.body.error.codigo).toBe('OMR_REVISION_PREGUNTAS_INCOMPLETA');
    const sinMutacion = await request(app).get(`/api/omr/jobs/${jobId}`).set(auth).expect(200);
    expect(sinMutacion.body.job.status).toBe('completed');
    expect(sinMutacion.body.job.pages[0].scanStatus).toBe(recuperado.body.job.pages[0].scanStatus);
    const listado = await request(app)
      .get(`/api/omr/jobs?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}&status=completed&limite=1`)
      .set(auth)
      .expect(200);
    expect(listado.body.jobs).toHaveLength(1);
    expect(listado.body.jobs[0]).toMatchObject({ jobId, assessmentId: escenario.examenId, workflow: 'scan' });
    expect(listado.body.jobs[0]).not.toHaveProperty('pages');
    await request(app).get('/api/omr/jobs?cursor=invalid').set(auth).expect(400);

    const resuelto = await request(app)
      .post(`/api/omr/jobs/${jobId}/exceptions/${encodeURIComponent(sheetSerial)}/resolve`)
      .set(auth)
      .send({
        resolutionReason: 'Validación manual de la hoja',
        finalIdentity: { studentId: alumnoId },
        finalResponses: preguntasEsperadas.map((numeroPregunta) => ({ numeroPregunta, opcion: 'A' })),
        overrides: { versionCode: 'A' }
      })
      .expect(200);
    expect(resuelto.body.job.pages[0].scanStatus).toBe('accepted');
    expect(resuelto.body.job.pages[0].identityResult.studentId).toBe(alumnoId);
    expect(resuelto.body.job.pages[0].responses[0]).toMatchObject({
      opcion: 'A',
      estadoRespuesta: 'manual_review',
      flags: expect.any(Array),
      candidatas: expect.any(Array)
    });

    const finalizado = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({})
      .expect(409);
    expect(finalizado.body.error.codigo).toBe('OMR_JOB_PENDIENTE_REVISION');
    expect(finalizado.body.error.detalles.reasonCodes).toContain('OMR_PAGINA_FALTANTE');
    const sigueAbierto = await request(app).get(`/api/omr/jobs/${jobId}`).set(auth).expect(200);
    expect(sigueAbierto.body.job.status).toBe('completed');
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(0);

    const segundoToken = await registrar('omr-jobs-b@prueba.test');
    const listaSegundoDocente = await request(app)
      .get('/api/omr/jobs')
      .set({ Authorization: `Bearer ${segundoToken}` })
      .expect(200);
    expect(listaSegundoDocente.body.jobs).toEqual([]);
    await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}`)
      .set({ Authorization: `Bearer ${segundoToken}` })
      .expect(404);
    await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set({ Authorization: `Bearer ${segundoToken}` })
      .send({})
      .expect(404);
    await request(app)
      .get(`/api/omr/jobs/${jobId}`)
      .set({ Authorization: `Bearer ${segundoToken}` })
      .expect(404);
  }, 300_000);

  it('finaliza un job con la página sin reactivos identificada y no la califica', async () => {
    const token = await registrar('omr-jobs-empty-face@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth, 'Periodo OMR página vacía', { totalReactivos: 1, numeroPaginas: 2 });
    const sufijoAlumno = Date.now();
    const alumno = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({
        periodoId: escenario.periodoId,
        matricula: `CUH${String(sufijoAlumno % 1_000_000_000).padStart(9, '0')}`,
        nombreCompleto: 'Alumno OMR página vacía',
        correo: `omr-empty-face-${sufijoAlumno}@prueba.test`,
        grupo: 'A'
      })
      .expect(201);
    const alumnoId = String(alumno.body.alumno._id);
    await prisma.examenGenerado.update({ where: { id: escenario.examenId }, data: { alumnoId } });
    const exam = await prisma.examenGenerado.findUniqueOrThrow({
      where: { id: escenario.examenId },
      select: { folio: true, paginas: true, mapaOmr: true }
    });
    const paginasPdf = JSON.parse(String(exam.paginas)) as Array<{ numero: number; qrTexto: string }>;
    const mapa = JSON.parse(String(exam.mapaOmr)) as { paginas: Array<{ numeroPagina: number; tipoPagina?: string; preguntas: unknown[]; qr?: { texto?: string } }> };
    const paginaVacia = mapa.paginas.find((pagina) => pagina.tipoPagina !== 'reverso-vacio' && pagina.preguntas.length === 0);
    const paginasExamen = mapa.paginas.filter((pagina) => pagina.tipoPagina !== 'reverso-vacio').sort((left, right) => left.numeroPagina - right.numeroPagina);
    expect(mapa.paginas.some((pagina) => pagina.tipoPagina !== 'reverso-vacio' && pagina.preguntas.length > 0)).toBe(true);
    expect(paginaVacia).toBeDefined();
    expect(paginaVacia?.qr?.texto).toBeTruthy();
    const pdfGenerado = await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const documentoGenerado = await PDFDocument.load(pdfGenerado.body as Buffer);
    expect(documentoGenerado.getPageCount()).toBe(paginasExamen.length);
    const capturaPdf = Buffer.from(pdfGenerado.body as Buffer);

    const qrEsperadoPaginaVacia = paginasPdf.find((pagina) => pagina.numero === paginaVacia?.numeroPagina)?.qrTexto ?? paginaVacia?.qr?.texto;
    expect(qrEsperadoPaginaVacia).toBeTruthy();
    const creado = await request(app)
      .post('/api/omr/jobs')
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        clientRequestId: '3fd4c8a9-6855-47c4-9a8e-35b918615ec4',
        sourceType: 'pdf',
        capturas: [{ nombreArchivo: 'examen-sintetico.pdf', imagenBase64: capturaPdf.toString('base64') }]
      })
      .expect(201);
    const jobId = String(creado.body.job.jobId);
    const paginaVaciaCapturada = creado.body.job.pages.find((pagina: { pageIndex: number }) => pagina.pageIndex === paginaVacia?.numeroPagina);
    expect(paginaVaciaCapturada).toMatchObject({
      sheetSerial: `${exam.folio}-P${paginaVacia?.numeroPagina}`,
      pageIndex: paginaVacia?.numeroPagina
    });
    const jobPersistido = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    type PaginaMetadataJob = {
      pageIndex: number;
      scanStatus: string;
      autoGradable: boolean;
      manualReviewRequired: boolean;
      identityResult?: { studentId?: string | null };
      responses: unknown[];
      autoGradingEvidence?: unknown[];
      exceptions: Array<{ code: string; severity: string; message: string; recommendedAction?: string }>;
      resultado?: {
        estadoAnalisis: string;
        calidadPagina: number;
        ratioAmbiguas: number;
        confianzaPromedioPagina: number;
        qrTexto?: string;
      };
    };
    const metadataJob = JSON.parse(String(jobPersistido.metadata)) as {
      pages: PaginaMetadataJob[];
      errors: unknown[];
      reviewResolutions: Array<{ sheetSerial: string; resolvedAt: string; resolutionReason: string }>;
    };
    const paginaVaciaPersistida = metadataJob.pages.find((pagina) => pagina.pageIndex === paginaVacia?.numeroPagina);
    if (!paginaVaciaPersistida) throw new Error('El job no conservó la página vacía esperada.');
    // Aísla el contrato de cierre del lector QR: la conversión OMR válida se cubre unitariamente.
    paginaVaciaPersistida.scanStatus = 'accepted';
    paginaVaciaPersistida.autoGradable = false;
    paginaVaciaPersistida.manualReviewRequired = false;
    paginaVaciaPersistida.identityResult = { studentId: alumnoId };
    paginaVaciaPersistida.responses = [];
    paginaVaciaPersistida.autoGradingEvidence = [];
    paginaVaciaPersistida.exceptions = [];
    paginaVaciaPersistida.resultado = {
      estadoAnalisis: 'ok',
      calidadPagina: 1,
      ratioAmbiguas: 0,
      confianzaPromedioPagina: 1,
      qrTexto: String(qrEsperadoPaginaVacia)
    };
    expect(paginaVaciaPersistida.resultado.qrTexto).toBe(qrEsperadoPaginaVacia);
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataJob) } });
    const paginaConReactivos = mapa.paginas.find((pagina) => pagina.tipoPagina !== 'reverso-vacio' && pagina.preguntas.length > 0)!;
    const hojaConReactivos = creado.body.job.pages.find((pagina: { pageIndex: number }) => pagina.pageIndex === paginaConReactivos.numeroPagina);
    const numeroPregunta = Number((paginaConReactivos.preguntas[0] as { numeroPregunta?: unknown }).numeroPregunta);
    await request(app)
      .post(`/api/omr/jobs/${jobId}/exceptions/${encodeURIComponent(hojaConReactivos.sheetSerial)}/resolve`)
      .set(auth)
      .send({
        resolutionReason: 'Fixture sintético para poder cerrar el job',
        finalIdentity: { studentId: alumnoId },
        finalResponses: [{ numeroPregunta, opcion: 'A' }],
        overrides: { versionCode: hojaConReactivos.versionResult?.versionCode ?? 'A' }
      })
      .expect(200);

    const jobAntesDelCierre = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    const metadataAntesDelCierre = JSON.parse(String(jobAntesDelCierre.metadata)) as {
      pages: Array<{ pageIndex: number; resultado?: { qrTexto?: string } }>;
      finalizedAt?: string;
    };
    const paginaConQrFirmado = metadataAntesDelCierre.pages.find((pagina) => pagina.pageIndex === paginaVacia?.numeroPagina);
    const qrOriginal = String(paginaConQrFirmado?.resultado?.qrTexto ?? '');
    expect(extraerResumenQrExamen(qrOriginal)?.payloadSignatureValid).toBe(true);
    const qrFirmaAlterada = `${qrOriginal.slice(0, -1)}${qrOriginal.endsWith('A') ? 'B' : 'A'}`;
    expect(extraerResumenQrExamen(qrFirmaAlterada)?.payloadSignatureValid).toBe(false);
    if (!paginaConQrFirmado?.resultado) throw new Error('La página de prueba perdió el QR del manifiesto.');
    paginaConQrFirmado.resultado.qrTexto = qrFirmaAlterada;
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataAntesDelCierre) } });

    const cierreFirmaInvalida = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({})
      .expect(409);
    expect(cierreFirmaInvalida.body.error.codigo).toBe('OMR_JOB_PENDIENTE_REVISION');
    expect(cierreFirmaInvalida.body.error.detalles.reasonCodes).toContain('OMR_QR_FIRMA_INVALIDA');
    const jobSigueAbierto = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    expect(jobSigueAbierto.estado).toBe('completed');
    expect(JSON.parse(String(jobSigueAbierto.metadata)).finalizedAt).toBeUndefined();

    const qrDeOtraPagina = paginasPdf.find((pagina) => pagina.numero !== paginaVacia?.numeroPagina)?.qrTexto;
    expect(qrDeOtraPagina).toBeTruthy();
    expect(qrDeOtraPagina).not.toBe(qrOriginal);
    expect(extraerResumenQrExamen(String(qrDeOtraPagina))?.payloadSignatureValid).toBe(true);
    paginaConQrFirmado.resultado.qrTexto = String(qrDeOtraPagina);
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataAntesDelCierre) } });
    const calificacionesAntesQrAjeno = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });

    const cierreQrDeOtraPagina = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({})
      .expect(409);
    expect(cierreQrDeOtraPagina.body.error.codigo).toBe('OMR_JOB_PENDIENTE_REVISION');
    expect(cierreQrDeOtraPagina.body.error.detalles.reasonCodes).toContain('OMR_QR_NO_CORRESPONDE');
    const jobSigueAbiertoTrasQrAjeno = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    expect(jobSigueAbiertoTrasQrAjeno.estado).toBe('completed');
    expect(JSON.parse(String(jobSigueAbiertoTrasQrAjeno.metadata)).finalizedAt).toBeUndefined();
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntesQrAjeno);

    paginaConQrFirmado.resultado.qrTexto = qrOriginal;
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataAntesDelCierre) } });
    const finalizado = await request(app)
      .post(`/api/omr/jobs/${jobId}/finalize`)
      .set(auth)
      .send({});
    expect(finalizado.status, JSON.stringify(finalizado.body)).toBe(200);
    expect(finalizado.body.job.status).toBe('finalized');
    expect(finalizado.body.job.pages).toEqual(expect.arrayContaining([
      expect.objectContaining({ sheetSerial: `${exam.folio}-P${paginaVacia?.numeroPagina}`, pageIndex: paginaVacia?.numeroPagina, autoGradable: false, manualReviewRequired: false, responses: [] })
    ]));
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(0);
  }, 300_000);

  it('ingresa PDFs grandes por multipart, conserva páginas sin QR y clasifica sin escribir calificaciones', async () => {
    const token = await registrar('omr-jobs-ingesta@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const referencia = await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const documentoRespuesta = await PDFDocument.create();
    const [paginaRespuesta] = await documentoRespuesta.copyPages(await PDFDocument.load(referencia.body as Buffer), [0]);
    paginaRespuesta?.setRotation(degrees(270));
    if (paginaRespuesta) documentoRespuesta.addPage(paginaRespuesta);
    const scan = Buffer.from(await documentoRespuesta.save());
    const documentoPaginaVacia = await PDFDocument.create();
    documentoPaginaVacia.addPage([612, 792]);
    const scanPaginaVacia = Buffer.from(await documentoPaginaVacia.save());
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });

    controlLectorQr.forzarFalloLecturaDirecta = true;
    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '0ed65266-1404-4293-95a9-6262694f8c21')
      .attach('archivos', scan, { filename: 'respuestas-global.pdf', contentType: 'application/pdf' })
      .attach('archivos', scanPaginaVacia, { filename: 'respuestas-global-continuacion.pdf', contentType: 'application/pdf' })
      .expect(202);
    const jobId = String(creado.body.job.jobId);
    expect(creado.body.job.status).toBe('processing');

    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const estado = await request(app).get(`/api/omr/ingestas/${jobId}`).set(auth).expect(200);
      job = estado.body.job;
    }

    controlLectorQr.forzarFalloLecturaDirecta = false;
    expect(job.status).toBe('completed');
    expect(job.pagesTotal).toBe(2);
    expect(job.pages).toHaveLength(2);
    const historial = await request(app)
      .get(`/api/omr/jobs?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}&limite=10`)
      .set(auth)
      .expect(200);
    expect(historial.body.jobs).toEqual(expect.arrayContaining([
      expect.objectContaining({ jobId, assessmentId: escenario.examenId, workflow: 'pdf_ingesta', pagesTotal: 2, status: 'completed' })
    ]));
    expect(historial.body.jobs[0]).not.toHaveProperty('pages');
    expect(historial.body.jobs[0]).not.toHaveProperty('responses');
    expect(historial.body.jobs[0]).not.toHaveProperty('studentName');
    expect(historial.body.jobs[0]).not.toHaveProperty('student');
    expect(job.blindReviewMode).toBe(true);
    expect(job.summary).toEqual({ blindReviewRequired: 2, packages: 1 });
    expect(job.pages[0].examId).toBe(escenario.examenId);
    expect(job.pages[0].scanStatus).toBe('needs_review');
    for (const page of job.pages) {
      expect(page.responses.every((answer: { opcion: string | null; opcionDetectada: string | null; confianza: number; candidatas: unknown[] }) =>
        answer.opcion === null && answer.opcionDetectada === null && answer.confianza === 0 && answer.candidatas.length === 0)).toBe(true);
      expect(page).not.toHaveProperty('ocrSuggestion');
      expect(page).not.toHaveProperty('identityResult');
      expect(page).not.toHaveProperty('exceptions');
    }
    const manifestCiego = await request(app)
      .get(`/api/omr/ingestas/${jobId}/manifiesto`)
      .set(auth)
      .expect(200);
    expect(manifestCiego.body.pages).toHaveLength(2);
    for (const page of manifestCiego.body.pages) {
      expect(page).not.toHaveProperty('status');
      expect(page).not.toHaveProperty('confidence');
      expect(page).not.toHaveProperty('exceptionCodes');
      expect(page).not.toHaveProperty('responses');
    }
    const metadataInternaIngesta = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    const paginasInternasIngesta = (JSON.parse(String(metadataInternaIngesta.metadata)) as { pages: Array<{ exceptions: Array<{ code: string }> }> }).pages;
    expect(paginasInternasIngesta[0].exceptions.map((item) => item.code)).not.toContain('OMR_QR_NO_VALIDO_O_FUERA_DE_LOTE');
    expect(paginasInternasIngesta[1].exceptions.map((item) => item.code)).toContain('OMR_QR_NO_VALIDO_O_FUERA_DE_LOTE');
    expect(job.packages).toHaveLength(1);
    expect(job.packages[0].fileName).toBe(`alumno-sin-registro-${escenario.folio.toLowerCase()}-${escenario.examenId}.pdf`);
    const categoriasPaquete = String(job.packages[0].relativePath).replace(/\\/g, '/').split('/').slice(-7, -1);
    expect(categoriasPaquete).toEqual(['periodo-omr', 'plantilla-om', 'parcial', 'docente-omr', 'alumno-sin-r', 'sin-grupo']);
    expect(job.files).toHaveLength(2);
    expect(job.files.map((file: { nombre: string }) => file.nombre)).toEqual(['respuestas-global.pdf', 'respuestas-global-continuacion.pdf']);
    expect(job.files[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(job.files.map((file: { pages: number }) => file.pages)).toEqual([1, 1]);
    expect(job.reference.pagesWithQr).toBe(2);
    const recuperado = await request(app)
      .get('/api/omr/ingestas/por-clave/0ed65266-1404-4293-95a9-6262694f8c21')
      .set(auth)
      .expect(200);
    expect(recuperado.body.job.jobId).toBe(jobId);
    const preview = await request(app)
      .post(`/api/omr/ingestas/${jobId}/calificacion-preview`)
      .set(auth)
      .send({})
      .expect(200);
    expect(preview.body.jobId).toBe(jobId);
    expect(preview.body.attempts).toEqual(expect.any(Array));
    const intentoPreview = preview.body.attempts.find((attempt: { examId?: string }) => attempt.examId === escenario.examenId);
    expect(intentoPreview).toBeDefined();
    expect(intentoPreview.reasonCodes ?? []).not.toEqual(expect.arrayContaining([
      'OMR_CAPTURAS_ORIGINALES_REQUERIDAS',
      'OMR_ORIGINAL_HASH_INVALIDO',
      'OMR_PAGINA_ORIGINAL_NO_DISPONIBLE'
    ]));
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);
    const original = await request(app).get(`/api/omr/ingestas/${jobId}/originales/${job.files[0].id}`).set(auth).buffer(true).parse(parsearBinario).expect(200);
    expect(original.body).toEqual(scan);
    const originalContinuacion = await request(app).get(`/api/omr/ingestas/${jobId}/originales/${job.files[1].id}`).set(auth).buffer(true).parse(parsearBinario).expect(200);
    expect(originalContinuacion.body).toEqual(scanPaginaVacia);
    const referenciaVisual = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/reference-preview?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}&examPage=1`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect(referenciaVisual.headers['content-type']).toContain('image/png');
    expect(referenciaVisual.headers['cache-control']).toBe('private, no-store');
    expect((referenciaVisual.body as Buffer).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const referenciaVinculada = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/reference-preview`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect(referenciaVinculada.body).toEqual(referenciaVisual.body);
    await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/reference-preview?generatedAssessmentId=otro-examen&examPage=1`)
      .set(auth)
      .expect(422);
    const referenciaManual = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[1].pageIndex}/reference-preview?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}&examPage=1`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect(referenciaManual.body).toEqual(referenciaVisual.body);
    await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[1].pageIndex}/reference-preview?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}`)
      .set(auth)
      .expect(400);
    await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[1].pageIndex}/reference-preview?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}&examPage=2`)
      .set(auth)
      .expect(200);
    const examenAjenoAlLote = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[1].pageIndex}/reference-preview?generatedAssessmentId=otro-examen&examPage=1`)
      .set(auth)
      .expect(422);
    expect(examenAjenoAlLote.body.error.codigo).toBe('OMR_EXAMEN_FUERA_DE_LOTE');

    const storedJob = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    const legacyMetadata = JSON.parse(String(storedJob.metadata)) as { reference: { pageMap?: Record<string, number[]> } };
    delete legacyMetadata.reference.pageMap;
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(legacyMetadata) } });
    const legacyReferencePreview = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/reference-preview`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect(legacyReferencePreview.body).toEqual(referenciaVisual.body);

    const otroDocente = { Authorization: `Bearer ${await registrar('omr-jobs-otro@prueba.test')}` };
    await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/reference-preview?generatedAssessmentId=${encodeURIComponent(escenario.examenId)}&examPage=1`)
      .set(otroDocente)
      .expect(404);

    const manifiesto = await request(app)
      .get(`/api/omr/ingestas/${jobId}/manifiesto`)
      .set(auth)
      .expect(200);
    expect(manifiesto.body.pages).toHaveLength(2);
    const paquete = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paquetes/${job.packages[0].id}`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect((await PDFDocument.load(paquete.body as Buffer)).getPageCount()).toBe(1);
    const paqueteAntesDeResolver = job.packages[0];
    const clasificacionManual = await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/resolver`)
      .set(auth)
      .send({ generatedAssessmentId: escenario.examenId, examPage: 1, resolutionReason: 'Revisión manual de reemplazo del paquete.' })
      .expect(200);
    const paqueteReclasificado = clasificacionManual.body.job.packages[0];
    expect(paqueteReclasificado.id).toBe(paqueteAntesDeResolver.id);
    expect(paqueteReclasificado.relativePath).not.toBe(paqueteAntesDeResolver.relativePath);
    expect(String(paqueteReclasificado.relativePath).replace(/\\/g, '/').split('/').slice(-7, -1))
      .toEqual(['periodo-omr', 'plantilla-om', 'parcial', 'docente-omr', 'alumno-sin-r', 'sin-grupo']);
    expect((await PDFDocument.load((await request(app)
      .get(`/api/omr/ingestas/${jobId}/paquetes/${paqueteReclasificado.id}`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200)).body as Buffer)).getPageCount()).toBe(1);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);

    const repetido = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '0ed65266-1404-4293-95a9-6262694f8c21')
      .attach('archivos', scan, { filename: 'respuestas-global.pdf', contentType: 'application/pdf' })
      .attach('archivos', scanPaginaVacia, { filename: 'respuestas-global-continuacion.pdf', contentType: 'application/pdf' })
      .expect(200);
    expect(repetido.body.job.jobId).toBe(jobId);
    expect(await prisma.omrScanJob.count({ where: { id: jobId } })).toBe(1);

    const distinto = Buffer.from(await (await PDFDocument.create()).save());
    const conflicto = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '0ed65266-1404-4293-95a9-6262694f8c21')
      .attach('archivos', distinto, { filename: 'otro.pdf', contentType: 'application/pdf' })
      .expect(409);
    expect(conflicto.body.error.codigo).toBe('OMR_INGESTA_IDEMPOTENCY_CONFLICT');
  }, 600_000);

  it('localiza el PDF de lote registrado por hash aun si falta la geometría QR histórica', async () => {
    const token = await registrar('omr-referencia-prevalidar@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const base = await prepararExamen(auth);
    for (const [index, matricula] of ['CUH512410191', 'CUH512410192'].entries()) {
      await request(app)
        .post('/api/alumnos')
        .set(auth)
        .send({ periodoId: base.periodoId, matricula, nombreCompleto: `Alumno OMR Referencia ${index + 1}`, grupo: 'A' })
        .expect(201);
    }
    const loteId = `OMRREF${Date.now().toString().slice(-8)}`;
    const lote = await request(app)
      .post('/api/examenes/generados/lote')
      .set(auth)
      .send({ plantillaId: base.plantillaId, loteId, confirmarMasivo: true })
      .expect(201);
    const examenes = lote.body.examenesGenerados as Array<{ _id: string }>;
    expect(examenes.length).toBeGreaterThan(1);
    const pdf = await request(app)
      .get(`/api/examenes/generados/lote/${loteId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const paginasPdfReferencia = (await PDFDocument.load(pdf.body as Buffer)).getPageCount();
    const jobsAntes = await prisma.omrScanJob.count();
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } });
    const idsCandidatos = [
      ...Array.from({ length: 21 }, (_unused, index) => `assessment-candidato-ausente-${String(index + 1).padStart(2, '0')}`),
      examenes[0]!._id,
      examenes[1]!._id,
      base.examenId
    ];
    expect(Buffer.byteLength(JSON.stringify(idsCandidatos))).toBeGreaterThan(200);

    // Simula lotes históricos cuyo PDF conserva hash registrado, mientras que
    // su snapshot OMR ya no incluye geometría suficiente para rasterizar QR.
    const examenesPersistidos = await prisma.examenGenerado.findMany({ where: { loteId }, select: { id: true, mapaOmr: true } });
    for (const examen of examenesPersistidos) {
      const mapaOmr = JSON.parse(String(examen.mapaOmr ?? '{}')) as { paginas?: Array<Record<string, unknown>> };
      mapaOmr.paginas = (mapaOmr.paginas ?? []).map((pagina) => {
        const copia = { ...pagina };
        delete copia.qr;
        return copia;
      });
      await prisma.examenGenerado.update({ where: { id: examen.id }, data: { mapaOmr: JSON.stringify(mapaOmr) } });
    }

    const coincidencia = await request(app)
      .post('/api/omr/ingestas/prevalidar-referencia')
      .set(auth)
      .field('assessmentIds', JSON.stringify(idsCandidatos))
      .attach('referencia', pdf.body as Buffer, { filename: 'referencia-lote.pdf', contentType: 'application/pdf' })
      .expect('Cache-Control', 'private, no-store')
      .expect(200);

    expect(coincidencia.body.candidatesEvaluated).toBe(idsCandidatos.length);
    expect(coincidencia.body.reference.pages).toBe(paginasPdfReferencia);
    // El patrón impreso es recuperable por hash; las firmas de esos QR no
    // se consideran verificadas en este fixture histórico.
    expect(coincidencia.body.reference.pagesWithSignedQr).toBe(0);
    expect(coincidencia.body.reference.pagesWithExpectedQrPattern).toBe(0);
    expect(coincidencia.body.reference.pagesWithAmbiguousExpectedQrPatterns).toBe(0);
    expect(coincidencia.body.reference.pagesWithInvalidSignature).toBe(0);
    expect(coincidencia.body.candidateDiagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        loteId,
        structureValid: false,
        expectedPages: paginasPdfReferencia,
        reasons: expect.objectContaining({ qrAusente: 0, qrMalformado: 0, firmaInvalida: 0, geometriaAusente: paginasPdfReferencia, qrDuplicado: 0 })
      })
    ]));
    expect(coincidencia.body.matches).toEqual([expect.objectContaining({
      assessmentId: examenes[0]!._id,
      loteId,
      examCount: examenes.length,
      expectedPages: paginasPdfReferencia,
      matchedPages: paginasPdfReferencia
    })]);
    expect(JSON.stringify(coincidencia.body)).not.toContain('Alumno OMR Referencia');
    expect(JSON.stringify(coincidencia.body)).not.toContain('payloadSignature');
    expect(await prisma.omrScanJob.count()).toBe(jobsAntes);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(calificacionesAntes);

    // La huella del PDF original debe localizar el lote aunque la clave QR
    // vigente ya no valide alguna firma histórica guardada en el examen.
    for (const examen of examenes) {
      const persistido = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: examen._id }, select: { id: true, paginas: true } });
      const paginas = JSON.parse(String(persistido.paginas ?? '[]')) as Array<Record<string, unknown>>;
      paginas[0] = { ...paginas[0], qrTexto: 'EXAMEN:ALTERADO:P1:O1.1.0:S:AAAAAAAAAAAAAAAAAAAAAA' };
      await prisma.examenGenerado.update({ where: { id: examen._id }, data: { paginas: JSON.stringify(paginas) } });
    }
    const hashConFirmaQrObsoleta = await request(app)
      .post('/api/omr/ingestas/prevalidar-referencia')
      .set(auth)
      .field('assessmentIds', JSON.stringify(idsCandidatos))
      .attach('referencia', pdf.body as Buffer, { filename: 'referencia-qr-historico.pdf', contentType: 'application/pdf' })
      .expect(200);
    expect(hashConFirmaQrObsoleta.body.matches).toEqual([expect.objectContaining({
      assessmentId: examenes[0]!._id,
      loteId,
      expectedPages: paginasPdfReferencia,
      matchedPages: paginasPdfReferencia
    })]);
    expect(hashConFirmaQrObsoleta.body.reference.pagesWithSignedQr).toBe(0);

    const loteAjenoId = `OMRREF${Date.now().toString().slice(-8)}AJ`;
    await request(app)
      .post('/api/examenes/generados/lote')
      .set(auth)
      .send({ plantillaId: base.plantillaId, loteId: loteAjenoId, confirmarMasivo: true })
      .expect(201);
    const pdfAjeno = await request(app)
      .get(`/api/examenes/generados/lote/${loteAjenoId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const referenciaAjena = await request(app)
      .post('/api/omr/ingestas/prevalidar-referencia')
      .set(auth)
      .field('assessmentIds', JSON.stringify([examenes[0]!._id]))
      .attach('referencia', pdfAjeno.body as Buffer, { filename: 'referencia-otro-lote.pdf', contentType: 'application/pdf' })
      .expect(200);
    expect(referenciaAjena.body.matches).toEqual([]);
    expect(referenciaAjena.body.reference.pagesWithExpectedQrPattern).toBe(0);
    expect(referenciaAjena.body.candidateDiagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        loteId,
        structureValid: false,
        expectedPages: paginasPdfReferencia - 2,
        reasons: expect.objectContaining({ firmaInvalida: 2, geometriaAusente: 2 })
      })
    ]));
    expect(await prisma.omrScanJob.count()).toBe(jobsAntes);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(calificacionesAntes);

    const referenciaIncompleta = await PDFDocument.create();
    const documentoReferenciaCompleta = await PDFDocument.load(pdf.body as Buffer);
    if (paginasPdfReferencia > 1) {
      const paginasRecortadas = await referenciaIncompleta.copyPages(documentoReferenciaCompleta, Array.from({ length: paginasPdfReferencia - 1 }, (_unused, index) => index));
      paginasRecortadas.forEach((pagina) => referenciaIncompleta.addPage(pagina));
    } else {
      referenciaIncompleta.addPage([612, 792]);
    }
    const resultadoIncompleto = await request(app)
      .post('/api/omr/ingestas/prevalidar-referencia')
      .set(auth)
      .field('assessmentIds', JSON.stringify([examenes[0]!._id]))
      .attach('referencia', Buffer.from(await referenciaIncompleta.save()), { filename: 'referencia-parcial.pdf', contentType: 'application/pdf' })
      .expect(200);
    expect(resultadoIncompleto.body.matches).toEqual([]);
    expect(resultadoIncompleto.body.reference.pagesWithExpectedQrPattern).toBe(0);
    expect(await prisma.omrScanJob.count()).toBe(jobsAntes);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(calificacionesAntes);
  }, 180_000);

  it('exige variante compatible al reasignar copias y evita calificar otro examen', async () => {
    const token = await registrar('omr-copias-compartidas@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const base = await prepararExamen(auth);
    const alumnos = [] as Array<{ id: string; nombreCompleto: string }>;
    for (const [index, matricula] of ['CUH513001001', 'CUH513001002'].entries()) {
      const creado = await request(app)
        .post('/api/alumnos')
        .set(auth)
        .send({ periodoId: base.periodoId, matricula, nombreCompleto: `Alumno Copia ${index + 1}`, grupo: 'A' })
        .expect(201);
      alumnos.push({ id: String(creado.body.alumno._id), nombreCompleto: `Alumno Copia ${index + 1}` });
    }
    const loteId = `OMRCOP${Date.now().toString().slice(-8)}`;
    const lote = await request(app)
      .post('/api/examenes/generados/lote')
      .set(auth)
      .send({ plantillaId: base.plantillaId, loteId, confirmarMasivo: true, variantPolicy: 'shared' })
      .expect(201);
    const examenes = lote.body.examenesGenerados as Array<{ _id: string }>;
    expect(examenes).toHaveLength(2);
    expect(lote.body.variantPolicy).toBe('shared');
    const examenesDeVarianteCompartida = await prisma.examenGenerado.findMany({
      where: { id: { in: examenes.map((examen) => examen._id) } },
      select: { id: true, folio: true, mapaVariante: true, recoveryManifest: true }
    });
    const mapasVariantesCompartidos = examenesDeVarianteCompartida.map((examen) => JSON.parse(String(examen.mapaVariante)) as {
      ordenPreguntas: string[];
      ordenOpcionesPorPregunta: Record<string, number[]>;
    });
    for (const idPregunta of new Set(mapasVariantesCompartidos.flatMap((mapa) => mapa.ordenPreguntas))) {
      const ordenesDeOpcion = mapasVariantesCompartidos
        .map((mapa) => mapa.ordenOpcionesPorPregunta[idPregunta])
        .filter((orden): orden is number[] => Array.isArray(orden));
      expect(new Set(ordenesDeOpcion.map((orden) => orden.join(','))).size).toBeLessThanOrEqual(1);
    }
    const manifiestosCompartidos = examenesDeVarianteCompartida.map((examen) => JSON.parse(String(examen.recoveryManifest)) as {
      answerKeySnapshot: { hash: string };
      pages: Array<{ qrTexto: string }>;
    });
    expect(manifiestosCompartidos.every((manifest) => Boolean(manifest.answerKeySnapshot.hash))).toBe(true);
    expect(new Set(manifiestosCompartidos.map((manifest) => manifest.pages[0]?.qrTexto)).size).toBe(2);
    expect(new Set(examenesDeVarianteCompartida.map((examen) => examen.folio)).size).toBe(2);
    const reanudarConPoliticaDistinta = await request(app)
      .post('/api/examenes/generados/lote')
      .set(auth)
      .send({ plantillaId: base.plantillaId, loteId, confirmarMasivo: true })
      .expect(409);
    expect(reanudarConPoliticaDistinta.body.error.codigo).toBe('LOTE_REANUDACION_INCOMPATIBLE');
    const referencia = await request(app)
      .get(`/api/examenes/generados/${examenes[0]!._id}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const pdfOrigen = await PDFDocument.load(referencia.body as Buffer);
    expect(pdfOrigen.getPageCount()).toBe(2);
    const examenFormulario = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: examenes[0]!._id } });
    const mapaOmrFormulario = JSON.parse(String(examenFormulario.mapaOmr)) as {
      paginas: Array<{
        numeroPagina: number;
        preguntas: Array<{ numeroPregunta: number; opciones: Array<{ letra: string; x: number; y: number; radio?: number }> }>;
        layoutDebug?: { headerFieldBoxes?: Array<{ id: string; x: number; y: number; width: number; height: number }> };
      }>;
    };
    const manifestFormulario = JSON.parse(String(examenFormulario.recoveryManifest)) as {
      answerKeySnapshot: { entries: Array<{ visibleNumber: number; correctLetterVisible: string }> };
    };
    const clavePorPregunta = new Map(manifestFormulario.answerKeySnapshot.entries.map((entry) => [entry.visibleNumber, entry.correctLetterVisible]));
    const documentoPrimera = await PDFDocument.create();
    const primera = await documentoPrimera.copyPages(pdfOrigen, [0, 1]);
    const documentoSegunda = await PDFDocument.create();
    const segunda = await documentoSegunda.copyPages(pdfOrigen, [0, 1]);
    const fuentePrimera = await documentoPrimera.embedFont(StandardFonts.Helvetica);
    const fuenteSegunda = await documentoSegunda.embedFont(StandardFonts.Helvetica);
    primera.forEach((pagina, indice) => pagina.drawText(`copia A-${indice + 1}`, { x: 35, y: 760, size: 6, font: fuentePrimera }));
    segunda.forEach((pagina, indice) => pagina.drawText(`copia B-${indice + 1}`, { x: 35, y: 760, size: 6, font: fuenteSegunda }));
    for (const [indicePagina, paginaOmr] of mapaOmrFormulario.paginas.entries()) {
      for (const pregunta of paginaOmr.preguntas) {
        const letraCorrecta = clavePorPregunta.get(pregunta.numeroPregunta);
        const opcionCorrecta = pregunta.opciones.find((opcion) => opcion.letra === letraCorrecta);
        const opcionIncorrecta = pregunta.opciones.find((opcion) => opcion.letra !== letraCorrecta);
        expect(opcionCorrecta, `falta la opción de clave para el reactivo ${pregunta.numeroPregunta}`).toBeDefined();
        expect(opcionIncorrecta, `falta una opción incorrecta para el reactivo ${pregunta.numeroPregunta}`).toBeDefined();
        // El caso de integración debe ejercitar una marca inequívoca, no un punto pequeño en el núcleo.
        primera[indicePagina]!.drawCircle({
          x: opcionCorrecta!.x, y: opcionCorrecta!.y, size: Number(opcionCorrecta!.radio ?? 3) * 0.8,
          color: rgb(0.08, 0.08, 0.08)
        });
        segunda[indicePagina]!.drawCircle({
          x: opcionIncorrecta!.x, y: opcionIncorrecta!.y, size: Number(opcionIncorrecta!.radio ?? 3) * 0.8,
          color: rgb(0.08, 0.08, 0.08)
        });
      }
    }
    const campoBono = mapaOmrFormulario.paginas[0]?.layoutDebug?.headerFieldBoxes?.find((field) => field.id === 'calificacion-linea');
    expect(campoBono, 'el mapa debe exponer el área de calificación de la primera página').toBeDefined();
    primera.forEach((pagina) => documentoPrimera.addPage(pagina));
    segunda.forEach((pagina) => documentoSegunda.addPage(pagina));
    const copias = await PDFDocument.create();
    const paginasPrimera = await copias.copyPages(documentoPrimera, [0, 1]);
    const paginasSegunda = await copias.copyPages(documentoSegunda, [0, 1]);
    [...paginasPrimera, ...paginasSegunda].forEach((pagina) => copias.addPage(pagina));
    const scan = Buffer.from(await copias.save());
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } });
    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', examenes[0]!._id)
      .field('clientRequestId', '57c3f88b-6c50-4b7b-bfde-b82cc89031ae')
      .field('sharedFormCopies', 'true')
      .attach('archivos', scan, { filename: 'dos-copias.pdf', contentType: 'application/pdf' })
      .expect((response) => expect(response.status, JSON.stringify(response.body)).toBe(202));
    const jobId = String(creado.body.job.jobId);
    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${jobId}`).set(auth).expect(200)).body.job;
    }
    expect(job.status, JSON.stringify(job)).toBe('completed');
    expect(job.sharedFormCopies).toBe(true);
    expect(job.sharedSubmissions).toHaveLength(2);
    expect(job.sharedSubmissions.map((copy: { pageIndexes: number[] }) => copy.pageIndexes)).toEqual([[1, 2], [3, 4]]);
    expect(new Set(job.sharedSubmissions.map((copy: { submissionId: string }) => copy.submissionId)).size).toBe(2);
    expect(job.pages.map((page: { submissionId: string }) => page.submissionId)).toEqual(
      job.sharedSubmissions.flatMap((copy: { submissionId: string; pageIndexes: number[] }) => Array(copy.pageIndexes.length).fill(copy.submissionId))
    );
    expect(job.pages.every((page: Record<string, unknown>) => !Object.hasOwn(page, 'identityResult'))).toBe(true);
    const metadataCompartida = JSON.parse(String((await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } })).metadata)) as {
      pages: Array<{ identityResult?: { studentId: string | null; studentName: string | null }; submissionId?: string }>;
    };
    expect(metadataCompartida.pages.every((page) => page.identityResult?.studentId === null && page.identityResult?.studentName === null)).toBe(true);
    const candidatos = await request(app).get(`/api/omr/ingestas/${jobId}/shared-candidates`).set(auth).expect(200);
    expect(candidatos.body.candidates).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: alumnos[0]!.id }),
      expect.objectContaining({ id: alumnos[1]!.id })
    ]));

    const calificarSinAsignar = await request(app)
      .post(`/api/omr/ingestas/${jobId}/calificar`)
      .set(auth)
      .send({ clientRequestId: 'c6cebb15-5c3c-4c32-83dd-607b1f02224b' })
      .expect(409);
    expect(calificarSinAsignar.body.error.codigo).toBe('OMR_COPIAS_NO_LISTAS');
    const previewSinAsignar = await request(app)
      .post(`/api/omr/ingestas/${jobId}/calificacion-preview`)
      .set(auth)
      .send({})
      .expect(409);
    expect(previewSinAsignar.body.error.codigo).toBe('OMR_COPIAS_NO_LISTAS');
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(calificacionesAntes);

    // Prepara dos excepciones distintas y resuélvelas con el endpoint canónico.
    // La misma página del formulario debe poder corregirse una vez por copia,
    // y cada corrección debe reconstruir solo el paquete de su submissionId.
    const metadataAntesDeResoluciones = JSON.parse(String((await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } })).metadata)) as {
      pages: Array<{ pageIndex: number; submissionId?: string; scanStatus: string; manualReviewRequired: boolean; examPage?: number }>;
      sharedSubmissions: Array<{ submissionId: string; status: string }>;
      packages: Array<Record<string, unknown>>;
    };
    metadataAntesDeResoluciones.pages.forEach((page) => {
      page.scanStatus = 'needs_review';
      page.manualReviewRequired = true;
    });
    metadataAntesDeResoluciones.sharedSubmissions.forEach((copy) => { copy.status = 'needs_review'; });
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataAntesDeResoluciones) } });
    const paginasParaResolver = [...metadataAntesDeResoluciones.pages].sort((a, b) => a.pageIndex - b.pageIndex);
    for (const page of paginasParaResolver) {
      const copyIndex = metadataAntesDeResoluciones.sharedSubmissions.findIndex((copy) => copy.submissionId === page.submissionId);
      expect(copyIndex, `la página ${page.pageIndex} debe pertenecer a una copia conocida`).toBeGreaterThanOrEqual(0);
      const paginaMapa = mapaOmrFormulario.paginas.find((item) => item.numeroPagina === page.examPage);
      expect(paginaMapa).toBeDefined();
      const finalResponses = paginaMapa!.preguntas.map((question) => {
        const correcta = clavePorPregunta.get(question.numeroPregunta);
        const marcada = copyIndex === 0 ? correcta : question.opciones.find((option) => option.letra !== correcta)?.letra;
        expect(marcada, `falta respuesta sintética para P${question.numeroPregunta}`).toBeDefined();
        return { numeroPregunta: question.numeroPregunta, opcion: marcada!, tipoMarcaManual: 'valid', selectedOptions: [marcada!] };
      });
      await request(app)
        .post(`/api/omr/ingestas/${jobId}/paginas/${page.pageIndex}/resolver`)
        .set(auth)
        .send({
          generatedAssessmentId: examenes[0]!._id,
          examPage: page.examPage,
          resolutionReason: 'Fixture de revisión humana ciega para probar copias independientes.',
          confirmOriginalVisualReview: true,
          confirmBlindOmrReview: true,
          finalResponses
        })
        .expect(200);
    }
    const metadataTrasResoluciones = JSON.parse(String((await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } })).metadata)) as {
      packages: Array<{ submissionId?: string; status: string; pageCount: number; relativePath: string }>;
      pages: Array<{ submissionId?: string; examPage?: number; responses: Array<{ numeroPregunta: number; opcion: string | null }> }>;
    };
    expect(metadataTrasResoluciones.packages).toHaveLength(2);
    expect(new Set(metadataTrasResoluciones.packages.map((pkg) => pkg.submissionId))).toEqual(new Set(metadataAntesDeResoluciones.sharedSubmissions.map((copy) => copy.submissionId)));
    expect(metadataTrasResoluciones.packages.every((pkg) => pkg.status === 'needs_review' && pkg.pageCount === 2)).toBe(true);
    expect(new Set(metadataTrasResoluciones.packages.map((pkg) => pkg.relativePath)).size).toBe(2);
    const copiaInicialA = metadataAntesDeResoluciones.sharedSubmissions[0]!;
    const copiaInicialB = metadataAntesDeResoluciones.sharedSubmissions[1]!;
    const paginaInicialPrimeraCopia = metadataTrasResoluciones.pages.find((page) => page.submissionId === copiaInicialA.submissionId && page.examPage === 1);
    const paginaInicialSegundaCopia = metadataTrasResoluciones.pages.find((page) => page.submissionId === copiaInicialB.submissionId && page.examPage === 1);
    expect(paginaInicialPrimeraCopia?.responses[0]).toBeDefined();
    expect(paginaInicialSegundaCopia?.responses[0]).toBeDefined();
    expect(paginaInicialPrimeraCopia!.responses[0]!.opcion).toBe(clavePorPregunta.get(paginaInicialPrimeraCopia!.responses[0]!.numeroPregunta));
    expect(paginaInicialSegundaCopia!.responses[0]!.opcion).not.toBe(clavePorPregunta.get(paginaInicialSegundaCopia!.responses[0]!.numeroPregunta));

    // Aísla las invariantes de identidad: simula el estado posterior a una revisión humana,
    // sin afirmar que este fixture haya sido aceptado por el motor OMR.
    const metadataListaParaAsignar = JSON.parse(String((await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } })).metadata)) as {
      sharedSubmissions: Array<{ submissionId: string; status: string }>;
      pages: Array<{ submissionId?: string; scanStatus: string; manualReviewRequired?: boolean }>;
      packages: Array<{ status: string }>;
    };
    metadataListaParaAsignar.sharedSubmissions.forEach((copy) => { copy.status = 'ready'; });
    metadataListaParaAsignar.pages.forEach((page) => {
      page.scanStatus = 'accepted';
      page.manualReviewRequired = false;
    });
    metadataListaParaAsignar.packages.forEach((pkg) => { pkg.status = 'complete'; });
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataListaParaAsignar) } });
    const [primeraCopia, segundaCopia] = metadataListaParaAsignar.sharedSubmissions;
    const asignacionesConcurrentes = await Promise.all([primeraCopia!, segundaCopia!].map((copy) => request(app)
      .post(`/api/omr/ingestas/${jobId}/submissions/${copy.submissionId}/assign`)
      .set(auth)
      .send({ studentId: alumnos[0]!.id })));
    expect(asignacionesConcurrentes.map((response) => response.status).sort()).toEqual([200, 409]);
    const errorConflictoIdentidad = asignacionesConcurrentes.find((response) => response.status === 409);
    expect(['OMR_ALUMNO_COPIA_DUPLICADA', 'OMR_JOB_CAMBIO_CONCURRENTE']).toContain(errorConflictoIdentidad?.body.error.codigo);
    const metadataTrasConcurrencia = JSON.parse(String((await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } })).metadata)) as {
      sharedSubmissions: Array<{ submissionId: string; studentId: string | null }>;
    };
    expect(metadataTrasConcurrencia.sharedSubmissions.filter((copy) => copy.studentId === alumnos[0]!.id)).toHaveLength(1);
    const copiaSinAlumno = metadataTrasConcurrencia.sharedSubmissions.find((copy) => !copy.studentId)!;
    await request(app)
      .post(`/api/omr/ingestas/${jobId}/submissions/${copiaSinAlumno.submissionId}/assign`)
      .set(auth)
      .send({ studentId: alumnos[1]!.id })
      .expect(200);
    const metadataAsignada = JSON.parse(String((await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } })).metadata)) as {
      sharedSubmissions: Array<{ submissionId: string; studentId: string | null }>;
      pages: Array<{ submissionId?: string; identityResult?: { studentId: string | null } }>;
    };
    expect(new Set(metadataAsignada.sharedSubmissions.map((copy) => copy.studentId))).toEqual(new Set([alumnos[0]!.id, alumnos[1]!.id]));
    expect(metadataAsignada.pages.every((page) => page.identityResult?.studentId === metadataAsignada.sharedSubmissions.find((copy) => copy.submissionId === page.submissionId)?.studentId)).toBe(true);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(calificacionesAntes);

    // `shared` conserva opciones comunes, pero el mapa de preguntas puede coincidir
    // por azar. Invalida la evidencia firmada del segundo destino para ejercitar
    // siempre el cierre seguro sin depender de que dos mapas aleatorios difieran.
    const examenDestinoIncompatible = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: examenes[1]!._id } });
    const manifiestoDestino = JSON.parse(String(examenDestinoIncompatible.recoveryManifest)) as Record<string, unknown>;
    await prisma.examenGenerado.update({
      where: { id: examenDestinoIncompatible.id },
      data: { recoveryManifest: JSON.stringify({ ...manifiestoDestino, variantHash: 'VARIANTE_FIXTURE_INVALIDA' }) }
    });

    const bonoIncierto = await request(app)
      .post(`/api/omr/ingestas/${jobId}/calificar`)
      .set(auth)
      .send({ clientRequestId: 'c9164882-b4d4-4dd0-b424-edf096750264' })
      .expect(200);
    expect(bonoIncierto.body.autoGrading.status).toBe('partial');
    expect(bonoIncierto.body.autoGrading.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ submissionId: metadataAsignada.sharedSubmissions[0]?.submissionId, alumnoId: alumnos[0]!.id, status: 'requires_review', code: 'OMR_BONO_REQUIERE_REVISION_MANUAL' }),
      expect.objectContaining({ submissionId: metadataAsignada.sharedSubmissions[1]?.submissionId, alumnoId: alumnos[1]!.id, status: 'requires_review', code: 'OMR_COPIA_VARIANTE_INCOMPATIBLE' })
    ]));
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(calificacionesAntes);

    // La costura solo fija la respuesta del lector de bono para probar el flujo de cálculo;
    // las respuestas siguen viniendo del reanálisis CV de las imágenes sintéticas.
    controlLectorQr.confirmarSinBonoEnPrueba = true;
    let calificacionCompartida: any;
    try {
      calificacionCompartida = await request(app)
        .post(`/api/omr/ingestas/${jobId}/calificar`)
        .set(auth)
        .send({ clientRequestId: '04e7597b-e92e-485b-9b93-29125306ef48' })
        .expect(200);
    } finally {
      controlLectorQr.confirmarSinBonoEnPrueba = false;
    }
    expect(calificacionCompartida.body.autoGrading.status).toBe('partial');
    expect(calificacionCompartida.body.autoGrading.results).toHaveLength(2);
    expect(calificacionCompartida.body.autoGrading.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ submissionId: metadataAsignada.sharedSubmissions[0]?.submissionId, alumnoId: alumnos[0]!.id, status: 'graded', correct: preguntasPorEscenario, total: preguntasPorEscenario, readBackVerified: true }),
      expect.objectContaining({ submissionId: metadataAsignada.sharedSubmissions[1]?.submissionId, alumnoId: alumnos[1]!.id, status: 'requires_review', code: 'OMR_COPIA_VARIANTE_INCOMPATIBLE' })
    ]));
    const calificacionesSeparadas = await prisma.calificacion.findMany({
      where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) }, alumnoId: { in: alumnos.map((alumno) => alumno.id) } }
    });
    expect(calificacionesSeparadas).toHaveLength(1);
    expect(calificacionesSeparadas.map((calificacion) => calificacion.alumnoId)).toEqual([alumnos[0]!.id]);
    expect(calificacionesSeparadas.every((calificacion) => calificacion.omrAuditoria?.includes('reanalisis-local-en-servidor'))).toBe(true);
    const calificacionCorrecta = calificacionesSeparadas.find((calificacion) => calificacion.alumnoId === alumnos[0]!.id)!;
    expect(calificacionCorrecta.aciertos).toBe(preguntasPorEscenario);
    expect(Number(calificacionCorrecta.bonoTexto)).toBe(0);
    expect(Number(calificacionCorrecta.calificacionExamenFinalTexto)).toBe(5);
  }, 600_000);

  it('usa el PDF consolidado del lote cuando falta el manifiesto del artefacto', async () => {
    const token = await registrar('omr-jobs-lote-sin-manifiesto@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const base = await prepararExamen(auth);
    for (const [index, matricula] of ['CUH512410181', 'CUH512410182'].entries()) {
      await request(app)
        .post('/api/alumnos')
        .set(auth)
        .send({ periodoId: base.periodoId, matricula, nombreCompleto: `Alumno OMR ${index + 1}`, grupo: 'A' })
        .expect(201);
    }
    const loteId = `OMRREF${Date.now().toString().slice(-8)}`;
    const lote = await request(app)
      .post('/api/examenes/generados/lote')
      .set(auth)
      .send({ plantillaId: base.plantillaId, loteId, confirmarMasivo: true })
      .expect(201);
    const examenes = lote.body.examenesGenerados as Array<{ _id: string }>;
    expect(examenes).toHaveLength(2);
    const pdfLote = await request(app)
      .get(`/api/examenes/generados/lote/${loteId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const hashLote = String(pdfLote.headers['x-evaluapro-pdf-sha256']);
    await prisma.examenLoteArtefactoPdf.deleteMany({ where: { loteId } });

    const prevalidada = await request(app)
      .post('/api/omr/ingestas/prevalidar-referencia')
      .set(auth)
      .field('assessmentIds', JSON.stringify([examenes[0]!._id]))
      .attach('referencia', pdfLote.body as Buffer, { filename: 'referencia-global.pdf', contentType: 'application/pdf' })
      .expect(200);
    expect(prevalidada.body.matches).toEqual([
      expect.objectContaining({ loteId, expectedPages: 4, matchedPages: 4 })
    ]);

    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', examenes[0]!._id)
      .field('clientRequestId', '63f39840-8ba4-4de5-b7bd-91a6b4c61f14')
      .attach('archivos', pdfLote.body as Buffer, { filename: 'capturas-globales.pdf', contentType: 'application/pdf' })
      .attach('referencia', pdfLote.body as Buffer, { filename: 'referencia-global.pdf', contentType: 'application/pdf' })
      .expect(202);
    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    }

    expect(job.status).toBe('completed');
    expect(job.reference).toMatchObject({ sha256: hashLote, pages: 4, pagesWithQr: 4, origen: 'aportada' });
    expect(job.pages).toHaveLength(4);
    expect(new Set(job.pages.map((page: { examId?: string }) => page.examId))).toEqual(new Set(examenes.map((examen) => examen._id)));
    expect(job.pages.map((page: { examPage?: number }) => page.examPage).sort()).toEqual([1, 1, 2, 2]);
    expect(job.pages.every((page: { autoGradable?: boolean }) => page.autoGradable === false)).toBe(true);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(0);

    const pdfParcial = await PDFDocument.create();
    const referenciaCompleta = await PDFDocument.load(pdfLote.body as Buffer);
    const [primeraPagina] = await pdfParcial.copyPages(referenciaCompleta, [0]);
    pdfParcial.addPage(primeraPagina!);
    const referenciaIncompleta = Buffer.from(await pdfParcial.save());
    const incompleto = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', examenes[0]!._id)
      .field('clientRequestId', 'e3260c81-4ae3-4dba-8e44-6ae14799e4e1')
      .attach('archivos', pdfLote.body as Buffer, { filename: 'capturas-globales.pdf', contentType: 'application/pdf' })
      .attach('referencia', referenciaIncompleta, { filename: 'referencia-incompleta.pdf', contentType: 'application/pdf' })
      .expect(202);
    job = incompleto.body.job;
    const limiteIncompleto = Date.now() + 30_000;
    while (job.status === 'processing' && Date.now() < limiteIncompleto) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    }
    expect(job.status).toBe('failed');
    expect(job.errors).toContainEqual(expect.objectContaining({ code: 'OMR_REFERENCIA_NO_COINCIDE_LOTE' }));
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: { in: examenes.map((examen) => examen._id) } } })).toBe(0);
  }, 600_000);

  it('usa el PDF individual cuando el examen tiene loteId pero su origen es individual', async () => {
    const token = await registrar('omr-jobs-pdf-individual@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const examen = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: escenario.examenId } });
    expect(examen.origenGeneracion).toBe('individual');
    expect(examen.loteId).toBeTruthy();

    const pdf = await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', 'f3b5ac5e-6a74-42a4-a7cb-70651c403dbb')
      .attach('archivos', pdf.body as Buffer, { filename: 'captura-individual.pdf', contentType: 'application/pdf' })
      .expect(202);

    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    }

    expect(job.status).toBe('completed');
    expect(job.reference.pages).toBe(2);
    expect(job.pages).toHaveLength(2);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(0);
  }, 600_000);

  it('reprocesa una ingesta fallida desde originales verificados sin duplicar páginas ni calificaciones', async () => {
    const token = await registrar('omr-jobs-pdf-retry@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const pdf = await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '80bce8d8-f415-494a-9a31-a7f7335907d2')
      .attach('archivos', pdf.body as Buffer, { filename: 'captura-reintentable.pdf', contentType: 'application/pdf' })
      .expect(202);

    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    }
    expect(job.status).toBe('completed');
    expect(job.pages).toHaveLength(2);
    expect(job.packages).toHaveLength(1);

    const registro = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: job.jobId } });
    const metadata = JSON.parse(String(registro.metadata));
    await prisma.omrScanJob.update({ where: { id: job.jobId }, data: { estado: 'processing', completadoEn: null, metadata: JSON.stringify({ ...metadata, status: 'processing', completedAt: undefined, errors: [] }) } });
    expect(await recuperarIngestasPdfOmrInterrumpidas()).toBe(1);
    job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    expect(job.status).toBe('failed');
    expect(job.errors).toContainEqual(expect.objectContaining({ code: 'OMR_INGESTA_PROCESO_INTERRUMPIDO' }));
    const previewTrasInterrupcion = await request(app)
      .get(`/api/omr/ingestas/${job.jobId}/paginas/${job.pages[0].pageIndex}/preview`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect(previewTrasInterrupcion.headers['content-type']).toMatch(/^image\/png/);
    expect(Buffer.from(previewTrasInterrupcion.body).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(0);
    await request(app)
      .get(`/api/omr/ingestas/${job.jobId}/originales/${job.files[0].id}`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);

    const calificacionesAntesPreview = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });
    const previewFallido = await request(app)
      .get(`/api/omr/ingestas/${job.jobId}/paginas/${job.pages[0].pageIndex}/preview`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    expect(previewFallido.headers['content-type']).toMatch(/^image\/png/);
    expect(previewFallido.headers['cache-control']).toBe('private, no-store');
    expect(previewFallido.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(previewFallido.body).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntesPreview);

    const retryId = '02bc53df-64bb-43bf-a99c-21529a97ae33';
    const reintento = await request(app)
      .post(`/api/omr/ingestas/${job.jobId}/reintentar`)
      .set(auth)
      .send({ clientRequestId: retryId })
      .expect(202);
    job = reintento.body.job;
    expect(job.pagesProcessed).toBe(2);
    expect(job.pages).toHaveLength(2);
    const limiteReintento = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limiteReintento) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    }
    expect(job.status).toBe('completed');
    expect(job.pages).toHaveLength(2);
    expect(job.packages).toHaveLength(1);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(0);

    const recuperado = await request(app)
      .post(`/api/omr/ingestas/${job.jobId}/reintentar`)
      .set(auth)
      .send({ clientRequestId: retryId })
      .expect(200);
    expect(recuperado.body.job.status).toBe('completed');
    expect(recuperado.body.job.pages).toHaveLength(2);
    expect(recuperado.body.job.packages).toHaveLength(1);
    await request(app)
      .post(`/api/omr/ingestas/${job.jobId}/reintentar`)
      .set(auth)
      .send({ clientRequestId: '59f7d702-f577-4be2-8224-e9c5ea1763f0' })
      .expect(409);
  }, 600_000);

  it('distingue QR firmado de otro examen del docente y no crea calificaciones', async () => {
    const token = await registrar('omr-jobs-foreign-qr@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const loteSeleccionado = await prepararExamen(auth);
    const examenAjeno = await prepararExamen(auth, 'Periodo OMR ajeno');
    const pdfReferencia = await request(app)
      .get(`/api/examenes/generados/${loteSeleccionado.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const pdfEscaneado = await request(app)
      .get(`/api/examenes/generados/${examenAjeno.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const calificacionesAntes = await prisma.calificacion.count({
      where: { examenGeneradoId: { in: [loteSeleccionado.examenId, examenAjeno.examenId] } }
    });
    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', loteSeleccionado.examenId)
      .field('clientRequestId', '0f1a2b3c-4d5e-4678-9abc-0123456789ab')
      .attach('archivos', pdfEscaneado.body as Buffer, { filename: 'qr-fuera-del-lote.pdf', contentType: 'application/pdf' })
      .attach('referencia', pdfReferencia.body as Buffer, { filename: 'referencia-lote.pdf', contentType: 'application/pdf' })
      .expect(202);

    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${job.jobId}`).set(auth).expect(200)).body.job;
    }
    expect(job.status).toBe('completed');
    const registro = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: job.jobId } });
    const metadata = JSON.parse(String(registro.metadata)) as { pages: Array<{ exceptions: Array<{ code: string }> }> };
    expect(metadata.pages).toHaveLength(2);
    expect(metadata.pages.every((page) => page.exceptions.some((exception) => exception.code === 'OMR_QR_FUERA_DEL_LOTE_SELECCIONADO')),
      JSON.stringify(metadata.pages.map((page) => page.exceptions.map((exception) => exception.code)))).toBe(true);
    expect(await prisma.calificacion.count({
      where: { examenGeneradoId: { in: [loteSeleccionado.examenId, examenAjeno.examenId] } }
    })).toBe(calificacionesAntes);
  }, 600_000);

  it('rasteriza PDF por página y conserva errores de una captura sin ocultar las demás', async () => {
    const token = await registrar('omr-jobs-pdf@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const pdf = await request(app)
      .get(`/api/examenes/generados/${escenario.examenId}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const pdfDataUrl = `data:application/pdf;base64,${(pdf.body as Buffer).toString('base64')}`;

    const pdfJob = await request(app)
      .post('/api/omr/jobs')
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        sourceType: 'pdf',
        capturas: [{ nombreArchivo: 'examen.pdf', imagenBase64: pdfDataUrl }]
      })
      .expect(201);
    expect(pdfJob.body.job.sourceType).toBe('pdf');
    const paginasPdf = Number(pdfJob.body.job.pagesTotal);
    expect(paginasPdf).toBeGreaterThan(0);
    expect(pdfJob.body.job.pages).toHaveLength(paginasPdf);
    expect(pdfJob.body.job.errors).toEqual([]);

    const loteMixto = await request(app)
      .post('/api/omr/jobs')
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        sourceType: 'image_batch',
        capturas: [
          { nombreArchivo: 'examen-valido.pdf', imagenBase64: pdfDataUrl },
          { nombreArchivo: 'examen-corrupto.pdf', imagenBase64: 'data:application/pdf;base64,bm90LWEtcGRm' }
        ]
      })
      .expect(201);
    expect(loteMixto.body.job.status).toBe('completed');
    expect(loteMixto.body.job.pagesTotal).toBe(paginasPdf + 1);
    expect(loteMixto.body.job.pages).toHaveLength(paginasPdf + 1);
    expect(loteMixto.body.job.errors).toEqual([
      { pageIndex: paginasPdf + 1, message: 'No se pudo rasterizar el PDF de capturas OMR', nombreArchivo: 'examen-corrupto.pdf' }
    ]);
    const paginaInvalida = loteMixto.body.job.pages[paginasPdf];
    expect(paginaInvalida.scanStatus).toBe('rejected');
    expect(paginaInvalida.exceptions[0]).toMatchObject({
      code: 'OMR_PDF_INVALIDO',
      severity: 'blocking'
    });
    expect(paginaInvalida.sourceFileName).toBe('examen-corrupto.pdf');
    expect(loteMixto.body.job.pages[0].sheetSerial).not.toBe(paginaInvalida.sheetSerial);
  }, 600_000);

  it('permite asociar manualmente una página sin QR, preserva el original y mantiene revisión sin calificar', async () => {
    const token = await registrar('omr-jobs-manual-ingesta@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const paginaEnBlanco = await PDFDocument.create();
    paginaEnBlanco.addPage([612, 792]);
    const scan = Buffer.from(await paginaEnBlanco.save());
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });
    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '241ced62-6719-4d98-87d9-037c46ca5b62')
      .attach('archivos', scan, { filename: 'pagina-sin-qr.pdf', contentType: 'application/pdf' })
      .expect(202);
    const jobId = String(creado.body.job.jobId);
    let job = creado.body.job;
    const limite = Date.now() + 600_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${jobId}`).set(auth).expect(200)).body.job;
    }
    expect(job.status).toBe('completed');
    expect(job.pages[0].scanStatus).toBe('needs_review');
    const preview = await request(app)
      .get(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/preview`)
      .set(auth).buffer(true).parse(parsearBinario).expect(200);
    expect(preview.headers['content-type']).toMatch(/^image\/png/);
    expect(preview.headers['cache-control']).toBe('private, no-store');
    expect(preview.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(preview.body).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    await request(app).get(`/api/omr/ingestas/${jobId}/paginas/2/preview`).set(auth).expect(404);
    const otroDocente = await registrar('omr-preview-otro-docente@prueba.test');
    await request(app).get(`/api/omr/ingestas/${jobId}/paginas/1/preview`).set({ Authorization: `Bearer ${otroDocente}` }).expect(404);
    const originalAntes = await request(app)
      .get(`/api/omr/ingestas/${jobId}/originales/${job.files[0].id}`)
      .set(auth).buffer(true).parse(parsearBinario).expect(200);
    expect(originalAntes.body).toEqual(scan);
    const revisionCiega = await request(app)
      .get(`/api/omr/ingestas/${jobId}`)
      .set(auth)
      .expect(200);
    expect(revisionCiega.body.job.blindReviewMode).toBe(true);
    expect(revisionCiega.body.job.summary).toEqual({ blindReviewRequired: 1, packages: 0 });
    expect(revisionCiega.body.job.pages[0]).toMatchObject({ scanStatus: 'needs_review', confidence: 0, autoGradable: false });
    expect(revisionCiega.body.job.pages[0]).not.toHaveProperty('ocrSuggestion');
    expect(revisionCiega.body.job.pages[0]).not.toHaveProperty('identityResult');
    expect(revisionCiega.body.job.pages[0]).not.toHaveProperty('versionResult');
    expect(revisionCiega.body.job.pages[0].responses).toEqual([]);
    const respuestasManuales = Array.from({ length: preguntasPorEscenario }, (_, index) => ({
      numeroPregunta: index + 1,
      opcion: null,
      tipoMarcaManual: 'blank',
      selectedOptions: [] as string[]
    }));

    await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/resolver`)
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        examPage: 1,
        resolutionReason: 'Asociación confirmada visualmente contra el original.',
        finalResponses: respuestasManuales
      })
      .expect(400);

    const resuelto = await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/resolver`)
      .set(auth)
      .send({
        generatedAssessmentId: escenario.examenId,
        examPage: 1,
        resolutionReason: 'Asociación confirmada visualmente contra el original.',
        confirmOriginalVisualReview: true,
        confirmBlindOmrReview: true,
        finalResponses: respuestasManuales
      });
    expect(resuelto.status, JSON.stringify(resuelto.body)).toBe(200);
    expect(resuelto.body.job.pages[0]).toMatchObject({
      scanStatus: 'needs_review', autoGradable: false, manualReviewRequired: true,
      examId: escenario.examenId, examPage: 1, identitySource: 'manual'
    });
    expect(resuelto.body.job.pages[0].humanReview).toMatchObject({
      method: 'visual_original_capture', independentOfOmr: true, omrPredictionsHidden: true,
      reviewerAttested: true,
      reviewerIdHash: expect.stringMatching(/^[a-f0-9]{64}$/i),
      reviewedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/)
    });
    expect(resuelto.body.job.pages[0].responses[0]).toMatchObject({
      numeroPregunta: 1,
      opcion: null,
      estadoRespuesta: 'manual_review',
      confianza: 0,
      candidatas: []
    });
    expect(resuelto.body.job.pages[0].responses[0]).toHaveProperty('opcionDetectada', null);
    const persistido = await request(app).get(`/api/omr/ingestas/${jobId}`).set(auth).expect(200);
    expect(persistido.body.job.pages[0]).toMatchObject({
      analysisEvidence: resuelto.body.job.pages[0].analysisEvidence,
      scanStatus: 'needs_review', autoGradable: false, manualReviewRequired: true
    });
    expect(resuelto.body.job.packages).toHaveLength(1);
    expect(resuelto.body.job.packages[0].status).toBe('needs_review');
    expect(resuelto.body.job.packages[0].fileName).toMatch(new RegExp(`^alumno-sin-registro-${escenario.folio.toLowerCase()}-${escenario.examenId}-[0-9a-f-]{36}\\.pdf$`));
    expect(String(resuelto.body.job.packages[0].relativePath).replace(/\\/g, '/').split('/').slice(-7, -1))
      .toEqual(['periodo-omr', 'plantilla-om', 'parcial', 'docente-omr', 'alumno-sin-r', 'sin-grupo']);
    const estadoPersistidoAntesDeEtiqueta = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    const prediccionesAntesDeEtiqueta = (JSON.parse(String(estadoPersistidoAntesDeEtiqueta.metadata)) as { pages: Array<{ responses: unknown[] }> }).pages[0].responses;
    const paquetesAntesDeEtiqueta = structuredClone(resuelto.body.job.packages);
    await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/verdad-terreno`)
      .set(auth)
      .send({ confirmOriginalVisualReview: true, confirmBlindOmrReview: true, finalResponses: respuestasManuales })
      .expect(422);
    const etiquetaCiega = await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/verdad-terreno`)
      .set(auth)
      .send({
        bonusVisible: false,
        confirmOriginalVisualReview: true,
        confirmBlindOmrReview: true,
        finalResponses: respuestasManuales
      })
      .expect(200);
    expect(etiquetaCiega.body.job.pages[0].groundTruthReview).toMatchObject({
      humanReview: {
        method: 'visual_original_capture', independentOfOmr: true, omrPredictionsHidden: true,
        reviewerAttested: true,
        reviewerIdHash: expect.stringMatching(/^[a-f0-9]{64}$/i),
        reviewedAt: expect.stringMatching(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T/)
      },
      responses: expect.arrayContaining([expect.objectContaining({ numeroPregunta: 1, opcion: null, tipoMarcaManual: 'blank', estadoRespuesta: 'manual_review' })])
    });
    expect(etiquetaCiega.body.job.pages[0].responses).toEqual(resuelto.body.job.pages[0].responses);
    expect(etiquetaCiega.body.job.pages[0].groundTruthReview.bonusVisible).toBe(false);
    expect(etiquetaCiega.body.job.pages[0].scanStatus).toBe(resuelto.body.job.pages[0].scanStatus);
    expect(etiquetaCiega.body.job.packages).toEqual(paquetesAntesDeEtiqueta);
    const estadoPersistidoDespuesDeEtiqueta = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    expect((JSON.parse(String(estadoPersistidoDespuesDeEtiqueta.metadata)) as { pages: Array<{ responses: unknown[] }> }).pages[0].responses)
      .toEqual(prediccionesAntesDeEtiqueta);
    const reintentoEtiquetaCiega = await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/verdad-terreno`)
      .set(auth)
      .send({ bonusVisible: false, confirmOriginalVisualReview: true, confirmBlindOmrReview: true, finalResponses: respuestasManuales })
      .expect(200);
    expect(reintentoEtiquetaCiega.body.repeated).toBe(true);
    await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/verdad-terreno`)
      .set(auth)
      .send({ bonusVisible: true, confirmOriginalVisualReview: true, confirmBlindOmrReview: true, finalResponses: respuestasManuales })
      .expect(409);
    await request(app)
      .post(`/api/omr/ingestas/${jobId}/paginas/${job.pages[0].pageIndex}/verdad-terreno`)
      .set(auth)
      .send({
        bonusVisible: false,
        confirmOriginalVisualReview: true,
        confirmBlindOmrReview: true,
        finalResponses: respuestasManuales.map((answer, index) => index === 0 ? { numeroPregunta: answer.numeroPregunta, opcion: 'B', tipoMarcaManual: 'valid', selectedOptions: ['B'] } : answer)
      })
      .expect(409);
    const originalDespues = await request(app)
      .get(`/api/omr/ingestas/${jobId}/originales/${job.files[0].id}`)
      .set(auth).buffer(true).parse(parsearBinario).expect(200);
    expect(originalDespues.body).toEqual(scan);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);
    const exportado = await request(app)
      .post(`/api/omr/ingestas/${jobId}/dataset-export`)
      .set(auth)
      .send({ pageIndexes: [job.pages[0].pageIndex], confirmarDatosIdentificables: true })
      .buffer(true).parse(parsearBinario).expect(200);
    const entradas = extraerEntradasZip(exportado.body);
    const importJson = JSON.parse(entradas.get('pilot-real/pilot_import.json')?.toString('utf8') ?? '{}') as {
      datasetType?: string;
      answerKeyByFolio?: Record<string, Record<string, string>>;
      captures?: Array<{ imageSourcePath: string; mapaOmrSourcePath: string; truthRows: Array<{ markType: string; sourceEvidence: { detector: string } }> }>;
    };
    const captura = importJson.captures?.[0];
    const examenFirmado = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: escenario.examenId } });
    const manifestFirmado = JSON.parse(String(examenFirmado.recoveryManifest)) as { answerKeySnapshot: { entries: Array<{ visibleNumber: number; correctLetterVisible: string }> } };
    const claveFirmada = Object.fromEntries(manifestFirmado.answerKeySnapshot.entries.map((entry) => [entry.visibleNumber, entry.correctLetterVisible]));
    expect(importJson.datasetType).toBe('tv4_pilot_real_import');
    expect(importJson.answerKeyByFolio?.[escenario.folio]).toEqual(claveFirmada);
    expect(captura?.truthRows).toHaveLength(preguntasPorEscenario);
    expect(captura?.truthRows.every((row) => row.markType === 'blank' && row.sourceEvidence.detector === 'manual_visual_review')).toBe(true);
    expect(entradas.get(`pilot-real/${captura?.imageSourcePath}`)?.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(entradas.has(`pilot-real/${captura?.mapaOmrSourcePath}`)).toBe(true);
    const importRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-omr-export-import-'));
    try {
      for (const [entryName, bytes] of entradas) {
        if (!entryName.startsWith('pilot-real/')) continue;
        const target = path.join(importRoot, entryName.slice('pilot-real/'.length));
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, bytes);
      }
      const { buildFromImportManifest } = await import('../../scripts/omr-tv4-build-pilot-real.js');
      const builtRoot = path.join(importRoot, 'built');
      await fs.mkdir(builtRoot, { recursive: true });
      const built = await buildFromImportManifest(builtRoot, path.join(importRoot, 'pilot_import.json'));
      expect(built).toMatchObject({ captures: 1, questions: preguntasPorEscenario, imported: true });
      const pilotManifest = JSON.parse(await fs.readFile(path.join(builtRoot, 'manifest.json'), 'utf8')) as { capturas: unknown[]; answerKeyByFolioPath?: string };
      expect(pilotManifest.capturas).toHaveLength(1);
      expect(pilotManifest.answerKeyByFolioPath).toBe('answer_key_by_folio.json');
    } finally {
      await fs.rm(importRoot, { recursive: true, force: true });
    }
  }, 600_000);

  it('sugiere identidad local por OCR del pie sin validar QR ni asignar identidad automáticamente', async () => {
    const token = await registrar('omr-jobs-ocr-pie@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    // Folios hex aleatorios hacen variable la legibilidad sintética; usar dígitos
    // mantiene reproducible la prueba del flujo (la confusión OCR se prueba aparte).
    const folioPrueba = Date.now().toString();
    await prisma.examenGenerado.update({ where: { id: escenario.examenId }, data: { folio: folioPrueba } });
    escenario.folio = folioPrueba;
    const pdfSinQr = await PDFDocument.create();
    const pagina = pdfSinQr.addPage([612, 792]);
    pagina.drawText(`${escenario.folio} · Pagina 1`, { x: 61, y: 27, size: 7 });
    pagina.drawText(`${escenario.folio} · Pagina 1`, { x: 318, y: 27, size: 7 });
    const scan = Buffer.from(await pdfSinQr.save());
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });

    const creado = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', 'b2bf7a40-47bd-47f8-84ea-dfb514c41ba0')
      .attach('archivos', scan, { filename: 'pagina-sin-qr-pie-legible.pdf', contentType: 'application/pdf' })
      .expect(202);
    const jobId = String(creado.body.job.jobId);
    let job = creado.body.job;
    const limite = Date.now() + 120_000;
    while (job.status === 'processing' && Date.now() < limite) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      job = (await request(app).get(`/api/omr/ingestas/${jobId}`).set(auth).expect(200)).body.job;
    }

    expect(job.status).toBe('completed');
    expect(job.pages[0]).toMatchObject({ scanStatus: 'needs_review', autoGradable: false, manualReviewRequired: true });
    expect(job.pages[0]).not.toHaveProperty('ocrSuggestion');
    expect(job.pages[0]).not.toHaveProperty('exceptions');
    const estadoInternoOcr = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
    const metadataInternaOcr = JSON.parse(String(estadoInternoOcr.metadata)) as { pages: Array<{ ocrSuggestion?: unknown; exceptions: Array<{ code: string }> }> };
    expect(metadataInternaOcr.pages[0].ocrSuggestion).toMatchObject({
      generatedAssessmentId: escenario.examenId,
      folio: escenario.folio,
      examPage: 1,
      source: 'ocr_two_position_consensus',
      matchingPositions: 2,
      confidence: expect.any(Number)
    });
    expect(job.pages[0]).not.toHaveProperty('exceptions');
    expect(metadataInternaOcr.pages[0].exceptions.map((item) => item.code)).toEqual([
      'OMR_QR_NO_VALIDO_O_FUERA_DE_LOTE', 'OMR_OCR_IDENTIDAD_SUGERIDA'
    ]);
    expect(job.pages[0].examId).toBeUndefined();
    expect(job.pages[0].examPage).toBeUndefined();
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);
  }, 180_000);

  it('sugiere el folio único del lote ante sustitución o fragmento OCR, sin asignar identidad', async () => {
    const token = await registrar('omr-jobs-ocr-fuzzy@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const folioPrueba = Date.now().toString();
    const folioLeido = `${folioPrueba[0] === '1' ? '2' : '1'}${folioPrueba.slice(1)}`;
    await prisma.examenGenerado.update({ where: { id: escenario.examenId }, data: { folio: folioPrueba } });
    escenario.folio = folioPrueba;
    const calificacionesAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });
    const casos = [
      { folio: folioLeido, source: 'ocr_single_character_recovery', clientRequestId: 'ee315f73-ae80-4224-b888-5bc7d37506bc' },
      { folio: folioPrueba.slice(-10), source: 'ocr_partial_folio_recovery', clientRequestId: 'ea94a1f5-415b-4b88-b1d5-3a1d1c6c203d' }
    ] as const;
    for (let index = 0; index < casos.length; index += 1) {
      const caso = casos[index]!;
      const pdfSinQr = await PDFDocument.create();
      const pagina = pdfSinQr.addPage([612, 792]);
      pagina.drawText(`${caso.folio} · Pagina 1`, { x: 61, y: 27, size: 7 });
      pagina.drawText(`${caso.folio} · Pagina 1`, { x: 318, y: 27, size: 7 });
      const creado = await request(app)
        .post('/api/omr/ingestas')
        .set(auth)
        .field('generatedAssessmentId', escenario.examenId)
        .field('clientRequestId', caso.clientRequestId)
        .attach('archivos', Buffer.from(await pdfSinQr.save()), { filename: `pagina-sin-qr-folio-caso-${index + 1}.pdf`, contentType: 'application/pdf' })
        .expect(202);
      const jobId = String(creado.body.job.jobId);
      let job = creado.body.job;
      const limite = Date.now() + 120_000;
      while (job.status === 'processing' && Date.now() < limite) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        job = (await request(app).get(`/api/omr/ingestas/${jobId}`).set(auth).expect(200)).body.job;
      }
      expect(job.status).toBe('completed');
      expect(job.pages[0]).not.toHaveProperty('ocrSuggestion');
      const estado = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: jobId } });
      const metadata = JSON.parse(String(estado.metadata)) as { pages: Array<{ ocrSuggestion?: Record<string, unknown> }> };
      expect(metadata.pages[0]?.ocrSuggestion).toMatchObject({
        generatedAssessmentId: escenario.examenId,
        folio: folioPrueba,
        ocrFolioLeido: caso.folio,
        examPage: 1,
        source: caso.source,
        matchingPositions: 2,
        confidence: expect.any(Number)
      });
      expect(job.pages[0]?.examId).toBeUndefined();
      expect(job.pages[0]?.examPage).toBeUndefined();
    }
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(calificacionesAntes);
  }, 180_000);

  it('rechaza los límites de cantidad de PDF y páginas antes de crear un job', async () => {
    const token = await registrar('omr-jobs-limites@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const documento = await PDFDocument.create();
    documento.addPage([612, 792]);
    const pdfUnaPagina = Buffer.from(await documento.save());
    const jobsAntes = await prisma.omrScanJob.count();

    const demasiadosArchivos = request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '94de8c06-a2d1-4a4b-9f7e-8a44cd35eaae');
    for (let index = 0; index < 11; index += 1) {
      demasiadosArchivos.attach('archivos', pdfUnaPagina, { filename: `scan-${index + 1}.pdf`, contentType: 'application/pdf' });
    }
    const respuestaDemasiados = await demasiadosArchivos.expect(413);
    expect(respuestaDemasiados.body.error.codigo).toBe('OMR_PDF_CANTIDAD_INVALIDA');
    expect(await prisma.omrScanJob.count()).toBe(jobsAntes);

    const documentoExcedido = await PDFDocument.create();
    for (let index = 0; index < 601; index += 1) documentoExcedido.addPage([612, 792]);
    const pdf601Paginas = Buffer.from(await documentoExcedido.save());
    const respuestaDemasiadasPaginas = await request(app)
      .post('/api/omr/ingestas')
      .set(auth)
      .field('generatedAssessmentId', escenario.examenId)
      .field('clientRequestId', '0ec0df14-227f-4680-aa7d-a2d2412871a4')
      .attach('archivos', pdf601Paginas, { filename: 'scan-601-paginas.pdf', contentType: 'application/pdf' })
      .expect(413);
    expect(respuestaDemasiadasPaginas.body.error.codigo).toBe('OMR_PDF_PAGINAS_INVALIDAS');
    expect(await prisma.omrScanJob.count()).toBe(jobsAntes);
  }, 120_000);

  it('hace idempotente la escritura de calificación y rechaza reusar la clave con otro resultado', async () => {
    const token = await registrar('omr-jobs-grade-idempotency@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const alumno = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({ periodoId: escenario.periodoId, matricula: 'CUH512410168', nombreCompleto: 'Alumno de prueba', grupo: 'A' })
      .expect(201);
    const payload = {
      examenGeneradoId: escenario.examenId,
      alumnoId: alumno.body.alumno._id,
      aciertos: 3,
      totalReactivos: preguntasPorEscenario,
      clientRequestId: 'a359e1ab-bce1-4e3a-95d2-6c0f91c7d7f9'
    };
    const countAntes = await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } });
    const primera = await request(app).post('/api/calificaciones/calificar').set(auth).send(payload).expect(201);
    const reintento = await request(app).post('/api/calificaciones/calificar').set(auth).send(payload).expect(200);
    expect(reintento.body.calificacion.id).toBe(primera.body.calificacion.id);
    await request(app)
      .post('/api/calificaciones/calificar')
      .set(auth)
      .send({ ...payload, aciertos: 4 })
      .expect(409);
    expect(await prisma.calificacion.count({ where: { examenGeneradoId: escenario.examenId } })).toBe(countAntes + 1);
  }, 120_000);

  it('se abstiene de calificar automáticamente una plantilla inline y no escribe una nota', async () => {
    const token = await registrar('omr-jobs-autograding@prueba.test');
    const auth = { Authorization: `Bearer ${token}` };
    const escenario = await prepararExamen(auth);
    const alumno = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({ periodoId: escenario.periodoId, matricula: 'CUH512410168', nombreCompleto: 'Alumno OMR', grupo: 'A' })
      .expect(201);
    await prisma.examenGenerado.update({
      where: { id: escenario.examenId },
      data: { alumnoId: alumno.body.alumno._id }
    });
    const examen = await prisma.examenGenerado.findUniqueOrThrow({ where: { id: escenario.examenId } });
    const mapaOmr = JSON.parse(String(examen.mapaOmr)) as any;
    const paginasEsperadas = mapaOmr.paginas.filter((pagina: any) => pagina.tipoPagina !== 'reverso-vacio');
    const jobId = 'job-lote-elegible-omr';
    const pdfDescargado = await request(app)
      .get(`/api/examenes/generados/${examen.id}/pdf`)
      .set(auth)
      .buffer(true)
      .parse(parsearBinario)
      .expect(200);
    const pdfBytes = pdfDescargado.body as Buffer;
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const packageRelativePath = path.join('omr-ingestas', jobId, 'paquetes', 'examen.pdf');
    const packageAbsolutePath = resolverRutaPdfExamen(packageRelativePath);
    await fs.mkdir(path.dirname(packageAbsolutePath), { recursive: true });
    await fs.writeFile(packageAbsolutePath, pdfBytes);
    const metadata = {
      version: 1,
      assessmentId: examen.id,
      loteId: examen.loteId,
      status: 'completed',
      reference: { nombre: 'referencia.pdf', relativePath: 'referencia.pdf', sha256: 'a'.repeat(64), pages: paginasEsperadas.length, pagesWithQr: paginasEsperadas.length },
      files: [],
      pages: paginasEsperadas.map((pagina: any, indice: number) => ({
        sheetSerial: `${examen.folio}-P${pagina.numeroPagina}`,
        pageIndex: indice + 1,
        sourceFileId: 'source-1',
        sourceFileName: 'capturas.pdf',
        sourcePage: indice + 1,
        scanStatus: 'accepted',
        confidence: 0.99,
        autoGradable: false,
        manualReviewRequired: false,
        examId: examen.id,
        folio: examen.folio,
        examPage: Number(pagina.numeroPagina),
        identityResult: { studentId: alumno.body.alumno._id, studentName: alumno.body.alumno.nombreCompleto },
        responses: [],
        exceptions: []
      })),
      packages: [{
        id: 'package-1', examId: examen.id, fileName: 'examen.pdf', relativePath: packageRelativePath,
        sha256: createHash('sha256').update(pdfBytes).digest('hex'), pageCount: paginasEsperadas.length, status: 'complete',
        course: 'Periodo OMR', subject: 'Plantilla OMR jobs', partial: 'parcial', teacher: 'Docente OMR',
        student: 'Alumno OMR', group: 'A', folio: examen.folio
      }],
      errors: [],
      startedAt: new Date().toISOString()
    };
    await prisma.omrScanJob.create({
      data: { id: jobId, docenteId: examen.docenteId, periodoId: examen.periodoId, plantillaId: examen.plantillaId, estado: 'completed', totalHojas: paginasEsperadas.length, procesadas: paginasEsperadas.length, metadata: JSON.stringify(metadata) }
    });

    try {
      const response = await request(app)
        .post(`/api/omr/ingestas/${jobId}/calificar`)
        .set(auth)
        .send({ clientRequestId: '1f031cf2-f525-4fe4-8484-21e44ed7ff07' })
        .expect(200);
      expect(response.body.autoGrading).toMatchObject({
        status: 'partial',
        results: [{ examId: examen.id, status: 'requires_review', code: 'OMR_REACTIVOS_PAGINA_NO_COINCIDEN' }]
      });
      expect(await prisma.calificacion.count({ where: { examenGeneradoId: examen.id } })).toBe(0);
    } finally {
      await fs.rm(path.dirname(path.dirname(packageAbsolutePath)), { recursive: true, force: true });
    }
  }, 120_000);
});

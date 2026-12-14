import { createHash, createHmac, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { Response } from 'express';
import { PDFDocument } from 'pdf-lib';
import { ErrorAplicacion } from '../../compartido/errores/errorAplicacion.js';
import { configuracion } from '../../configuracion.js';
import { obtenerDocenteId, type SolicitudDocente } from '../modulo_autenticacion/index.js';
import { resolverRutaPdfExamen } from '../../infraestructura/archivos/almacenLocal.js';
import { prisma } from '../../infraestructura/baseDatos/sqlite.js';
import { obtenerRutaTemporalOmr, retirarRutaTemporalOmr } from './archivoTemporalOmr.js';
import {
  construirFirmaClave,
  construirFirmaVariante,
  descargarPdfLoteUseCase,
  extraerResumenQrExamen,
  rasterizarPdfParaPreview,
  type MapaOmr,
  type RecoveryManifest,
  verificarRecoveryManifest
} from '../modulo_generacion_pdf/index.js';
import { analizarImagen } from './controladorEscaneoOmr.js';
import { analizarOmr, leerQrDesdeImagen } from './servicioOmr.js';
import { proyectarRespuestaParaRevisionOmr, type RespuestaRevisionOmr } from './omr/decision/respuestaRevision.js';
import { crearLectorPieOmr, leerReferenciaPieOmr, limitarTiempoOcrPie, sugerirFolioCercanoOmr, type LectorPieOmr } from './infra/ocrPieOmr.js';
import { localizarQrsEsperadosEnRaster, prepararQrsEsperados, type GeometriaQrPdf, type QrReferenciaEsperado } from './infra/qrReferenciaPdf.js';
import { MAX_JOB_BYTES, MAX_JOB_PAGES, MAX_PDF_BYTES, MAX_PDF_PAGES } from './limitesIngestaPdfOmr.js';
import { esPaginaDatasetOmrConfirmada, generarZipDatasetOmr } from './exportadorDatasetOmr.js';
import { construirGroundTruthManualOmr, construirMapaOmrPaginaPilotoReal, extraerClaveCompletaRecoveryManifest } from './construirImportPilotoReal.js';
import { recuperarQrIngestaPorGeometria } from './recuperarQrIngesta.js';
import { segmentarCopiasFormulario, type CopiaFormulario } from './copiasFormularioOmr.js';
import { rasterizarBloqueIngestaOmr } from './infra/rasterizadorIngestaPdfOmr.js';
import { evaluarAutoCalificableOmr, OMR_TV4_REAL_PILOT_GATE_PASSED, proyectarEvidenciaRespuestaAutoCalificacionOmr, type EvidenciaRespuestaAutoCalificacionOmr } from './politicaAutoCalificacionOmr.js';
import { diagnosticoGatePilotoRealOmr, MENSAJE_PLANTILLA_OMR_NO_COMPATIBLE } from './diagnosticosOmr.js';
const PAGE_BLOCK_SIZE = 4;
const RASTER_DPI = 144;
const UMBRAL_CONFIANZA_RECUPERACION_FOLIO_OCR = 30;

type CalificadorExamenOmr = (req: SolicitudDocente, res: Response) => Promise<void>;
let calificadorExamenOmr: CalificadorExamenOmr | undefined;

export function configurarCalificadorExamenOmr(calificador: CalificadorExamenOmr) {
  calificadorExamenOmr = calificador;
}

type ArchivoCargado = Express.Multer.File;
type ExamenConRelaciones = Awaited<ReturnType<typeof buscarExamenesLote>>[number];
type HumanReviewOmr = {
  method: 'visual_original_capture';
  reviewerIdHash: string;
  reviewedAt: string;
  reviewerAttested: true;
  independentOfOmr: true;
  omrPredictionsHidden: true;
};
type PaginaProcesada = {
  sheetSerial: string;
  pageIndex: number;
  sourceFileId: string;
  sourceFileName: string;
  sourcePage: number;
  sourcePageSha256?: string;
  scanStatus: 'accepted' | 'needs_review' | 'rejected';
  confidence: number;
  autoGradable: boolean;
  autoGradingEvidence?: EvidenciaRespuestaAutoCalificacionOmr[];
  omrAnalysis?: {
    estadoAnalisis: 'ok' | 'rechazado_calidad' | 'requiere_revision';
    calidadPagina: number;
    confianzaPromedioPagina: number;
    ratioAmbiguas: number;
    templateVersionDetectada?: 4;
    motivosRevision: string[];
    engineVersion: string;
    geomQuality: number;
    photoQuality: number;
    decisionPolicy: string;
    qrTexto: string;
  };
  manualReviewRequired: boolean;
  examId?: string;
  folio?: string;
  examPage?: number;
  submissionId?: string;
  identitySource?: 'qr' | 'manual';
  ocrSuggestion?: {
    generatedAssessmentId: string;
    folio: string;
    examPage: number;
    confidence: number;
    source: 'ocr_two_position_consensus' | 'ocr_single_position_consensus' | 'ocr_single_character_recovery' | 'ocr_partial_folio_recovery';
    matchingPositions: 1 | 2;
    ocrFolioLeido?: string;
  };
  resolutionReason?: string;
  humanReview?: HumanReviewOmr;
  groundTruthReview?: {
    humanReview: HumanReviewOmr;
    bonusVisible?: boolean;
    responses: Array<{
      numeroPregunta: number;
      opcion: string | null;
      tipoMarcaManual: 'valid' | 'blank' | 'double' | 'smudge';
      selectedOptions: Array<'A' | 'B' | 'C' | 'D' | 'E'>;
      estadoRespuesta: 'manual_review';
    }>;
  };
  identityResult?: { studentId: string | null; studentName: string | null };
  responses: RespuestaRevisionOmr[];
  exceptions: Array<{ code: string; severity: 'warning' | 'blocking'; message: string }>;
};
type ArchivoOrigen = { id: string; nombre: string; relativePath: string; sha256: string; bytes: number; pages: number };
type ReferenciaLote = { nombre: string; relativePath: string; sha256: string; pages: number; pagesWithQr: number; pageMap?: Record<string, number[]>; origen?: 'generada' | 'aportada' };
type PaqueteClasificado = {
  id: string;
  examId: string;
  fileName: string;
  relativePath: string;
  sha256: string;
  pageCount: number;
  status: 'complete' | 'needs_review';
  course: string;
  subject: string;
  partial: string;
  teacher: string;
  student: string;
  group: string;
  folio: string;
  submissionId?: string;
};
export type ResultadoAutoCalificacionOmr = {
  status: 'saved' | 'preview' | 'already_recorded' | 'needs_review' | 'failed';
  calificacionId?: string;
  aciertos?: number;
  totalReactivos?: number;
  calificacionExamen?: string;
  preview?: Record<string, unknown>;
  reasonCodes?: string[];
};
type CalificadorAutomaticoOmr = (args: { docenteId: string; body: unknown }) => Promise<{ statusCode: number; body: unknown }>;
let calificadorAutomaticoOmr: CalificadorAutomaticoOmr | null = null;

export function configurarCalificadorAutomaticoOmr(calificador: CalificadorAutomaticoOmr) {
  calificadorAutomaticoOmr = calificador;
}

type MetadataIngesta = {
  version: 1;
  retryCount?: number;
  lastRetryRequestId?: string;
  clientRequestId?: string;
  requestHash?: string;
  sharedFormCopies?: boolean;
  sharedGroup?: string | null;
  sharedSubmissions?: CopiaFormulario[];
  assessmentId: string;
  loteId: string | null;
  status: 'processing' | 'completed' | 'failed';
  reference: ReferenciaLote;
  files: ArchivoOrigen[];
  pages: PaginaProcesada[];
  packages: PaqueteClasificado[];
  errors: Array<{ fileName: string; code: string }>;
  startedAt: string;
  completedAt?: string;
  autoGrading?: {
    clientRequestId: string;
    status: 'processing' | 'completed' | 'partial';
    startedAt: string;
    completedAt?: string;
    results: Array<Record<string, unknown>>;
  };
};

const ingestasPdfActivas = new Set<string>();

async function buscarExamenesLote(assessmentId: string, docenteId: string) {
  const seleccionado = await prisma.examenGenerado.findFirst({
    where: { id: assessmentId, docenteId },
    include: {
      alumno: { select: { id: true, nombreCompleto: true, grupo: true } },
      docente: { select: { nombreCompleto: true } },
      periodo: { select: { nombre: true } },
      plantilla: { select: { titulo: true, tipo: true } }
    }
  });
  if (!seleccionado) throw new ErrorAplicacion('EXAMEN_NO_ENCONTRADO', 'Examen generado no encontrado', 404);
  const examenes = seleccionado.loteId
    ? await prisma.examenGenerado.findMany({
        where: { loteId: seleccionado.loteId, docenteId },
        include: {
          alumno: { select: { id: true, nombreCompleto: true, grupo: true } },
          docente: { select: { nombreCompleto: true } },
          periodo: { select: { nombre: true } },
          plantilla: { select: { titulo: true, tipo: true } }
        }
      })
    : [seleccionado];
  return examenes;
}

function json<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export function coincideLecturaCalificacionOmr(respuesta: unknown, persistida: unknown) {
  if (!respuesta || typeof respuesta !== 'object' || !persistida || typeof persistida !== 'object') return false;
  const grade = respuesta as Record<string, any>;
  const stored = persistida as Record<string, any>;
  const expectedFraction = grade.fraccion as Record<string, unknown> | null;
  const storedFraction = json<Record<string, unknown>>(stored.fraccion, {});
  return typeof grade.id === 'string'
    && grade.id === stored.id
    && Number.isInteger(grade.aciertos)
    && grade.aciertos === stored.aciertos
    && Number.isInteger(grade.totalReactivos)
    && grade.totalReactivos === stored.totalReactivos
    && typeof grade.bonoTexto === 'string'
    && grade.bonoTexto === stored.bonoTexto
    && typeof grade.calificacionExamenTexto === 'string'
    && grade.calificacionExamenTexto === stored.calificacionExamenTexto
    && typeof grade.calificacionExamenFinalTexto === 'string'
    && grade.calificacionExamenFinalTexto === stored.calificacionExamenFinalTexto
    && expectedFraction !== null
    && typeof expectedFraction === 'object'
    && String(expectedFraction.numerador) === String(storedFraction.numerador)
    && String(expectedFraction.denominador) === String(storedFraction.denominador);
}

export function candidatosIngestaOmr(examenes: ExamenConRelaciones[]) {
  return examenes.map((exam) => {
    const mapaOmr = json<any>(exam.mapaOmr, null);
    const mapaVariante = json<any>(exam.mapaVariante, null);
    const paginasQr = json<any[]>(exam.paginas, []).map((pagina) => String(pagina?.qrTexto ?? ''));
    const paginasMapa = mapaOmr?.paginas
      ?.filter((page: any) => page.tipoPagina !== 'reverso-vacio')
      ?? [];
    const paginasEsperadas: number[] = paginasMapa.map((page: any) => Number(page.numeroPagina));
    const qrPorPagina = paginasEsperadas.map((numeroPagina: number) => {
      const pagina = mapaOmr?.paginas?.find((item: any) => Number(item.numeroPagina) === numeroPagina);
      return String(pagina?.qr?.texto ?? '');
    });
    const recovery = json<RecoveryManifest>(exam.recoveryManifest, null as never);
    const recoveryPages = Array.isArray(recovery?.pages) ? recovery.pages : [];
    const recoveryByPage = new Map(recoveryPages.map((page) => [Number(page.numeroPagina), page]));
    const qrSummaries: Array<{ numeroPagina: number; valid: boolean; summary: ReturnType<typeof extraerResumenQrExamen> }> = paginasEsperadas.map((numeroPagina) => {
      const paginaMapa = paginasMapa.filter((page: any) => Number(page.numeroPagina) === numeroPagina);
      const paginaPersistida = json<any[]>(exam.paginas, []).filter((page) => Number(page?.numero) === numeroPagina);
      const paginaRecovery = recoveryByPage.get(numeroPagina);
      const qrMapa = String(paginaMapa[0]?.qr?.texto ?? '');
      const qrPersistido = String(paginaPersistida[0]?.qrTexto ?? '');
      const qrManifiesto = String(paginaRecovery?.qrTexto ?? '');
      const summary = extraerResumenQrExamen(qrMapa);
      return {
        numeroPagina,
        valid: paginaMapa.length === 1
          && paginaPersistida.length === 1
          && paginaRecovery !== undefined
          && qrMapa.length > 0
          && qrMapa === qrPersistido
          && qrMapa === qrManifiesto
          && summary?.payloadSignatureValid === true
          && summary.folio === String(exam.folio).toUpperCase()
          && summary.numeroPagina === numeroPagina
          && summary.templateVersion === 4,
        summary
      };
    });
    const recoveryQuestions = Array.isArray(recovery?.questions) ? recovery.questions : [];
    const answerKeyEntries = Array.isArray(recovery?.answerKeySnapshot?.entries) ? recovery.answerKeySnapshot.entries : [];
    const snapshotVersions = json<any[]>(exam.versionSet, []);
    const recoveryQuestionIds = recoveryQuestions.map((question) => String(question.questionId));
    const recoveryVariantMap = {
      ordenPreguntas: recoveryQuestions.map((question) => String(question.questionId)),
      ordenOpcionesPorPregunta: Object.fromEntries(recoveryQuestions.map((question) => [String(question.questionId), question.variantOrder]))
    };
    const recoveryKeyQuestions = recoveryQuestions.map((question) => ({
      id: String(question.questionId),
      enunciado: String(question.enunciado ?? ''),
      opciones: (Array.isArray(question.opcionesBase) ? question.opcionesBase : []).map((option) => ({
        texto: String(option.texto ?? ''),
        esCorrecta: option.esCorrecta === true
      }))
    }));
    const keySnapshotMatchesQuestions = answerKeyEntries.length === recoveryQuestions.length
      && answerKeyEntries.every((entry, index) =>
        String(entry.questionId) === recoveryQuestionIds[index]
        && String(entry.correctLetterVisible) === String(recoveryQuestions[index]?.correctLetterVisible)
        && String(entry.correctOriginalIndex ?? '') === String(recoveryQuestions[index]?.opcionesBase?.find((option) => option.esCorrecta)?.index ?? ''));
    const recoveryVerified = Boolean(
      recovery
      && verificarRecoveryManifest(recovery)
      && recovery.examId === exam.id
      && recovery.docenteId === exam.docenteId
      && String(recovery.loteId ?? '') === String(exam.loteId ?? '')
      && recovery.folio === String(exam.folio).toUpperCase()
      && JSON.stringify(recovery.mapaOmrSnapshot) === JSON.stringify(mapaOmr)
      && recovery.templateVersion === 4
      && recovery.totalPreguntas === recoveryQuestions.length
      && recoveryQuestions.length === answerKeyEntries.length
      && recoveryQuestions.length === (Array.isArray(mapaVariante?.ordenPreguntas) ? mapaVariante.ordenPreguntas.length : -1)
      && recoveryQuestions.length === snapshotVersions.length
      && keySnapshotMatchesQuestions
      && recovery.variantHash
      && recovery.answerKeyHash
      && construirFirmaVariante(mapaVariante) === recovery.variantHash
      && construirFirmaVariante(recoveryVariantMap) === recovery.variantHash
      && construirFirmaClave(recoveryKeyQuestions, mapaVariante) === recovery.answerKeyHash
      && construirFirmaClave(recoveryKeyQuestions, recoveryVariantMap) === recovery.answerKeyHash
      && paginasEsperadas.length > 0
      && new Set(paginasEsperadas).size === paginasEsperadas.length
      && recoveryPages.length === paginasEsperadas.length
      && qrSummaries.length === paginasEsperadas.length
      && qrSummaries.every(({ valid, summary }) => valid
        && (!summary?.variantHash || summary.variantHash === recovery.variantHash)
        && (!summary?.answerKeyHash || summary.answerKeyHash === recovery.answerKeyHash))
    );
    const resumenes = [...paginasQr, ...qrPorPagina].map(extraerResumenQrExamen).filter(Boolean);
    return {
      id: exam.id,
      folio: exam.folio,
      studentName: exam.alumno?.nombreCompleto ?? '',
      group: exam.alumno?.grupo ?? '',
      pages: paginasEsperadas,
      totalQuestions: Array.isArray(mapaVariante?.ordenPreguntas) ? mapaVariante.ordenPreguntas.length : 0,
      templateVersion: Number(mapaOmr?.templateVersion ?? 0),
      variantHashes: recoveryVerified ? [String(recovery.variantHash)] : [...new Set(resumenes.map((summary) => summary?.variantHash).filter((value): value is string => Boolean(value)))],
      answerKeyHashes: recoveryVerified ? [String(recovery.answerKeyHash)] : [...new Set(resumenes.map((summary) => summary?.answerKeyHash).filter((value): value is string => Boolean(value)))],
      variantVerified: Boolean(recoveryVerified),
      answerKeySnapshotVerified: Boolean(recoveryVerified),
      answerKeySnapshotQuestions: recoveryVerified ? recoveryQuestions.length : json<any[]>(exam.versionSet, []).length
    };
  });
}

function slug(value: unknown, fallback: string) {
  const normalized = String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const clean = normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  return clean || fallback;
}

function ubicacionPaquete(jobId: string, exam: ExamenConRelaciones, revisionId?: string, copiaCompartida = false) {
  const student = exam.alumno?.nombreCompleto ?? (copiaCompartida ? 'copia-compartida-sin-asignar' : 'alumno-sin-registro');
  const group = exam.alumno?.grupo ?? '';
  const categorias = [
    slug(exam.periodo?.nombre, 'sin-curso'),
    slug(exam.plantilla.titulo, 'sin-materia'),
    slug(exam.plantilla.tipo, 'sin-parcial'),
    slug(exam.docente.nombreCompleto, 'sin-docente'),
    slug(student, 'sin-alumno'),
    slug(group, 'sin-grupo')
  ].map((categoria) => categoria.slice(0, 12));
  // Los componentes acotados mantienen compatibilidad con Windows; el ID
  // canónico evita colisiones entre folios y nombres similares.
  const revision = revisionId ? `-${revisionId}` : '';
  const fileName = `${slug(student, 'alumno-sin-registro').slice(0, 24)}-${slug(exam.folio, 'sin-folio').slice(0, 16)}-${exam.id}${revision}.pdf`;
  return {
    fileName,
    relativePath: path.join(rootJob(jobId), 'clasificados', ...categorias, fileName),
    student,
    group
  };
}

function sha256(buffer: Buffer) { return createHash('sha256').update(buffer).digest('hex'); }
function idempotenciaCalificacionIngesta(docenteId: string, examId: string) {
  const hex = createHash('sha256').update(`evaluapro-omr-local-v1\n${docenteId}\n${examId}`, 'utf8').digest('hex').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20, 32).join('')}`;
}
function idJobIngesta(docenteId: string, clientRequestId: string) {
  const hex = createHash('sha256').update(`${docenteId}\n${clientRequestId}`, 'utf8').digest('hex').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20, 32).join('')}`;
}
async function limpiarArchivosCargados(files: ArchivoCargado[]) {
  await Promise.all(files.map((file) => {
    const ruta = retirarRutaTemporalOmr(file);
    return ruta ? fs.rm(path.dirname(ruta), { recursive: true, force: true }).catch(() => undefined) : Promise.resolve();
  }));
}

type ResumenExamenLoteArchivadoOmr = { id: string; folio: string; paginas: string; mapaOmr: string | null };
type QrReferenciaOmr = { raw: string; numeroPagina: number; examId?: string; folio: string };

function claveQrExamenPagina(qr: { examId?: string; folio: string; numeroPagina: number }) {
  const identidad = qr.examId ? `id:${qr.examId.toUpperCase()}` : `folio:${qr.folio.toUpperCase()}`;
  return `${identidad}:p${qr.numeroPagina}`;
}

async function indexarQrPdfReferencia(bytes: Buffer, expected: QrReferenciaEsperado[]) {
  const documento = await PDFDocument.load(bytes);
  const paginas = documento.getPageCount();
  if (paginas < 1 || paginas > MAX_PDF_PAGES) {
    throw new ErrorAplicacion('OMR_REFERENCIA_PAGINAS_INVALIDAS', 'El PDF de referencia debe contener de 1 a 600 páginas', 413);
  }
  const qrsPorClave = new Map<string, QrReferenciaOmr[]>();
  let paginasConQrFirmado = 0;
  let paginasConPatronEsperado = 0;
  let paginasConPatronesAmbiguos = 0;
  let paginasConFirmaInvalida = 0;
  if (expected.length === 0) return { paginas, paginasConQrFirmado, qrsPorClave, paginasConPatronEsperado, paginasConPatronesAmbiguos, paginasConFirmaInvalida };
  const preparedExpected = prepararQrsEsperados(expected);
  for (let desde = 1; desde <= paginas; desde += PAGE_BLOCK_SIZE) {
    const cantidad = Math.min(PAGE_BLOCK_SIZE, paginas - desde + 1);
    const raster = await rasterizarBloqueIngestaOmr(bytes, desde, cantidad);
    for (const numero of Array.from({ length: cantidad }, (_, index) => desde + index)) {
      const pagina = raster.paginas.get(numero);
      if (!pagina || raster.fallidas.has(numero)) continue;
      const [, encoded = ''] = pagina.dataUrl.split(',', 2);
      if (!encoded) continue;
      const { data, info } = await sharp(Buffer.from(encoded, 'base64')).greyscale().raw().toBuffer({ resolveWithObject: true });
      const page = documento.getPage(pagina.numero - 1);
      const encontrados = localizarQrsEsperadosEnRaster({
        grayscale: data,
        width: info.width,
        height: info.height,
        pageWidthPoints: page.getWidth(),
        pageHeightPoints: page.getHeight(),
        expected,
        preparedExpected
      });
      if (encontrados.length === 0) continue;
      if (encontrados.length > 1) {
        paginasConPatronesAmbiguos += 1;
        continue;
      }
      paginasConPatronEsperado += 1;
      const qr = extraerResumenQrExamen(encontrados[0]!.raw);
      if (!qr || qr.payloadSignatureValid !== true || !Number.isInteger(qr.numeroPagina) || qr.numeroPagina < 1 || !qr.folio) {
        if (qr?.payloadSignature && qr.payloadSignatureValid !== true) paginasConFirmaInvalida += 1;
        continue;
      }
      paginasConQrFirmado += 1;
      const clave = claveQrExamenPagina(qr);
      const ocurrencias = qrsPorClave.get(clave) ?? [];
      ocurrencias.push({ raw: qr.raw, numeroPagina: pagina.numero, examId: qr.examId, folio: qr.folio });
      qrsPorClave.set(clave, ocurrencias);
    }
  }
  return { paginas, paginasConQrFirmado, qrsPorClave, paginasConPatronEsperado, paginasConPatronesAmbiguos, paginasConFirmaInvalida };
}

function construirQrEsperadosLote(examenes: ResumenExamenLoteArchivadoOmr[]) {
  const esperados = new Map<string, string>();
  const referencias: QrReferenciaEsperado[] = [];
  let estructuraValida = examenes.length > 0;
  const diagnostico = {
    paginasRegistradas: 0,
    qrAusente: 0,
    qrMalformado: 0,
    firmaInvalida: 0,
    identidadInvalida: 0,
    numeroPaginaInvalido: 0,
    geometriaAusente: 0,
    qrDuplicado: 0
  };
  for (const examen of examenes) {
    const paginas = json<Array<{ numero?: unknown; qrTexto?: unknown }>>(examen.paginas, []);
    const mapaOmr = json<{ paginas?: Array<{ numeroPagina?: unknown; qr?: GeometriaQrPdf }> }>(examen.mapaOmr, {});
    if (!Array.isArray(paginas) || paginas.length === 0) estructuraValida = false;
    diagnostico.paginasRegistradas += Array.isArray(paginas) ? paginas.length : 0;
    for (const pagina of paginas) {
      const numero = Number(pagina?.numero);
      const raw = String(pagina?.qrTexto ?? '').trim();
      const qr = extraerResumenQrExamen(raw);
      if (!raw) diagnostico.qrAusente += 1;
      else if (!qr) diagnostico.qrMalformado += 1;
      else {
        if (qr.payloadSignatureValid !== true) diagnostico.firmaInvalida += 1;
        if (qr.folio.toUpperCase() !== examen.folio.toUpperCase()) diagnostico.identidadInvalida += 1;
        if (qr.numeroPagina !== numero || !Number.isInteger(numero) || numero < 1) diagnostico.numeroPaginaInvalido += 1;
      }
      if (!raw || !qr || qr.payloadSignatureValid !== true || qr.folio.toUpperCase() !== examen.folio.toUpperCase() || qr.numeroPagina !== numero || !Number.isInteger(numero) || numero < 1) {
        estructuraValida = false;
        continue;
      }
      const clave = claveQrExamenPagina(qr);
      if (esperados.has(clave)) {
        estructuraValida = false;
        diagnostico.qrDuplicado += 1;
      }
      esperados.set(clave, raw);
      const geometry = mapaOmr.paginas?.find((item) => Number(item.numeroPagina) === numero)?.qr;
      if (!geometry || !Number.isFinite(geometry.x) || !Number.isFinite(geometry.y) || !Number.isFinite(geometry.size)) {
        estructuraValida = false;
        diagnostico.geometriaAusente += 1;
        continue;
      }
      referencias.push({ key: clave, raw, geometry });
    }
  }
  return { esperados, referencias, estructuraValida, diagnostico };
}

function evaluarIndiceQrReferencia(
  indexado: Awaited<ReturnType<typeof indexarQrPdfReferencia>>,
  esperados: Map<string, string>
) {
  let paginasCoincidentes = 0;
  for (const [clave, rawEsperado] of esperados) {
    const encontradas = indexado.qrsPorClave.get(clave) ?? [];
    if (encontradas.length === 1 && encontradas[0]?.raw === rawEsperado) paginasCoincidentes += 1;
  }
  const exacta = esperados.size > 0
    && indexado.paginas === esperados.size
    && indexado.paginasConQrFirmado === esperados.size
    && indexado.qrsPorClave.size === esperados.size
    && paginasCoincidentes === esperados.size;
  return { exacta, paginasCoincidentes };
}

export async function prevalidarReferenciaIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const archivos = req.files as Record<string, ArchivoCargado[]> | ArchivoCargado[] | undefined;
  const archivosCaptura = Array.isArray(archivos) ? archivos : archivos?.archivos ?? [];
  const referencia = Array.isArray(archivos) ? undefined : archivos?.referencia?.[0];
  const cargados = [...archivosCaptura, ...(referencia ? [referencia] : [])];
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    if (archivosCaptura.length > 0 || !referencia) {
      throw new ErrorAplicacion('OMR_REFERENCIA_ENTRADA_INVALIDA', 'Adjunta únicamente un PDF en el campo referencia', 400);
    }
    if (referencia.size <= 0 || referencia.size > MAX_PDF_BYTES) {
      throw new ErrorAplicacion('OMR_PDF_TAMANO_INVALIDO', 'El PDF de referencia debe pesar como máximo 120 MiB', 413);
    }
    const bytes = await fs.readFile(obtenerRutaTemporalOmr(referencia));
    if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new ErrorAplicacion('OMR_REFERENCIA_PDF_INVALIDO', 'El archivo de referencia no tiene una cabecera PDF válida', 400);
    }
    const assessmentIds = (req.body as { assessmentIds?: string[] }).assessmentIds ?? [];
    const seleccionados = await prisma.examenGenerado.findMany({
      where: { id: { in: assessmentIds }, docenteId },
      select: { id: true, loteId: true }
    });
    const seleccionadosPorId = new Map(seleccionados.map((seleccionado) => [seleccionado.id, seleccionado]));
    const lotes = new Map<string, { assessmentId: string; examenes: ResumenExamenLoteArchivadoOmr[]; esperados: Map<string, string>; referencias: QrReferenciaEsperado[] }>();
    const diagnosticosCandidatos: Array<{ loteId: string; assessmentId: string; examCount: number; structureValid: boolean; expectedPages: number; reasons: ReturnType<typeof construirQrEsperadosLote>['diagnostico'] }> = [];
    // Prisma no garantiza que findMany conserve el orden de `where.id.in`.
    // La respuesta usa como representante el primer candidato recibido para
    // cada lote, de modo que el assessmentId sea determinista para GUI y API.
    for (const assessmentId of assessmentIds) {
      const seleccionado = seleccionadosPorId.get(assessmentId);
      if (!seleccionado) continue;
      if (!seleccionado.loteId || lotes.has(seleccionado.loteId)) continue;
      const examenes = await prisma.examenGenerado.findMany({
        where: { docenteId, loteId: seleccionado.loteId },
        select: { id: true, folio: true, paginas: true, mapaOmr: true }
      });
      const { esperados, referencias, estructuraValida, diagnostico } = construirQrEsperadosLote(examenes);
      diagnosticosCandidatos.push({
        loteId: seleccionado.loteId,
        assessmentId: seleccionado.id,
        examCount: examenes.length,
        structureValid: estructuraValida && esperados.size > 0 && referencias.length === esperados.size,
        expectedPages: esperados.size,
        reasons: diagnostico
      });
      if (estructuraValida && esperados.size > 0 && referencias.length === esperados.size) {
        lotes.set(seleccionado.loteId, { assessmentId: seleccionado.id, examenes, esperados, referencias });
      }
    }
    const referencias = [...new Map([...lotes.values()].flatMap((lote) => lote.referencias).map((qr) => [qr.key, qr])).values()];
    let indexado: Awaited<ReturnType<typeof indexarQrPdfReferencia>>;
    try { indexado = await indexarQrPdfReferencia(bytes, referencias); }
    catch (error) {
      if (error instanceof ErrorAplicacion) throw error;
      throw new ErrorAplicacion('OMR_REFERENCIA_PDF_INVALIDO', 'No se pudo analizar el PDF de referencia', 400);
    }

    const coincidencias: Array<{ assessmentId: string; loteId: string; examCount: number; expectedPages: number; matchedPages: number }> = [];
    for (const [loteId, lote] of lotes) {
      const { exacta, paginasCoincidentes } = evaluarIndiceQrReferencia(indexado, lote.esperados);
      if (exacta) coincidencias.push({ assessmentId: lote.assessmentId, loteId, examCount: lote.examenes.length, expectedPages: lote.esperados.size, matchedPages: paginasCoincidentes });
    }
    // Los lotes históricos pueden conservar el PDF consolidado íntegro aunque
    // el mapa OMR no tenga geometría QR suficiente para reconstruir el índice.
    // En ese caso, solo el SHA-256 exacto del artefacto persistido puede
    // identificar el lote; nunca se infiere identidad desde un QR parcial.
    if (coincidencias.length === 0) {
      const loteIdsSeleccionados = [...new Set(seleccionados.map((item) => item.loteId).filter((id): id is string => Boolean(id)))];
      if (loteIdsSeleccionados.length > 0) {
        const digestReferencia = sha256(bytes);
        const artefactosCoincidentes = await prisma.examenLoteArtefactoPdf.findMany({
          where: { docenteId, loteId: { in: loteIdsSeleccionados }, sha256: digestReferencia, totalPaginas: indexado.paginas },
          select: { loteId: true, totalPaginas: true, totalExamenes: true }
        });
        // Si el mismo digest estuviera asociado a varios lotes, la referencia
        // no basta para elegir uno de forma inequívoca.
        if (artefactosCoincidentes.length === 1) {
          const artefacto = artefactosCoincidentes[0]!;
          const diagnostico = diagnosticosCandidatos.find((item) => item.loteId === artefacto.loteId);
          if (diagnostico && diagnostico.examCount === artefacto.totalExamenes) {
            coincidencias.push({
              assessmentId: diagnostico.assessmentId,
              loteId: artefacto.loteId,
              examCount: diagnostico.examCount,
              expectedPages: artefacto.totalPaginas,
              matchedPages: indexado.paginas
            });
          }
        }
      }
    }
    res.status(200).json({
      reference: {
        pages: indexado.paginas,
        pagesWithSignedQr: indexado.paginasConQrFirmado,
        sha256: sha256(bytes),
        pagesWithExpectedQrPattern: indexado.paginasConPatronEsperado,
        pagesWithAmbiguousExpectedQrPatterns: indexado.paginasConPatronesAmbiguos,
        pagesWithInvalidSignature: indexado.paginasConFirmaInvalida
      },
      candidatesEvaluated: assessmentIds.length,
      candidateDiagnostics: diagnosticosCandidatos,
      matches: coincidencias
    });
  } finally {
    await limpiarArchivosCargados(cargados);
  }
}

function rootJob(jobId: string) { return path.join('omr-ingestas', jobId); }
function relativeStoredPath(value: string) { return path.join(...value.split(/[\\/]+/).filter(Boolean)); }
function resolverRutaIngesta(jobId: string, relativePath: string) {
  const root = path.resolve(resolverRutaPdfExamen(rootJob(jobId)));
  const resolved = path.resolve(resolverRutaPdfExamen(relativeStoredPath(relativePath)));
  if (resolved === root || !resolved.startsWith(`${root}${path.sep}`)) throw new ErrorAplicacion('OMR_RUTA_INVALIDA', 'Ruta de archivo OMR inválida', 400);
  return resolved;
}

function errorPage(index: number, fileId: string, fileName: string, sourcePage: number, code: string, message: string): PaginaProcesada {
  return {
    sheetSerial: `PENDIENTE-${index}`,
    pageIndex: index,
    sourceFileId: fileId,
    sourceFileName: fileName,
    sourcePage,
    scanStatus: 'needs_review',
    confidence: 0,
    autoGradable: false,
    manualReviewRequired: true,
    responses: [],
    exceptions: [{ code, severity: 'warning', message }]
  };
}

function analizarImagenPromesa(params: { docenteId: string; folio: string; numeroPagina: number; imagenBase64: string }) {
  return new Promise<any>((resolve, reject) => {
    const req = { body: { folio: params.folio, numeroPagina: params.numeroPagina, imagenBase64: params.imagenBase64 }, docenteId: params.docenteId } as unknown as SolicitudDocente;
    const res = { json(payload: unknown) { resolve(payload); return res; } } as unknown as Response;
    void analizarImagen(req, res).catch(reject);
  });
}

async function leerQrEnOrientacionExacta(
  dataUrl: string,
  examenes: Map<string, ExamenConRelaciones>,
  examenesPorFolio: Map<string, ExamenConRelaciones>,
  referenciaQr: Map<string, Set<string>>
) {
  const originalBuffer = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  let primeraLectura: { qr: ReturnType<typeof extraerResumenQrExamen> } | undefined;
  for (const grados of [0, 90, 180, 270]) {
    const rotado = grados === 0 ? originalBuffer : await sharp(originalBuffer).rotate(grados).png().toBuffer();
    const imagen = grados === 0 ? dataUrl : `data:image/png;base64,${rotado.toString('base64')}`;
    let texto: string | undefined;
    try { texto = await leerQrDesdeImagen(imagen); } catch { texto = undefined; }
    const qr = extraerResumenQrExamen(texto);
    if (!primeraLectura) primeraLectura = { qr };
    if (!qr || qr.payloadSignatureValid !== true) continue;
    const exam = qr.examId ? examenes.get(qr.examId.toUpperCase()) : examenesPorFolio.get(qr.folio.toUpperCase());
    if (!exam || exam.folio.toUpperCase() !== qr.folio.toUpperCase()) continue;
    const pageSpecs = json<any[]>(exam.paginas, []);
    const map = json<any>(exam.mapaOmr, null);
    const exactos = [
      pageSpecs.find((page) => Number(page.numero) === qr.numeroPagina)?.qrTexto,
      map?.paginas?.find((page: any) => Number(page.numeroPagina) === qr.numeroPagina)?.qr?.texto
    ].filter((value) => typeof value === 'string' && value.length > 0);
    const clave = `${exam.id.toUpperCase()}:${qr.numeroPagina}`;
    if (exactos.some((esperado) => esperado === qr.raw) && referenciaQr.get(clave)?.has(qr.raw)) {
      return { qr, grados };
    }
  }
  return { qr: primeraLectura?.qr, grados: 0 };
}

function serializarEstado(job: { id: string; estado: string; totalHojas: number; procesadas: number; metadata: string | null }) {
  const meta = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  const blindReviewRequired = meta.pages.filter((page) => page.scanStatus !== 'rejected' && !page.groundTruthReview).length;
  return {
    jobId: job.id,
    loteId: meta.loteId,
    sourceType: 'pdf' as const,
    status: job.estado,
    pagesTotal: job.totalHojas,
    pagesProcessed: job.procesadas,
    summary: { blindReviewRequired, packages: meta.packages.length },
    blindReviewMode: true as const,
    reference: { sha256: meta.reference.sha256, pages: meta.reference.pages, pagesWithQr: meta.reference.pagesWithQr, origen: meta.reference.origen ?? 'generada' },
    pages: meta.pages.map((page) => {
      const publicPage = { ...page };
      delete publicPage.autoGradingEvidence;
      if (page.scanStatus === 'rejected') {
        return {
          ...publicPage,
          responses: Array.isArray(page.responses) ? page.responses.map(proyectarRespuestaParaRevisionOmr) : []
        };
      }

      // PDF-ingesta es la fuente de etiquetas independientes: el navegador no
      // recibe predicciones ni señales que puedan influir en la revisión ciega.
      const paginaSegura: Partial<PaginaProcesada> = { ...page };
      delete paginaSegura.confidence;
      delete paginaSegura.autoGradable;
      delete paginaSegura.autoGradingEvidence;
      delete paginaSegura.ocrSuggestion;
      delete paginaSegura.identityResult;
      delete paginaSegura.exceptions;
      return {
        ...paginaSegura,
        scanStatus: 'needs_review' as const,
        confidence: 0,
        autoGradable: false as const,
        manualReviewRequired: true,
        responses: Array.isArray(page.responses) ? page.responses.map((respuesta) => ({
          numeroPregunta: respuesta.numeroPregunta,
          opcion: null,
          opcionDetectada: null,
          confianza: 0,
          estadoRespuesta: 'manual_review' as const,
          flags: [],
          candidatas: []
        })) : []
      };
    }),
    packages: meta.packages,
    sharedFormCopies: meta.sharedFormCopies === true,
    sharedSubmissions: meta.sharedSubmissions ?? [],
    autoGrading: meta.autoGrading,
    autoGradingAvailable: OMR_TV4_REAL_PILOT_GATE_PASSED,
    autoGradingGateReason: diagnosticoGatePilotoRealOmr(OMR_TV4_REAL_PILOT_GATE_PASSED),
    errors: meta.errors,
    files: meta.files.map(({ id, nombre, bytes, pages, sha256: digest }) => ({ id, nombre, bytes, pages, sha256: digest })),
    startedAt: meta.startedAt,
    completedAt: meta.completedAt
  };
}

function iniciarProcesamientoIngesta(jobId: string, docenteId: string, examenes: ExamenConRelaciones[], metadata: MetadataIngesta) {
  if (ingestasPdfActivas.has(jobId)) return;
  ingestasPdfActivas.add(jobId);
  void procesarIngesta(jobId, docenteId, examenes, metadata)
    .catch(async (error: unknown) => {
      metadata.status = 'failed';
      metadata.errors.push({ fileName: 'job', code: error instanceof ErrorAplicacion ? error.codigo : 'OMR_INGESTA_FAILED' });
      metadata.completedAt = new Date().toISOString();
      await prisma.omrScanJob.update({ where: { id: jobId }, data: { estado: 'failed', completadoEn: new Date(), metadata: JSON.stringify(metadata) } }).catch(() => undefined);
    })
    .finally(() => { ingestasPdfActivas.delete(jobId); });
}

function uuidCalificacionAutomatica(docenteId: string, examId: string) {
  const hex = sha256(Buffer.from(`evaluapro:auto-omr:v1\r\n${docenteId}\r\n${examId}`, 'utf8')).slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20, 32).join('')}`;
}

function errorCalificacionAutomatica(error: unknown) {
  const code = error && typeof error === 'object' && 'codigo' in error ? String((error as { codigo: unknown }).codigo) : 'CALIFICACION_AUTOMATICA_ERROR';
  const status = error && typeof error === 'object' && 'estadoHttp' in error ? Number((error as { estadoHttp: unknown }).estadoHttp) : 500;
  return { code, status };
}

export async function calificarGrupoIngestaOmr(args: {
  docenteId: string;
  exam: Pick<ExamenConRelaciones, 'id' | 'folio' | 'alumnoId' | 'mapaOmr' | 'mapaVariante'>;
  pages: Array<Pick<PaginaProcesada, 'examPage' | 'scanStatus' | 'autoGradable' | 'manualReviewRequired' | 'responses' | 'omrAnalysis' | 'autoGradingEvidence'>>;
  paginasOmr?: Array<{ numeroPagina: number; imagenBase64: string }>;
  soloPreview?: boolean;
}): Promise<ResultadoAutoCalificacionOmr> {
  const { docenteId, exam, pages, paginasOmr = [], soloPreview = false } = args;
  const map = json<any>(exam.mapaOmr, null);
  const variant = json<any>(exam.mapaVariante, null);
  const expectedPageMaps = (Array.isArray(map?.paginas) ? map.paginas : [])
    .filter((page: any) => page.tipoPagina !== 'reverso-vacio')
    .sort((left: any, right: any) => Number(left.numeroPagina) - Number(right.numeroPagina));
  const expectedQuestionCount = Array.isArray(variant?.ordenPreguntas) ? variant.ordenPreguntas.length : 0;
  const pagesByNumber = new Map<number, typeof pages>();
  for (const page of pages) {
    const number = Number(page.examPage);
    if (!Number.isSafeInteger(number)) continue;
    const matching = pagesByNumber.get(number) ?? [];
    matching.push(page);
    pagesByNumber.set(number, matching);
  }
  const blockCodes = new Set<string>();
  if (!exam.alumnoId) blockCodes.add('OMR_ALUMNO_NO_ASOCIADO');
  if (Number(map?.templateVersion) !== 4 || String(map?.templateId ?? '') === 'omr-inline-exam-v1') blockCodes.add('OMR_TEMPLATE_NO_AUTOMATICO');
  if (expectedQuestionCount <= 0) blockCodes.add('OMR_MAPA_VARIANTE_INVALIDO');
  const expectedPageNumbers = expectedPageMaps.map((page: any) => Number(page.numeroPagina));
  if (!expectedPageNumbers.length || new Set(expectedPageNumbers).size !== expectedPageNumbers.length) blockCodes.add('OMR_MAPA_PAGINAS_INVALIDO');
  for (const expectedPage of expectedPageMaps) {
    const pageNumber = Number(expectedPage.numeroPagina);
    const matches = pagesByNumber.get(pageNumber) ?? [];
    if (matches.length !== 1) {
      blockCodes.add(matches.length ? 'OMR_QR_DUPLICADO' : 'OMR_PAGINA_FALTANTE');
      continue;
    }
    const page = matches[0]!;
    if (page.scanStatus !== 'accepted' || !page.autoGradable || page.manualReviewRequired) blockCodes.add('OMR_PAGINA_REQUIERE_REVISION');
    if (!page.omrAnalysis || page.omrAnalysis.estadoAnalisis !== 'ok') blockCodes.add('OMR_ANALISIS_NO_VERIFICADO');
    const expectedNumbers = Array.isArray(expectedPage.preguntas)
      ? expectedPage.preguntas.map((question: any) => Number(question.numeroPregunta)).sort((left: number, right: number) => left - right)
      : [];
    const actualNumbers = page.responses.map((response) => Number(response.numeroPregunta)).sort((left, right) => left - right);
    if (!expectedNumbers.length || new Set(expectedNumbers).size !== expectedNumbers.length
      || actualNumbers.length !== expectedNumbers.length
      || actualNumbers.some((number, index) => number !== expectedNumbers[index])) {
      blockCodes.add('OMR_RESPUESTAS_INCOMPLETAS');
    }
    const evidenceNumbers = page.autoGradingEvidence?.map((response) => Number(response.numeroPregunta)).sort((left, right) => left - right);
    if (!evidenceNumbers || evidenceNumbers.length !== expectedNumbers.length
      || evidenceNumbers.some((number, index) => number !== expectedNumbers[index])) {
      blockCodes.add('OMR_EVIDENCIA_AUTO_INCOMPLETA');
    }
  }
  if (pagesByNumber.size !== expectedPageNumbers.length) blockCodes.add('OMR_PAGINAS_FUERA_DE_MAPA');
  if (blockCodes.size) return { status: 'needs_review', reasonCodes: [...blockCodes].sort() };

  const responses: RespuestaRevisionOmr[] = [];
  const policyResponses: EvidenciaRespuestaAutoCalificacionOmr[] = [];
  for (const expectedPage of expectedPageMaps) {
    const page = pagesByNumber.get(Number(expectedPage.numeroPagina))![0]!;
    responses.push(...page.responses);
    policyResponses.push(...page.autoGradingEvidence!);
  }
  responses.sort((left: RespuestaRevisionOmr, right: RespuestaRevisionOmr) => left.numeroPregunta - right.numeroPregunta);
  policyResponses.sort((left, right) => Number(left.numeroPregunta) - Number(right.numeroPregunta));
  const expectedGlobalNumbers: number[] = Array.from({ length: expectedQuestionCount }, (_, index) => index + 1);
  if (responses.length !== expectedQuestionCount
    || responses.some((response, index) => response.numeroPregunta !== expectedGlobalNumbers[index])
    || responses.some((response) => {
      const validState = ['respondida', 'sin_marca', 'ambigua', 'doble_marca', 'tachada'].includes(String(response.estadoRespuesta));
      return !validState || (response.estadoRespuesta === 'respondida' ? response.opcion === null : response.opcion !== null);
    })) {
    return { status: 'needs_review', reasonCodes: ['OMR_RESPUESTAS_NO_VERIFICABLES'] };
  }

  const analyses: NonNullable<PaginaProcesada['omrAnalysis']>[] = expectedPageMaps.map((page: any) => pagesByNumber.get(Number(page.numeroPagina))![0]!.omrAnalysis!);
  const quality = Math.min(...analyses.map((analysis) => analysis.calidadPagina));
  const confidence = Math.min(...analyses.map((analysis) => analysis.confianzaPromedioPagina));
  const ambiguousRatio = responses.filter((response) => response.estadoRespuesta === 'ambigua').length / Math.max(1, responses.length);
  const policy = evaluarAutoCalificableOmr({
    estadoAnalisis: 'ok',
    calidadPagina: quality,
    confianzaPromedioPagina: confidence,
    ratioAmbiguas: ambiguousRatio,
    coberturaDeteccion: responses.length / expectedQuestionCount,
    respuestasDetectadas: policyResponses
  });
  if (!policy.autoCalificableOmr) {
    const reasonCodes = ['OMR_POLITICA_AUTO_NO_CUMPLIDA'];
    if (policy.motivos.includes('marca_debil_requiere_revision')) {
      reasonCodes.push('OMR_MARCA_DEBIL_REQUIERE_REVISION');
    }
    return { status: 'needs_review', reasonCodes };
  }

  const existing = await prisma.calificacion.findFirst({
    where: { docenteId, examenGeneradoId: exam.id },
    orderBy: { createdAt: 'desc' }
  });
  if (existing) {
    return {
      status: 'already_recorded',
      calificacionId: existing.id,
      aciertos: existing.aciertos,
      totalReactivos: existing.totalReactivos,
      calificacionExamen: existing.calificacionExamenFinalTexto
    };
  }

  const qrTexto = analyses[0]?.qrTexto;
  const engineVersions = [...new Set(analyses.map((analysis) => analysis.engineVersion))];
  const decisionPolicies = [...new Set(analyses.map((analysis) => analysis.decisionPolicy))];
  const motivosRevision = [...new Set(analyses.flatMap((analysis) => analysis.motivosRevision))].slice(0, 50);
  const requestBody = {
    examenGeneradoId: exam.id,
    folio: exam.folio,
    alumnoId: exam.alumnoId,
    totalReactivos: expectedQuestionCount,
    clientRequestId: uuidCalificacionAutomatica(docenteId, exam.id),
    paginasOmr,
    ...(soloPreview ? { soloPreview: true } : {}),
    respuestasDetectadas: responses.map((response) => ({
      numeroPregunta: response.numeroPregunta,
      opcion: response.opcion,
      confianza: response.confianza,
      estadoRespuesta: response.estadoRespuesta,
      flags: response.flags.filter((flag) => ['doble_marca', 'bajo_contraste', 'fuera_roi', 'parcial_detectada', 'tachada_detectada'].includes(flag))
    })),
    omrAnalisis: {
      estadoAnalisis: 'ok',
      calidadPagina: quality,
      confianzaPromedioPagina: confidence,
      ratioAmbiguas: ambiguousRatio,
      templateVersionDetectada: 4,
      engineVersion: engineVersions.length === 1 ? engineVersions[0] : 'omr-cv-mixed-pages',
      geomQuality: Math.min(...analyses.map((analysis) => analysis.geomQuality)),
      photoQuality: Math.min(...analyses.map((analysis) => analysis.photoQuality)),
      decisionPolicy: decisionPolicies.length === 1 ? decisionPolicies[0] : 'mixed-page-policies',
      motivosRevision,
      qrTexto
    }
  };
  let respuesta: { statusCode: number; body: unknown };
  try {
    if (!calificadorAutomaticoOmr) return { status: 'failed', reasonCodes: ['CALIFICADOR_OMR_NO_CONFIGURADO'] };
    respuesta = await calificadorAutomaticoOmr({ docenteId, body: requestBody });
  } catch (error) {
    const info = errorCalificacionAutomatica(error);
    respuesta = { statusCode: info.status, body: { error: { codigo: info.code } } };
  }
  const responseBody = respuesta.body && typeof respuesta.body === 'object' ? respuesta.body as Record<string, unknown> : {};
  if (respuesta.statusCode >= 400) {
    const error = responseBody.error && typeof responseBody.error === 'object' ? responseBody.error as Record<string, unknown> : {};
    return {
      status: respuesta.statusCode >= 500 ? 'failed' : 'needs_review',
      reasonCodes: [String(error.codigo ?? 'CALIFICACION_AUTOMATICA_ERROR')]
    };
  }
  const grade = responseBody.calificacion && typeof responseBody.calificacion === 'object'
    ? responseBody.calificacion as Record<string, unknown>
    : null;
  const preview = responseBody.preview && typeof responseBody.preview === 'object'
    ? responseBody.preview as Record<string, unknown>
    : null;
  if (soloPreview) {
    if (!preview) return { status: 'failed', reasonCodes: ['PREVIEW_CALIFICACION_NO_CONFIRMADA'] };
    return {
      status: 'preview',
      aciertos: Number(preview.aciertos),
      totalReactivos: Number(preview.totalReactivos),
      calificacionExamen: String(preview.calificacionExamenFinalTexto ?? ''),
      preview
    };
  }
  if (!grade?.id) return { status: 'failed', reasonCodes: ['CALIFICACION_NO_CONFIRMADA'] };
  return {
    status: 'saved',
    calificacionId: String(grade.id),
    aciertos: Number(grade.aciertos),
    totalReactivos: Number(grade.totalReactivos),
    calificacionExamen: String(grade.calificacionExamenFinalTexto ?? '')
  };
}

export async function crearIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const assessmentId = String(req.body?.generatedAssessmentId ?? '').trim();
  const clientRequestId = String(req.body?.clientRequestId ?? '').trim();
  const sharedFormCopies = req.body?.sharedFormCopies === 'true';
  const archivosMultipart = req.files as Record<string, ArchivoCargado[]> | ArchivoCargado[] | undefined;
  const files = (Array.isArray(archivosMultipart) ? archivosMultipart : archivosMultipart?.archivos ?? []) as ArchivoCargado[];
  const archivoReferencia = Array.isArray(archivosMultipart) ? undefined : archivosMultipart?.referencia?.[0];
  const archivosCargados = archivoReferencia ? [...files, archivoReferencia] : files;
  if (!assessmentId || !clientRequestId || files.length === 0) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_PDF_ENTRADA_INVALIDA', 'Envía generatedAssessmentId, clientRequestId UUID y al menos un PDF', 400);
  }
  if (archivosCargados.some((file) => file.size <= 0 || file.size > MAX_PDF_BYTES) || archivosCargados.reduce((total, file) => total + file.size, 0) > MAX_JOB_BYTES) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_PDF_TAMANO_INVALIDO', 'El ingreso supera los límites de 120 MB por archivo o 250 MB por job', 413);
  }

  let examenes: ExamenConRelaciones[];
  try {
    examenes = await buscarExamenesLote(assessmentId, docenteId);
  } catch (error) {
    await limpiarArchivosCargados(archivosCargados);
    throw error;
  }
  const seleccionado = examenes.find((exam) => exam.id === assessmentId)!;
  if (sharedFormCopies && (!seleccionado.alumno?.grupo || !seleccionado.periodoId)) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_GRUPO_FORMULARIO_REQUERIDO', 'El formulario compartido requiere un examen de referencia asociado a un grupo y periodo.', 422);
  }
  const loteIdConsolidado = seleccionado.origenGeneracion === 'lote' ? seleccionado.loteId : null;
  let artefactoReferencia: Awaited<ReturnType<typeof prisma.examenLoteArtefactoPdf.findFirst>>;
  try {
    artefactoReferencia = loteIdConsolidado
      ? await prisma.examenLoteArtefactoPdf.findFirst({ where: { docenteId, loteId: loteIdConsolidado } })
      : null;
  } catch (error) {
    await limpiarArchivosCargados(archivosCargados);
    throw error;
  }
  let nombreReferencia = path.basename(String(artefactoReferencia?.archivoNombre ?? seleccionado.rutaPdf ?? '').trim());
  let bytesReferencia: Buffer | null;
  try {
    if (archivoReferencia) {
      bytesReferencia = await fs.readFile(obtenerRutaTemporalOmr(archivoReferencia));
      nombreReferencia = path.basename(archivoReferencia.originalname || 'referencia-lote.pdf');
    } else if (loteIdConsolidado && !artefactoReferencia) {
      const paquete = await descargarPdfLoteUseCase({ docenteId, loteId: loteIdConsolidado });
      nombreReferencia = path.basename(paquete.fileName);
      bytesReferencia = paquete.buffer;
      if (sha256(bytesReferencia).toLowerCase() !== paquete.pdfSha256.toLowerCase()) {
        throw new ErrorAplicacion('OMR_REFERENCIA_HASH_INVALIDO', 'El PDF consolidado no coincide con la huella calculada para el lote', 409);
      }
    } else {
      if (!nombreReferencia) {
        throw new ErrorAplicacion('OMR_REFERENCIA_NO_DISPONIBLE', 'No existe el PDF generado de referencia para este examen/lote', 409);
      }
      bytesReferencia = await fs.readFile(resolverRutaPdfExamen(nombreReferencia)).catch(() => null);
      if (!bytesReferencia) {
        throw new ErrorAplicacion('OMR_REFERENCIA_NO_DISPONIBLE', 'No se pudo abrir el PDF generado de referencia', 409);
      }
    }
  } catch (error) {
    await limpiarArchivosCargados(archivosCargados);
    if (error instanceof ErrorAplicacion) throw error;
    throw new ErrorAplicacion('OMR_REFERENCIA_NO_DISPONIBLE', 'No se pudo recuperar y validar el PDF generado del lote', 409);
  }
  if (!bytesReferencia || !nombreReferencia) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_REFERENCIA_NO_DISPONIBLE', 'No se pudo abrir el PDF generado de referencia', 409);
  }
  const hashReferencia = sha256(bytesReferencia);
  if (artefactoReferencia?.sha256 && hashReferencia.toLowerCase() !== artefactoReferencia.sha256.toLowerCase()) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_REFERENCIA_HASH_INVALIDO', 'El PDF de referencia no coincide con el hash registrado para el lote', 409);
  }
  if (bytesReferencia.subarray(0, 5).toString('ascii') !== '%PDF-') {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_REFERENCIA_PDF_INVALIDO', 'El PDF de referencia no tiene una cabecera válida', 400);
  }
  let paginasReferencia: number;
  try {
    paginasReferencia = (await PDFDocument.load(bytesReferencia)).getPageCount();
  } catch {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_REFERENCIA_PDF_INVALIDO', 'El PDF de referencia no se pudo analizar', 400);
  }
  if (paginasReferencia < 1 || paginasReferencia > MAX_PDF_PAGES) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_REFERENCIA_PAGINAS_INVALIDAS', 'El PDF de referencia debe contener de 1 a 600 páginas', 413);
  }
  if (artefactoReferencia && paginasReferencia !== artefactoReferencia.totalPaginas) {
    await limpiarArchivosCargados(archivosCargados);
    throw new ErrorAplicacion('OMR_REFERENCIA_PAGINAS_INVALIDAS', 'El PDF generado no coincide con el conteo registrado para el lote', 409);
  }
  for (const exam of examenes) {
    const mapa = json<any>(exam.mapaOmr, null);
    if (Number(exam.omrRuntimeVersion ?? mapa?.templateVersion ?? 0) !== 4 || Number(mapa?.templateVersion ?? 0) !== 4) {
      await limpiarArchivosCargados(archivosCargados);
      throw new ErrorAplicacion('OMR_TEMPLATE_NO_COMPATIBLE', MENSAJE_PLANTILLA_OMR_NO_COMPATIBLE, 422);
    }
  }

  const jobId = idJobIngesta(docenteId, clientRequestId);
  const archivosPreparados: Array<ArchivoOrigen & { tempPath: string }> = [];
  try {
    let totalPaginas = 0;
    for (const [index, file] of files.entries()) {
      const tempPath = obtenerRutaTemporalOmr(file);
      const bytes = await fs.readFile(tempPath);
      if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new ErrorAplicacion('OMR_PDF_INVALIDO', 'Uno de los archivos no tiene una cabecera PDF válida', 400);
      const paginas = (await PDFDocument.load(bytes)).getPageCount();
      if (paginas < 1 || paginas > MAX_PDF_PAGES || totalPaginas + paginas > MAX_JOB_PAGES) {
        throw new ErrorAplicacion('OMR_PDF_PAGINAS_INVALIDAS', 'El ingreso supera 600 páginas por archivo o por job', 413);
      }
      totalPaginas += paginas;
      const nombre = path.basename(file.originalname || `captura-${index + 1}.pdf`).slice(0, 180);
      const relativePath = path.join(rootJob(jobId), 'originales', `${String(index + 1).padStart(2, '0')}-${randomUUID()}-${slug(nombre, 'captura')}.pdf`);
      archivosPreparados.push({ id: String(index + 1), nombre, relativePath, sha256: sha256(bytes), bytes: bytes.length, pages: paginas, tempPath });
    }
  } catch (error) {
    await limpiarArchivosCargados(archivosCargados);
    throw error;
  }
  const requestHash = sha256(Buffer.from(JSON.stringify({
    assessmentId: seleccionado.id,
    loteId: seleccionado.loteId ?? null,
    sharedFormCopies,
    referenceSha256: hashReferencia,
    files: archivosPreparados.map(({ nombre, sha256: digest, bytes, pages }) => ({ nombre, sha256: digest, bytes, pages }))
  }), 'utf8'));
  const existente = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (existente) {
    await limpiarArchivosCargados(archivosCargados);
    const metaExistente = json<MetadataIngesta>(existente.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
    if (metaExistente.clientRequestId !== clientRequestId || metaExistente.requestHash !== requestHash) {
      throw new ErrorAplicacion('OMR_INGESTA_IDEMPOTENCY_CONFLICT', 'clientRequestId ya fue usado con otro PDF o referencia', 409);
    }
    return res.status(200).json({ job: serializarEstado(existente) });
  }
  const metadata: MetadataIngesta = {
    version: 1,
    clientRequestId,
    requestHash,
    sharedFormCopies,
    sharedGroup: sharedFormCopies ? seleccionado.alumno?.grupo ?? null : null,
    assessmentId: seleccionado.id,
    loteId: seleccionado.loteId ?? null,
    status: 'processing',
    reference: { nombre: nombreReferencia, relativePath: path.join(rootJob(jobId), 'referencia', `${randomUUID()}-${slug(nombreReferencia, 'lote')}.pdf`), sha256: hashReferencia, pages: paginasReferencia, pagesWithQr: 0, origen: archivoReferencia ? 'aportada' : 'generada' },
    files: archivosPreparados.map(({ tempPath, ...archivo }) => {
      void tempPath;
      return archivo;
    }),
    pages: [],
    packages: [],
    errors: [],
    startedAt: new Date().toISOString()
  };
  try {
    await prisma.omrScanJob.create({
      data: {
        id: jobId,
        docenteId,
        periodoId: seleccionado.periodoId,
        plantillaId: seleccionado.plantillaId,
        estado: 'processing',
        metadata: JSON.stringify(metadata)
      }
    });
  } catch (error) {
    const ganador = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
    await limpiarArchivosCargados(archivosCargados);
    if (ganador) {
      const ganadorMetadata = json<MetadataIngesta>(ganador.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
      if (ganadorMetadata.clientRequestId === clientRequestId && ganadorMetadata.requestHash === requestHash) return res.status(200).json({ job: serializarEstado(ganador) });
      throw new ErrorAplicacion('OMR_INGESTA_IDEMPOTENCY_CONFLICT', 'clientRequestId ya fue usado con otro PDF o referencia', 409);
    }
    throw error;
  }

  try {
    const referencePath = resolverRutaIngesta(jobId, metadata.reference.relativePath);
    await fs.mkdir(path.dirname(referencePath), { recursive: true });
    await fs.writeFile(referencePath, bytesReferencia);
    for (const archivo of archivosPreparados) {
      const storedPath = resolverRutaIngesta(jobId, archivo.relativePath);
      await fs.mkdir(path.dirname(storedPath), { recursive: true });
      await fs.copyFile(archivo.tempPath, storedPath);
    }
  } catch (error) {
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { estado: 'failed', completadoEn: new Date(), metadata: JSON.stringify({ ...metadata, status: 'failed', errors: [{ fileName: 'upload', code: error instanceof ErrorAplicacion ? error.codigo : 'OMR_PDF_UPLOAD_FAILED' }] }) } });
    throw error;
  } finally {
    await limpiarArchivosCargados(archivosCargados);
  }

  await prisma.omrScanJob.update({ where: { id: jobId }, data: { totalHojas: metadata.files.reduce((total, file) => total + file.pages, 0), metadata: JSON.stringify(metadata) } });
  res.status(202).json({ job: serializarEstado({ id: jobId, estado: 'processing', totalHojas: metadata.files.reduce((total, file) => total + file.pages, 0), procesadas: 0, metadata: JSON.stringify(metadata) }) });
  iniciarProcesamientoIngesta(jobId, docenteId, examenes, metadata);
}

export async function reintentarIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const jobId = String(req.params.jobId || '');
  const job = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  const clientRequestId = String(req.body?.clientRequestId ?? '').trim();
  if (clientRequestId && metadata.lastRetryRequestId === clientRequestId) return res.status(200).json({ job: serializarEstado(job) });
  if (job.estado !== 'failed' || ingestasPdfActivas.has(jobId)) {
    throw new ErrorAplicacion('OMR_INGESTA_NO_REINTENTABLE', 'Solo se puede reintentar una ingesta fallida e inactiva', 409);
  }
  if (metadata.status !== 'failed' || !metadata.files.length || !metadata.reference.relativePath) {
    throw new ErrorAplicacion('OMR_INGESTA_NO_REINTENTABLE', 'La ingesta no conserva archivos completos para reintento', 409);
  }

  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  if (!examenes.some((exam) => exam.id === metadata.assessmentId)) throw new ErrorAplicacion('OMR_EXAMEN_FUERA_DE_LOTE', 'El examen del job ya no pertenece al docente', 409);
  for (const archivo of metadata.files) {
    const original = await fs.readFile(resolverRutaIngesta(jobId, archivo.relativePath)).catch(() => null);
    if (!original || sha256(original) !== archivo.sha256 || original.byteLength !== archivo.bytes) {
      throw new ErrorAplicacion('OMR_ORIGINAL_HASH_INVALIDO', `El original ${archivo.nombre} falta o su hash cambió`, 409);
    }
    if (original.subarray(0, 5).toString('ascii') !== '%PDF-' || (await PDFDocument.load(original)).getPageCount() !== archivo.pages) {
      throw new ErrorAplicacion('OMR_ORIGINAL_PDF_INVALIDO', `El original ${archivo.nombre} ya no coincide con la estructura registrada`, 409);
    }
  }
  const referencia = await fs.readFile(resolverRutaIngesta(jobId, metadata.reference.relativePath)).catch(() => null);
  if (!referencia || sha256(referencia) !== metadata.reference.sha256 || referencia.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new ErrorAplicacion('OMR_REFERENCIA_HASH_INVALIDO', 'El PDF de referencia falta o su hash cambió', 409);
  }
  if ((await PDFDocument.load(referencia)).getPageCount() !== metadata.reference.pages) {
    throw new ErrorAplicacion('OMR_REFERENCIA_PAGINAS_INVALIDAS', 'El PDF de referencia ya no coincide con el conteo registrado', 409);
  }

  const reintento: MetadataIngesta = {
    ...metadata,
    retryCount: (metadata.retryCount ?? 0) + 1,
    lastRetryRequestId: clientRequestId,
    status: 'processing',
    reference: { ...metadata.reference },
    // Una interrupción de proceso conserva las páginas ya persistidas. El loop
    // las omite y continúa desde la primera página que falta.
    pages: metadata.errors.some((error) => error.code === 'OMR_INGESTA_PROCESO_INTERRUMPIDO') ? metadata.pages : [],
    packages: [],
    errors: [],
    startedAt: new Date().toISOString(),
    completedAt: undefined
  };
  const claim = await prisma.omrScanJob.updateMany({
    where: { id: jobId, docenteId, estado: 'failed' },
    data: { estado: 'processing', procesadas: reintento.pages.length, iniciadoEn: new Date(), completadoEn: null, metadata: JSON.stringify(reintento) }
  });
  if (claim.count !== 1) throw new ErrorAplicacion('OMR_INGESTA_NO_REINTENTABLE', 'El estado cambió; actualiza el job antes de reintentar', 409);

  try {
    await fs.rm(resolverRutaIngesta(jobId, path.join(rootJob(jobId), 'clasificados')), { recursive: true, force: true });
    await fs.rm(resolverRutaIngesta(jobId, path.join(rootJob(jobId), 'manifest.json')), { force: true });
  } catch (error) {
    reintento.status = 'failed';
    reintento.errors.push({ fileName: 'job', code: 'OMR_DERIVADOS_NO_LIMPIADOS' });
    await prisma.omrScanJob.update({ where: { id: jobId }, data: { estado: 'failed', completadoEn: new Date(), metadata: JSON.stringify(reintento) } });
    throw error;
  }

  iniciarProcesamientoIngesta(jobId, docenteId, examenes, reintento);
  res.status(202).json({ job: serializarEstado({ ...job, estado: 'processing', procesadas: reintento.pages.length, metadata: JSON.stringify(reintento) }) });
}

async function procesarIngesta(jobId: string, docenteId: string, examenes: ExamenConRelaciones[], metadata: MetadataIngesta) {
  const examenesPorId = new Map(examenes.map((exam) => [exam.id.toUpperCase(), exam]));
  const examenesPorFolio = new Map(examenes.map((exam) => [exam.folio.toUpperCase(), exam]));
  const examenesQrFueraDelLote = new Map<string, Promise<boolean>>();
  const referenciaQr = new Map<string, Set<string>>();
  const paginaReferenciaPorExamen = new Map<string, number[]>();
  const rutaPdfReferencia = resolverRutaIngesta(jobId, metadata.reference.relativePath);
  const bytesPdfReferencia = await fs.readFile(rutaPdfReferencia);
  if (sha256(bytesPdfReferencia) !== metadata.reference.sha256) throw new Error('OMR_REFERENCE_HASH_CHANGED');
  const loteQr = construirQrEsperadosLote(examenes.map((exam) => ({
    id: exam.id,
    folio: exam.folio,
    paginas: exam.paginas,
    mapaOmr: exam.mapaOmr
  })));
  const pageMapPersistido = metadata.reference.pageMap;
  const clavesEsperadas = [...loteQr.esperados.keys()];
  const mapaPersistidoCompleto = Boolean(pageMapPersistido)
    && clavesEsperadas.length > 0
    && clavesEsperadas.every((clave) => pageMapPersistido?.[clave]?.length === 1)
    && Object.keys(pageMapPersistido ?? {}).length === clavesEsperadas.length
    && metadata.reference.pagesWithQr === clavesEsperadas.length;
  const indiceReferencia = mapaPersistidoCompleto
    ? null
    : await indexarQrPdfReferencia(bytesPdfReferencia, loteQr.referencias);
  const coincidenciaReferencia = indiceReferencia
    ? evaluarIndiceQrReferencia(indiceReferencia, loteQr.esperados)
    : { exacta: true };
  for (const exam of examenes) {
    for (const pagina of json<Array<{ numero?: unknown; qrTexto?: unknown }>>(exam.paginas, [])) {
      const raw = String(pagina?.qrTexto ?? '').trim();
      const qr = extraerResumenQrExamen(raw);
      const numero = Number(pagina?.numero);
      if (!raw || !qr || !Number.isInteger(numero) || numero < 1) continue;
      const clave = claveQrExamenPagina(qr);
      const paginasEncontradas = indiceReferencia
        ? indiceReferencia.qrsPorClave.get(clave)?.filter((item) => item.raw === raw).map((item) => item.numeroPagina) ?? []
        : mapaPersistidoCompleto ? pageMapPersistido?.[`${exam.id.toUpperCase()}:${numero}`] ?? [] : [];
      if (paginasEncontradas.length !== 1) continue;
      const key = `${exam.id.toUpperCase()}:${numero}`;
      referenciaQr.set(key, new Set([raw]));
      paginaReferenciaPorExamen.set(key, paginasEncontradas);
    }
  }
  if (indiceReferencia) {
    metadata.reference.pagesWithQr = indiceReferencia.paginasConQrFirmado;
    metadata.reference.pageMap = Object.fromEntries(paginaReferenciaPorExamen);
  }
  if (metadata.reference.origen === 'aportada' && (!loteQr.estructuraValida || !coincidenciaReferencia.exacta)) {
    throw new ErrorAplicacion('OMR_REFERENCIA_NO_COINCIDE_LOTE', 'El PDF de referencia no contiene exactamente todas las páginas QR firmadas del lote seleccionado.', 409);
  }
  let globalIndex = 0;
  const paginasPersistidas = metadata.pages.length;
  let lectorOcr: LectorPieOmr | null = null;
  let ocrDeshabilitado = false;
  try {
  for (const file of metadata.files) {
    const storedPath = resolverRutaIngesta(jobId, file.relativePath);
    const original = await fs.readFile(storedPath);
    const pagesAlreadyProcessed = Math.min(file.pages, Math.max(0, paginasPersistidas - globalIndex));
    globalIndex += pagesAlreadyProcessed;
    for (let start = pagesAlreadyProcessed + 1; start <= file.pages; start += PAGE_BLOCK_SIZE) {
      const cantidadBloque = Math.min(PAGE_BLOCK_SIZE, file.pages - start + 1);
      const raster = await rasterizarBloqueIngestaOmr(original, start, cantidadBloque);
      for (let sourcePage = start; sourcePage < start + cantidadBloque; sourcePage += 1) {
        globalIndex += 1;
        const image = raster.paginas.get(sourcePage);
        if (!image || raster.fallidas.has(sourcePage)) {
          metadata.pages.push(errorPage(globalIndex, file.id, file.nombre, sourcePage, 'OMR_PDF_RASTERIZACION_FALLIDA', 'No se pudo renderizar esta página del PDF; las demás páginas del job continúan.'));
          await prisma.omrScanJob.update({ where: { id: jobId }, data: { procesadas: globalIndex, metadata: JSON.stringify(metadata) } });
          continue;
        }
        const lecturaInicial = await leerQrEnOrientacionExacta(image.dataUrl, examenesPorId, examenesPorFolio, referenciaQr);
        let qr = lecturaInicial.qr;
        let gradosQr = lecturaInicial.grados;
        let exam = qr?.examId ? examenesPorId.get(qr.examId.toUpperCase()) : qr ? examenesPorFolio.get(qr.folio.toUpperCase()) : undefined;
        let qrRescatadoGeometria = false;
        if (!qr || qr.payloadSignatureValid !== true || !exam || exam.folio.toUpperCase() !== qr.folio.toUpperCase()) {
          const recuperacion = await recuperarQrIngestaPorGeometria({
            imagenBase64: image.dataUrl,
            examenes,
            qrsRegistrados: referenciaQr,
            analizar: analizarOmr
          });
          if (recuperacion) {
            qr = recuperacion.qr;
            exam = examenesPorId.get(recuperacion.examenId.toUpperCase());
            gradosQr = 0;
            qrRescatadoGeometria = true;
          }
        }
        if (!qr || qr.payloadSignatureValid !== true || !exam || exam.folio.toUpperCase() !== qr.folio.toUpperCase()) {
          let qrFirmadoFueraDelLote = false;
          const identidadQrEnLote = qr
            ? qr.examId
              ? examenesPorId.has(qr.examId.toUpperCase())
              : examenesPorFolio.has(qr.folio.toUpperCase())
            : false;
          if (qr?.payloadSignatureValid === true && !identidadQrEnLote) {
            const claveQrAjeno = (qr.examId ?? qr.folio).toUpperCase();
            let verificacion = examenesQrFueraDelLote.get(claveQrAjeno);
            if (!verificacion) {
              verificacion = prisma.examenGenerado.findFirst({
                where: {
                  docenteId,
                  OR: [
                    ...(qr.examId ? [{ id: qr.examId }] : []),
                    { folio: qr.folio }
                  ]
                },
                select: { id: true, folio: true }
              }).then((exam) => Boolean(exam
                && exam.folio.toUpperCase() === qr.folio.toUpperCase()
                && (!qr.examId || exam.id.toUpperCase() === qr.examId.toUpperCase())));
              examenesQrFueraDelLote.set(claveQrAjeno, verificacion);
            }
            qrFirmadoFueraDelLote = await verificacion;
          }
          const paginaPendiente = errorPage(
            globalIndex,
            file.id,
            file.nombre,
            image.numero,
            qrFirmadoFueraDelLote ? 'OMR_QR_FUERA_DEL_LOTE_SELECCIONADO' : 'OMR_QR_NO_VALIDO_O_FUERA_DE_LOTE',
            qrFirmadoFueraDelLote
              ? 'El QR firmado pertenece a un examen del docente que no forma parte del lote seleccionado.'
              : 'El QR no se validó dentro del lote seleccionado; clasificar manualmente.'
          );
          try {
            if (ocrDeshabilitado) {
              metadata.pages.push(paginaPendiente);
              await prisma.omrScanJob.update({ where: { id: jobId }, data: { procesadas: globalIndex, metadata: JSON.stringify(metadata) } });
              continue;
            }
            lectorOcr ??= await crearLectorPieOmr();
            const referenciaOcr = await limitarTiempoOcrPie(leerReferenciaPieOmr(
              image.dataUrl,
              lectorOcr,
              [...examenesPorFolio.keys()]
            ));
            const examenExacto = referenciaOcr
              ? examenesPorFolio.get(referenciaOcr.folio.toUpperCase())
              : undefined;
            const folioCercano = referenciaOcr && !examenExacto && referenciaOcr.confianza >= UMBRAL_CONFIANZA_RECUPERACION_FOLIO_OCR
              ? sugerirFolioCercanoOmr(referenciaOcr.folio, [...examenesPorFolio.keys()])
              : null;
            const examenSugerido = examenExacto ?? (folioCercano ? examenesPorFolio.get(folioCercano) : undefined);
            const mapaSugerido = examenSugerido ? json<any>(examenSugerido.mapaOmr, null) : null;
            const paginaMapaSugerida = mapaSugerido?.paginas?.find((pagina: any) =>
              Number(pagina.numeroPagina) === referenciaOcr?.numeroPagina && pagina.tipoPagina !== 'reverso-vacio'
            );
            const paginaExamenSugerida = json<any[]>(examenSugerido?.paginas, []).find((pagina) =>
              Number(pagina.numero) === referenciaOcr?.numeroPagina
            );
            if (
              referenciaOcr
              && examenSugerido
              && (examenExacto
                ? examenSugerido.folio.toUpperCase() === referenciaOcr.folio.toUpperCase()
                : examenSugerido.folio.toUpperCase() === folioCercano)
              && paginaMapaSugerida
              && paginaExamenSugerida
            ) {
              const propuesta = {
                generatedAssessmentId: examenSugerido.id,
                folio: examenSugerido.folio,
                examPage: referenciaOcr.numeroPagina,
                confidence: referenciaOcr.confianza,
                source: examenExacto
                  ? referenciaOcr.posicionesCoincidentes === 1 ? 'ocr_single_position_consensus' : 'ocr_two_position_consensus'
                  : referenciaOcr.folio.length === folioCercano?.length
                    ? 'ocr_single_character_recovery'
                    : 'ocr_partial_folio_recovery',
                matchingPositions: referenciaOcr.posicionesCoincidentes ?? 2,
                ...(!examenExacto ? { ocrFolioLeido: referenciaOcr.folio } : {})
              } as const;
              paginaPendiente.ocrSuggestion = propuesta;
              paginaPendiente.exceptions.push({
                code: 'OMR_OCR_IDENTIDAD_SUGERIDA',
                severity: 'warning',
                message: examenExacto
                  ? `El OCR coincide en el folio ${examenSugerido.folio}, página ${referenciaOcr.numeroPagina}, usando ${referenciaOcr.posicionesCoincidentes ?? 2} posiciones; no valida la identidad ni sustituye el QR firmado.`
                  : referenciaOcr.folio.length === folioCercano?.length
                    ? `El OCR leyó ${referenciaOcr.folio}; el único folio del lote a una sustitución de distancia es ${examenSugerido.folio}, página ${referenciaOcr.numeroPagina}. Es una sugerencia para revisión y no sustituye el QR firmado.`
                    : `El OCR leyó el fragmento ${referenciaOcr.folio}; es el único fragmento de al menos cinco caracteres contenido en un folio del lote (${examenSugerido.folio}), página ${referenciaOcr.numeroPagina}. Requiere revisión y no sustituye el QR firmado.`
              });
            }
          } catch (error) {
            // OCR es auxiliar: un fallo nunca invalida el job ni cambia el estado QR.
            if ((error as { code?: unknown })?.code === 'OMR_OCR_TIMEOUT') {
              ocrDeshabilitado = true;
              const lectorInterrumpido = lectorOcr;
              lectorOcr = null;
              await lectorInterrumpido?.terminate().catch(() => undefined);
              paginaPendiente.exceptions.push({
                code: 'OMR_OCR_TIMEOUT',
                severity: 'warning',
                message: 'El OCR auxiliar excedió su tiempo límite; la identidad queda para revisión manual.'
              });
            }
          }
          if (!qr || qr.payloadSignatureValid !== true || !exam || exam.folio.toUpperCase() !== qr.folio.toUpperCase()) {
            metadata.pages.push(paginaPendiente);
            await prisma.omrScanJob.update({ where: { id: jobId }, data: { procesadas: globalIndex, metadata: JSON.stringify(metadata) } });
            continue;
          }
        }
        if (qr && exam) {
          const expectedId = qr.examId ? exam.id.toUpperCase() === qr.examId.toUpperCase() : true;
          const pageSpecs = json<any[]>(exam.paginas, []);
          const expectedText = pageSpecs.find((page) => Number(page.numero) === qr.numeroPagina)?.qrTexto;
          const map = json<any>(exam.mapaOmr, null);
          const expectedMapText = map?.paginas?.find((page: any) => Number(page.numeroPagina) === qr.numeroPagina)?.qr?.texto;
          const exactReference = [expectedText, expectedMapText].filter((value) => typeof value === 'string' && value.length > 0);
          if (!expectedId || !exactReference.some((expected) => expected === qr.raw) || !referenciaQr.get(`${exam.id.toUpperCase()}:${qr.numeroPagina}`)?.has(qr.raw)) {
            metadata.pages.push(errorPage(globalIndex, file.id, file.nombre, image.numero, 'OMR_QR_NO_COINCIDE_REFERENCIA', 'El QR no coincide exactamente con el examen y página generados para el lote.'));
          } else {
            try {
              const originalImage = Buffer.from(image.dataUrl.slice(image.dataUrl.indexOf(',') + 1), 'base64');
              const imageForAnalysis = gradosQr === 0
                ? image.dataUrl
                : `data:image/png;base64,${(await sharp(originalImage).rotate(gradosQr).png().toBuffer()).toString('base64')}`;
              const payload = await analizarImagenPromesa({ docenteId, folio: qr.folio, numeroPagina: qr.numeroPagina, imagenBase64: imageForAnalysis });
              const result = payload?.resultado ?? {};
              const pageMap = map?.paginas?.find((page: any) => Number(page.numeroPagina) === qr.numeroPagina && page.tipoPagina !== 'reverso-vacio');
              const expectedQuestionNumbers = Array.isArray(pageMap?.preguntas)
                ? pageMap.preguntas.map((question: any) => Number(question.numeroPregunta)).filter((number: number) => Number.isSafeInteger(number) && number > 0)
                : [];
              const confidence = Number(result.confianzaPromedioPagina ?? 0);
              const responses: RespuestaRevisionOmr[] = Array.isArray(result.respuestasDetectadas) ? result.respuestasDetectadas.map(proyectarRespuestaParaRevisionOmr) : [];
              const autoGradingEvidence = Array.isArray(result.respuestasDetectadas)
                ? result.respuestasDetectadas.map((response: unknown) => proyectarEvidenciaRespuestaAutoCalificacionOmr(response)).filter((response: EvidenciaRespuestaAutoCalificacionOmr | null): response is EvidenciaRespuestaAutoCalificacionOmr => response !== null)
                : [];
              const motivos = Array.isArray(result.motivosRevision) ? result.motivosRevision.map(String) : [];
              const quality = Number(result.calidadPagina ?? 0);
              const ambiguousRatio = Number(result.ratioAmbiguas ?? 1);
              const coverage = expectedQuestionNumbers.length > 0 ? responses.length / expectedQuestionNumbers.length : 0;
              const pageAutoGradable = evaluarAutoCalificableOmr({
                estadoAnalisis: result.estadoAnalisis,
                calidadPagina: quality,
                confianzaPromedioPagina: confidence,
                ratioAmbiguas: ambiguousRatio,
                coberturaDeteccion: coverage,
                respuestasDetectadas: autoGradingEvidence
              }).autoCalificableOmr;
              const responseNumbers = responses.map((response) => response.numeroPregunta).sort((left, right) => left - right);
              const expectedNumbersSorted = [...expectedQuestionNumbers].sort((left, right) => left - right);
              const questionSetIsComplete = expectedQuestionNumbers.length > 0
                && new Set(expectedQuestionNumbers).size === expectedQuestionNumbers.length
                && responseNumbers.length === expectedQuestionNumbers.length
                && responseNumbers.every((number, index) => number === expectedNumbersSorted[index]);
              const accepted = result.estadoAnalisis === 'ok'
                && payload?.examenId === exam.id
                && Number(payload?.numeroPagina) === qr.numeroPagina
                && pageAutoGradable
                && questionSetIsComplete;
              const sourcePageData = /^data:[^,]*;base64,(.+)$/s.exec(image.dataUrl)?.[1];
              if (!sourcePageData) throw new Error('La página rasterizada no contiene una imagen base64 verificable.');
              const sourcePageSha256 = sha256(Buffer.from(sourcePageData, 'base64'));
              const duplicate = !metadata.sharedFormCopies && metadata.pages.some((page) => page.examId === exam.id && page.examPage === qr.numeroPagina);
              const automaticEligible = accepted && !duplicate && gradosQr === 0 && Boolean(exam.alumnoId);
              metadata.pages.push({
                sheetSerial: `${qr.folio}-P${qr.numeroPagina}-${globalIndex}`,
                pageIndex: globalIndex,
                sourceFileId: file.id,
                sourceFileName: file.nombre,
                sourcePage: image.numero,
                sourcePageSha256,
                scanStatus: accepted && !duplicate && gradosQr === 0 ? 'accepted' : 'needs_review',
                confidence: Number.isFinite(confidence) ? confidence : 0,
                autoGradable: automaticEligible,
                autoGradingEvidence,
                manualReviewRequired: !automaticEligible,
                omrAnalysis: {
                  estadoAnalisis: result.estadoAnalisis === 'ok' || result.estadoAnalisis === 'rechazado_calidad' ? result.estadoAnalisis : 'requiere_revision',
                  calidadPagina: Number.isFinite(quality) ? Math.max(0, Math.min(1, quality)) : 0,
                  confianzaPromedioPagina: Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0,
                  ratioAmbiguas: Number.isFinite(ambiguousRatio) ? Math.max(0, Math.min(1, ambiguousRatio)) : 1,
                  ...(result.templateVersionDetectada === 4 ? { templateVersionDetectada: 4 as const } : {}),
                  motivosRevision: motivos,
                  engineVersion: String(result.engineVersion ?? 'omr-cv'),
                  geomQuality: Math.max(0, Math.min(1, Number(result.geomQuality ?? 0))),
                  photoQuality: Math.max(0, Math.min(1, Number(result.photoQuality ?? 0))),
                  decisionPolicy: String(result.decisionPolicy ?? 'unknown'),
                  qrTexto: qr.raw
                },
                examId: exam.id,
                folio: exam.folio,
                examPage: qr.numeroPagina,
                identitySource: 'qr',
                identityResult: { studentId: exam.alumnoId ?? null, studentName: exam.alumno?.nombreCompleto ?? null },
                responses,
                exceptions: [
                  ...(qrRescatadoGeometria ? [{ code: 'OMR_QR_GEOMETRIA_RESCATADA', severity: 'warning' as const, message: 'La identidad se recuperó en una geometría QR registrada y coincide exactamente con el payload firmado y el PDF de referencia del lote; el OCR no intervino en la selección.' }] : []),
                  ...(duplicate ? [{ code: 'OMR_QR_DUPLICADO', severity: 'blocking' as const, message: 'La misma página del examen aparece más de una vez en el ingreso.' }] : []),
                  ...(qrRescatadoGeometria ? [{ code: 'OMR_QR_GEOMETRIA_RESCATADA', severity: 'warning' as const, message: 'La identidad se recuperó en una geometría QR registrada y coincide exactamente con el payload firmado y el PDF de referencia del lote; el OCR no intervino en la selección.' }] : []),
                  ...(gradosQr !== 0 ? [{ code: 'OMR_QR_ORIENTACION_REVISAR', severity: 'blocking' as const, message: `El QR solo coincide con el PDF de referencia al girar ${gradosQr} grados; el análisis OMR se ejecutó sobre el original y la hoja requiere revisión.` }] : []),
                  ...motivos.map((message: string) => ({ code: 'OMR_REVIEW', severity: 'warning' as const, message }))
                ]
              });
            } catch {
              metadata.pages.push(errorPage(globalIndex, file.id, file.nombre, image.numero, 'OMR_ENGINE_ERROR', 'El motor OMR no pudo analizar la página; requiere revisión.'));
            }
          }
        }
        await prisma.omrScanJob.update({ where: { id: jobId }, data: { procesadas: globalIndex, metadata: JSON.stringify(metadata) } });
      }
    }
  }
  } finally {
    await lectorOcr?.terminate().catch(() => undefined);
  }

  const formularioCompartido = metadata.sharedFormCopies
    ? examenes.find((exam) => exam.id === metadata.assessmentId)
    : undefined;
  if (formularioCompartido) {
    const mapa = json<any>(formularioCompartido.mapaOmr, null);
    const expectedPages: number[] = (Array.isArray(mapa?.paginas) ? mapa.paginas : [])
      .filter((page: any) => page.tipoPagina !== 'reverso-vacio')
      .map((page: any) => Number(page.numeroPagina))
      .filter((number: number) => Number.isInteger(number) && number > 0);
    const sharedPages = metadata.pages.filter((page) => page.examId === formularioCompartido.id);
    metadata.sharedSubmissions = segmentarCopiasFormulario(sharedPages, expectedPages, formularioCompartido.id, formularioCompartido.folio);
    for (const page of sharedPages) {
      if (!page.submissionId) {
        page.scanStatus = 'needs_review';
        page.manualReviewRequired = true;
      }
      page.identityResult = { studentId: null, studentName: null };
    }
  }
  const conteoQr = new Map<string, number>();
  for (const pagina of metadata.pages) {
    if (!pagina.examId || !pagina.examPage) continue;
    if (formularioCompartido && pagina.examId === formularioCompartido.id) continue;
    const key = `${pagina.examId}:${pagina.examPage}`;
    conteoQr.set(key, (conteoQr.get(key) ?? 0) + 1);
  }
  for (const pagina of metadata.pages) {
    if (!pagina.examId || !pagina.examPage) continue;
    if ((conteoQr.get(`${pagina.examId}:${pagina.examPage}`) ?? 0) > 1) {
      pagina.scanStatus = 'needs_review';
      pagina.manualReviewRequired = true;
      if (!pagina.exceptions.some((exception) => exception.code === 'OMR_QR_DUPLICADO')) {
        pagina.exceptions.push({ code: 'OMR_QR_DUPLICADO', severity: 'blocking', message: 'La misma página del examen aparece más de una vez en el ingreso.' });
      }
    }
  }
  const grupos = new Map<string, PaginaProcesada[]>();
  for (const page of metadata.pages) {
    if (!page.examId || !page.folio || !page.examPage) continue;
    const groupKey = formularioCompartido && page.examId === formularioCompartido.id
      ? `${page.examId}:${page.submissionId ?? `unassigned-${page.pageIndex}`}`
      : page.examId;
    const group = grupos.get(groupKey) ?? [];
    group.push(page);
    grupos.set(groupKey, group);
  }
  for (const pages of grupos.values()) {
    const examId = pages[0]?.examId;
    if (!examId) continue;
    const exam = examenesPorId.get(examId.toUpperCase());
    if (!exam) continue;
    const map = json<any>(exam.mapaOmr, null);
    const expectedPages: number[] = (Array.isArray(map?.paginas) ? map.paginas : []).filter((page: any) => page.tipoPagina !== 'reverso-vacio').map((page: any) => Number(page.numeroPagina)).filter((numero: number) => Number.isFinite(numero));
    const ordered = [...pages].sort((a, b) => Number(a.examPage) - Number(b.examPage));
    const hasAllPages = expectedPages.length > 0
      && ordered.length === expectedPages.length
      && expectedPages.every((number) => ordered.filter((page) => page.examPage === number && page.scanStatus === 'accepted' && page.autoGradable).length === 1);
    const pdf = await PDFDocument.create();
    let lastFileId = '';
    let sourceDocument: PDFDocument | null = null;
    for (const page of ordered) {
      const file = metadata.files.find((item) => item.id === page.sourceFileId);
      if (!file) continue;
      if (file.id !== lastFileId) {
        sourceDocument = await PDFDocument.load(await fs.readFile(resolverRutaIngesta(jobId, file.relativePath)));
        lastFileId = file.id;
      }
      if (sourceDocument) {
        const [copied] = await pdf.copyPages(sourceDocument, [page.sourcePage - 1]);
        if (copied) pdf.addPage(copied);
      }
    }
    if (pdf.getPageCount() === 0) continue;
    const submissionId = pages[0]?.submissionId;
    const { fileName, relativePath, student, group } = ubicacionPaquete(jobId, exam, submissionId, Boolean(submissionId));
    const rutaPaquete = resolverRutaIngesta(jobId, relativePath);
    await fs.mkdir(path.dirname(rutaPaquete), { recursive: true });
    const bytes = Buffer.from(await pdf.save());
    await fs.writeFile(rutaPaquete, bytes, { flag: 'wx' });
    metadata.packages.push({
      id: randomUUID(), examId: exam.id, ...(submissionId ? { submissionId } : {}), fileName, relativePath, sha256: sha256(bytes), pageCount: pdf.getPageCount(),
      status: hasAllPages ? 'complete' : 'needs_review', course: exam.periodo?.nombre ?? '', subject: exam.plantilla.titulo,
      partial: exam.plantilla.tipo, teacher: exam.docente.nombreCompleto, student, group, folio: exam.folio
    });
  }
  const manifest = {
    format: 'evaluapro.omr.ingesta-manifest',
    version: 1,
    jobId,
    loteId: metadata.loteId,
    sharedFormCopies: metadata.sharedFormCopies === true,
    sourceFiles: metadata.files.map(({ id, sha256: hash, bytes, pages }) => ({ id, sha256: hash, bytes, pages })),
    pages: metadata.pages.map((page) => ({
      index: page.pageIndex,
      sourceFileId: page.sourceFileId,
      sourceFileSha256: metadata.files.find((file) => file.id === page.sourceFileId)?.sha256,
      sourcePage: page.sourcePage,
      sourcePageSha256: page.sourcePageSha256,
      folioHash: page.folio ? sha256(Buffer.from(page.folio)) : undefined,
      examPage: page.examPage,
      submissionId: page.submissionId
    })),
    reference: { sha256: metadata.reference.sha256, pages: metadata.reference.pages, pagesWithQr: metadata.reference.pagesWithQr, origen: metadata.reference.origen ?? 'generada' },
    packages: metadata.packages.map(({ sha256: hash, pageCount, status, submissionId }) => ({ sha256: hash, pageCount, status, submissionId }))
  };
  await fs.writeFile(resolverRutaIngesta(jobId, path.join(rootJob(jobId), 'manifest.json')), JSON.stringify(manifest, null, 2), { flag: 'wx' });
  metadata.status = 'completed';
  metadata.completedAt = new Date().toISOString();
  await prisma.omrScanJob.update({ where: { id: jobId }, data: { estado: 'completed', procesadas: globalIndex, completadoEn: new Date(), metadata: JSON.stringify(metadata) } });
}

async function regenerarPaqueteExamen(jobId: string, exam: ExamenConRelaciones, metadata: MetadataIngesta, submissionId?: string) {
  const copiasCompartidas = metadata.sharedFormCopies === true;
  if (copiasCompartidas && !submissionId) {
    throw new ErrorAplicacion('OMR_COPIA_IDENTIDAD_AMBIGUA', 'La resolución de una copia compartida requiere su submissionId.', 409);
  }
  const examPages = metadata.pages.filter((page) => page.examId === exam.id && page.examPage && (!copiasCompartidas || page.submissionId === submissionId));
  if (examPages.length === 0) return;
  const oldPackage = metadata.packages.find((item) => item.examId === exam.id && (!copiasCompartidas || item.submissionId === submissionId));
  const pdf = await PDFDocument.create();
  const sourceDocuments = new Map<string, PDFDocument>();
  for (const page of [...examPages].sort((a, b) => Number(a.examPage) - Number(b.examPage))) {
    const source = metadata.files.find((item) => item.id === page.sourceFileId);
    if (!source) continue;
    let document = sourceDocuments.get(source.id);
    if (!document) {
      document = await PDFDocument.load(await fs.readFile(resolverRutaIngesta(jobId, source.relativePath)));
      sourceDocuments.set(source.id, document);
    }
    const [copied] = await pdf.copyPages(document, [page.sourcePage - 1]);
    if (copied) pdf.addPage(copied);
  }
  if (pdf.getPageCount() === 0) return;
  const submission = copiasCompartidas ? metadata.sharedSubmissions?.find((item) => item.submissionId === submissionId) : undefined;
  const alumnoAsignado = submission?.studentId
    ? await prisma.alumno.findFirst({ where: { id: submission.studentId, periodoId: exam.periodoId ?? undefined }, select: { id: true, nombreCompleto: true, grupo: true } })
    : null;
  const examPaquete: ExamenConRelaciones = copiasCompartidas
    ? { ...exam, alumnoId: alumnoAsignado?.id ?? null, alumno: alumnoAsignado }
    : exam;
  const { fileName, relativePath, student, group } = ubicacionPaquete(jobId, examPaquete, randomUUID(), copiasCompartidas);
  const outputPath = resolverRutaIngesta(jobId, relativePath);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  const bytes = Buffer.from(await pdf.save());
  await fs.writeFile(outputPath, bytes, { flag: 'wx' });
  const map = json<any>(exam.mapaOmr, null);
  const expectedPages: number[] = (Array.isArray(map?.paginas) ? map.paginas : [])
    .filter((page: any) => page.tipoPagina !== 'reverso-vacio')
    .map((page: any) => Number(page.numeroPagina))
    .filter((number: number) => Number.isFinite(number));
  const allAccepted = expectedPages.length > 0 && expectedPages.every((number) => examPages.some((page) => page.examPage === number && page.scanStatus === 'accepted'));
  const paquete: PaqueteClasificado = {
    id: oldPackage?.id ?? randomUUID(), examId: exam.id, ...(submissionId ? { submissionId } : {}), fileName, relativePath, sha256: sha256(bytes), pageCount: pdf.getPageCount(),
    status: allAccepted ? 'complete' : 'needs_review', course: exam.periodo?.nombre ?? '', subject: exam.plantilla.titulo,
    partial: exam.plantilla.tipo, teacher: exam.docente.nombreCompleto, student, group, folio: exam.folio
  };
  metadata.packages = [...metadata.packages.filter((item) => item.examId !== exam.id || (copiasCompartidas && item.submissionId !== submissionId)), paquete];
  const manifest = {
    format: 'evaluapro.omr.ingesta-manifest', version: 1, jobId, loteId: metadata.loteId, sharedFormCopies: metadata.sharedFormCopies === true,
    sourceFiles: metadata.files.map(({ id, sha256: hash, bytes: size, pages }) => ({ id, sha256: hash, bytes: size, pages })),
    pages: metadata.pages.map((page) => ({
      index: page.pageIndex, sourceFileId: page.sourceFileId,
      sourceFileSha256: metadata.files.find((file) => file.id === page.sourceFileId)?.sha256,
      sourcePage: page.sourcePage, folioHash: page.folio ? sha256(Buffer.from(page.folio)) : undefined,
      examPage: page.examPage,
      submissionId: page.submissionId
    })),
    reference: { sha256: metadata.reference.sha256, pages: metadata.reference.pages, pagesWithQr: metadata.reference.pagesWithQr, origen: metadata.reference.origen ?? 'generada' },
    packages: metadata.packages.map(({ sha256: hash, pageCount, status, submissionId }) => ({ sha256: hash, pageCount, status, submissionId }))
  };
  await fs.writeFile(resolverRutaIngesta(jobId, path.join(rootJob(jobId), 'manifest.json')), JSON.stringify(manifest, null, 2));
  return oldPackage?.relativePath;
}

export async function recuperarIngestasPdfOmrInterrumpidas() {
  const jobs = await prisma.omrScanJob.findMany({
    where: { estado: 'processing' },
    select: { id: true, docenteId: true, metadata: true }
  });
  let recuperados = 0;
  for (const job of jobs) {
    const metadata = json<MetadataIngesta>(job.metadata, {
      version: 1, assessmentId: '', loteId: null, status: 'failed',
      reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 },
      files: [], pages: [], packages: [], errors: [], startedAt: ''
    });
    metadata.status = 'failed';
    metadata.completedAt = new Date().toISOString();
    if (!metadata.errors.some((error) => error.code === 'OMR_INGESTA_PROCESO_INTERRUMPIDO')) {
      metadata.errors.push({ fileName: 'job', code: 'OMR_INGESTA_PROCESO_INTERRUMPIDO' });
    }
    const actualizado = await prisma.omrScanJob.updateMany({
      where: { id: job.id, docenteId: job.docenteId, estado: 'processing' },
      data: { estado: 'failed', completadoEn: new Date(metadata.completedAt), metadata: JSON.stringify(metadata) }
    });
    recuperados += actualizado.count;
  }
  const lotesConCalificacionActiva = await prisma.omrScanJob.findMany({
    where: { estado: 'completed', metadata: { contains: '"autoGrading"' } },
    select: { id: true, docenteId: true, metadata: true }
  });
  for (const job of lotesConCalificacionActiva) {
    const metadata = json<MetadataIngesta>(job.metadata, {
      version: 1, assessmentId: '', loteId: null, status: 'failed',
      reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 },
      files: [], pages: [], packages: [], errors: [], startedAt: ''
    });
    const autoGrading = metadata.autoGrading;
    if (autoGrading?.status !== 'processing') continue;
    autoGrading.status = 'partial';
    autoGrading.completedAt = new Date().toISOString();
    autoGrading.results.push({
      status: 'batch_error',
      code: 'OMR_CALIFICACION_BATCH_INTERRUPTED',
      message: 'La calificación del lote se interrumpió al cerrar la API; consulta el job y reintenta con el mismo clientRequestId.'
    });
    const actualizado = await prisma.omrScanJob.updateMany({
      where: { id: job.id, docenteId: job.docenteId, estado: 'completed', metadata: job.metadata },
      data: { metadata: JSON.stringify(metadata) }
    });
    recuperados += actualizado.count;
  }
  return recuperados;
}

export async function obtenerIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  res.json({
    job: serializarEstado(job),
    candidateExams: candidatosIngestaOmr(examenes)
  });
}

export async function listarAlumnosCopiaIngestaOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  if (!metadata.sharedFormCopies || !metadata.sharedGroup || !job.periodoId) {
    throw new ErrorAplicacion('OMR_COPIA_COMPARTIDA_NO_DISPONIBLE', 'El job no está habilitado para consultar alumnos de copias compartidas.', 409);
  }
  const candidates = await prisma.alumno.findMany({
    where: { periodoId: job.periodoId, grupo: metadata.sharedGroup, activo: true },
    select: { id: true, nombreCompleto: true, matricula: true, grupo: true },
    orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }]
  });
  return res.status(200).json({ candidates });
}

export async function asignarAlumnoCopiaIngestaOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const jobId = String(req.params.jobId || '');
  const submissionId = String(req.params.submissionId || '');
  const studentId = String(req.body?.studentId || '').trim();
  const job = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  if (job.estado !== 'completed' || !metadata.sharedFormCopies || !metadata.sharedGroup || !job.periodoId) {
    throw new ErrorAplicacion('OMR_COPIA_COMPARTIDA_NO_DISPONIBLE', 'El job no está habilitado para asignar alumnos a copias compartidas.', 409);
  }
  if (metadata.autoGrading) throw new ErrorAplicacion('OMR_ASIGNACION_CERRADA', 'La asignación de alumnos se cierra cuando comienza el proceso de calificación.', 409);
  const submission = metadata.sharedSubmissions?.find((copy) => copy.submissionId === submissionId);
  if (!submission || submission.status !== 'ready') {
    throw new ErrorAplicacion('OMR_COPIA_REQUIERE_REVISION', 'La copia debe tener todas sus páginas aceptadas antes de asignar alumno.', 409);
  }
  const student = await prisma.alumno.findFirst({
    where: { id: studentId, periodoId: job.periodoId, grupo: metadata.sharedGroup, activo: true },
    select: { id: true, nombreCompleto: true }
  });
  if (!student) throw new ErrorAplicacion('OMR_ALUMNO_FUERA_DE_GRUPO', 'El alumno no pertenece al grupo y periodo del formulario compartido.', 422);
  if (metadata.sharedSubmissions?.some((copy) => copy.submissionId !== submissionId && copy.studentId === studentId)) {
    throw new ErrorAplicacion('OMR_ALUMNO_COPIA_DUPLICADA', 'Este alumno ya fue asignado a otra copia del mismo job.', 409);
  }
  submission.studentId = student.id;
  submission.studentName = student.nombreCompleto;
  submission.assignedAt = new Date().toISOString();
  for (const page of metadata.pages) {
    if (page.submissionId === submissionId) page.identityResult = { studentId: student.id, studentName: student.nombreCompleto };
  }
  for (const paquete of metadata.packages) {
    if (paquete.submissionId === submissionId) paquete.student = student.nombreCompleto;
  }
  const updated = await prisma.omrScanJob.updateMany({ where: { id: jobId, docenteId, estado: 'completed', metadata: job.metadata }, data: { metadata: JSON.stringify(metadata) } });
  if (updated.count !== 1) throw new ErrorAplicacion('OMR_JOB_CAMBIO_CONCURRENTE', 'El job cambió durante la asignación; actualiza el estado e intenta de nuevo.', 409);
  const saved = await prisma.omrScanJob.findFirstOrThrow({ where: { id: jobId, docenteId } });
  return res.status(200).json({ job: serializarEstado(saved), submission });
}

export async function calificarIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const jobId = String(req.params.jobId ?? '').trim();
  const clientRequestId = String(req.body?.clientRequestId ?? '').trim();
  const job = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  if (job.estado !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta debe terminar antes de calificar el lote.', 409);
  const metadata = json<MetadataIngesta>(job.metadata, {
    version: 1, assessmentId: '', loteId: null, status: 'failed',
    reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 },
    files: [], pages: [], packages: [], errors: [], startedAt: ''
  });
  if (metadata.status !== 'completed' || !metadata.loteId) {
    throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'El job no contiene una ingesta completa de un lote identificable.', 409);
  }
  if (metadata.autoGrading?.clientRequestId === clientRequestId && metadata.autoGrading.status === 'completed') {
    const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
    return res.status(200).json({ autoGrading: metadata.autoGrading, job: serializarEstado(job), candidateExams: candidatosIngestaOmr(examenes) });
  }
  if (metadata.autoGrading?.status === 'processing') {
    throw new ErrorAplicacion('OMR_CALIFICACION_EN_CURSO', 'Ya hay una calificación de lote en curso; consulta el estado antes de reintentar.', 409);
  }

  let esPropietariaDeLaCalificacion = false;
  try {
    const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
    if (examenes.length === 0 || examenes.length > 100) {
      throw new ErrorAplicacion('OMR_LOTE_TAMANO_INVALIDO', 'El lote debe contener de 1 a 100 exámenes.', 422);
    }
    if (metadata.sharedFormCopies) {
      const submissions = metadata.sharedSubmissions ?? [];
      const assignedStudents = submissions.map((submission) => submission.studentId).filter((studentId): studentId is string => Boolean(studentId));
      if (submissions.length === 0 || submissions.some((submission) => submission.status !== 'ready' || !submission.studentId) || new Set(assignedStudents).size !== submissions.length) {
        throw new ErrorAplicacion('OMR_COPIAS_NO_LISTAS', 'Completa todas las copias y confirma un alumno distinto para cada una antes de calificar.', 409);
      }
    }
    const autoGrading: NonNullable<MetadataIngesta['autoGrading']> = {
      clientRequestId,
      status: 'processing',
      startedAt: new Date().toISOString(),
      results: []
    };
    metadata.autoGrading = autoGrading;
    const reclamada = await prisma.omrScanJob.updateMany({
      where: { id: jobId, docenteId, estado: 'completed', metadata: job.metadata },
      data: { metadata: JSON.stringify(metadata) }
    });
    if (reclamada.count !== 1) {
      throw new ErrorAplicacion('OMR_CALIFICACION_EN_CURSO', 'El estado del lote cambió; consulta el job antes de reintentar.', 409);
    }
    esPropietariaDeLaCalificacion = true;

    const paquetesPorExamen = new Map(metadata.packages.map((paquete) => [`${paquete.examId}:${paquete.submissionId ?? ''}`, paquete]));
    const trabajosObjetivo = metadata.sharedFormCopies
      ? (metadata.sharedSubmissions ?? []).map((submission) => {
          const target = examenes.find((candidate) => candidate.alumnoId === submission.studentId);
          const form = examenes.find((candidate) => candidate.id === submission.formExamId);
          const formSummary = form ? candidatosIngestaOmr([form])[0] : undefined;
          const targetSummary = target ? candidatosIngestaOmr([target])[0] : undefined;
          const compatible = Boolean(formSummary?.variantVerified && targetSummary?.variantVerified
            && formSummary.answerKeySnapshotVerified && targetSummary.answerKeySnapshotVerified
            && JSON.stringify([...(formSummary.variantHashes ?? [])].sort()) === JSON.stringify([...(targetSummary.variantHashes ?? [])].sort())
            && JSON.stringify([...(formSummary.answerKeyHashes ?? [])].sort()) === JSON.stringify([...(targetSummary.answerKeyHashes ?? [])].sort()));
          return {
            submission,
            exam: target && form && compatible ? { ...form, alumnoId: target.alumnoId, alumno: target.alumno, sharedTargetExamId: target.id } : null
          };
        })
      : examenes.map((exam) => ({ submission: null, exam }));
    for (const { submission, exam } of trabajosObjetivo) {
      const submissionId = submission?.submissionId;
      const resultadoBase = { examId: exam?.id ?? submission?.formExamId, submissionId, folio: exam?.folio ?? submission?.formFolio, alumnoId: exam?.alumnoId ?? submission?.studentId ?? null };
      try {
        if (!exam) throw new ErrorAplicacion('OMR_COPIA_VARIANTE_INCOMPATIBLE', 'El alumno no tiene asignación con variante y snapshot de clave compatibles con el formulario compartido.', 422);
        if (String(exam.loteId ?? '').toUpperCase() !== String(metadata.loteId).toUpperCase() || !exam.alumnoId) {
          throw new ErrorAplicacion('OMR_IDENTIDAD_EXAMEN_INVALIDA', 'El examen no coincide con el lote o no tiene alumno vinculado.', 409);
        }
        const existente = await prisma.calificacion.findFirst({
          where: {
            docenteId,
            ...(metadata.sharedFormCopies
              ? { alumnoId: exam.alumnoId!, OR: [{ examenGeneradoId: exam.id }, { examenGeneradoId: (exam as typeof exam & { sharedTargetExamId?: string }).sharedTargetExamId ?? exam.id }] }
              : { examenGeneradoId: exam.id })
          },
          orderBy: { createdAt: 'desc' }
        });
        if (existente) {
          autoGrading.results.push({ ...resultadoBase, status: 'already_graded', gradeId: existente.id });
          metadata.autoGrading = autoGrading;
          await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadata) } });
          continue;
        }

        const mapa = json<any>(exam.mapaOmr, null);
        const paginasEsperadas: number[] = (Array.isArray(mapa?.paginas) ? mapa.paginas : [])
          .filter((page: any) => page.tipoPagina !== 'reverso-vacio')
          .map((page: any) => Number(page.numeroPagina))
          .filter((number: number) => Number.isInteger(number) && number > 0)
          .sort((a: number, b: number) => a - b);
        if (submission && (!submission.studentId || !submission.studentName || submission.status !== 'ready')) {
          throw new ErrorAplicacion('OMR_COPIA_SIN_IDENTIDAD_CONFIRMADA', 'Asigna un alumno del grupo a esta copia completa antes de calificar.', 422);
        }
        const paginasAsociadas = metadata.pages.filter((page) => page.examId === exam.id && (!submissionId || page.submissionId === submissionId));
        const paginaPorNumero = new Map<number, PaginaProcesada>();
        for (const pagina of paginasAsociadas) {
          if (!pagina.examPage || paginaPorNumero.has(pagina.examPage)) {
            throw new ErrorAplicacion('OMR_PAGINAS_ASOCIACION_INVALIDA', 'Hay páginas duplicadas o sin número de página de examen.', 422);
          }
          paginaPorNumero.set(pagina.examPage, pagina);
        }
        if (
          paginasEsperadas.length === 0 ||
          paginasAsociadas.length !== paginasEsperadas.length ||
          paginasEsperadas.some((numero) => {
            const pagina = paginaPorNumero.get(numero);
            return !pagina || pagina.scanStatus !== 'accepted' || pagina.folio?.toUpperCase() !== String(exam.folio).toUpperCase() ||
              (!metadata.sharedFormCopies && pagina.identityResult?.studentId !== exam.alumnoId);
          })
        ) {
          throw new ErrorAplicacion('OMR_PAGINAS_REQUIEREN_REVISION', 'El examen tiene páginas faltantes, pendientes o con identidad conflictiva.', 422);
        }

        const paquete = paquetesPorExamen.get(`${exam.id}:${submissionId ?? ''}`);
        if (!paquete || paquete.status !== 'complete' || paquete.pageCount !== paginasEsperadas.length) {
          throw new ErrorAplicacion('OMR_PAQUETE_INCOMPLETO', 'No existe un paquete íntegro con todas las páginas aceptadas.', 422);
        }
        const pdfBytes = await fs.readFile(resolverRutaIngesta(jobId, paquete.relativePath));
        if (sha256(pdfBytes) !== paquete.sha256 || pdfBytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
          throw new ErrorAplicacion('OMR_PAQUETE_HASH_INVALIDO', 'El PDF del examen no coincide con el hash del job.', 409);
        }
        const pdf = await PDFDocument.load(pdfBytes);
        if (pdf.getPageCount() !== paginasEsperadas.length) {
          throw new ErrorAplicacion('OMR_PAQUETE_PAGINAS_INVALIDAS', 'El número de páginas del paquete no coincide con el mapa del examen.', 409);
        }

        const paginasOmr: Array<{ numeroPagina: number; imagenBase64: string }> = [];
        for (let desdePagina = 1; desdePagina <= pdf.getPageCount(); desdePagina += 8) {
          const raster = await rasterizarPdfParaPreview(pdfBytes, {
            dpi: RASTER_DPI,
            desdePagina,
            cantidadPaginas: Math.min(8, pdf.getPageCount() - desdePagina + 1)
          });
          for (const pagina of raster.paginas) {
            const numeroPagina = paginasEsperadas[pagina.numero - 1];
            if (!numeroPagina || !pagina.dataUrl) throw new ErrorAplicacion('OMR_PAQUETE_PAGINAS_INVALIDAS', 'No se pudo rasterizar una página esperada del paquete.', 409);
            paginasOmr.push({ numeroPagina, imagenBase64: pagina.dataUrl });
          }
        }
        if (paginasOmr.length !== paginasEsperadas.length) {
          throw new ErrorAplicacion('OMR_PAQUETE_PAGINAS_INVALIDAS', 'No se rasterizaron todas las páginas del paquete.', 409);
        }

        const clientRequestIdCalificacion = idempotenciaCalificacionIngesta(docenteId, `${exam.id}:${submissionId ?? ''}:${exam.alumnoId}`);
        let statusCode = 0;
        let body: any;
        const responseInterna = {
          status(code: number) { statusCode = code; return this; },
          json(payload: unknown) { body = payload; return this; }
        } as unknown as Response;
        if (!calificadorExamenOmr) {
          throw new ErrorAplicacion('OMR_CALIFICADOR_NO_CONFIGURADO', 'El host no registró el servicio de calificación para la ingesta OMR.', 500);
        }
        await calificadorExamenOmr({
          docenteId,
          params: {},
          body: {
            examenGeneradoId: exam.id,
            folio: exam.folio,
            alumnoId: exam.alumnoId,
            clientRequestId: clientRequestIdCalificacion,
            paginasOmr
          }
        } as unknown as SolicitudDocente, responseInterna);
        const grade = body?.calificacion;
        if (![200, 201].includes(statusCode) || !grade?.id) {
          throw new ErrorAplicacion('OMR_CALIFICACION_NO_CONFIRMADA', 'El servicio no devolvió una calificación identificable.', 500);
        }
        const totalEsperado = json<any>(exam.mapaVariante, null)?.ordenPreguntas?.length;
        const lectura = await prisma.calificacion.findUnique({ where: { id: String(grade.id) } });
        const lecturaCoincideConRespuesta = coincideLecturaCalificacionOmr(grade, lectura);
        const notaPersistida = Number(lectura?.calificacionExamenFinalTexto);
        if (
          !lectura || lectura.docenteId !== docenteId || lectura.examenGeneradoId !== exam.id || lectura.alumnoId !== exam.alumnoId ||
          !Number.isInteger(totalEsperado) || lectura.totalReactivos !== totalEsperado ||
          !Number.isInteger(lectura.aciertos) || lectura.aciertos < 0 || lectura.aciertos > lectura.totalReactivos ||
          !Number.isFinite(notaPersistida) || notaPersistida < 0 || notaPersistida > 5 || !lecturaCoincideConRespuesta
        ) {
          throw new ErrorAplicacion('OMR_LECTURA_CALIFICACION_DIVERGENTE', 'La lectura de vuelta no coincide con la identidad, el cálculo devuelto o los límites de la nota.', 500);
        }
        const audit = json<Record<string, unknown>>(lectura.omrAuditoria, {});
        if (audit.fuenteLecturaOmr !== 'reanalisis-local-en-servidor') {
          throw new ErrorAplicacion('OMR_LECTURA_CALIFICACION_DIVERGENTE', 'La calificación persistida no acredita el reanálisis OMR local.', 500);
        }
        autoGrading.results.push({
          ...resultadoBase,
          status: 'graded',
          gradeId: lectura.id,
          correct: lectura.aciertos,
          total: lectura.totalReactivos,
          bonusText: lectura.bonoTexto,
          gradeText: lectura.calificacionExamenFinalTexto,
          readBackVerified: true
        });
      } catch (error) {
        autoGrading.results.push({
          ...resultadoBase,
          status: 'requires_review',
          code: error instanceof ErrorAplicacion ? error.codigo : 'OMR_AUTO_GRADE_FAILED',
          message: error instanceof ErrorAplicacion ? error.message : 'No se pudo completar la calificación automática.'
        });
      }
      metadata.autoGrading = autoGrading;
      await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadata) } });
    }

    autoGrading.status = autoGrading.results.some((result) => result.status === 'requires_review') ? 'partial' : 'completed';
    autoGrading.completedAt = new Date().toISOString();
    metadata.autoGrading = autoGrading;
    const actualizado = await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadata) } });
    return res.status(200).json({ autoGrading: metadata.autoGrading, job: serializarEstado(actualizado), candidateExams: candidatosIngestaOmr(examenes) });
  } catch (error) {
    const actual = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
    if (actual && esPropietariaDeLaCalificacion) {
      const metadataActual = json<MetadataIngesta>(actual.metadata, metadata);
      if (metadataActual.autoGrading?.clientRequestId === clientRequestId && metadataActual.autoGrading.status === 'processing') {
        metadataActual.autoGrading.status = 'partial';
        metadataActual.autoGrading.completedAt = new Date().toISOString();
        metadataActual.autoGrading.results.push({
          status: 'batch_error',
          code: error instanceof ErrorAplicacion ? error.codigo : 'OMR_AUTO_GRADE_FAILED',
          message: error instanceof ErrorAplicacion ? error.message : 'No se pudo completar la calificación automática del lote.'
        });
        await prisma.omrScanJob.update({ where: { id: jobId }, data: { metadata: JSON.stringify(metadataActual) } }).catch(() => undefined);
      }
    }
    throw error;
  }
}

export async function previsualizarCalificacionIngestaOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const jobId = String(req.params.jobId ?? '').trim();
  const job = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  if (job.estado !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta debe terminar antes de previsualizar la calificación.', 409);

  const metadata = json<MetadataIngesta>(job.metadata, {
    version: 1, assessmentId: '', loteId: null, status: 'failed',
    reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 },
    files: [], pages: [], packages: [], errors: [], startedAt: ''
  });
  if (metadata.status !== 'completed' || !metadata.loteId) {
    throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'El job no contiene una ingesta completa de un lote identificable.', 409);
  }
  if (metadata.sharedFormCopies) {
    const submissions = metadata.sharedSubmissions ?? [];
    const assignedStudents = submissions.map((submission) => submission.studentId).filter((studentId): studentId is string => Boolean(studentId));
    if (submissions.length === 0 || submissions.some((submission) => submission.status !== 'ready' || !submission.studentId) || new Set(assignedStudents).size !== submissions.length) {
      throw new ErrorAplicacion('OMR_COPIAS_NO_LISTAS', 'Completa todas las copias y confirma un alumno distinto para cada una antes de previsualizar la calificación.', 409);
    }
  }

  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  if (examenes.length === 0 || examenes.length > 100) {
    throw new ErrorAplicacion('OMR_LOTE_TAMANO_INVALIDO', 'El lote debe contener de 1 a 100 exámenes.', 422);
  }
  const attempts: Array<Record<string, unknown>> = [];
  const trabajos = metadata.sharedFormCopies
    ? (metadata.sharedSubmissions ?? []).map((submission) => {
        const target = examenes.find((candidate) => candidate.alumnoId === submission.studentId);
        const form = examenes.find((candidate) => candidate.id === submission.formExamId);
        const formSummary = form ? candidatosIngestaOmr([form])[0] : undefined;
        const targetSummary = target ? candidatosIngestaOmr([target])[0] : undefined;
        const compatible = Boolean(formSummary?.variantVerified && targetSummary?.variantVerified
          && formSummary.answerKeySnapshotVerified && targetSummary.answerKeySnapshotVerified
          && JSON.stringify([...(formSummary.variantHashes ?? [])].sort()) === JSON.stringify([...(targetSummary.variantHashes ?? [])].sort())
          && JSON.stringify([...(formSummary.answerKeyHashes ?? [])].sort()) === JSON.stringify([...(targetSummary.answerKeyHashes ?? [])].sort()));
        return { submission, form, target, exam: target && form && compatible ? { ...form, alumnoId: target.alumnoId } : null };
      })
    : examenes.map((exam) => ({ submission: null, form: exam, target: exam, exam }));

  for (const trabajo of trabajos) {
    const { submission, form, target, exam } = trabajo;
    const examId = target?.id ?? submission?.formExamId;
    const submissionId = submission?.submissionId;
    if (!exam || !form || !target || String(form.loteId ?? '').toUpperCase() !== String(metadata.loteId).toUpperCase()) {
      attempts.push({ examId, submissionId, status: 'requires_review', reasonCodes: ['OMR_COPIA_VARIANTE_INCOMPATIBLE'] });
      continue;
    }
    const paginasAsociadas = metadata.pages
      .filter((page) => page.examId === form.id && (!submissionId || page.submissionId === submissionId))
    const pages = paginasAsociadas.map((page) => ({
        examPage: page.examPage,
        scanStatus: page.scanStatus,
        autoGradable: page.autoGradable,
        manualReviewRequired: page.manualReviewRequired,
        responses: page.responses,
        omrAnalysis: page.omrAnalysis,
        autoGradingEvidence: page.autoGradingEvidence
      }));
    let resultado: ResultadoAutoCalificacionOmr;
    try {
      const paginasOmr = await rasterizarPaginasFuenteParaReanalisis(jobId, metadata, paginasAsociadas);
      resultado = await calificarGrupoIngestaOmr({ docenteId, exam, pages, paginasOmr, soloPreview: true });
    } catch (error) {
      resultado = {
        status: 'needs_review',
        reasonCodes: [error instanceof ErrorAplicacion ? error.codigo : 'OMR_CAPTURA_ORIGINAL_NO_DISPONIBLE']
      };
    }
    attempts.push({
      examId,
      submissionId,
      folio: target.folio,
      alumnoId: target.alumnoId,
      status: resultado.status === 'preview' ? 'preview' : 'requires_review',
      ...(resultado.preview ? { preview: resultado.preview } : {}),
      ...(resultado.reasonCodes ? { reasonCodes: resultado.reasonCodes } : {}),
      ...(resultado.aciertos !== undefined ? { correct: resultado.aciertos } : {}),
      ...(resultado.totalReactivos !== undefined ? { total: resultado.totalReactivos } : {}),
      ...(resultado.calificacionExamen !== undefined ? { gradeText: resultado.calificacionExamen } : {})
    });
  }

  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).json({ jobId, loteId: metadata.loteId, attempts });
}

async function rasterizarPaginasFuenteParaReanalisis(
  jobId: string,
  metadata: MetadataIngesta,
  paginas: PaginaProcesada[]
): Promise<Array<{ numeroPagina: number; imagenBase64: string }>> {
  const archivosPorId = new Map(metadata.files.map((file) => [file.id, file]));
  const bytesPorArchivo = new Map<string, Buffer>();
  const paginasPorArchivo = new Map<string, Array<{ numeroPagina: number; numeroFuente: number }>>();

  for (const pagina of paginas) {
    const numeroPagina = Number(pagina.examPage);
    const numeroFuente = Number(pagina.sourcePage);
    if (!Number.isInteger(numeroPagina) || numeroPagina < 1 || !Number.isInteger(numeroFuente) || numeroFuente < 1) {
      throw new ErrorAplicacion('OMR_ASOCIACION_FUENTE_INVALIDA', 'La página no tiene una asociación válida con el documento original.', 422);
    }
    const archivo = archivosPorId.get(pagina.sourceFileId);
    if (!archivo) throw new ErrorAplicacion('OMR_ORIGINAL_NO_ENCONTRADO', 'El PDF original de una página del examen ya no está disponible.', 404);
    let bytes = bytesPorArchivo.get(archivo.id);
    if (!bytes) {
      bytes = await fs.readFile(resolverRutaIngesta(jobId, archivo.relativePath));
      if (sha256(bytes) !== archivo.sha256) {
        throw new ErrorAplicacion('OMR_ORIGINAL_HASH_INVALIDO', 'El PDF original no coincide con el hash registrado en el job.', 409);
      }
      bytesPorArchivo.set(archivo.id, bytes);
    }
    const grupo = paginasPorArchivo.get(archivo.id) ?? [];
    grupo.push({ numeroPagina, numeroFuente });
    paginasPorArchivo.set(archivo.id, grupo);
  }

  const imagenesPorFuente = new Map<string, string>();
  for (const [archivoId, paginasArchivo] of paginasPorArchivo) {
    const bytes = bytesPorArchivo.get(archivoId)!;
    const numerosFuente = [...new Set(paginasArchivo.map((pagina) => pagina.numeroFuente))].sort((left, right) => left - right);
    for (let indice = 0; indice < numerosFuente.length;) {
      let fin = indice + 1;
      while (fin < numerosFuente.length && fin - indice < PAGE_BLOCK_SIZE && numerosFuente[fin] === numerosFuente[fin - 1]! + 1) fin += 1;
      const bloque = numerosFuente.slice(indice, fin);
      const raster = await rasterizarBloqueIngestaOmr(bytes, bloque[0]!, bloque.length);
      for (const numeroFuente of bloque) {
        const imagen = raster.paginas.get(numeroFuente);
        if (!imagen?.dataUrl || raster.fallidas.has(numeroFuente)) {
          throw new ErrorAplicacion('OMR_PAGINA_ORIGINAL_NO_DISPONIBLE', 'No se pudo renderizar una página fuente para volver a leerla.', 409);
        }
        imagenesPorFuente.set(`${archivoId}:${numeroFuente}`, imagen.dataUrl);
      }
      indice = fin;
    }
  }

  return paginas.map((pagina) => {
    const archivoId = pagina.sourceFileId;
    const numeroPagina = Number(pagina.examPage);
    const numeroFuente = Number(pagina.sourcePage);
    const imagenBase64 = imagenesPorFuente.get(`${archivoId}:${numeroFuente}`);
    if (!imagenBase64) throw new ErrorAplicacion('OMR_PAGINA_ORIGINAL_NO_DISPONIBLE', 'No se pudo recuperar una página fuente para volver a leerla.', 409);
    return { numeroPagina, imagenBase64 };
  });
}

export async function recuperarIngestaPdfOmrPorClave(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const clientRequestId = String(req.params.clientRequestId ?? '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientRequestId)) {
    throw new ErrorAplicacion('OMR_REQUEST_ID_INVALIDO', 'clientRequestId debe ser UUID', 400);
  }
  const jobId = idJobIngesta(docenteId, clientRequestId);
  const job = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'No existe una ingesta para este clientRequestId', 404);
  req.params.jobId = job.id;
  return obtenerIngestaPdfOmr(req, res);
}

export async function resolverPaginaIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  if (job.estado !== 'completed' || metadata.status !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta debe terminar antes de resolver páginas', 409);
  const sourcePageIndex = Number(req.params.pageIndex);
  const page = metadata.pages.find((item) => item.pageIndex === sourcePageIndex);
  if (!page || page.scanStatus !== 'needs_review') throw new ErrorAplicacion('OMR_PAGINA_NO_RESOLUBLE', 'La página no existe o no requiere revisión', 409);
  const generatedAssessmentId = String(req.body?.generatedAssessmentId ?? '').trim();
  const examPage = Number(req.body?.examPage);
  const resolutionReason = String(req.body?.resolutionReason ?? '').trim();
  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  const exam = examenes.find((item) => item.id === (page.examId ?? generatedAssessmentId));
  if (!exam) throw new ErrorAplicacion('OMR_EXAMEN_FUERA_DE_LOTE', 'El examen seleccionado no pertenece al lote de esta ingesta', 422);
  const paginaFinal = page.examPage ?? examPage;
  if (!page.examId && (!generatedAssessmentId || !Number.isInteger(examPage))) throw new ErrorAplicacion('OMR_CLASIFICACION_INCOMPLETA', 'Selecciona el examen y la página generados', 400);
  const examMap = json<any>(exam.mapaOmr, null);
  const expectedPage = examMap?.paginas?.find((item: any) => Number(item.numeroPagina) === paginaFinal && item.tipoPagina !== 'reverso-vacio');
  if (!expectedPage) throw new ErrorAplicacion('OMR_PAGINA_EXAMEN_INVALIDA', 'La página seleccionada no pertenece al examen generado', 422);
  const questionNumbers = Array.isArray(expectedPage.preguntas)
    ? expectedPage.preguntas.map((question: any) => Number(question.numeroPregunta)).filter((value: number) => Number.isInteger(value) && value > 0)
    : [];
  if (!questionNumbers.length || new Set(questionNumbers).size !== questionNumbers.length) {
    throw new ErrorAplicacion('OMR_MAPA_PREGUNTAS_INVALIDO', 'El mapa de la página no contiene reactivos únicos para revisar', 409);
  }
  const respuestasManuales = Array.isArray(req.body?.finalResponses) ? req.body.finalResponses as Array<{
    numeroPregunta: number;
    opcion: string | null;
    tipoMarcaManual: 'valid' | 'blank' | 'double' | 'smudge';
    selectedOptions: Array<'A' | 'B' | 'C' | 'D' | 'E'>;
  }> : null;
  if (respuestasManuales) {
    const numerosManuales = respuestasManuales.map((answer) => answer.numeroPregunta);
    if (new Set(numerosManuales).size !== numerosManuales.length || questionNumbers.length !== numerosManuales.length || questionNumbers.some((number: number) => !numerosManuales.includes(number))) {
      throw new ErrorAplicacion('OMR_REVISION_PREGUNTAS_INCOMPLETA', 'La revisión debe incluir exactamente una etiqueta para cada reactivo de la página generada', 422);
    }
  }
  if (metadata.sharedFormCopies && !page.submissionId) throw new ErrorAplicacion('OMR_COPIA_IDENTIDAD_AMBIGUA', 'La página no tiene una copia compartida identificable para resolver.', 409);
  if (metadata.pages.some((item) => item.pageIndex !== sourcePageIndex && item.examId === exam.id && item.examPage === paginaFinal
    && (!metadata.sharedFormCopies || item.submissionId === page.submissionId))) {
    throw new ErrorAplicacion('OMR_PAGINA_DUPLICADA', 'Esa página del examen ya está asociada dentro de esta copia.', 409);
  }
  if (!resolutionReason) throw new ErrorAplicacion('OMR_MOTIVO_REQUERIDO', 'Indica el motivo de la resolución manual', 400);
  const file = metadata.files.find((item) => item.id === page.sourceFileId);
  if (!file) throw new ErrorAplicacion('OMR_ORIGINAL_NO_ENCONTRADO', 'El PDF original no está disponible', 404);
  const original = await fs.readFile(resolverRutaIngesta(job.id, file.relativePath));
  if (sha256(original) !== file.sha256) throw new ErrorAplicacion('OMR_ORIGINAL_HASH_INVALIDO', 'El PDF original no coincide con el hash registrado', 409);
  const raster = await rasterizarPdfParaPreview(original, { dpi: RASTER_DPI, desdePagina: page.sourcePage, cantidadPaginas: 1 });
  const image = raster.paginas[0];
  if (!image) throw new ErrorAplicacion('OMR_PAGINA_ORIGINAL_NO_DISPONIBLE', 'No se pudo rasterizar la página original', 409);
  const payload = await analizarImagenPromesa({ docenteId, folio: exam.folio, numeroPagina: paginaFinal, imagenBase64: image.dataUrl });
  const result = payload?.resultado ?? {};
  const identidadYaClasificada = Boolean(page.examId);
  page.examId = exam.id;
  page.folio = exam.folio;
  page.examPage = paginaFinal;
  page.identitySource = page.identitySource ?? (identidadYaClasificada ? 'qr' : 'manual');
  page.resolutionReason = resolutionReason;
  const submission = metadata.sharedFormCopies ? metadata.sharedSubmissions?.find((item) => item.submissionId === page.submissionId) : undefined;
  page.identityResult = metadata.sharedFormCopies
    ? { studentId: submission?.studentId ?? null, studentName: submission?.studentName ?? null }
    : { studentId: exam.alumnoId ?? null, studentName: exam.alumno?.nombreCompleto ?? null };
  const respuestasDetectadasRaw: RespuestaRevisionOmr[] = Array.isArray(result.respuestasDetectadas) ? result.respuestasDetectadas.map(proyectarRespuestaParaRevisionOmr) : [];
  const respuestasPorNumero = new Map(respuestasDetectadasRaw.map((answer) => [answer.numeroPregunta, answer]));
  const respuestasDetectadas = expectedPage.preguntas.map((question: any) => respuestasPorNumero.get(Number(question.numeroPregunta))
    ?? proyectarRespuestaParaRevisionOmr({ numeroPregunta: Number(question.numeroPregunta), opcion: null }));
  page.responses = respuestasManuales
    ? respuestasManuales.map((answer) => {
        const detectada = page.responses.find((respuesta) => respuesta.numeroPregunta === answer.numeroPregunta);
        return {
          ...(detectada ?? proyectarRespuestaParaRevisionOmr({ numeroPregunta: answer.numeroPregunta, opcion: null })),
          opcion: answer.opcion,
          ...(answer.tipoMarcaManual ? { tipoMarcaManual: answer.tipoMarcaManual } : {}),
          ...(answer.selectedOptions ? { selectedOptions: answer.selectedOptions } : {}),
          opcionDetectada: detectada?.opcionDetectada ?? detectada?.opcion ?? null,
          estadoRespuesta: 'manual_review'
        };
      })
    : page.responses.length ? page.responses : respuestasDetectadas;
  if (Array.isArray(respuestasManuales) && req.body?.confirmOriginalVisualReview === true && req.body?.confirmBlindOmrReview === true) {
    page.humanReview = {
      method: 'visual_original_capture',
      reviewerIdHash: createHmac('sha256', configuracion.jwtSecreto).update(docenteId).digest('hex'),
      reviewedAt: new Date().toISOString(),
      reviewerAttested: true,
      independentOfOmr: true,
      omrPredictionsHidden: true
    };
  } else {
    delete page.humanReview;
  }
  page.confidence = Number(result.confianzaPromedioPagina ?? 0);
  page.scanStatus = 'needs_review';
  page.manualReviewRequired = true;
  page.exceptions = [{ code: page.identitySource === 'manual' ? 'OMR_IDENTIDAD_RESUELTA_MANUALMENTE' : 'OMR_RESPUESTAS_REVISADAS_MANUALMENTE', severity: 'warning', message: resolutionReason }];
  const oldPackagePath = await regenerarPaqueteExamen(job.id, exam, metadata, page.submissionId);
  await prisma.omrScanJob.update({ where: { id: job.id }, data: { metadata: JSON.stringify(metadata) } });
  if (oldPackagePath) {
    const prior = resolverRutaIngesta(job.id, oldPackagePath);
    await fs.rm(prior, { force: true }).catch(() => undefined);
  }
  const actualizado = await prisma.omrScanJob.findUniqueOrThrow({ where: { id: job.id } });
  res.json({ job: serializarEstado(actualizado) });
}

/** Guarda verdad terreno ciega sin mutar el resultado OMR ni el paquete del examen. */
export async function registrarVerdadTerrenoPaginaOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const jobId = String(req.params.jobId ?? '').trim();
  const pageIndex = Number(req.params.pageIndex);
  const job = await prisma.omrScanJob.findFirst({ where: { id: jobId, docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  if (job.estado !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta debe terminar antes de etiquetar páginas.', 409);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  if (metadata.status !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta no está completa.', 409);
  const page = metadata.pages.find((item) => item.pageIndex === pageIndex);
  if (!page || page.scanStatus === 'rejected' || !page.examId || !page.examPage || !page.folio || !page.identitySource) {
    throw new ErrorAplicacion('OMR_PAGINA_IDENTIDAD_NO_VERIFICADA', 'La verdad terreno requiere una página no rechazada, con examen y página exactos ya asociados.', 409);
  }
  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  const exam = examenes.find((item) => item.id === page.examId);
  if (!exam || String(exam.folio).toUpperCase() !== String(page.folio).toUpperCase()) {
    throw new ErrorAplicacion('OMR_IDENTIDAD_EXAMEN_INVALIDA', 'El examen asociado no coincide con el folio registrado.', 409);
  }
  const mapa = json<any>(exam.mapaOmr, null);
  const mapaPagina = mapa?.paginas?.find((item: any) => Number(item.numeroPagina) === page.examPage && item.tipoPagina !== 'reverso-vacio');
  const questionNumbers = Array.isArray(mapaPagina?.preguntas)
    ? mapaPagina.preguntas.map((item: any) => Number(item.numeroPregunta)).filter((value: number) => Number.isInteger(value) && value > 0)
    : [];
  const responses = req.body?.finalResponses as Array<{ numeroPregunta: number; opcion: 'A' | 'B' | 'C' | 'D' | 'E' | null; tipoMarcaManual: 'valid' | 'blank' | 'double' | 'smudge'; selectedOptions: Array<'A' | 'B' | 'C' | 'D' | 'E'> }>;
  const bonusVisible = req.body?.bonusVisible;
  if ((page.examPage === 1 && typeof bonusVisible !== 'boolean') || (page.examPage !== 1 && bonusVisible !== undefined)) {
    throw new ErrorAplicacion('OMR_VERDAD_BONO_INCOMPLETA', 'La revisión ciega debe registrar si aparece +0.25 en el área de calificación de la primera página.', 422);
  }
  const respuestasCanonicas = [...responses].sort((left, right) => left.numeroPregunta - right.numeroPregunta);
  if (!questionNumbers.length || new Set(questionNumbers).size !== questionNumbers.length
    || responses.length !== questionNumbers.length
    || new Set(responses.map((answer) => answer.numeroPregunta)).size !== responses.length
    || questionNumbers.some((number: number) => !responses.some((answer) => answer.numeroPregunta === number))) {
    throw new ErrorAplicacion('OMR_VERDAD_TERRENO_INCOMPLETA', 'La etiqueta debe incluir exactamente una observación manual por reactivo de la página.', 422);
  }
  if (page.groundTruthReview) {
    const existentes = page.groundTruthReview.responses.map(({ numeroPregunta, opcion, tipoMarcaManual, selectedOptions }) => ({ numeroPregunta, opcion, tipoMarcaManual, selectedOptions }))
      .sort((left, right) => left.numeroPregunta - right.numeroPregunta);
    if (JSON.stringify(existentes) === JSON.stringify(respuestasCanonicas) && page.groundTruthReview.bonusVisible === bonusVisible) return res.status(200).json({ job: serializarEstado(job), repeated: true });
    throw new ErrorAplicacion('OMR_VERDAD_TERRENO_INMUTABLE', 'La etiqueta ciega ya está registrada y el nuevo payload difiere; usa una nueva ingesta para conservar la trazabilidad.', 409);
  }
  const source = metadata.files.find((item) => item.id === page.sourceFileId);
  if (!source) throw new ErrorAplicacion('OMR_ORIGINAL_NO_ENCONTRADO', 'El PDF original no está disponible.', 404);
  const original = await fs.readFile(resolverRutaIngesta(job.id, source.relativePath));
  if (sha256(original) !== source.sha256) throw new ErrorAplicacion('OMR_ORIGINAL_HASH_INVALIDO', 'El PDF original no coincide con el hash registrado.', 409);
  const reviewedAt = new Date().toISOString();
  const humanReview = {
    method: 'visual_original_capture' as const,
    reviewerIdHash: createHmac('sha256', configuracion.jwtSecreto).update(docenteId).digest('hex'),
    reviewedAt,
    reviewerAttested: true as const,
    independentOfOmr: true as const,
    omrPredictionsHidden: true as const
  };
  page.groundTruthReview = {
    humanReview,
    ...(page.examPage === 1 ? { bonusVisible: bonusVisible as boolean } : {}),
    responses: respuestasCanonicas.map((answer) => ({ ...answer, estadoRespuesta: 'manual_review' as const }))
  };
  const updated = await prisma.omrScanJob.updateMany({
    where: { id: jobId, docenteId, estado: 'completed', metadata: job.metadata },
    data: { metadata: JSON.stringify(metadata) }
  });
  if (updated.count !== 1) throw new ErrorAplicacion('OMR_INGESTA_CAMBIO_CONCURRENTE', 'El job cambió durante el etiquetado; vuelve a cargarlo antes de continuar.', 409);
  const actualizado = { ...job, metadata: JSON.stringify(metadata) };
  res.status(200).json({ job: serializarEstado(actualizado) });
}

export async function descargarOriginalIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  const file = metadata.files.find((item) => item.id === String(req.params.fileId || ''));
  if (!file) throw new ErrorAplicacion('OMR_ORIGINAL_NO_ENCONTRADO', 'PDF original no encontrado', 404);
  const bytes = await fs.readFile(resolverRutaIngesta(job.id, file.relativePath)).catch(() => null);
  if (!bytes || sha256(bytes) !== file.sha256) throw new ErrorAplicacion('OMR_ORIGINAL_NO_DISPONIBLE', 'El PDF original no está disponible o su hash cambió', 404);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${file.nombre.replace(/[\r\n"\\]/g, '_')}"`);
  res.send(bytes);
}

export async function previsualizarPaginaIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  if (job.estado !== 'completed' && job.estado !== 'failed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La página solo se puede previsualizar cuando el job terminó o falló.', 409);

  const pageIndex = Number(req.params.pageIndex);
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 1) throw new ErrorAplicacion('OMR_PAGINA_INVALIDA', 'El índice de página debe ser un entero positivo', 400);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  if (metadata.status !== job.estado) throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'El estado de la ingesta no coincide con el estado persistido del job.', 409);
  const page = metadata.pages.find((item) => item.pageIndex === pageIndex);
  if (!page) throw new ErrorAplicacion('OMR_PAGINA_NO_ENCONTRADA', 'La página no existe en esta ingesta', 404);
  const file = metadata.files.find((item) => item.id === page.sourceFileId);
  if (!file) throw new ErrorAplicacion('OMR_ORIGINAL_NO_ENCONTRADO', 'El PDF original no está disponible', 404);
  const bytes = await fs.readFile(resolverRutaIngesta(job.id, file.relativePath)).catch(() => null);
  if (!bytes || sha256(bytes) !== file.sha256) throw new ErrorAplicacion('OMR_ORIGINAL_NO_DISPONIBLE', 'El PDF original no está disponible o su hash cambió', 404);
  const raster = await rasterizarPdfParaPreview(bytes, { dpi: RASTER_DPI, desdePagina: page.sourcePage, cantidadPaginas: 1 });
  const image = raster.paginas[0];
  if (!image) throw new ErrorAplicacion('OMR_PAGINA_ORIGINAL_NO_DISPONIBLE', 'No se pudo rasterizar la página original', 409);
  const contenido = Buffer.from(image.dataUrl.slice('data:image/png;base64,'.length), 'base64');
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Length', String(contenido.byteLength));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(contenido);
}

export async function previsualizarReferenciaIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  if (job.estado !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta debe terminar antes de previsualizar páginas', 409);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  const pageIndex = Number(req.params.pageIndex);
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 1) throw new ErrorAplicacion('OMR_PAGINA_INVALIDA', 'El índice de página debe ser un entero positivo', 400);
  const page = metadata.pages.find((item) => item.pageIndex === pageIndex);
  if (!page) throw new ErrorAplicacion('OMR_PAGINA_NO_ENCONTRADA', 'La página no existe en esta ingesta', 404);
  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  const requestedExamId = String(req.query.generatedAssessmentId ?? '').trim();
  const requestedExamPage = String(req.query.examPage ?? '').trim();
  if (Boolean(requestedExamId) !== Boolean(requestedExamPage)) throw new ErrorAplicacion('OMR_CLASIFICACION_INCOMPLETA', 'generatedAssessmentId y examPage deben enviarse juntos', 400);
  if (page.examId && requestedExamId && page.examId !== requestedExamId) throw new ErrorAplicacion('OMR_DESTINO_REFERENCIA_CONFLICTIVO', 'El examen solicitado no coincide con el examen ya vinculado a esta página', 422);
  if (page.examPage && requestedExamPage && page.examPage !== Number(requestedExamPage)) throw new ErrorAplicacion('OMR_DESTINO_REFERENCIA_CONFLICTIVO', 'La página solicitada no coincide con la página ya vinculada', 422);
  const examId = page.examId ?? requestedExamId;
  const examPage = page.examPage ?? Number(requestedExamPage);
  if (!examId || (!requestedExamPage && !page.examPage)) throw new ErrorAplicacion('OMR_CLASIFICACION_INCOMPLETA', 'Selecciona examen y página válidos del lote', 400);
  const exam = examenes.find((item) => item.id === examId);
  if (!exam) throw new ErrorAplicacion('OMR_EXAMEN_FUERA_DE_LOTE', 'El examen seleccionado no pertenece al lote de esta ingesta', 422);
  if (!Number.isSafeInteger(examPage) || examPage < 1) throw new ErrorAplicacion('OMR_PAGINA_INVALIDA', 'La página del examen debe ser un entero positivo', 400);
  const expectedPage = json<any>(exam.mapaOmr, null)?.paginas?.find((item: any) => Number(item.numeroPagina) === examPage && item.tipoPagina !== 'reverso-vacio');
  if (!expectedPage) throw new ErrorAplicacion('OMR_PAGINA_EXAMEN_INVALIDA', 'La página seleccionada no pertenece al examen generado', 422);
  const key = `${exam.id.toUpperCase()}:${examPage}`;
  let referencePage = metadata.reference.pageMap?.[key];
  if (!referencePage) {
    const expectedQr = [
      json<any[]>(exam.paginas, []).find((item) => Number(item.numero) === examPage)?.qrTexto,
      json<any>(exam.mapaOmr, null)?.paginas?.find((item: any) => Number(item.numeroPagina) === examPage)?.qr?.texto
    ].filter((value): value is string => typeof value === 'string' && value.length > 0);
    const bytesReference = await fs.readFile(resolverRutaIngesta(job.id, metadata.reference.relativePath)).catch(() => null);
    if (!bytesReference || sha256(bytesReference) !== metadata.reference.sha256) throw new ErrorAplicacion('OMR_REFERENCE_NO_DISPONIBLE', 'El PDF de referencia no está disponible o su hash cambió', 404);
    const candidatas: number[] = [];
    for (let start = 1; start <= metadata.reference.pages; start += PAGE_BLOCK_SIZE) {
      const cantidad = Math.min(PAGE_BLOCK_SIZE, metadata.reference.pages - start + 1);
      const raster = await rasterizarBloqueIngestaOmr(bytesReference, start, cantidad);
      for (const numero of Array.from({ length: cantidad }, (_, index) => start + index)) {
        const image = raster.paginas.get(numero);
        if (!image || raster.fallidas.has(numero)) continue;
        let texto: string | undefined;
        try { texto = await leerQrDesdeImagen(image.dataUrl); } catch { texto = undefined; }
        const qr = extraerResumenQrExamen(texto);
        const qrPerteneceAlExamen = qr?.examId
          ? qr.examId.toUpperCase() === exam.id.toUpperCase()
          : qr?.folio.toUpperCase() === exam.folio.toUpperCase();
        if (qr?.payloadSignatureValid === true && qrPerteneceAlExamen && qr.numeroPagina === examPage && expectedQr.includes(qr.raw)) {
          candidatas.push(image.numero);
        }
      }
    }
    referencePage = candidatas;
  }
  if (!referencePage?.length) throw new ErrorAplicacion('OMR_PAGINA_REFERENCIA_NO_ENCONTRADA', 'No se encontró una página equivalente y validada en el PDF de referencia', 404);
  if (referencePage.length !== 1) throw new ErrorAplicacion('OMR_PAGINA_REFERENCIA_AMBIGUA', 'Hay más de una página de referencia para este examen y página', 409);
  const bytesReference = await fs.readFile(resolverRutaIngesta(job.id, metadata.reference.relativePath)).catch(() => null);
  if (!bytesReference || sha256(bytesReference) !== metadata.reference.sha256) throw new ErrorAplicacion('OMR_REFERENCE_NO_DISPONIBLE', 'El PDF de referencia no está disponible o su hash cambió', 404);
  const raster = await rasterizarPdfParaPreview(bytesReference, { dpi: RASTER_DPI, desdePagina: referencePage[0], cantidadPaginas: 1 });
  const image = raster.paginas[0];
  if (!image) throw new ErrorAplicacion('OMR_PAGINA_REFERENCIA_NO_DISPONIBLE', 'No se pudo rasterizar la página de referencia', 409);
  const contenido = Buffer.from(image.dataUrl.slice('data:image/png;base64,'.length), 'base64');
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Length', String(contenido.byteLength));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(contenido);
}

export async function descargarManifiestoIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const manifestPath = resolverRutaIngesta(job.id, path.join(rootJob(job.id), 'manifest.json'));
  const bytes = await fs.readFile(manifestPath).catch(() => null);
  if (!bytes) throw new ErrorAplicacion('OMR_MANIFIESTO_NO_DISPONIBLE', 'El manifiesto todavía no está disponible', 404);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="omr-${job.id}-manifest.json"`);
  res.send(bytes);
}
export async function descargarPaqueteIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  const paquete = metadata.packages.find((item) => item.id === String(req.params.packageId || ''));
  if (!paquete) throw new ErrorAplicacion('OMR_PAQUETE_NO_ENCONTRADO', 'Paquete clasificado no encontrado', 404);
  const target = resolverRutaIngesta(job.id, paquete.relativePath);
  const bytes = await fs.readFile(target).catch(() => null);
  if (!bytes) throw new ErrorAplicacion('OMR_PAQUETE_NO_DISPONIBLE', 'El PDF clasificado no está disponible', 404);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${paquete.fileName.replace(/[\r\n"\\]/g, '_')}"`);
  res.send(bytes);
}

export async function exportarDatasetIngestaPdfOmr(req: SolicitudDocente, res: Response) {
  const docenteId = obtenerDocenteId(req);
  const job = await prisma.omrScanJob.findFirst({ where: { id: String(req.params.jobId || ''), docenteId } });
  if (!job) throw new ErrorAplicacion('OMR_JOB_NO_ENCONTRADO', 'Job OMR no encontrado', 404);
  if (job.estado !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'Solo se exportan ingestas completadas', 409);

  const metadata = json<MetadataIngesta>(job.metadata, { version: 1, assessmentId: '', loteId: null, status: 'failed', reference: { nombre: '', relativePath: '', sha256: '', pages: 0, pagesWithQr: 0 }, files: [], pages: [], packages: [], errors: [], startedAt: '' });
  if (metadata.status !== 'completed') throw new ErrorAplicacion('OMR_INGESTA_NO_LISTA', 'La ingesta no tiene un estado completado válido', 409);
  const indexes = (req.body as { pageIndexes: number[] }).pageIndexes;
  const selected = new Set(indexes);
  const pages = metadata.pages.filter((page) => selected.has(page.pageIndex));
  if (pages.length !== selected.size) throw new ErrorAplicacion('OMR_DATASET_PAGINA_INVALIDA', 'La selección contiene páginas que no pertenecen al job', 422);
  if (pages.some((page) => !esPaginaDatasetOmrConfirmada(page))) {
    throw new ErrorAplicacion('OMR_DATASET_PAGINA_SIN_CONFIRMAR', 'Solo se exportan páginas con identidad y respuestas revisadas y guardadas manualmente', 422);
  }

  const examenes = await buscarExamenesLote(metadata.assessmentId, docenteId);
  for (const page of pages) {
    const exam = examenes.find((candidate) => candidate.id === page.examId);
    const map = exam ? json<{ paginas?: Array<{ numeroPagina?: number; tipoPagina?: string }> }>(exam.mapaOmr, {}) : {};
    const pageExists = map.paginas?.some((candidate) => Number(candidate.numeroPagina) === page.examPage && candidate.tipoPagina !== 'reverso-vacio');
    if (!exam || exam.folio !== page.folio || !pageExists) {
      throw new ErrorAplicacion('OMR_DATASET_IDENTIDAD_INVALIDA', 'La identidad de una página seleccionada no coincide con el lote confirmado', 422);
    }
  }
  const sourceIds = new Set(pages.map((page) => page.sourceFileId));
  const sources = metadata.files.filter((file) => sourceIds.has(file.id)).map((file) => ({
    id: file.id,
    path: resolverRutaIngesta(job.id, file.relativePath),
    sha256: file.sha256,
    bytes: file.bytes,
    pages: file.pages
  }));
  if (sources.length !== sourceIds.size || sources.reduce((total, source) => total + source.bytes, 0) > MAX_JOB_BYTES) {
    throw new ErrorAplicacion('OMR_DATASET_ORIGEN_INVALIDO', 'Una fuente seleccionada no está disponible para exportación', 409);
  }

  const tempCaptureRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-omr-pilot-captures-'));
  let archivo: Awaited<ReturnType<typeof generarZipDatasetOmr>> | undefined;
  try {
    const archivosFuente = new Map<string, Buffer>();
    const answerKeyByFolio: Record<string, Record<number, import('./porFolioDataset.js').OpcionOmr>> = {};
    const captures = [];
    for (const page of pages) {
      const exam = examenes.find((candidate) => candidate.id === page.examId)!;
      const mapaOmr = json<MapaOmr>(exam.mapaOmr, null as never);
      const recovery = json<RecoveryManifest>(exam.recoveryManifest, null as never);
      if (!mapaOmr || !recovery || !verificarRecoveryManifest(recovery)
        || recovery.examId !== exam.id
        || recovery.docenteId !== docenteId
        || recovery.loteId !== String(exam.loteId ?? '')
        || recovery.folio !== String(exam.folio).toUpperCase()
        || JSON.stringify(recovery.mapaOmrSnapshot) !== JSON.stringify(mapaOmr)) {
        throw new ErrorAplicacion('OMR_DATASET_MANIFIESTO_NO_VERIFICADO', 'No se exporta una página sin mapa y clave cubiertos por el manifiesto firmado del examen', 422);
      }
      const answerKey = extraerClaveCompletaRecoveryManifest(recovery);
      const existingKey = answerKeyByFolio[String(exam.folio).toUpperCase()];
      if (existingKey && JSON.stringify(existingKey) !== JSON.stringify(answerKey)) {
        throw new ErrorAplicacion('OMR_DATASET_CLAVE_VARIANTE_CONFLICTIVA', 'Un mismo folio produjo claves distintas durante la exportación', 422);
      }
      answerKeyByFolio[String(exam.folio).toUpperCase()] = answerKey;
      const examPage = Number(page.examPage);
      const mapaPagina = construirMapaOmrPaginaPilotoReal(mapaOmr, examPage);
      if (mapaPagina.qr.texto !== recovery.pages.find((entry) => entry.numeroPagina === examPage)?.qrTexto) {
        throw new ErrorAplicacion('OMR_DATASET_QR_MANIFIESTO_CONFLICTIVO', 'El QR del mapa de página no coincide con el manifiesto firmado', 422);
      }
      const respuestasVerdadTerreno = page.groundTruthReview?.responses ?? page.responses;
      const humanReviewVerdadTerreno = page.groundTruthReview?.humanReview ?? page.humanReview;
      const manualQuestions = respuestasVerdadTerreno.map((response) => response.numeroPregunta).sort((a, b) => a - b);
      const mapQuestions = mapaPagina.preguntas.map((question) => question.numeroPregunta).sort((a, b) => a - b);
      if (manualQuestions.length !== mapQuestions.length || new Set(manualQuestions).size !== manualQuestions.length || mapQuestions.some((number) => !manualQuestions.includes(number))) {
        throw new ErrorAplicacion('OMR_DATASET_REVISION_INCOMPLETA', 'La página debe tener una etiqueta revisada por cada reactivo del mapa OMR', 422);
      }
      const source = sources.find((item) => item.id === page.sourceFileId);
      if (!source) throw new ErrorAplicacion('OMR_DATASET_ORIGEN_INVALIDO', 'No se encontró el PDF fuente de una página seleccionada', 409);
      const imageSource = archivosFuente.get(page.sourceFileId) ?? await fs.readFile(source.path);
      if (!archivosFuente.has(page.sourceFileId)) {
        if (sha256(imageSource) !== source.sha256) throw new ErrorAplicacion('OMR_DATASET_ORIGEN_INVALIDO', 'El PDF original cambió antes de rasterizar la página revisada', 409);
        archivosFuente.set(page.sourceFileId, imageSource);
      }
      const raster = await rasterizarPdfParaPreview(imageSource, { dpi: 300, desdePagina: page.sourcePage, cantidadPaginas: 1 });
      const image = raster.paginas[0];
      if (!image || !image.dataUrl.startsWith('data:image/png;base64,')) throw new ErrorAplicacion('OMR_DATASET_RASTER_INVALIDO', 'No se generó una imagen PNG de la página fuente', 409);
      const imageBytes = Buffer.from(image.dataUrl.slice('data:image/png;base64,'.length), 'base64');
      const imageSha256 = sha256(imageBytes);
      const captureId = `page-${createHash('sha256').update(`${job.id}\n${page.pageIndex}\n${exam.id}\n${examPage}`).digest('hex').slice(0, 24)}`;
      const imageSourcePath = path.join(tempCaptureRoot, `${captureId}.png`);
      await fs.writeFile(imageSourcePath, imageBytes, { flag: 'wx' });
      const questions = [...mapaPagina.preguntas].sort((a, b) => a.numeroPregunta - b.numeroPregunta);
      const responses = [...respuestasVerdadTerreno].sort((a, b) => a.numeroPregunta - b.numeroPregunta);
      const bonusVisible = page.examPage === 1 ? page.groundTruthReview?.bonusVisible : undefined;
      if (page.examPage === 1 && typeof bonusVisible !== 'boolean') {
        throw new ErrorAplicacion('OMR_DATASET_BONO_SIN_ETIQUETA', 'La primera página requiere una etiqueta ciega sobre el bono visible para validar la nota final.', 422);
      }
      const truthRows = construirGroundTruthManualOmr({
        captureId,
        folio: String(exam.folio).toUpperCase(),
        numeroPagina: examPage,
        sourcePage: page.sourcePage,
        pageImageSha256: imageSha256,
        ...(examPage === 1 ? { bonusVisible: bonusVisible as boolean } : {}),
        humanReview: humanReviewVerdadTerreno!,
        responses: responses.map((response) => ({
          numeroPregunta: response.numeroPregunta,
          opcion: response.opcion,
          tipoMarcaManual: response.tipoMarcaManual!,
          selectedOptions: response.selectedOptions ?? []
        }))
      });
      captures.push({
        captureId,
        folio: String(exam.folio).toUpperCase(),
        numeroPagina: examPage,
        captureOrdinal: 1,
        imageSourcePath,
        imagePath: `images/${captureId}.png`,
        imageSha256,
        imageBytes: imageBytes.byteLength,
        mapaOmr: mapaPagina,
        questionRange: { from: questions[0]!.numeroPregunta, to: questions[questions.length - 1]!.numeroPregunta },
        sourcePath: `source-page-${page.sourcePage}`,
        sourceGroup: `review-${createHash('sha256').update(job.id).digest('hex').slice(0, 12)}`,
        expectedQr: mapaPagina.qr.texto,
        ...(examPage === 1 ? { bonusVisible: bonusVisible as boolean } : {}),
        truthRows
      });
    }
    archivo = await generarZipDatasetOmr({
      sources,
      pages,
      pageIndexes: indexes,
      pilotReal: { captures, answerKeyByFolio }
    });
  } finally {
    await fs.rm(tempCaptureRoot, { recursive: true, force: true }).catch(() => undefined);
  }
  res.status(200);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="omr-dataset.zip"');
  res.setHeader('Content-Length', String(archivo.bytes));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-SHA256', archivo.sha256);
  res.setHeader('X-OMR-Source-Count', String(archivo.sourceCount));
  res.setHeader('X-OMR-Label-Count', String(archivo.labelCount));
  try {
    await pipeline(createReadStream(archivo.path), res);
  } finally {
    await archivo?.cleanup().catch(() => undefined);
  }
}

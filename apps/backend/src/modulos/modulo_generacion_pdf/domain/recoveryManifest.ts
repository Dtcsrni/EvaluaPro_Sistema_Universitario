/**
 * recoveryManifest
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { configuracion } from '../../../configuracion.js';
import { ErrorAplicacion } from '../../../compartido/errores/errorAplicacion.js';
import type { MapaOmr, MapaVariante, PreguntaBase, TemplateVersion } from '../shared/tiposPdf.js';
import { construirFirmaClave, construirFirmaVariante, extraerResumenQrExamen } from './qrExamen.js';
import { OMR_CANONICAL_CONTRACT_ID } from './templateCanonico.js';

type Identificador = string | undefined;

export type RecoveryQuestionSnapshot = {
  questionId: string;
  questionRef: string;
  pageNumber: number;
  visibleNumber: number;
  variantOrder: number[];
  correctLetterVisible: string;
  enunciado: string;
  opcionesBase: Array<{ index: number; texto: string; esCorrecta: boolean }>;
  opcionesVisibles: Array<{ letra: string; originalIndex: number; texto: string; esCorrecta: boolean }>;
};

export type RecoveryAnswerKeySnapshot = {
  schema: 'omr-answer-key-v1';
  entries: Array<{
    questionId: string;
    questionRef: string;
    pageNumber: number;
    visibleNumber: number;
    correctLetterVisible: string;
    correctOriginalIndex: number | null;
  }>;
  hash: string;
};

export type AnswerKeyArtifact = {
  schema: 'omr-answer-key-artifact-v1';
  examId: string;
  loteId?: string;
  folio: string;
  manifestHash: string;
  answerKeySnapshotHash: string;
  variantHash?: string;
  sourcePdfSha256: string;
  mapaOmrHash: string;
  totalPreguntas: number;
  totalPaginas: number;
  entries: RecoveryAnswerKeySnapshot['entries'];
  questionOrder: Array<{
    questionId: string;
    questionRef: string;
    pageNumber: number;
    visibleNumber: number;
    optionOrder: number[];
  }>;
  bundleHash?: string;
};

export type RecoveryTraceability = {
  schema: 'omr-recovery-trace-v1';
  contractId: typeof OMR_CANONICAL_CONTRACT_ID;
  templateVersion: TemplateVersion;
  renderer: {
    engine: 'pdf-lib-canonical';
    layoutVersion: number;
  };
  mapaOmrHash: string;
  questionSnapshotHash: string;
  sourcePdfSha256?: string;
  reconstruction: {
    mode: 'snapshot-plus-versioned-renderer';
    ready: true;
    requiredArtifacts: Array<'source-pdf' | 'omr-map' | 'question-snapshot' | 'variant-map'>;
  };
};

export type RecoveryManifest = {
  version: 1;
  kind: 'exam-recovery';
  keyId: string;
  generatedAt: string;
  examId: string;
  docenteId?: string;
  periodoId?: string;
  plantillaId?: string;
  loteId?: string;
  folio: string;
  templateVersion: TemplateVersion;
  totalPreguntas: number;
  totalPaginas: number;
  variantHash?: string;
  answerKeyHash?: string;
  qrKeyId?: string;
  questionBankHash: string;
  answerKeySnapshot: RecoveryAnswerKeySnapshot;
  traceability: RecoveryTraceability;
  mapaOmrSnapshot: MapaOmr;
  pages: Array<{
    numeroPagina: number;
    qrTexto: string;
    preguntaDesde?: number;
    preguntaHasta?: number;
    questionRefs: string[];
    optionOrders: string[];
    questionIds: string[];
  }>;
  questions: RecoveryQuestionSnapshot[];
  signature: string;
  manifestHash: string;
};

export type RecoveryBundle = {
  version: 1;
  kind: 'lot-recovery';
  keyId: string;
  generatedAt: string;
  loteId: string;
  docenteId?: string;
  periodoId?: string;
  plantillaId?: string;
  templateVersion: TemplateVersion;
  totalExamenes: number;
  questionBankHash: string;
  questionBank: Array<{
    questionId: string;
    questionRef: string;
    enunciado: string;
    opcionesBase: Array<{ index: number; texto: string; esCorrecta: boolean }>;
    sourceExamIds: string[];
    sourceFolios: string[];
  }>;
  examenes: Array<{
    examId: string;
    folio: string;
    manifestHash: string;
    variantHash?: string;
    answerKeyHash?: string;
    answerKeySnapshotHash: string;
    totalPreguntas: number;
    totalPaginas: number;
  }>;
  manifests: RecoveryManifest[];
  signature: string;
  bundleHash: string;
};

type BuildRecoveryManifestInput = {
  examId: string;
  docenteId?: Identificador;
  periodoId?: Identificador;
  plantillaId?: Identificador;
  loteId?: string;
  folio: string;
  templateVersion: TemplateVersion;
  preguntas: PreguntaBase[];
  mapaVariante: MapaVariante;
  mapaOmr: MapaOmr;
  paginas: Array<{ numero: number; qrTexto: string; preguntasDel?: number; preguntasAl?: number }>;
  pdfBytes: Uint8Array;
  layoutVersion?: number;
};

const RECOVERY_SIGNATURE_PREFIX = 'R1';
function resolverSecretoRecoveryPorKeyId(keyId: string | undefined) {
  const normalizedKeyId = String(keyId ?? '').trim();
  if (!normalizedKeyId) return null;
  return (
    configuracion.omrRecoverySecrets[normalizedKeyId] ??
    configuracion.omrRecoverySecrets[normalizedKeyId.toLowerCase()] ??
    configuracion.omrRecoverySecrets[normalizedKeyId.toUpperCase()] ??
    null
  );
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryValue]) => entryValue !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`).join(',')}}`;
}

function hashHex(value: string, length = 24) {
  return createHash('sha256').update(value).digest('hex').slice(0, length).toUpperCase();
}

function hashBytes(value: Uint8Array) {
  return createHash('sha256').update(value).digest('hex').toUpperCase();
}

function signPayload(payload: unknown, keyId = configuracion.omrRecoveryKeyId) {
  const canonical = stableStringify(payload);
  const secret = resolverSecretoRecoveryPorKeyId(keyId) ?? configuracion.omrRecoverySecret;
  const signature = `${RECOVERY_SIGNATURE_PREFIX}${createHmac('sha256', secret)
    .update(canonical)
    .digest('hex')
    .slice(0, 32)
    .toUpperCase()}`;
  return {
    keyId,
    canonical,
    signature,
    digest: hashHex(canonical, 32)
  };
}

function compareToken(expected: string, received: string) {
  const a = Buffer.from(String(expected ?? '').trim(), 'utf8');
  const b = Buffer.from(String(received ?? '').trim(), 'utf8');
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function buildQuestionRef(questionId: string) {
  return hashHex(String(questionId ?? ''), 8);
}

function normalizeId(value: Identificador) {
  const normalized = String(value ?? '').trim();
  return normalized || undefined;
}

function errorRecoveryIncompleto(mensaje: string, detalles?: Record<string, unknown>): never {
  throw new ErrorAplicacion('RECOVERY_MANIFEST_INCOMPLETO', mensaje, 409, detalles);
}

function esPermutacionOpciones(order: unknown): order is number[] {
  return Array.isArray(order) &&
    order.length === 5 &&
    order.every((value) => Number.isInteger(value) && value >= 0 && value < 5) &&
    new Set(order).size === 5;
}

function resolveVisibleQuestionSnapshots(params: {
  preguntas: PreguntaBase[];
  mapaVariante: MapaVariante;
  mapaOmr: MapaOmr;
}) {
  if (!Array.isArray(params.preguntas) || params.preguntas.length === 0) {
    errorRecoveryIncompleto('No se puede asociar una clave a un examen sin reactivos.');
  }
  if (!Array.isArray(params.mapaOmr?.paginas) || params.mapaOmr.paginas.length === 0) {
    errorRecoveryIncompleto('Falta el mapa OMR requerido para asociar la clave y el orden impresos.');
  }
  const byId = new Map(params.preguntas.map((question) => [String(question.id), question]));
  if (byId.size !== params.preguntas.length || Array.from(byId.keys()).some((id) => !id.trim())) {
    errorRecoveryIncompleto('El banco contiene identificadores de reactivo vacíos o duplicados.');
  }
  const snapshots: RecoveryQuestionSnapshot[] = [];
  const pageNumbers = new Set<number>();
  const questionIds = new Set<string>();
  const visibleSlots = new Set<string>();
  for (const page of params.mapaOmr?.paginas ?? []) {
    const pageNumber = Number(page?.numeroPagina);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumbers.has(pageNumber)) {
      errorRecoveryIncompleto('El mapa OMR contiene páginas con número inválido o repetido.', { numeroPagina: page?.numeroPagina });
    }
    pageNumbers.add(pageNumber);
    for (const question of page?.preguntas ?? []) {
      const questionId = String(question?.idPregunta ?? '').trim();
      const source = byId.get(questionId);
      const visibleNumber = Number(question?.numeroPregunta);
      const slot = `${pageNumber}:${visibleNumber}`;
      if (!questionId || !source) {
        errorRecoveryIncompleto('El mapa OMR referencia un reactivo sin snapshot de banco.', { questionId: questionId || undefined, pageNumber });
      }
      if (!Number.isInteger(visibleNumber) || visibleNumber < 1 || questionIds.has(questionId) || visibleSlots.has(slot)) {
        errorRecoveryIncompleto('El mapa OMR contiene reactivos con número visible inválido o repetido.', { questionId, pageNumber, visibleNumber });
      }
      questionIds.add(questionId);
      visibleSlots.add(slot);
      if (!Array.isArray(source.opciones) || source.opciones.length !== 5) {
        errorRecoveryIncompleto('Cada reactivo debe conservar sus cinco opciones en el snapshot.', { questionId, opciones: source.opciones?.length ?? 0 });
      }
      const opcionesBase = source.opciones.map((option, index) => ({
        index,
        texto: String(option?.texto ?? ''),
        esCorrecta: Boolean(option?.esCorrecta)
      }));
      if (opcionesBase.filter((option) => option.esCorrecta).length !== 1) {
        errorRecoveryIncompleto('Cada reactivo debe tener exactamente una opción correcta para generar su clave.', { questionId });
      }
      const configuredOrder = params.mapaVariante?.ordenOpcionesPorPregunta?.[questionId];
      const variantOrder = configuredOrder === undefined ? [0, 1, 2, 3, 4] : configuredOrder;
      if (!esPermutacionOpciones(variantOrder)) {
        errorRecoveryIncompleto('El orden impreso de opciones debe ser una permutación completa de A–E.', { questionId, variantOrder });
      }
      const opcionesVisibles = variantOrder.map((originalIndex, visibleIndex) => {
        const option = opcionesBase[originalIndex]!;
        return {
          letra: String.fromCharCode(65 + visibleIndex),
          originalIndex,
          texto: option.texto,
          esCorrecta: option.esCorrecta
        };
      });
      const correctOption = opcionesVisibles.find((option) => option.esCorrecta);
      if (!correctOption) {
        errorRecoveryIncompleto('No se pudo resolver la letra visible de la respuesta correcta.', { questionId });
      }
      snapshots.push({
        questionId,
        questionRef: buildQuestionRef(questionId),
        pageNumber,
        visibleNumber,
        variantOrder,
        correctLetterVisible: correctOption.letra,
        enunciado: String(source.enunciado ?? ''),
        opcionesBase,
        opcionesVisibles
      });
    }
  }
  if (snapshots.length === 0) {
    errorRecoveryIncompleto('El mapa OMR no contiene reactivos que puedan asociarse a una clave.');
  }
  const visibleOrder = snapshots
    .slice()
    .sort((a, b) => a.pageNumber - b.pageNumber || a.visibleNumber - b.visibleNumber)
    .map((question) => question.questionId);
  if (!Array.isArray(params.mapaVariante?.ordenPreguntas) || stableStringify(params.mapaVariante.ordenPreguntas) !== stableStringify(visibleOrder)) {
    errorRecoveryIncompleto('El orden de preguntas no coincide con el orden físico registrado en el mapa OMR.');
  }
  return snapshots.sort((a, b) => a.pageNumber - b.pageNumber || a.visibleNumber - b.visibleNumber || a.questionId.localeCompare(b.questionId));
}

export function construirRecoveryManifest(input: BuildRecoveryManifestInput): RecoveryManifest {
  if (!(input.pdfBytes instanceof Uint8Array) || input.pdfBytes.byteLength === 0) {
    errorRecoveryIncompleto('Falta el PDF individual que debe quedar vinculado a su clave y mapa OMR.');
  }
  if (!Array.isArray(input.paginas) || input.paginas.length === 0) {
    errorRecoveryIncompleto('Falta el orden físico de páginas para asociar la clave al PDF.');
  }
  const mapaPageNumbers = (input.mapaOmr?.paginas ?? []).map((page) => Number(page.numeroPagina));
  const inputPageNumbers = input.paginas.map((page) => Number(page.numero));
  if (
    mapaPageNumbers.length !== inputPageNumbers.length ||
    new Set(mapaPageNumbers).size !== mapaPageNumbers.length ||
    new Set(inputPageNumbers).size !== inputPageNumbers.length ||
    mapaPageNumbers.some((pageNumber) => !Number.isInteger(pageNumber) || pageNumber < 1) ||
    stableStringify([...mapaPageNumbers].sort((a, b) => a - b)) !== stableStringify([...inputPageNumbers].sort((a, b) => a - b))
  ) {
    errorRecoveryIncompleto('Las páginas del PDF y del mapa OMR no coinciden.');
  }
  const questions = resolveVisibleQuestionSnapshots({
    preguntas: input.preguntas,
    mapaVariante: input.mapaVariante,
    mapaOmr: input.mapaOmr
  });
  const pageSummaries = (Array.isArray(input.paginas) ? input.paginas : []).map((page) => {
    const qr = extraerResumenQrExamen(String(page?.qrTexto ?? ''));
    const pageOmr = (input.mapaOmr?.paginas ?? []).find((candidate) => Number(candidate?.numeroPagina) === Number(page?.numero));
    const questionIds = Array.isArray(pageOmr?.preguntas)
      ? pageOmr!.preguntas.map((question) => String(question?.idPregunta ?? '').trim()).filter(Boolean)
      : [];
    const questionRefs = Array.isArray(qr?.questionRefs) && qr!.questionRefs.length > 0
      ? qr!.questionRefs
      : questionIds.map((questionId) => buildQuestionRef(questionId));
    const optionOrders = Array.isArray(qr?.optionOrders) && qr!.optionOrders.length > 0
      ? qr!.optionOrders
      : questionIds.map((questionId) => {
          const order = Array.isArray(input.mapaVariante?.ordenOpcionesPorPregunta?.[questionId])
            ? input.mapaVariante.ordenOpcionesPorPregunta[questionId]!
            : [0, 1, 2, 3, 4];
          return order.map((index) => Math.max(0, Number(index) || 0)).join('');
        });
    return {
      numeroPagina: Math.max(1, Number(page?.numero) || 1),
      qrTexto: String(page?.qrTexto ?? ''),
      preguntaDesde: Number.isFinite(Number(page?.preguntasDel)) && Number(page?.preguntasDel) > 0 ? Number(page?.preguntasDel) : undefined,
      preguntaHasta: Number.isFinite(Number(page?.preguntasAl)) && Number(page?.preguntasAl) > 0 ? Number(page?.preguntasAl) : undefined,
      questionRefs,
      optionOrders,
      questionIds
    };
  });
  const snapshotsById = new Map(questions.map((question) => [question.questionId, question]));
  for (const pageSummary of pageSummaries) {
    const mapPage = input.mapaOmr.paginas.find((candidate) => Number(candidate.numeroPagina) === pageSummary.numeroPagina);
    const expectedQuestionIds = (mapPage?.preguntas ?? []).map((question) => String(question.idPregunta ?? '').trim());
    const expectedQuestionRefs = expectedQuestionIds.map((questionId) => buildQuestionRef(questionId));
    const expectedOptionOrders = expectedQuestionIds.map((questionId) => snapshotsById.get(questionId)?.variantOrder.join(''));
    if (
      stableStringify(pageSummary.questionIds) !== stableStringify(expectedQuestionIds) ||
      stableStringify(pageSummary.questionRefs) !== stableStringify(expectedQuestionRefs) ||
      stableStringify(pageSummary.optionOrders) !== stableStringify(expectedOptionOrders)
    ) {
      errorRecoveryIncompleto('El QR, el orden impreso y el mapa OMR no describen los mismos reactivos y opciones.', { numeroPagina: pageSummary.numeroPagina });
    }
  }
  const firstQr = extraerResumenQrExamen(String(pageSummaries[0]?.qrTexto ?? ''));
  const questionBankHash = hashHex(
    stableStringify(
      questions.map((question) => ({
        questionId: question.questionId,
        enunciado: question.enunciado,
        opcionesBase: question.opcionesBase
      }))
    ),
    24
  );
  const mapaOmrSnapshot = input.mapaOmr;
  const mapaOmrHash = hashHex(stableStringify(mapaOmrSnapshot), 64);
  const questionSnapshotHash = hashHex(stableStringify(questions), 64);
  const answerKeyEntries = questions.map((question) => ({
    questionId: question.questionId,
    questionRef: question.questionRef,
    pageNumber: question.pageNumber,
    visibleNumber: question.visibleNumber,
    correctLetterVisible: question.correctLetterVisible,
    correctOriginalIndex: question.opcionesVisibles.find((option) => option.esCorrecta)?.originalIndex ?? null
  }));
  const answerKeySnapshot: RecoveryAnswerKeySnapshot = {
    schema: 'omr-answer-key-v1',
    entries: answerKeyEntries,
    hash: hashHex(stableStringify(answerKeyEntries), 64)
  };
  const traceability: RecoveryTraceability = {
    schema: 'omr-recovery-trace-v1',
    contractId: OMR_CANONICAL_CONTRACT_ID,
    templateVersion: input.templateVersion,
    renderer: {
      engine: 'pdf-lib-canonical',
      layoutVersion: Math.max(1, Number(input.layoutVersion ?? 4) || 4)
    },
    mapaOmrHash,
    questionSnapshotHash,
    sourcePdfSha256: hashBytes(input.pdfBytes),
    reconstruction: {
      mode: 'snapshot-plus-versioned-renderer',
      ready: true,
      requiredArtifacts: ['source-pdf', 'omr-map', 'question-snapshot', 'variant-map']
    }
  };

  const unsignedPayload = {
    version: 1 as const,
    kind: 'exam-recovery' as const,
    generatedAt: new Date().toISOString(),
    examId: String(input.examId),
    docenteId: normalizeId(input.docenteId),
    periodoId: normalizeId(input.periodoId),
    plantillaId: normalizeId(input.plantillaId),
    loteId: String(input.loteId ?? '').trim() || undefined,
    folio: String(input.folio ?? '').trim().toUpperCase(),
    templateVersion: input.templateVersion,
    totalPreguntas: questions.length,
    totalPaginas: pageSummaries.length,
    variantHash: firstQr?.variantHash ?? construirFirmaVariante(input.mapaVariante),
    answerKeyHash: firstQr?.answerKeyHash ?? construirFirmaClave(input.preguntas, input.mapaVariante),
    qrKeyId: firstQr?.keyId,
    questionBankHash,
    answerKeySnapshot,
    traceability,
    mapaOmrSnapshot,
    pages: pageSummaries,
    questions
  };
  const signed = signPayload(unsignedPayload);
  return {
    ...unsignedPayload,
    keyId: signed.keyId,
    signature: signed.signature,
    manifestHash: signed.digest
  };
}

function esRecoveryManifestConsistente(manifest: RecoveryManifest, requireSourcePdf = false) {
  try {
    if (!manifest || typeof manifest !== 'object') return false;
    const questions = manifest.questions;
    const entries = manifest.answerKeySnapshot?.entries;
    const mapPages = manifest.mapaOmrSnapshot?.paginas;
    const pages = manifest.pages;
    if (!Array.isArray(questions) || questions.length === 0 || !Array.isArray(entries) || !Array.isArray(mapPages) || !Array.isArray(pages)) return false;
    if (
      !String(manifest.examId ?? '').trim() ||
      !String(manifest.folio ?? '').trim() ||
      !String(manifest.loteId ?? '').trim() ||
      manifest.totalPreguntas !== questions.length ||
      manifest.totalPaginas !== pages.length ||
      mapPages.length !== pages.length ||
      entries.length !== questions.length
    ) return false;

    const sourceQuestionById = new Map<string, { pageNumber: number; visibleNumber: number }>();
    const pageNumbers = new Set<number>();
    const visibleSlots = new Set<string>();
    for (const page of mapPages) {
      const pageNumber = Number(page?.numeroPagina);
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumbers.has(pageNumber) || !Array.isArray(page?.preguntas)) return false;
      pageNumbers.add(pageNumber);
      for (const question of page.preguntas) {
        const questionId = String(question?.idPregunta ?? '').trim();
        const visibleNumber = Number(question?.numeroPregunta);
        const slot = `${pageNumber}:${visibleNumber}`;
        if (!questionId || !Number.isInteger(visibleNumber) || visibleNumber < 1 || sourceQuestionById.has(questionId) || visibleSlots.has(slot)) return false;
        sourceQuestionById.set(questionId, { pageNumber, visibleNumber });
        visibleSlots.add(slot);
      }
    }
    if (sourceQuestionById.size !== questions.length) return false;

    const questionById = new Map<string, RecoveryQuestionSnapshot>();
    for (const question of questions) {
      if (!question || typeof question !== 'object') return false;
      const questionId = String(question.questionId ?? '').trim();
      const sourceSlot = sourceQuestionById.get(questionId);
      if (
        !questionId || questionById.has(questionId) || !sourceSlot ||
        question.questionRef !== buildQuestionRef(questionId) ||
        question.pageNumber !== sourceSlot.pageNumber ||
        question.visibleNumber !== sourceSlot.visibleNumber ||
        !Array.isArray(question.opcionesBase) || question.opcionesBase.length !== 5 ||
        question.opcionesBase.some((option, index) => option.index !== index || typeof option.texto !== 'string' || typeof option.esCorrecta !== 'boolean') ||
        question.opcionesBase.filter((option) => option.esCorrecta).length !== 1 ||
        !esPermutacionOpciones(question.variantOrder) ||
        !Array.isArray(question.opcionesVisibles) || question.opcionesVisibles.length !== 5
      ) return false;
      const expectedVisibleOptions = question.variantOrder.map((originalIndex, visibleIndex) => ({
        letra: String.fromCharCode(65 + visibleIndex),
        originalIndex,
        texto: question.opcionesBase[originalIndex]!.texto,
        esCorrecta: question.opcionesBase[originalIndex]!.esCorrecta
      }));
      if (stableStringify(question.opcionesVisibles) !== stableStringify(expectedVisibleOptions)) return false;
      const correct = expectedVisibleOptions.filter((option) => option.esCorrecta);
      if (correct.length !== 1 || question.correctLetterVisible !== correct[0]!.letra) return false;
      questionById.set(questionId, question);
    }

    const orderedQuestions = Array.from(questionById.values())
      .sort((a, b) => a.pageNumber - b.pageNumber || a.visibleNumber - b.visibleNumber);
    const entriesEsperadas = orderedQuestions.map((question) => ({
      questionId: question.questionId,
      questionRef: question.questionRef,
      pageNumber: question.pageNumber,
      visibleNumber: question.visibleNumber,
      correctLetterVisible: question.correctLetterVisible,
      correctOriginalIndex: question.variantOrder.find((originalIndex) => question.opcionesBase[originalIndex]!.esCorrecta) ?? null
    }));
    if (stableStringify(entries) !== stableStringify(entriesEsperadas)) return false;

    const pageByNumber = new Map(pages.map((page) => [page.numeroPagina, page]));
    if (pageByNumber.size !== pages.length || pages.length !== pageNumbers.size) return false;
    for (const mapPage of mapPages) {
      const pageNumber = Number(mapPage.numeroPagina);
      const page = pageByNumber.get(pageNumber);
      if (!page || !Array.isArray(page.questionIds) || !Array.isArray(page.questionRefs) || !Array.isArray(page.optionOrders)) return false;
      const ids = (mapPage.preguntas ?? []).map((question) => String(question.idPregunta ?? '').trim());
      const refs = ids.map((questionId) => buildQuestionRef(questionId));
      const orders = ids.map((questionId) => questionById.get(questionId)?.variantOrder.join(''));
      if (
        stableStringify(page.questionIds) !== stableStringify(ids) ||
        stableStringify(page.questionRefs) !== stableStringify(refs) ||
        stableStringify(page.optionOrders) !== stableStringify(orders)
      ) return false;
    }

    const expectedQuestionBankHash = hashHex(stableStringify(questions.map((question) => ({
      questionId: question.questionId,
      enunciado: question.enunciado,
      opcionesBase: question.opcionesBase
    }))), 24);
    const traceability = manifest.traceability;
    return Boolean(
      manifest.version === 1 &&
      manifest.kind === 'exam-recovery' &&
      manifest.answerKeySnapshot?.schema === 'omr-answer-key-v1' &&
      /^[A-F0-9]{64}$/.test(manifest.answerKeySnapshot.hash) &&
      manifest.answerKeySnapshot.hash === hashHex(stableStringify(entries), 64) &&
      manifest.questionBankHash === expectedQuestionBankHash &&
      traceability?.schema === 'omr-recovery-trace-v1' &&
      traceability.contractId === OMR_CANONICAL_CONTRACT_ID &&
      traceability.templateVersion === manifest.templateVersion &&
      traceability.renderer?.engine === 'pdf-lib-canonical' &&
      Number.isInteger(traceability.renderer.layoutVersion) &&
      traceability.mapaOmrHash === hashHex(stableStringify(manifest.mapaOmrSnapshot), 64) &&
      traceability.questionSnapshotHash === hashHex(stableStringify(questions), 64) &&
      (requireSourcePdf
        ? /^[A-F0-9]{64}$/.test(traceability.sourcePdfSha256 ?? '')
        : traceability.sourcePdfSha256 === undefined || /^[A-F0-9]{64}$/.test(traceability.sourcePdfSha256)) &&
      traceability.reconstruction?.ready === true &&
      ['source-pdf', 'omr-map', 'question-snapshot', 'variant-map'].every((artifact) => traceability.reconstruction.requiredArtifacts.includes(artifact as never))
    );
  } catch {
    return false;
  }
}

export function verificarRecoveryManifest(manifest: RecoveryManifest) {
  try {
    if (!esRecoveryManifestConsistente(manifest) || !resolverSecretoRecoveryPorKeyId(manifest.keyId)) return false;
    const unsignedPayload = {
      version: manifest.version,
      kind: manifest.kind,
      generatedAt: manifest.generatedAt,
      examId: manifest.examId,
      docenteId: manifest.docenteId,
      periodoId: manifest.periodoId,
      plantillaId: manifest.plantillaId,
      loteId: manifest.loteId,
      folio: manifest.folio,
      templateVersion: manifest.templateVersion,
      totalPreguntas: manifest.totalPreguntas,
      totalPaginas: manifest.totalPaginas,
      variantHash: manifest.variantHash,
      answerKeyHash: manifest.answerKeyHash,
      qrKeyId: manifest.qrKeyId,
      questionBankHash: manifest.questionBankHash,
      answerKeySnapshot: manifest.answerKeySnapshot,
      traceability: manifest.traceability,
      mapaOmrSnapshot: manifest.mapaOmrSnapshot,
      pages: manifest.pages,
      questions: manifest.questions
    };
    const signed = signPayload(unsignedPayload, manifest.keyId);
    return compareToken(signed.signature, manifest.signature) && compareToken(signed.digest, manifest.manifestHash);
  } catch {
    return false;
  }
}

export function construirAnswerKeyArtifact(manifest: RecoveryManifest, bundleHash?: string): AnswerKeyArtifact {
  if (!verificarRecoveryManifest(manifest) || !/^[A-F0-9]{64}$/.test(manifest.traceability.sourcePdfSha256 ?? '')) {
    throw new ErrorAplicacion('ANSWER_KEY_ARTIFACT_INVALIDO', 'No se puede guardar una clave sin un manifiesto de recuperación íntegro.', 409);
  }
  return {
    schema: 'omr-answer-key-artifact-v1',
    examId: manifest.examId,
    loteId: manifest.loteId,
    folio: manifest.folio,
    manifestHash: manifest.manifestHash,
    answerKeySnapshotHash: manifest.answerKeySnapshot.hash,
    variantHash: manifest.variantHash,
    sourcePdfSha256: manifest.traceability.sourcePdfSha256!,
    mapaOmrHash: manifest.traceability.mapaOmrHash,
    totalPreguntas: manifest.totalPreguntas,
    totalPaginas: manifest.totalPaginas,
    entries: manifest.answerKeySnapshot.entries.map((entry) => ({ ...entry })),
    questionOrder: manifest.questions
      .slice()
      .sort((a, b) => a.pageNumber - b.pageNumber || a.visibleNumber - b.visibleNumber)
      .map((question) => ({
        questionId: question.questionId,
        questionRef: question.questionRef,
        pageNumber: question.pageNumber,
        visibleNumber: question.visibleNumber,
        optionOrder: [...question.variantOrder]
      })),
    ...(bundleHash ? { bundleHash } : {})
  };
}

export function verificarAnswerKeyArtifact(artifact: AnswerKeyArtifact, manifest: RecoveryManifest, expectedBundleHash?: string) {
  try {
    if (!artifact || !verificarRecoveryManifest(manifest)) return false;
    const expected = construirAnswerKeyArtifact(manifest, expectedBundleHash);
    return stableStringify(artifact) === stableStringify(expected);
  } catch {
    return false;
  }
}

/**
 * Reconstruye la clave visible a partir del manifiesto verificado.
 * Devuelve null si el manifiesto o su snapshot de clave no son confiables.
 */
export function reconstruirClaveDesdeRecoveryManifest(
  manifest: RecoveryManifest
): Array<{
  numeroPregunta: number;
  preguntaId: string;
  preguntaRef: string;
  correcta: string | null;
}> | null {
  if (!verificarRecoveryManifest(manifest)) return null;
  return manifest.answerKeySnapshot.entries.map((entry) => ({
    numeroPregunta: entry.visibleNumber,
    preguntaId: entry.questionId,
    preguntaRef: entry.questionRef,
    correcta: /^[A-E]$/.test(entry.correctLetterVisible) ? entry.correctLetterVisible : null
  }));
}

function construirBancoPreguntasRecovery(manifests: RecoveryManifest[]) {
  const questionBank = new Map<
    string,
    {
      questionId: string;
      questionRef: string;
      enunciado: string;
      opcionesBase: Array<{ index: number; texto: string; esCorrecta: boolean }>;
      sourceExamIds: Set<string>;
      sourceFolios: Set<string>;
    }
  >();
  for (const manifest of manifests) {
    for (const question of manifest.questions) {
      const current = questionBank.get(question.questionId);
      if (current && (
        current.questionRef !== question.questionRef ||
        current.enunciado !== question.enunciado ||
        stableStringify(current.opcionesBase) !== stableStringify(question.opcionesBase)
      )) {
        throw new ErrorAplicacion('RECOVERY_BUNDLE_MANIFIESTO_INVALIDO', 'El banco de reactivos cambia entre exámenes del mismo lote.', 409, { questionId: question.questionId });
      }
      const entry = current ?? {
        questionId: question.questionId,
        questionRef: question.questionRef,
        enunciado: question.enunciado,
        opcionesBase: question.opcionesBase,
        sourceExamIds: new Set<string>(),
        sourceFolios: new Set<string>()
      };
      entry.sourceExamIds.add(manifest.examId);
      entry.sourceFolios.add(manifest.folio);
      questionBank.set(question.questionId, entry);
    }
  }
  return Array.from(questionBank.values())
    .map((entry) => ({
      questionId: entry.questionId,
      questionRef: entry.questionRef,
      enunciado: entry.enunciado,
      opcionesBase: entry.opcionesBase,
      sourceExamIds: Array.from(entry.sourceExamIds).sort(),
      sourceFolios: Array.from(entry.sourceFolios).sort()
    }))
    .sort((a, b) => a.questionId.localeCompare(b.questionId));
}

function construirResumenExamenesRecovery(manifests: RecoveryManifest[]) {
  return manifests
    .map((manifest) => ({
      examId: manifest.examId,
      folio: manifest.folio,
      manifestHash: manifest.manifestHash,
      variantHash: manifest.variantHash,
      answerKeyHash: manifest.answerKeyHash,
      answerKeySnapshotHash: manifest.answerKeySnapshot.hash,
      totalPreguntas: manifest.totalPreguntas,
      totalPaginas: manifest.totalPaginas
    }))
    .sort((a, b) => a.folio.localeCompare(b.folio));
}

function validarManifestsRecoveryBundle(params: {
  loteId: string;
  docenteId?: Identificador;
  periodoId?: Identificador;
  plantillaId?: Identificador;
  templateVersion: TemplateVersion;
  manifests: RecoveryManifest[];
}, requireSourcePdf = true) {
  const loteId = String(params.loteId ?? '').trim().toUpperCase();
  if (!loteId || !Array.isArray(params.manifests) || params.manifests.length === 0) {
    throw new ErrorAplicacion('RECOVERY_BUNDLE_MANIFIESTO_INVALIDO', 'El bundle requiere lote y al menos un examen verificable.', 409);
  }
  const examIds = new Set<string>();
  const folios = new Set<string>();
  for (const manifest of params.manifests) {
    const folio = String(manifest?.folio ?? '').trim().toUpperCase();
    if (
      !verificarRecoveryManifest(manifest) ||
      String(manifest.loteId ?? '').trim().toUpperCase() !== loteId ||
      normalizeId(manifest.docenteId) !== normalizeId(params.docenteId) ||
      normalizeId(manifest.periodoId) !== normalizeId(params.periodoId) ||
      normalizeId(manifest.plantillaId) !== normalizeId(params.plantillaId) ||
      manifest.templateVersion !== params.templateVersion ||
      (requireSourcePdf && !/^[A-F0-9]{64}$/.test(manifest.traceability.sourcePdfSha256 ?? '')) ||
      !String(manifest.examId ?? '').trim() ||
      !folio ||
      examIds.has(manifest.examId) ||
      folios.has(folio)
    ) {
      throw new ErrorAplicacion('RECOVERY_BUNDLE_MANIFIESTO_INVALIDO', 'El bundle contiene un manifiesto ausente, inválido, repetido o asociado a otro lote.', 409, { folio: folio || undefined });
    }
    examIds.add(manifest.examId);
    folios.add(folio);
  }
}

export function construirRecoveryBundle(params: {
  loteId: string;
  docenteId?: Identificador;
  periodoId?: Identificador;
  plantillaId?: Identificador;
  templateVersion: TemplateVersion;
  manifests: RecoveryManifest[];
}): RecoveryBundle {
  validarManifestsRecoveryBundle(params);
  const normalizedQuestionBank = construirBancoPreguntasRecovery(params.manifests);
  const questionBankHash = hashHex(stableStringify(normalizedQuestionBank), 24);
  const unsignedPayload = {
    version: 1 as const,
    kind: 'lot-recovery' as const,
    generatedAt: new Date().toISOString(),
    loteId: String(params.loteId ?? '').trim().toUpperCase(),
    docenteId: normalizeId(params.docenteId),
    periodoId: normalizeId(params.periodoId),
    plantillaId: normalizeId(params.plantillaId),
    templateVersion: params.templateVersion,
    totalExamenes: params.manifests.length,
    questionBankHash,
    questionBank: normalizedQuestionBank,
    examenes: construirResumenExamenesRecovery(params.manifests),
    manifests: [...params.manifests].sort((a, b) => a.folio.localeCompare(b.folio))
  };
  const signed = signPayload(unsignedPayload);
  return {
    ...unsignedPayload,
    keyId: signed.keyId,
    signature: signed.signature,
    bundleHash: signed.digest
  };
}

export function verificarRecoveryBundle(bundle: RecoveryBundle) {
  try {
    if (!bundle || typeof bundle !== 'object' || !Array.isArray(bundle.manifests) || !Array.isArray(bundle.examenes) || !Array.isArray(bundle.questionBank)) return false;
    validarManifestsRecoveryBundle({
      loteId: bundle.loteId,
      docenteId: bundle.docenteId,
      periodoId: bundle.periodoId,
      plantillaId: bundle.plantillaId,
      templateVersion: bundle.templateVersion,
      manifests: bundle.manifests
    }, false);
    const expectedQuestionBank = construirBancoPreguntasRecovery(bundle.manifests);
    const expectedExamSummaries = construirResumenExamenesRecovery(bundle.manifests);
    if (
      bundle.version !== 1 ||
      bundle.kind !== 'lot-recovery' ||
      bundle.totalExamenes !== bundle.manifests.length ||
      stableStringify(bundle.questionBank) !== stableStringify(expectedQuestionBank) ||
      bundle.questionBankHash !== hashHex(stableStringify(expectedQuestionBank), 24) ||
      stableStringify(bundle.examenes) !== stableStringify(expectedExamSummaries) ||
      !resolverSecretoRecoveryPorKeyId(bundle.keyId)
    ) return false;
    const unsignedPayload = {
      version: bundle.version,
      kind: bundle.kind,
      generatedAt: bundle.generatedAt,
      loteId: bundle.loteId,
      docenteId: bundle.docenteId,
      periodoId: bundle.periodoId,
      plantillaId: bundle.plantillaId,
      templateVersion: bundle.templateVersion,
      totalExamenes: bundle.totalExamenes,
      questionBankHash: bundle.questionBankHash,
      questionBank: bundle.questionBank,
      examenes: bundle.examenes,
      manifests: bundle.manifests
    };
    const signed = signPayload(unsignedPayload, bundle.keyId);
    return compareToken(signed.signature, bundle.signature) && compareToken(signed.digest, bundle.bundleHash);
  } catch {
    return false;
  }
}

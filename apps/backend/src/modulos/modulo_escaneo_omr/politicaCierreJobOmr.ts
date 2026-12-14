type RespuestaCierreJobOmr = {
  numeroPregunta: number;
  opcion: string | null;
  estadoRespuesta?: string;
  flags?: readonly string[];
};

type PaginaCierreJobOmr = {
  sheetSerial: string;
  pageIndex: number;
  observedQrText: string;
  pageType?: string;
  scanStatus: string;
  autoGradable: boolean;
  manualReviewRequired: boolean;
  qrSignatureInvalid?: boolean;
  identityResult?: { studentId?: string | null };
  responses: readonly RespuestaCierreJobOmr[];
};

type PaginaEsperadaCierreJobOmr = {
  numeroPagina: number;
  expectedQrText: string;
  tipoPagina?: string;
  preguntas: readonly { numeroPregunta: number }[];
};

type ResolucionCierreJobOmr = {
  sheetSerial: string;
  resolutionReason: string;
};

export type EntradaEvaluarCierreJobOmr = {
  expectedPages: readonly PaginaEsperadaCierreJobOmr[];
  pages: readonly PaginaCierreJobOmr[];
  errors: readonly unknown[];
  reviewResolutions: readonly ResolucionCierreJobOmr[];
  expectedStudentId?: string | null;
};

const OPCIONES_OMR = new Set(['A', 'B', 'C', 'D', 'E']);
const ESTADOS_NO_RESUELTOS = new Set(['ambigua', 'doble_marca', 'tachada']);
const FLAGS_NO_RESUELTAS = new Set(['doble_marca', 'tachada_detectada']);

/**
 * Comprueba el mapa completo antes de permitir el cierre de un job.
 * Una resolución manual cuenta solo si está registrada para esa hoja y la
 * página ya salió de revisión; el estado dudoso original nunca se puntúa.
 */
export function evaluarCierreJobOmr(entrada: EntradaEvaluarCierreJobOmr) {
  const motivos = new Set<string>();
  const paginasEsperadas = entrada.expectedPages.filter((page) => page.tipoPagina !== 'reverso-vacio');
  const numerosEsperados = paginasEsperadas.map((page) => page.numeroPagina);

  if (!numerosEsperados.length ||
    numerosEsperados.some((number) => !Number.isSafeInteger(number) || number <= 0) ||
    new Set(numerosEsperados).size !== numerosEsperados.length) {
    motivos.add('OMR_MAPA_PAGINAS_INVALIDO');
  }
  const preguntasMapa = paginasEsperadas.flatMap((page) => page.preguntas.map((question) => question.numeroPregunta));
  if (!preguntasMapa.length ||
    preguntasMapa.some((number) => !Number.isSafeInteger(number) || number <= 0) ||
    new Set(preguntasMapa).size !== preguntasMapa.length ||
    entrada.expectedPages.some((page) => page.tipoPagina === 'reverso-vacio' && page.preguntas.length > 0)) {
    motivos.add('OMR_MAPA_PREGUNTAS_INVALIDO');
  }
  if (entrada.errors.length > 0) motivos.add('OMR_ERRORES_PENDIENTES');

  const paginasActivas = entrada.pages.filter((page) => page.pageType !== 'reverso-vacio');
  if (!paginasActivas.length) motivos.add('OMR_PAGINAS_AUSENTES');

  const paginaPorNumero = new Map<number, PaginaCierreJobOmr[]>();
  const seriales = new Set<string>();
  for (const page of paginasActivas) {
    const existentes = paginaPorNumero.get(page.pageIndex) ?? [];
    existentes.push(page);
    paginaPorNumero.set(page.pageIndex, existentes);
    if (!page.sheetSerial || seriales.has(page.sheetSerial)) motivos.add('OMR_PAGINA_DUPLICADA');
    if (page.sheetSerial) seriales.add(page.sheetSerial);
    if (!numerosEsperados.includes(page.pageIndex)) motivos.add('OMR_PAGINAS_FUERA_DE_MAPA');
  }

  const resoluciones = new Set(entrada.reviewResolutions
    .filter((resolution) => resolution.sheetSerial && resolution.resolutionReason.trim())
    .map((resolution) => resolution.sheetSerial));

  for (const expected of paginasEsperadas) {
    const pageNumber = expected.numeroPagina;
    const matches = paginaPorNumero.get(pageNumber) ?? [];
    if (matches.length === 0) {
      motivos.add('OMR_PAGINA_FALTANTE');
      continue;
    }
    if (matches.length > 1) {
      motivos.add('OMR_PAGINA_DUPLICADA');
      continue;
    }

    const page = matches[0]!;
    if (page.qrSignatureInvalid === true) motivos.add('OMR_QR_FIRMA_INVALIDA');
    if (!expected.expectedQrText.trim() || page.observedQrText !== expected.expectedQrText) {
      motivos.add('OMR_QR_NO_CORRESPONDE');
    }
    const paginaSinReactivos = expected.preguntas.length === 0 && page.responses.length === 0;
    const manualmenteResuelta = resoluciones.has(page.sheetSerial)
      && page.scanStatus === 'accepted'
      && !page.manualReviewRequired;
    if (page.scanStatus !== 'accepted' || page.manualReviewRequired ||
      (!page.autoGradable && !manualmenteResuelta && !paginaSinReactivos)) {
      motivos.add('OMR_PAGINA_REQUIERE_REVISION');
    }

    const studentId = String(page.identityResult?.studentId ?? '').trim();
    if (!studentId) motivos.add('OMR_IDENTIDAD_NO_VERIFICADA');
    if (entrada.expectedStudentId && studentId !== entrada.expectedStudentId) motivos.add('OMR_IDENTIDAD_DISCREPANTE');

    const preguntasEsperadas = expected.preguntas.map((question) => question.numeroPregunta);
    const preguntasActuales = page.responses.map((response) => response.numeroPregunta);
    if (preguntasEsperadas.some((number) => !Number.isSafeInteger(number) || number <= 0) ||
      new Set(preguntasEsperadas).size !== preguntasEsperadas.length ||
      preguntasActuales.length !== preguntasEsperadas.length ||
      new Set(preguntasActuales).size !== preguntasActuales.length ||
      preguntasActuales.some((number) => !preguntasEsperadas.includes(number))) {
      motivos.add('OMR_RESPUESTAS_INCOMPLETAS');
    }

    for (const response of page.responses) {
      const state = String(response.estadoRespuesta ?? '');
      const option = response.opcion;
      if (!state || ESTADOS_NO_RESUELTOS.has(state)) {
        motivos.add('OMR_RESPUESTA_REQUIERE_REVISION');
        continue;
      }
      if (state === 'manual_review' && !manualmenteResuelta) {
        motivos.add('OMR_RESPUESTA_REQUIERE_REVISION');
      }
      if (state === 'respondida' && (!option || !OPCIONES_OMR.has(option))) {
        motivos.add('OMR_RESPUESTA_NO_VERIFICABLE');
      }
      if (state === 'sin_marca' && option !== null) motivos.add('OMR_RESPUESTA_NO_VERIFICABLE');
      if (!['respondida', 'sin_marca', 'manual_review'].includes(state)) {
        motivos.add('OMR_RESPUESTA_REQUIERE_REVISION');
      }
      if (!manualmenteResuelta && response.flags?.some((flag) => FLAGS_NO_RESUELTAS.has(flag))) {
        motivos.add('OMR_RESPUESTA_REQUIERE_REVISION');
      }
    }
  }

  return { canFinalize: motivos.size === 0, reasonCodes: [...motivos].sort() };
}

/**
 * generacionPlantillas
 *
 * Responsabilidad: encapsular la generación individual y masiva de exámenes,
 * así como las consultas operativas de lotes, sin acoplar la lógica a HTTP.
 */
import { createHash, randomUUID } from 'crypto';
import fs from 'node:fs/promises';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { prisma } from '../../../../infraestructura/baseDatos/sqlite.js';
import { ErrorAplicacion } from '../../../../compartido/errores/errorAplicacion.js';
import { eliminarArchivoExamen, guardarPdfExamen, resolverRutaPdfExamen } from '../../../../infraestructura/archivos/almacenLocal.js';
import { normalizarParaNombreArchivo } from '../../../../compartido/utilidades/texto.js';
import { construirMetadataRetencion } from '../../servicioRetencionExamenes.js';
import { generarPdfExamen } from '../../servicioGeneracionPdf.js';
import { generarVariante } from '../../servicioVariantes.js';
import {
  construirAnswerKeyArtifact,
  construirRecoveryBundle,
  construirRecoveryManifest,
  verificarAnswerKeyArtifact,
  verificarRecoveryBundle,
  verificarRecoveryManifest
} from '../../domain/recoveryManifest.js';
import { resolverNumeroPaginasPlantilla } from '../../domain/resolverNumeroPaginasPlantilla.js';
import { obtenerPreviewArchivadoValidado } from '../../domain/previewArchivado.js';
import { extraerPreguntasUsadasMapaOmr, resolverOmrTemplateId } from '../../domain/templateCanonico.js';
import { esPoolTematicoDeReactivos } from '../../domain/politicaCapacidadReactivos.js';
import { validarPdfConsolidadoLote, validarPdfIndividualLote } from '../../domain/validacionLotePdf.js';
import {
  construirEncabezadoPdf,
  construirFirmaVariante,
  construirMapaVarianteUsadaDesdeOmr,
  construirSnapshotVersionesBlueprint,
  construirFingerprintLayoutPreview,
  construirFingerprintPreguntasPreview,
  construirNombrePdfExamen,
  construirNombrePdfLote,
  construirNombreVisibleExamenLote,
  esEntornoTest,
  excluirReferenciasTecnologiaRetirada,
  generarVarianteDeterminista,
  mapearPreguntasBase,
  normalizarLoteId,
  obtenerPlantillaDocente,
  ordenarPreguntasAleatorio,
  ordenarPreguntasParaCapacidad,
  resolverDocentePdf,
  resolverPaginasObjetivoPreferidas,
  resolverPeriodoPlantillaActivo,
  resolverPreguntasPlantilla,
  resolverTemplateVersionOmr
} from '../../shared/controladorGeneracionPdfShared.js';

const INSTRUCCIONES_OMR_EXTRAORDINARIO = 'Lee cada pregunta y marca una sola opción rellenando por completo el círculo correspondiente. Si cambias tu respuesta, borra la marca anterior antes de seleccionar otra.';

function parsearJsonPersistido<T>(valor: unknown): T | undefined {
  if (typeof valor !== 'string') return valor as T | undefined;
  try {
    return JSON.parse(valor) as T;
  } catch {
    return undefined;
  }
}

async function validarPdfIndividualLoteAplicacion(input: Parameters<typeof validarPdfIndividualLote>[0]) {
  try {
    return await validarPdfIndividualLote(input);
  } catch (error) {
    const validacion = error as Error & { code?: string; detalles?: unknown };
    throw new ErrorAplicacion(
      validacion.code ?? 'LOTE_PDF_INDIVIDUAL_INVALIDO',
      validacion.message || 'El PDF individual del lote no pasó la validación.',
      409,
      validacion.detalles
    );
  }
}

async function validarPdfConsolidadoLoteAplicacion(pdfBytes: Uint8Array, paginasEsperadas: number) {
  try {
    return await validarPdfConsolidadoLote(pdfBytes, paginasEsperadas);
  } catch (error) {
    const validacion = error as Error & { code?: string; detalles?: unknown };
    throw new ErrorAplicacion(
      validacion.code ?? 'LOTE_PDF_CONSOLIDADO_INVALIDO',
      validacion.message || 'El PDF consolidado no pasó la validación.',
      409,
      validacion.detalles
    );
  }
}


type ResultadoGeneracionExamen = Awaited<ReturnType<typeof generarExamenUseCaseInterno>>;
const generacionesIndividualesEnCurso = new Map<string, Promise<ResultadoGeneracionExamen>>();

function recuperarGeneracionIndividual(params: { docenteId: string; plantillaId: string; clientRequestId: string }) {
  return prisma.examenGenerado.findUnique({ where: { id: params.clientRequestId } }).then((raw) => {
    if (!raw) return null;
    if (raw.docenteId !== params.docenteId || raw.plantillaId !== params.plantillaId || raw.origenGeneracion !== 'individual') {
      throw new ErrorAplicacion('IDEMPOTENCY_KEY_CONFLICT', 'clientRequestId ya pertenece a otra generación de examen.', 409);
    }
    const mapaVariante = parsearJsonPersistido<Record<string, unknown>>(raw.mapaVariante);
    const mapaOmr = parsearJsonPersistido(raw.mapaOmr);
    const paginas = parsearJsonPersistido(raw.paginas) ?? [];
    const recoveryManifest = parsearJsonPersistido(raw.recoveryManifest);
    const preguntasIds = Array.isArray((mapaVariante as { ordenPreguntas?: unknown[] } | undefined)?.ordenPreguntas)
      ? (mapaVariante as { ordenPreguntas: string[] }).ordenPreguntas
      : [];
    return {
      examenGenerado: { ...raw, _id: raw.id, mapaVariante, mapaOmr, paginas, recoveryManifest, preguntasIds },
      advertencias: []
    };
  });
}

export async function generarExamenUseCase(params: {
  docenteId: unknown;
  plantillaId: string;
  clientRequestId?: string;
}) {
  const docenteId = String(params.docenteId);
  const clientRequestId = String(params.clientRequestId ?? '').trim();
  if (!clientRequestId) return generarExamenUseCaseInterno(params);

  const clave = `${docenteId}:${clientRequestId}`;
  const existente = await recuperarGeneracionIndividual({ docenteId, plantillaId: params.plantillaId, clientRequestId });
  if (existente) return existente;

  let generacion = generacionesIndividualesEnCurso.get(clave);
  if (!generacion) {
    generacion = generarExamenUseCaseInterno({ ...params, examenGeneradoId: clientRequestId });
    generacionesIndividualesEnCurso.set(clave, generacion);
  }
  try {
    await generacion;
    const recuperada = await recuperarGeneracionIndividual({ docenteId, plantillaId: params.plantillaId, clientRequestId });
    if (recuperada) return recuperada;
    throw new ErrorAplicacion('GENERACION_NO_RECUPERABLE', 'No se encontró el examen generado con la clave solicitada.', 500);
  } catch (error) {
    const existenteTrasConflicto = await recuperarGeneracionIndividual({ docenteId, plantillaId: params.plantillaId, clientRequestId });
    if (existenteTrasConflicto) return existenteTrasConflicto;
    throw error;
  } finally {
    if (generacionesIndividualesEnCurso.get(clave) === generacion) generacionesIndividualesEnCurso.delete(clave);
  }
}

async function generarExamenUseCaseInterno(params: {
  docenteId: unknown;
  plantillaId: string;
  examenGeneradoId?: string;
}) {
  const docId = String(params.docenteId);
  const plantilla = await obtenerPlantillaDocente(docId, params.plantillaId);
  if (plantilla.archivadoEn) {
    throw new ErrorAplicacion('PLANTILLA_ARCHIVADA', 'La plantilla esta archivada', 409);
  }

  const periodo = await resolverPeriodoPlantillaActivo(plantilla as { periodoId?: unknown });
  const docenteDb = await resolverDocentePdf(docId);
  const preguntasResueltas = await resolverPreguntasPlantilla({
    docenteId: docId,
    plantilla: plantilla as any,
    usarBlueprint: true
  });
  let preguntasDb = preguntasResueltas.preguntasDb;
  const { temas } = preguntasResueltas;
  preguntasDb = excluirReferenciasTecnologiaRetirada(periodo?.nombre, preguntasDb).preguntasDb;

  const numeroPaginas = resolverNumeroPaginasPlantilla(plantilla as { numeroPaginas?: unknown; tipo?: unknown });
  const preguntasBase = mapearPreguntasBase(preguntasDb);
  // La tipografía y el interlineado ya no son opciones de la plantilla:
  // todas las generaciones usan el autoajuste dentro de límites legibles.
  // El renderer mantiene la cabecera y la geometría OMR fuera de este ajuste.
  const bookletConfig = {
    ...(plantilla.bookletConfig ?? {}),
    autoFitPages: true,
    autoFitTypography: true,
    enforcePageBudget: true,
    fontScale: 1,
    lineSpacing: 1.1
  };
  const preguntasCandidatas = ordenarPreguntasAleatorio(preguntasBase);
  const mapaVariante = generarVariante(preguntasCandidatas);
  const loteId = randomUUID().split('-')[0].toUpperCase();
  const folio = randomUUID().split('-')[0].toUpperCase();
  const examenGeneradoId = params.examenGeneradoId ?? randomUUID();
  const templateVersionOmr = resolverTemplateVersionOmr({
    docenteId: docId,
    periodoId: plantilla.periodoId,
    plantillaId: plantilla.id
  });
  const omrTemplateId = resolverOmrTemplateId(plantilla.omrConfig?.examTemplateId);

  const resultadoPdf = await generarPdfExamen({
    titulo: plantilla.titulo,
    folio,
    // Este identificador interno se persiste para retención e historial; el
    // QR individual queda ligado al manifiesto y no requiere firma de lote.
    loteId: undefined,
    examId: examenGeneradoId,
    preguntas: preguntasCandidatas,
    mapaVariante,
    tipoExamen: plantilla.tipo as import('../../shared/tiposPdf.js').TipoExamen,
    totalPaginas: numeroPaginas,
    margenMm: plantilla.configuracionPdf?.margenMm ?? 8,
    templateVersion: templateVersionOmr,
    omrTemplateId,
    bookletConfig,
    encabezado: construirEncabezadoPdf({
      periodo,
      docenteDb,
      instrucciones: plantilla.instrucciones,
      incluirPrefijosDocente: true
    })
  });

  const { pdfBytes, paginas, metricasPaginas, mapaOmr, preguntasRestantes } = resultadoPdf;
  const usadosSet = extraerPreguntasUsadasMapaOmr(mapaOmr as never);
  const mapaVarianteUsada = construirMapaVarianteUsadaDesdeOmr(mapaVariante, mapaOmr);
  const snapshotVersiones = construirSnapshotVersionesBlueprint({
    plantilla,
    preguntaIds: mapaVarianteUsada.ordenPreguntas
  });
  const ultima = (Array.isArray(metricasPaginas) ? metricasPaginas : []).find((item) => item.numero === numeroPaginas);
  const fraccionVaciaUltimaPagina = Number(ultima?.fraccionVacia ?? 0);
  const consumioTodas = usadosSet.size >= preguntasDb.length;
  const advertencias: string[] = [];
  const umbralVacioResidual = 0.05;
  const esTest = esEntornoTest();

  if ((preguntasRestantes ?? 0) > 0) {
    if (!esTest) {
      throw new ErrorAplicacion(
        'PAGINAS_INSUFICIENTES_POR_EXCESO',
        `No caben ${preguntasRestantes} pregunta(s) en ${numeroPaginas} pagina(s). Aumenta el numero de paginas.`,
        409,
        { preguntasRestantes, numeroPaginas }
      );
    }
    advertencias.push(`No caben ${preguntasRestantes} pregunta(s) en ${numeroPaginas} pagina(s). Aumenta el numero de paginas.`);
  }
  if (consumioTodas && fraccionVaciaUltimaPagina > 0.5) {
    if (!esTest) {
      throw new ErrorAplicacion(
        'PAGINAS_INSUFICIENTES',
        `No hay suficientes preguntas para llenar ${numeroPaginas} pagina(s). La ultima pagina queda ${(
          fraccionVaciaUltimaPagina * 100
        ).toFixed(0)}% vacia.`,
        409,
        { fraccionVaciaUltimaPagina, numeroPaginas }
      );
    }
    advertencias.push(
      `No hay suficientes preguntas para llenar ${numeroPaginas} pagina(s). La ultima pagina queda ${(fraccionVaciaUltimaPagina * 100).toFixed(0)}% vacia.`
    );
  }
  if (consumioTodas && fraccionVaciaUltimaPagina > umbralVacioResidual) {
    advertencias.push(`La ultima pagina queda ${(fraccionVaciaUltimaPagina * 100).toFixed(0)}% vacia por falta de preguntas.`);
  }

  const nombreArchivo = construirNombrePdfExamen({
    folio,
    loteId,
    materiaNombre: String((periodo as { nombre?: unknown } | null)?.nombre ?? ''),
    temas,
    plantillaTitulo: String(plantilla.titulo ?? '')
  });
  const rutaPdf = await guardarPdfExamen(nombreArchivo, pdfBytes);
  const recoveryManifest = construirRecoveryManifest({
    examId: examenGeneradoId,
    docenteId: docId,
    periodoId: plantilla.periodoId ? String(plantilla.periodoId) : undefined,
    plantillaId: String(plantilla.id),
    loteId,
    folio,
    templateVersion: templateVersionOmr,
    preguntas: preguntasCandidatas,
    mapaVariante: mapaVarianteUsada,
    mapaOmr,
    paginas,
    pdfBytes,
    layoutVersion: 4
  });
  const answerKeyArtifact = construirAnswerKeyArtifact(recoveryManifest);

  const raw = await prisma.examenGenerado.create({
    data: {
      id: examenGeneradoId,
      docenteId: docId,
      periodoId: plantilla.periodoId ? String(plantilla.periodoId) : null,
      plantillaId: String(plantilla.id),
      tipoExamen: String(plantilla.tipo),
      loteId,
      origenGeneracion: 'individual',
      folio,
      estado: 'generado',
      mapaVariante: JSON.stringify(mapaVarianteUsada),
      paginas: JSON.stringify(paginas),
      mapaOmr: JSON.stringify(mapaOmr),
      questionMap: JSON.stringify(snapshotVersiones.questionMap),
      versionSet: JSON.stringify(snapshotVersiones.versionSet),
      previewFingerprint: snapshotVersiones.previewFingerprint,
      rutaPdf,
      retentionStatus: 'active',
      recoveryKeyId: recoveryManifest.keyId,
      recoveryManifestHash: recoveryManifest.manifestHash,
      recoveryManifest: JSON.stringify(recoveryManifest),
      answerKeyArtifact: JSON.stringify(answerKeyArtifact)
    }
  }).catch(async (error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      await eliminarArchivoExamen(rutaPdf).catch(() => undefined);
    }
    throw error;
  });

  await prisma.examenRecoveryManifest.create({
    data: {
      docenteId: docId,
      manifestHash: recoveryManifest.manifestHash,
      nombre: `manifest-${folio}`,
      metadata: JSON.stringify(recoveryManifest)
    }
  });

  let preguntasIds: string[] = [];
  const mvUsada = mapaVarianteUsada as any;
  if (mvUsada && mvUsada.versions) {
    const firstVer = Object.values(mvUsada.versions)[0] as { ordenPreguntas?: string[] };
    if (firstVer && Array.isArray(firstVer.ordenPreguntas)) {
      preguntasIds = firstVer.ordenPreguntas;
    }
  } else if (mvUsada && Array.isArray(mvUsada.ordenPreguntas)) {
    preguntasIds = mvUsada.ordenPreguntas;
  }

  // Preserve the legacy API response shape for existing clients.
  const examenGenerado = {
    ...raw,
    _id: raw.id,
    mapaVariante: mapaVarianteUsada,
    paginas,
    mapaOmr,
    recoveryManifest,
    preguntasIds
  };

  return { examenGenerado, advertencias };
}

const lotesEnGeneracion = new Set<string>();
const etapasLotesGeneracion = new Map<string, 'validando' | 'generando'>();

export async function generarExamenesLoteUseCase(params: {
  docenteId: unknown;
  plantillaId: string;
  confirmarMasivo?: boolean;
  loteId?: string;
  grupo?: string;
  variantPolicy?: 'unique' | 'shared';
  tipoExamen?: 'extraordinario';
  alumnoIds?: string[];
}) {
  const docenteId = String(params.docenteId);
  const loteSolicitado = normalizarLoteId(params.loteId);
  const llave = `${docenteId}:${loteSolicitado || randomUUID()}`;
  if (lotesEnGeneracion.has(llave)) {
    throw new ErrorAplicacion('LOTE_EN_PROGRESO', 'Este lote ya se está generando en esta instancia.', 409);
  }
  lotesEnGeneracion.add(llave);
  try {
    return await generarExamenesLoteUseCaseInterno(params);
  } finally {
    lotesEnGeneracion.delete(llave);
  }
}

async function generarExamenesLoteUseCaseInterno(params: {
  docenteId: unknown;
  plantillaId: string;
  confirmarMasivo?: boolean;
  loteId?: string;
  grupo?: string;
  variantPolicy?: 'unique' | 'shared';
  tipoExamen?: 'extraordinario';
  alumnoIds?: string[];
}) {
  const docId = String(params.docenteId);
  const plantilla = await obtenerPlantillaDocente(docId, params.plantillaId);
  if (!plantilla.periodoId) {
    throw new ErrorAplicacion('PLANTILLA_INVALIDA', 'La plantilla requiere materia (periodoId) para generar en lote', 400);
  }
  const tipoExamen = params.tipoExamen ?? String(plantilla.tipo);
  if (!['parcial', 'global', 'extraordinario'].includes(tipoExamen)) {
    throw new ErrorAplicacion('TIPO_EXAMEN_INVALIDO', 'El tipo de examen no está admitido.', 400);
  }
  if (tipoExamen === 'extraordinario' && (!Array.isArray(params.alumnoIds) || params.alumnoIds.length === 0)) {
    throw new ErrorAplicacion('ALUMNOS_REQUERIDOS', 'Selecciona al menos un alumno para generar el extraordinario.', 400);
  }
  if (tipoExamen !== 'extraordinario' && params.alumnoIds) {
    throw new ErrorAplicacion('SELECCION_ALUMNOS_NO_ADMITIDA', 'La selección individual de alumnos solo está disponible para extraordinarios.', 400);
  }
  if (tipoExamen === 'extraordinario' && params.grupo) {
    throw new ErrorAplicacion('GRUPO_NO_ADMITIDO', 'La selección de grupo se aplica solo a lotes ordinarios.', 400);
  }
  const variantPolicy = params.variantPolicy ?? 'unique';
  if (variantPolicy === 'shared' && tipoExamen === 'extraordinario') {
    throw new ErrorAplicacion('VARIANTE_COMPARTIDA_NO_ADMITIDA', 'La variante compartida solo está disponible para lotes ordinarios por grupo.', 400);
  }
  const esExtraordinarioArchivado = tipoExamen === 'extraordinario' && Boolean(plantilla.archivadoEn);
  if (plantilla.archivadoEn && !esExtraordinarioArchivado) {
    throw new ErrorAplicacion('PLANTILLA_ARCHIVADA', 'Las plantillas archivadas solo admiten extraordinarios del periodo cerrado.', 409);
  }

  const loteIdNormalizado = normalizarLoteId(params.loteId);
  const loteId = loteIdNormalizado || randomUUID().split('-')[0].toUpperCase();
  const artefactoLotePrevio = await prisma.examenLoteArtefactoPdf.findFirst({
    where: { docenteId: docId, loteId },
    select: { archivadoEn: true }
  });
  if (artefactoLotePrevio?.archivadoEn) {
    throw new ErrorAplicacion('LOTE_ARCHIVADO', 'El lote está archivado; restáuralo o genera un lote nuevo.', 409, { loteId });
  }
  let rutaPdfLoteNuevo: string | null = null;

  const periodo = await resolverPeriodoPlantillaActivo(
    plantilla as { periodoId?: unknown },
    { permitirArchivado: esExtraordinarioArchivado, docenteId: docId }
  );
  if (esExtraordinarioArchivado && periodo?.activo !== false) {
    throw new ErrorAplicacion('PLANTILLA_ARCHIVADA', 'El extraordinario requiere una plantilla de una materia archivada.', 409);
  }
  if (!esExtraordinarioArchivado && periodo?.activo === false) {
    throw new ErrorAplicacion('PERIODO_INACTIVO', 'Una materia archivada solo admite extraordinarios con su plantilla archivada.', 409);
  }
  const previewArchivado = esExtraordinarioArchivado
    ? obtenerPreviewArchivadoValidado({
      docenteId: docId,
      periodoId: String(plantilla.periodoId),
      plantillaId: String(plantilla.id)
    })
    : undefined;
  const docenteDb = await resolverDocentePdf(docId);
  const idsExtraordinario = tipoExamen === 'extraordinario' ? new Set(params.alumnoIds ?? []) : null;
  let alumnos: Array<{ id: string; nombreCompleto?: unknown; nombres?: unknown; apellidos?: unknown; grupo?: unknown }>;
  if (idsExtraordinario) {
    if (idsExtraordinario.size !== (params.alumnoIds ?? []).length) {
      throw new ErrorAplicacion('ALUMNOS_DUPLICADOS', 'La selección contiene alumnos duplicados.', 400);
    }
    const alumnosSeleccionados = await prisma.alumno.findMany({
      where: {
        periodoId: String(plantilla.periodoId),
        id: { in: [...idsExtraordinario] },
        ...(esExtraordinarioArchivado ? {} : { activo: true })
      },
      orderBy: [{ ordenLista: 'asc' }, { createdAt: 'asc' }, { matricula: 'asc' }, { id: 'asc' }]
    });
    const alumnosPorId = new Map(alumnosSeleccionados.map((alumno) => [String(alumno.id), alumno]));
    if ([...idsExtraordinario].some((alumnoId) => !alumnosPorId.has(alumnoId))) {
      const estadoRequerido = esExtraordinarioArchivado ? 'pertenecer al periodo de la plantilla' : 'estar activos en la materia de la plantilla';
      throw new ErrorAplicacion('ALUMNOS_NO_VALIDOS', `Todos los alumnos seleccionados deben ${estadoRequerido}.`, 400);
    }
    alumnos = (params.alumnoIds ?? []).map((alumnoId) => alumnosPorId.get(alumnoId)!)
      .sort((a, b) => a.ordenLista - b.ordenLista || a.createdAt.getTime() - b.createdAt.getTime() || a.matricula.localeCompare(b.matricula) || a.id.localeCompare(b.id));
  } else {
    const alumnosActivos = await prisma.alumno.findMany({
      where: { periodoId: String(plantilla.periodoId), activo: true },
      orderBy: [{ ordenLista: 'asc' }, { createdAt: 'asc' }, { matricula: 'asc' }, { id: 'asc' }]
    });
    const gruposActivos = [...new Set(alumnosActivos.map((alumno) => String(alumno.grupo ?? '').trim()).filter(Boolean))];
    const grupo = String(params.grupo ?? '').trim();
    if (grupo && !gruposActivos.includes(grupo)) {
      throw new ErrorAplicacion('GRUPO_NO_VALIDO', 'El grupo seleccionado no tiene alumnos activos en la materia de la plantilla.', 400);
    }
    alumnos = grupo
      ? alumnosActivos.filter((alumno) => String(alumno.grupo ?? '').trim() === grupo)
      : alumnosActivos;
  }
  const grupoLote = tipoExamen === 'extraordinario' ? null : String(params.grupo ?? '').trim() || null;
  const cohorteLoteHash = createHash('sha256')
    .update(`${tipoExamen === 'extraordinario' ? 'extraordinario' : grupoLote ? `grupo:${grupoLote}` : 'materia-completa'}\n${alumnos.map((alumno) => String(alumno.id)).sort().join('\n')}${variantPolicy === 'shared' ? '\nvariant:shared' : ''}`)
    .digest('hex');
  const totalAlumnos = Array.isArray(alumnos) ? alumnos.length : 0;

  if (totalAlumnos === 0) {
    throw new ErrorAplicacion('SIN_ALUMNOS', 'No hay alumnos activos en esta materia', 400);
  }
  if (totalAlumnos > 200 && !params.confirmarMasivo) {
    throw new ErrorAplicacion(
      'CONFIRMAR_MASIVO',
      `Vas a generar ${totalAlumnos} examenes. Reintenta con confirmarMasivo=true para continuar.`,
      400
    );
  }

  if (esExtraordinarioArchivado && !previewArchivado) {
    throw new ErrorAplicacion(
      'PLANTILLA_NO_VALIDADA',
      'Previsualiza el extraordinario y confirma el diseño antes de generar. La vista previa vence a los 10 minutos o al reiniciar el proceso.',
      409,
      { plantillaId: plantilla.id }
    );
  }
  const plantillaParaGeneracion = previewArchivado
    ? {
      ...plantilla,
      blueprintJson: previewArchivado.blueprintJson,
      blueprintStatus: 'ready',
      bookletConfig: previewArchivado.bookletConfig
    }
    : plantilla;
  const blueprintSeedHash = createHash('sha256')
    .update(String(plantillaParaGeneracion.blueprintJson ?? ''))
    .digest('hex');

  const preguntasResueltas = await resolverPreguntasPlantilla({
    docenteId: docId,
    plantilla: plantillaParaGeneracion as any,
    usarBlueprint: true,
    permitirArchivados: esExtraordinarioArchivado,
    // Debe coincidir con la resolución usada por la previsualización. Cuando
    // reactivosObjetivo limita un banco, el orden de la consulta determina el
    // subconjunto y, por tanto, su fingerprint de layout validado.
    ordenarPorRecencia: true
  });
  let preguntasDb = preguntasResueltas.preguntasDb;
  const { temas } = preguntasResueltas;
  preguntasDb = excluirReferenciasTecnologiaRetirada(periodo?.nombre, preguntasDb).preguntasDb;
  // La configuración guardada para extraordinarios debe coincidir con la vista previa.
  const numeroPaginas = esExtraordinarioArchivado
    ? resolverPaginasObjetivoPreferidas(docenteDb, 'extraordinario')
    : resolverNumeroPaginasPlantilla(plantilla as { numeroPaginas?: unknown; tipo?: unknown });
  const omisionesPorCapacidadPermitidas = esExtraordinarioArchivado || esPoolTematicoDeReactivos(plantilla);
  const preguntasBase = mapearPreguntasBase(preguntasDb);
  const bookletConfigPlantilla = (plantillaParaGeneracion.bookletConfig ?? {}) as Record<string, unknown>;
  const omrTemplateId = resolverOmrTemplateId(plantilla.omrConfig?.examTemplateId);
  const layoutFingerprintOmr = `${construirFingerprintLayoutPreview()}|${omrTemplateId}${esExtraordinarioArchivado ? `|extra-duplex-${numeroPaginas}p-v1` : ''}`;
  const layoutValidado = bookletConfigPlantilla.resolvedLayout as {
    version?: number;
    fontScale?: number;
    lineSpacing?: number;
    preguntasFingerprint?: string;
    layoutFingerprint?: string;
    numeroPaginas?: number;
    totalPreguntas?: number;
    temas?: string[];
  } | undefined;
  const fingerprintPreguntasVigente = layoutValidado?.preguntasFingerprint === construirFingerprintPreguntasPreview(preguntasDb);
  // Archivar actualiza updatedAt en los reactivos legacy aunque su contenido no
  // cambie. Para el extraordinario cerrado, resolverPreguntasPlantilla ya
  // verificó el hash de cada versión fijada por el blueprint.
  const blueprintArchivadoVerificado = esExtraordinarioArchivado && Boolean(plantillaParaGeneracion.blueprintJson);
  const layoutVigente = layoutValidado?.version === 1 &&
    (fingerprintPreguntasVigente || blueprintArchivadoVerificado) &&
    layoutValidado.layoutFingerprint === layoutFingerprintOmr &&
    Number(layoutValidado.numeroPaginas) === numeroPaginas &&
    Number(layoutValidado.totalPreguntas) === preguntasBase.length &&
    JSON.stringify(layoutValidado.temas ?? []) === JSON.stringify(temas) &&
    Number.isFinite(Number(layoutValidado.fontScale)) &&
    Number.isFinite(Number(layoutValidado.lineSpacing));
  if (!layoutVigente) {
    throw new ErrorAplicacion(
      'PLANTILLA_NO_VALIDADA',
      'La plantilla no tiene una previsualización PDF válida para el banco actual. Previsualiza el PDF antes de generar el paquete.',
      409,
      { plantillaId: plantilla.id, numeroPaginas, totalPreguntas: preguntasBase.length }
    );
  }
  const bookletConfig = {
    ...bookletConfigPlantilla,
    targetPages: numeroPaginas,
    // En producción masiva se consume la configuración ya validada de la
    // plantilla. No se ejecuta el auto-fit ni se prueban variantes de layout.
    autoFitPages: false,
    autoFitTypography: false,
    enforcePageBudget: true,
    fontScale: Number(layoutValidado?.fontScale),
    lineSpacing: Number(layoutValidado?.lineSpacing)
  };
  const templateVersionOmr = resolverTemplateVersionOmr({
    docenteId: docId,
    periodoId: plantilla.periodoId,
    plantillaId: plantilla.id
  });

  // El conjunto de reactivos también forma parte de la plantilla. El lote no
  // hace una previsualización técnica para decidir qué preguntas conservar:
  // imprime exactamente las preguntas resueltas desde ella.
  const preguntasBaseLote = preguntasBase;
  const reactivosTotalesLote = preguntasBaseLote.length;
  if (reactivosTotalesLote === 0) {
    throw new ErrorAplicacion('SIN_PREGUNTAS', 'No se pudo determinar el set de preguntas del lote', 409);
  }

  const alumnosIdsActivos = new Set(alumnos.map((alumno) => String((alumno as { id?: unknown }).id ?? '')));
  const examenesPrevios = await prisma.examenGenerado.findMany({
    where: { docenteId: docId, loteId },
    orderBy: { generadoEn: 'asc' }
  });
  let paginasPorExamenLote: number | null = null;
  const examenPrevioPorAlumno = new Map<string, (typeof examenesPrevios)[number]>();
  const pdfPrevioPorAlumno = new Map<string, Uint8Array>();
  const manifiestoPrevioPorAlumno = new Map<string, ReturnType<typeof construirRecoveryManifest>>();
  const preguntasIdsEsperadas = new Set(preguntasBaseLote.map((pregunta) => String(pregunta.id)));

  for (const examenPrevio of examenesPrevios) {
    const alumnoId = String(examenPrevio.alumnoId ?? '');
    const tipoExamenPrevio = String(examenPrevio.tipoExamen ?? plantilla.tipo);
    if (
      !alumnoId ||
      !alumnosIdsActivos.has(alumnoId) ||
      examenPrevio.plantillaId !== String(plantilla.id) ||
      (idsExtraordinario && !idsExtraordinario.has(alumnoId)) ||
      tipoExamenPrevio !== tipoExamen ||
      examenPrevio.cohorteLoteHash !== cohorteLoteHash
    ) {
      throw new ErrorAplicacion(
        'LOTE_REANUDACION_INCOMPATIBLE',
        'El lote previo no coincide con la plantilla, el tipo o la lista de alumnos; no se mezclaron ni regeneraron sus exámenes.',
        409,
        { loteId, examenId: examenPrevio.id }
      );
    }
    if (!['generado', 'generando', 'fallido'].includes(String(examenPrevio.estado))) {
      throw new ErrorAplicacion('LOTE_REANUDACION_INCOMPATIBLE', 'El estado persistido del lote no permite reanudarlo.', 409, { loteId });
    }
    if (examenPrevioPorAlumno.has(alumnoId)) {
      throw new ErrorAplicacion('LOTE_ALUMNO_DUPLICADO', 'El lote contiene más de un examen para el mismo alumno.', 409, { loteId, alumnoId });
    }

    const mapaVariantePrevio = parsearJsonPersistido<{ ordenPreguntas?: unknown[] }>(examenPrevio.mapaVariante);
    const preguntaIdsPrevias = (mapaVariantePrevio?.ordenPreguntas ?? []).map((id) => String(id));
    if (
      preguntaIdsPrevias.length === 0 ||
      preguntaIdsPrevias.length > preguntasIdsEsperadas.size ||
      new Set(preguntaIdsPrevias).size !== preguntaIdsPrevias.length ||
      preguntaIdsPrevias.some((id) => !preguntasIdsEsperadas.has(id))
    ) {
      throw new ErrorAplicacion('LOTE_REANUDACION_BANCO_CAMBIADO', 'El banco del lote cambió desde su generación parcial.', 409, { loteId, alumnoId });
    }
    const snapshotPrevio = construirSnapshotVersionesBlueprint({ plantilla: plantillaParaGeneracion, preguntaIds: preguntaIdsPrevias });
    if (!examenPrevio.previewFingerprint || examenPrevio.previewFingerprint !== snapshotPrevio.previewFingerprint) {
      throw new ErrorAplicacion('LOTE_REANUDACION_PLANTILLA_CAMBIADA', 'La plantilla o sus versiones cambiaron desde la generación parcial.', 409, { loteId, alumnoId });
    }

    const mapaOmrPrevio = parsearJsonPersistido<{ paginas?: import('../../shared/tiposPdf.js').PaginaOmr[] }>(examenPrevio.mapaOmr);
    const manifiestoPrevio = parsearJsonPersistido<Parameters<typeof verificarRecoveryManifest>[0]>(examenPrevio.recoveryManifest);
    if (
      !mapaOmrPrevio?.paginas ||
      !manifiestoPrevio ||
      !verificarRecoveryManifest(manifiestoPrevio) ||
      manifiestoPrevio.folio !== examenPrevio.folio ||
      manifiestoPrevio.loteId !== loteId
    ) {
      throw new ErrorAplicacion('LOTE_REANUDACION_MANIFIESTO_INVALIDO', 'No se pudo verificar la evidencia de recuperación del lote.', 409, { loteId, alumnoId });
    }
    if (!examenPrevio.rutaPdf) {
      throw new ErrorAplicacion('LOTE_REANUDACION_PDF_AUSENTE', 'Falta un PDF individual requerido para reanudar el lote.', 409, { loteId, alumnoId });
    }
    let bytesPrevios: Uint8Array;
    try {
      bytesPrevios = await fs.readFile(examenPrevio.rutaPdf);
    } catch {
      throw new ErrorAplicacion('LOTE_REANUDACION_PDF_AUSENTE', 'No se pudo leer un PDF individual requerido para reanudar el lote.', 409, { loteId, alumnoId });
    }
    const pdfPrevioValidado = await validarPdfIndividualLoteAplicacion({
      pdfBytes: bytesPrevios,
      paginasMaximas: numeroPaginas,
      preguntasEsperadas: preguntaIdsPrevias.length,
      folio: String(examenPrevio.folio),
      mapaOmr: mapaOmrPrevio as never
    });
    if (paginasPorExamenLote !== null && paginasPorExamenLote !== pdfPrevioValidado.paginas) {
      throw new ErrorAplicacion('LOTE_PAGINACION_INCONSISTENTE', 'Los exámenes previos del lote no tienen el mismo número de páginas.', 409, { loteId });
    }
    paginasPorExamenLote = pdfPrevioValidado.paginas;
    examenPrevioPorAlumno.set(alumnoId, examenPrevio);
    pdfPrevioPorAlumno.set(alumnoId, bytesPrevios);
    manifiestoPrevioPorAlumno.set(alumnoId, manifiestoPrevio as ReturnType<typeof construirRecoveryManifest>);
  }

  const firmasVariantesLote = new Set<string>();
  for (const examenPrevio of examenesPrevios) {
    const mapaVariantePrevio = parsearJsonPersistido<Parameters<typeof construirFirmaVariante>[0]>(examenPrevio.mapaVariante);
    if (mapaVariantePrevio) firmasVariantesLote.add(construirFirmaVariante(mapaVariantePrevio));
  }
  let varianteCompartida: { preguntas: typeof preguntasBaseLote; mapaVariante: ReturnType<typeof generarVariante> } | null = null;
  if (variantPolicy === 'shared' && examenesPrevios.length > 0) {
    const mapasPrevios = examenesPrevios.map((examen) => parsearJsonPersistido<ReturnType<typeof generarVariante>>(examen.mapaVariante));
    if (mapasPrevios.some((mapa) => !mapa)) {
      throw new ErrorAplicacion('LOTE_VARIANTE_COMPARTIDA_INCONSISTENTE', 'El lote no conserva mapas verificables para reanudarlo en modo compartido.', 409, { loteId });
    }
    const seedCompartida = `${loteId}:${cohorteLoteHash}:${blueprintSeedHash}:shared`;
    const preguntasCanonicas = ordenarPreguntasParaCapacidad(preguntasBaseLote, seedCompartida);
    const mapaCanonico = generarVarianteDeterminista(preguntasCanonicas, seedCompartida);
    const preguntasPorId = new Map(preguntasBaseLote.map((pregunta) => [String(pregunta.id), pregunta]));
    const opcionesCompartidas: Record<string, number[]> = {};
    let mapasValidos = true;
    for (const mapa of mapasPrevios) {
      const ids = mapa!.ordenPreguntas;
      if (ids.length === 0 || ids.some((id) => !preguntasPorId.has(String(id)))) {
        mapasValidos = false;
        break;
      }
      for (const id of ids) {
        const ordenGuardado = mapa!.ordenOpcionesPorPregunta?.[id];
        const ordenPrevio = opcionesCompartidas[id];
        if (!Array.isArray(ordenGuardado) || (ordenPrevio && (ordenPrevio.length !== ordenGuardado.length || ordenPrevio.some((opcion, indice) => opcion !== ordenGuardado[indice])))) {
          mapasValidos = false;
          break;
        }
        opcionesCompartidas[id] = ordenGuardado;
      }
      if (!mapasValidos) break;
    }
    if (!mapasValidos) {
      throw new ErrorAplicacion('LOTE_VARIANTE_COMPARTIDA_INCONSISTENTE', 'Los mapas guardados no coinciden con una clave compartida verificable.', 409, { loteId });
    }
    varianteCompartida = {
      preguntas: preguntasCanonicas,
      mapaVariante: {
        ordenPreguntas: mapaCanonico.ordenPreguntas,
        ordenOpcionesPorPregunta: { ...mapaCanonico.ordenOpcionesPorPregunta, ...opcionesCompartidas }
      }
    };
  }
  const maxIntentosVarianteUnica = Math.min(36, Math.max(10, totalAlumnos * 2));

  const prepararExamenSinAlumno = async (alumno: { id: string; nombreCompleto?: unknown; nombres?: unknown; apellidos?: unknown; grupo?: unknown }) => {
    for (let intento = 0; intento < maxIntentosVarianteUnica; intento += 1) {
      const examenGeneradoId = randomUUID();
      const semillaExamenBase = `${loteId}:${cohorteLoteHash}:${String(alumno.id)}:${blueprintSeedHash}`;
      // En shared el orden por alumno solo se usa cuando la variante común no cabe.
      // Debe sobrevivir igual a reintentos internos y reanudaciones del mismo lote.
      const semillaExamen = variantPolicy === 'shared'
        ? semillaExamenBase
        : `${semillaExamenBase}:${intento}`;
      let preguntasCandidatas: typeof preguntasBaseLote;
      let mapaVariante: ReturnType<typeof generarVariante>;
      if (variantPolicy === 'shared') {
        if (!varianteCompartida) {
          const seedCompartida = `${loteId}:${cohorteLoteHash}:${blueprintSeedHash}:shared`;
          const questions = ordenarPreguntasParaCapacidad(preguntasBaseLote, seedCompartida);
          varianteCompartida = { preguntas: questions, mapaVariante: generarVarianteDeterminista(questions, seedCompartida) };
        }
        // `shared` shares each question's option order, not a fixed question
        // sequence/count. Traverse the pool with the student's stable seed so
        // the physical page budget can produce per-exam counts while remaining
        // reproducible for retries of this loteId.
        preguntasCandidatas = ordenarPreguntasParaCapacidad(preguntasBaseLote, semillaExamen);
        mapaVariante = {
          ordenPreguntas: preguntasCandidatas.map((pregunta) => pregunta.id),
          ordenOpcionesPorPregunta: varianteCompartida.mapaVariante.ordenOpcionesPorPregunta
        };
      } else {
        // Un extraordinario desde una plantilla archivada es una generación
        // nueva: conserva intacta la fuente archivada, pero adapta su selección
        // al presupuesto físico con una semilla reproducible por alumno.
        preguntasCandidatas = ordenarPreguntasParaCapacidad(preguntasBaseLote, semillaExamen);
        // La previsualización validada fija el blueprint y su contenido, pero
        // cada alumno conserva una variante reproducible propia del lote.
        mapaVariante = generarVarianteDeterminista(preguntasCandidatas, semillaExamen);
      }
      const esUltimoIntentoVariante = intento + 1 >= maxIntentosVarianteUnica;
      const folio = randomUUID().split('-')[0].toUpperCase();
      try {
        const parametrosRender = {
          titulo: esExtraordinarioArchivado ? 'Examen Extraordinario' : construirNombreVisibleExamenLote(plantilla.titulo),
          folio,
          loteId,
          examId: examenGeneradoId,
          preguntas: preguntasCandidatas,
          mapaVariante,
          tipoExamen: tipoExamen as import('../../shared/tiposPdf.js').TipoExamen,
          totalPaginas: numeroPaginas,
          margenMm: plantilla.configuracionPdf?.margenMm ?? 8,
          templateVersion: templateVersionOmr,
          omrTemplateId,
          bookletConfig: {
            ...bookletConfig,
            enforcePageBudget: true,
            allowCapacityProbe: true,
            distribuirEnPaginasObjetivo: true
          },
          encabezado: construirEncabezadoPdf({
            periodo,
            docenteDb,
            instrucciones: esExtraordinarioArchivado ? INSTRUCCIONES_OMR_EXTRAORDINARIO : plantilla.instrucciones,
            incluirPrefijosDocente: true,
            alumno
          })
        };
        let render = await generarPdfExamen(parametrosRender);
        if (variantPolicy === 'shared' && render.preguntasRestantes > 0 && varianteCompartida) {
          preguntasCandidatas = ordenarPreguntasParaCapacidad(preguntasBaseLote, semillaExamen);
          mapaVariante = {
            ordenPreguntas: preguntasCandidatas.map((pregunta) => pregunta.id),
            ordenOpcionesPorPregunta: varianteCompartida.mapaVariante.ordenOpcionesPorPregunta
          };
          render = await generarPdfExamen({ ...parametrosRender, preguntas: preguntasCandidatas, mapaVariante });
        }
        if (render.preguntasRestantes > 0 && !omisionesPorCapacidadPermitidas) {
          throw new ErrorAplicacion(
            'CONJUNTO_FIJO_NO_CABE',
            `El conjunto fijo omite ${render.preguntasRestantes} reactivo(s) en el presupuesto de ${numeroPaginas} páginas. Ajusta la selección o la plantilla antes de generar el lote.`,
            409,
            { preguntasNoIncluidasPorCapacidad: render.preguntasRestantes, reactivosDisponibles: preguntasBaseLote.length, numeroPaginas }
          );
        }
        let preguntasPersistidas = preguntasCandidatas;
        const mapaVarianteUsada = construirMapaVarianteUsadaDesdeOmr(mapaVariante, render.mapaOmr);
        const reactivosNoIncluidosPorCapacidad = render.preguntasRestantes;
        if (render.preguntasRestantes > 0) {
          const preguntasPorId = new Map(preguntasCandidatas.map((pregunta) => [pregunta.id, pregunta]));
          preguntasPersistidas = mapaVarianteUsada.ordenPreguntas
            .map((id) => preguntasPorId.get(id))
            .filter((pregunta): pregunta is (typeof preguntasCandidatas)[number] => Boolean(pregunta));
          if (preguntasPersistidas.length === 0) {
            throw new ErrorAplicacion('EXAMEN_SIN_REACTIVOS_LEGIBLES', 'Ningún reactivo cabe dentro del presupuesto físico con geometría OMR segura.', 409, { numeroPaginas });
          }
        }
        const { pdfBytes, paginas, mapaOmr } = render;
        const snapshotVersiones = construirSnapshotVersionesBlueprint({
          plantilla: plantillaParaGeneracion,
          preguntaIds: mapaVarianteUsada.ordenPreguntas
        });
        const reactivosUsados = Array.isArray(mapaVarianteUsada.ordenPreguntas) ? mapaVarianteUsada.ordenPreguntas.length : 0;
        if (reactivosUsados + reactivosNoIncluidosPorCapacidad !== preguntasCandidatas.length || reactivosUsados !== preguntasPersistidas.length || paginas.length !== numeroPaginas) {
          throw new ErrorAplicacion(
            'LOTE_VARIANTE_INCONSISTENTE',
            `No se pudo validar la variante de ${reactivosUsados} reactivos en exactamente ${numeroPaginas} páginas.`,
            409,
            { preguntasNoIncluidasPorCapacidad: reactivosNoIncluidosPorCapacidad, reactivosUsados, preguntasSeleccionadas: preguntasPersistidas.length, reactivosDisponibles: reactivosTotalesLote, paginasRenderizadas: paginas.length, numeroPaginas }
          );
        }

        const resumenIndividual = await validarPdfIndividualLoteAplicacion({
          pdfBytes,
          paginasMaximas: numeroPaginas,
          preguntasEsperadas: reactivosUsados,
          folio,
          mapaOmr
        });

        if (paginasPorExamenLote !== null && paginasPorExamenLote !== resumenIndividual.paginas) {
          if (!esUltimoIntentoVariante) continue;
          throw new ErrorAplicacion('LOTE_PAGINACION_INCONSISTENTE', 'No se pudo generar el mismo número de páginas para cada examen del lote.', 409, {
            loteId,
            paginasPrevias: paginasPorExamenLote,
            paginasGeneradas: resumenIndividual.paginas
          });
        }

        const firmaVariante = construirFirmaVariante(mapaVarianteUsada);
        if (variantPolicy === 'unique' && firmasVariantesLote.has(firmaVariante) && !esUltimoIntentoVariante) continue;

        const nombreArchivo = construirNombrePdfExamen({
          folio,
          loteId,
          materiaNombre: String((periodo as { nombre?: unknown } | null)?.nombre ?? ''),
          temas,
          plantillaTitulo: String(plantilla.titulo ?? '')
        });
        const recoveryManifest = construirRecoveryManifest({
          examId: examenGeneradoId,
          docenteId: docId,
          periodoId: plantilla.periodoId ? String(plantilla.periodoId) : undefined,
          plantillaId: String(plantilla.id),
          loteId,
          folio,
          templateVersion: templateVersionOmr,
          preguntas: preguntasPersistidas,
          mapaVariante: mapaVarianteUsada,
          mapaOmr,
          paginas,
          pdfBytes,
          layoutVersion: 4
        });
        if (paginasPorExamenLote === null) paginasPorExamenLote = resumenIndividual.paginas;
        firmasVariantesLote.add(firmaVariante);

        return {
          examenGeneradoId,
          folio,
          pdfBytes,
          recoveryManifest,
          nombreArchivo,
          mapaVarianteUsada,
          paginas,
          mapaOmr,
          snapshotVersiones
        };
      } catch (error) {
        const msg = String((error as { message?: unknown }).message ?? '');
        if (msg.includes('E11000') && msg.toLowerCase().includes('folio')) {
          continue;
        }
        throw error;
      }
    }
    throw new ErrorAplicacion('FOLIO_COLISION', 'No se pudo generar un folio unico', 500);
  };

  const persistirExamenPreparado = async (
    alumno: { id: string },
    preparado: Awaited<ReturnType<typeof prepararExamenSinAlumno>>
  ) => {
    const rutaPdf = await guardarPdfExamen(preparado.nombreArchivo, preparado.pdfBytes);
    try {
      const examenGenerado = await prisma.$transaction(async (tx) => {
        const examen = await tx.examenGenerado.create({
          data: {
            id: preparado.examenGeneradoId,
            docenteId: docId,
            periodoId: plantilla.periodoId ? String(plantilla.periodoId) : null,
            plantillaId: String(plantilla.id),
            tipoExamen,
            cohorteLoteHash,
            alumnoId: String(alumno.id),
            loteId,
            origenGeneracion: 'lote',
            folio: preparado.folio,
            estado: 'generando',
            mapaVariante: JSON.stringify(preparado.mapaVarianteUsada),
            paginas: JSON.stringify(preparado.paginas),
            mapaOmr: JSON.stringify(preparado.mapaOmr),
            questionMap: JSON.stringify(preparado.snapshotVersiones.questionMap),
            versionSet: JSON.stringify(preparado.snapshotVersiones.versionSet),
            previewFingerprint: preparado.snapshotVersiones.previewFingerprint,
            rutaPdf,
            retentionStatus: 'active',
            recoveryKeyId: preparado.recoveryManifest.keyId,
            recoveryManifestHash: preparado.recoveryManifest.manifestHash,
            recoveryManifest: JSON.stringify(preparado.recoveryManifest),
            answerKeyArtifact: JSON.stringify(construirAnswerKeyArtifact(preparado.recoveryManifest))
          }
        });
        await tx.examenRecoveryManifest.create({
          data: {
            docenteId: docId,
            manifestHash: preparado.recoveryManifest.manifestHash,
            nombre: `manifest-${preparado.folio}`,
            metadata: JSON.stringify(preparado.recoveryManifest)
          }
        });
        return examen;
      });
      return { examenGenerado, pdfBytes: preparado.pdfBytes, recoveryManifest: preparado.recoveryManifest };
    } catch (error) {
      await eliminarArchivoExamen(rutaPdf);
      throw error;
    }
  };

  const examenesGenerados: Array<{ _id: string; folio: string; generadoEn: Date }> = [];
  const pdfsLote: Uint8Array[] = [];
  const recoveryManifests: Array<ReturnType<typeof construirRecoveryManifest>> = [];
  const examenesPreparadosPorAlumno = new Map<string, Awaited<ReturnType<typeof prepararExamenSinAlumno>>>();
  const claveEtapaLote = `${docId}:${loteId}`;
  etapasLotesGeneracion.set(claveEtapaLote, 'validando');
  let alumnoEnValidacion: (typeof alumnos)[number] | undefined;
  try {
    // Preflight completo: renderizar y validar cada variante exacta antes de
    // guardar folios, manifiestos, PDFs definitivos o exámenes en SQLite.
    for (let indice = 0; indice < totalAlumnos; indice += 1) {
      const alumno = alumnos[indice] as { id: string; nombreCompleto?: unknown; nombres?: unknown; apellidos?: unknown; grupo?: unknown };
      const alumnoId = String(alumno.id);
      if (examenPrevioPorAlumno.has(alumnoId)) continue;
      alumnoEnValidacion = alumno;
      const preparado = await prepararExamenSinAlumno(alumno);
      examenesPreparadosPorAlumno.set(alumnoId, preparado);
    }
  } catch (error) {
    etapasLotesGeneracion.delete(claveEtapaLote);
    const errorOriginal = error as { codigo?: unknown; code?: unknown; message?: unknown; detalles?: unknown };
    const alumnoId = String(alumnoEnValidacion?.id ?? '');
    const nombreAlumno = String(alumnoEnValidacion?.nombreCompleto ?? [alumnoEnValidacion?.nombres, alumnoEnValidacion?.apellidos].filter(Boolean).join(' ') ?? '').trim();
    const mensajeOriginal = String(errorOriginal.message ?? 'No se pudo validar el PDF individual.');
    const codigoOriginal = String(errorOriginal.codigo ?? errorOriginal.code ?? 'LOTE_PREFLIGHT_INVALIDO');
    const accionSugerida = codigoOriginal === 'LOTE_CANTIDAD_PAGINAS_INVALIDA'
      ? 'Ajusta reactivos o páginas de la plantilla, actualiza su vista previa y vuelve a validar.'
      : 'Corrige la plantilla o sus datos y vuelve a validar antes de iniciar el lote.';
    throw new ErrorAplicacion(
      codigoOriginal,
      `${nombreAlumno ? `No se pudo validar el examen de ${nombreAlumno}. ` : ''}${mensajeOriginal} ${accionSugerida}`,
      409,
      {
        ...(errorOriginal.detalles && typeof errorOriginal.detalles === 'object' ? errorOriginal.detalles as Record<string, unknown> : {}),
        etapa: 'prevalidacion',
        loteId,
        alumnoId: alumnoId || undefined,
        accionSugerida
      }
    );
  }

  etapasLotesGeneracion.set(claveEtapaLote, 'generando');
  try {
    if (examenesPrevios.length > 0) {
      await prisma.examenGenerado.updateMany({
        where: { docenteId: docId, loteId },
        data: { estado: 'generando' }
      });
    }
  } catch (error) {
    etapasLotesGeneracion.delete(claveEtapaLote);
    throw error;
  }

  try {
    for (let indice = 0; indice < totalAlumnos; indice += 1) {
      const alumno = alumnos[indice] as { id: string; nombreCompleto?: unknown; nombres?: unknown; apellidos?: unknown; grupo?: unknown };
      const alumnoId = String(alumno.id);
      const examenExistente = examenPrevioPorAlumno.get(alumnoId);
      const preparado = examenesPreparadosPorAlumno.get(alumnoId);
      const resultado = examenExistente
        ? {
            examenGenerado: examenExistente,
            pdfBytes: pdfPrevioPorAlumno.get(alumnoId),
            recoveryManifest: manifiestoPrevioPorAlumno.get(alumnoId)
          }
        : preparado
          ? await persistirExamenPreparado(alumno, preparado)
          : null;
      if (!resultado) {
        throw new ErrorAplicacion('LOTE_ARTEFACTO_INCOMPLETO', 'No se pudo recuperar un examen prevalidado del lote.', 409, { loteId, alumnoId });
      }
      if (!resultado.pdfBytes || !resultado.recoveryManifest) {
        throw new ErrorAplicacion('LOTE_ARTEFACTO_INCOMPLETO', 'Falta un PDF o manifiesto requerido para consolidar el lote.', 409, { loteId, alumnoId });
      }
      examenPrevioPorAlumno.set(alumnoId, resultado.examenGenerado);
      pdfPrevioPorAlumno.set(alumnoId, resultado.pdfBytes);
      manifiestoPrevioPorAlumno.set(alumnoId, resultado.recoveryManifest);
      examenesGenerados.push({
        _id: String(resultado.examenGenerado.id),
        folio: String(resultado.examenGenerado.folio),
        generadoEn: resultado.examenGenerado.generadoEn
      });
      pdfsLote.push(resultado.pdfBytes);
      recoveryManifests.push(resultado.recoveryManifest);
    }
    if (examenPrevioPorAlumno.size !== totalAlumnos) {
      throw new ErrorAplicacion('LOTE_COHORTE_INCOMPLETA', 'El lote no contiene exactamente un examen por alumno activo.', 409, { loteId, totalAlumnos });
    }
    if (paginasPorExamenLote === null || pdfsLote.length !== totalAlumnos) {
      throw new ErrorAplicacion('LOTE_PAGINACION_NO_VERIFICABLE', 'No se pudo establecer una paginación uniforme para cada examen.', 409, { loteId, totalAlumnos });
    }
  } catch (error) {
    await prisma.examenGenerado.updateMany({
      where: { docenteId: docId, loteId, estado: 'generando' },
      data: { estado: 'fallido' }
    }).catch(() => undefined);
    etapasLotesGeneracion.delete(claveEtapaLote);
    throw error;
  }

  let recoveryBundleIdPersistido: string | undefined;
  let recoveryBundleHashFinal: string | undefined;
  try {
  if (recoveryManifests.length > 0) {
    const recoveryBundle = construirRecoveryBundle({
      loteId,
      docenteId: docId,
      periodoId: plantilla.periodoId ? String(plantilla.periodoId) : undefined,
      plantillaId: String(plantilla.id),
      templateVersion: templateVersionOmr,
      manifests: recoveryManifests
    });
    const bundleExistente = await prisma.examenRecoveryBundle.findUnique({ where: { bundleHash: recoveryBundle.bundleHash } });
    const bundlePersistido = bundleExistente ?? await prisma.examenRecoveryBundle.create({
      data: {
        docenteId: docId,
        bundleHash: recoveryBundle.bundleHash,
        nombre: `bundle-${loteId}`,
        metadata: JSON.stringify(recoveryBundle)
      }
    });
    const bundleMetadata = parsearJsonPersistido<ReturnType<typeof construirRecoveryBundle>>(bundlePersistido.metadata);
    if (
      bundlePersistido.docenteId !== docId ||
      bundlePersistido.bundleHash !== recoveryBundle.bundleHash ||
      !bundleMetadata ||
      bundleMetadata.bundleHash !== recoveryBundle.bundleHash ||
      !verificarRecoveryBundle(bundleMetadata)
    ) {
      throw new ErrorAplicacion('LOTE_RECOVERY_BUNDLE_PERSISTENCIA_INVALIDA', 'El bundle de clave, orden y mapas OMR no se guardó íntegro.', 409, { loteId });
    }
    await prisma.$transaction(async (tx) => {
      for (const manifest of recoveryManifests) {
        const answerKeyArtifact = construirAnswerKeyArtifact(manifest, recoveryBundle.bundleHash);
        await tx.examenGenerado.update({
          where: { id: manifest.examId },
          data: {
            recoveryBundleId: bundlePersistido.id,
            recoveryBundleHash: recoveryBundle.bundleHash,
            answerKeyArtifact: JSON.stringify(answerKeyArtifact)
          }
        });
      }
    });
    recoveryBundleIdPersistido = bundlePersistido.id;
    recoveryBundleHashFinal = recoveryBundle.bundleHash;
  }

  let lotePdfUrl: string | undefined;
  if (pdfsLote.length > 0) {
    const lotePdf = await PDFDocument.create();
    for (const bytes of pdfsLote) {
      const src = await PDFDocument.load(bytes);
      const pages = await lotePdf.copyPages(src, src.getPageIndices());
      pages.forEach((page) => lotePdf.addPage(page));
    }
    const loteBytes = Buffer.from(await lotePdf.save());
    const paginasTotalesLote = totalAlumnos * paginasPorExamenLote!;
    const resumenPdf = await validarPdfConsolidadoLoteAplicacion(loteBytes, paginasTotalesLote);
    const loteSafe = normalizarParaNombreArchivo(loteId, { maxLen: 16 }) || loteId;
    const nombreArchivo = construirNombrePdfLote({
      loteId: loteSafe,
      materiaNombre: String((periodo as { nombre?: unknown } | null)?.nombre ?? ''),
      plantillaTitulo: String(plantilla.titulo ?? ''),
      totalExamenes: totalAlumnos,
      grupos: [...new Set(alumnos.map((alumno) => String(alumno.grupo ?? '').trim()).filter(Boolean))]
    });
    rutaPdfLoteNuevo = await guardarPdfExamen(nombreArchivo, loteBytes);
    const pdfEscrito = await fs.readFile(rutaPdfLoteNuevo);
    const hashPdfEscrito = createHash('sha256').update(pdfEscrito).digest('hex');
    if (hashPdfEscrito !== resumenPdf.sha256) {
      throw new ErrorAplicacion('LOTE_PDF_PERSISTENCIA_INVALIDA', 'El PDF consolidado escrito en almacenamiento no coincide con la huella calculada.', 409, { loteId });
    }
    await prisma.$executeRaw`
      INSERT INTO examen_lote_artefactos_pdf
        (id, docenteId, loteId, plantillaId, archivoNombre, sha256, totalPaginas, totalExamenes, createdAt, updatedAt)
      VALUES
        (${randomUUID()}, ${docId}, ${loteId}, ${String(plantilla.id)}, ${nombreArchivo}, ${resumenPdf.sha256}, ${resumenPdf.paginas}, ${totalAlumnos}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT(docenteId, loteId) DO UPDATE SET
        plantillaId = excluded.plantillaId,
        archivoNombre = excluded.archivoNombre,
        sha256 = excluded.sha256,
        totalPaginas = excluded.totalPaginas,
        totalExamenes = excluded.totalExamenes,
        updatedAt = CURRENT_TIMESTAMP
    `;
    const artefactoPersistido = await prisma.examenLoteArtefactoPdf.findFirst({
      where: { docenteId: docId, loteId },
      select: { archivoNombre: true, sha256: true, totalPaginas: true, totalExamenes: true, archivadoEn: true }
    });
    const examenesAntesDeCompletar = await prisma.examenGenerado.findMany({
      where: { docenteId: docId, loteId },
      select: {
        id: true,
        folio: true,
        estado: true,
        recoveryBundleId: true,
        recoveryBundleHash: true,
        recoveryManifestHash: true,
        recoveryManifest: true,
        answerKeyArtifact: true
      }
    });
    const manifestPorId = new Map(recoveryManifests.map((manifest) => [manifest.examId, manifest]));
    const recoveryAssociationsValid = Boolean(
      recoveryBundleIdPersistido &&
      recoveryBundleHashFinal &&
      examenesAntesDeCompletar.every((examen) => {
        const manifestEsperado = manifestPorId.get(String(examen.id));
        const manifestPersistido = parsearJsonPersistido<Parameters<typeof verificarRecoveryManifest>[0]>(examen.recoveryManifest);
        const artifactPersistido = parsearJsonPersistido<ReturnType<typeof construirAnswerKeyArtifact>>(examen.answerKeyArtifact);
        return Boolean(
          manifestEsperado &&
          manifestPersistido &&
          manifestPersistido.manifestHash === manifestEsperado.manifestHash &&
          manifestPersistido.examId === String(examen.id) &&
          manifestPersistido.folio === String(examen.folio).toUpperCase() &&
          examen.recoveryManifestHash === manifestEsperado.manifestHash &&
          examen.recoveryBundleId === recoveryBundleIdPersistido &&
          examen.recoveryBundleHash === recoveryBundleHashFinal &&
          verificarAnswerKeyArtifact(artifactPersistido as never, manifestPersistido, recoveryBundleHashFinal)
        );
      })
    );
    const registroPersistidoValido = Boolean(
      artefactoPersistido &&
      artefactoPersistido.archivadoEn === null &&
      artefactoPersistido.archivoNombre === nombreArchivo &&
      artefactoPersistido.sha256 === resumenPdf.sha256 &&
      Number(artefactoPersistido.totalPaginas) === resumenPdf.paginas &&
      Number(artefactoPersistido.totalExamenes) === totalAlumnos &&
      examenesAntesDeCompletar.length === totalAlumnos &&
      examenesAntesDeCompletar.every((examen) => examen.estado === 'generando') &&
      recoveryAssociationsValid
    );
    if (!registroPersistidoValido) {
      throw new ErrorAplicacion('LOTE_HISTORIAL_PERSISTENCIA_INVALIDA', 'El historial del lote no coincide con los exámenes y el PDF validados.', 409, {
        loteId,
        examenesRegistrados: examenesAntesDeCompletar.length,
        examenesEsperados: totalAlumnos
      });
    }
    await prisma.examenGenerado.updateMany({
      where: { docenteId: docId, loteId },
      data: { estado: 'generado' }
    });
    const examenesCompletados = await prisma.examenGenerado.count({
      where: { docenteId: docId, loteId, estado: 'generado' }
    });
    if (examenesCompletados !== totalAlumnos) {
      throw new ErrorAplicacion('LOTE_HISTORIAL_INCOMPLETO', 'El historial no confirmó todos los exámenes del lote como generados.', 409, {
        loteId,
        examenesRegistrados: examenesCompletados,
        examenesEsperados: totalAlumnos
      });
    }
    const pdfFinal = await fs.readFile(resolverRutaPdfExamen(nombreArchivo));
    if (createHash('sha256').update(pdfFinal).digest('hex') !== resumenPdf.sha256) {
      throw new ErrorAplicacion('LOTE_PDF_PERSISTENCIA_INVALIDA', 'La huella del PDF consolidado cambió antes de confirmar el lote.', 409, { loteId });
    }
    etapasLotesGeneracion.delete(claveEtapaLote);
    lotePdfUrl = `/examenes/generados/lote/${encodeURIComponent(loteSafe)}/pdf`;
    return {
      loteId,
      variantPolicy,
      totalAlumnos,
      examenesGenerados,
      lotePdfUrl,
      pdfSha256: resumenPdf.sha256,
      totalPaginas: resumenPdf.paginas,
      paginasPorExamen: paginasPorExamenLote,
      recoveryBundleHash: recoveryBundleHashFinal
    };
  }

  throw new ErrorAplicacion('LOTE_PDF_VACIO', 'No se generaron PDFs individuales para consolidar.', 409, { loteId });
  } catch (error) {
    await prisma.examenGenerado.updateMany({
      where: { docenteId: docId, loteId, estado: 'generando' },
      data: { estado: 'fallido' }
    }).catch(() => undefined);
    if (rutaPdfLoteNuevo && !artefactoLotePrevio) {
      const artefactoRegistrado = await prisma.examenLoteArtefactoPdf.findFirst({
        where: { docenteId: docId, loteId },
        select: { id: true }
      }).catch(() => null);
      if (!artefactoRegistrado) await eliminarArchivoExamen(rutaPdfLoteNuevo).catch(() => undefined);
    }
    etapasLotesGeneracion.delete(claveEtapaLote);
    throw error;
  }
}

export async function obtenerProgresoGeneracionLoteUseCase(params: {
  docenteId: unknown;
  loteId: string;
  plantillaId?: string;
  grupo?: string;
  totalEsperado?: number;
}) {
  const docId = String(params.docenteId);
  const lote = normalizarLoteId(params.loteId);
  if (!lote) {
    throw new ErrorAplicacion('LOTE_INVALIDO', 'Lote invalido', 400);
  }

  const artefactoLote = await prisma.examenLoteArtefactoPdf.findFirst({
    where: { docenteId: docId, loteId: lote },
    select: {
      archivadoEn: true,
      archivoNombre: true,
      sha256: true,
      totalPaginas: true,
      totalExamenes: true
    }
  });
  if (artefactoLote?.archivadoEn) {
    return {
      loteId: lote,
      totalEsperado: 0,
      generados: 0,
      fallidos: 0,
      porcentaje: 100,
      completado: true,
      estado: 'archivado' as const,
      archivadoEn: artefactoLote.archivadoEn.toISOString()
    };
  }

  let totalEsperado = 0;
  if (Number.isSafeInteger(params.totalEsperado) && Number(params.totalEsperado) > 0) {
    totalEsperado = Math.min(Number(params.totalEsperado), 500);
  } else if (params.plantillaId) {
    const raw = await prisma.examenPlantilla.findFirst({
      where: { id: params.plantillaId, docenteId: docId }
    });
    if (raw && raw.periodoId) {
      totalEsperado = await prisma.alumno.count({
        where: {
          periodoId: raw.periodoId,
          activo: true,
          ...(typeof params.grupo === 'string' && params.grupo.trim() ? { grupo: params.grupo.trim() } : {})
        }
      });
    }
  }

  const [generados, listos, fallidos, totalRegistrados] = await Promise.all([
    prisma.examenGenerado.count({ where: { docenteId: docId, loteId: lote, archivadoEn: null } }),
    prisma.examenGenerado.count({ where: { docenteId: docId, loteId: lote, archivadoEn: null, estado: 'generado' } }),
    prisma.examenGenerado.count({ where: { docenteId: docId, loteId: lote, archivadoEn: null, estado: 'fallido' } }),
    prisma.examenGenerado.count({ where: { docenteId: docId, loteId: lote } })
  ]);
  const porcentajeBase = totalEsperado > 0 ? Math.round((generados / totalEsperado) * 100) : 0;
  const porcentaje = Math.max(0, Math.min(100, porcentajeBase));
  const loteRegistrado = Boolean(
    artefactoLote &&
    artefactoLote.archivoNombre &&
    /^[a-f0-9]{64}$/i.test(String(artefactoLote.sha256 ?? '')) &&
    Number(artefactoLote.totalExamenes) === totalRegistrados &&
    Number(artefactoLote.totalExamenes) > 0 &&
    Number(artefactoLote.totalPaginas) > 0 &&
    Number(artefactoLote.totalPaginas) % Number(artefactoLote.totalExamenes) === 0
  );
  let artefactoVerificado = false;
  if (loteRegistrado && artefactoLote) {
    try {
      const bytesPersistidos = await fs.readFile(resolverRutaPdfExamen(artefactoLote.archivoNombre));
      artefactoVerificado = createHash('sha256').update(bytesPersistidos).digest('hex') === String(artefactoLote.sha256).toLowerCase();
    } catch {
      artefactoVerificado = false;
    }
  }
  const completado = totalEsperado > 0 &&
    totalRegistrados === totalEsperado &&
    listos === totalEsperado &&
    generados === totalEsperado &&
    loteRegistrado &&
    artefactoVerificado &&
    Number(artefactoLote?.totalExamenes) === totalEsperado;
  const etapaActual = etapasLotesGeneracion.get(`${docId}:${lote}`);
  const estado = etapaActual ?? (
    fallidos > 0 || (listos === totalEsperado && totalEsperado > 0 && !completado)
      ? 'fallido'
      : completado
        ? 'completado'
        : generados > 0
          ? 'generando'
          : 'iniciando'
  );

  return {
    loteId: lote,
    totalEsperado,
    generados,
    fallidos,
    porcentaje,
    completado,
    estado,
    loteRegistrado,
    artefactoVerificado,
    pdfSha256: artefactoLote?.sha256 ?? null,
    totalPaginas: artefactoLote?.totalPaginas ?? null
  };
}

export async function descargarPdfLoteUseCase(params: {
  docenteId: unknown;
  loteId: string;
}) {
  const docId = String(params.docenteId);
  const lote = normalizarLoteId(params.loteId);
  if (!lote) {
    throw new ErrorAplicacion('LOTE_INVALIDO', 'Lote invalido', 400);
  }

  const artefactoArchivado = await prisma.examenLoteArtefactoPdf.findFirst({
    where: { docenteId: docId, loteId: lote },
    select: { archivadoEn: true }
  });
  if (artefactoArchivado?.archivadoEn) {
    throw new ErrorAplicacion('LOTE_ARCHIVADO', 'El PDF consolidado está archivado; restáuralo antes de descargar.', 410, { loteId: lote });
  }

  const examenesDelLote = await prisma.examenGenerado.findMany({
    where: { docenteId: docId, loteId: lote },
    orderBy: { generadoEn: 'asc' }
  });
  if (examenesDelLote.length === 0) {
    throw new ErrorAplicacion('LOTE_NO_ENCONTRADO', 'No se encontraron exámenes para este lote.', 404, { loteId: lote });
  }
  if (examenesDelLote.some((examen) => examen.estado !== 'generado')) {
    throw new ErrorAplicacion('LOTE_NO_COMPLETO', 'El paquete no está listo: la generación o validación del lote sigue incompleta.', 409, {
      loteId: lote,
      examenesListos: examenesDelLote.filter((examen) => examen.estado === 'generado').length,
      examenesEsperados: examenesDelLote.length
    });
  }

  const examenLote = await prisma.examenGenerado.findFirst({
    where: { docenteId: docId, loteId: lote },
    orderBy: { generadoEn: 'desc' }
  });
  if (examenLote) {
    const retention = construirMetadataRetencion(examenLote);
    if (retention.retentionStatus === 'artifacts_purged') {
      throw new ErrorAplicacion(
        'EXAMEN_ARTIFACTOS_EXPURGADOS',
        'Los artefactos de este lote fueron expurgados por política de retención.',
        410,
        retention
      );
    }
  }

  const plantillaId = examenLote?.plantillaId || undefined;
  const periodoId = examenLote?.periodoId || undefined;

  const [plantilla, periodo, totalExamenes] = await Promise.all([
    plantillaId
      ? prisma.examenPlantilla.findUnique({ where: { id: plantillaId } })
      : Promise.resolve(null),
    periodoId
      ? prisma.periodo.findUnique({ where: { id: periodoId } })
      : Promise.resolve(null),
    prisma.examenGenerado.count({ where: { docenteId: docId, loteId: lote } })
  ]);

  const artefactos = await prisma.$queryRaw<Array<{ archivoNombre: string; sha256: string; totalPaginas: number; totalExamenes: number }>>`
    SELECT archivoNombre, sha256, totalPaginas, totalExamenes
    FROM examen_lote_artefactos_pdf
    WHERE docenteId = ${docId} AND loteId = ${lote}
    LIMIT 1
  `;
  const artefactoPersistido = artefactos[0];
  const alumnosDelLote = await prisma.alumno.findMany({
    where: { id: { in: examenesDelLote.map((examen) => examen.alumnoId).filter((id): id is string => Boolean(id)) } },
    select: { grupo: true }
  });
  const fileNameCalculado = construirNombrePdfLote({
    loteId: lote,
    materiaNombre: String(periodo?.nombre ?? ''),
    plantillaTitulo: String(plantilla?.titulo ?? ''),
    totalExamenes: Number(totalExamenes ?? 0),
    grupos: [...new Set(alumnosDelLote.map((alumno) => String(alumno.grupo ?? '').trim()).filter(Boolean))]
  });
  const fileName = artefactoPersistido?.archivoNombre || fileNameCalculado;
  const ruta = resolverRutaPdfExamen(fileName);
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(ruta);
  } catch {
    throw new ErrorAplicacion('PDF_NO_DISPONIBLE', 'PDF de lote no disponible', 404, { docenteId: docId });
  }
  let paginasPorExamen: number;
  if (artefactoPersistido) {
    const paginasValidas = Number(artefactoPersistido.totalPaginas);
    const examenesValidos = Number(artefactoPersistido.totalExamenes);
    if (examenesValidos !== examenesDelLote.length || !Number.isInteger(paginasValidas) || paginasValidas % examenesValidos !== 0) {
      throw new ErrorAplicacion('LOTE_PDF_INTEGRIDAD_INVALIDA', 'El manifiesto del paquete tiene conteos incompatibles con el lote.', 409, { loteId: lote });
    }
    paginasPorExamen = paginasValidas / examenesValidos;
  } else {
    const conteosPorExamen = examenesDelLote.map((examen) => {
      const mapa = parsearJsonPersistido<{ paginas?: unknown[] }>(examen.mapaOmr);
      return Array.isArray(mapa?.paginas) ? mapa.paginas.length : 0;
    });
    paginasPorExamen = conteosPorExamen[0] ?? 0;
    if (!Number.isInteger(paginasPorExamen) || paginasPorExamen < 1 || conteosPorExamen.some((conteo) => conteo !== paginasPorExamen)) {
      throw new ErrorAplicacion('LOTE_PAGINACION_NO_VERIFICABLE', 'El historial no permite comprobar que todos los exámenes tengan la misma paginación.', 409, { loteId: lote });
    }
  }
  if (!Number.isInteger(paginasPorExamen) || paginasPorExamen < 1) {
    throw new ErrorAplicacion('LOTE_PDF_INTEGRIDAD_INVALIDA', 'La paginación persistida del lote no es válida.', 409, { loteId: lote, paginasPorExamen });
  }
  const resumenPdf = await validarPdfConsolidadoLoteAplicacion(buffer, examenesDelLote.length * paginasPorExamen);
  if (artefactoPersistido && (
    artefactoPersistido.sha256 !== resumenPdf.sha256 ||
    Number(artefactoPersistido.totalPaginas) !== resumenPdf.paginas ||
    Number(artefactoPersistido.totalExamenes) !== examenesDelLote.length
  )) {
    throw new ErrorAplicacion('LOTE_PDF_INTEGRIDAD_INVALIDA', 'El archivo del paquete no coincide con la huella o el conteo persistido.', 409, {
      loteId: lote,
      huellaCoincide: artefactoPersistido.sha256 === resumenPdf.sha256,
      paginasArchivo: resumenPdf.paginas,
      paginasRegistradas: artefactoPersistido.totalPaginas,
      examenesArchivo: examenesDelLote.length,
      examenesRegistrados: artefactoPersistido.totalExamenes
    });
  }
  await prisma.examenGenerado.updateMany({
    where: { docenteId: docId, loteId: lote, id: { in: examenesDelLote.map((examen) => examen.id) } },
    data: { descargadoEn: new Date() }
  });
  return { buffer, fileName, pdfSha256: artefactoPersistido?.sha256 ?? resumenPdf.sha256, totalPaginas: resumenPdf.paginas };
}

export async function descargarZipLoteUseCase(params: { docenteId: unknown; loteId: string }) {
  const docId = String(params.docenteId);
  const lote = normalizarLoteId(params.loteId);
  if (!lote) throw new ErrorAplicacion('LOTE_INVALIDO', 'Lote invalido', 400);

  const artefacto = await prisma.examenLoteArtefactoPdf.findFirst({
    where: { docenteId: docId, loteId: lote },
    select: { archivadoEn: true, totalExamenes: true, archivoNombre: true }
  });
  if (artefacto?.archivadoEn) {
    throw new ErrorAplicacion('LOTE_ARCHIVADO', 'El lote está archivado; restáuralo antes de descargar.', 410, { loteId: lote });
  }

  const examenes = await prisma.examenGenerado.findMany({
    where: { docenteId: docId, loteId: lote },
    orderBy: { generadoEn: 'asc' }
  });
  if (!examenes.length) throw new ErrorAplicacion('LOTE_NO_ENCONTRADO', 'No se encontraron exámenes para este lote.', 404, { loteId: lote });
  if (artefacto && Number(artefacto.totalExamenes) !== examenes.length) {
    throw new ErrorAplicacion('LOTE_ZIP_CONTEO_INVALIDO', 'El registro del lote no coincide con sus exámenes individuales.', 409, {
      loteId: lote,
      examenesRegistrados: Number(artefacto.totalExamenes),
      examenesEncontrados: examenes.length
    });
  }
  if (examenes.some((examen) => examen.estado !== 'generado')) {
    throw new ErrorAplicacion('LOTE_NO_COMPLETO', 'El ZIP no está listo: el lote contiene exámenes incompletos.', 409, {
      loteId: lote,
      examenesListos: examenes.filter((examen) => examen.estado === 'generado').length,
      examenesEsperados: examenes.length
    });
  }
  const folios = examenes.map((examen) => String(examen.folio ?? '').trim());
  if (folios.some((folio) => !folio) || new Set(folios).size !== folios.length) {
    throw new ErrorAplicacion('LOTE_FOLIOS_INVALIDOS', 'El lote contiene folios vacíos o duplicados; no se puede crear un ZIP seguro.', 409, { loteId: lote });
  }

  const archivos = new Set<string>();
  const zip = new JSZip();
  let paginasPorExamen: number | undefined;
  for (const examen of examenes) {
    const retention = construirMetadataRetencion(examen);
    if (retention.retentionStatus === 'artifacts_purged') {
      throw new ErrorAplicacion('EXAMEN_ARTIFACTOS_EXPURGADOS', 'Falta un PDF individual del lote por política de retención.', 410, {
        loteId: lote,
        folio: examen.folio,
        ...retention
      });
    }
    if (!examen.rutaPdf) {
      throw new ErrorAplicacion('PDF_NO_DISPONIBLE', 'El registro no tiene ruta para su PDF individual.', 409, { loteId: lote, folio: examen.folio });
    }

    const mapa = parsearJsonPersistido<{ paginas?: Array<{ preguntas?: unknown[] }> }>(examen.mapaOmr);
    const paginasOmr = Array.isArray(mapa?.paginas) ? mapa.paginas : [];
    const preguntasEsperadas = paginasOmr.reduce((total, pagina) => total + (Array.isArray(pagina.preguntas) ? pagina.preguntas.length : 0), 0);
    if (!paginasOmr.length || preguntasEsperadas < 1) {
      throw new ErrorAplicacion('LOTE_MAPA_PAGINAS_INVALIDO', 'El mapa OMR guardado no permite comprobar un PDF individual.', 409, {
        loteId: lote,
        folio: examen.folio
      });
    }

    let pdfBytes: Buffer;
    try {
      pdfBytes = await fs.readFile(examen.rutaPdf);
    } catch {
      throw new ErrorAplicacion('PDF_NO_DISPONIBLE', 'Falta un PDF individual del lote; no se creó el ZIP.', 409, { loteId: lote, folio: examen.folio });
    }
    const recoveryManifest = parsearJsonPersistido<Parameters<typeof verificarRecoveryManifest>[0]>(examen.recoveryManifest);
    if (
      !recoveryManifest ||
      !verificarRecoveryManifest(recoveryManifest) ||
      recoveryManifest.examId !== String(examen.id) ||
      recoveryManifest.docenteId !== docId ||
      recoveryManifest.loteId !== lote ||
      recoveryManifest.folio !== String(examen.folio).toUpperCase() ||
      JSON.stringify(recoveryManifest.mapaOmrSnapshot) !== JSON.stringify(mapa)
    ) {
      throw new ErrorAplicacion('LOTE_MANIFIESTO_INVALIDO', 'El manifiesto firmado no corresponde al PDF, folio, lote o mapa OMR guardado.', 409, {
        loteId: lote,
        folio: examen.folio
      });
    }
    const sha256Fuente = recoveryManifest.traceability.sourcePdfSha256?.toUpperCase();
    const sha256Actual = createHash('sha256').update(pdfBytes).digest('hex').toUpperCase();
    if (!sha256Fuente || sha256Fuente !== sha256Actual) {
      throw new ErrorAplicacion('LOTE_PDF_HASH_INVALIDO', 'El PDF individual no coincide con el hash cubierto por su manifiesto firmado.', 409, {
        loteId: lote,
        folio: examen.folio
      });
    }
    const resumen = await validarPdfIndividualLoteAplicacion({
      pdfBytes,
      paginasMaximas: paginasOmr.length,
      preguntasEsperadas,
      folio: String(examen.folio),
      mapaOmr: { paginas: paginasOmr as never[] }
    });
    if (paginasPorExamen !== undefined && resumen.paginas !== paginasPorExamen) {
      throw new ErrorAplicacion('LOTE_PAGINACION_NO_UNIFORME', 'Los exámenes del lote tienen diferente número de páginas.', 409, {
        loteId: lote,
        folio: examen.folio,
        paginasEsperadas: paginasPorExamen,
        paginasEncontradas: resumen.paginas
      });
    }
    paginasPorExamen = resumen.paginas;
    const nombreArchivo = `${normalizarParaNombreArchivo(String(examen.folio), { maxLen: 48 }) || `examen-${examen.id}`}.pdf`;
    if (archivos.has(nombreArchivo.toLocaleLowerCase('es-MX'))) {
      throw new ErrorAplicacion('LOTE_NOMBRES_ARCHIVO_DUPLICADOS', 'Los folios producen nombres duplicados dentro del ZIP.', 409, { loteId: lote });
    }
    archivos.add(nombreArchivo.toLocaleLowerCase('es-MX'));
    zip.file(nombreArchivo, pdfBytes);
  }

  const [plantilla, periodo] = await Promise.all([
    examenes[0]?.plantillaId ? prisma.examenPlantilla.findUnique({ where: { id: String(examenes[0].plantillaId) } }) : null,
    examenes[0]?.periodoId ? prisma.periodo.findUnique({ where: { id: String(examenes[0].periodoId) } }) : null
  ]);
  const nombrePaquetePdf = artefacto?.archivoNombre || construirNombrePdfLote({
    loteId: lote,
    materiaNombre: String(periodo?.nombre ?? ''),
    plantillaTitulo: String(plantilla?.titulo ?? ''),
    totalExamenes: examenes.length,
    grupos: [...new Set((await prisma.alumno.findMany({
      where: { id: { in: examenes.map((examen) => examen.alumnoId).filter((id): id is string => Boolean(id)) } },
      select: { grupo: true }
    })).map((alumno) => String(alumno.grupo ?? '').trim()).filter(Boolean))]
  });
  const fileName = nombrePaquetePdf.replace(/\.pdf$/i, '.zip');
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  await prisma.examenGenerado.updateMany({
    where: { docenteId: docId, loteId: lote, id: { in: examenes.map((examen) => examen.id) } },
    data: { descargadoEn: new Date() }
  });
  return { buffer, fileName, totalExamenes: examenes.length, totalPaginas: examenes.length * (paginasPorExamen ?? 0), paginasPorExamen };
}

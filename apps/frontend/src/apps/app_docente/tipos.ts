/**
 * tipos
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
export type Docente = {
  id: string;
  nombreCompleto: string;
  nombres?: string;
  apellidos?: string;
  correo: string;
  imagenPerfil?: string;
  roles?: string[];
  permisos?: string[];
  tieneContrasena?: boolean;
  tieneGoogle?: boolean;
  capacidadesIntegraciones?: {
    oauthGoogleBackend?: boolean;
    snapshotGoogleDisponible?: boolean;
    classroomBackend?: boolean;
    smtpBackend?: boolean;
    requireGoogleOAuth?: boolean;
    passwordLoginAllowed?: boolean;
  };
  preferenciasPdf?: {
    institucion?: string;
    lema?: string;
    paginasPorTipo?: { parcial: number; global: number; extraordinario: number };
    logos?: { izquierdaPath?: string; derechaPath?: string };
  };
  retencionParcialesArchivadosMeses?: 3 | 6 | 12 | null;
};

export type Alumno = {
  _id: string;
  matricula: string;
  nombreCompleto: string;
  periodoId?: string;
  nombres?: string;
  apellidos?: string;
  correo?: string;
  grupo?: string;
  activo?: boolean;
  createdAt?: string;
};

export type Periodo = {
  _id: string;
  nombre: string;
  fechaInicio?: string;
  fechaFin?: string;
  grupos?: string[];
  activo?: boolean;
  tienePortada?: boolean;
  createdAt?: string;
  archivadoEn?: string;
  resumenArchivado?: {
    alumnos?: number;
    bancoPreguntas?: number;
    plantillas?: number;
    examenesGenerados?: number;
    calificaciones?: number;
    codigosAcceso?: number;
  };
};

export type Plantilla = {
  _id: string;
  titulo: string;
  tipo: 'parcial' | 'global';
  numeroPaginas: number;
  reactivosObjetivo?: number;
  defaultVersionCount?: number;
  answerKeyMode?: 'digital' | 'scan_sheet';
  bookletConfig?: {
    targetPages?: number;
    densityMode?: 'balanced' | 'compact' | 'relaxed';
    autoFitPages?: boolean;
    allowImages?: boolean;
    imageBudgetPolicy?: 'strict' | 'balanced';
    headerStyle?: 'institutional' | 'compact';
    logos?: { izquierdaPath?: string; derechaPath?: string };
    fontScale?: number;
    lineSpacing?: number;
    separateCoverPage?: boolean;
  };
  omrConfig?: {
    examTemplateId?: 'omr-canonical-1.0.0' | 'omr-canonical-v4' | 'omr-inline-exam-v1';
    sheetFamilyCode?: string;
    sheetRevisionId?: string;
    prefillMode?: 'none' | 'roster' | 'per-student';
    identityMode?: 'qr_plus_bubbled_id';
    allowBlankGenericSheets?: boolean;
    ignoreUnusedTrailingQuestions?: boolean;
    captureMode?: 'pdf_and_mobile';
  };
  periodoId?: string;
  archivadoEn?: string;
  preguntasIds?: string[];
  temas?: string[];
  instrucciones?: string;
  createdAt?: string;
};

export type PreviewPlantilla = {
  // Clasico (previsualizar plantilla tradicional)
  plantillaId?: string;
  layoutConfirmado?: boolean;
  numeroPaginas?: number;
  totalDisponibles?: number;
  totalUsados?: number;
  fuentesExtraordinario?: string[];
  totalPreguntasFuente?: number;
  preguntasOmitidasPorFormato?: number;
  preguntasOmitidasPorOmr?: Array<{ id: string; enunciado: string; problemas: string[] }>;
  fraccionVaciaUltimaPagina?: number;
  advertencias?: string[];
  conteoPorTema?: Array<{ tema: string; disponibles: number }>;
  temasDisponiblesEnMateria?: Array<{ tema: string; disponibles: number }>;
  paginas?: Array<{
    numero: number;
    preguntasDel: number;
    preguntasAl: number;
    elementos: string[];
    preguntas: Array<{ numero: number; id: string; tieneImagen: boolean; enunciadoCorto: string }>;
  }>;

  // Contrato OMR canónico (previsualización de assessment)
  omrRuntimeVersion?: 4;
  assessmentTemplateId?: string;
  questionCount?: number;
  proposedGenerationSeed?: string;
  previewFingerprint?: string;
  recommendedSheetFamily?: string;
  previewState?: 'ready' | 'warning' | 'blocked';
  bookletPreview?: {
    pagesConfigured: number;
    pagesEstimated: number;
    questionsPerPage: number[];
    imageHeavyQuestions: Array<{ id: string; numero: number }>;
    layoutWarnings: string[];
    pdfUrl?: string;
  };
  omrSheetPreview?: {
    familyCode: string;
    familyRevision: number;
    questionCapacity: number;
    questionsUsed: number;
    unusedQuestionsIgnored: number;
    studentIdDigits: number;
    versionBubbleCount: number;
    identityMode: 'qr_plus_bubbled_id';
    pdfUrl?: string;
  };
  diagnostics?: {
    bookletDensityScore: number;
    omrReadabilityScore: number;
    anchorFootprintRatio: number;
    qrFootprintRatio: number;
    bubbleSpacingScore: number;
    pagesWithLowDensity: number[];
    hardLayoutWarnings: string[];
  };
  blockingIssues?: string[];
  warnings?: string[];
};

export type GeneratedAssessmentDetalle = {
  assessment: {
    _id: string;
    folio: string;
    generationSeed: string;
    previewFingerprint: string;
    bookletPdfUrl?: string;
    omrSheetPdfUrl?: string;
    studentPacketZipUrl?: string;
    answerKeyUrl?: string;
    manifestUrl?: string;
    versionSet: Array<{ versionCode: string; questionCount: number }>;
    statisticsSummary: {
      sheetCount: number;
      studentPacketCount: number;
      versionCount: number;
    };
  };
  sheetInstances: Array<{
    sheetSerial: string;
    pageIndex: number;
    versionCode?: string;
    studentBinding?: {
      alumnoId?: string | null;
      studentId?: string | null;
      studentName?: string | null;
    };
  }>;
  statisticsSummary?: {
    sheetCount?: number;
    studentPacketCount?: number;
    versionCount?: number;
    warnings?: string[];
  };
  versionSet?: Array<{ versionCode: string; questionCount: number }>;
  studentPacketArtifacts?: Array<{
    alumnoId?: string | null;
    studentId?: string | null;
    studentName?: string | null;
    sheetSerial: string;
    versionCode: string;
    path?: string;
    fileName?: string;
  }>;
};

export type OmrJobDetalle = {
  jobId: string;
  loteId?: string | null;
  sourceType: 'pdf' | 'image_batch' | 'camera_capture';
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'finalized';
  automaticGrade?: {
    status: 'processing' | 'saved' | 'already_recorded' | 'needs_review' | 'failed';
    calificacionId?: string;
    aciertos?: number;
    totalReactivos?: number;
    calificacionExamen?: string;
    reasonCodes?: string[];
  };
  pagesTotal: number;
  pagesProcessed: number;
  blindReviewMode?: boolean;
  sharedFormCopies?: boolean;
  sharedSubmissions?: Array<{ submissionId: string; formExamId: string; formFolio: string; sourceFileId: string; pageIndexes: number[]; status: 'ready' | 'needs_review'; studentId: string | null; studentName: string | null }>;
  sharedCandidates?: Array<{ id: string; nombreCompleto: string; matricula: string; grupo: string | null }>;
  summary?: {
    blindReviewRequired?: number;
    packages?: number;
    accepted?: number;
    needsReview?: number;
    rejected?: number;
    autoGradable?: number;
    sheets?: number;
    averageScore?: number;
    finalizedAt?: string;
    automaticGrades?: {
      saved: number;
      processing: number;
      alreadyRecorded: number;
      failed: number;
      needsReview: number;
    };
    results?: Array<{
      sheetSerial: string;
      studentId?: string | null;
      versionCode?: string | null;
      confidence?: number;
      autoGradable?: boolean;
      scoreResult?: {
        totalPreguntas: number;
        correctas: number;
        contestadas: number;
        invalidas: number;
        porcentaje: number;
      };
    }>;
  };
  pages: Array<{
    sheetSerial: string;
    pageIndex: number;
    pageType?: 'examen' | 'reverso-vacio';
    scanStatus: 'accepted' | 'needs_review' | 'rejected' | 'ignored';
    confidence: number;
    autoGradable?: boolean;
    manualReviewRequired?: boolean;
    sourceFileId?: string;
    sourceFileName?: string;
    sourcePage?: number;
    examId?: string;
    folio?: string;
    examPage?: number;
    submissionId?: string;
    identitySource?: 'qr' | 'manual';
    resolutionReason?: string;
    humanReview?: {
      method: 'visual_original_capture';
      reviewedAt: string;
      reviewerAttested?: true;
      independentOfOmr: true;
      omrPredictionsHidden: true;
    };
    groundTruthReview?: {
      humanReview: {
        method: 'visual_original_capture';
        reviewedAt: string;
        reviewerAttested?: true;
        independentOfOmr: true;
        omrPredictionsHidden: true;
      };
      bonusVisible?: boolean;
      responses: Array<{
        numeroPregunta: number;
        opcion: string | null;
        tipoMarcaManual: 'valid' | 'blank' | 'double' | 'smudge';
        selectedOptions: Array<'A' | 'B' | 'C' | 'D' | 'E'>;
        estadoRespuesta: 'manual_review';
      }>;
    };
    ocrSuggestion?: {
      generatedAssessmentId: string;
      folio: string;
      examPage: number;
      confidence: number;
      source?: 'ocr_two_position_consensus';
      matchingPositions?: 2;
    };
    scoreResult?: {
      totalPreguntas: number;
      correctas: number;
      contestadas: number;
      invalidas: number;
      porcentaje: number;
    };
    identityResult?: {
      studentId?: string | null;
      studentName?: string | null;
    };
    versionResult?: {
      versionCode?: string | null;
    };
    responses: RespuestaRevisionOmr[];
    exceptions?: Array<{
      code: string;
      severity: 'info' | 'warning' | 'blocking';
      message: string;
      recommendedAction?: string;
    }>;
  }>;
  packages?: Array<{
    id: string;
    fileName: string;
    status: 'complete' | 'needs_review' | string;
    pageCount: number;
    course: string;
    subject: string;
    partial: string;
    teacher: string;
    student: string;
    group: string;
    folio: string;
    submissionId?: string;
  }>;
  autoGrading?: {
    clientRequestId: string;
    status: 'processing' | 'completed' | 'partial';
    startedAt: string;
    completedAt?: string;
    results: Array<{
      examId?: string;
      folio?: string;
      alumnoId?: string | null;
      status: 'graded' | 'already_graded' | 'requires_review' | 'batch_error' | string;
      gradeId?: string;
      correct?: number;
      total?: number;
      bonusText?: string;
      gradeText?: string;
      readBackVerified?: boolean;
      code?: string;
      message?: string;
    }>;
  };
  autoGradingAvailable?: boolean;
  autoGradingGateReason?: string | null;
  files?: Array<{ id: string; nombre: string; bytes: number; pages: number; sha256: string }>;
  candidateExams?: Array<{
    id: string;
    folio: string;
    studentName: string;
    group: string;
    pages: number[];
    totalQuestions?: number;
    templateVersion?: number;
    variantHashes?: string[];
    answerKeyHashes?: string[];
    variantVerified?: boolean;
    answerKeySnapshotVerified?: boolean;
    answerKeySnapshotQuestions?: number;
  }>;
  errors?: Array<{ fileName?: string; code: string }>;
  reviewResolutions?: Array<{
    sheetSerial: string;
    resolvedAt: string;
    resolutionReason?: string;
  }>;
};

export type Pregunta = {
  _id: string;
  reactivoId?: string;
  reactivoExternalKey?: string;
  reactivoVersionActual?: number;
  reactivoEstado?: 'draft' | 'review' | 'published' | 'retired' | string;
  temaIdsCanonicos?: string[];
  periodoId?: string;
  tema?: string;
  activo?: boolean;
  versionActual?: number;
  versiones: Array<{
    numeroVersion?: number;
    enunciado: string;
    imagenUrl?: string;
    opciones?: Array<{ texto: string; esCorrecta: boolean }>;
  }>;
  createdAt?: string;
};

export type RegistroSincronizacion = {
  _id?: string;
  estado?: 'pendiente' | 'exitoso' | 'fallido' | string;
  tipo?: string;
  detalles?: Record<string, unknown>;
  ejecutadoEn?: string;
  createdAt?: string;
};

export type RespuestaSyncPush = {
  mensaje?: string;
  conteos?: Record<string, number>;
  cursor?: string | null;
  exportadoEn?: string;
};

export type RespuestaSyncPull = {
  mensaje?: string;
  paquetesRecibidos?: number;
  ultimoCursor?: string | null;
  pdfsGuardados?: number;
};

export type EstadoRespuestaOmr = 'respondida' | 'sin_marca' | 'ambigua' | 'doble_marca' | 'tachada' | 'manual_review';

export type FlagRespuestaOmr =
  | 'doble_marca'
  | 'bajo_contraste'
  | 'fuera_roi'
  | 'parcial_detectada'
  | 'tachada_detectada';

export type RespuestaDetectadaOmr = {
  numeroPregunta: number;
  opcion: string | null;
  confianza: number;
  /** False cuando el dato histórico no existe; no equivale a una lectura con 0% de confianza. */
  confianzaDisponible?: boolean;
  estadoRespuesta?: EstadoRespuestaOmr;
  flags?: FlagRespuestaOmr[];
};

export type CandidataRespuestaOmr = {
  opcion: 'A' | 'B' | 'C' | 'D' | 'E';
  score: number;
  fillRatioCore: number;
  estadoMarca: 'no_marcada' | 'parcial' | 'marcada' | 'tachada';
};

export type RespuestaRevisionOmr = {
  numeroPregunta: number;
  opcion: string | null;
  tipoMarcaManual?: 'valid' | 'blank' | 'double' | 'smudge';
  selectedOptions?: Array<'A' | 'B' | 'C' | 'D' | 'E'>;
  opcionDetectada?: string | null;
  confianza?: number;
  confianzaDisponible?: boolean;
  estadoRespuesta?: EstadoRespuestaOmr;
  flags?: FlagRespuestaOmr[];
  candidatas?: CandidataRespuestaOmr[];
};

export type ResultadoOmr = {
  respuestasDetectadas: RespuestaDetectadaOmr[];
  autoCalificableOmr?: boolean;
  advertencias: string[];
  qrTexto?: string;
  engineVersion?: string;
  geomQuality?: number;
  photoQuality?: number;
  decisionPolicy?: string;
  calidadPagina: number;
  estadoAnalisis: 'ok' | 'rechazado_calidad' | 'requiere_revision';
  motivosRevision: string[];
  templateVersionDetectada: 4;
  confianzaPromedioPagina: number;
  /** Indica que el promedio se calculó con datos persistidos; false representa ausencia histórica. */
  confianzaPromedioDisponible?: boolean;
  ratioAmbiguas: number;
  resumenRespuestas?: {
    totalReactivos: number;
    reactivosRespondidos: number;
    reactivosSinMarca: number;
    reactivosAmbiguos: number;
    reactivosInvalidos: number;
    examenVacio: boolean;
    examenVacioProbable: boolean;
    estadoExamen: 'vacio_confirmado' | 'vacio_probable' | 'con_respuestas' | 'requiere_revision';
  };
};

export type PermisosUI = {
  periodos: { leer: boolean; gestionar: boolean; archivar: boolean };
  alumnos: { leer: boolean; gestionar: boolean };
  banco: { leer: boolean; gestionar: boolean; archivar: boolean; publicar?: boolean };
  plantillas: { leer: boolean; gestionar: boolean; archivar: boolean; previsualizar: boolean };
  examenes: { leer: boolean; generar: boolean; archivar: boolean; regenerar: boolean; descargar: boolean };
  entregas: { gestionar: boolean };
  omr: { analizar: boolean };
  calificaciones: { calificar: boolean };
  rehidratacion: { usar: boolean };
  evaluaciones: { leer: boolean; gestionar: boolean };
  classroom: { conectar: boolean; pull: boolean };
  publicar: { publicar: boolean };
  sincronizacion: { listar: boolean; exportar: boolean; importar: boolean; push: boolean; pull: boolean };
  cuenta: { leer: boolean; actualizar: boolean };
};

export type EnviarConPermiso = <T = unknown>(
  permiso: string,
  ruta: string,
  payload: unknown,
  mensaje: string,
  opciones?: { timeoutMs?: number }
) => Promise<T>;

export type PreviewCalificacion = {
  aciertos: number;
  totalReactivos: number;
  calificacionExamenFinalTexto?: string;
  calificacionExamenTexto?: string;
  calificacionParcialTexto?: string;
  calificacionGlobalTexto?: string;
  bonoGuiaEstudio?: {
    bonoAplicado: string;
    excluidoPorDocente: boolean;
    evidencia: {
      estado: 'detectado' | 'no_detectado' | 'requiere_revision';
      bonoSugerido: number;
      confianza: number | null;
      lecturas: Array<{ texto: string; confianza: number; coincide: boolean }>;
      numeroPagina: number | null;
      region: { x: number; y: number; width: number; height: number } | null;
      imagenRegionBase64?: string;
      versionDetector: string;
      motivo: string;
    };
  };
};

export type ResultadoAnalisisOmr = {
  resultado: ResultadoOmr;
  examenId: string;
  folio: string;
  numeroPagina: number;
  alumnoId?: string | null;
  templateVersionDetectada?: 4;
};

export type ClassroomEstado = {
  conectado: boolean;
  correoGoogle?: string | null;
  googleUserId?: string | null;
  ultimaSincronizacionEn?: string | null;
  ultimoError?: string | null;
};

export type ClassroomCurso = {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  updateTime?: string;
  courseState?: string;
};

export type ClassroomActividad = {
  id: string;
  title: string;
  description?: string;
  topicId?: string | null;
  topicName?: string | null;
  materials?: Array<{
    tipo: string;
    titulo?: string | null;
    nombre?: string | null;
    url?: string | null;
    enlace?: string | null;
    archivoDriveId?: string;
  }>;
  maxPoints?: number;
  state?: string;
  updateTime?: string;
  alternateLink?: string;
  mapeo?: {
    tituloEvidencia?: string;
    descripcionEvidencia?: string;
    ponderacion?: number;
    corte?: number;
    destinoColumna?: string | null;
    activo?: boolean;
  } | null;
};

export type ClassroomActividadContenido = {
  id: string;
  title: string;
  description: string;
  topicId: string | null;
  topicName: string | null;
  materials: NonNullable<ClassroomActividad['materials']>;
  contenidos: Array<{
    titulo: string;
    mimeType?: string;
    url?: string;
    texto: string;
    truncado?: boolean;
    error?: string;
  }>;
  adjuntosOmitidos: number;
};

export type ClassroomAnuncio = {
  id: string;
  text: string;
  creationTime?: string | null;
  updateTime?: string | null;
  state?: string;
  alternateLink?: string | null;
  materials: Array<{ tipo: string; titulo?: string | null; url?: string | null }>;
};

export type ClassroomAlumnoLocal = {
  _id: string;
  nombreCompleto: string;
  matricula?: string;
  correo?: string;
};

export type ClassroomAlumnoCurso = {
  classroomUserId: string;
  fullName?: string;
  emailAddress?: string;
  alumnoIdConfirmado?: string | null;
  alumnoConfirmado?: ClassroomAlumnoLocal | null;
  alumnoIdSugerido?: string | null;
  alumnoSugerido?: ClassroomAlumnoLocal | null;
  matchStrategy: 'manual' | 'email' | 'matricula' | 'none';
};

export type ClassroomPreviewSubmission = {
  submissionId: string;
  classroomUserId: string;
  studentName?: string;
  studentEmail?: string;
  alumnoId?: string | null;
  alumnoNombre?: string | null;
  matchStrategy: 'manual' | 'email' | 'matricula' | 'none';
  estadoCaptura: 'pendiente' | 'calificada';
  graded: boolean;
  pending: boolean;
  wouldCreate: boolean;
  wouldUpdate: boolean;
  calificacionDecimal?: number;
};

export type ClassroomPreviewActividad = {
  courseId: string;
  courseName?: string;
  courseWorkId: string;
  courseWorkTitle?: string;
  tituloEvidencia?: string;
  submissionsProcesadas: number;
  matched: number;
  unmatched: number;
  pending: number;
  graded: number;
  wouldCreate: number;
  wouldUpdate: number;
  importadas: number;
  actualizadas: number;
  omitidas: number;
  submissions: ClassroomPreviewSubmission[];
  errors: Array<{ mensaje: string }>;
};

export type ClassroomPreviewResultado = {
  tipo: 'preview' | 'ejecucion';
  periodoId: string;
  totalActividades: number;
  submissionsProcesadas: number;
  matched: number;
  unmatched: number;
  pending: number;
  graded: number;
  wouldCreate: number;
  wouldUpdate: number;
  importadas: number;
  actualizadas: number;
  omitidas: number;
  actividades: ClassroomPreviewActividad[];
  errores: Array<{ courseId: string; courseWorkId: string; mensaje: string }>;
};

export type RevisionPaginaOmr = {
  numeroPagina: number;
  resultado: ResultadoOmr;
  respuestas: RespuestaDetectadaOmr[];
  imagenBase64?: string;
  nombreArchivo?: string;
  origenCaptura?: 'omr' | 'ingesta_pdf_manual';
  actualizadoEn: number;
};

export type RevisionExamenOmr = {
  examenId: string;
  folio: string;
  alumnoId?: string | null;
  paginas: RevisionPaginaOmr[];
  claveCorrectaPorNumero: Record<number, string>;
  ordenPreguntas: number[];
  revisionConfirmada: boolean;
  actualizadoEn: number;
  creadoEn: number;
};

export type ContextoCalificacionManual = {
  examenId: string;
  alumnoId: string;
  folio: string;
  tipoExamenEtiqueta?: string;
  plantillaTitulo?: string;
  soloLectura?: boolean;
  resumenPersistido?: {
    aciertos: number;
    totalReactivos: number;
    calificacionFinalSobre5: number;
    calificacionEquivalenteSobre10Texto?: string;
    estadoAprobatorio?: 'Aprobatoria' | 'No aprobatoria';
    origen?: string;
  };
  claveCorrectaPorNumero: Record<number, string>;
  ordenPreguntas: number[];
  respuestasDetectadas: RespuestaDetectadaOmr[];
  paginasCaptura: Array<{ numeroPagina: number; imagenBase64: string; preguntas: number[] }>;
  resultadoOmr?: ResultadoOmr | null;
};

export type ExamenGeneradoClave = {
  _id?: string;
  periodoId?: string;
  mapaVariante?: {
    ordenPreguntas?: string[];
    ordenOpcionesPorPregunta?: Record<string, number[]>;
    versions?: Record<string, {
      ordenPreguntas?: string[];
      ordenOpcionesPorPregunta?: Record<string, number[]>;
    }>;
  };
  preguntasIds?: string[];
  answerKeySet?: Record<string, Array<{
    numeroPregunta?: number;
    idPregunta?: string;
    correcta?: string | null;
  }>>;
  answerKeySnapshotStatus?: 'verified' | 'unavailable';
};

export type SolicitudRevisionAlumno = {
  _id?: string;
  externoId: string;
  folio: string;
  numeroPregunta: number;
  comentario?: string;
  estado: 'pendiente' | 'atendida' | 'rechazada' | 'cerrada';
  solicitadoEn?: string;
  atendidoEn?: string | null;
  respuestaDocente?: string;
  firmaDocente?: string;
  firmadoEn?: string | null;
  cerradoEn?: string | null;
  alumnoNombreCompleto?: string;
  conformidadAlumno?: boolean;
  conformidadActualizadaEn?: string | null;
};


export { descargarPdfLoteUseCase } from './application/usecases/generacionPlantillas.js';
export { extraerResumenQrExamen, coincideQrRegistradoExacto, type ResumenQrExamen } from './domain/qrExamen.js';
export { construirFirmaClave, construirFirmaVariante } from './domain/qrExamen.js';
export { type RecoveryBundle, type RecoveryManifest, type RecoveryQuestionSnapshot, verificarRecoveryBundle, verificarRecoveryManifest } from './domain/recoveryManifest.js';
export { rasterizarPdfParaPreview, type OpcionesRasterizadoPdf, type PaginaPdfPreviewVisual } from './infra/rasterizadorPdfPreview.js';
export { ExamenGenerado } from './modeloExamenGenerado.js';
export { ExamenPlantilla, normalizarTituloPlantilla } from './modeloExamenPlantilla.js';
export { generarPdfExamen } from './servicioGeneracionPdf.js';
export { hashContenidoPregunta } from './shared/controladorGeneracionPdfShared.js';
export { type MapaVariante, type PreguntaBase } from './servicioVariantes.js';
export {
  ALTO_CARTA,
  ANCHO_CARTA,
  MM_A_PUNTOS,
  type MapaOmr,
  type OmrTemplateId,
  type TemplateVersion
} from './shared/tiposPdf.js';
export { esquemaBodyVacioOpcional } from './validacionesExamenes.js';
export {
  OMR_CANONICAL_CONTRACT_ID,
  OMR_CANONICAL_DISPLAY_LABEL,
  OMR_LAYOUT_RELEASE_VERSION,
  TEMPLATE_VERSION_CANONICA,
  resolverOmrTemplateId
} from './domain/templateCanonico.js';

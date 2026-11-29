/**
 * Rutas de analiticas y banderas.
 */
import { Router } from 'express';
import multer from 'multer';
import { validarCuerpo } from '../../compartido/validaciones/validar.js';
import { validarQueryRobusto } from '../../compartido/robustez/utilitariosControlador.js';
import {
  crearBandera,
  exportarCsv,
  exportarCsvCalificaciones,
  exportarXlsxCalificaciones,
  exportarCalificacionesEnPlantilla,
  previsualizarExportacionPlantillaCalificaciones,
  exportarHtmlCalificaciones,
  exportarListaAcademicaCsv,
  exportarListaAcademicaDocx,
  exportarListaAcademicaFirma,
  consultarListaAcademica,
  previsualizarBonoExtracurricular,
  registrarResultadoExtraExterno,
  guardarCalificacionLista,
  listarHistorialCalificacionesLista,
  listarBanderas,
  registrarEventosUso
} from './controladorAnaliticas.js';
import { esquemaCrearBandera, esquemaExportarCsv, esquemaExportarHtmlCalificaciones, esquemaGuardarCalificacionLista, esquemaPeriodoPlantillaXlsxQuery, esquemaPreviewBonoExtracurricular, esquemaRegistrarResultadoExtraExterno } from './validacionesAnaliticas.js';
import { esquemaRegistrarEventosUso } from './validacionesEventosUso.js';
import { requerirPermiso } from '../modulo_autenticacion/index.js';

const router = Router();

const cargarPlantillaCalificaciones = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 0 },
  fileFilter: (_req, file, callback) => {
    if (String(file.originalname ?? '').toLowerCase().endsWith('.xlsx')) {
      callback(null, true);
      return;
    }
    callback(new Error('Selecciona un archivo .xlsx'));
  }
});

router.get('/banderas', requerirPermiso('analiticas:leer'), listarBanderas);
router.post('/banderas', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaCrearBandera, { strict: true }), crearBandera);
router.post('/eventos-uso', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaRegistrarEventosUso, { strict: true }), registrarEventosUso);
router.post('/exportar-csv', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaExportarCsv, { strict: true }), exportarCsv);
router.get('/calificaciones-csv', requerirPermiso('analiticas:leer'), exportarCsvCalificaciones);
router.get('/calificaciones-xlsx', requerirPermiso('analiticas:leer'), exportarXlsxCalificaciones);
router.post('/calificaciones-xlsx/plantilla/preview', requerirPermiso('analiticas:leer'), validarQueryRobusto(esquemaPeriodoPlantillaXlsxQuery), cargarPlantillaCalificaciones.single('archivo'), previsualizarExportacionPlantillaCalificaciones);
router.post('/calificaciones-xlsx/plantilla/descargar', requerirPermiso('analiticas:leer'), validarQueryRobusto(esquemaPeriodoPlantillaXlsxQuery), cargarPlantillaCalificaciones.single('archivo'), exportarCalificacionesEnPlantilla);
router.get('/calificaciones-html', requerirPermiso('analiticas:leer'), exportarHtmlCalificaciones);
router.post('/calificaciones-html', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaExportarHtmlCalificaciones, { strict: true }), exportarHtmlCalificaciones);
router.get('/lista-academica-csv', requerirPermiso('analiticas:leer'), exportarListaAcademicaCsv);
router.get('/lista-academica-docx', requerirPermiso('analiticas:leer'), exportarListaAcademicaDocx);
router.get('/lista-academica-firma', requerirPermiso('analiticas:leer'), exportarListaAcademicaFirma);
router.get('/lista-academica', requerirPermiso('analiticas:leer'), consultarListaAcademica);
router.get('/lista-academica/calificaciones/historial', requerirPermiso('analiticas:leer'), listarHistorialCalificacionesLista);
router.post('/lista-academica/bono/preview', requerirPermiso('calificaciones:calificar'), validarCuerpo(esquemaPreviewBonoExtracurricular, { strict: true }), previsualizarBonoExtracurricular);
router.post('/lista-academica/resultados-extra-externos', requerirPermiso('calificaciones:calificar'), validarCuerpo(esquemaRegistrarResultadoExtraExterno, { strict: true }), registrarResultadoExtraExterno);
router.post('/lista-academica/calificaciones', requerirPermiso('calificaciones:calificar'), validarCuerpo(esquemaGuardarCalificacionLista, { strict: true }), guardarCalificacionLista);

export default router;

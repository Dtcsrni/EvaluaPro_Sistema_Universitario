/**
 * Rutas de analiticas y banderas.
 */
import { Router } from 'express';
import multer from 'multer';
import { validarCuerpo } from '../../compartido/validaciones/validar.js';
import { ErrorAplicacion } from '../../compartido/errores/errorAplicacion.js';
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
const MAX_XLSX_BYTES = 8 * 1024 * 1024;

const cargarPlantillaCalificaciones = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_XLSX_BYTES, files: 1, fields: 0 },
  fileFilter: (_req, file, callback) => {
    if (String(file.originalname ?? '').toLowerCase().endsWith('.xlsx')) {
      callback(null, true);
      return;
    }
    callback(new Error('Selecciona un archivo .xlsx'));
  }
});

export function validarArchivoPlantillaXlsx(req: import('express').Request, _res: import('express').Response, next: import('express').NextFunction) {
  const archivo = req.file;
  if (!archivo || !Buffer.isBuffer(archivo.buffer) || archivo.buffer.length === 0) {
    next(new ErrorAplicacion('ARCHIVO_REQUERIDO', 'Selecciona una plantilla XLSX.', 400));
    return;
  }
  if (archivo.buffer.length > MAX_XLSX_BYTES || !String(archivo.originalname ?? '').toLowerCase().endsWith('.xlsx')) {
    next(new ErrorAplicacion('ARCHIVO_NO_SOPORTADO', 'Selecciona un archivo XLSX de hasta 8 MB.', 400));
    return;
  }
  next();
}

router.get('/banderas', requerirPermiso('analiticas:leer'), listarBanderas);
router.post('/banderas', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaCrearBandera, { strict: true }), crearBandera);
router.post('/eventos-uso', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaRegistrarEventosUso, { strict: true }), registrarEventosUso);
router.post('/exportar-csv', requerirPermiso('analiticas:leer'), validarCuerpo(esquemaExportarCsv, { strict: true }), exportarCsv);
router.get('/calificaciones-csv', requerirPermiso('analiticas:leer'), exportarCsvCalificaciones);
router.get('/calificaciones-xlsx', requerirPermiso('analiticas:leer'), exportarXlsxCalificaciones);
router.post('/calificaciones-xlsx/plantilla/preview', requerirPermiso('analiticas:leer'), validarQueryRobusto(esquemaPeriodoPlantillaXlsxQuery), cargarPlantillaCalificaciones.single('archivo'), validarArchivoPlantillaXlsx, previsualizarExportacionPlantillaCalificaciones);
router.post('/calificaciones-xlsx/plantilla/descargar', requerirPermiso('analiticas:leer'), validarQueryRobusto(esquemaPeriodoPlantillaXlsxQuery), cargarPlantillaCalificaciones.single('archivo'), validarArchivoPlantillaXlsx, exportarCalificacionesEnPlantilla);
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

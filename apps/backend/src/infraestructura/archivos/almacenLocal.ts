/**
 * Almacenamiento local para PDFs e imagenes (uso docente local).
 *
 * Contrato:
 * - Persiste archivos dentro de `process.cwd()/data/examenes`.
 * - Crea la carpeta en caso de no existir (mkdir -p).
 * - Devuelve la ruta completa para que el documento la referencie.
 *
 * Nota operativa:
 * - En despliegue Docker, normalmente se monta `data/` como volumen para persistencia.
 */
import { promises as fs } from 'fs';
import path from 'path';

export function resolverDirectorioArchivosExamenes() {
  return path.resolve(String(process.env.EVALUAPRO_ARCHIVOS_DIR || path.join(process.cwd(), 'data', 'examenes')));
}

const carpetaBase = resolverDirectorioArchivosExamenes();

async function asegurarCarpeta() {
  await fs.mkdir(carpetaBase, { recursive: true });
}

/**
 * Guarda un PDF y devuelve su ruta absoluta en disco.
 */
export async function guardarPdfExamen(nombreArchivo: string, buffer: Buffer) {
  return guardarArchivoExamen(nombreArchivo, buffer);
}

export async function guardarArchivoExamen(nombreArchivo: string, buffer: Buffer | Uint8Array | string) {
  await asegurarCarpeta();
  const rutaCompleta = path.join(carpetaBase, nombreArchivo);
  await fs.writeFile(rutaCompleta, buffer);
  return rutaCompleta;
}

/**
 * Elimina un artefacto del almacenamiento local si existe.
 * No falla si el archivo ya fue removido.
 */
export async function eliminarArchivoExamen(rutaCompleta: string) {
  if (!String(rutaCompleta ?? '').trim()) return false;
  try {
    await fs.unlink(rutaCompleta);
    return true;
  } catch (error) {
    const codigo = (error as NodeJS.ErrnoException | undefined)?.code;
    if (codigo === 'ENOENT') return false;
    throw error;
  }
}

/**
 * Resuelve la ruta absoluta de un PDF guardado (sin validar existencia).
 */
export function resolverRutaPdfExamen(nombreArchivo: string) {
  return path.join(carpetaBase, nombreArchivo);
}

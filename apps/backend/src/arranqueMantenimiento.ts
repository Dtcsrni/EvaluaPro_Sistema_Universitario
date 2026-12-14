/**
 * Política de tareas con efectos laterales durante el arranque del backend.
 * El modo de restauración QA no debe recuperar jobs ni ejecutar schedulers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface AccionesMantenimientoInicio {
  recuperarJobsClassroom: () => Promise<number>;
  recuperarIngestasOmr: () => Promise<number>;
  seedAdminDocente: () => Promise<void>;
  iniciarSchedulerCobranza: () => void;
  iniciarSchedulerRetencion: () => void;
}

export type ResultadoMantenimientoInicio = {
  omitidoPorQa: boolean;
  jobsClassroom: number;
  ingestasOmr: number;
};

const PUERTOS_RUNTIME_NO_DISPONIBLES_QA = new Set([4000, 4173, 4519, 4520]);

function esRutaDescendiente(raiz: string, destino: string): boolean {
  const relativa = path.relative(raiz, destino);
  return relativa !== ''
    && relativa !== '..'
    && !relativa.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relativa);
}

function resolverRutaReal(valor: string): string {
  try {
    return fs.realpathSync(valor);
  } catch (error) {
    throw Object.assign(new Error('No se pudo verificar una ruta de la copia QA.'), { cause: error });
  }
}

function resolverRutaSqlite(urlTexto: string): string {
  try {
    const url = new URL(urlTexto);
    if (url.protocol !== 'file:') throw new Error('protocol');
    return resolverRutaReal(fileURLToPath(url));
  } catch (error) {
    throw Object.assign(new Error('La base de datos QA debe ser una SQLite local existente.'), { cause: error });
  }
}

function validarPuertoQa(env: NodeJS.ProcessEnv): void {
  const texto = String(env.PUERTO_API ?? env.PORT ?? '').trim();
  const puerto = Number(texto);
  if (!/^\d+$/.test(texto) || !Number.isSafeInteger(puerto) || puerto < 1024 || puerto > 65535
    || PUERTOS_RUNTIME_NO_DISPONIBLES_QA.has(puerto)) {
    throw new Error('El modo QA requiere un puerto explícito, válido y distinto de los puertos del runtime local.');
  }
}

function resolverRaicesQa(env: NodeJS.ProcessEnv, localAppData: string): string[] {
  const programData = env.PROGRAMDATA?.trim() || 'C:\\ProgramData';
  const candidatas = [
    path.join(localAppData, 'XadivaQA'),
    path.join(programData, 'EvaluaPro', 'qa')
  ];
  return candidatas.flatMap((raiz) => {
    try {
      const stat = fs.lstatSync(raiz);
      if (!stat.isDirectory() || stat.isSymbolicLink()) return [];
      const rutaReal = resolverRutaReal(raiz);
      if (path.relative(path.resolve(raiz), rutaReal) !== '') return [];
      return [rutaReal];
    } catch {
      return [];
    }
  });
}

function validarRutasCopiaQa(env: NodeJS.ProcessEnv): boolean {
  const localAppData = env.LOCALAPPDATA?.trim();
  const qaRestoreRoot = env === process.env
    ? process.env.EVALUAPRO_QA_RESTORE_ROOT?.trim()
    : env.EVALUAPRO_QA_RESTORE_ROOT?.trim();
  const artifactsDir = env.EVALUAPRO_ARCHIVOS_DIR?.trim();
  const databaseUrls = [env.BACKEND_DATABASE_URL, env.DATABASE_URL].filter((value): value is string => Boolean(value?.trim()));
  if (!localAppData || !qaRestoreRoot || !artifactsDir || databaseUrls.length !== 2) {
    throw new Error('El modo QA de arranque requiere rutas explícitas de la copia restaurada.');
  }

  const raicesQa = resolverRaicesQa(env, localAppData);
  if (raicesQa.length === 0) throw new Error('No existe una raíz QA local real y verificable.');
  const restoreRoot = resolverRutaReal(qaRestoreRoot);
  const artifactsRoot = resolverRutaReal(artifactsDir);
  const databasePaths = databaseUrls.map(resolverRutaSqlite);
  const restoreIsolated = raicesQa.some((raiz) => esRutaDescendiente(raiz, restoreRoot));
  const artifactsIsolated = esRutaDescendiente(restoreRoot, artifactsRoot);
  const databasesIsolated = databasePaths.every((databasePath) => esRutaDescendiente(restoreRoot, databasePath));
  const databasesMatch = databasePaths.every((databasePath) => databasePath === databasePaths[0]);
  if (!restoreIsolated || !artifactsIsolated || !databasesIsolated || !databasesMatch) {
    throw new Error('La base o los artefactos QA salen de la copia aislada o no coinciden.');
  }
  if (!fs.statSync(artifactsRoot).isDirectory() || !fs.statSync(databasePaths[0]).isFile()) {
    throw new Error('La copia QA restaurada no contiene artefactos y una SQLite existente.');
  }
  return true;
}

export function esModoQaSinTareasInicio(env: NodeJS.ProcessEnv = process.env): boolean {
  const banderaQa = env === process.env
    ? process.env.EVALUAPRO_QA_DISABLE_STARTUP_TASKS
    : env.EVALUAPRO_QA_DISABLE_STARTUP_TASKS;
  if (env.NODE_ENV !== 'test' || env.EVALUAPRO_FLAVOR !== 'docente-local-test' || banderaQa !== '1') return false;
  validarPuertoQa(env);
  return validarRutasCopiaQa(env);
}

export async function conectarPersistenciaTrasPreflightQa(
  env: NodeJS.ProcessEnv,
  conectar: () => Promise<void>
): Promise<void> {
  esModoQaSinTareasInicio(env);
  await conectar();
}

export async function ejecutarMantenimientoInicio(
  env: NodeJS.ProcessEnv,
  acciones: AccionesMantenimientoInicio
): Promise<ResultadoMantenimientoInicio> {
  if (esModoQaSinTareasInicio(env)) {
    return { omitidoPorQa: true, jobsClassroom: 0, ingestasOmr: 0 };
  }

  const jobsClassroom = await acciones.recuperarJobsClassroom();
  const ingestasOmr = await acciones.recuperarIngestasOmr();
  await acciones.seedAdminDocente();
  return { omitidoPorQa: false, jobsClassroom, ingestasOmr };
}

export function iniciarSchedulersInicio(
  env: NodeJS.ProcessEnv,
  acciones: Pick<AccionesMantenimientoInicio, 'iniciarSchedulerCobranza' | 'iniciarSchedulerRetencion'>
): boolean {
  if (esModoQaSinTareasInicio(env)) return false;
  acciones.iniciarSchedulerCobranza();
  acciones.iniciarSchedulerRetencion();
  return true;
}

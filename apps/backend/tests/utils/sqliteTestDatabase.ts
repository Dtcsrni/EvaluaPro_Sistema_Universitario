/**
 * SQLite temporal real para pruebas con aislamiento por worker de Vitest.
 */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import { resolverNombreDbTest } from './testDbPath.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbFile = resolverNombreDbTest();
const dataDir = String(process.env.EVALUAPRO_TEST_DATA_DIR || '').trim()
  || fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-backend-test-'));
const resolvedDataDir = path.resolve(dataDir);
const managedDataDir = String(process.env.EVALUAPRO_TEST_DATA_DIR_MANAGED || '').trim();
const testOwnsDataDir = managedDataDir === resolvedDataDir
  && path.dirname(resolvedDataDir) === path.resolve(os.tmpdir())
  && path.basename(resolvedDataDir).startsWith('evaluapro-backend-setup-');
process.env.EVALUAPRO_TEST_DATA_DIR = dataDir;
const dbPath = path.resolve(dataDir, dbFile);
const dbUrl = `file:${dbPath.replace(/\\/g, '/')}`;

// Set default test DATABASE_URL and BACKEND_DATABASE_URL
process.env.DATABASE_URL = dbUrl;
process.env.BACKEND_DATABASE_URL = dbUrl;

import { prisma } from '../../src/infraestructura/baseDatos/sqlite.js';

export async function conectarSqliteTest() {
  if (!testOwnsDataDir) throw new Error('La base de pruebas debe estar en un directorio temporal exclusivo del proceso.');
  process.env.DATABASE_URL = dbUrl;
  process.env.BACKEND_DATABASE_URL = dbUrl;

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(dbPath)) {
    fs.closeSync(fs.openSync(dbPath, 'w'));
  }

  // Resolver rutas de Prisma CLI y esquema de forma robusta usando __dirname
  let prismaBin = path.resolve(__dirname, '..', '..', 'node_modules', '.bin', 'prisma');
  if (!fs.existsSync(prismaBin)) {
    prismaBin = path.resolve(__dirname, '..', '..', '..', '..', 'node_modules', '.bin', 'prisma');
  }
  if (!fs.existsSync(prismaBin)) {
    prismaBin = path.resolve(process.cwd(), 'node_modules', '.bin', 'prisma');
  }

  let schemaPath = path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');
  if (!fs.existsSync(schemaPath)) {
    schemaPath = path.resolve(process.cwd(), 'prisma', 'schema.prisma');
  }

  const prismaConfigPath = path.resolve(__dirname, '..', '..', 'prisma.config.mjs');
  const cmd = `"${prismaBin}" db push --config="${prismaConfigPath}" --schema="${schemaPath}"`;
  
  try {
    execSync(cmd, {
      env: { ...process.env, DATABASE_URL: process.env.BACKEND_DATABASE_URL },
      stdio: 'pipe'
    });
  } catch (error: any) {
    console.error("Error executing prisma db push during tests:", error.stderr?.toString() || error.message);
    throw error;
  }

  await prisma.$connect();
}

export async function limpiarSqliteTest() {
  if (!testOwnsDataDir) throw new Error('No se limpiará un directorio de datos externo.');
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = OFF;');
  try {
    const existingTables = await prisma.$queryRawUnsafe<{ name: string }[]>(
      "SELECT name FROM sqlite_master WHERE type='table';"
    );
    const existingNames = new Set(existingTables.map((t) => t.name.toLowerCase()));

    const tables = [
      'reactivo_importacion_filas',
      'reactivo_importaciones',
      'reactivo_verificaciones',
      'reactivo_calibraciones',
      'reactivo_assets',
      'reactivo_asignaciones',
      'reactivo_opciones',
      'reactivo_versiones',
      'reactivos',
      'tenants',
      'suscripciones',
      'cobranzas',
      'licencias',
      'cupones',
      'campanas',
      'consentimientos_comerciales',
      'eventos_comerciales',
      'auditorias_comerciales',
      'planes_comerciales',
      'plantillas_notificaciones',
      'sincronizaciones',
      'omr_scan_jobs',
      'omr_sheet_revisions',
      'omr_sheet_families',
      'mapeos_classroom_evidencia',
      'mapeos_classroom_alumno_curso',
      'historial_classroom_cortes',
      'historial_classroom_entregas',
      'classroom_import_jobs',
      'bitacora_sync_classroom',
      'integraciones_classroom',
      'solicitudes_dsr',
      'eventos_cumplimiento',
      'resumenes_evaluacion_alumno',
      'componentes_examen',
      'evidencias_evaluacion',
      'calificaciones_lista_manual',
      'calificaciones_lista_manual_mutaciones',
      'configuraciones_periodo_evaluacion',
      'reconstrucciones_examenes',
      'escaneos_omr_archivados',
      'banco_temas',
      'codigos_acceso',
      'entregas',
      'papelera_items',
      'examen_recovery_manifests',
      'examen_recovery_bundles',
      'examen_lote_artefactos_pdf',
      'eventos_uso',
      'banderas_revision',
      'solicitudes_revision',
      'calificaciones',
      'politicas_calificacion',
      'auditoria_politicas_calificacion',
      'examenes_generados',
      'pregunta_plantilla',
      'examenes_plantilla',
      'opcion_preguntas',
      'version_preguntas',
      'banco_preguntas',
      'temario_nodos',
      'temarios',
      'asistencia_excepciones',
      'asistencia_registros',
      'asistencia_sesiones',
      'asistencia_reglas',
      'periodo_portadas',
      'alumnos',
      'periodos',
      'sesiones_docente',
      'recuperacion_contrasena_docente',
      'docentes'
    ];

    for (const table of tables) {
      if (existingNames.has(table.toLowerCase())) {
        await prisma.$executeRawUnsafe(`DELETE FROM ${table};`);
      }
    }
  } catch {
    // Ignorar si hay algún error
  }
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;');
}

export async function cerrarSqliteTest() {
  await prisma.$disconnect();
  // Borrar la base y su carpeta temporal para no contaminar data/ del runtime.
  if (testOwnsDataDir) {
    try { fs.rmSync(resolvedDataDir, { recursive: true, force: true }); } catch { /* higiene best-effort */ }
  }
}

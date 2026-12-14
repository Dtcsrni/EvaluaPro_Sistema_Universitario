/**
 * Servicio de retención/expurgo para artefactos de exámenes generados.
 *
 * Objetivo:
 * - eliminar archivos persistidos vencidos sin perder metadata mínima,
 * - responder de forma consistente cuando un examen ya no es descargable,
 * - unificar la política entre generación clásica y assessments OMR.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { prisma } from '../../infraestructura/baseDatos/sqlite.js';
import { eliminarArchivoExamen, resolverRutaPdfExamen } from '../../infraestructura/archivos/almacenLocal.js';
import { ErrorAplicacion } from '../../compartido/errores/errorAplicacion.js';

export type PurgeScope = 'ttl' | 'all' | 'archived-partials';
export type PurgeReason = 'ttl' | 'manual_initial_cleanup' | 'manual';

export type PurgeSummary = {
  dryRun: boolean;
  scope: PurgeScope;
  olderThanDays: number;
  retentionMonths?: 3 | 6 | 12;
  fechaCorte: string;
  candidatos: number;
  documentosActualizados: number;
  archivosEliminados: number;
  archivosFaltantes: number;
  detalles: Array<{
    examenId: string;
    folio: string;
    loteId?: string;
    archivosEliminados: number;
    archivosFaltantes: number;
    retentionStatus: 'active' | 'artifacts_purged';
  }>;
};

function toText(value: unknown) {
  return String(value ?? '').trim();
}

function parseJsonSafe<T>(val: unknown): T | null {
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return null;
    }
  }
  return val as T;
}

export function examenTieneArtefactosDisponibles(examen: any) {
  if (!examen || typeof examen !== 'object') return false;
  const status = toText(examen.retentionStatus) || 'active';
  if (status === 'artifacts_purged') return false;
  const paths = collectArtifactPaths(examen);
  return paths.length > 0;
}

export function construirMetadataRetencion(examen: any) {
  const retentionStatus = toText(examen?.retentionStatus) || 'active';
  const artifactsPurgedAt = examen?.artifactsPurgedAt ?? null;
  return {
    retentionStatus,
    artifactsPurgedAt,
    downloadAvailable: retentionStatus !== 'artifacts_purged' && examenTieneArtefactosDisponibles(examen)
  };
}

export function asegurarExamenDescargable(
  examen: any,
  codigoNoDisponible: string,
  mensaje: string
) {
  if (!examen) {
    throw new ErrorAplicacion('EXAMEN_NO_ENCONTRADO', 'Examen no encontrado', 404);
  }
  const retentionStatus = toText(examen.retentionStatus) || 'active';
  if (retentionStatus === 'artifacts_purged') {
    throw new ErrorAplicacion(
      'EXAMEN_ARTIFACTOS_EXPURGADOS',
      'Los artefactos de este examen fueron expurgados por política de retención.',
      410,
      {
        codigoDescarga: codigoNoDisponible,
        retentionStatus,
        artifactsPurgedAt: examen.artifactsPurgedAt ?? null
      }
    );
  }
  if (!examenTieneArtefactosDisponibles(examen)) {
    throw new ErrorAplicacion(codigoNoDisponible, mensaje, 404);
  }
}

function collectArtifactPaths(examen: any) {
  const booklet = parseJsonSafe<{ path?: string }>(examen.bookletArtifact);
  const omrSheet = parseJsonSafe<{ path?: string }>(examen.omrSheetArtifact);
  const studentPacketZip = parseJsonSafe<{ path?: string }>(examen.studentPacketZipArtifact);
  const manifest = parseJsonSafe<{ path?: string }>(examen.manifestArtifact);
  const answerKey = parseJsonSafe<{ path?: string }>(examen.answerKeyArtifact);
  const studentPackets = parseJsonSafe<Array<{ path?: string }>>(examen.studentPacketArtifacts) || [];

  const candidates = [
    toText(examen.rutaPdf),
    toText(booklet?.path),
    toText(omrSheet?.path),
    toText(studentPacketZip?.path),
    toText(manifest?.path),
    toText(answerKey?.path),
    ...studentPackets.map((item) => toText(item?.path))
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

async function collectDerivedBatchPaths(examen: any) {
  const loteId = toText(examen.loteId);
  if (!loteId) return [] as string[];
  const dataDir = path.dirname(resolverRutaPdfExamen('placeholder.pdf'));
  try {
    const archivos = await fs.readdir(dataDir);
    return archivos
      .filter((archivo) => new RegExp(`lote-${loteId}\\.pdf$`, 'i').test(archivo))
      .map((archivo) => path.join(dataDir, archivo));
  } catch {
    return [];
  }
}

function buildPurgeUpdate(reason: PurgeReason) {
  return {
    retentionStatus: 'artifacts_purged',
    artifactsPurgedAt: new Date(),
    artifactsPurgeReason: reason,
    rutaPdf: null,
    bookletArtifact: null,
    omrSheetArtifact: null,
    studentPacketArtifacts: '[]',
    studentPacketZipArtifact: null,
    manifestArtifact: null,
    answerKeyArtifact: null
  };
}

async function purgeSingleExamArtifacts(examen: any, reason: PurgeReason, dryRun: boolean) {
  const paths = Array.from(new Set([...(await collectDerivedBatchPaths(examen)), ...collectArtifactPaths(examen)]));
  let archivosEliminados = 0;
  let archivosFaltantes = 0;

  if (!dryRun) {
    for (const ruta of paths) {
      const eliminado = await eliminarArchivoExamen(ruta);
      if (eliminado) archivosEliminados += 1;
      else archivosFaltantes += 1;
    }
    await prisma.examenGenerado.update({
      where: { id: examen.id },
      data: buildPurgeUpdate(reason)
    });
  }

  return {
    examenId: toText(examen.id),
    folio: toText(examen.folio),
    loteId: toText(examen.loteId) || undefined,
    archivosEliminados: dryRun ? 0 : archivosEliminados,
    archivosFaltantes: dryRun ? 0 : archivosFaltantes,
    retentionStatus: dryRun ? (toText(examen.retentionStatus) || 'active') as 'active' | 'artifacts_purged' : 'artifacts_purged'
  };
}

export async function ejecutarPurgeExamenesGenerados(params: {
  docenteId?: string;
  olderThanDays: number;
  retentionMonths?: 3 | 6 | 12;
  dryRun?: boolean;
  scope?: PurgeScope;
  reason?: PurgeReason;
}) {
  const dryRun = Boolean(params.dryRun);
  const scope = params.scope ?? 'ttl';
  const reason = params.reason ?? (scope === 'all' ? 'manual_initial_cleanup' : 'ttl');
  const now = new Date();
  let fechaCorte: Date;
  let retentionMonths: 3 | 6 | 12 | undefined;
  let olderThanDays: number;
  if (scope === 'archived-partials') {
    if (!params.docenteId) throw new Error('La retención de parciales archivados requiere docenteId.');
    if (![3, 6, 12].includes(Number(params.retentionMonths))) {
      throw new Error('La retención de parciales archivados requiere meses 3, 6 o 12.');
    }
    retentionMonths = Number(params.retentionMonths) as 3 | 6 | 12;
    fechaCorte = new Date(now);
    const diaOriginal = fechaCorte.getDate();
    fechaCorte.setDate(1);
    fechaCorte.setMonth(fechaCorte.getMonth() - retentionMonths);
    const ultimoDiaMes = new Date(fechaCorte.getFullYear(), fechaCorte.getMonth() + 1, 0).getDate();
    fechaCorte.setDate(Math.min(diaOriginal, ultimoDiaMes));
    olderThanDays = Math.floor((now.getTime() - fechaCorte.getTime()) / (24 * 60 * 60 * 1000));
  } else {
    olderThanDays = Math.max(1, Math.trunc(Number(params.olderThanDays) || 0));
    fechaCorte = new Date(now.getTime() - olderThanDays * 24 * 60 * 60 * 1000);
  }

  const where: any = {
    retentionStatus: { not: 'artifacts_purged' }
  };
  if (params.docenteId) where.docenteId = params.docenteId;
  if (scope === 'ttl') where.generadoEn = { lte: fechaCorte };
  if (scope === 'archived-partials') {
    where.generadoEn = { lte: fechaCorte };
    where.tipoExamen = 'parcial';
    where.periodo = { is: { activo: false } };
    where.plantilla = { is: { tipo: 'parcial', archivadoEn: { not: null } } };
  }

  const candidatosPorFiltro = await prisma.examenGenerado.findMany({ where });
  const lotesCandidatos = new Map<string, { docenteId: string; loteId: string; examenes: typeof candidatosPorFiltro }>();
  for (const examen of candidatosPorFiltro) {
    const loteId = toText(examen.loteId);
    if (!loteId) continue;
    const clave = JSON.stringify([examen.docenteId, loteId]);
    const lote = lotesCandidatos.get(clave) ?? { docenteId: examen.docenteId, loteId, examenes: [] };
    lote.examenes.push(examen);
    lotesCandidatos.set(clave, lote);
  }

  // El PDF consolidado contiene todos los exámenes del lote. Solo se purga
  // junto con ellos cuando todos sus miembros cumplen el mismo filtro; una
  // purga parcial dejaría al menos un examen activo sin el paquete completo.
  const idsMiembrosPorLote = new Map<string, Set<string>>();
  const gruposLote = [...lotesCandidatos.entries()];
  for (let inicio = 0; inicio < gruposLote.length; inicio += 400) {
    const loteChunk = gruposLote.slice(inicio, inicio + 400);
    const miembros = await prisma.examenGenerado.findMany({
      where: {
        OR: loteChunk.map(([, lote]) => ({ docenteId: lote.docenteId, loteId: lote.loteId }))
      },
      select: { id: true, docenteId: true, loteId: true }
    });
    for (const miembro of miembros) {
      const clave = JSON.stringify([miembro.docenteId, toText(miembro.loteId)]);
      const ids = idsMiembrosPorLote.get(clave) ?? new Set<string>();
      ids.add(miembro.id);
      idsMiembrosPorLote.set(clave, ids);
    }
  }

  const lotesElegiblesCompletos = new Set<string>();
  for (const [clave, lote] of lotesCandidatos) {
    const idsCandidatos = new Set(lote.examenes.map((examen) => examen.id));
    const idsMiembros = idsMiembrosPorLote.get(clave);
    if (idsMiembros && idsMiembros.size === idsCandidatos.size && [...idsMiembros].every((id) => idsCandidatos.has(id))) {
      lotesElegiblesCompletos.add(clave);
    }
  }

  const candidatos = candidatosPorFiltro.filter((examen) => {
    const loteId = toText(examen.loteId);
    return !loteId || lotesElegiblesCompletos.has(JSON.stringify([examen.docenteId, loteId]));
  });
  const detalles: PurgeSummary['detalles'] = [];
  let documentosActualizados = 0;
  let archivosEliminados = 0;
  let archivosFaltantes = 0;

  for (const examen of candidatos) {
    const detalle = await purgeSingleExamArtifacts(examen, reason, dryRun);
    detalles.push(detalle);
    archivosEliminados += detalle.archivosEliminados;
    archivosFaltantes += detalle.archivosFaltantes;
    if (!dryRun) documentosActualizados += 1;
  }

  return {
    dryRun,
    scope,
    olderThanDays,
    ...(retentionMonths ? { retentionMonths } : {}),
    fechaCorte: fechaCorte.toISOString(),
    candidatos: candidatos.length,
    documentosActualizados,
    archivosEliminados,
    archivosFaltantes,
    detalles
  } satisfies PurgeSummary;
}

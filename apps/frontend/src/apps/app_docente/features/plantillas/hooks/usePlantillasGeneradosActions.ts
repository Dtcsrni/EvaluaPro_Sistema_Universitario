/**
 * usePlantillasGeneradosActions
 *
 * Responsabilidad: Encapsular acciones de examenes generados (descargar, regenerar, eliminar).
 * Limites: No renderiza UI; solo coordina efectos y estado externo.
 */
import { useCallback } from 'react';
import { accionToastSesionParaError } from '../../../../../servicios_api/clienteComun';
import { obtenerTokenDocente } from '../../../../../servicios_api/clienteApi';
import { useConfirmDialog } from '../../../../../ui/feedback/ConfirmDialogProvider';
import { emitToast } from '../../../../../ui/toast/toastBus';
import { clienteApi } from '../../../clienteApiDocente';
import { mensajeDeError } from '../../../utilidades';
import type { EnviarConPermiso } from '../../../tipos';

export type EstadoDescargaLote = {
  loteId: string;
  estado: 'solicitando' | 'descargando' | 'validando' | 'solicitada' | 'error';
  recibidos: number;
  total?: number;
  iniciadoEn: number;
  mensaje?: string;
};

type NotificarEstadoDescarga = (estado: EstadoDescargaLote) => void;

async function validarHashDescargaPdf(blob: Blob, hashEsperado: string | null) {
  if (!hashEsperado || !globalThis.crypto?.subtle) {
    throw new Error('El servidor no proporcionó una huella verificable para el PDF. Reintenta la descarga del mismo lote.');
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hashReal = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (hashReal.toLowerCase() !== hashEsperado.trim().toLowerCase()) {
    throw new Error('La integridad del PDF descargado no coincide con la del servidor. Vuelve a descargar el lote.');
  }
}

async function validarHashDescargaZip(blob: Blob, hashEsperado: string | null) {
  if (!hashEsperado || !globalThis.crypto?.subtle) return;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hashReal = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (hashReal.toLowerCase() !== hashEsperado.trim().toLowerCase()) {
    throw new Error('La integridad del ZIP descargado no coincide con la del servidor. Vuelve a descargar el lote.');
  }
}

function liberarUrlDescargaPosteriormente(url: string) {
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function iniciarDescargaEnNavegador(blob: Blob, nombre: string, formato: 'PDF consolidado' | 'ZIP de exámenes individuales') {
  if (blob.size === 0) throw new Error(`El ${formato} llegó vacío; vuelve a intentar la descarga.`);
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  liberarUrlDescargaPosteriormente(url);
  emitToast({
    level: 'ok',
    title: 'Descarga iniciada',
    message: `Xadiva Pro preparó el ${formato} y solicitó la descarga al navegador. Revisa Descargas si no aparece.`,
    durationMs: 4200
  });
}

async function solicitarPdfLote(url: string, token: string, signal?: AbortSignal) {
  const intentar = (authToken: string) => fetch(`${clienteApi.baseApi}${url}`, {
    credentials: 'include',
    headers: { Authorization: `Bearer ${authToken}` },
    ...(signal ? { signal } : {})
  });
  let respuesta = await intentar(token);
  if (respuesta.status === 401) {
    const tokenRenovado = await clienteApi.intentarRefrescarToken();
    if (tokenRenovado) respuesta = await intentar(tokenRenovado);
  }
  if (respuesta.status === 401) throw new Error('La sesión docente expiró. Inicia sesión nuevamente para descargar el paquete.');
  return respuesta;
}

async function leerDescargaConProgreso(resp: Response, loteId: string, notificar: NotificarEstadoDescarga, iniciadoEn: number) {
  const totalHeader = Number(resp.headers.get('Content-Length'));
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : undefined;
  const reader = resp.body?.getReader();
  if (!reader) {
    const blob = await resp.blob();
    if (total !== undefined && blob.size !== total) {
      throw new Error(`La descarga terminó incompleta (${blob.size} de ${total} bytes). Reintenta este mismo lote.`);
    }
    notificar({ loteId, estado: 'descargando', recibidos: blob.size, total, iniciadoEn });
    return blob;
  }
  const partes: ArrayBuffer[] = [];
  let recibidos = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value?.byteLength) continue;
    partes.push(new Uint8Array(value).buffer);
    recibidos += value.byteLength;
    notificar({ loteId, estado: 'descargando', recibidos, total, iniciadoEn });
  }
  if (total !== undefined && recibidos !== total) {
    throw new Error(`La descarga terminó incompleta (${recibidos} de ${total} bytes). Reintenta este mismo lote.`);
  }
  return new Blob(partes, { type: resp.headers.get('Content-Type') || 'application/pdf' });
}

async function solicitarYValidarPdfLote(url: string, token: string, loteId: string, notificar: NotificarEstadoDescarga) {
  const iniciadoEn = Date.now();
  const controlador = new AbortController();
  const timeout = globalThis.setTimeout(() => controlador.abort(new Error('La descarga excedió 180 segundos.')), 180_000);
  const actualizar = (estado: EstadoDescargaLote['estado'], extras: Partial<EstadoDescargaLote> = {}) =>
    notificar({ loteId, estado, recibidos: 0, iniciadoEn, ...extras });
  try {
    actualizar('solicitando');
    const resp = await solicitarPdfLote(url, token, controlador.signal);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}. Puedes reintentar la descarga del lote ${loteId}.`);
    const totalHeader = Number(resp.headers.get('Content-Length'));
    actualizar('descargando', { total: Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : undefined });
    const blob = await leerDescargaConProgreso(resp, loteId, notificar, iniciadoEn);
    actualizar('validando', { recibidos: blob.size, total: blob.size });
    if (blob.size < 8) throw new Error('El PDF recibido está vacío o incompleto. Reintenta este mismo lote.');
    const firmaPdf = new TextDecoder().decode(await blob.slice(0, 5).arrayBuffer());
    if (firmaPdf !== '%PDF-') throw new Error('El archivo recibido no tiene una cabecera PDF válida. Reintenta este mismo lote.');
    await validarHashDescargaPdf(blob, resp.headers.get('X-EvaluaPro-PDF-SHA256'));
    return { resp, blob, iniciadoEn };
  } catch (error) {
    const mensaje = error instanceof Error && error.name === 'AbortError'
      ? `La descarga del lote ${loteId} superó 180 segundos. Puedes reintentarla sin generar otro lote.`
      : error instanceof Error ? error.message : `No se pudo descargar el lote ${loteId}.`;
    actualizar('error', { mensaje });
    throw new Error(mensaje, { cause: error });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}
export type ExamenGeneradoResumen = {
  _id: string;
  folio: string;
  loteId?: string;
  plantillaId: string;
  periodoId?: string;
  origenGeneracion?: string;
  archivadoEn?: string | null;
  alumnoId?: string | null;
  tipoExamen?: string | null;
  estado?: string;
  generadoEn?: string;
  descargadoEn?: string;
  paginas?: Array<{ numero: number; qrTexto?: string; preguntasDel?: number; preguntasAl?: number }>;
};

type Params = {
  avisarSinPermiso: (mensaje: string) => void;
  puedeDescargarExamenes: boolean;
  puedeRegenerarExamenes: boolean;
  puedeArchivarExamenes: boolean;
  descargandoExamenId: string | null;
  regenerandoExamenId: string | null;
  archivandoExamenId: string | null;
  setDescargandoExamenId: (value: string | null) => void;
  setRegenerandoExamenId: (value: string | null) => void;
  setArchivandoExamenId: (value: string | null) => void;
  setMensajeGeneracion: (value: string) => void;
  setMensajeGeneracionError?: (value: string) => void;
  cargarExamenesGenerados: () => Promise<void>;
  enviarConPermiso: EnviarConPermiso;
  lotePdfUrl: string | null;
  notificarEstadoDescarga?: NotificarEstadoDescarga;
};

export function usePlantillasGeneradosActions({
  avisarSinPermiso,
  puedeDescargarExamenes,
  puedeRegenerarExamenes,
  puedeArchivarExamenes,
  descargandoExamenId,
  regenerandoExamenId,
  archivandoExamenId,
  setDescargandoExamenId,
  setRegenerandoExamenId,
  setArchivandoExamenId,
  setMensajeGeneracion,
  setMensajeGeneracionError,
  cargarExamenesGenerados,
  enviarConPermiso,
  lotePdfUrl,
  notificarEstadoDescarga = () => undefined
}: Params) {
  const confirm = useConfirmDialog();
  const notificarRecuperacionSesion = useCallback((error: unknown) => {
    const action = accionToastSesionParaError(error, 'docente');
    if (!action) return;
    emitToast({
      level: 'warn',
      title: 'Recupera tu sesión',
      message: 'Recupera el acceso y vuelve a intentar la operación.',
      action
    });
  }, []);
  const informarErrorGeneracion = useCallback((mensaje: string) => {
    (setMensajeGeneracionError ?? setMensajeGeneracion)(mensaje);
  }, [setMensajeGeneracion, setMensajeGeneracionError]);
  const descargarPdfExamen = useCallback(
    async (examen: ExamenGeneradoResumen) => {
      if (descargandoExamenId === examen._id) return;
      if (!puedeDescargarExamenes) {
        avisarSinPermiso('No tienes permiso para descargar examenes.');
        return;
      }
      const token = obtenerTokenDocente();
      if (!token) {
        informarErrorGeneracion('Sesion no valida. Vuelve a iniciar sesion.');
        return;
      }

      const intentar = async (t: string) =>
        fetch(`${clienteApi.baseApi}/examenes/generados/${encodeURIComponent(examen._id)}/pdf`, {
          credentials: 'include',
          headers: { Authorization: `Bearer ${t}` }
        });

      try {
        setDescargandoExamenId(examen._id);
        setMensajeGeneracion('');

        let resp = await intentar(token);
        if (resp.status === 401) {
          const nuevo = await clienteApi.intentarRefrescarToken();
          if (nuevo) resp = await intentar(nuevo);
        }

        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

        const blob = await resp.blob();
        const cd = resp.headers.get('Content-Disposition') || '';
        const match = cd.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i);
        const nombreDesdeHeader = match
          ? decodeURIComponent(String(match[1] || match[2] || match[3] || '').trim().replace(/^"|"$/g, ''))
          : '';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nombreDesdeHeader || `examen_${String(examen.folio || 'examen')}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        emitToast({ level: 'ok', title: 'PDF', message: 'Descarga iniciada', durationMs: 1800 });
        await cargarExamenesGenerados();
      } catch (error) {
        const msg = mensajeDeError(error, 'No se pudo descargar el PDF');
        informarErrorGeneracion(msg);
        notificarRecuperacionSesion(error);
      } finally {
        setDescargandoExamenId(null);
      }
    },
    [
      avisarSinPermiso,
      cargarExamenesGenerados,
      descargandoExamenId,
      puedeDescargarExamenes,
      setDescargandoExamenId,
      setMensajeGeneracion,
      informarErrorGeneracion,
      notificarRecuperacionSesion
    ]
  );

  const regenerarPdfExamen = useCallback(
    async (examen: ExamenGeneradoResumen) => {
      if (regenerandoExamenId === examen._id) return;
      if (!puedeRegenerarExamenes) {
        avisarSinPermiso('No tienes permiso para regenerar examenes.');
        return;
      }
      try {
        setMensajeGeneracion('');
        setRegenerandoExamenId(examen._id);

        const yaDescargado = Boolean(String(examen.descargadoEn || '').trim());

        let forzar = false;
        if (yaDescargado) {
          const ok = await confirm({
            title: 'Regenerar PDF descargado',
            message: 'Este examen ya fue descargado anteriormente.',
            details: ['Regenerarlo puede cambiar el PDF y desalinear copias ya impresas o descargadas.'],
            confirmLabel: 'Sí, regenerar',
            tone: 'warning'
          });
          if (!ok) return;
          forzar = true;
        }

        await enviarConPermiso(
          'examenes:regenerar',
          `/examenes/generados/${encodeURIComponent(examen._id)}/regenerar`,
          { ...(forzar ? { forzar: true } : {}) },
          'No tienes permiso para regenerar examenes.'
        );

        emitToast({ level: 'ok', title: 'Examen', message: 'PDF regenerado', durationMs: 2000 });
        await cargarExamenesGenerados();
      } catch (error) {
        const msg = mensajeDeError(error, 'No se pudo regenerar el PDF');
        informarErrorGeneracion(msg);
        notificarRecuperacionSesion(error);
      } finally {
        setRegenerandoExamenId(null);
      }
    },
    [
      avisarSinPermiso,
      cargarExamenesGenerados,
      confirm,
      enviarConPermiso,
      puedeRegenerarExamenes,
      regenerandoExamenId,
      setMensajeGeneracion,
      setRegenerandoExamenId,
      informarErrorGeneracion,
      notificarRecuperacionSesion
    ]
  );

  const descargarPdfLote = useCallback(async () => {
    if (!lotePdfUrl) return;
    if (!puedeDescargarExamenes) {
      avisarSinPermiso('No tienes permiso para descargar examenes.');
      return;
    }
    const token = obtenerTokenDocente();
    if (!token) {
      informarErrorGeneracion('Sesion no valida. Vuelve a iniciar sesion.');
      return;
    }
    try {
      const loteId = decodeURIComponent(lotePdfUrl.match(/\/lote\/([^/?]+)/)?.[1] ?? 'lote-generado');
      const { resp, blob, iniciadoEn } = await solicitarYValidarPdfLote(lotePdfUrl, token, loteId, notificarEstadoDescarga);
      const cd = resp.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i);
      const nombreDesdeHeader = match
        ? decodeURIComponent(String(match[1] || match[2] || match[3] || '').trim().replace(/^"|"$/g, ''))
        : '';
      iniciarDescargaEnNavegador(blob, nombreDesdeHeader || 'paquete_examenes.pdf', 'PDF consolidado');
      notificarEstadoDescarga({ loteId, estado: 'solicitada', recibidos: blob.size, total: blob.size, iniciadoEn });
      await cargarExamenesGenerados();
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo descargar el PDF de lote');
      if (lotePdfUrl) {
        const loteId = decodeURIComponent(lotePdfUrl.match(/\/lote\/([^/?]+)/)?.[1] ?? 'lote-generado');
        notificarEstadoDescarga({ loteId, estado: 'error', recibidos: 0, iniciadoEn: Date.now(), mensaje: msg });
      }
      informarErrorGeneracion(msg);
      notificarRecuperacionSesion(error);
    }
  }, [avisarSinPermiso, cargarExamenesGenerados, lotePdfUrl, notificarEstadoDescarga, puedeDescargarExamenes, informarErrorGeneracion, notificarRecuperacionSesion]);

  const descargarPdfLotePorId = useCallback(
    async (loteId: string) => {
      const lote = String(loteId || '').trim();
      if (!lote) return;
      if (!puedeDescargarExamenes) {
        avisarSinPermiso('No tienes permiso para descargar examenes.');
        return;
      }
      const token = obtenerTokenDocente();
      if (!token) {
        informarErrorGeneracion('Sesion no valida. Vuelve a iniciar sesion.');
        return;
      }
      try {
        const { resp, blob, iniciadoEn } = await solicitarYValidarPdfLote(
          `/examenes/generados/lote/${encodeURIComponent(lote)}/pdf`, token, lote, notificarEstadoDescarga
        );
        const cd = resp.headers.get('Content-Disposition') || '';
        const match = cd.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i);
        const nombreDesdeHeader = match
          ? decodeURIComponent(String(match[1] || match[2] || match[3] || '').trim().replace(/^"|"$/g, ''))
          : '';
        iniciarDescargaEnNavegador(blob, nombreDesdeHeader || `paquete_examenes_${lote}.pdf`, 'PDF consolidado');
        notificarEstadoDescarga({ loteId: lote, estado: 'solicitada', recibidos: blob.size, total: blob.size, iniciadoEn });
        await cargarExamenesGenerados();
      } catch (error) {
        const msg = mensajeDeError(error, 'No se pudo descargar el PDF del paquete');
        notificarEstadoDescarga({ loteId: lote, estado: 'error', recibidos: 0, iniciadoEn: Date.now(), mensaje: msg });
        informarErrorGeneracion(msg);
        notificarRecuperacionSesion(error);
      }
    },
    [avisarSinPermiso, cargarExamenesGenerados, notificarEstadoDescarga, puedeDescargarExamenes, informarErrorGeneracion, notificarRecuperacionSesion]
  );

  const descargarZipLote = useCallback(async () => {
    if (!lotePdfUrl) return;
    const url = lotePdfUrl.replace(/\/pdf(?:\?.*)?$/i, '/zip');
    if (url === lotePdfUrl) {
      informarErrorGeneracion('No se pudo identificar el lote para descargar sus exámenes individuales.');
      return;
    }
    if (!puedeDescargarExamenes) {
      avisarSinPermiso('No tienes permiso para descargar examenes.');
      return;
    }
    const token = obtenerTokenDocente();
    if (!token) {
      informarErrorGeneracion('Sesion no valida. Vuelve a iniciar sesion.');
      return;
    }
    try {
      const resp = await solicitarPdfLote(url, token);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      await validarHashDescargaZip(blob, resp.headers.get('X-EvaluaPro-ZIP-SHA256'));
      const cd = resp.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i);
      const nombre = match ? decodeURIComponent(String(match[1] || match[2] || match[3] || '').trim().replace(/^"|"$/g, '')) : '';
      iniciarDescargaEnNavegador(blob, nombre || 'examenes_individuales.zip', 'ZIP de exámenes individuales');
      await cargarExamenesGenerados();
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo descargar el ZIP de exámenes individuales');
      informarErrorGeneracion(msg);
      notificarRecuperacionSesion(error);
    }
  }, [avisarSinPermiso, cargarExamenesGenerados, lotePdfUrl, puedeDescargarExamenes, informarErrorGeneracion, notificarRecuperacionSesion]);

  const descargarZipLotePorId = useCallback(async (loteId: string) => {
    const lote = String(loteId || '').trim();
    if (!lote) return;
    if (!puedeDescargarExamenes) {
      avisarSinPermiso('No tienes permiso para descargar examenes.');
      return;
    }
    const token = obtenerTokenDocente();
    if (!token) {
      informarErrorGeneracion('Sesion no valida. Vuelve a iniciar sesion.');
      return;
    }
    try {
      const resp = await solicitarPdfLote(`/examenes/generados/lote/${encodeURIComponent(lote)}/zip`, token);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      await validarHashDescargaZip(blob, resp.headers.get('X-EvaluaPro-ZIP-SHA256'));
      const cd = resp.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i);
      const nombre = match ? decodeURIComponent(String(match[1] || match[2] || match[3] || '').trim().replace(/^"|"$/g, '')) : '';
      iniciarDescargaEnNavegador(blob, nombre || `examenes_individuales_${lote}.zip`, 'ZIP de exámenes individuales');
      await cargarExamenesGenerados();
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo descargar el ZIP de exámenes individuales');
      informarErrorGeneracion(msg);
      notificarRecuperacionSesion(error);
    }
  }, [avisarSinPermiso, cargarExamenesGenerados, puedeDescargarExamenes, informarErrorGeneracion, notificarRecuperacionSesion]);

  const eliminarExamenGenerado = useCallback(
    async (examen: ExamenGeneradoResumen) => {
      if (archivandoExamenId === examen._id) return;
      if (!puedeArchivarExamenes) {
        avisarSinPermiso('No tienes permiso para archivar este examen.');
        return;
      }
      try {
        setMensajeGeneracion('');
        setArchivandoExamenId(examen._id);

        const ok = await confirm({
          title: 'Ocultar examen generado',
          message: `El folio ${String(examen.folio || '').trim() || 'sin folio'} dejará de mostrarse en el listado activo.`,
          details: ['Los datos del examen se conservarán para trazabilidad.'],
          confirmLabel: 'Sí, ocultar examen',
          tone: 'warning'
        });
        if (!ok) return;

        await enviarConPermiso(
          'examenes:archivar',
          `/examenes/generados/${encodeURIComponent(examen._id)}/archivar`,
          {},
          'No tienes permiso para archivar este examen.'
        );

        emitToast({ level: 'ok', title: 'Examen archivado', message: `El folio ${examen.folio || 'sin folio'} se ocultó del listado activo y se conservó para trazabilidad.`, durationMs: 3200 });
        await cargarExamenesGenerados();
      } catch (error) {
        const msg = mensajeDeError(error, `No se pudo archivar el folio ${examen.folio || 'sin folio'}`);
        informarErrorGeneracion(msg);
        notificarRecuperacionSesion(error);
      } finally {
        setArchivandoExamenId(null);
      }
    },
    [
      avisarSinPermiso,
      cargarExamenesGenerados,
      confirm,
      enviarConPermiso,
      puedeArchivarExamenes,
      archivandoExamenId,
      setArchivandoExamenId,
      setMensajeGeneracion,
      informarErrorGeneracion,
      notificarRecuperacionSesion
    ]
  );

  return {
    descargarPdfExamen,
    descargarPdfLote,
    descargarPdfLotePorId,
    descargarZipLote,
    descargarZipLotePorId,
    regenerarPdfExamen,
    eliminarExamenGenerado
  };
}

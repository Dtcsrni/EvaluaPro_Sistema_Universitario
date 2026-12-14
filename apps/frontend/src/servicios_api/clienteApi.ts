/**
 * Cliente API simple para frontend docente/alumno.
 */
import {
  crearClienteJsonBase,
  crearGestorEventosUso,
  crearPublicadorEventosUsoJson,
  DetalleErrorRemoto,
  ErrorRemoto,
  fetchConManejoErrores,
  mensajeUsuarioDeError
} from './clienteComun';

const baseApi = import.meta.env.VITE_API_BASE_URL || '/api';
const supervisorPort = String(import.meta.env.VITE_EVALUAPRO_MODE || 'prod').trim().toLowerCase() === 'dev' ? 4520 : 4519;
export function abrirPaginaReconectar() {
  const url = `http://127.0.0.1:${supervisorPort}/reconnect?run=1`;
  const tab = window.open(url, '_blank', 'noopener,noreferrer');
  if (!tab) window.location.assign(url);
}

const toastReconectar = {
  id: 'api-unreachable',
  title: 'Sin conexion',
  message: 'No se pudo contactar la API docente.',
  action: {
    label: 'Reconectar',
    onClick: abrirPaginaReconectar
  }
};
const claveToken = 'tokenDocente';
const claveEquipoSincronizacion = 'evaluapro.equipo.sincronizacion';

export function obtenerIdEquipoSincronizacion(): string {
  try {
    const existente = String(localStorage.getItem(claveEquipoSincronizacion) || '').trim();
    if (/^[A-Za-z0-9._:-]{8,128}$/.test(existente)) return existente;
    const nuevo = typeof crypto?.randomUUID === 'function'
      ? `web-${crypto.randomUUID()}`
      : `web-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    localStorage.setItem(claveEquipoSincronizacion, nuevo);
    return nuevo;
  } catch {
    return 'web-efimero';
  }
}

export type { DetalleErrorRemoto };
export { ErrorRemoto };

export function guardarTokenDocente(token: string, persistente: boolean = true): boolean {
  const valor = String(token || '').trim();
  if (!valor) return false;

  try {
    if (persistente) {
      localStorage.setItem(claveToken, valor);
      sessionStorage.removeItem(claveToken);
    } else {
      sessionStorage.setItem(claveToken, valor);
      localStorage.removeItem(claveToken);
    }
    return obtenerTokenDocente() === valor;
  } catch {
    return false;
  }
}

export function obtenerTokenDocente() {
  try {
    const tokenPersistente = globalThis.localStorage?.getItem(claveToken);
    if (tokenPersistente) return tokenPersistente;
  } catch {
    // El almacenamiento puede no estar disponible fuera de un contexto de navegador.
  }

  try {
    return globalThis.sessionStorage?.getItem(claveToken) ?? null;
  } catch {
    return null;
  }
}

export function limpiarTokenDocente() {
  try {
    globalThis.localStorage?.removeItem(claveToken);
  } catch {
    // Continuar con el almacenamiento de sesión aunque el persistente no esté disponible.
  }
  try {
    globalThis.sessionStorage?.removeItem(claveToken);
  } catch {
    // La limpieza no debe romper el cierre de sesión si el almacenamiento está bloqueado.
  }
}

function tokenDocenteEsPersistente() {
  try {
    return localStorage.getItem(claveToken) !== null;
  } catch {
    return true;
  }
}

export function crearClienteApi() {
  const inicioApp = Date.now();
  const silenciarDuranteArranque = () => Date.now() - inicioApp < 15_000;
  // A lo sumo una repetición de lectura ante fallos transitorios; las escrituras
  // y la rotación del token se mantienen sin reintento automático.
  const retryApi = { intentos: 1, baseMs: 1500, maxMs: 5000, jitterMs: 250 };

  type EventoUso = {
    sessionId?: string;
    pantalla?: string;
    accion: string;
    exito?: boolean;
    duracionMs?: number;
    meta?: unknown;
  };

  const { registrarEventosUso } = crearGestorEventosUso<EventoUso>({
    obtenerToken: obtenerTokenDocente,
    publicarLote: crearPublicadorEventosUsoJson<EventoUso>({
      obtenerToken: obtenerTokenDocente,
      url: `${baseApi}/analiticas/eventos-uso`,
      credentials: 'include',
      headers: { 'X-EvaluaPro-Equipo': obtenerIdEquipoSincronizacion() }
    })
  });

  type RequestOptions = { timeoutMs?: number; headers?: Record<string, string>; retry?: { intentos?: number; baseMs?: number; maxMs?: number; jitterMs?: number } };

  let refreshEnCurso: Promise<string | null> | null = null;

  async function intentarRefrescarToken(): Promise<string | null> {
    if (refreshEnCurso) return refreshEnCurso;
    refreshEnCurso = (async () => {
      try {
        const resp = await fetchConManejoErrores<{ token: string }>({
          fetcher: (signal) =>
            fetch(`${baseApi}/autenticacion/refrescar`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: '{}',
              signal
            }),
          mensajeServicio: 'API no disponible',
          timeoutMs: 10_000,
          toastUnreachable: toastReconectar,
          toastTimeout: {
            id: 'api-timeout',
            title: 'Tiempo de espera',
            message: 'La API tardo demasiado en responder.'
          },
          toastServerError: {
            id: 'api-server-error',
            title: 'API con error',
            message: (status) => `La API respondio con HTTP ${status}.`
          },
          retry: { intentos: 0 },
          silenciarUnreachable: silenciarDuranteArranque(),
          silenciarTimeout: silenciarDuranteArranque(),
          silenciarServerError: silenciarDuranteArranque()
        });

        if (resp?.token) {
          // Conserva la decisión original del usuario: un refresh no debe
          // convertir una sesión de pestaña en una sesión persistente.
          guardarTokenDocente(resp.token, tokenDocenteEsPersistente());
          return resp.token;
        }
        return null;
      } catch {
        return null;
      } finally {
        refreshEnCurso = null;
      }
    })();
    return refreshEnCurso;
  }

  const clienteBase = crearClienteJsonBase({
    baseUrl: baseApi,
    mensajeServicio: 'API no disponible',
    obtenerToken: obtenerTokenDocente,
    refrescarToken: intentarRefrescarToken,
    credentials: 'include',
    headers: { 'X-EvaluaPro-Equipo': obtenerIdEquipoSincronizacion() },
    retry: retryApi,
    silenciarDuranteArranque,
    toastUnreachable: toastReconectar,
    toastTimeout: {
      id: 'api-timeout',
      title: 'Tiempo de espera',
      message: 'La API tardo demasiado en responder.'
    },
    toastServerError: {
      id: 'api-server-error',
      title: 'API con error',
      message: (status) => `La API respondio con HTTP ${status}.`
    }
  });

  async function enviarFormDataConMetodo<T>(metodo: 'POST' | 'PUT', ruta: string, formData: FormData): Promise<T> {
    const ejecutar = (token: string | null) => fetch(`${baseApi}${ruta}`, {
      method: metodo,
      headers: { 'X-EvaluaPro-Equipo': obtenerIdEquipoSincronizacion(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      credentials: 'include',
      body: formData
    });
    let resp = await ejecutar(obtenerTokenDocente());
    if (resp.status === 401) {
      const token = await intentarRefrescarToken();
      if (token) resp = await ejecutar(token);
    }
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({})) as { error?: { mensaje?: string } };
      throw new Error(body?.error?.mensaje ?? `Error HTTP ${resp.status}`);
    }
    return resp.json() as Promise<T>;
  }

  async function enviarFormData<T>(ruta: string, formData: FormData): Promise<T> {
    return enviarFormDataConMetodo<T>('POST', ruta, formData);
  }

  async function actualizarFormData<T>(ruta: string, formData: FormData): Promise<T> {
    return enviarFormDataConMetodo<T>('PUT', ruta, formData);
  }

  async function enviarBinario(ruta: string, body: BodyInit | Uint8Array, opciones?: { contentType?: string; timeoutMs?: number }): Promise<Response> {
    const ejecutar = async (token: string | null) => {
      const controlador = new AbortController();
      const timeout = window.setTimeout(() => controlador.abort(), opciones?.timeoutMs ?? 120_000);
      try {
        return await fetch(`${baseApi}${ruta}`, {
          method: 'POST',
          headers: {
            'Content-Type': opciones?.contentType || 'application/octet-stream',
            'X-EvaluaPro-Equipo': obtenerIdEquipoSincronizacion(),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          credentials: 'include',
          body: body as unknown as BodyInit,
          signal: controlador.signal
        });
      } finally {
        window.clearTimeout(timeout);
      }
    };

    let respuesta = await ejecutar(obtenerTokenDocente());
    if (respuesta.status === 401) {
      const token = await intentarRefrescarToken();
      if (token) respuesta = await ejecutar(token);
    }
    if (!respuesta.ok) {
      const bodyError = await respuesta.json().catch(() => ({})) as { error?: { mensaje?: string } };
      throw new Error(bodyError?.error?.mensaje || `Error HTTP ${respuesta.status}`);
    }
    return respuesta;
  }

  async function obtenerBinario(ruta: string, opciones?: { timeoutMs?: number }): Promise<Response> {
    const ejecutar = async (token: string | null) => {
      const controlador = new AbortController();
      const timeout = window.setTimeout(() => controlador.abort(), opciones?.timeoutMs ?? 120_000);
      try {
        return await fetch(`${baseApi}${ruta}`, {
          method: 'GET',
          headers: {
            'X-EvaluaPro-Equipo': obtenerIdEquipoSincronizacion(),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          credentials: 'include',
          signal: controlador.signal
        });
      } finally {
        window.clearTimeout(timeout);
      }
    };

    let respuesta = await ejecutar(obtenerTokenDocente());
    if (respuesta.status === 401) {
      const token = await intentarRefrescarToken();
      if (token) respuesta = await ejecutar(token);
    }
    if (!respuesta.ok) {
      const bodyError = await respuesta.json().catch(() => ({})) as { error?: { mensaje?: string } };
      throw new Error(bodyError?.error?.mensaje || `Error HTTP ${respuesta.status}`);
    }
    return respuesta;
  }

  return {
    baseApi,
    obtener: <T>(ruta: string, opciones?: RequestOptions) => clienteBase.obtener<T>(ruta, opciones),
    enviar: <T>(ruta: string, payload: unknown, opciones?: RequestOptions) => clienteBase.enviar<T>(ruta, payload, opciones),
    actualizar: <T>(ruta: string, payload: unknown, opciones?: RequestOptions) => clienteBase.actualizar<T>(ruta, payload, opciones),
    eliminar: <T>(ruta: string, opciones?: RequestOptions) => clienteBase.eliminar<T>(ruta, opciones),
    enviarFormData,
    actualizarFormData,
    enviarBinario,
    obtenerBinario,
    registrarEventosUso,
    mensajeUsuarioDeError,
    intentarRefrescarToken
  };
}

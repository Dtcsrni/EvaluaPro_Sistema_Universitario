/**
 * Seccion de banco de preguntas.
 *
 * Responsabilidad:
 * - Gestion de preguntas (crear/editar/archivar)
 * - Gestion de temas por periodo
 * - Ajustes masivos de reactivos por tema
 *
 * Nota de mantenimiento:
 * La UI esta fragmentada en components/features; este archivo concentra
 * la orquestacion de estado hasta completar la extraccion total a hooks.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { accionToastSesionParaError } from '../../servicios_api/clienteComun';
import { useConfirmDialog } from '../../ui/feedback/ConfirmDialogProvider';
import { emitToast } from '../../ui/toast/toastBus';
import { estimarPaginasParaPreguntas, normalizarNombreTema, type TemaBanco } from './SeccionBanco.helpers';
import { clienteApi } from './clienteApiDocente';
import { registrarAccionDocente } from './telemetriaDocente';
import type { EnviarConPermiso, Periodo, PermisosUI, Pregunta } from './tipos';
import {
  mensajeDeError,
  obtenerVersionPregunta
} from './utilidades';
import { BancoFormularioPregunta } from './features/banco/components/BancoFormularioPregunta';
import { BancoGestionTemas } from './features/banco/components/BancoGestionTemas';
import { BancoListadoPreguntas } from './features/banco/components/BancoListadoPreguntas';
import { BancoImportacionReactivos } from './features/banco/components/BancoImportacionReactivos';
import { textoPlanoRico } from './features/banco/components/RichTextEditor';
import { estimarAltoPregunta, sugerirPreguntasARecortar } from './features/banco/hooks/estimadoresBanco';

type ManualReactivoPreview = {
  importId: string;
  planHash: string;
  summary: { create: number; noOp: number; newVersion: number; conflict: number; error: number };
};

type ManualReactivoConfirm = {
  draftReactivoIds?: string[];
  reactivoIds?: string[];
};

type VersionHistorialReactivo = {
  id: string;
  numeroVersion: number;
  enunciado: string;
  opciones: Array<{ clave: string; texto: string; esCorrecta: boolean }>;
  metadataJson: string;
  contentHash: string;
  createdAt: string;
};

type HistorialReactivo = {
  reactivo: { id: string; externalKey: string; versionActual: number; estado: string };
  versiones: VersionHistorialReactivo[];
};

type ReactivoPendienteUi = {
  id: string;
  externalKey?: string;
  version?: {
    contentHash?: string;
    enunciado?: string;
    opciones?: Array<{ clave: string; texto: string; esCorrecta: boolean }>;
  } | null;
  verificacion?: { estado: string; contentHash: string | null; verificacionId: string | null };
};

type VerificacionReactivoDraft = {
  respuestaDerivada: string;
  razonamiento: string;
  tituloFuente: string;
  referenciaFuente: string;
  urlFuente: string;
  evaluaciones: Record<string, string>;
  misconceptions: Record<string, string>;
};

const crearBorradorVerificacion = (): VerificacionReactivoDraft => ({
  respuestaDerivada: '', razonamiento: '', tituloFuente: '', referenciaFuente: '', urlFuente: '',
  evaluaciones: {}, misconceptions: {}
});

function combinarReactivos(...listas: ReactivoPendienteUi[][]): ReactivoPendienteUi[] {
  const unicos = new Map<string, ReactivoPendienteUi>();
  for (const reactivo of listas.flat()) unicos.set(reactivo.id, reactivo);
  return [...unicos.values()];
}

function esReactivoAuditable(reactivo: ReactivoPendienteUi): boolean {
  const opciones = reactivo.version?.opciones ?? [];
  const claves = new Set(opciones.map((opcion) => opcion.clave));
  return Boolean(reactivo.version?.contentHash)
    && Boolean(textoPlanoRico(String(reactivo.version?.enunciado ?? '')).trim())
    && opciones.length === 5
    && ['A', 'B', 'C', 'D', 'E'].every((clave) => claves.has(clave))
    && opciones.every((opcion) => textoPlanoRico(opcion.texto).trim().length > 0)
    && opciones.filter((opcion) => opcion.esCorrecta).length === 1;
}

async function listarReactivosPorEstado(periodoId: string, estado: 'draft' | 'review'): Promise<ReactivoPendienteUi[]> {
  const reactivos: ReactivoPendienteUi[] = [];
  const cursores = new Set<string>();
  let cursor: string | undefined;
  let paginas = 0;
  do {
    const query = new URLSearchParams({ periodoId, estado, limite: '100' });
    if (cursor) query.set('cursor', cursor);
    const pagina = await clienteApi.obtener<{
      reactivos?: ReactivoPendienteUi[];
      nextCursor?: string | null;
    }>(`/banco-preguntas/reactivos?${query.toString()}`);
    reactivos.push(...(pagina.reactivos ?? []).filter((reactivo) => Boolean(reactivo.id)));
    cursor = pagina.nextCursor || undefined;
    if (cursor && cursores.has(cursor)) throw new Error('El listado de reactivos repitió el cursor de paginación.');
    if (cursor) cursores.add(cursor);
    paginas += 1;
    if (cursor && paginas >= 1000) throw new Error('El listado de reactivos excedió el límite seguro de paginación.');
  } while (cursor);
  return reactivos;
}

function nuevaClaveManual() {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `manual-${uuid ?? `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`}`;
}

export function SeccionBanco({
  preguntas,
  cargandoPreguntas,
  errorCargaPreguntas,
  onReintentarCargaPreguntas,
  periodos,
  permisos,
  enviarConPermiso,
  avisarSinPermiso,
  onRefrescar,
  onRefrescarPlantillas,
  paginasEstimadasBackendPorTema
}: {
  preguntas: Pregunta[];
  cargandoPreguntas?: boolean;
  errorCargaPreguntas?: boolean;
  onReintentarCargaPreguntas?: () => void;
  periodos: Periodo[];
  permisos: PermisosUI;
  enviarConPermiso: EnviarConPermiso;
  avisarSinPermiso: (mensaje: string) => void;
  onRefrescar: () => void;
  onRefrescarPlantillas: () => void;
  paginasEstimadasBackendPorTema: Map<string, number>;
}) {
  const [periodoId, setPeriodoId] = useState('');
  const [enunciado, setEnunciado] = useState('');
  const [imagenUrl, setImagenUrl] = useState('');
  const [tema, setTema] = useState('');
  const [temaId, setTemaId] = useState('');
  const [opciones, setOpciones] = useState([
    { texto: '', esCorrecta: true },
    { texto: '', esCorrecta: false },
    { texto: '', esCorrecta: false },
    { texto: '', esCorrecta: false },
    { texto: '', esCorrecta: false }
  ]);
  const [mensaje, setMensaje] = useState('');
  const [mensajeEsError, setMensajeEsError] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editEnunciado, setEditEnunciado] = useState('');
  const [editImagenUrl, setEditImagenUrl] = useState('');
  const [editTema, setEditTema] = useState('');
  const [editOpciones, setEditOpciones] = useState([
    { texto: '', esCorrecta: true },
    { texto: '', esCorrecta: false },
    { texto: '', esCorrecta: false },
    { texto: '', esCorrecta: false },
    { texto: '', esCorrecta: false }
  ]);
  const [editando, setEditando] = useState(false);
  const [reactivosManualesPendientes, setReactivosManualesPendientes] = useState<ReactivoPendienteUi[]>([]);
  const [reactivosManualesRevision, setReactivosManualesRevision] = useState<ReactivoPendienteUi[]>([]);
  const [verificacionesDraft, setVerificacionesDraft] = useState<Map<string, VerificacionReactivoDraft>>(new Map());
  const [guardandoVerificacionId, setGuardandoVerificacionId] = useState<string | null>(null);
  const [cargandoReactivosPendientes, setCargandoReactivosPendientes] = useState(false);
  const [errorReactivosPendientes, setErrorReactivosPendientes] = useState('');
  const [transicionManual, setTransicionManual] = useState(false);
  const [archivandoPreguntaId, setArchivandoPreguntaId] = useState<string | null>(null);
  const [cargandoHistorialReactivo, setCargandoHistorialReactivo] = useState(false);
  const [historialReactivo, setHistorialReactivo] = useState<HistorialReactivo | null>(null);
  const [reactivoHistorialSolicitado, setReactivoHistorialSolicitado] = useState<Pregunta | null>(null);
  const [errorHistorialReactivo, setErrorHistorialReactivo] = useState('');
  const [versionBase, setVersionBase] = useState<number | null>(null);
  const [versionComparada, setVersionComparada] = useState<number | null>(null);
  const claveManualRef = useRef(nuevaClaveManual());
  const fechaManualRef = useRef(new Date().toISOString());
  const requestIdsMutacionTemaRef = useRef(new Map<string, string>());

  function actualizarBorradorVerificacion(id: string, cambios: Partial<VerificacionReactivoDraft>) {
    setVerificacionesDraft((actuales) => {
      const siguiente = new Map(actuales);
      siguiente.set(id, { ...(actuales.get(id) ?? crearBorradorVerificacion()), ...cambios });
      return siguiente;
    });
  }

  async function guardarVerificacionReactivo(reactivo: ReactivoPendienteUi) {
    const borrador = verificacionesDraft.get(reactivo.id) ?? crearBorradorVerificacion();
    const opciones = reactivo.version?.opciones ?? [];
    if (!esReactivoAuditable(reactivo) || !['A', 'B', 'C', 'D', 'E'].includes(borrador.respuestaDerivada)
      || borrador.razonamiento.trim().length < 20 || borrador.tituloFuente.trim().length < 3 || borrador.referenciaFuente.trim().length < 3
      || opciones.some((opcion) => (borrador.evaluaciones[opcion.clave] ?? '').trim().length < 10)
      || opciones.filter((opcion) => opcion.clave !== borrador.respuestaDerivada).some((opcion) => (borrador.misconceptions[opcion.clave] ?? '').trim().length < 3)) {
      mostrarMensajeBanco('Completa la respuesta derivada, razonamiento, fuente y evaluación de las cinco opciones antes de guardar.', true);
      return;
    }
    try {
      setGuardandoVerificacionId(reactivo.id);
      const sessionKey = `evaluapro-verificacion:${reactivo.id}:${reactivo.version?.contentHash}`;
      let clientRequestId = sessionStorage.getItem(sessionKey);
      if (!clientRequestId) {
        clientRequestId = globalThis.crypto.randomUUID();
        sessionStorage.setItem(sessionKey, clientRequestId);
      }
      const resultado = await enviarConPermiso('banco:revisar', `/banco-preguntas/reactivos/${encodeURIComponent(reactivo.id)}/verificaciones`, {
        clientRequestId,
        contentHash: reactivo.version?.contentHash,
        respuestaDerivada: borrador.respuestaDerivada,
        razonamiento: borrador.razonamiento.trim(),
        opcionesRevision: opciones.map((opcion) => ({ clave: opcion.clave, evaluacion: borrador.evaluaciones[opcion.clave]?.trim(), ...(opcion.clave !== borrador.respuestaDerivada ? { misconception: borrador.misconceptions[opcion.clave]?.trim() } : {}) })),
        fuentes: [{ titulo: borrador.tituloFuente.trim(), referencia: borrador.referenciaFuente.trim(), ...(borrador.urlFuente.trim() ? { url: borrador.urlFuente.trim() } : {}) }]
      }, 'No tienes permiso para registrar verificaciones de reactivos.') as { verificacion?: { id: string; contentHash: string; disposicion: string; respuestaDerivada?: string; respuestaMarcada?: string } };
      if (resultado.verificacion?.disposicion !== 'verificada') {
        sessionStorage.removeItem(sessionKey);
        mostrarMensajeBanco(`Respuesta derivada ${resultado.verificacion?.respuestaDerivada ?? 'desconocida'}; clave registrada ${resultado.verificacion?.respuestaMarcada ?? 'desconocida'}. Corrige el reactivo mediante una nueva versión y repite la revisión.`, true);
        return;
      }
      setReactivosManualesPendientes((actuales) => actuales.map((item) => item.id === reactivo.id ? { ...item, verificacion: { estado: 'verificada', contentHash: reactivo.version?.contentHash ?? null, verificacionId: resultado.verificacion?.id ?? null } } : item));
      setReactivosManualesRevision((actuales) => actuales.map((item) => item.id === reactivo.id ? { ...item, verificacion: { estado: 'verificada', contentHash: reactivo.version?.contentHash ?? null, verificacionId: resultado.verificacion?.id ?? null } } : item));
      mostrarMensajeBanco('Verificación independiente guardada para esta versión.');
    } catch (error) {
      mostrarMensajeBanco(mensajeDeError(error, 'No se pudo guardar la verificación'), true);
      notificarRecuperacionSesion(error);
    } finally {
      setGuardandoVerificacionId(null);
    }
  }

  const [temasBanco, setTemasBanco] = useState<TemaBanco[]>([]);
  const [cargandoTemas, setCargandoTemas] = useState(false);
  const [errorCargaTemas, setErrorCargaTemas] = useState('');
  const solicitudTemasRef = useRef(0);
  const solicitudReactivosPendientesRef = useRef(0);
  const periodoTemasRef = useRef('');
  const periodoPendientesRef = useRef('');
  const [temaNuevo, setTemaNuevo] = useState('');
  const [creandoTema, setCreandoTema] = useState(false);
  const [temaEditandoId, setTemaEditandoId] = useState<string | null>(null);
  const [temaEditandoNombre, setTemaEditandoNombre] = useState('');
  const [guardandoTema, setGuardandoTema] = useState(false);
  const [archivandoTemaId, setArchivandoTemaId] = useState<string | null>(null);
  const [temasAbierto, setTemasAbierto] = useState(true);
  const temasPrevLenRef = useRef(0);
  const puedeLeer = permisos.banco.leer;
  const puedeGestionar = permisos.banco.gestionar;
  const puedeArchivar = permisos.banco.archivar;
  const bloqueoEdicion = !puedeGestionar;

  function mostrarMensajeBanco(texto: string, esError = false) {
    setMensaje(texto);
    setMensajeEsError(esError);
  }

  function limpiarMensajeBanco() {
    mostrarMensajeBanco('');
  }

  function notificarRecuperacionSesion(error: unknown) {
    const action = accionToastSesionParaError(error, 'docente');
    if (!action) return;
    emitToast({
      level: 'warn',
      title: 'Recupera tu sesión',
      message: 'Recupera el acceso y vuelve a intentar la operación.',
      durationMs: 5200,
      action
    });
  }

  function obtenerClientRequestIdTema(clave: string): string {
    const actual = requestIdsMutacionTemaRef.current.get(clave);
    if (actual) return actual;
    const nuevo = crypto.randomUUID();
    requestIdsMutacionTemaRef.current.set(clave, nuevo);
    return nuevo;
  }

  const [ajusteTemaId, setAjusteTemaId] = useState<string | null>(null);
  const [ajustePaginasObjetivo, setAjustePaginasObjetivo] = useState<number>(1);
  const [ajusteAccion, setAjusteAccion] = useState<'mover' | 'quitar'>('mover');
  const [ajusteTemaDestinoId, setAjusteTemaDestinoId] = useState<string>('');
  const [ajusteSeleccion, setAjusteSeleccion] = useState<Set<string>>(new Set());
  const [moviendoTema, setMoviendoTema] = useState(false);

  const [sinTemaDestinoId, setSinTemaDestinoId] = useState<string>('');
  const [sinTemaSeleccion, setSinTemaSeleccion] = useState<Set<string>>(new Set());
  const [moviendoSinTema, setMoviendoSinTema] = useState(false);
  const confirm = useConfirmDialog();

  useEffect(() => {
    if (periodoId) return;
    if (!Array.isArray(periodos) || periodos.length === 0) return;
    setPeriodoId(periodos[0]._id);
  }, [periodoId, periodos]);

  useEffect(() => {
    setTema('');
    setTemaId('');
  }, [periodoId, puedeLeer]);

  const refrescarTemas = useCallback(async () => {
    const solicitud = ++solicitudTemasRef.current;
    if (periodoTemasRef.current !== periodoId) {
      periodoTemasRef.current = periodoId;
      setTemasBanco([]);
      setErrorCargaTemas('');
    }
    if (!periodoId) {
      setTemasBanco([]);
      setErrorCargaTemas('');
      setCargandoTemas(false);
      return;
    }
    if (!puedeLeer) {
      setTemasBanco([]);
      setErrorCargaTemas('');
      setCargandoTemas(false);
      return;
    }
    try {
      setCargandoTemas(true);
      setErrorCargaTemas('');
      const payload = await clienteApi.obtener<{ temas: TemaBanco[] }>(
        `/banco-preguntas/temas?periodoId=${encodeURIComponent(periodoId)}`
      );
      if (solicitud !== solicitudTemasRef.current) return;
      setTemasBanco(Array.isArray(payload.temas) ? payload.temas : []);
    } catch (error) {
      if (solicitud !== solicitudTemasRef.current) return;
      const msg = mensajeDeError(error, 'No se pudieron cargar temas');
      setErrorCargaTemas(msg);
    } finally {
      if (solicitud === solicitudTemasRef.current) setCargandoTemas(false);
    }
  }, [periodoId, puedeLeer]);

  useEffect(() => {
    void refrescarTemas();
  }, [refrescarTemas]);

  const refrescarReactivosPendientes = useCallback(async () => {
    const solicitud = ++solicitudReactivosPendientesRef.current;
    if (!periodoId || !puedeLeer) {
      periodoPendientesRef.current = '';
      setReactivosManualesPendientes([]);
      setReactivosManualesRevision([]);
      setErrorReactivosPendientes('');
      setCargandoReactivosPendientes(false);
      return;
    }

    if (periodoPendientesRef.current !== periodoId) {
      periodoPendientesRef.current = periodoId;
      setReactivosManualesPendientes([]);
      setReactivosManualesRevision([]);
    }
    setCargandoReactivosPendientes(true);
    setErrorReactivosPendientes('');
    try {
      const [borradores, revision] = await Promise.all([
        listarReactivosPorEstado(periodoId, 'draft'),
        listarReactivosPorEstado(periodoId, 'review')
      ]);
      if (solicitud !== solicitudReactivosPendientesRef.current) return;
      setReactivosManualesPendientes(borradores);
      setReactivosManualesRevision(revision);
    } catch (error) {
      if (solicitud !== solicitudReactivosPendientesRef.current) return;
      setErrorReactivosPendientes(mensajeDeError(error, 'No se pudo actualizar el estado de borradores y reactivos en revisión.'));
    } finally {
      if (solicitud === solicitudReactivosPendientesRef.current) setCargandoReactivosPendientes(false);
    }
  }, [periodoId, puedeLeer]);

  useEffect(() => {
    void refrescarReactivosPendientes();
  }, [refrescarReactivosPendientes]);

  // UX: cuando ya existe al menos 1 tema, colapsa la seccion automaticamente.
  useEffect(() => {
    const len = Array.isArray(temasBanco) ? temasBanco.length : 0;
    const prev = temasPrevLenRef.current;

    // Si la materia cambia o se queda sin temas, abre para guiar.
    if (len === 0) setTemasAbierto(true);
    // Si pasamos de 0 -> 1+ (primer tema creado), colapsa.
    if (prev === 0 && len > 0) setTemasAbierto(false);

    temasPrevLenRef.current = len;
  }, [temasBanco]);

  const preguntasMateria = useMemo(() => {
    const lista = Array.isArray(preguntas) ? preguntas : [];
    const filtradas = periodoId ? lista.filter((p) => p.periodoId === periodoId) : [];
    return [...filtradas].sort((a, b) => {
      const porFecha = String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      if (porFecha !== 0) return porFecha;
      return String(b._id).localeCompare(String(a._id));
    });
  }, [preguntas, periodoId]);

  const preguntasTemaActual = useMemo(() => {
    const nombre = normalizarNombreTema(tema);
    if (!nombre) return [];
    return preguntasMateria.filter((p) => normalizarNombreTema(p.tema) === nombre);
  }, [preguntasMateria, tema]);

  const preguntasSinTema = useMemo(() => {
    const lista = Array.isArray(preguntasMateria) ? preguntasMateria : [];
    return lista.filter((p) => !normalizarNombreTema(p.tema));
  }, [preguntasMateria]);

  const conteoPorTema = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const pregunta of preguntasMateria) {
      const nombre = normalizarNombreTema(pregunta.tema);
      if (!nombre) continue;
      mapa.set(nombre, (mapa.get(nombre) ?? 0) + 1);
    }
    return mapa;
  }, [preguntasMateria]);

  const paginasPorTema = useMemo(() => {
    const grupos = new Map<string, Pregunta[]>();
    for (const pregunta of preguntasMateria) {
      const nombre = normalizarNombreTema(pregunta.tema);
      if (!nombre) continue;
      const key = nombre.toLowerCase();
      const arr = grupos.get(key);
      if (arr) {
        arr.push(pregunta);
      } else {
        grupos.set(key, [pregunta]);
      }
    }

    const mapa = new Map<string, number>();
    for (const [key, preguntasTema] of grupos.entries()) {
      const backend = paginasEstimadasBackendPorTema.get(key);
      if (typeof backend === 'number' && Number.isFinite(backend)) {
        mapa.set(key, backend);
      } else {
        mapa.set(key, estimarPaginasParaPreguntas(preguntasTema));
      }
    }
    return mapa;
  }, [preguntasMateria, paginasEstimadasBackendPorTema]);

  const paginasTemaActual = useMemo(() => {
    if (!tema.trim()) return 0;
    return preguntasTemaActual.length ? estimarPaginasParaPreguntas(preguntasTemaActual) : 0;
  }, [preguntasTemaActual, tema]);

  const preguntasPorTemaId = useMemo(() => {
    const mapa = new Map<string, Pregunta[]>();
    const temas = Array.isArray(temasBanco) ? temasBanco : [];
    const porNombre = new Map<string, string>();
    for (const t of temas) porNombre.set(normalizarNombreTema(t.nombre).toLowerCase(), t._id);

    for (const pregunta of preguntasMateria) {
      const nombre = normalizarNombreTema(pregunta.tema);
      if (!nombre) continue;
      const id = porNombre.get(nombre.toLowerCase());
      if (!id) continue;
      const arr = mapa.get(id);
      if (arr) arr.push(pregunta);
      else mapa.set(id, [pregunta]);
    }

    return mapa;
  }, [preguntasMateria, temasBanco]);

  function abrirAjusteTema(t: TemaBanco) {
    const id = t._id;
    const key = normalizarNombreTema(t.nombre).toLowerCase();
    const actuales = paginasPorTema.get(key) ?? 1;
    const hayDestinos = temasBanco.some((x) => x._id !== t._id);
    setAjusteTemaId(id);
    setAjustePaginasObjetivo(Math.max(1, Number(actuales || 1)));
    setAjusteSeleccion(new Set());
    setAjusteAccion(hayDestinos ? 'mover' : 'quitar');
    setAjusteTemaDestinoId('');
  }

  function cerrarAjusteTema() {
    setAjusteTemaId(null);
    setAjusteSeleccion(new Set());
    setAjusteAccion('mover');
    setAjusteTemaDestinoId('');
  }

  async function aplicarAjusteTema() {
    if (!periodoId) return;
    if (!ajusteTemaId) return;
    const ids = Array.from(ajusteSeleccion);
    if (ids.length === 0) return;

    if (ajusteAccion === 'mover' && !ajusteTemaDestinoId) return;
    if (!puedeGestionar) {
      avisarSinPermiso('No tienes permiso para gestionar el banco.');
      return;
    }
    try {
      setMoviendoTema(true);
      limpiarMensajeBanco();

      if (ajusteAccion === 'mover') {
        await enviarConPermiso(
          'banco:gestionar',
          '/banco-preguntas/mover-tema',
          {
            periodoId,
            temaIdDestino: ajusteTemaDestinoId,
            preguntasIds: ids
          },
          'No tienes permiso para mover preguntas.'
        );
        emitToast({ level: 'ok', title: 'Banco', message: `Movidas ${ids.length} preguntas`, durationMs: 2200 });
      } else {
        await enviarConPermiso(
          'banco:gestionar',
          '/banco-preguntas/quitar-tema',
          {
            periodoId,
            preguntasIds: ids
          },
          'No tienes permiso para quitar tema.'
        );
        emitToast({ level: 'ok', title: 'Banco', message: `Quitado el tema a ${ids.length} preguntas`, durationMs: 2400 });
      }

      cerrarAjusteTema();
      onRefrescar();
    } catch (error) {
      const msg = mensajeDeError(error, ajusteAccion === 'mover' ? 'No se pudieron mover las preguntas' : 'No se pudo quitar el tema');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
    } finally {
      setMoviendoTema(false);
    }
  }

  async function asignarSinTemaATema() {
    if (!periodoId) return;
    if (!sinTemaDestinoId) return;
    const ids = Array.from(sinTemaSeleccion);
    if (ids.length === 0) return;
    if (!puedeGestionar) {
      avisarSinPermiso('No tienes permiso para gestionar el banco.');
      return;
    }
    try {
      setMoviendoSinTema(true);
      limpiarMensajeBanco();
      await enviarConPermiso(
        'banco:gestionar',
        '/banco-preguntas/mover-tema',
        {
          periodoId,
          temaIdDestino: sinTemaDestinoId,
          preguntasIds: ids
        },
        'No tienes permiso para mover preguntas.'
      );
      emitToast({ level: 'ok', title: 'Banco', message: `Asignadas ${ids.length} preguntas`, durationMs: 2200 });
      setSinTemaSeleccion(new Set());
      await Promise.resolve().then(() => onRefrescar());
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudieron asignar las preguntas');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
    } finally {
      setMoviendoSinTema(false);
    }
  }

  const temaPorDefecto = useMemo(() => {
    const lista = Array.isArray(temasBanco) ? temasBanco : [];
    if (lista.length === 0) return '';
    const masReciente = lista.reduce((acc, item) => {
      if (!acc) return item;
      const cmp = String(item.createdAt || '').localeCompare(String(acc.createdAt || ''));
      if (cmp > 0) return item;
      if (cmp < 0) return acc;
      return String(item._id).localeCompare(String(acc._id)) > 0 ? item : acc;
    }, null as TemaBanco | null);
    return masReciente ?? null;
  }, [temasBanco]);

  useEffect(() => {
    if (!periodoId) return;
    if (tema.trim()) return;
    if (!temaPorDefecto) return;
    setTema(temaPorDefecto.nombre);
    setTemaId(temaPorDefecto._id);
  }, [periodoId, tema, temaPorDefecto]);

  const puedeGuardar = Boolean(
    periodoId &&
      enunciado.trim() &&
      tema.trim() &&
      opciones.every((opcion) => opcion.texto.trim()) &&
      opciones.filter((opcion) => opcion.esCorrecta).length === 1
  );

  const puedeGuardarEdicion = Boolean(
    editandoId && editEnunciado.trim() && editTema.trim() && editOpciones.every((o) => o.texto.trim())
  );

  function iniciarEdicion(pregunta: Pregunta) {
    const version = obtenerVersionPregunta(pregunta);
    setEditandoId(pregunta._id);
    setEditEnunciado(version?.enunciado ?? '');
    setEditImagenUrl(String(version?.imagenUrl ?? ''));
    setEditTema(String(pregunta.tema ?? '').trim());
    const opcionesActuales = Array.isArray(version?.opciones) ? version?.opciones : [];
    const base = opcionesActuales.length === 5 ? opcionesActuales : editOpciones;
    setEditOpciones(base.map((o) => ({ texto: String(o.texto ?? ''), esCorrecta: Boolean(o.esCorrecta) })));
  }

  function cargarImagenArchivo(file: File | null, setter: (value: string) => void) {
    if (!file) return;
    const maxBytes = 1024 * 1024 * 1.5;
    if (file.size > maxBytes) {
      emitToast({
        level: 'warn',
        title: 'Imagen grande',
        message: 'La imagen supera 1.5MB. Usa una mas ligera para evitar PDFs pesados.',
        durationMs: 4200
      });
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No canvas');
        ctx.drawImage(img, 0, 0, w, h);

        const calidad = 0.8;
        let dataUrl = '';
        try {
          dataUrl = canvas.toDataURL('image/webp', calidad);
        } catch {
          dataUrl = '';
        }
        if (!dataUrl || dataUrl.startsWith('data:image/png')) {
          dataUrl = canvas.toDataURL('image/jpeg', calidad);
        }
        if (dataUrl) setter(dataUrl);
      } catch {
        emitToast({ level: 'error', title: 'Imagen', message: 'No se pudo comprimir la imagen.', durationMs: 3200 });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      emitToast({ level: 'error', title: 'Imagen', message: 'No se pudo leer la imagen.', durationMs: 3200 });
    };
    img.src = objectUrl;
  }

  async function crearTemaBanco() {
    if (!periodoId) return;
    const nombre = temaNuevo.trim();
    if (!nombre) return;
    if (!puedeGestionar) {
      avisarSinPermiso('No tienes permiso para gestionar temas.');
      return;
    }
    try {
      setCreandoTema(true);
      limpiarMensajeBanco();
      const claveSolicitud = `crear:${periodoId}:${normalizarNombreTema(nombre).toLowerCase()}`;
      await enviarConPermiso('banco:gestionar', '/banco-preguntas/temas', {
        periodoId, nombre, clientRequestId: obtenerClientRequestIdTema(claveSolicitud)
      }, 'No tienes permiso para crear temas.');
      requestIdsMutacionTemaRef.current.delete(claveSolicitud);
      setTemaNuevo('');
      await refrescarTemas();
      emitToast({ level: 'ok', title: 'Temas', message: 'Tema creado', durationMs: 1800 });
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo crear el tema');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
    } finally {
      setCreandoTema(false);
    }
  }

  function iniciarEdicionTema(item: TemaBanco) {
    setTemaEditandoId(item._id);
    setTemaEditandoNombre(item.nombre);
  }

  function cancelarEdicionTema() {
    setTemaEditandoId(null);
    setTemaEditandoNombre('');
  }

  async function guardarEdicionTema() {
    if (!temaEditandoId) return;
    const nombre = temaEditandoNombre.trim();
    if (!nombre) return;
    if (!puedeGestionar) {
      avisarSinPermiso('No tienes permiso para editar temas.');
      return;
    }
    try {
      setGuardandoTema(true);
      limpiarMensajeBanco();
      const claveSolicitud = `actualizar:${temaEditandoId}:${normalizarNombreTema(nombre).toLowerCase()}`;
      await enviarConPermiso(
        'banco:gestionar',
        `/banco-preguntas/temas/${temaEditandoId}/actualizar`,
        { nombre, clientRequestId: obtenerClientRequestIdTema(claveSolicitud) },
        'No tienes permiso para editar temas.'
      );
      requestIdsMutacionTemaRef.current.delete(claveSolicitud);
      cancelarEdicionTema();
      await Promise.all([refrescarTemas(), Promise.resolve().then(() => onRefrescar()), Promise.resolve().then(() => onRefrescarPlantillas())]);
      emitToast({ level: 'ok', title: 'Temas', message: 'Tema actualizado', durationMs: 1800 });
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo actualizar el tema');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
    } finally {
      setGuardandoTema(false);
    }
  }

  async function archivarTemaBanco(item: TemaBanco) {
    if (!puedeArchivar) {
      avisarSinPermiso('No tienes permiso para archivar temas.');
      return;
    }
    const ok = await confirm({
      title: 'Archivar tema',
      message: `El tema "${item.nombre}" dejará de estar disponible para trabajo activo.`,
      details: ['Se removerá de plantillas y preguntas relacionadas.'],
      confirmLabel: 'Sí, archivar tema',
      tone: 'warning'
    });
    if (!ok) return;
    try {
      setArchivandoTemaId(item._id);
      limpiarMensajeBanco();
      const claveSolicitud = `archivar:${item._id}`;
      await enviarConPermiso(
        'banco:archivar',
        `/banco-preguntas/temas/${item._id}/archivar`,
        { clientRequestId: obtenerClientRequestIdTema(claveSolicitud) },
        'No tienes permiso para archivar temas.'
      );
      requestIdsMutacionTemaRef.current.delete(claveSolicitud);
      if (temaId === item._id) {
        setTema('');
        setTemaId('');
      }
      if (editTema.trim().toLowerCase() === item.nombre.trim().toLowerCase()) setEditTema('');
      await Promise.all([refrescarTemas(), Promise.resolve().then(() => onRefrescar()), Promise.resolve().then(() => onRefrescarPlantillas())]);
      emitToast({ level: 'ok', title: 'Temas', message: 'Tema archivado', durationMs: 1800 });
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo archivar el tema');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
    } finally {
      setArchivandoTemaId(null);
    }
  }

  function cancelarEdicion() {
    setEditandoId(null);
    setEditEnunciado('');
    setEditImagenUrl('');
    setEditTema('');
    setEditOpciones([
      { texto: '', esCorrecta: true },
      { texto: '', esCorrecta: false },
      { texto: '', esCorrecta: false },
      { texto: '', esCorrecta: false },
      { texto: '', esCorrecta: false }
    ]);
  }

  async function verVersiones(pregunta: Pregunta) {
    if (!pregunta.reactivoId) return;
    setReactivoHistorialSolicitado(pregunta);
    setErrorHistorialReactivo('');
    setHistorialReactivo(null);
    try {
      setCargandoHistorialReactivo(true);
      const historial = await clienteApi.obtener<HistorialReactivo>(`/banco-preguntas/reactivos/${encodeURIComponent(pregunta.reactivoId)}/versiones`);
      const versiones = [...historial.versiones].sort((a, b) => a.numeroVersion - b.numeroVersion);
      setHistorialReactivo({ ...historial, versiones });
      setVersionBase(versiones.at(-2)?.numeroVersion ?? versiones.at(-1)?.numeroVersion ?? null);
      setVersionComparada(versiones.at(-1)?.numeroVersion ?? null);
    } catch (error) {
      setErrorHistorialReactivo(mensajeDeError(error, 'No se pudieron cargar las versiones. Revisa tu conexión e intenta de nuevo.'));
      notificarRecuperacionSesion(error);
    } finally {
      setCargandoHistorialReactivo(false);
    }
  }

  async function guardar() {
    try {
      const inicio = Date.now();
      if (!puedeGestionar) {
        avisarSinPermiso('No tienes permiso para crear preguntas.');
        return;
      }
      setGuardando(true);
      limpiarMensajeBanco();
      const temaCanonico = temasBanco.find((item) => item._id === temaId);
      if (!temaCanonico) {
        throw new Error('Selecciona un tema activo y canónico antes de guardar el reactivo.');
      }

      const batch = {
        contract: 'evaluapro.reactivos.batch' as const,
        schemaVersion: 1 as const,
        batchId: `${claveManualRef.current}-batch`,
        target: { periodoId, temaIds: [temaCanonico._id] },
        source: {
          kind: 'manual' as const,
          generator: 'captura_manual_docente',
          generatedAt: fechaManualRef.current,
          sourceDocumentSha256: null
        },
        items: [{
          externalKey: claveManualRef.current,
          itemId: null,
          expectedVersion: null,
          format: 'omr.mcq5' as const,
          stem: { format: 'richtext' as const, value: enunciado.trim() },
          options: opciones.map((item, index) => ({
            key: ['A', 'B', 'C', 'D', 'E'][index] as 'A' | 'B' | 'C' | 'D' | 'E',
            value: item.texto.trim(),
            isCorrect: item.esCorrecta
          })),
          metadata: imagenUrl.trim() ? { imageDataUrl: imagenUrl.trim() } : {},
          provenance: { origin: 'authored' as const, confidence: 1, notes: 'Captura manual del docente.' }
        }]
      };

      const preview = await enviarConPermiso(
        'banco:ingestar',
        '/banco-preguntas/importaciones/preview',
        batch,
        'No tienes permiso para importar reactivos.'
      ) as unknown as ManualReactivoPreview;
      if (!preview?.importId || !preview.planHash) throw new Error('El servidor no devolvió un preview válido.');
      if (preview.summary.conflict > 0 || preview.summary.error > 0) {
        throw new Error('El reactivo entra en conflicto con otro contenido. Revisa el tema o el enunciado.');
      }

      const confirmado = await enviarConPermiso(
        'banco:ingestar',
        `/banco-preguntas/importaciones/${encodeURIComponent(preview.importId)}/confirmar`,
        { planHash: preview.planHash, payload: batch },
        'No tienes permiso para confirmar reactivos.'
      ) as unknown as ManualReactivoConfirm;
      const reactivoIds = confirmado.draftReactivoIds ?? [];

      mostrarMensajeBanco(reactivoIds.length > 0 ? 'Reactivo validado y guardado como borrador. Envíalo a revisión antes de publicarlo.' : 'Reactivo sin cambios: el contenido ya existía.');
      registrarAccionDocente('crear_pregunta', true, Date.now() - inicio);
      setEnunciado('');
      setImagenUrl('');
      // Conservar el tema seleccionado para facilitar la captura consecutiva de reactivos
      setOpciones([
        { texto: '', esCorrecta: true },
        { texto: '', esCorrecta: false },
        { texto: '', esCorrecta: false },
        { texto: '', esCorrecta: false },
        { texto: '', esCorrecta: false }
      ]);
      claveManualRef.current = nuevaClaveManual();
      fechaManualRef.current = new Date().toISOString();
      onRefrescar();
      void refrescarReactivosPendientes();
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo guardar');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
      registrarAccionDocente('crear_pregunta', false);
    } finally {
      setGuardando(false);
    }
  }

  async function guardarEdicion() {
    if (!editandoId) return;
    try {
      const inicio = Date.now();
      if (!puedeGestionar) {
        avisarSinPermiso('No tienes permiso para editar preguntas.');
        return;
      }
      setEditando(true);
      limpiarMensajeBanco();
      const preguntaActual = preguntas.find((item) => item._id === editandoId);
      const temaCanonico = temasBanco.find((item) => item.nombre.trim().toLocaleLowerCase() === editTema.trim().toLocaleLowerCase());
      if (preguntaActual?.reactivoId) {
        if (!preguntaActual.periodoId || !temaCanonico) throw new Error('Selecciona un tema activo y canónico para guardar la nueva versión.');
        const historial = await clienteApi.obtener<{
          reactivo: { externalKey: string; versionActual: number };
          versiones: Array<{ numeroVersion: number; metadataJson?: string }>;
        }>(`/banco-preguntas/reactivos/${encodeURIComponent(preguntaActual.reactivoId)}/versiones`);
        const versionActual = historial.versiones.find((item) => item.numeroVersion === historial.reactivo.versionActual);
        let metadata: Record<string, unknown> = {};
        try { metadata = JSON.parse(versionActual?.metadataJson ?? '{}') as Record<string, unknown>; } catch { metadata = {}; }
        delete metadata.imageAssetSha256;
        if (editImagenUrl.trim()) metadata.imageDataUrl = editImagenUrl.trim();
        else delete metadata.imageDataUrl;
        const batch = {
          contract: 'evaluapro.reactivos.batch' as const,
          schemaVersion: 1 as const,
          batchId: `manual-edicion-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
          target: { periodoId: preguntaActual.periodoId, temaIds: [temaCanonico._id] },
          source: { kind: 'manual' as const, generator: 'edicion_manual_docente', generatedAt: new Date().toISOString(), sourceDocumentSha256: null },
          items: [{
            externalKey: historial.reactivo.externalKey,
            itemId: preguntaActual.reactivoId,
            expectedVersion: historial.reactivo.versionActual,
            format: 'omr.mcq5' as const,
            stem: { format: 'richtext' as const, value: editEnunciado.trim() },
            options: editOpciones.map((item, index) => ({
              key: ['A', 'B', 'C', 'D', 'E'][index] as 'A' | 'B' | 'C' | 'D' | 'E',
              value: item.texto.trim(),
              isCorrect: item.esCorrecta
            })),
            metadata,
            provenance: { origin: 'authored' as const, confidence: 1, notes: 'Nueva versión editada por el docente.' }
          }]
        };
        const preview = await enviarConPermiso('banco:ingestar', '/banco-preguntas/importaciones/preview', batch, 'No tienes permiso para crear versiones de reactivos.') as unknown as ManualReactivoPreview;
        if (!preview?.importId || !preview.planHash || preview.summary.conflict > 0 || preview.summary.error > 0) {
          throw new Error('La versión editada tiene un conflicto. Actualiza la vista y vuelve a intentarlo.');
        }
        await enviarConPermiso('banco:ingestar', `/banco-preguntas/importaciones/${encodeURIComponent(preview.importId)}/confirmar`, { planHash: preview.planHash, payload: batch }, 'No tienes permiso para confirmar la versión.');
      } else {
        await enviarConPermiso(
          'banco:gestionar',
          `/banco-preguntas/${editandoId}/actualizar`,
          {
            enunciado: editEnunciado.trim(),
            imagenUrl: editImagenUrl.trim() ? editImagenUrl.trim() : null,
            tema: editTema.trim(),
            opciones: editOpciones.map((o) => ({ ...o, texto: o.texto.trim() }))
          },
          'No tienes permiso para editar preguntas.'
        );
      }
      mostrarMensajeBanco('Nueva versión guardada como borrador; requiere revisión antes de publicarse.');
      registrarAccionDocente('actualizar_pregunta', true, Date.now() - inicio);
      cancelarEdicion();
      onRefrescar();
      void refrescarReactivosPendientes();
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo actualizar');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
      registrarAccionDocente('actualizar_pregunta', false);
    } finally {
      setEditando(false);
    }
  }

  async function cambiarEstadoManual(estado: 'revisar' | 'publicar') {
    const fuente = estado === 'revisar' ? reactivosManualesPendientes : reactivosManualesRevision;
    if (fuente.length === 0 || transicionManual) return;
    const permiso = estado === 'revisar' ? 'banco:revisar' : 'banco:publicar';
    try {
      setTransicionManual(true);
      if (estado === 'publicar') {
        const versionActual = await listarReactivosPorEstado(periodoId, 'review');
        const actualesPorId = new Map<string, string>();
        for (const reactivo of versionActual) {
          actualesPorId.set(reactivo.id, reactivo.version?.contentHash ?? '');
        }
        const contenidoSinCambios = versionActual.length === fuente.length && fuente.every((reactivo) =>
          esReactivoAuditable(reactivo) &&
          actualesPorId.get(reactivo.id) === reactivo.version?.contentHash &&
          reactivo.verificacion?.estado === 'verificada' && reactivo.verificacion.contentHash === reactivo.version?.contentHash
        );
        if (!contenidoSinCambios) {
          setReactivosManualesRevision(versionActual);
          mostrarMensajeBanco('El banco cambió desde la última revisión o falta revisar algún reactivo. Vuelve a auditar los contenidos antes de publicar.', true);
          return;
        }
      }
      const fallidos: string[] = [];
      for (const reactivo of fuente) {
        try {
          await enviarConPermiso(permiso, `/banco-preguntas/reactivos/${encodeURIComponent(reactivo.id)}/${estado}`, {}, `No tienes permiso para ${estado} reactivos.`);
        } catch {
          fallidos.push(reactivo.id);
        }
      }
      const exitosos = fuente.filter((reactivo) => !fallidos.includes(reactivo.id));
      if (estado === 'revisar') {
        setReactivosManualesPendientes(fuente.filter((reactivo) => fallidos.includes(reactivo.id)));
        setReactivosManualesRevision((actuales) => combinarReactivos(actuales, exitosos));
      } else {
        setReactivosManualesRevision(fuente.filter((reactivo) => fallidos.includes(reactivo.id)));
      }
      mostrarMensajeBanco(fallidos.length > 0
        ? `${fallidos.length} reactivo(s) no pudieron cambiar de estado; puedes reintentar.`
        : estado === 'revisar' ? 'Reactivos enviados a revisión.' : 'Reactivos revisados y publicados.', fallidos.length > 0);
      onRefrescar();
      void refrescarReactivosPendientes();
    } finally {
      setTransicionManual(false);
    }
  }

  const verificacionesBorradorCompletas = reactivosManualesPendientes.length > 0 && reactivosManualesPendientes.every((reactivo) =>
    reactivo.verificacion?.estado === 'verificada'
    && reactivo.verificacion.contentHash === reactivo.version?.contentHash
  );
  const revisionCompleta = reactivosManualesRevision.length > 0 && reactivosManualesRevision.every((reactivo) =>
    esReactivoAuditable(reactivo) && reactivo.verificacion?.estado === 'verificada'
    && reactivo.verificacion.contentHash === reactivo.version?.contentHash
  );

  async function archivarPregunta(preguntaId: string) {
    const pregunta = preguntas.find((item) => item._id === preguntaId);
    const retirarCanonico = Boolean(pregunta?.reactivoId);
    if (retirarCanonico ? !permisos.banco.publicar : !puedeArchivar) {
      avisarSinPermiso(retirarCanonico ? 'No tienes permiso para retirar reactivos.' : 'No tienes permiso para eliminar preguntas.');
      return;
    }
    const ok = await confirm({
      title: retirarCanonico ? 'Retirar reactivo' : 'Eliminar pregunta',
      message: retirarCanonico
        ? 'El reactivo dejará de estar disponible para nuevos exámenes; su historial y los exámenes ya generados se conservarán.'
        : 'La pregunta se eliminará de forma permanente.',
      details: retirarCanonico ? ['No se borrarán sus versiones ni su identidad histórica.'] : ['También se quitará de plantillas que la referencien.'],
      confirmLabel: retirarCanonico ? 'Sí, retirar reactivo' : 'Sí, eliminar pregunta',
      tone: retirarCanonico ? 'warning' : 'danger'
    });
    if (!ok) return;
    try {
      const inicio = Date.now();
      setArchivandoPreguntaId(preguntaId);
      limpiarMensajeBanco();
      if (retirarCanonico && pregunta?.reactivoId) {
        await enviarConPermiso(
          'banco:publicar',
          `/banco-preguntas/reactivos/${encodeURIComponent(pregunta.reactivoId)}/retirar`,
          {},
          'No tienes permiso para retirar reactivos.'
        );
      } else {
        await enviarConPermiso(
          'banco:archivar',
          `/banco-preguntas/${preguntaId}/eliminar`,
          {},
          'No tienes permiso para eliminar preguntas.'
        );
      }
      mostrarMensajeBanco(retirarCanonico ? 'Reactivo retirado; se conservaron sus versiones históricas.' : 'Pregunta eliminada');
      registrarAccionDocente('eliminar_pregunta', true, Date.now() - inicio);
      if (editandoId === preguntaId) cancelarEdicion();
      onRefrescar();
    } catch (error) {
      const msg = mensajeDeError(error, 'No se pudo eliminar');
      mostrarMensajeBanco(msg, true);
      notificarRecuperacionSesion(error);
      registrarAccionDocente('eliminar_pregunta', false);
    } finally {
      setArchivandoPreguntaId(null);
    }
  }

  return (
    <div className="panel banco-panel">
      <BancoFormularioPregunta
        navegacionTareas={(
          <nav className="banco-task-nav" aria-label="Tareas del banco de reactivos">
            <span className="banco-task-nav__label">Ir a:</span>
            <a className="boton secundario" href="#banco-captura">Capturar</a>
            {puedeGestionar && <a className="boton secundario" href="#banco-importacion">Importar</a>}
            <a className="boton secundario" href="#banco-temas">Gestionar temas</a>
            <a className="boton secundario" href="#banco-listado">Consultar reactivos</a>
          </nav>
        )}
        periodoId={periodoId}
        setPeriodoId={setPeriodoId}
        periodos={periodos}
        bloqueoEdicion={bloqueoEdicion}
        mostrarAvisoPermisoGestion={puedeLeer && !puedeGestionar}
        enunciado={enunciado}
        setEnunciado={setEnunciado}
        imagenUrl={imagenUrl}
        setImagenUrl={setImagenUrl}
        cargarImagenArchivo={cargarImagenArchivo}
        tema={tema}
        setTema={setTema}
        temaId={temaId}
        setTemaId={setTemaId}
        temasBanco={temasBanco}
        cargandoTemas={cargandoTemas}
        errorCargaTemas={errorCargaTemas}
        preguntasTemaActualCantidad={preguntasTemaActual.length}
        paginasTemaActual={paginasTemaActual}
        preguntasMateriaCantidad={preguntasMateria.length}
        temasBancoCantidad={temasBanco.length}
        preguntasSinTemaCantidad={preguntasSinTema.length}
        opciones={opciones}
        setOpciones={setOpciones}
        puedeGuardar={puedeGuardar}
        guardando={guardando}
        guardar={guardar}
        mensaje={mensaje}
        mensajeEsError={mensajeEsError}
        editandoId={editandoId}
        editEnunciado={editEnunciado}
        setEditEnunciado={setEditEnunciado}
        editImagenUrl={editImagenUrl}
        setEditImagenUrl={setEditImagenUrl}
        editTema={editTema}
        setEditTema={setEditTema}
        editOpciones={editOpciones}
        setEditOpciones={setEditOpciones}
        puedeGuardarEdicion={puedeGuardarEdicion}
        editando={editando}
        guardarEdicion={guardarEdicion}
        cancelarEdicion={cancelarEdicion}
      />

      {(reactivosManualesPendientes.length > 0 || reactivosManualesRevision.length > 0 || cargandoReactivosPendientes || errorReactivosPendientes) && (
        <section id="banco-revision" tabIndex={-1} className="banco-reactivos-import__queue" aria-label="Flujo de revisión manual">
          <div>
            <p className="banco-reactivos-import__eyebrow">Flujo manual</p>
            <h3>Revisión y publicación</h3>
            <p>
              {cargandoReactivosPendientes
                ? 'Actualizando borradores y reactivos en revisión…'
                : `${reactivosManualesPendientes.length} ${reactivosManualesPendientes.length === 1 ? 'borrador' : 'borradores'} y ${reactivosManualesRevision.length} ${reactivosManualesRevision.length === 1 ? 'reactivo en revisión' : 'reactivos en revisión'}. Aún no están disponibles para exámenes hasta publicarse.`}
            </p>
            {errorReactivosPendientes && <p role="status">{errorReactivosPendientes}</p>}
          </div>
          <div className="banco-reactivos-import__queue-actions">
            {reactivosManualesPendientes.length > 0 && <button type="button" className="button button-primary" disabled={transicionManual || !verificacionesBorradorCompletas} onClick={() => void cambiarEstadoManual('revisar')}>Enviar a revisión ({reactivosManualesPendientes.length})</button>}
            {reactivosManualesRevision.length > 0 && <button type="button" className="button button-primary" disabled={transicionManual || !revisionCompleta} onClick={() => void cambiarEstadoManual('publicar')}>Publicar revisados ({reactivosManualesRevision.length})</button>}
          </div>
          {reactivosManualesPendientes.length > 0 && !verificacionesBorradorCompletas && (
            <p className="nota" role="note">Cada borrador necesita una verificación independiente vigente de su respuesta y sus cinco opciones antes de pasar a revisión.</p>
          )}
          {reactivosManualesRevision.length > 0 && !revisionCompleta && (
            <p className="nota" role="note">Abre cada reactivo en revisión, comprueba el enunciado, las cinco opciones y la clave oficial, y marca su casilla. La publicación solo se habilita cuando todos estén auditados.</p>
          )}
          {[{ estado: 'borrador' as const, reactivos: reactivosManualesPendientes }, { estado: 'revisión' as const, reactivos: reactivosManualesRevision }]
            .filter(({ reactivos }) => reactivos.length > 0)
            .map(({ estado, reactivos }) => (
              <details className="banco-manual-audit" key={estado}>
                <summary>Auditar contenido en {estado} ({reactivos.length})</summary>
                <ol>
                  {reactivos.map((reactivo, index) => {
                    const enunciado = textoPlanoRico(String(reactivo.version?.enunciado ?? '')) || 'Enunciado no disponible';
                    const borrador = verificacionesDraft.get(reactivo.id) ?? crearBorradorVerificacion();
                    const verificacionVigente = reactivo.verificacion?.estado === 'verificada' && reactivo.verificacion.contentHash === reactivo.version?.contentHash;
                    return (
                      <li key={reactivo.id}>
                        <details>
                          <summary>{index + 1}. {reactivo.externalKey ? `${reactivo.externalKey} · ` : ''}{enunciado}</summary>
                          <p>{enunciado}</p>
                          <ol type="A">
                            {(reactivo.version?.opciones ?? []).map((opcion) => (
                              <li key={opcion.clave}><span>{textoPlanoRico(opcion.texto)}</span></li>
                            ))}
                            {!reactivo.version?.opciones?.length && <li>Opciones no disponibles en la consulta.</li>}
                          </ol>
                          {!esReactivoAuditable(reactivo) && <p role="alert">No es posible verificar/publicar: requiere enunciado, cinco opciones A–E no vacías y exactamente una clave marcada.</p>}
                          {verificacionVigente ? <p role="status">Respuesta y opciones verificadas para esta versión ({reactivo.version?.contentHash?.slice(0, 12)}…).</p> : (
                            <fieldset className="banco-manual-audit__verificacion">
                              <legend>Verificación independiente · versión {reactivo.version?.contentHash?.slice(0, 12)}</legend>
                              <p>Resuelve el enunciado sin consultar la clave guardada. Evalúa cada opción; al guardar, Xadiva Pro cotejará tu respuesta con la clave y conservará la evidencia ligada a este hash.</p>
                              <label>Respuesta derivada
                                <select value={borrador.respuestaDerivada} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { respuestaDerivada: event.target.value })}>
                                  <option value="">Selecciona A–E</option>
                                  {['A', 'B', 'C', 'D', 'E'].map((clave) => <option value={clave} key={clave}>{clave}</option>)}
                                </select>
                              </label>
                              <label>Razonamiento independiente
                                <textarea value={borrador.razonamiento} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { razonamiento: event.target.value })} rows={3} />
                              </label>
                              <fieldset>
                                <legend>Evaluación de cada respuesta</legend>
                                {(reactivo.version?.opciones ?? []).slice().sort((a, b) => a.clave.localeCompare(b.clave)).map((opcion) => (
                                  <div key={opcion.clave}>
                                    <strong>{opcion.clave}. {textoPlanoRico(opcion.texto)}</strong>
                                    <label>Por qué es correcta o incorrecta
                                      <textarea value={borrador.evaluaciones[opcion.clave] ?? ''} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { evaluaciones: { ...borrador.evaluaciones, [opcion.clave]: event.target.value } })} rows={2} />
                                    </label>
                                    {opcion.clave !== borrador.respuestaDerivada && <label>Posible error conceptual
                                      <input value={borrador.misconceptions[opcion.clave] ?? ''} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { misconceptions: { ...borrador.misconceptions, [opcion.clave]: event.target.value } })} />
                                    </label>}
                                  </div>
                                ))}
                              </fieldset>
                              <label>Fuente fiable o referencia de la derivación · título
                                <input value={borrador.tituloFuente} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { tituloFuente: event.target.value })} />
                              </label>
                              <label>Sección, página, fórmula o referencia concreta
                                <input value={borrador.referenciaFuente} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { referenciaFuente: event.target.value })} />
                              </label>
                              <label>URL oficial (opcional)
                                <input type="url" value={borrador.urlFuente} onChange={(event) => actualizarBorradorVerificacion(reactivo.id, { urlFuente: event.target.value })} />
                              </label>
                              <button type="button" className="button button-secondary" disabled={!esReactivoAuditable(reactivo) || guardandoVerificacionId === reactivo.id} onClick={() => void guardarVerificacionReactivo(reactivo)}>
                                {guardandoVerificacionId === reactivo.id ? 'Guardando…' : 'Guardar verificación independiente'}
                              </button>
                            </fieldset>
                          )}
                        </details>
                      </li>
                    );
                  })}
                </ol>
              </details>
            ))}
        </section>
      )}

      <BancoImportacionReactivos
        periodoId={periodoId}
        temas={temasBanco}
        puedeGestionar={puedeGestionar}
        onRefrescar={() => {
          onRefrescar();
          void refrescarTemas();
          void refrescarReactivosPendientes();
        }}
      />

      <div className="banco-panel__split">
        <BancoGestionTemas
          periodoId={periodoId}
          temasAbierto={temasAbierto}
          setTemasAbierto={setTemasAbierto}
          temasBanco={temasBanco}
          temaNuevo={temaNuevo}
          setTemaNuevo={setTemaNuevo}
          creandoTema={creandoTema}
          bloqueoEdicion={bloqueoEdicion}
          crearTemaBanco={crearTemaBanco}
          cargandoTemas={cargandoTemas}
          errorCargaTemas={errorCargaTemas}
          onReintentarCargaTemas={() => void refrescarTemas()}
          conteoPorTema={conteoPorTema}
          paginasPorTema={paginasPorTema}
          paginasEstimadasBackendPorTema={paginasEstimadasBackendPorTema}
          temaEditandoId={temaEditandoId}
          temaEditandoNombre={temaEditandoNombre}
          setTemaEditandoNombre={setTemaEditandoNombre}
          guardandoTema={guardandoTema}
          iniciarEdicionTema={iniciarEdicionTema}
          guardarEdicionTema={guardarEdicionTema}
          cancelarEdicionTema={cancelarEdicionTema}
          abrirAjusteTema={abrirAjusteTema}
          temaEditando={puedeGestionar}
          archivandoTemaId={archivandoTemaId}
          archivarTemaBanco={archivarTemaBanco}
          cargandoPreguntas={cargandoPreguntas}
          errorCargaPreguntas={errorCargaPreguntas}
          hayPreguntasPrevias={preguntasMateria.length > 0}
          ajusteProps={{
            ajusteTemaId,
            ajustePaginasObjetivo,
            setAjustePaginasObjetivo,
            ajusteAccion,
            setAjusteAccion,
            ajusteTemaDestinoId,
            setAjusteTemaDestinoId,
            ajusteSeleccion,
            setAjusteSeleccion,
            preguntasPorTemaId,
            sugerirPreguntasARecortar,
            estimarAltoPregunta,
            cerrarAjusteTema,
            aplicarAjusteTema,
            moviendoTema,
            sinTemaDestinoId,
            setSinTemaDestinoId,
            preguntasSinTema,
            sinTemaSeleccion,
            setSinTemaSeleccion,
            moviendoSinTema,
            asignarSinTemaATema
          }}
        />

        <BancoListadoPreguntas
          periodoId={periodoId}
          preguntasMateria={preguntasMateria}
          cargandoPreguntas={cargandoPreguntas}
          errorCargaPreguntas={errorCargaPreguntas}
          onReintentarCargaPreguntas={onReintentarCargaPreguntas}
          bloqueoEdicion={bloqueoEdicion}
          archivandoPreguntaId={archivandoPreguntaId}
          puedeArchivar={puedeArchivar}
          puedeRetirar={Boolean(permisos.banco.publicar)}
          iniciarEdicion={iniciarEdicion}
          archivarPregunta={archivarPregunta}
          verVersiones={verVersiones}
        />
      </div>

      {cargandoHistorialReactivo && <p className="banco-history-loading" role="status">Cargando versiones del reactivo…</p>}
      {errorHistorialReactivo && (
        <div className="banco-history-error">
          <p className="mensaje error" role="alert">{errorHistorialReactivo}</p>
          {reactivoHistorialSolicitado && (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void verVersiones(reactivoHistorialSolicitado)}
              disabled={cargandoHistorialReactivo}
            >
              Reintentar carga del historial
            </button>
          )}
        </div>
      )}
      {historialReactivo && (
        <section className="banco-versiones-comparador" aria-labelledby="banco-versiones-title">
          <div className="banco-versiones-comparador__head">
            <div>
              <p className="banco-section-pill"><span className="banco-section-pill__dot" aria-hidden="true" />Historial inmutable</p>
              <h3 id="banco-versiones-title">Comparar versiones</h3>
              <p>{historialReactivo.reactivo.externalKey} · estado {historialReactivo.reactivo.estado} · versión actual {historialReactivo.reactivo.versionActual}</p>
            </div>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setHistorialReactivo(null);
                setReactivoHistorialSolicitado(null);
                setErrorHistorialReactivo('');
              }}
            >
              Cerrar historial
            </button>
          </div>
          <div className="banco-versiones-comparador__selects">
            <label>Versión anterior
              <select aria-label="Versión anterior" value={versionBase ?? ''} onChange={(event) => setVersionBase(Number(event.target.value))}>
                {historialReactivo.versiones.map((version) => <option key={version.id} value={version.numeroVersion}>v{version.numeroVersion}</option>)}
              </select>
            </label>
            <label>Comparar con
              <select aria-label="Comparar con" value={versionComparada ?? ''} onChange={(event) => setVersionComparada(Number(event.target.value))}>
                {historialReactivo.versiones.map((version) => <option key={version.id} value={version.numeroVersion}>v{version.numeroVersion}</option>)}
              </select>
            </label>
          </div>
          {(() => {
            const izquierda = historialReactivo.versiones.find((version) => version.numeroVersion === versionBase);
            const derecha = historialReactivo.versiones.find((version) => version.numeroVersion === versionComparada);
            if (!izquierda || !derecha) return <p>Selecciona dos versiones disponibles.</p>;
            const filaOpciones = ['A', 'B', 'C', 'D', 'E'].map((clave) => ({
              clave,
              antes: izquierda.opciones.find((opcion) => opcion.clave === clave),
              despues: derecha.opciones.find((opcion) => opcion.clave === clave)
            }));
            return (
              <div className="banco-versiones-comparador__tabla-wrap">
                <table>
                  <thead><tr><th scope="col">Contenido</th><th scope="col">v{izquierda.numeroVersion}</th><th scope="col">v{derecha.numeroVersion}</th></tr></thead>
                  <tbody>
                    <tr><th scope="row">Enunciado</th><td>{izquierda.enunciado}</td><td>{derecha.enunciado}</td></tr>
                    {filaOpciones.map((fila) => (
                      <tr key={fila.clave}>
                        <th scope="row">Opción {fila.clave}</th>
                        <td>{fila.antes?.texto ?? '—'}{fila.antes?.esCorrecta ? ' · correcta' : ''}</td>
                        <td>{fila.despues?.texto ?? '—'}{fila.despues?.esCorrecta ? ' · correcta' : ''}</td>
                      </tr>
                    ))}
                    <tr><th scope="row">Hash de contenido</th><td><code>{izquierda.contentHash.slice(0, 16)}…</code></td><td><code>{derecha.contentHash.slice(0, 16)}…</code></td></tr>
                  </tbody>
                </table>
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
}

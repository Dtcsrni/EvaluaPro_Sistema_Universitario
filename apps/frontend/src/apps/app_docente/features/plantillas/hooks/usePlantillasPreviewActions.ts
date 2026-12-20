/**
 * usePlantillasPreviewActions
 *
 * Responsabilidad: Encapsular acciones de previsualizacion JSON/PDF de plantillas.
 * Limites: No renderiza UI; solo coordina permisos, IO y estado externo.
 */
import { useCallback } from 'react';
import { accionToastSesionParaError, errorRemotoDesdeRespuesta } from '../../../../../servicios_api/clienteComun';
import { obtenerTokenDocente } from '../../../../../servicios_api/clienteApi';
import { emitToast } from '../../../../../ui/toast/toastBus';
import { clienteApi } from '../../../clienteApiDocente';
import type { PreviewPlantilla } from '../../../tipos';
import { mensajeDeError } from '../../../utilidades';
import type { Dispatch, SetStateAction } from 'react';

export type PreviewPdfPage = { numero: number; width: number; height: number; dataUrl: string };
type PreviewPdfKind = 'booklet' | 'omrSheet';
export type PreviewPdfUrls = {
  booklet?: string;
  omrSheet?: string;
  bookletPages?: PreviewPdfPage[];
  omrSheetPages?: PreviewPdfPage[];
  bookletPagesTotal?: number;
  omrSheetPagesTotal?: number;
  bookletLayoutConfirmado?: boolean | null;
  bookletAdvertencias?: string[];
};

type Params = {
  paginasExtraordinarioObjetivo?: number;
  puedePrevisualizarPlantillas: boolean;
  avisarSinPermiso: (mensaje: string) => void;
  previewPorPlantillaId: Record<string, PreviewPlantilla>;
  cargandoPreviewPlantillaId: string | null;
  cargandoPreviewPdfPlantillaId: string | null;
  setPreviewPorPlantillaId: Dispatch<SetStateAction<Record<string, PreviewPlantilla>>>;
  setCargandoPreviewPlantillaId: Dispatch<SetStateAction<string | null>>;
  setPlantillaPreviewId: Dispatch<SetStateAction<string | null>>;
  setPreviewPdfUrlPorPlantillaId: Dispatch<SetStateAction<Record<string, PreviewPdfUrls>>>;
  setCargandoPreviewPdfPlantillaId: Dispatch<SetStateAction<string | null>>;
};

export function usePlantillasPreviewActions({
  paginasExtraordinarioObjetivo = 4,
  puedePrevisualizarPlantillas,
  avisarSinPermiso,
  previewPorPlantillaId,
  cargandoPreviewPlantillaId,
  cargandoPreviewPdfPlantillaId,
  setPreviewPorPlantillaId,
  setCargandoPreviewPlantillaId,
  setPlantillaPreviewId,
  setPreviewPdfUrlPorPlantillaId,
  setCargandoPreviewPdfPlantillaId
}: Params) {
  const cargarPreviewPlantilla = useCallback(
    async (id: string) => {
      if (cargandoPreviewPlantillaId === id) return null;
      if (!puedePrevisualizarPlantillas) {
        avisarSinPermiso('No tienes permiso para previsualizar plantillas.');
        return null;
      }
      try {
        setCargandoPreviewPlantillaId(id);
        const payload = await clienteApi.obtener<PreviewPlantilla>(
          `/examenes/plantillas/${encodeURIComponent(id)}/previsualizar`
        );
        setPreviewPorPlantillaId((prev) => ({ ...prev, [id]: payload }));
        return payload;
      } catch (error) {
        const msg = mensajeDeError(error, 'No se pudo generar la previsualizacion de la plantilla');
        emitToast({
          level: 'error',
          title: 'Previsualizacion',
          message: msg,
          durationMs: 5200,
          action: accionToastSesionParaError(error, 'docente')
        });
        return null;
      } finally {
        setCargandoPreviewPlantillaId(null);
      }
    },
    [
      avisarSinPermiso,
      cargandoPreviewPlantillaId,
      puedePrevisualizarPlantillas,
      setCargandoPreviewPlantillaId,
      setPreviewPorPlantillaId
    ]
  );

  const togglePreviewPlantilla = useCallback(
    async (id: string) => {
      if (cargandoPreviewPlantillaId === id) return;
      setPlantillaPreviewId((prev) => (prev === id ? null : id));
      if (!previewPorPlantillaId[id]) {
        await cargarPreviewPlantilla(id);
      }
    },
    [cargandoPreviewPlantillaId, cargarPreviewPlantilla, previewPorPlantillaId, setPlantillaPreviewId]
  );

  const cargarPreviewPdfPlantilla = useCallback(
    async (id: string, kind: PreviewPdfKind = 'booklet') => {
      if (cargandoPreviewPdfPlantillaId === id) return null;
      if (!puedePrevisualizarPlantillas) {
        avisarSinPermiso('No tienes permiso para previsualizar plantillas.');
        return null;
      }
      const token = obtenerTokenDocente();
      if (!token) {
        emitToast({ level: 'error', title: 'Sesion no valida', message: 'Vuelve a iniciar sesion.', durationMs: 4200 });
        return null;
      }

      const intentar = async (t: string) =>
        fetch(`${clienteApi.baseApi}/examenes/plantillas/${encodeURIComponent(id)}/previsualizar/pdf/visual?refresh=1`, {
          credentials: 'include',
          // Regenera también en el backend para validar y confirmar el diseño actual.
          cache: 'no-store',
          headers: { Authorization: `Bearer ${t}` }
        });

      try {
        setCargandoPreviewPdfPlantillaId(id);
        setPreviewPdfUrlPorPlantillaId((prev) => {
          const actual = prev[id];
          if (!actual) return prev;
          if (typeof actual[kind] === 'string') URL.revokeObjectURL(actual[kind] as string);
          const siguiente = { ...actual };
          delete siguiente[kind];
          delete siguiente[kind === 'booklet' ? 'bookletPages' : 'omrSheetPages'];
          delete siguiente[kind === 'booklet' ? 'bookletPagesTotal' : 'omrSheetPagesTotal'];
          if (kind === 'booklet') {
            delete siguiente.bookletLayoutConfirmado;
            delete siguiente.bookletAdvertencias;
          }
          const copia = { ...prev };
          if (!siguiente.booklet && !siguiente.omrSheet) delete copia[id];
          else copia[id] = siguiente;
          return copia;
        });
        let resp = await intentar(token);
        if (resp.status === 401) {
          const nuevo = await clienteApi.intentarRefrescarToken();
          if (nuevo) resp = await intentar(nuevo);
        }
        if (!resp.ok) throw await errorRemotoDesdeRespuesta(resp);

        const payload = (await resp.json()) as {
          pdfBase64?: string;
          paginas?: PreviewPdfPage[];
          paginasTotales?: number;
        };
        if (!payload.pdfBase64 || !Array.isArray(payload.paginas) || payload.paginas.length === 0) {
          throw new Error('La previsualización visual no contiene páginas renderizadas.');
        }
        const paginas = payload.paginas;
        const resumen = kind === 'booklet' ? await cargarPreviewPlantilla(id) : null;
        const bytes = Uint8Array.from(atob(payload.pdfBase64), (caracter) => caracter.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        const pagesKey = kind === 'booklet' ? 'bookletPages' : 'omrSheetPages';
        const pagesTotalKey = kind === 'booklet' ? 'bookletPagesTotal' : 'omrSheetPagesTotal';
        setPreviewPdfUrlPorPlantillaId((prev) => {
          return {
            ...prev,
            [id]: {
              ...prev[id],
              [kind]: url,
              ...(kind === 'booklet' ? {
                bookletLayoutConfirmado: resumen ? resumen.layoutConfirmado === true : null,
                bookletAdvertencias: resumen?.advertencias ?? []
              } : {}),
              [pagesKey]: paginas,
              [pagesTotalKey]: Number.isFinite(Number(payload.paginasTotales))
                ? Number(payload.paginasTotales)
                : paginas.length
            }
          };
        });
        return paginas;
      } catch (error) {
        const msg = mensajeDeError(error, 'No se pudo generar el PDF de previsualizacion');
        emitToast({
          level: 'error',
          title: 'Previsualizacion PDF',
          message: msg,
          durationMs: 5200,
          action: accionToastSesionParaError(error, 'docente')
        });
        return null;
      } finally {
        setCargandoPreviewPdfPlantillaId(null);
      }
    },
    [
      avisarSinPermiso,
      cargarPreviewPlantilla,
      cargandoPreviewPdfPlantillaId,
      puedePrevisualizarPlantillas,
      setCargandoPreviewPdfPlantillaId,
      setPreviewPdfUrlPorPlantillaId
    ]
  );

  const cerrarPreviewPdfPlantilla = useCallback(
    (id: string, kind?: PreviewPdfKind) => {
      setPreviewPdfUrlPorPlantillaId((prev) => {
        const actual = prev[id];
        if (!actual) return prev;
        const copia = { ...prev };
        if (!kind) {
          if (actual.booklet) URL.revokeObjectURL(actual.booklet);
          if (actual.omrSheet) URL.revokeObjectURL(actual.omrSheet);
          delete copia[id];
          return copia;
        }
        if (typeof actual[kind] === 'string') URL.revokeObjectURL(actual[kind] as string);
        const siguiente = { ...actual };
        delete siguiente[kind];
        delete siguiente[kind === 'booklet' ? 'bookletPages' : 'omrSheetPages'];
        delete siguiente[kind === 'booklet' ? 'bookletPagesTotal' : 'omrSheetPagesTotal'];
        if (kind === 'booklet') {
          delete siguiente.bookletLayoutConfirmado;
          delete siguiente.bookletAdvertencias;
        }
        if (!siguiente.booklet && !siguiente.omrSheet) delete copia[id];
        else copia[id] = siguiente;
        return copia;
      });
    },
    [setPreviewPdfUrlPorPlantillaId]
  );

  const previsualizarPdfConfirmado = useCallback(async (id: string) => {
    const resumen = await cargarPreviewPlantilla(id);
    if (!resumen) return null;
    const paginas = await cargarPreviewPdfPlantilla(id, 'booklet');
    if (!paginas) return null;
    const paginasObjetivo = paginasExtraordinarioObjetivo;
    const numeroPaginas = Number(resumen.numeroPaginas);
    const totalDisponibles = Number(resumen.totalDisponibles);
    const totalUsados = Number(resumen.totalUsados);
    return {
      layoutConfirmado: resumen.layoutConfirmado === true &&
        numeroPaginas === paginasObjetivo &&
        paginas.length === paginasObjetivo &&
        totalUsados > 0,
      paginas,
      totalDisponibles,
      totalUsados,
      numeroPaginas,
      fuentesExtraordinario: resumen.fuentesExtraordinario,
      totalPreguntasFuente: resumen.totalPreguntasFuente,
      preguntasOmitidasPorFormato: resumen.preguntasOmitidasPorFormato,
      preguntasOmitidasPorOmr: resumen.preguntasOmitidasPorOmr
    };
  }, [cargarPreviewPdfPlantilla, cargarPreviewPlantilla, paginasExtraordinarioObjetivo]);

  return { cargarPreviewPlantilla, togglePreviewPlantilla, cargarPreviewPdfPlantilla, cerrarPreviewPdfPlantilla, previsualizarPdfConfirmado };
}

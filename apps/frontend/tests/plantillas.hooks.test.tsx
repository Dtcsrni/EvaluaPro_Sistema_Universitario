/**
 * plantillas.hooks.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { act, fireEvent, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialogProvider } from '../src/ui/feedback/ConfirmDialogProvider';
import { usePlantillasGeneradosActions } from '../src/apps/app_docente/features/plantillas/hooks/usePlantillasGeneradosActions';
import { usePlantillasOmrActions } from '../src/apps/app_docente/features/plantillas/hooks/usePlantillasOmrActions';
import { usePlantillasPreviewActions } from '../src/apps/app_docente/features/plantillas/hooks/usePlantillasPreviewActions';
import { clienteApi } from '../src/apps/app_docente/clienteApiDocente';
import * as toastBus from '../src/ui/toast/toastBus';

describe('hooks de plantillas', () => {
  it('expone en el estado docente el mensaje HTTP y requestId de un fallo de lote', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      error: { codigo: 'LOTE_EN_PREPARACION', mensaje: 'El lote sigue en preparación.' }
    }), {
      status: 409,
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-lote-409' }
    }));
    const setMensajeGeneracion = vi.fn();
    const notificarEstadoDescarga = vi.fn();
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      notificarEstadoDescarga,
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: false,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion,
      cargarExamenesGenerados: async () => {},
      enviarConPermiso: async () => ({}),
      lotePdfUrl: null
    }));

    await act(async () => result.current.descargarPdfLotePorId('LOT-409'));

    expect(setMensajeGeneracion).toHaveBeenCalledWith(expect.stringContaining('El lote sigue en preparación.'));
    expect(setMensajeGeneracion).toHaveBeenCalledWith(expect.stringContaining('HTTP 409'));
    expect(setMensajeGeneracion).toHaveBeenCalledWith(expect.stringContaining('req-lote-409'));
    expect(notificarEstadoDescarga).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'error', loteId: 'LOT-409' }));
  });

  it.each(['directa', 'renovada', 'sin renovación', 'segundo 401'])('verifica hash y liberación del PDF de lote con sesión %s', async (sesion) => {
    localStorage.setItem('tokenDocente', 'token-test');
    const bytes = new Blob(['%PDF-1.4 paquete QA']);
    const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const renovar = vi.spyOn(clienteApi, 'intentarRefrescarToken').mockResolvedValue(sesion === 'sin renovación' ? null : 'token-nuevo');
    const descargar = vi.spyOn(global, 'fetch');
    if (sesion !== 'directa') descargar.mockResolvedValueOnce(new Response(null, { status: 401 }));
    if (sesion === 'segundo 401') descargar.mockResolvedValueOnce(new Response(null, { status: 401 }));
    descargar.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => bytes,
      headers: { get: (name: string) => name === 'X-EvaluaPro-PDF-SHA256' ? hash : null }
    } as Response);
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:lote-qa');
    const revokeObjectUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    const cargarExamenesGenerados = vi.fn().mockResolvedValue(undefined);
    const toastSpy = vi.spyOn(toastBus, 'emitToast');
    const notificarEstadoDescarga = vi.fn();
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      notificarEstadoDescarga,
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: false,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion: vi.fn(),
      cargarExamenesGenerados,
      enviarConPermiso: async () => ({}),
      lotePdfUrl: null
    }));

    await act(async () => result.current.descargarPdfLotePorId('LOT-QA'));
    const reintento = sesion === 'renovada' || sesion === 'segundo 401';
    expect(renovar).toHaveBeenCalledTimes(sesion === 'directa' ? 0 : 1);
    expect(descargar).toHaveBeenCalledTimes(reintento ? 2 : 1);
    if (reintento) {
      expect(descargar.mock.calls[1]?.[0]).toBe(descargar.mock.calls[0]?.[0]);
      expect(descargar.mock.calls[1]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer token-nuevo' });
    }
    if (sesion === 'sin renovación' || sesion === 'segundo 401') {
      expect(notificarEstadoDescarga).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'error', loteId: 'LOT-QA' }));
      expect(createObjectUrl).not.toHaveBeenCalled();
      expect(cargarExamenesGenerados).not.toHaveBeenCalled();
      return;
    }
    expect(createObjectUrl).toHaveBeenCalledWith(bytes);
    expect(revokeObjectUrl).not.toHaveBeenCalled();
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 60_000);
    expect(cargarExamenesGenerados).toHaveBeenCalledOnce();
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      level: 'ok',
      title: 'Descarga iniciada',
      message: expect.stringContaining('PDF consolidado')
    }));
  });

  it('rechaza tamaño incompleto en navegadores sin lector de streams', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    const bytes = new Blob(['%PDF-1.4 corto']);
    const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      body: null,
      blob: async () => bytes,
      headers: { get: (name: string) => ({
        'Content-Length': '999',
        'X-EvaluaPro-PDF-SHA256': hash,
        'Content-Type': 'application/pdf'
      } as Record<string, string>)[name] ?? null }
    } as Response);
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:incompleto');
    const setMensajeGeneracion = vi.fn();
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: false,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion,
      cargarExamenesGenerados: async () => {},
      enviarConPermiso: async () => ({}),
      lotePdfUrl: null
    }));

    await act(async () => result.current.descargarPdfLotePorId('LOT-QA-INCOMPLETO'));
    expect(createObjectUrl).not.toHaveBeenCalled();
    expect(setMensajeGeneracion).toHaveBeenCalledWith(expect.stringContaining('incompleta'));
  });

  it('rechaza un PDF de lote cuyo hash no coincide antes de iniciar la descarga', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(['%PDF-1.4 alterado']),
      headers: { get: () => '0'.repeat(64) }
    } as Response);
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:no-debe-crearse');
    const setMensajeGeneracion = vi.fn();
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: false,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion,
      cargarExamenesGenerados: async () => {},
      enviarConPermiso: async () => ({}),
      lotePdfUrl: null
    }));

    await act(async () => result.current.descargarPdfLotePorId('LOT-QA'));
    expect(createObjectUrl).not.toHaveBeenCalled();
    expect(setMensajeGeneracion).toHaveBeenCalledWith(expect.stringContaining('integridad'));
  });

  it('expone avance por bytes, valida el PDF y permite reintentar el mismo lote después de un error', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    const bytesCrudos = new TextEncoder().encode('%PDF-1.4 lote recuperable');
    const bytes = new Blob([bytesCrudos]);
    const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const respuestaBuena = () => ({
      ok: true,
      status: 200,
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytesCrudos.slice(0, 8));
          controller.enqueue(bytesCrudos.slice(8));
          controller.close();
        }
      }),
      blob: async () => bytes,
      headers: new Headers({
        'Content-Type': 'application/pdf',
        'X-EvaluaPro-PDF-SHA256': hash,
        'Content-Disposition': 'attachment; filename="paquete.pdf"'
      })
    } as Response);
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response('error', { status: 503 }))
      .mockImplementationOnce(async () => respuestaBuena());
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:lote-recuperable');
    const notificarEstadoDescarga = vi.fn();
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: false,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion: vi.fn(),
      cargarExamenesGenerados: vi.fn().mockResolvedValue(undefined),
      enviarConPermiso: vi.fn(),
      lotePdfUrl: null,
      notificarEstadoDescarga
    }));

    await act(async () => result.current.descargarPdfLotePorId('LOT-RECUPERABLE'));
    expect(notificarEstadoDescarga).toHaveBeenCalledWith(expect.objectContaining({
      loteId: 'LOT-RECUPERABLE', estado: 'error', mensaje: expect.stringContaining('HTTP 503')
    }));
    await act(async () => result.current.descargarPdfLotePorId('LOT-RECUPERABLE'));

    expect(global.fetch).toHaveBeenNthCalledWith(1, expect.stringContaining('/lote/LOT-RECUPERABLE/pdf'), expect.any(Object));
    expect(global.fetch).toHaveBeenNthCalledWith(2, expect.stringContaining('/lote/LOT-RECUPERABLE/pdf'), expect.any(Object));
    expect(notificarEstadoDescarga).toHaveBeenCalledWith(expect.objectContaining({ loteId: 'LOT-RECUPERABLE', estado: 'descargando' }));
    expect(notificarEstadoDescarga).toHaveBeenCalledWith(expect.objectContaining({ loteId: 'LOT-RECUPERABLE', estado: 'validando' }));
    expect(notificarEstadoDescarga).toHaveBeenCalledWith(expect.objectContaining({ loteId: 'LOT-RECUPERABLE', estado: 'solicitada', recibidos: bytes.size }));
  });

  it('renueva el token tras 401 y confirma regeneración y archivo de exámenes', async () => {
    localStorage.setItem('tokenDocente', 'token-vencido');
    vi.spyOn(clienteApi, 'intentarRefrescarToken').mockResolvedValue('token-renovado');
    const fetchMock = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ status: 401 } as Response)
      .mockResolvedValueOnce({ status: 200, ok: true, blob: async () => new Blob(['pdf']), headers: new Headers() } as Response);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:token-renovado');
    const wrapper = ({ children }: { children: React.ReactNode }) => <ConfirmDialogProvider>{children}</ConfirmDialogProvider>;
    const enviarConPermiso = vi.fn().mockResolvedValue({});
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: true,
      puedeArchivarExamenes: true,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion: vi.fn(),
      cargarExamenesGenerados: vi.fn().mockResolvedValue(undefined),
      enviarConPermiso,
      lotePdfUrl: '/lote.pdf'
    }), { wrapper });

    await act(async () => result.current.descargarPdfLote());
    expect(clienteApi.intentarRefrescarToken).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ headers: { Authorization: 'Bearer token-renovado' } }));

    let regeneracion!: Promise<void>;
    act(() => { regeneracion = result.current.regenerarPdfExamen({
      _id: 'examen-1', folio: 'F-1', plantillaId: 'pla-1', descargadoEn: '2026-01-01'
    }); });
    expect(await screen.findByRole('button', { name: 'Sí, regenerar' })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sí, regenerar' })); await regeneracion; });
    expect(enviarConPermiso).toHaveBeenCalledWith('examenes:regenerar', '/examenes/generados/examen-1/regenerar', { forzar: true }, expect.any(String));

    let archivado!: Promise<void>;
    act(() => { archivado = result.current.eliminarExamenGenerado({ _id: 'examen-1', folio: 'F-1', plantillaId: 'pla-1' }); });
    expect(await screen.findByRole('button', { name: 'Sí, ocultar examen' })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sí, ocultar examen' })); await archivado; });
    expect(enviarConPermiso).toHaveBeenCalledWith('examenes:archivar', '/examenes/generados/examen-1/archivar', {}, expect.any(String));
  });

  it('usePlantillasGeneradosActions avisa cuando no hay permiso para descargar lote', async () => {
    const avisarSinPermiso = vi.fn();
    const { result } = renderHook(() =>
      usePlantillasGeneradosActions({
        avisarSinPermiso,
        puedeDescargarExamenes: false,
        puedeRegenerarExamenes: false,
        puedeArchivarExamenes: false,
        descargandoExamenId: null,
        regenerandoExamenId: null,
        archivandoExamenId: null,
        setDescargandoExamenId: () => {},
        setRegenerandoExamenId: () => {},
        setArchivandoExamenId: () => {},
        setMensajeGeneracion: () => {},
        cargarExamenesGenerados: async () => {},
        enviarConPermiso: async () => ({}),
        lotePdfUrl: '/examenes/generados/lote/abc/pdf'
      })
    );

    await result.current.descargarPdfLote();
    expect(avisarSinPermiso).toHaveBeenCalled();
  });

  it('mantiene junto al historial el error de regeneración sin emitir un toast duplicado', async () => {
    const setMensajeGeneracion = vi.fn();
    const toastSpy = vi.spyOn(toastBus, 'emitToast');
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: true,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion,
      cargarExamenesGenerados: vi.fn().mockResolvedValue(undefined),
      enviarConPermiso: vi.fn().mockRejectedValue(new Error('Error remoto')),
      lotePdfUrl: null
    }));

    await act(async () => result.current.regenerarPdfExamen({
      _id: 'examen-1', folio: 'F-1', plantillaId: 'pla-1'
    }));

    expect(setMensajeGeneracion).toHaveBeenCalledWith('Error remoto');
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ level: 'error' }));
  });

  it('mantiene el fallo de descarga del lote en contexto sin un segundo toast', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 500 } as Response);
    const setMensajeGeneracion = vi.fn();
    const toastSpy = vi.spyOn(toastBus, 'emitToast');
    const { result } = renderHook(() => usePlantillasGeneradosActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeRegenerarExamenes: false,
      puedeArchivarExamenes: false,
      descargandoExamenId: null,
      regenerandoExamenId: null,
      archivandoExamenId: null,
      setDescargandoExamenId: vi.fn(),
      setRegenerandoExamenId: vi.fn(),
      setArchivandoExamenId: vi.fn(),
      setMensajeGeneracion,
      cargarExamenesGenerados: vi.fn().mockResolvedValue(undefined),
      enviarConPermiso: vi.fn(),
      lotePdfUrl: '/examenes/generados/lote/LOT-1/pdf'
    }));

    await act(async () => result.current.descargarPdfLote());

    expect(setMensajeGeneracion).toHaveBeenCalledWith(expect.stringContaining('HTTP 500'));
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ level: 'error' }));
  });

  it('mantiene el error de carga OMR en contexto y evita repetirlo en un toast', async () => {
    vi.spyOn(clienteApi, 'obtener').mockRejectedValue(new Error('Error remoto'));
    const setMensajeGeneracionError = vi.fn();
    const toastSpy = vi.spyOn(toastBus, 'emitToast');
    const { result } = renderHook(() => usePlantillasOmrActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeAnalizarOmr: true,
      setCargandoAssessmentId: vi.fn(),
      setAssessmentDetalle: vi.fn(),
      setProcesandoOmr: vi.fn(),
      setJobOmr: vi.fn(),
      setMensajeGeneracion: vi.fn(),
      setMensajeGeneracionError
    }));

    await act(async () => result.current.cargarAssessmentDetalle('assessment-1'));

    expect(setMensajeGeneracionError).toHaveBeenCalledWith('Error remoto');
    expect(toastSpy).not.toHaveBeenCalledWith(expect.objectContaining({ level: 'error' }));
  });

  it('usePlantillasPreviewActions avisa cuando no hay permiso de previsualizacion', async () => {
    const avisarSinPermiso = vi.fn();
    const setPreviewPorPlantillaId = vi.fn();
    const { result } = renderHook(() =>
      usePlantillasPreviewActions({
        puedePrevisualizarPlantillas: false,
        avisarSinPermiso,
        previewPorPlantillaId: {},
        cargandoPreviewPlantillaId: null,
        cargandoPreviewPdfPlantillaId: null,
        setPreviewPorPlantillaId,
        setCargandoPreviewPlantillaId: () => {},
        setPlantillaPreviewId: () => {},
        setPreviewPdfUrlPorPlantillaId: () => {},
        setCargandoPreviewPdfPlantillaId: () => {}
      })
    );

    await result.current.cargarPreviewPlantilla('pla-1');
    expect(avisarSinPermiso).toHaveBeenCalled();
    expect(setPreviewPorPlantillaId).not.toHaveBeenCalled();
  });

  it('fuerza la regeneracion del PDF y conserva el tipo de preview solicitado', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    const toastSpy = vi.spyOn(toastBus, 'emitToast');
    const fetchMock = vi.mocked(global.fetch);
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-actualizado');
    const revokeObjectUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const pdfBase64 = btoa('%PDF-1.4 preview');
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        pdfBase64,
        paginas: [{ numero: 1, width: 100, height: 140, dataUrl: 'data:image/png;base64,AAAA' }]
      })
    } as Response);
    const setPreviewPdfUrlPorPlantillaId = vi.fn();
    const { result } = renderHook(() =>
      usePlantillasPreviewActions({
        puedePrevisualizarPlantillas: true,
        avisarSinPermiso: () => {},
        previewPorPlantillaId: {},
        cargandoPreviewPlantillaId: null,
        cargandoPreviewPdfPlantillaId: null,
        setPreviewPorPlantillaId: () => {},
        setCargandoPreviewPlantillaId: () => {},
        setPlantillaPreviewId: () => {},
        setPreviewPdfUrlPorPlantillaId,
        setCargandoPreviewPdfPlantillaId: () => {}
      })
    );

    await act(async () => {
      await result.current.cargarPreviewPdfPlantilla('pla-1', 'omrSheet');
    });

    const llamada = fetchMock.mock.calls.find(([input]) => String(input).includes('/examenes/plantillas/pla-1/previsualizar/pdf'));
    expect(llamada).toBeTruthy();
    expect(String(llamada?.[0])).toMatch(/\/previsualizar\/pdf\/visual[?&]refresh=1$/);
    expect(createObjectUrl).toHaveBeenCalled();
    const invalidar = setPreviewPdfUrlPorPlantillaId.mock.calls[0]?.[0] as (prev: Record<string, unknown>) => Record<string, unknown>;
    expect(invalidar({ 'pla-1': { omrSheet: 'blob:anterior' } })).toEqual({});
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:anterior');
    const actualizador = setPreviewPdfUrlPorPlantillaId.mock.calls.at(-1)?.[0] as (prev: Record<string, unknown>) => Record<string, unknown>;
    expect(actualizador({})).toEqual({
      'pla-1': {
        omrSheet: 'blob:preview-actualizado',
        omrSheetPages: [{ numero: 1, width: 100, height: 140, dataUrl: 'data:image/png;base64,AAAA' }],
        omrSheetPagesTotal: 1
      }
    });
    expect(toastSpy).not.toHaveBeenCalled();
    act(() => result.current.cerrarPreviewPdfPlantilla('pla-1', 'omrSheet'));
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it('valida la vista previa extraordinaria contra la preferencia global de páginas', async () => {
    localStorage.setItem('tokenDocente', 'token-test');
    vi.spyOn(clienteApi, 'obtener').mockResolvedValue({
      numeroPaginas: 6,
      totalDisponibles: 10,
      totalUsados: 10,
      preguntasOmitidasPorFormato: 0,
      preguntasOmitidasPorOmr: [],
      layoutConfirmado: true
    });
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        pdfBase64: btoa('%PDF-1.4 preview'),
        paginas: Array.from({ length: 6 }, (_, indice) => ({
          numero: indice + 1,
          width: 816,
          height: 1056,
          dataUrl: 'data:image/png;base64,AAAA'
        }))
      })
    } as Response);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-extra');
    const setPdf = vi.fn();
    const { result } = renderHook(() => usePlantillasPreviewActions({
      paginasExtraordinarioObjetivo: 6,
      puedePrevisualizarPlantillas: true,
      avisarSinPermiso: vi.fn(),
      previewPorPlantillaId: {},
      cargandoPreviewPlantillaId: null,
      cargandoPreviewPdfPlantillaId: null,
      setPreviewPorPlantillaId: vi.fn(),
      setCargandoPreviewPlantillaId: vi.fn(),
      setPlantillaPreviewId: vi.fn(),
      setPreviewPdfUrlPorPlantillaId: setPdf,
      setCargandoPreviewPdfPlantillaId: vi.fn()
    }));

    let preview: Awaited<ReturnType<typeof result.current.previsualizarPdfConfirmado>> = null;
    await act(async () => {
      preview = await result.current.previsualizarPdfConfirmado('pla-extra');
    });

    expect(preview?.layoutConfirmado).toBe(true);
    expect(preview?.paginas).toHaveLength(6);
    const guardar = setPdf.mock.calls.at(-1)?.[0] as (prev: Record<string, unknown>) => Record<string, { bookletLayoutConfirmado?: boolean }>;
    expect(guardar({})['pla-extra']?.bookletLayoutConfirmado).toBe(true);
  });

  it('usePlantillasOmrActions avisa cuando no hay permiso para analizar OMR', async () => {
    const avisarSinPermiso = vi.fn();
    const { result } = renderHook(() =>
      usePlantillasOmrActions({
        avisarSinPermiso,
        puedeDescargarExamenes: true,
        puedeAnalizarOmr: false,
        setCargandoAssessmentId: () => {},
        setAssessmentDetalle: () => {},
        setProcesandoOmr: () => {},
        setJobOmr: () => {},
        setMensajeGeneracion: () => {}
      })
    );

    await result.current.crearJobOmr({
      assessmentId: 'ass-1',
      files: [new File(['hola'], 'captura.png', { type: 'image/png' })],
      sourceType: 'image_batch'
    });

    expect(avisarSinPermiso).toHaveBeenCalled();
  });

  it('espacia el sondeo de una ingesta OMR mientras procesa y conserva la lectura terminal', async () => {
    vi.useFakeTimers();
    const visibilidad = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    localStorage.setItem('tokenDocente', 'token-test');
    sessionStorage.clear();
    let lecturasEstado = 0;
    const fetchMock = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/omr/ingestas')) {
        return {
          ok: true,
          status: 201,
          json: async () => ({ job: { jobId: 'job-poll', status: 'processing', pages: [] } })
        } as Response;
      }
      if (url.endsWith('/omr/ingestas/job-poll')) {
        lecturasEstado += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({ job: {
            jobId: 'job-poll',
            status: lecturasEstado >= 3 ? 'needs_review' : 'processing',
            pages: []
          } })
        } as Response;
      }
      throw new Error(`Ruta inesperada en la prueba: ${url}`);
    });
    const setJobOmr = vi.fn();
    const { result } = renderHook(() => usePlantillasOmrActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeAnalizarOmr: true,
      setCargandoAssessmentId: vi.fn(),
      setAssessmentDetalle: vi.fn(),
      setProcesandoOmr: vi.fn(),
      setJobOmr,
      setMensajeGeneracion: vi.fn()
    }));

    try {
      let procesamiento!: Promise<void>;
      await act(async () => {
        procesamiento = result.current.crearJobOmr({
          assessmentId: 'assessment-poll',
          files: [new File(['%PDF-1.4'], 'qa.pdf', { type: 'application/pdf' })],
          sourceType: 'pdf'
        });
        await Promise.resolve();
      });
      visibilidad.mockReturnValue('hidden');
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
      expect(lecturasEstado).toBe(1);
      visibilidad.mockReturnValue('visible');
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      expect(lecturasEstado).toBe(2);
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
      expect(lecturasEstado).toBe(3);
      await act(async () => { await procesamiento; });

      const consultasEstado = fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/omr/ingestas/job-poll'));
      expect(consultasEstado).toHaveLength(3);
      expect(setJobOmr).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'needs_review' }));
    } finally {
      vi.useRealTimers();
      visibilidad.mockRestore();
      fetchMock.mockRestore();
      sessionStorage.clear();
    }
  });

  it('carga el detalle de assessment desde la ruta de exámenes generados', async () => {
    const obtener = vi.spyOn(clienteApi, 'obtener').mockResolvedValue({ assessment: {}, jobs: [] } as never);
    const setCargandoAssessmentId = vi.fn();
    const setAssessmentDetalle = vi.fn();
    const setMensajeGeneracion = vi.fn();
    const { result } = renderHook(() =>
      usePlantillasOmrActions({
        avisarSinPermiso: vi.fn(),
        puedeDescargarExamenes: true,
        puedeAnalizarOmr: true,
        setCargandoAssessmentId,
        setAssessmentDetalle,
        setProcesandoOmr: vi.fn(),
        setJobOmr: vi.fn(),
        setMensajeGeneracion
      })
    );

    await act(async () => {
      await result.current.cargarAssessmentDetalle('ass id/1');
    });

    expect(obtener).toHaveBeenCalledWith('/examenes/generados/ass%20id%2F1');
    expect(setCargandoAssessmentId).toHaveBeenNthCalledWith(1, 'ass id/1');
    expect(setAssessmentDetalle).toHaveBeenCalledWith({ assessment: {}, jobs: [] });
    expect(setCargandoAssessmentId).toHaveBeenLastCalledWith(null);
    expect(setMensajeGeneracion).not.toHaveBeenCalled();
    obtener.mockRestore();
  });

  it('deja que el estado visible del job confirme revisión y finalización sin toast repetido', async () => {
    const job = { jobId: 'job-1', status: 'finalized', pages: [] };
    const enviar = vi.spyOn(clienteApi, 'enviar').mockResolvedValue({ job } as never);
    const setJobOmr = vi.fn();
    const toastSpy = vi.spyOn(toastBus, 'emitToast');
    const { result } = renderHook(() => usePlantillasOmrActions({
      avisarSinPermiso: vi.fn(),
      puedeDescargarExamenes: true,
      puedeAnalizarOmr: true,
      setCargandoAssessmentId: vi.fn(),
      setAssessmentDetalle: vi.fn(),
      setProcesandoOmr: vi.fn(),
      setJobOmr,
      setMensajeGeneracion: vi.fn()
    }));

    await act(async () => result.current.resolverHojaOmr({
      jobId: 'job-1',
      sheetSerial: 'SYNTHETIC-1',
      resolutionReason: 'Revisión sintética de prueba'
    }));
    await act(async () => result.current.finalizarJobOmr('job-1'));

    expect(enviar).toHaveBeenCalledTimes(2);
    expect(setJobOmr).toHaveBeenCalledWith(job);
    expect(toastSpy).not.toHaveBeenCalled();
  });
});

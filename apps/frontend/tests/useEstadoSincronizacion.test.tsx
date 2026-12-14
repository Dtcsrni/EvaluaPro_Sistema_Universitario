import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteApi } from '../src/apps/app_docente/clienteApiDocente';
import { useEstadoSincronizacion } from '../src/apps/app_docente/hooks/useEstadoSincronizacion';

vi.mock('../src/apps/app_docente/clienteApiDocente', () => ({
  clienteApi: { obtener: vi.fn() }
}));

describe('useEstadoSincronizacion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(clienteApi.obtener).mockResolvedValue({ sincronizaciones: [] } as never);
  });

  afterEach(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('consulta una vez al minuto y no sondea con la pestaña oculta', async () => {
    const { unmount } = renderHook(() => useEstadoSincronizacion({ ultimaActualizacionDatos: null }));

    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(1);
    expect(vi.mocked(clienteApi.obtener).mock.calls[0]?.[0]).toBe('/sincronizaciones?limite=12');

    await act(async () => { await vi.advanceTimersByTimeAsync(59_999); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(2);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('no permite configurar el sondeo automático por debajo de un minuto', async () => {
    const { unmount } = renderHook(() => useEstadoSincronizacion({ ultimaActualizacionDatos: null, autoRefreshMs: 10_000 }));

    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(59_999); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(2);
    expect(clienteApi.obtener).toHaveBeenNthCalledWith(1, '/sincronizaciones?limite=12', { retry: { intentos: 0 } });
    unmount();
  });

  it('no inicia otra lectura mientras la anterior sigue pendiente', async () => {
    let resolver: ((value: { sincronizaciones: [] }) => void) | undefined;
    vi.mocked(clienteApi.obtener).mockImplementation(() => new Promise((resolve) => { resolver = resolve; }) as never);
    const { result, unmount } = renderHook(() => useEstadoSincronizacion({ ultimaActualizacionDatos: null }));

    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(clienteApi.obtener).toHaveBeenCalledTimes(1);
    act(() => result.current.refrescarEstado());
    expect(clienteApi.obtener).toHaveBeenCalledTimes(1);

    await act(async () => { resolver?.({ sincronizaciones: [] }); await Promise.resolve(); });
    unmount();
  });
});

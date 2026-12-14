import { act, renderHook } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  obtener: vi.fn(),
  obtenerTokenDocente: vi.fn(),
  intentarRefrescarToken: vi.fn(),
  onSesionInvalidada: vi.fn()
}));

vi.mock('../src/servicios_api/clienteApi', () => ({
  limpiarTokenDocente: vi.fn(),
  obtenerTokenDocente: mocks.obtenerTokenDocente
}));

vi.mock('../src/servicios_api/clienteComun', () => ({
  ErrorRemoto: class ErrorRemoto extends Error {
    detalle?: { status?: number };
  },
  onSesionInvalidada: mocks.onSesionInvalidada
}));

vi.mock('../src/apps/app_docente/clienteApiDocente', () => ({
  clienteApi: {
    obtener: mocks.obtener,
    intentarRefrescarToken: mocks.intentarRefrescarToken
  }
}));

vi.mock('../src/apps/app_docente/utilidades', () => ({ obtenerSesionDocenteId: vi.fn() }));

import { useSesionDocente } from '../src/apps/app_docente/hooks/useSesionDocente';

describe('useSesionDocente: frecuencia de consulta de perfil', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.obtener.mockReset().mockResolvedValue({ docente: { id: 'docente-qa' } });
    mocks.obtenerTokenDocente.mockReset().mockReturnValue('token-qa');
    mocks.intentarRefrescarToken.mockReset();
    mocks.onSesionInvalidada.mockReset().mockReturnValue(() => undefined);
  });

  afterEach(() => vi.useRealTimers());

  it('agrupa reanudaciones repetidas y mantiene el intervalo de quince minutos', async () => {
    const montadoRef = { current: true };
    const setDocente = vi.fn();
    const onCerrarSesion = vi.fn();
    let completarPerfilInicial!: (respuesta: { docente: { id: string } }) => void;
    mocks.obtener.mockImplementationOnce(() => new Promise((resolve) => { completarPerfilInicial = resolve; }));
    const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
    const { unmount } = renderHook(() => useSesionDocente({ setDocente, onCerrarSesion, montadoRef }), { wrapper });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.obtener).toHaveBeenCalledTimes(1);

    await act(async () => {
      completarPerfilInicial({ docente: { id: 'docente-qa' } });
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      for (let i = 0; i < 6; i += 1) document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mocks.obtener).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    });
    expect(mocks.obtener).toHaveBeenCalledTimes(2);

    act(() => {
      for (let i = 0; i < 6; i += 1) document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mocks.obtener).toHaveBeenCalledTimes(2);

    unmount();
  });
});

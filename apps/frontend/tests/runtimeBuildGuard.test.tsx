import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuntimeBuildGuard } from '../src/ui/version/RuntimeBuildGuard';

const id = '123e4567-e89b-42d3-a456-426614174000';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('RuntimeBuildGuard', () => {
  it('habilita el área docente solo con el mismo build', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: { id } }) }));
    render(<RuntimeBuildGuard buildId={id}><span>Área docente</span></RuntimeBuildGuard>);
    expect(await screen.findByText('Área docente')).toBeInTheDocument();
  });

  it('comprueba la versión cada cinco minutos y deja de sondear en pestañas ocultas', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: { id } }) });
    vi.stubGlobal('fetch', fetcher);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    render(<RuntimeBuildGuard buildId={id}><span>Área docente</span></RuntimeBuildGuard>);

    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000 - 1); });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(fetcher).toHaveBeenCalledTimes(2);

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(fetcher).toHaveBeenCalledTimes(2);

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => { await Promise.resolve(); });
    expect(fetcher).toHaveBeenCalledTimes(3);
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => { await Promise.resolve(); });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('bloquea una discrepancia y recupera tras reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id: '223e4567-e89b-42d3-a456-426614174000' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id } }) }));
    render(<RuntimeBuildGuard buildId={id}><span>Área docente</span></RuntimeBuildGuard>);
    expect(await screen.findByText(/versiones de Xadiva Pro no coinciden/i)).toBeInTheDocument();
    expect(screen.queryByText('Área docente')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(await screen.findByText('Área docente')).toBeInTheDocument();
  });

  it('no trata una API sin identidad o inaccesible como coincidente', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ build: {} }) }).mockRejectedValueOnce(new Error('offline')));
    render(<RuntimeBuildGuard buildId={id}><span>Área docente</span></RuntimeBuildGuard>);
    expect(await screen.findByText(/no se pudo verificar la versión/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(await screen.findByText(/no se pudo verificar la versión/i)).toBeInTheDocument();
    expect(screen.queryByText('Área docente')).not.toBeInTheDocument();
  });

  it('conserva un borrador si aparece un desfase y se recupera la conexión', async () => {
    const ahora = vi.spyOn(Date, 'now').mockReturnValue(100_000);
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id: '223e4567-e89b-42d3-a456-426614174000' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id } }) }));
    render(<RuntimeBuildGuard buildId={id}><label>Notas<input aria-label="Notas" /></label></RuntimeBuildGuard>);
    const input = await screen.findByRole('textbox', { name: 'Notas' });
    fireEvent.change(input, { target: { value: 'borrador' } });
    ahora.mockReturnValue(160_001);
    fireEvent(window, new Event('online'));
    expect(await screen.findByText(/versiones de Xadiva Pro no coinciden/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Notas' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(await screen.findByRole('textbox', { name: 'Notas' })).toHaveValue('borrador');
  });
});

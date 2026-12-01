import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuntimeBuildGuard } from '../src/ui/version/RuntimeBuildGuard';

const id = '123e4567-e89b-42d3-a456-426614174000';
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('RuntimeBuildGuard', () => {
  it('habilita el área docente solo con el mismo build', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ build: { id } }) }));
    render(<RuntimeBuildGuard buildId={id}><span>Área docente</span></RuntimeBuildGuard>);
    expect(await screen.findByText('Área docente')).toBeInTheDocument();
  });

  it('bloquea una discrepancia y recupera tras reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id: '223e4567-e89b-42d3-a456-426614174000' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id } }) }));
    render(<RuntimeBuildGuard buildId={id}><span>Área docente</span></RuntimeBuildGuard>);
    expect(await screen.findByText(/versiones de EvaluaPro no coinciden/i)).toBeInTheDocument();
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
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id: '223e4567-e89b-42d3-a456-426614174000' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ build: { id } }) }));
    render(<RuntimeBuildGuard buildId={id}><label>Notas<input aria-label="Notas" /></label></RuntimeBuildGuard>);
    const input = await screen.findByRole('textbox', { name: 'Notas' });
    fireEvent.change(input, { target: { value: 'borrador' } });
    fireEvent(window, new Event('online'));
    expect(await screen.findByText(/versiones de EvaluaPro no coinciden/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Notas' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(await screen.findByRole('textbox', { name: 'Notas' })).toHaveValue('borrador');
  });
});

/**
 * clienteApi.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
// Pruebas del cliente API docente.
import { describe, expect, it, vi } from 'vitest';
import {
  crearClienteApi,
  abrirPaginaReconectar,
  guardarTokenDocente,
  limpiarTokenDocente,
  obtenerTokenDocente
} from '../src/servicios_api/clienteApi';
import { mensajeUsuarioDeError } from '../src/servicios_api/clienteComun';

describe('clienteApi', () => {
  it('abre la ruta local de recuperación desde la acción Reconectar', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    abrirPaginaReconectar();
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:4519/reconnect?run=1', '_blank', 'noopener,noreferrer');
  });

  it('administra tokens persistentes y elimina el token de pestaña', () => {
    sessionStorage.setItem('tokenDocente', 'token-anterior');
    expect(guardarTokenDocente('token-prueba')).toBe(true);
    expect(obtenerTokenDocente()).toBe('token-prueba');
    expect(localStorage.getItem('tokenDocente')).toBe('token-prueba');
    expect(sessionStorage.getItem('tokenDocente')).toBeNull();

    limpiarTokenDocente();
    expect(obtenerTokenDocente()).toBeNull();
  });

  it('lee la sesión temporal y tolera el almacenamiento persistente no disponible', () => {
    sessionStorage.setItem('tokenDocente', 'token-temporal');
    const descriptorLocal = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const descriptorSesion = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

    try {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
      expect(obtenerTokenDocente()).toBe('token-temporal');

      sessionStorage.clear();
      Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: undefined });
      expect(obtenerTokenDocente()).toBeNull();
      expect(() => limpiarTokenDocente()).not.toThrow();
    } finally {
      if (descriptorLocal) Object.defineProperty(globalThis, 'localStorage', descriptorLocal);
      else delete (globalThis as Partial<typeof globalThis>).localStorage;
      if (descriptorSesion) Object.defineProperty(globalThis, 'sessionStorage', descriptorSesion);
      else delete (globalThis as Partial<typeof globalThis>).sessionStorage;
    }
  });

  it('mantiene una sesión de pestaña como temporal al refrescar el token', async () => {
    expect(guardarTokenDocente('token-temporal', false)).toBe(true);
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ token: 'token-refrescado' })
    } as unknown as Response);

    const cliente = crearClienteApi();
    await expect(cliente.intentarRefrescarToken()).resolves.toBe('token-refrescado');

    expect(localStorage.getItem('tokenDocente')).toBeNull();
    expect(sessionStorage.getItem('tokenDocente')).toBe('token-refrescado');
  });

  it('no repite automáticamente el POST de refresco de token cuando falla', async () => {
    vi.mocked(fetch).mockClear().mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ error: 'API iniciando' })
    } as unknown as Response);
    const cliente = crearClienteApi();

    await expect(cliente.intentarRefrescarToken()).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('incluye Authorization cuando hay token', async () => {
    guardarTokenDocente('token-prueba');
    const cliente = crearClienteApi();

    await cliente.obtener('/salud');

    const llamada = vi.mocked(fetch).mock.calls[0];
    const opciones = llamada[1] as RequestInit;
    expect(String(llamada[0])).toContain('/salud');
    expect(opciones.headers).toMatchObject({ Authorization: 'Bearer token-prueba' });
    expect(opciones.headers).toMatchObject({ 'X-EvaluaPro-Equipo': expect.stringMatching(/^web-/) });
  });

  it('incluye content-type al enviar payload', async () => {
    const cliente = crearClienteApi();

    await cliente.enviar('/autenticacion/ingresar', { correo: 'test', contrasena: '123' });

    const llamada = vi.mocked(fetch).mock.calls[0];
    const opciones = llamada[1] as RequestInit;
    expect(String(llamada[0])).toContain('/autenticacion/ingresar');
    expect(opciones.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  it('envía un Blob binario sin convertirlo a un buffer en el cliente API', async () => {
    const cliente = crearClienteApi();
    const cuerpo = new Blob(['cabecera', 'archivo'], { type: 'application/vnd.evaluapro.snapshot' });
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, status: 200 } as Response);

    await cliente.enviarBinario('/sincronizaciones/local/importar', cuerpo, {
      contentType: 'application/vnd.evaluapro.snapshot'
    });

    const opciones = vi.mocked(fetch).mock.calls[0]?.[1] as RequestInit;
    expect(opciones.body).toBe(cuerpo);
    expect(opciones.headers).toMatchObject({ 'Content-Type': 'application/vnd.evaluapro.snapshot' });
  });

  it('lanza error cuando la API no responde OK', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response);
    const cliente = crearClienteApi();

    await expect(cliente.obtener('/salud')).rejects.toThrow('API no disponible');
  });

  it('no repite un GET ante conexión rechazada', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const cliente = crearClienteApi();

    await expect(cliente.obtener('/salud')).rejects.toThrow('API no disponible');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('muestra el mensaje especifico del backend en 409 (envelope error)', async () => {
    const cliente = crearClienteApi();

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ error: { codigo: 'PLANTILLA_CON_EXAMENES', mensaje: 'No se puede archivar: hay 2 examenes.' } })
    } as unknown as Response);

    try {
      await cliente.enviar('/examenes/plantillas/123/archivar', {});
    } catch (error) {
      const msg = mensajeUsuarioDeError(error, 'No se pudo archivar');
      expect(msg).toContain('No se puede archivar');
      return;
    }
    throw new Error('Se esperaba excepcion');
  });

  it('usa body texto como mensaje cuando no hay JSON valido', async () => {
    const cliente = crearClienteApi();

    const respuesta = {
      ok: false,
      status: 409,
      clone: () => ({
        text: async () => 'No se puede archivar: el examen ya fue vinculado/entregado'
      }),
      text: async () => 'No se puede archivar: el examen ya fue vinculado/entregado',
      json: async () => {
        throw new Error('Invalid JSON');
      }
    } as unknown as Response;

    vi.mocked(fetch).mockResolvedValueOnce(respuesta);

    try {
      await cliente.enviar('/examenes/generados/123/archivar', {});
    } catch (error) {
      const msg = mensajeUsuarioDeError(error, 'No se pudo archivar');
      expect(msg).toContain('No se puede archivar');
      return;
    }
    throw new Error('Se esperaba excepcion');
  });
});

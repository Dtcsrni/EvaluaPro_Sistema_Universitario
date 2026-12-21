/**
 * clienteComun.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
// Pruebas del cliente comun (retry/backoff).
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  accionCerrarSesion,
  accionToastSesionParaError,
  crearClienteJsonBase,
  crearGestorEventosUso,
  crearPublicadorEventosUsoJson,
  emitirSesionInvalidada,
  ErrorRemoto,
  errorRemotoDesdeRespuesta,
  fetchConManejoErrores,
  leerErrorRemoto,
  leerJsonOk,
  mensajeUsuarioDeError,
  mensajeUsuarioDeErrorConSugerencia,
  onSesionInvalidada,
  sugerenciaUsuarioDeError
} from '../src/servicios_api/clienteComun';

vi.mock('../src/ui/toast/toastBus', () => ({
  emitToast: vi.fn()
}));

const toastBase = {
  toastUnreachable: { id: 'unreach', title: 'Sin conexion', message: 'Sin conexion' },
  toastServerError: { id: 'server', title: 'Error', message: () => 'Error' }
};

describe('fetchConManejoErrores', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reintenta cuando recibe status retryable y termina en OK', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });

    const prom = fetchConManejoErrores<{ ok: boolean }>({
      fetcher,
      mensajeServicio: 'Servicio',
      retry: { intentos: 2, baseMs: 1, maxMs: 1, jitterMs: 0 },
      timeoutMs: 500,
      ...toastBase,
      toastUnreachable: { id: 'unreach-network-retry-test', title: 'Sin conexion', message: 'Sin conexion' }
    });

    await vi.runAllTimersAsync();
    const respuesta = await prom;

    expect(respuesta.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('no reintenta una respuesta 429 y devuelve el límite al llamador', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: 'Demasiadas solicitudes' })
    });

    const solicitud = fetchConManejoErrores({
      fetcher,
      mensajeServicio: 'Servicio',
      retry: { intentos: 5, baseMs: 1, maxMs: 1, jitterMs: 0 },
      timeoutMs: 500,
      ...toastBase
    });

    const rechazo = expect(solicitud).rejects.toMatchObject({ detalle: { status: 429 } });
    await vi.runAllTimersAsync();
    await rechazo;
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('no duplica una solicitud si el fetcher falla por red', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));

    const solicitud = fetchConManejoErrores({
      fetcher,
      mensajeServicio: 'Servicio',
      retry: { intentos: 2, baseMs: 1, maxMs: 1, jitterMs: 0 },
      timeoutMs: 500,
      ...toastBase
    });

    const rechazo = expect(solicitud).rejects.toMatchObject({ detalle: { mensaje: 'Sin conexion' } });
    await vi.runAllTimersAsync();
    await rechazo;
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('incluye la acción Reconectar en el aviso de API inalcanzable', async () => {
    const action = { label: 'Reconectar', onClick: vi.fn() };
    const { emitToast } = await import('../src/ui/toast/toastBus');
    await expect(fetchConManejoErrores({
      fetcher: async () => { throw new Error('ECONNREFUSED'); },
      mensajeServicio: 'API no disponible',
      retry: { intentos: 0 },
      timeoutMs: 500,
      toastUnreachable: { id: 'api-unreachable', title: 'Sin conexion', message: 'API no disponible', action },
      toastServerError: { id: 'server', title: 'Error', message: () => 'Error' }
    })).rejects.toThrow('API no disponible');
    expect(emitToast).toHaveBeenCalledWith(expect.objectContaining({ action }));
  });

  it('consolida avisos de desconexión y limita la alerta a una por minuto', async () => {
    const { emitToast } = await import('../src/ui/toast/toastBus');
    vi.mocked(emitToast).mockClear();
    const opciones = {
      mensajeServicio: 'API no disponible',
      retry: { intentos: 0 },
      timeoutMs: 500,
      ...toastBase,
      toastUnreachable: { id: 'unreach-cooldown-test', title: 'Sin conexion', message: 'Sin conexion' }
    };

    await expect(fetchConManejoErrores({ fetcher: async () => { throw new Error('offline 1'); }, ...opciones })).rejects.toThrow();
    await expect(fetchConManejoErrores({ fetcher: async () => { throw new Error('offline 2'); }, ...opciones })).rejects.toThrow();
    expect(emitToast).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60_000);
    await expect(fetchConManejoErrores({ fetcher: async () => { throw new Error('offline 3'); }, ...opciones })).rejects.toThrow();
    expect(emitToast).toHaveBeenCalledTimes(2);
  });
});

describe('acciones de sesión para errores HTTP', () => {
  it('omite cerrar sesión para credenciales inválidas y lo permite para un token expirado', () => {
    expect(accionToastSesionParaError(
      new ErrorRemoto('Credenciales inválidas', { status: 401, codigo: 'credenciales_invalidas' }),
      'docente'
    )).toBeUndefined();

    const listener = vi.fn();
    window.addEventListener('app:sesion-invalidada', listener);
    const accion = accionToastSesionParaError(
      new ErrorRemoto('Token expirado', { status: 401, codigo: 'TOKEN_EXPIRADO' }),
      'docente'
    );
    expect(accion).toBeDefined();
    accion?.onClick();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: { tipo: 'docente' } }));
    window.removeEventListener('app:sesion-invalidada', listener);
  });

  it('crea acción de cierre de sesión para el tipo solicitado', () => {
    const listener = vi.fn();
    window.addEventListener('app:sesion-invalidada', listener);
    const accion = accionCerrarSesion('alumno');
    expect(accion.label).toBe('Cerrar sesión');
    accion.onClick();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: { tipo: 'alumno' } }));
    window.removeEventListener('app:sesion-invalidada', listener);
  });
});

describe('normalización de respuestas y mensajes', () => {
  it('lee errores anidados desde texto JSON y tolera formatos alternativos', async () => {
    expect(await leerErrorRemoto({
      status: 422,
      clone: () => ({ text: async () => '{"error":{"codigo":"DATOS_INVALIDOS","mensaje":"Revisa el formulario","detalles":["campo"]}}' }),
      text: async () => 'el cuerpo original no debe consumirse'
    })).toEqual({ status: 422, codigo: 'DATOS_INVALIDOS', mensaje: 'Revisa el formulario', detalles: ['campo'] });

    expect(await leerErrorRemoto({ status: 401, json: async () => ({ error: 'Acceso denegado', detalle: 'token' }) }))
      .toEqual({ status: 401, mensaje: 'Acceso denegado', detalles: 'token' });
    expect(await leerErrorRemoto({ status: 409, json: async () => ({ codigo: 'CONFLICTO', message: 'Reintenta', detalles: { id: 1 } }) }))
      .toEqual({ status: 409, codigo: 'CONFLICTO', mensaje: 'Reintenta', detalles: { id: 1 } });
  });

  it('usa texto no JSON, omite cuerpos vacíos y conserva status si la lectura falla', async () => {
    expect(await leerErrorRemoto({ status: 502, clone: () => ({ text: async () => '<html>Gateway caído</html>' }), text: async () => '' }))
      .toEqual({ status: 502, mensaje: '<html>Gateway caído</html>' });
    expect(await leerErrorRemoto({ status: 503, clone: () => { throw new Error('sin clone'); }, json: async () => { throw new Error('sin json'); } }))
      .toEqual({ status: 503 });
    expect(await leerErrorRemoto(null)).toEqual({ status: undefined });
  });

  it('conserva mensaje, código, status y requestId en errores HTTP de la API', async () => {
    const respuesta = new Response(JSON.stringify({
      error: { codigo: 'NO_AUTORIZADO', mensaje: 'Falta permiso para previsualizar.' }
    }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-preview-403' }
    });
    const error = await errorRemotoDesdeRespuesta(respuesta);
    const mensaje = mensajeUsuarioDeError(error, 'fallback');

    expect(mensaje).toContain('Falta permiso para previsualizar.');
    expect(mensaje).toContain('HTTP 403');
    expect(mensaje).toContain('NO_AUTORIZADO');
    expect(mensaje).toContain('req-preview-403');
  });

  it('usa un fallback seguro y conserva la referencia cuando el servidor no envía mensaje', async () => {
    const respuesta = new Response('', {
      status: 403,
      headers: { 'X-Request-Id': 'req-preview-sin-mensaje' }
    });
    const mensaje = mensajeUsuarioDeError(await errorRemotoDesdeRespuesta(respuesta), 'fallback');

    expect(mensaje).toContain('No tienes permiso');
    expect(mensaje).toContain('HTTP 403');
    expect(mensaje).toContain('req-preview-sin-mensaje');
  });

  it('maneja respuestas vacías, ausencia de JSON y fallos al decodificar el cuerpo exitoso', async () => {
    await expect(leerJsonOk({ status: 204 }, 'Servicio')).resolves.toBeUndefined();
    await expect(leerJsonOk({ status: 205 }, 'Servicio')).resolves.toBeUndefined();
    await expect(leerJsonOk({ status: 200 }, 'Servicio')).rejects.toMatchObject({ detalle: { mensaje: 'Respuesta invalida' } });
    await expect(leerJsonOk({ json: async () => { throw new Error('JSON roto'); } }, 'Servicio'))
      .rejects.toMatchObject({ detalle: { detalles: 'Error: JSON roto' } });
  });

  it('prioriza mensajes entendibles por código, status y error de red', () => {
    expect(mensajeUsuarioDeError(new ErrorRemoto('x', { codigo: 'DOCENTE_NO_REGISTRADO' }), 'fallback'))
      .toContain('No existe una cuenta de docente');
    expect(mensajeUsuarioDeError(new ErrorRemoto('x', { codigo: 'SYNC_LEASE_OCUPADO' }), 'fallback'))
      .toContain('solo lectura');
    expect(mensajeUsuarioDeError(new ErrorRemoto('x', { status: 422 }), 'fallback')).toContain('Datos invalidos');
    expect(mensajeUsuarioDeError(new ErrorRemoto('x', { codigo: 'CODIGO_DESCONOCIDO' }), 'fallback')).toBe('Error: CODIGO_DESCONOCIDO');
    expect(mensajeUsuarioDeError(new Error('ECONNREFUSED 127.0.0.1'), 'fallback')).toContain('Servidor local no disponible');
    expect(mensajeUsuarioDeError(new Error('error común'), 'fallback')).toBe('error común');
    expect(mensajeUsuarioDeError('desconocido', 'fallback')).toBe('fallback');
  });

  it('agrega sugerencias útiles sin repetir el mensaje y cubre códigos operativos', () => {
    const errorRed = new ErrorRemoto('falló', { detalles: 'ECONNREFUSED' });
    expect(sugerenciaUsuarioDeError(errorRed)).toContain('inicia el servicio backend');
    expect(mensajeUsuarioDeErrorConSugerencia(errorRed, 'falló')).toContain('inicia el servicio backend');
    expect(mensajeUsuarioDeErrorConSugerencia(new ErrorRemoto('x', { status: 401, codigo: 'CREDENCIALES_INVALIDAS' }), 'x'))
      .toContain('Correo o contrasena incorrectos. [HTTP 401 · CREDENCIALES_INVALIDAS]');
    expect(sugerenciaUsuarioDeError(new ErrorRemoto('x', { status: 401, codigo: 'DOCENTE_NO_REGISTRADO' }))).toContain('Registrar');
    expect(sugerenciaUsuarioDeError(new ErrorRemoto('x', { status: 403 }))).toContain('permisos');
    expect(sugerenciaUsuarioDeError(new ErrorRemoto('x', { status: 408 }))).toContain('conexion');
    expect(sugerenciaUsuarioDeError(new ErrorRemoto('x', { status: 429 }))).toContain('segundos');
    expect(sugerenciaUsuarioDeError(new ErrorRemoto('x', { status: 503 }))).toContain('mas tarde');
    expect(sugerenciaUsuarioDeError(new ErrorRemoto('x', { codigo: 'DATOS_INVALIDOS' }))).toContain('campos');
    expect(sugerenciaUsuarioDeError(new Error('x'))).toBeUndefined();
  });

  it('notifica solo tipos de sesión válidos y permite retirar la suscripción', () => {
    const handler = vi.fn();
    const retirar = onSesionInvalidada(handler);
    emitirSesionInvalidada('docente');
    window.dispatchEvent(new CustomEvent('app:sesion-invalidada', { detail: { tipo: 'desconocido' } }));
    expect(handler).toHaveBeenCalledOnce();
    expect(handler).toHaveBeenCalledWith('docente');
    retirar();
    emitirSesionInvalidada('alumno');
    expect(handler).toHaveBeenCalledOnce();
  });
});

describe('eventos de uso y cliente JSON', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('envía lotes al alcanzar veinte eventos y descarta la cola si no hay token o falla el envío', async () => {
    const publicar = vi.fn().mockResolvedValue(undefined);
    const gestor = crearGestorEventosUso({ obtenerToken: () => 'token', publicarLote: publicar });
    await gestor.registrarEventosUso({ eventos: Array.from({ length: 20 }, (_, i) => i) });
    await vi.waitFor(() => expect(publicar).toHaveBeenCalledWith(expect.arrayContaining([0]), 'token'));
    expect(publicar).toHaveBeenCalledTimes(1);

    const sinToken = crearGestorEventosUso({ obtenerToken: () => null, publicarLote: publicar });
    await sinToken.registrarEventosUso({ eventos: [1] });
    window.dispatchEvent(new Event('pagehide'));
    await vi.runAllTimersAsync();
    expect(publicar).toHaveBeenCalledTimes(1);

    const falla = crearGestorEventosUso({ obtenerToken: () => 'token', publicarLote: vi.fn().mockRejectedValue(new Error('offline')) });
    await falla.registrarEventosUso({ eventos: [1] });
    window.dispatchEvent(new Event('visibilitychange'));
    await vi.runAllTimersAsync();
  });

  it('publica telemetría JSON con headers, keepalive y token', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const publicar = crearPublicadorEventosUsoJson({ url: '/uso', credentials: 'include', headers: { 'X-Client': 'web' } });
    await publicar([{ accion: 'login' }], 'abc');
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options).toMatchObject({ method: 'POST', credentials: 'include', keepalive: true });
    expect(options.headers).toEqual({ 'Content-Type': 'application/json', 'X-Client': 'web', Authorization: 'Bearer abc' });
    expect(options.body).toBe(JSON.stringify({ eventos: [{ accion: 'login' }] }));
    vi.unstubAllGlobals();
  });

  it('permite desactivar reintentos automáticos en una solicitud de larga duración', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('socket closed'));
    vi.stubGlobal('fetch', fetchMock);
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', retry: { intentos: 4 }, ...toastBase, toastTimeout: { id: 'timeout', title: 'Timeout', message: 'timeout' }
    });
    await expect(cliente.enviar('/omr/resolver', {}, { timeoutMs: 600_000, retry: { intentos: 0 } })).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
  it('refresca token una vez y serializa encabezados y payload de cliente JSON', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', obtenerToken: () => 'viejo', refrescarToken: async () => 'nuevo',
      headers: { 'X-App': 'desktop' }, retry: { intentos: 0 }, ...toastBase, toastTimeout: { id: 'timeout', title: 'Timeout', message: 'timeout' }
    });
    await expect(cliente.enviar('/datos', { valor: 2 }, { headers: { 'X-Request': 'id' } })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer viejo', 'Content-Type': 'application/json' });
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer nuevo', 'X-Request': 'id' });
    vi.unstubAllGlobals();
  });

  it('reintenta GET pero no repite POST/PUT/DELETE ante 503 ni error de red', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) })
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', retry: { intentos: 2, baseMs: 1, maxMs: 1, jitterMs: 0 },
      ...toastBase, toastTimeout: { id: 'timeout', title: 'Timeout', message: 'timeout' }
    });

    await expect(cliente.enviar('/crear', { valor: 1 })).rejects.toMatchObject({ detalle: { status: 503 } });
    await expect(cliente.actualizar('/editar', { valor: 1 })).rejects.toMatchObject({ detalle: { codigo: 'RESULTADO_INCIERTO' } });
    await expect(cliente.eliminar('/borrar')).rejects.toMatchObject({ detalle: { status: 429 } });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.unstubAllGlobals();
  });

  it('comparte solo GET idénticos concurrentes y vuelve a consultar después de resolver', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ resultado: 1 }) });
    vi.stubGlobal('fetch', fetchMock);
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', retry: { intentos: 0 },
      ...toastBase, toastUnreachable: { ...toastBase.toastUnreachable, id: 'unreach-concurrent' },
      toastTimeout: { id: 'timeout', title: 'Timeout', message: 'timeout' }
    });

    await expect(Promise.all([cliente.obtener('/materias?limite=10'), cliente.obtener('/materias?limite=10')]))
      .resolves.toEqual([{ resultado: 1 }, { resultado: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await cliente.obtener('/materias?limite=10');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('coalesce GET equivalentes concurrentes entre instancias del mismo cliente API', async () => {
    let resolver!: (respuesta: unknown) => void;
    const fetchMock = vi.fn(() => new Promise((resolve) => { resolver = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const opciones = {
      ...toastBase,
      baseUrl: '/api', mensajeServicio: 'Servicio', obtenerToken: () => 'token-qa',
      credentials: 'include' as const, headers: { 'X-Client': 'docente' }, retry: { intentos: 0 },
      refrescarToken: async () => 'token-qa',
      toastServerError: { id: 'server-two-clients', title: 'Error de API', message: (status?: number) => `HTTP ${status}` },
      toastUnreachable: { ...toastBase.toastUnreachable, id: 'unreach-two-clients' },
      toastTimeout: { id: 'timeout-two-clients', title: 'Timeout', message: 'timeout' }
    };
    const clienteA = crearClienteJsonBase(opciones);
    const clienteB = crearClienteJsonBase({
      ...opciones,
      refrescarToken: async () => 'token-qa',
      toastServerError: { ...opciones.toastServerError, message: (status?: number) => `HTTP ${status}` }
    });
    const consultas = [clienteA.obtener('/salud/live'), clienteB.obtener('/salud/live')];

    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolver({ ok: true, status: 200, json: async () => ({ ready: true }) });
    await expect(Promise.all(consultas)).resolves.toEqual([{ ready: true }, { ready: true }]);

    const { emitToast } = await import('../src/ui/toast/toastBus');
    vi.mocked(emitToast).mockClear();
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ready: true }) });
    await clienteA.obtener('/salud/live');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockRejectedValue(new TypeError('offline'));
    const fallos = await Promise.allSettled([
      clienteA.obtener('/salud/live'),
      clienteB.obtener('/salud/live')
    ]);
    expect(fallos.every((resultado) => resultado.status === 'rejected')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(emitToast).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('permite que un sondeo GET desactive reintentos y separa deduplicación por política', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', retry: { intentos: 3, baseMs: 1, maxMs: 1, jitterMs: 0 },
      ...toastBase, toastTimeout: { id: 'timeout', title: 'timeout', message: 'timeout' }
    });

    await expect(cliente.obtener('/sondeo', { retry: { intentos: 0 } })).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    await Promise.all([
      cliente.obtener('/lectura', { retry: { intentos: 0 } }),
      cliente.obtener('/lectura', { retry: { intentos: 1 } })
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('coalesce error y notificación para GET idénticos concurrentes', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const { emitToast } = await import('../src/ui/toast/toastBus');
    vi.mocked(emitToast).mockClear();
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', retry: { intentos: 0 },
      ...toastBase, toastUnreachable: { ...toastBase.toastUnreachable, id: 'unreach-error-concurrent' },
      toastTimeout: { id: 'timeout', title: 'Timeout', message: 'timeout' }
    });

    const resultados = await Promise.allSettled([cliente.obtener('/salud/live'), cliente.obtener('/salud/live')]);
    expect(resultados.every((resultado) => resultado.status === 'rejected')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(emitToast).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('marca como incierto un POST con clientRequestId tras perder la respuesta', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    vi.stubGlobal('fetch', fetchMock);
    const cliente = crearClienteJsonBase({
      baseUrl: '/api', mensajeServicio: 'Servicio', retry: { intentos: 3 },
      ...toastBase, toastTimeout: { id: 'timeout', title: 'Timeout', message: 'timeout' }
    });

    await expect(cliente.enviar('/crear', { clientRequestId: 'request-123' })).rejects.toMatchObject({
      detalle: { codigo: 'RESULTADO_INCIERTO', clientRequestId: 'request-123' }
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

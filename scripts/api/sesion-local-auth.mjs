import { EvaluaproApiError } from './evaluapro-client.mjs';

export async function asegurarSesionApiLocal(api, {
  permisos,
  nombreCliente = 'EvaluaPro API CLI',
  alCrearSolicitud = () => {}
} = {}) {
  if (!api || !Array.isArray(permisos) || permisos.length === 0) {
    throw new TypeError('Se requiere un cliente API y al menos un permiso.');
  }

  let sesionRecuperada = false;
  try {
    sesionRecuperada = await api.recuperarSesionApi();
  } catch (error) {
    if (!(error instanceof EvaluaproApiError) || ![401, 403].includes(error.status)) throw error;
  }

  if (sesionRecuperada) {
    const estado = await api.preflight({ requiredPermissions: permisos });
    if (estado?.authenticated === true && estado?.permissionCheck?.state === 'satisfied') {
      return { reutilizada: true, permisos: estado.permissions ?? [] };
    }
  }

  const solicitud = await api.solicitarAutorizacionApi({ nombreCliente, permisos, alCrearSolicitud });
  const credencial = await solicitud.esperarAprobacion();
  return { reutilizada: false, ...credencial };
}

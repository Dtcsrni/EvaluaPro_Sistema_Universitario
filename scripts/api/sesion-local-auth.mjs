import { EvaluaproApiError } from './evaluapro-client.mjs';

export async function asegurarSesionApiLocal(api, {
  permisos,
  nombreCliente = 'EvaluaPro API CLI',
  alCrearSolicitud = () => {}
} = {}) {
  if (!api) throw new TypeError('Se requiere un cliente API.');
  const permisosRequeridos = permisos === undefined ? await api.listarPermisosApiDelegables() : permisos;
  if (!Array.isArray(permisosRequeridos) || permisosRequeridos.length === 0) {
    throw new TypeError('Se requiere al menos un permiso API.');
  }

  let sesionRecuperada = false;
  try {
    sesionRecuperada = await api.recuperarSesionApi();
  } catch (error) {
    if (!(error instanceof EvaluaproApiError) || ![401, 403].includes(error.status)) throw error;
  }

  if (sesionRecuperada) {
    const estado = await api.preflight({ requiredPermissions: permisosRequeridos });
    if (estado?.authenticated === true && estado?.permissionCheck?.state === 'satisfied') {
      return { reutilizada: true, permisos: estado.permissions ?? [] };
    }
  }

  const solicitud = await api.solicitarAutorizacionApi({ nombreCliente, permisos: permisosRequeridos, alCrearSolicitud });
  const credencial = await solicitud.esperarAprobacion();
  return { reutilizada: false, ...credencial };
}

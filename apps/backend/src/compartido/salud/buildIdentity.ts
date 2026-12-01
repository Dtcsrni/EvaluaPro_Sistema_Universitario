// El empaquetador sustituye este marcador en el JS compilado, no en las fuentes.
const buildMarker = '__EVALUAPRO_BUILD_ID__';

export function obtenerBuildIdRuntime(): string | null {
  const match = /^EP_BUILD_ID:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(buildMarker);
  return match?.[1]?.toLowerCase() ?? null;
}

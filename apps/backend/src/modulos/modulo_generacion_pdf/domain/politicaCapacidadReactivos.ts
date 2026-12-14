type FuenteReactivosPlantilla = {
  preguntasIds?: unknown;
  temas?: unknown;
};

/** A selected topic pool is the only active-template source that may omit candidates by capacity. */
export function esPoolTematicoDeReactivos(fuente: FuenteReactivosPlantilla): boolean {
  const preguntasFijas = Array.isArray(fuente.preguntasIds)
    ? fuente.preguntasIds.map((id) => String(id ?? '').trim()).filter(Boolean)
    : [];
  const temas = Array.isArray(fuente.temas)
    ? fuente.temas.map((tema) => String(tema ?? '').trim()).filter(Boolean)
    : [];
  return preguntasFijas.length === 0 && temas.length > 0;
}

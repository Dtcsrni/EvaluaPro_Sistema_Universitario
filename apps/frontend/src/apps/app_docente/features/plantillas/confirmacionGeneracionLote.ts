type OpcionesConfirmacionGeneracionLote = {
  variantPolicy: 'unique' | 'shared';
  lotePendiente: boolean;
  tipoExamen?: 'extraordinario';
  cantidadAlumnos: number;
  grupo?: string;
};

export function crearContenidoConfirmacionGeneracionLote({
  variantPolicy,
  lotePendiente,
  tipoExamen,
  cantidadAlumnos,
  grupo
}: OpcionesConfirmacionGeneracionLote) {
  const varianteComun = variantPolicy === 'shared';
  const esExtraordinario = tipoExamen === 'extraordinario';
  const alcance = grupo ? `el grupo ${grupo}` : 'toda la materia y todos sus grupos';
  const title = varianteComun
    ? lotePendiente ? 'Confirmar reanudación con formulario compartido' : `Confirmar formulario compartido para ${alcance}`
    : lotePendiente
      ? esExtraordinario ? 'Reanudar extraordinarios' : 'Reanudar paquete incompleto'
      : esExtraordinario ? 'Generar exámenes extraordinarios' : 'Generar paquete masivo';
  const message = varianteComun
    ? `Se generarán ${cantidadAlumnos} exámenes para ${alcance} con el mismo orden de opciones en los reactivos comunes. La selección y cantidad de preguntas pueden variar para respetar el límite físico de páginas.`
    : lotePendiente
      ? 'Se reanudará el mismo lote, conservando los exámenes ya generados y verificados.'
      : esExtraordinario
        ? `Se generarán exámenes extraordinarios únicamente para los ${cantidadAlumnos} alumnos seleccionados. Sus calificaciones quedarán separadas de parciales y globales.`
        : `Se generarán ${cantidadAlumnos} exámenes para ${alcance}.`;
  const confirmLabel = varianteComun
    ? lotePendiente ? 'Sí, reanudar formulario compartido' : 'Sí, generar formulario compartido'
    : lotePendiente
      ? 'Sí, reanudar lote'
      : esExtraordinario ? 'Sí, generar extraordinarios' : 'Sí, generar paquete';
  const details = varianteComun
    ? [
        'Advertencia: los reactivos comunes conservan el mismo orden de opciones y aumenta el riesgo de copiar respuestas.',
        'Cada examen conserva su QR firmado y folio propios. Una copia solo se califica si la variante y la clave del alumno coinciden con el formulario.'
      ]
    : ['Asegúrate de que plantilla, alumnos y banco estén listos antes de continuar.'];

  return { title, message, details, confirmLabel, tone: varianteComun ? 'warning' as const : 'default' as const };
}

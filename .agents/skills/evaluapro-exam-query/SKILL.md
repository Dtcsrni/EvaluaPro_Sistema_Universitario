---
name: evaluapro-exam-query
description: "Consulta historial, folios, lotes, estado o artefactos de exámenes en Xadiva Pro sin modificar registros ni calificar."
---

# evaluapro-exam-query

Confirma materia, periodo y filtros; prioriza `examId`, `loteId` o folio exacto. No confundas lote, folio, ID de examen, ID de alumno ni lote de importación. Identifica el runtime y usa SDK/OpenAPI del checkout activo. Si falta sesión/scope, indica el bloqueo; no uses datos de otra instancia.
- Consulta detalle por folio (`obtenerExamenPorFolio`) o listados paginados; sigue `nextCursor` hasta agotar el alcance. El listado no trae claves ni archivos completos; pide solo lo necesario.
- Para un lote en curso consulta progreso, no vuelvas a generar. Descarga solo si lo pidieron, existe un artefacto autorizado y el lote está completo. Distingue encontrado, no encontrado, parcial y consulta inconclusa.
- Devuelve filtros, rango y evidencia mínima. No extraigas claves/identidades innecesarias, reproduzcas lectores obsoletos ni conviertas este flujo en escritura, impresión o recalificación.

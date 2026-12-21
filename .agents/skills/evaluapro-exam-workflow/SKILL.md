---
name: evaluapro-exam-workflow
description: "Coordina un examen Xadiva Pro desde evidencia del curso y padrón hasta el lote verificado. Úsala para preparar un examen completo, no para consultar o calificar uno existente."
---

# evaluapro-exam-workflow

Confirma materia, periodo, corte, padrón, entregables solicitados y presupuesto de caras. Usa la versión activa de Xadiva Pro y sus contratos, no el historial de chats como fuente de verdad.

Carga solo la etapa pendiente:
- `evaluapro-topic-blueprint`: evidencia, exclusiones y matriz de cobertura.
- `evaluapro-reactivo-review`: reactivos, clave independiente y versiones publicadas.
- `evaluapro-exam-batch-qa`: plantilla, preview, lote, PDF/ZIP y validación imprimible.
- Si el runtime no está verificado, `evaluapro-local-session-readiness`; una consulta de historial usa `evaluapro-exam-query`.

Cada etapa entrega evidencia reutilizable: fuentes→temas→IDs/versiones→hash de blueprint/plantilla/padrón→lote y hashes. Para el layout, maximiza preguntas sin perder legibilidad: redacta de forma concisa y variada, y reduce tipografía hasta el menor tamaño claramente legible a escala real de impresión. Resume desde la última etapa verificada; invalida solo lo que dependa de una entrada cambiada. No asignes alumnos por lectura dudosa de una imagen. Detente ante cobertura, clave, padrón o geometría sin verificar. Preparar no autoriza publicar reactivos, generar, imprimir ni calificar.

Si el padrón viene de imágenes, lee [conciliación de padrón](references/roster.md). Para Global, comprueba cobertura aprobada y que la plantilla sea realmente Global; ni el nombre del examen ni una columna de lista lo acreditan.

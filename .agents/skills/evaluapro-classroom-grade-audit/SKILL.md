---
name: evaluapro-classroom-grade-audit
description: "Coteja calificaciones y evidencias de Classroom con Xadiva Pro o previsualiza su importación. No escribe en Google Classroom."
---

# evaluapro-classroom-grade-audit

Confirma curso, periodo, corte, escala e identidad OAuth verificada por backend. Usa SDK/API de Xadiva Pro, sin extraer secretos ni usar otro conector para suplir el bloqueo. En validación, materias reales solo lectura y destino de prueba aislado. No envíes notas a Google ni al Portal Alumno desde este flujo.
1. Separa courseId, courseWorkId, classroomUserId, periodoId y alumnoId; cruza solo mapeos válidos. Usa `assignedGrade`, máximo y estado oficial. Pendiente, borrador, error o dato ausente no equivalen a cero.
2. Si solicitan importación, previsualiza con `previsualizarImportacionClassroom` y concilia faltantes, duplicados, máximos, escala y destino. Autorización ligada a payload y planHash vigentes; si cambian datos, vuelve a revisar.
3. Solo con alcance autorizado, crea un clientRequestId y usa el job durable del SDK. Timeout: recupera por job o repite solo mismo ID y cuerpo si el contrato lo garantiza. Verifica historial y lectura de vuelta; distingue parcial, fallido y persistido.
4. Para una lista Excel deriva a `evaluapro-lista-academica`. Para publicación al Portal Alumno, solo ante solicitud independiente, verifica el contrato actual, alcance, permiso e historial; no reutilices autorización de la importación.

Si se solicita publicar al Portal Alumno, usa `xadiva-portal-publication`. No uses la aprobación de importación ni este flujo para publicar.

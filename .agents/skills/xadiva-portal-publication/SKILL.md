---
name: xadiva-portal-publication
description: "Previsualiza o verifica una publicación de resultados de Xadiva Pro al Portal Alumno. Publica solo con alcance explícito; no escribe en Classroom ni Excel."
---

# xadiva-portal-publication

Separa nota guardada, archivo Excel, publicación de Portal Alumno y Google Classroom. Usar esta skill no habilita una publicación; para QA, usa solo un portal y datos sintéticos.

1. Identifica periodo, materia y destino exactos; autentica por el canal documentado. Verifica la ruta, contrato y permiso actuales en OpenAPI y CRUD_CATALOG. Presenta el alcance real que quedará visible, padrón/componentes incluidos y discrepancias. No incluyas códigos de acceso ni PII en logs.
2. Relee el valor oficial ya persistido y concilia con los aprobados, sin completar faltantes ni recalcular por inferencia. Asegúrate de que el portal y lease (si existe) correspondan al destino. Un preview o aprobación de importación no permite publicar.
3. Solo con publicación explícitamente autorizada para ese periodo y destino, usa el flujo oficial (`POST /sincronizaciones/publicar` con `periodoId` en el contrato verificado; permiso `calificaciones:publicar`). Ante timeout o estado incierto, consulta primero historial por periodo, actor y hora; no repitas el POST a ciegas ni afirmes que no se publicó.
4. Verifica historial y lectura en el portal, distinguiendo solicitud aceptada de dato visible. No sincronices a Google Classroom ni exportes notas por esta ruta. Reporta agregado, periodo, destino, resultado y verificaciones pendientes.

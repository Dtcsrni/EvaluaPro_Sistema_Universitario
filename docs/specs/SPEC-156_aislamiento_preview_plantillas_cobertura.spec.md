---
id: SPEC-156
titulo: Aislamiento de CRUD y preview de plantillas en cobertura backend
version: 1.1.0
fecha: 2026-11-30
autor: Codex
modulo: backend_coverage_ci
estado: approved
---

## Contexto

La suite `tests/integracion/plantillasCrudYPreview.test.ts` agotó su timeout de
90 s al compartir un lote de cobertura con otras suites de integración. El caso
`ajusta conteos por alumno con semilla estable y reanuda el mismo mapa de lote`
pasó al correr aislado en 60.85 s. El runner debe drenar workers antes de
ejecutar esta suite de forma exclusiva para eliminar la contención observada,
conservando pruebas, aserciones contractuales, timeout y umbrales.

En la cobertura integral del 2026-11-30, el lote aislado terminó en 74.32 s y
falló en `new Set(conteos).size > 1`: los ocho exámenes tuvieron el mismo
conteo. SPEC-068 REQ-019 dice que la selección/conteo *pueden* variar por
alumno, no exige que varíen en una muestra finita. La prueba no debe convertir
una posibilidad dependiente de la semilla en garantía. Se conserva la
reproducibilidad al reintentar, la política de opciones compartidas, la
integridad del mapa y el ajuste al presupuesto físico por examen.

## Requisitos Funcionales

- **REQ-001:** Ejecutar `plantillasCrudYPreview.test.ts` exactamente una vez en
  un lote exclusivo con un worker después de drenar los lotes concurrentes.
- **REQ-002:** Conservar los nueve casos de la suite, el timeout de 90 s y los
  umbrales globales de cobertura; no omitir casos, añadir retries ni ampliar
  límites para ocultar fallos.
- **REQ-003:** Validar el plan para que la suite no aparezca en otro lote y el
  lote exclusivo no sobreescriba un timeout específico.
- **REQ-004:** La prueba de `variantPolicy=shared` valida por examen que el conteo
  sea positivo y no supere el banco disponible, que mapa de variante, mapa de
  preguntas y páginas OMR concuerden, y que las opciones de reactivos comunes
  permanezcan compartidas. No exige que una muestra finita produzca conteos
  diferentes, porque el contrato solo permite esa variación.
- **REQ-005:** Repetir el mismo `loteId` conserva los mismos IDs y mapas; no se
  cambian reglas de generación ni de capacidad para corregir la expectativa.

## Criterios de Aceptación

- El test lento corre aislado con cobertura en menos de 90 s.
- El test del plan confirma una única asignación, `exclusive: true`,
  `--maxWorkers=1` y ausencia de override del timeout general.
- El replay completo `test:coverage:ci` debe pasar antes de marcar la spec como
  implementada; un proceso interrumpido o sin salida reciente se registra como
  incompleto, no como éxito.
- El caso de capacidad no codifica una variación estadística obligatoria; todas
  las invariantes físicas, de mapa compartido y de reanudación permanecen
  verificadas.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003 | Suite asignada exactamente una vez a lote exclusivo de un worker | `scripts/tests/backend-coverage-batches.test.mjs` | 6/6 pruebas del plan y del parser local aprobadas |
| REQ-002 | Caso lento conserva selección, timeout y umbrales | `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` | 9/9 con cobertura, 79.61 s; blob regenerado |
| REQ-001, REQ-002 | Cobertura integrada de lotes y umbrales | `scripts/testing/run-backend-coverage-batches.mjs` | 76 blobs previos verdes + lote corregido verde; merge de los 77 blobs exit 0. No se repitió el runner backend integral desde cero |
| REQ-004, REQ-005 | Capacidad, mapas compartidos y reanudación determinista sin exigir variación aleatoria | `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` | 9/9 con cobertura; invariantes y reintento aprobados |

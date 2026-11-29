---
id: SPEC-156
titulo: Aislamiento de CRUD y preview de plantillas en cobertura backend
version: 1.0.0
fecha: 2026-11-29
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
conservando pruebas, aserciones, timeout y umbrales.

## Requisitos Funcionales

- **REQ-001:** Ejecutar `plantillasCrudYPreview.test.ts` exactamente una vez en
  un lote exclusivo con un worker después de drenar los lotes concurrentes.
- **REQ-002:** Conservar los nueve casos de la suite, el timeout de 90 s y los
  umbrales globales de cobertura; no omitir casos, añadir retries ni ampliar
  límites para ocultar fallos.
- **REQ-003:** Validar el plan para que la suite no aparezca en otro lote y el
  lote exclusivo no sobreescriba un timeout específico.

## Criterios de Aceptación

- El test lento corre aislado con cobertura en menos de 90 s.
- El test del plan confirma una única asignación, `exclusive: true`,
  `--maxWorkers=1` y ausencia de override del timeout general.
- El replay completo `test:coverage:ci` debe pasar antes de marcar la spec como
  implementada; un proceso interrumpido o sin salida reciente se registra como
  incompleto, no como éxito.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003 | Suite asignada exactamente una vez a lote exclusivo de un worker | `scripts/tests/backend-coverage-batches.test.mjs` | Validado focalmente; 2/2 |
| REQ-002 | Caso lento conserva selección, timeout y umbrales | `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` | Caso aislado pasó en 60.85 s; nueve casos preservados |
| REQ-001, REQ-002 | Confirmar estabilidad en el runner completo de cobertura | `scripts/testing/run-backend-coverage-batches.mjs` | Pendiente; gate global interrumpido antes del timeout de `omrJobsWorkflow` |

# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: 2026-12-02-vitest-cache-oauth
- parentSessionId: -
- status: final
- generatedAt: 2026-12-02T12:26:57.447Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Evitar fallos repetidos por cachés Vitest compartidas y prevenir regresiones del OAuth Classroom Desktop sin exigir client secret.

## Objetivo
- Aislar las cachés de módulos por ejecución/lote/runner, comprobar cobertura local completa y dejar evidencia segura del flujo OAuth sin secreto.

## Alcance
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/testing/run-backend-test-batches.mjs
- pruebas de runners backend
- SPEC-158
- validación local OAuth Desktop sin secreto

## Restricciones
- No modificar ni mostrar credenciales Google.
- No importar ni escribir calificaciones.
- No elevar timeouts ni retirar pruebas.
- Preservar reportes QA preexistentes y spa.traineddata.

## Acciones
- [ok] tdd: La regresión de rutas únicas por ejecución falló primero; tras generar UUID por plan y aislar namespace/lote, las pruebas focales pasaron 29/29. (2026-12-02T12:26:57.447Z)
- [ok] validation: La cobertura local completa backend, portal y frontend terminó exit 0 antes de incorporar el UUID de ejecución; omrJobsWorkflow pasó 17 casos en 1812 s. (2026-12-02T12:26:57.447Z)
- [ok] validation: Con el ID automático, tres procesos Vitest concurrentes usaron rutas generadas distintas y cada uno aprobó 16/16 casos, exit 0. (2026-12-02T12:26:57.447Z)
- [ok] validation: Las pruebas focales de OAuth Desktop sin secret y servicio Classroom pasaron 23/23; no se hizo ninguna llamada externa. (2026-12-02T12:26:57.447Z)
- [ok] gate: Version check, SDD, trazabilidad, handoff, políticas, contratos, doctor OAuth y enforcement TDD pasaron. (2026-12-02T12:26:57.447Z)
- [falla] gate: Lint global no completó porque el node_modules compartido carece de eslint-plugin-react; typecheck root falló al generar Prisma en otro worktree. TSC directo pasó en backend, frontend y portal. (2026-12-02T12:26:57.447Z)

## Archivos leidos
- Sin lecturas registradas.

## Archivos cambiados
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
- reports/qa/latest/clean-architecture.json
- reports/qa/latest/dataset-prodlike.json
- reports/qa/latest/e2e-docente-alumno.json
- reports/qa/latest/evaluaciones-e2e.json
- reports/qa/latest/evaluaciones-policy.json
- reports/qa/latest/global-grade.json
- reports/qa/latest/manifest.json
- reports/qa/latest/pdf-print.json
- reports/qa/latest/ux-visual.json
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/testing/run-backend-test-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- scripts/tests/backend-test-batches.test.mjs
- apps/backend/spa.traineddata

## Validacion ejecutada
- lint: `npm run lint` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- typecheck: `npm run typecheck` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- test_frontend_ci: `npm run test:frontend:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- test_coverage_ci: `npm run test:coverage:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- test_tdd_enforcement_ci: `npm run test:tdd:enforcement:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- test_backend_ci: `npm run test:backend:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- test_portal_ci: `npm run test:portal:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- perf_check: `npm run perf:check` -> omitido (exitCode=-, duracionMs=0)
  resultado: omitido por perfil quick
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=4855)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (1.7779ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (557.0307ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (504.6007ms) | ... | npm notice run evaluapro@1.2.32 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1378)
  resultado: [docs] ok | npm notice run evaluapro@1.2.32 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Crear una ruta de caché por ejecución, tipo de runner y lote mediante UUID; no reutilizar caché mutable entre corridas simultáneas.
- No cambiar credenciales OAuth: el flujo Desktop probado acepta la ausencia de client secret y el doctor lo trata como opcional.
- No elevar la versión ni instalar/publicar la candidata hasta completar CI del SHA y validación real Classroom requerida.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- Falta CI para el SHA que incluye el cambio final de caché.
- La validación real Classroom no está disponible en esta sesión.
- Lint global y generación Prisma/typecheck root siguen limitados por dependencias y node_modules compartidos.

## Estado del arbol
```txt
M docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
 M reports/qa/latest/clean-architecture.json
 M reports/qa/latest/dataset-prodlike.json
 M reports/qa/latest/e2e-docente-alumno.json
 M reports/qa/latest/evaluaciones-e2e.json
 M reports/qa/latest/evaluaciones-policy.json
 M reports/qa/latest/global-grade.json
 M reports/qa/latest/manifest.json
 M reports/qa/latest/pdf-print.json
 M reports/qa/latest/ux-visual.json
 M scripts/testing/run-backend-coverage-batches.mjs
 M scripts/testing/run-backend-test-batches.mjs
 M scripts/tests/backend-coverage-batches.test.mjs
 M scripts/tests/backend-test-batches.test.mjs
?? apps/backend/spa.traineddata
```

## Siguiente paso recomendado
- Validar el SHA comprometido en CI, resolver lint/typecheck en un entorno de dependencias aislado y completar el gate de release con evidencia Classroom permitida antes de publicar o actualizar la instalación.

## Artefactos generados
- docs/handoff/sesiones/2026-12-02/2026-12-02-vitest-cache-oauth.json
- docs/handoff/sesiones/2026-12-02/2026-12-02-vitest-cache-oauth.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

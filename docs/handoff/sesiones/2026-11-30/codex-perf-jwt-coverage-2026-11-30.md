# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: codex-perf-jwt-coverage-2026-11-30
- parentSessionId: -
- status: final
- generatedAt: 2026-11-30T14:16:50.625Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Aislar los gates locales de rendimiento del JWT productivo, confirmar si el perfil business corresponde a Docente y mejorar el progreso visible de cobertura OMR.

## Objetivo
- Evitar falsos bloqueos por JWT ausente en procesos de prueba, conservar únicamente benchmarks del alcance Docente y hacer observable el avance de omrJobsWorkflow sin reducir pruebas ni relajar timeouts.

## Alcance
- Collectors locales de rendimiento de backend y portal
- Perfil autenticado de rendimiento Docente
- Runner y reporter de cobertura para omrJobsWorkflow
- Trazabilidad SDD y estado de releases

## Restricciones
- No leer, copiar, inventar ni exponer secretos de producción
- No cambiar el control JWT de producción ni incrementar la versión del producto
- Preservar .tmp/, spa.traineddata y el artefacto de calificaciones fuera del alcance
- No publicar mientras Classroom y los gates de instalador estable sigan bloqueados

## Acciones
- [ok] diagnóstico: El runtime instalado tenía JWT no vacío; el fallo ocurría porque collectors lanzados desde el checkout cargaban configuración de producción sin el entorno del launcher. (2026-11-30T14:16:50.625Z)
- [ok] implementación: Se aisló NODE_ENV/flavor de prueba y DBs temporales, se eliminó el JWT estático del perfil business y se sustituyó prisma db push por DDL temporal no destructivo. (2026-11-30T14:16:50.625Z)
- [ok] decisión de alcance: Se conservó perf:check:business porque mide rutas autenticadas del mismo producto Docente y está declarado en el pipeline; no es un módulo Business separado. (2026-11-30T14:16:50.625Z)
- [ok] TDD: El test del reporter falló antes del cambio (3/4); pasó después (4/4), exigiendo verbose, blob, exclusividad y el mismo timeout. (2026-11-30T14:16:50.625Z)
- [ok] validación: Cobertura local final exit 0: 77/77 lotes backend y merge; portal 11/11 archivos y 32/32 pruebas; cobertura mínima frontend. Los dos gates perf también pasaron. (2026-11-30T14:16:50.625Z)

## Archivos leidos
- AGENTS.md
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/POLITICA_SDD.md
- scripts/perf-collect.ts
- scripts/perf-collect-business.ts
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- ci/pipeline.matrix.json
- ci/pipeline.contract.md

## Archivos cambiados
- docs/AUTO_ENV.md
- docs/RELEASE_STATUS.md
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
- docs/specs/SPEC-162_aislamiento_performance_jwt.spec.md
- package.json
- scripts/perf-collect-business.ts
- scripts/perf-collect.ts
- scripts/perf-test-env.ts
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- scripts/tests/perf-business-config.contract.test.mjs
- scripts/tests/perf-contract.test.mjs
- scripts/tests/perf-test-env.test.ts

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=4058)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (1.7716ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (542.7956ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (520.7986ms) | ... | npm notice run evaluapro@1.2.32 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1498)
  resultado: [docs] ok | npm notice run evaluapro@1.2.32 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Conservar el perfil business bajo rendimiento Docente: cubre autenticación y rutas docentes necesarias que el perfil base no mide.
- Mantener la candidata 1.2.32 sin incremento por este cambio de tooling.
- No ejecutar el perfil completo de backend y portal por segunda vez: la cobertura integral ya ejecutó sus suites y pasó.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- La release estable sigue No-Go: la sesión Classroom respondió 401 y faltan artefacto firmado y E2E aislada de instalación/actualización.
- La corrida de cobertura en progreso utilizó el reporter anterior; el reporter verbose queda validado por contrato y aplica a las siguientes corridas.

## Estado del arbol
```txt
M docs/AUTO_ENV.md
 M docs/RELEASE_STATUS.md
 M docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
 M package.json
 M reports/qa/latest/global-grade.json
 M scripts/perf-collect-business.ts
 M scripts/perf-collect.ts
 M scripts/testing/run-backend-coverage-batches.mjs
 M scripts/tests/backend-coverage-batches.test.mjs
 M scripts/tests/perf-business-config.contract.test.mjs
 M scripts/tests/perf-contract.test.mjs
?? .tmp/
?? apps/backend/spa.traineddata
?? docs/specs/SPEC-162_aislamiento_performance_jwt.spec.md
?? scripts/perf-test-env.ts
?? scripts/tests/perf-test-env.test.ts
```

## Siguiente paso recomendado
- Continuar la promoción estable solo después de obtener evidencia autorizada de Classroom y completar los gates de instalador firmado y actualización aislada; conservar la versión 1.2.32.

## Artefactos generados
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.json
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

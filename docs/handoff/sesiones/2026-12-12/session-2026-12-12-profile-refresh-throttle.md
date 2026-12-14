# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: session-2026-12-12-profile-refresh-throttle
- parentSessionId: -
- status: draft
- generatedAt: 2026-12-12T07:32:44.769Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Pendiente de completar por el agente.

## Objetivo
- Pendiente de completar por el agente.

## Alcance
- Sin alcance declarado.

## Restricciones
- Sin restricciones declaradas.

## Acciones
- [omitido] validation: Ejecucion de lint (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de typecheck (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de test_frontend_ci (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de test_coverage_ci (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de test_tdd_enforcement_ci (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de test_backend_ci (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de test_portal_ci (2026-12-12T07:32:44.769Z)
- [omitido] validation: Ejecucion de perf_check (2026-12-12T07:32:44.769Z)
- [ok] validation: Ejecucion de pipeline_contract_check (2026-12-12T07:32:44.769Z)
- [falla] validation: Ejecucion de docs_check (2026-12-12T07:32:44.769Z)

## Archivos leidos
- Sin lecturas registradas.

## Archivos cambiados
- apps/backend/src/index.ts
- apps/frontend/src/apps/app_docente/hooks/useSesionDocente.ts
- docs/specs/SPEC-183_eficiencia_solicitudes_api.spec.md
- docs/specs/docente_release_smoke_runtime.spec.md
- apps/backend/spa.traineddata
- apps/backend/src/arranqueMantenimiento.ts
- apps/backend/tests/arranqueMantenimiento.test.ts
- apps/frontend/tests/useSesionDocente.requests.test.tsx
- docs/handoff/sesiones/2026-12-08/local-gui-journey-2026-12-08.json
- docs/handoff/sesiones/2026-12-08/local-gui-journey-2026-12-08.md
- docs/handoff/sesiones/2026-12-12/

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=2618)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (3.8545ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (420.2929ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (345.5068ms) | ... | npm notice run evaluapro@1.2.34 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> falla (exitCode=1, duracionMs=1183)
  resultado: npm notice run evaluapro@1.2.34 docs:check | npm notice run node scripts/docs.mjs --check | [docs] desactualizado: docs/AUTO_ENV.md | [docs] corre: npm run docs:generate

## Decisiones
- Sin decisiones registradas.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- Sin riesgos abiertos.

## Estado del arbol
```txt
M apps/backend/src/index.ts
 M apps/frontend/src/apps/app_docente/hooks/useSesionDocente.ts
 M docs/specs/SPEC-183_eficiencia_solicitudes_api.spec.md
 M docs/specs/docente_release_smoke_runtime.spec.md
?? apps/backend/spa.traineddata
?? apps/backend/src/arranqueMantenimiento.ts
?? apps/backend/tests/arranqueMantenimiento.test.ts
?? apps/frontend/tests/useSesionDocente.requests.test.tsx
?? docs/handoff/sesiones/2026-12-08/local-gui-journey-2026-12-08.json
?? docs/handoff/sesiones/2026-12-08/local-gui-journey-2026-12-08.md
?? docs/handoff/sesiones/2026-12-12/
```

## Siguiente paso recomendado
- Pendiente de completar por el agente.

## Artefactos generados
- docs/handoff/sesiones/2026-12-12/session-2026-12-12-profile-refresh-throttle.json
- docs/handoff/sesiones/2026-12-12/session-2026-12-12-profile-refresh-throttle.md

## Completitud semantica
- isComplete: false
- request.summary
- objective
- scope
- decisions
- risks
- nextStep

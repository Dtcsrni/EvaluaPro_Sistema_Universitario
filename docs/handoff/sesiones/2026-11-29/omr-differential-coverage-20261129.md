# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: omr-differential-coverage-20261129
- parentSessionId: -
- status: final
- generatedAt: 2026-11-29T16:34:35.103Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: unknown
- channel: desktop

## Solicitud
- Continuar el hardening de autocalificación OMR y resolver el timeout de cobertura diferencial.

## Objetivo
- Reducir la selección de cobertura diferencial a las pruebas relevantes de la política OMR sin debilitar pruebas ni afirmar completitud global.

## Alcance
- Perfil de cobertura diferencial del lector OMR
- Prueba del plan de cobertura y SPEC-142
- Cobertura de las cuatro suites OMR vinculadas a TV4

## Restricciones
- No eliminar pruebas ni relajar umbrales funcionales.
- No sustituir la cobertura global por la diferencial.
- Conservar solo pruebas de la plantilla TV4 canónica vigente.

## Acciones
- [ok] diagnosis: `--changed=HEAD^` expandía la política y su huella a 87 archivos y agotó 480 s; el log no mostró fallos de aserción. (2026-11-29T16:34:35.103Z)
- [ok] implementation: Agregado perfil diferencial específico para política OMR y huella generada; conserva cuatro suites relevantes y limita archivos incluidos en cobertura. (2026-11-29T16:34:35.103Z)
- [ok] validation: Runner 3/3; cobertura diferencial 4 archivos/78 pruebas en 415 s; política: 76.8 % líneas, 72.51 % sentencias, 56.73 % ramas; SDD, política y TDD enforcement aprobaron. (2026-11-29T16:34:35.103Z)

## Archivos leidos
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- docs/specs/SPEC-142_calificacion_automatica_ingestas_omr.spec.md
- apps/backend/.vitest-reports/backend-coverage-batches-run-10436-1795969523732/run-summary.json

## Archivos cambiados
- docs/specs/SPEC-142_calificacion_automatica_ingestas_omr.spec.md
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- .tmp/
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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=4738)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (2.8135ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (691.0691ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (621.9067ms) | ... | npm notice run evaluapro@1.2.30 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1828)
  resultado: [docs] ok | npm notice run evaluapro@1.2.30 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- La expansión `--changed` no se usa para esta política porque selecciona demasiadas pruebas.
- El perfil mantiene todas las pruebas OMR focales y no reemplaza el gate global.
- El corpus sintético TV4 no se presenta como piloto real.

## Supuestos
- La referencia HEAD^ identifica el commit f836855d que contiene la política y el fingerprint previamente validados.

## Riesgos abiertos
- La suite global de cobertura sigue pendiente.
- No se ejecutó piloto con hojas reales ni autocalificación de un lote real en este turno.

## Estado del arbol
```txt
M docs/specs/SPEC-142_calificacion_automatica_ingestas_omr.spec.md
 M scripts/testing/run-backend-coverage-batches.mjs
 M scripts/tests/backend-coverage-batches.test.mjs
?? .tmp/
?? apps/backend/spa.traineddata
```

## Siguiente paso recomendado
- Ejecutar el lote integral omrJobsWorkflow con cobertura dentro de su límite de 35 minutos y completar después la suite global si hay progreso; luego revisar y publicar selectivamente este ajuste de runner.

## Artefactos generados
- docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.json
- docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

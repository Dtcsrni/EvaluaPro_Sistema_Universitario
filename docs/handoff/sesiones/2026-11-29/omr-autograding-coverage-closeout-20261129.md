# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: omr-autograding-coverage-closeout-20261129
- parentSessionId: -
- status: final
- generatedAt: 2026-11-29T19:03:29.005Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: unknown
- channel: desktop

## Solicitud
- Corregir la expectativa de ambigüedad OMR y reforzar cobertura para evitar regresiones de autocalificación.

## Objetivo
- Mantener la autocalificación OMR cerrada ante evidencia ambigua extrema y demostrar que la política vigente supera las pruebas focales y globales.

## Alcance
- Expectativa de integración de la política OMR
- Perfil de cobertura diferencial OMR
- Cobertura backend, portal y frontend

## Restricciones
- No debilitar la regla de hard-stop ni eliminar casos de prueba.
- No escribir calificaciones ni habilitar el gate de autocalificación real.
- Preservar el dataset real y los artefactos locales preexistentes.

## Acciones
- [ok] diagnosis: La cobertura global detectó una prueba LISC antigua que permitía autocalificar con ratioAmbiguas 0.9, contrario al contrato vigente; corregir la expectativa conserva la regla fail-closed. (2026-11-29T19:03:29.005Z)
- [ok] implementation: Se agregó la integración LISC al perfil diferencial y una aserción que exige hard-stop para ambigüedad global extrema. (2026-11-29T19:03:29.005Z)
- [ok] validation: Cobertura diferencial 5 archivos/86 pruebas, cobertura global 77 lotes backend sin fallos, portal 32/32, frontend coverage exit 0; omrJobsWorkflow 17/17 en ambos perfiles de cobertura y sin cobertura. (2026-11-29T19:03:29.005Z)
- [ok] validation: Prueba focal sin cobertura de política, integración LISC y calificación local: 67/67; ci:policy:audit pasó. (2026-11-29T19:03:29.005Z)
- [ok] validation: Lint, typecheck, TDD enforcement, auditoría de políticas, pipeline/documentación y perf:check aprobaron; perf verificó cuatro presupuestos. (2026-11-29T19:03:29.005Z)
- [omitido] validation: El dataset de piloto real no contiene capturas ni verdad terreno y referencia fuentes fuera del repositorio; la validación real queda bloqueada por falta de evidencia. (2026-11-29T19:03:29.005Z)

## Archivos leidos
- AGENTS.md
- .agents/skills/evaluapro-exam-grading/SKILL.md
- omr_samples_tv4_pilot_real/README.md
- omr_samples_tv4_pilot_real/manifest.json
- omr_samples_tv4_pilot_real/source/latest-real-corpus.json

## Archivos cambiados
- apps/backend/tests/integracion/evaluaciones.modulo.test.ts
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- docs/specs/SPEC-142_calificacion_automatica_ingestas_omr.spec.md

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=4309)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (2.0174ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (599.0996ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (573.1085ms) | ... | npm notice run evaluapro@1.2.30 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1735)
  resultado: [docs] ok | npm notice run evaluapro@1.2.30 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Mantener hard-stop cuando ratioAmbiguas >= 0.85 aun con confianza y calidad altas.
- Usar el perfil diferencial para iteración rápida y exigir que la cobertura global siga pasando por separado.
- No tratar el replay sintético como evidencia de piloto real ni activar autocalificación general.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- La exactitud de extremo a extremo con escaneos reales no puede confirmarse hasta importar capturas fuente y verdad terreno revisada independientemente.
- No se habilitó ni se probó escritura de calificaciones reales en este cierre.

## Estado del arbol
```txt
M apps/backend/tests/integracion/evaluaciones.modulo.test.ts
 M docs/specs/SPEC-142_calificacion_automatica_ingestas_omr.spec.md
 M scripts/testing/run-backend-coverage-batches.mjs
 M scripts/tests/backend-coverage-batches.test.mjs
?? .tmp/
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-11-29/omr-autograding-coverage-closeout-20261129.json
?? docs/handoff/sesiones/2026-11-29/omr-autograding-coverage-closeout-20261129.md
?? docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.json
?? docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.md
```

## Siguiente paso recomendado
- Incorporar los PDF fuente del lote TV4 y verdad terreno adjudicada independientemente; entonces ejecutar el validador de piloto con el corte de 149 exámenes independientes y cero discordancias requerido para una decisión productiva.

## Artefactos generados
- docs/handoff/sesiones/2026-11-29/omr-autograding-coverage-closeout-20261129.json
- docs/handoff/sesiones/2026-11-29/omr-autograding-coverage-closeout-20261129.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

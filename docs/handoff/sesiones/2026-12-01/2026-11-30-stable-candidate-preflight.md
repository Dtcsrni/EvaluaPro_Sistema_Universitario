# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: 2026-11-30-stable-candidate-preflight
- parentSessionId: -
- status: final
- generatedAt: 2026-12-01T02:14:25.431Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: codex-desktop

## Solicitud
- Corregir contrato PowerShell/Linux y revalidar candidato local 1.2.32

## Objetivo
- Integrar cambios, pasar gates, publicar release estable e instalar la versión completa en local

## Alcance
- Contrato Installer Hub y CI
- Estado de versión local
- Preflight Classroom de solo lectura

## Restricciones
- No leer ni imprimir secretos o tokens
- No consultar notas ni ejecutar escrituras académicas
- No tocar .tmp, spa.traineddata ni reporte QA

## Acciones
- [omitido] validation: Ejecucion de lint (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de typecheck (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de test_frontend_ci (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de test_coverage_ci (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de test_tdd_enforcement_ci (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de test_backend_ci (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de test_portal_ci (2026-12-01T02:14:25.431Z)
- [omitido] validation: Ejecucion de perf_check (2026-12-01T02:14:25.431Z)
- [ok] validation: Ejecucion de pipeline_contract_check (2026-12-01T02:14:25.431Z)
- [ok] validation: Ejecucion de docs_check (2026-12-01T02:14:25.431Z)

## Archivos leidos
- docs/RELEASE_STATUS.md
- docs/RUNBOOK_OPERACION.md
- scripts/api/openapi.json
- scripts/api/CRUD_CATALOG.md
- scripts/api/evaluapro-client.mjs
- docs/specs/ci_cd_integrity.spec.md
- scripts/tests/installer-hub-contract.test.mjs
- scripts/tests/ci-workflow-contract.test.mjs
- .github/workflows/ci.yml
- .github/workflows/ci-installer-windows.yml

## Archivos cambiados
- docs/specs/ci_cd_integrity.spec.md
- scripts/tests/ci-workflow-contract.test.mjs
- scripts/tests/installer-hub-contract.test.mjs
- docs/RELEASE_STATUS.md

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=5424)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (1.3019ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (574.1712ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (527.1333ms) | ... | npm notice run evaluapro@1.2.32 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1561)
  resultado: [docs] ok | npm notice run evaluapro@1.2.32 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Omitir en Ubuntu solo el test PowerShell/.NET de snapshot; conservarlo activo en Windows
- Mantener 1.2.32 sin incremento SemVer
- No publicar mientras gates y Classroom live sigan pendientes

## Supuestos
- El usuario ya autorizó los diez scopes locales; la sesión API actual sigue siendo propiedad del mismo docente

## Riesgos abiertos
- Classroom no tiene vínculo Google configurado
- CI y firma/E2E del instalador todavía no finalizan
- La instalación 1.2.31 no se ha actualizado a la candidata 1.2.32

## Estado del arbol
```txt
Solo permanecen artefactos locales preexistentes, preservados y fuera del commit.
```

## Siguiente paso recomendado
- Esperar CI del SHA final; pedir al docente completar la vinculación Google autorizada; después ejecutar gate estable, publicar, instalar y verificar app/API/Hub y preservación de datos

## Artefactos generados
- docs/handoff/sesiones/2026-12-01/2026-11-30-stable-candidate-preflight.json
- docs/handoff/sesiones/2026-12-01/2026-11-30-stable-candidate-preflight.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

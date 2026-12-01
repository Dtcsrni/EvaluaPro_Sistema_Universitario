# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: version-policy-20261130
- parentSessionId: -
- status: final
- generatedAt: 2026-11-30T12:20:18.558Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Reservar incrementos SemVer para hitos significativos y exigir gates verdes antes de promover.

## Objetivo
- Exigir intención SemVer y registrar cada decisión; impedir promover una candidata con gates pendientes.

## Alcance
- scripts/version-management.mjs
- scripts/tests/version-management.test.mjs
- docs/release/version-history.json
- políticas SDD/TDD y documentación de release

## Restricciones
- Conservar candidata 1.2.32 sin elevarla para estas correcciones.
- No publicar ni modificar la instalación local.
- Preservar .tmp/ y apps/backend/spa.traineddata.

## Acciones
- [ok] tdd: Rojo: pruebas reprodujeron aceptación sin intención, clasificación e historial. Verde: 5/5 pruebas version-management. (2026-11-30T12:20:18.558Z)
- [ok] implementation: version:set exige impacto, spec vigente y justificación; registra la decisión atómicamente y version:check detecta deriva. (2026-11-30T12:20:18.558Z)
- [ok] validation: Gates locales focales, lint, typecheck, TDD enforcement, docs y gobernanza ejecutados; ver commands. (2026-11-30T12:20:18.558Z)

## Archivos leidos
- docs/VERSIONADO.md
- docs/RELEASE_GATE_STABLE.md
- docs/POLITICA_SDD.md
- docs/POLITICA_TDD.md
- scripts/version-management.mjs

## Archivos cambiados
- CHANGELOG.md
- docs/POLITICA_SDD.md
- docs/POLITICA_TDD.md
- docs/PRUEBAS.md
- docs/RELEASE_STATUS.md
- docs/TAGGING_POLICY.md
- docs/VERSIONADO.md
- docs/specs/SPEC-160_version_unica_release.spec.md
- scripts/tests/version-management.test.mjs
- scripts/version-management.mjs
- .tmp/
- apps/backend/spa.traineddata
- docs/handoff/sesiones/2026-11-30/version-policy-20261130.json
- docs/handoff/sesiones/2026-11-30/version-policy-20261130.md
- docs/release/version-history.json
- docs/specs/SPEC-161_versiones_por_hitos_significativos.spec.md

## Validacion ejecutada
- version_check: `npm run version:check` -> ok (exitCode=0, duracionMs=2958)
  resultado: Exit code 0.
- ci_policy_audit: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=20038)
  resultado: Exit code 0.
- lint: `npm run lint` -> ok (exitCode=0, duracionMs=33408)
  resultado: Exit code 0.
- typecheck: `npm run typecheck` -> ok (exitCode=0, duracionMs=11724)
  resultado: Exit code 0.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=2067)
  resultado: Exit code 0.
- stable_promotion_tests: `node --test scripts/tests/release-stable-promotion.test.mjs` -> ok (exitCode=0, duracionMs=3789)
  resultado: Exit code 0.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=2291)
  resultado: Exit code 0.

## Decisiones
- No incrementar por commit, documentación, refactor o prueba aislados; agrupar cambios por hito de producto.
- Corregir la candidata no publicada 1.2.32 sin elevar versión.
- Promover solo con todos los gates requeridos verdes para el SHA exacto.

## Supuestos
- El gate estable existente bloquea la publicación cuando falte cualquier evidencia o workflow requerido.

## Riesgos abiertos
- 1.2.32 sigue No-Go: perf:check sin JWT_SECRETO; Classroom 401; CI/Installer Windows, firma e instalación E2E pendientes.

## Estado del arbol
```txt
M CHANGELOG.md
 M docs/POLITICA_SDD.md
 M docs/POLITICA_TDD.md
 M docs/PRUEBAS.md
 M docs/RELEASE_STATUS.md
 M docs/TAGGING_POLICY.md
 M docs/VERSIONADO.md
 M docs/specs/SPEC-160_version_unica_release.spec.md
 M scripts/tests/version-management.test.mjs
 M scripts/version-management.mjs
?? .tmp/
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-11-30/version-policy-20261130.json
?? docs/handoff/sesiones/2026-11-30/version-policy-20261130.md
?? docs/release/version-history.json
?? docs/specs/SPEC-161_versiones_por_hitos_significativos.spec.md
```

## Siguiente paso recomendado
- Cerrar bloqueos del candidato 1.2.32; revalidar gates del SHA final sin incrementar versión para arreglos del mismo alcance.

## Artefactos generados
- docs/handoff/sesiones/2026-11-30/version-policy-20261130.json
- docs/handoff/sesiones/2026-11-30/version-policy-20261130.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

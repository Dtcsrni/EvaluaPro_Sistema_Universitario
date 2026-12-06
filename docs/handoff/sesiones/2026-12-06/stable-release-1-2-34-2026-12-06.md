# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: stable-release-1-2-34-2026-12-06
- parentSessionId: -
- status: final
- generatedAt: 2026-12-06T09:36:08.155Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: assistant
- channel: codex-desktop

## Solicitud
- Completar la estabilización, promoción estable y actualización local de EvaluaPro.

## Objetivo
- Preparar la versión 1.2.34 con gates locales verdes, generar el candidato firmado sobre el SHA exacto, verificar Classroom de solo lectura en la instalación local y publicar únicamente tras Go.

## Alcance
- SPEC-180 y workflows de candidato/promoción
- versión canónica 1.2.34
- pruebas locales modulares y TDD/SDD
- preflight del runtime instalado y estado de release

## Restricciones
- No usar Computer Use ni modificar notas o Classroom.
- No publicar ni instalar un candidato sin artefacto firmado y SHA verificados.
- No repetir la cobertura global que ya pasó para el código base sin cambios funcionales.
- Preservar el checkout de trabajo original y sus artefactos ajenos.

## Acciones
- [ok] implementation: Añadido selector fail-closed para enlazar evidencia versionada con un único build Installer Windows exitoso y artefacto vigente. (2026-12-06T09:28:18.228Z)
- [ok] version: Alineadas las proyecciones a 1.2.34 con version:set y SPEC-179 aprobada. (2026-12-06T09:28:18.228Z)
- [ok] validation: Pruebas de workflow 265/283 sin fallos; ci:policy:audit, lint, typecheck, TDD/SDD, versionado, pipeline y documentación en verde. (2026-12-06T09:28:18.228Z)
- [pending] runtime: API, UI y broker locales no respondieron y no tenían listeners; falta instalar y verificar el artefacto exacto. (2026-12-06T09:28:18.228Z)

## Archivos leidos
- .github/workflows/ci-installer-windows.yml
- .github/workflows/release-stable-gate.yml
- docs/RELEASE_GATE_STABLE.md
- docs/VERSIONADO.md
- docs/RELEASE_STATUS.md
- docs/POLITICA_SDD.md
- scripts/release/resolve-stable-evidence-candidate.mjs
- scripts/api/evaluapro-client.mjs

## Archivos cambiados
- github/workflows/ci-installer-windows.yml
- .github/workflows/release-stable-gate.yml
- apps/backend/package-lock.json
- apps/backend/package.json
- apps/frontend/package-lock.json
- apps/frontend/package.json
- apps/portal_alumno_cloud/package-lock.json
- apps/portal_alumno_cloud/package.json
- config/app-version.json
- config/hub-version.json
- docs/RELEASE_GATE_STABLE.md
- docs/RELEASE_STATUS.md
- docs/contracts/module-contracts.v2.json
- docs/release/version-history.json
- package-lock.json
- package.json
- scripts/api/openapi.json
- scripts/tests/ci-workflow-contract.test.mjs
- scripts/tests/installer-hub-contract.test.mjs
- scripts/tests/installer-hub-lifecycle-contract.test.mjs
- scripts/tests/installer-upgrade-e2e-contract.test.mjs
- docs/handoff/sesiones/2026-12-06/
- docs/specs/SPEC-180_publicacion_estable_por_evidencia.spec.md
- scripts/release/resolve-stable-evidence-candidate.mjs
- scripts/tests/release-stable-evidence-candidate.test.mjs

## Validacion ejecutada
- workflow_contracts: `node --test scripts/tests/release-stable-evidence-candidate.test.mjs scripts/tests/ci-workflow-contract.test.mjs scripts/tests/installer-hub-contract.test.mjs scripts/tests/installer-hub-lifecycle-contract.test.mjs scripts/tests/installer-upgrade-e2e-contract.test.mjs` -> ok (exitCode=0, duracionMs=27791)
  resultado: 265 pasaron, 18 omitidas intencionales, 0 fallos.
- lint_initial: `npm run lint` -> falla (exitCode=1, duracionMs=0)
  resultado: El node_modules enlazado del worktree no contenía eslint-plugin-react; se resolvió con junctions temporales a paquetes ya instalados.
- lint: `npm run lint` -> ok (exitCode=0, duracionMs=20000)
  resultado: Lint de backend, frontend y portal pasó usando dos junctions temporales para dependencias faltantes.
- typecheck: `npm run typecheck` -> ok (exitCode=0, duracionMs=14000)
  resultado: Typecheck de todos los workspaces pasó.
- pipeline_contract: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=5107)
  resultado: 94 pruebas de contrato pasaron; pipeline contract OK.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=2116)
  resultado: 8 pruebas y registro de exclusiones de cobertura pasaron.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1543)
  resultado: docs:check OK.
- sdd_initial: `npm run sdd:audit` -> falla (exitCode=1, duracionMs=1000)
  resultado: La primera pasada detectó encabezados requeridos faltantes en SPEC-180; se corrigieron.
- sdd_audit: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=954)
  resultado: Todas las especificaciones cumplen la política SDD.
- local_runtime_readiness: `GET /api/salud/live, GET /, GET /api/status y listeners 4000/4173/4519` -> ok (exitCode=0, duracionMs=3700)
  resultado: Las tres solicitudes fallaron por servicios no disponibles; no había listeners en esos puertos.
- ci_policy_audit: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=10726)
  resultado: Política local completa OK, incluida version/release, pipeline, seguridad, SDD, trazabilidad, handoff y Caveman.
- sdd_audit_final: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=1006)
  resultado: Todas las especificaciones, incluida SPEC-180, pasaron la auditoría.
- tdd_enforcement_final: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=1987)
  resultado: 8/8 pruebas y registro de exclusiones pasaron.

## Decisiones
- Mantener la promoción fail-closed: evidencia real debe apuntar al SHA y al artefacto del build firmado exacto.
- La versión 1.2.34 es un incremento patch significativo requerido para actualizar MSI 1.2.33 con la corrección SPEC-179.
- No publicar hasta ejecutar Installer Windows, E2E real de Classroom de solo lectura, QA y rollback sobre el candidato exacto.

## Supuestos
- La versión local 1.2.33 se observó en la captura; el runtime está detenido al momento del preflight.

## Riesgos abiertos
- No se ha empujado ni ejecutado el workflow en GitHub.
- Aún no existe instalador firmado verificable para 1.2.34.
- La conexión Classroom y evidencia real ligada al candidato están pendientes.
- No hay listener local para instalar y comprobar la versión candidata.

## Estado del arbol
```txt
M .github/workflows/ci-installer-windows.yml
 M .github/workflows/release-stable-gate.yml
 M apps/backend/package-lock.json
 M apps/backend/package.json
 M apps/frontend/package-lock.json
 M apps/frontend/package.json
 M apps/portal_alumno_cloud/package-lock.json
 M apps/portal_alumno_cloud/package.json
 M config/app-version.json
 M config/hub-version.json
 M docs/RELEASE_GATE_STABLE.md
 M docs/RELEASE_STATUS.md
 M docs/contracts/module-contracts.v2.json
 M docs/release/version-history.json
 M package-lock.json
 M package.json
 M scripts/api/openapi.json
 M scripts/tests/ci-workflow-contract.test.mjs
 M scripts/tests/installer-hub-contract.test.mjs
 M scripts/tests/installer-hub-lifecycle-contract.test.mjs
 M scripts/tests/installer-upgrade-e2e-contract.test.mjs
?? docs/specs/SPEC-180_publicacion_estable_por_evidencia.spec.md
?? scripts/release/resolve-stable-evidence-candidate.mjs
?? scripts/tests/release-stable-evidence-candidate.test.mjs
```

## Siguiente paso recomendado
- Completar traceability/handoff y diff check, crear commit y PR, esperar gates GitHub; luego instalar el artefacto exacto, validar Classroom de lectura en Mercadotecnia, generar evidencia y promover solo si Stable Gate termina en Go.

## Artefactos generados
- docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.json
- docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: stable-release-1-2-34-2026-12-06
- parentSessionId: -
- status: final
- generatedAt: 2026-12-06T10:04:40.251Z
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
- [ok] correction: El contrato PR detectó que la traza nueva no estaba en la allowlist; se añadieron las dos rutas exactas y la prueba focal pasó. (2026-12-06T09:42:04.821Z)
- [ok] diagnostic: Reproducido el fallo CI: huella embebida b0f518b2 no coincide con el hash actual cd0ec0ee después del bump de versión. (2026-12-06T10:01:34.432Z)
- [ok] correction: Regenerado evaluatorCodeFingerprint.ts con el generador oficial; fingerprint check y política OMR pasan. (2026-12-06T10:01:34.432Z)
- [ok] implementation: version:set y version:sync regeneran la huella OMR; version:check la valida. Se añadió prueba TDD de CLI. (2026-12-06T10:01:34.432Z)
- [ok] validation: La auditoría local de políticas quedó verde; el compilador TypeScript directo del portal también pasó. El comando root typecheck conserva el fallo EPERM de Prisma generate. (2026-12-06T10:03:41.413Z)

## Archivos leidos
- .github/workflows/ci-installer-windows.yml
- .github/workflows/release-stable-gate.yml
- docs/RELEASE_GATE_STABLE.md
- docs/VERSIONADO.md
- docs/RELEASE_STATUS.md
- docs/POLITICA_SDD.md
- scripts/release/resolve-stable-evidence-candidate.mjs
- scripts/api/evaluapro-client.mjs
- scripts/version-management.mjs
- scripts/tests/version-management.test.mjs
- apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts
- apps/backend/scripts/omr-evaluator-code-hash.mjs
- docs/specs/SPEC-164_cross_spawn_critical_advisory.spec.md
- docs/specs/SPEC-180_publicacion_estable_por_evidencia.spec.md

## Archivos cambiados
- apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts
- docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.json
- docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.md
- docs/specs/SPEC-180_publicacion_estable_por_evidencia.spec.md
- package.json
- scripts/tests/version-management.test.mjs
- scripts/version-management.mjs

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
- pr_control_allowlist: `node --test --test-name-pattern="la deriva posterior al candidato|un bump de versión en main" scripts/tests/ci-workflow-contract.test.mjs scripts/tests/release-stable-evidence-candidate.test.mjs` -> ok (exitCode=0, duracionMs=269)
  resultado: 2 pruebas focales pasaron; diff --check limpio.
- version_cli_red: `node --test --test-name-pattern=el-CLI-de-version-regenera scripts/tests/version-management.test.mjs` -> falla (exitCode=1, duracionMs=1000)
  resultado: Fallo esperado TDD: la regresion reprodujo que el CLI no generaba evaluatorCodeFingerprint.ts.
- version_omr_policy: `npm run test:version:policy && npm run test:omr:version-policy` -> ok (exitCode=0, duracionMs=8500)
  resultado: version:check con huella vigente; version management 10/10 y política OMR 9/9.
- release_policy_after_fix: `npm run test:release:policy` -> ok (exitCode=0, duracionMs=11000)
  resultado: La suite local de release/promotion terminó con exit 0; 86 pruebas de promoción pasaron.
- sdd_audit_after_fix: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=5000)
  resultado: Todas las specs cumplen SDD, incluida la matriz REQ-008 de SPEC-180.
- docs_check_after_fix: `npm run docs:check` -> ok (exitCode=0, duracionMs=1500)
  resultado: docs:check OK.
- tdd_enforcement_after_fix: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=2200)
  resultado: 8 pruebas de enforcement y deuda de exclusiones de cobertura pasaron.
- pipeline_contract_sandbox: `npm run pipeline:contract:check` -> falla (exitCode=1, duracionMs=1000)
  resultado: Primer intento bajo sandbox: EPERM al crear fixtures temporales; no fue un fallo del contrato.
- pipeline_contract_retry: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=3700)
  resultado: Repetido con acceso local al tmp del worktree: 94/94 pruebas y pipeline contract OK.
- lint_sandbox: `npm run lint` -> falla (exitCode=1, duracionMs=1000)
  resultado: Primer intento: faltaba eslint-plugin-react en el node_modules enlazado del worktree.
- lint_retry: `npm run lint` -> ok (exitCode=0, duracionMs=17500)
  resultado: Lint de backend, frontend y portal pasó con junctions temporales a tres plugins ya instalados; junctions retirados tras verificar sus destinos.
- typecheck_after_fix: `npm run typecheck` -> falla (exitCode=1, duracionMs=8000)
  resultado: Backend y frontend avanzaron; portal falló al regenerar Prisma por EPERM unlink en apps/portal_alumno_cloud/src/infraestructura/baseDatos/generado/cliente/client.ts.
- regression_cli_green: `node --test --test-name-pattern=el-CLI-de-version-regenera scripts/tests/version-management.test.mjs` -> ok (exitCode=0, duracionMs=500)
  resultado: Prueba CLI pasó tras integrar regeneración automática para set y sync.
- trace_refresh: `generateHandoffReport(sessionId=stable-release-1-2-34-2026-12-06, profile=quick)` -> ok (exitCode=0, duracionMs=0)
  resultado: Traza regenerada con el esquema canónico; la verificación completa del envelope se ejecuta aparte.
- ci_policy_audit_after_fix: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=12000)
  resultado: Auditoría local integral de pipeline, toolchain, release/versionado, seguridad, SDD, trazabilidad, handoff, Caveman y SDD terminó exit 0.
- portal_typecheck_direct: `node ../../node_modules/@typescript/native/bin/tsc --noEmit --project tsconfig.json --pretty false (apps/portal_alumno_cloud)` -> ok (exitCode=0, duracionMs=900)
  resultado: Compilación TypeScript del portal pasó sin regenerar Prisma Client.
- docs_check_after_spec_update: `npm run docs:check` -> ok (exitCode=0, duracionMs=3900)
  resultado: docs:check OK después de actualizar la matriz de SPEC-180.

## Decisiones
- Mantener la promoción fail-closed: evidencia real debe apuntar al SHA y al artefacto del build firmado exacto.
- La versión 1.2.34 es un incremento patch significativo requerido para actualizar MSI 1.2.33 con la corrección SPEC-179.
- No publicar hasta ejecutar Installer Windows, E2E real de Classroom de solo lectura, QA y rollback sobre el candidato exacto.

## Supuestos
- La versión local 1.2.33 se observó en la captura; el runtime está detenido al momento del preflight.

## Riesgos abiertos
- CI remoto del PR aún debe reejecutarse sobre el SHA corregido; su fallo observado pertenece a la huella obsoleta previa.
- npm run typecheck falló solo en prisma generate del portal por EPERM unlink; backend y frontend completaron sus pasos, y el tsc directo del portal pasó.
- Release No-Go hasta contar con candidato Windows firmado, QA/rollback del SHA exacto, Classroom real de solo lectura ligada al candidato, y verificación de instalación/runtime.
- El runtime local no tenía listeners API 4000, UI 4173 ni broker 4519 en el preflight anterior.

## Estado del arbol
```txt
M apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts
 M docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.json
 M docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.md
 M docs/specs/SPEC-180_publicacion_estable_por_evidencia.spec.md
 M package.json
 M scripts/tests/version-management.test.mjs
 M scripts/version-management.mjs
```

## Siguiente paso recomendado
- Verificar diff, hacer commit y push selectivo, revisar CI del nuevo SHA; después promover a main, generar el candidato firmado, instalarlo con respaldo y completar Classroom de solo lectura antes de publicar.

## Artefactos generados
- docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.json
- docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

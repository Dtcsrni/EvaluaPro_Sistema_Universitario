# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: 2026-12-02-installer-api-helper-payload
- parentSessionId: -
- status: final
- generatedAt: 2026-12-02T17:34:32.013Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: desktop

## Solicitud
- Corregir el empaquetado del helper API local y actualizar el estado verificable de la release.

## Objetivo
- Incluir en el payload docente-local el helper de Credential Manager que el cliente API usa en Windows, protegerlo con TDD/SDD y cerrar los gates locales focales sin adelantar la release.

## Alcance
- scripts/build-msi.ps1 y filtro ZIP
- InstallerHubPayload y contrato de payload
- SPEC-169 y estado de release
- Gates locales focales

## Restricciones
- No modificar secretos, credenciales, calificaciones ni el runtime instalado.
- No completar ni fabricar la E2E de Classroom; el alcance vigente excluye POST e importaciones.
- No publicar ni instalar mientras el gate estable sea No-Go.
- Preservar cambios ajenos ya presentes en el worktree.

## Acciones
- [ok] tdd: La prueba focal reprodujo en rojo la exclusión de credential-manager.ps1; tras el ajuste pasó 1/1. (2026-12-02T17:34:30.683Z)
- [ok] validation: Contrato Installer Hub local: 204 pasaron, 13 omitidas, 0 fallidas; parseo PowerShell, version check, SDD, TDD, contrato pipeline, docs y contratos de traza pasaron. (2026-12-02T17:34:30.683Z)
- [pending] release-readiness: La instalación sigue 1.2.31; release pública 1.2.29; candidato 1.2.32 permanece No-Go por manifest/evidencia Classroom pendientes. (2026-12-02T17:34:30.683Z)

## Archivos leidos
- scripts/build-msi.ps1
- scripts/installer-burn/modules/InstallerHubPayload.psm1
- docs/specs/SPEC-169_installer_api_client_credential_payload.spec.md
- docs/RELEASE_STATUS.md
- docs/RELEASE_GATE_STABLE.md
- docs/release/evidencias/1.2.32/manifest.json
- docs/release/manual/classroom-e2e-real-mayo-junio.json

## Archivos cambiados
- package.json
- scripts/build-msi.ps1
- scripts/installer-burn/modules/InstallerHubPayload.psm1
- scripts/tests/installer-api-client-payload.test.mjs
- docs/specs/SPEC-169_installer_api_client_credential_payload.spec.md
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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=3905)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (2.0186ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (574.2407ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (509.9814ms) | ... | npm notice run evaluapro@1.2.32 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1406)
  resultado: [docs] ok | npm notice run evaluapro@1.2.32 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- El ZIP conserva scripts/api/credential-manager.ps1 con una excepción explícita al filtro general de scripts PowerShell; scripts/installer-burn continúa excluido.
- No elevar la versión: 1.2.32 sigue candidata no publicada.
- El checkout comparte node_modules mediante junction con otro worktree; no reinstalar ni borrar dependencias compartidas en este turno.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- La rama local no tiene la misma ascendencia que main aunque el árbol base coincida; el parche no está comprometido ni verificado en CI.
- Lint local no encuentra eslint-plugin-react aunque está declarado en lockfile; typecheck falla al intentar regenerar Prisma en node_modules compartido.
- El runtime instalado no contiene credential-manager.ps1; solo un artefacto final validado puede corregirlo.
- Classroom no está enlazado y la evidencia manual sigue en placeholders; su criterio estable requiere persistencia/idempotencia fuera del alcance de solo lectura.

## Estado del arbol
```txt
M docs/RELEASE_STATUS.md
 M docs/specs/SPEC-065_ciclo_vida_servicios_app_host.spec.md
 M package.json
 M reports/qa/latest/clean-architecture.json
 M reports/qa/latest/dataset-prodlike.json
 M reports/qa/latest/e2e-docente-alumno.json
 M reports/qa/latest/evaluaciones-e2e.json
 M reports/qa/latest/evaluaciones-policy.json
 M reports/qa/latest/global-grade.json
 M reports/qa/latest/manifest.json
 M reports/qa/latest/pdf-print.json
 M reports/qa/latest/ux-visual.json
 M scripts/build-msi.ps1
 M scripts/installer-burn/modules/InstallerHubPayload.psm1
 M scripts/tests/app-host-health.contract.test.mjs
?? apps/backend/spa.traineddata
?? docs/specs/SPEC-169_installer_api_client_credential_payload.spec.md
?? scripts/tests/installer-api-client-payload.test.mjs
```

## Siguiente paso recomendado
- Aislar dependencias del worktree sin afectar el checkout compartido, cerrar lint/typecheck local, someter el parche en una rama basada en el SHA actual de main, exigir CI e instalador para el SHA final, completar la evidencia Classroom autorizada y ejecutar el gate estable antes de actualizar la instalación.

## Artefactos generados
- Sin artefactos generados.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

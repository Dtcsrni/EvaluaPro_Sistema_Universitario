# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: sesion-2026-11-30-omr-keyring-future-lots
- parentSessionId: -
- status: final
- generatedAt: 2026-11-30T07:46:34.513Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: desktop

## Solicitud
- Corregir la configuración de firma OMR para que los siguientes lotes puedan firmar y validar sus QR.

## Objetivo
- Asegurar que el Installer Hub local inicialice una clave HMAC OMR segura, estable e independiente del JWT y que el backend instalado pueda firmar y verificar futuros QR.

## Alcance
- Helper nativo del Installer Hub y configuración docente-local.
- Pruebas de regresión, empaquetado e instalación local 1.2.31.

## Restricciones
- No publicar el candidato.
- No guardar ni mostrar secretos.
- No generar ni guardar calificaciones.
- Dejar el runtime detenido.

## Acciones
- [ok] diagnostico: Localizado que el post-install del Hub nativo no creaba las claves OMR que sí configuraba la ruta PowerShell. (2026-11-30T07:45:59.742Z)
- [ok] implementacion: Añadida creación criptográfica del keyring OMR, preservación de configuración válida y fallo cerrado ante estado parcial o contradictorio. (2026-11-30T07:45:59.744Z)
- [ok] validacion: Construido e instalado localmente el Hub 1.2.31; backend cargó keyId qr-h1-v2 y firmó/verificó QR sintético con rechazo de payload alterado. (2026-11-30T07:45:59.744Z)

## Archivos leidos
- packaging/wix/BurnBootstrapperApp/NativeInstallerHelper.cs
- apps/backend/src/configuracion.ts
- scripts/runtime-env.mjs
- scripts/installer-burn/modules/OperationalConfig.psm1
- scripts/tests/installer-hub-contract.test.mjs
- scripts/tests/installer-hub-e2e-docente.ps1
- docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md

## Archivos cambiados
- CHANGELOG.md
- apps/backend/package-lock.json
- apps/backend/package.json
- apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts
- apps/frontend/package-lock.json
- apps/frontend/package.json
- apps/portal_alumno_cloud/package-lock.json
- apps/portal_alumno_cloud/package.json
- config/app-version.json
- config/hub-version.json
- docs/contracts/module-contracts.v2.json
- docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
- package-lock.json
- package.json
- packaging/wix/BurnBootstrapperApp/NativeInstallerHelper.cs
- scripts/api/openapi.json
- scripts/tests/installer-hub-contract.test.mjs
- scripts/tests/installer-hub-e2e-docente.ps1
- scripts/tests/installer-upgrade-e2e-contract.test.mjs
- .tmp/
- apps/backend/spa.traineddata
- docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.json
- docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.md
- docs/handoff/sesiones/2026-11-29/sesion-2026-11-29T20-47-02.566Z.json
- docs/handoff/sesiones/2026-11-29/sesion-2026-11-29T20-47-02.566Z.md
- docs/handoff/sesiones/2026-11-30/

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=7266)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (3.8746ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (707.0235ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (770.4232ms) | ... | npm notice run evaluapro@1.2.31 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=2406)
  resultado: [docs] ok | npm notice run evaluapro@1.2.31 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Mantener una clave OMR activa distinta de JWT_SECRETO; conservar keyId y entradas existentes al actualizar.
- Mantener cerrado el gate piloto; esta instalación solo prepara y verifica firma para lotes futuros.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- El gate de clean-architecture sigue fallando por persistence.owner.missing: ReactivoVerificacion; no está relacionado con OMR.
- La versión instalada permanece sin publicar y el runtime quedó detenido.
- QR históricos que requieran una clave HMAC original ausente no se vuelven verificables con la clave nueva.

## Estado del arbol
```txt
M CHANGELOG.md
 M apps/backend/package-lock.json
 M apps/backend/package.json
 M apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts
 M apps/frontend/package-lock.json
 M apps/frontend/package.json
 M apps/portal_alumno_cloud/package-lock.json
 M apps/portal_alumno_cloud/package.json
 M config/app-version.json
 M config/hub-version.json
 M docs/contracts/module-contracts.v2.json
 M docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
 M package-lock.json
 M package.json
 M packaging/wix/BurnBootstrapperApp/NativeInstallerHelper.cs
 M scripts/api/openapi.json
 M scripts/tests/installer-hub-contract.test.mjs
 M scripts/tests/installer-hub-e2e-docente.ps1
 M scripts/tests/installer-upgrade-e2e-contract.test.mjs
?? .tmp/
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.json
?? docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.md
?? docs/handoff/sesiones/2026-11-29/sesion-2026-11-29T20-47-02.566Z.json
?? docs/handoff/sesiones/2026-11-29/sesion-2026-11-29T20-47-02.566Z.md
?? docs/handoff/sesiones/2026-11-30/
```

## Siguiente paso recomendado
- Cuando se requiera usar EvaluaPro, iniciar el runtime instalado y verificar el primer lote nuevo con lectura OMR antes de autorizar cualquier escritura de calificaciones.

## Artefactos generados
- dist/installer/docente-local/EvaluaPro-InstallerHub-docente-local-v1.2.31.exe

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

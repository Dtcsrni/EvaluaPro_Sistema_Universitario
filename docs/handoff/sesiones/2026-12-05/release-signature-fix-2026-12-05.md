# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: release-signature-fix-2026-12-05
- parentSessionId: -
- status: final
- generatedAt: 2026-12-05T02:25:48.454Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Continúa la estabilización local de EvaluaPro, simplifica los cuatro dominios de firma y prepara la release estable.

## Objetivo
- Corregir verificación de firma del manifest y avanzar hasta release estable e instalación local alineada.

## Alcance
- Diagnóstico unificado de JWT de sesión, HMAC OMR, JWT de licencia y Authenticode, manteniendo claves separadas.
- Fix de regeneración post-firma y contrato del instalador.
- Verificación local de versión, runtime y Classroom de solo lectura.

## Restricciones
- No revelar ni copiar secretos.
- No importar certificados ni ejecutar el instalador autofirmado.
- No escribir datos académicos, importar evidencias ni cambiar Classroom.
- Preservar artefactos ajenos del worktree.

## Acciones
- [ok] implementation: PR #354 en rama reconciliada con main; manifest valida CER exacto y UntrustedRoot estructurado. (2026-12-05T02:25:48.453Z)
- [ok] validation: Contrato local instalador 218 aprobadas, 13 omitidas, 0 fallidas; focal 2/2; docs check y SDD verdes. (2026-12-05T02:25:48.453Z)
- [ok] runtime: Instalación 1.2.32 alineada en config, API y bundle web; servicios 200; preflight autenticado con 10 scopes. (2026-12-05T02:25:48.453Z)
- [pending] blocker: Classroom está desconectado; CI Installer Windows sigue en curso; release 1.2.33 y certificado no instalados. (2026-12-05T02:25:48.453Z)

## Archivos leidos
- docs/SEGURIDAD_FIRMAS.md
- docs/specs/release_stable_installer_firma.spec.md
- docs/RELEASE_STATUS.md
- scripts/generate-installer-release-manifest.ps1
- scripts/ci/trust-release-signing-certificate.ps1

## Archivos cambiados
- CHANGELOG.md
- docs/RELEASE_STATUS.md
- docs/SEGURIDAD_FIRMAS.md
- docs/specs/release_stable_installer_firma.spec.md
- scripts/ci/trust-release-signing-certificate.ps1
- scripts/generate-installer-hashes.ps1
- scripts/generate-installer-release-manifest.ps1
- scripts/sign-installer-artifacts.ps1
- scripts/tests/installer-hub-contract.test.mjs
- docs/handoff/sesiones/2026-12-05/release-signature-fix-2026-12-05.json
- docs/handoff/sesiones/2026-12-05/release-signature-fix-2026-12-05.md

## Validacion ejecutada
- installer_hub_contract: `npm run test:installer-hub:contract` -> ok (exitCode=0, duracionMs=21746)
  resultado: 218 aprobadas, 13 omitidas, 0 fallidas.
- installer_signing_focused: `node --test --test-name-pattern="el manifest post-firma verifica contra el certificado exacto|firma de release valida integridad" scripts/tests/installer-hub-contract.test.mjs` -> ok (exitCode=0, duracionMs=89)
  resultado: 2/2 pruebas focales aprobadas.
- version_check: `npm run version:check` -> ok (exitCode=0, duracionMs=0)
  resultado: Versiones del checkout alineadas: 1.2.33; duración no capturada.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=0)
  resultado: [docs] ok; duración no capturada.
- sdd_audit: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=0)
  resultado: Auditoría exitosa; duración no capturada.
- traceability_tests: `npm run test:ia:traceability` -> ok (exitCode=0, duracionMs=114)
  resultado: 7/7 pruebas aprobadas.
- handoff_tests: `npm run test:ia:handoff` -> ok (exitCode=0, duracionMs=110)
  resultado: 11/11 pruebas aprobadas.
- local_api_read_preflight: `EvaluaproClient.preflight(comprobarClassroom=true, permisos de lectura ya autorizados)` -> ok (exitCode=0, duracionMs=0)
  resultado: API 1.2.32, authenticated=true, permisos satisfechos; Classroom conectado=false.
- local_runtime_gets: `GET /api/version, /api/salud/live, UI / y broker /api/status` -> ok (exitCode=0, duracionMs=0)
  resultado: API, UI y broker HTTP 200; UI bundle contiene 1.2.32.

## Decisiones
- Unificar diagnóstico, no claves/algoritmos entre los cuatro dominios.
- Mantener versión 1.2.33 ya declarada; no promover antes de todos los gates.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- PR #354 CI Installer Windows aún pendiente; el artefacto corregido no se ha generado.
- Classroom conectado=false; no se puede realizar E2E real.
- Certificado autofirmado no confiable localmente; no se modificó almacén.

## Estado del arbol
```txt
Cambios ajenos de QA, .tmp y spa.traineddata preservados sin stage.
```

## Siguiente paso recomendado
- Terminar CI de PR #354; integrar solo con gates verdes; generar artefacto para SHA de main; completar Classroom de solo lectura tras recuperar conexión y verificar/instalar release con firma confiable.

## Artefactos generados
- Sin artefactos generados.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

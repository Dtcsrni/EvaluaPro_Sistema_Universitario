# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: estabilidad-local-config-qa-2026-12-08
- parentSessionId: -
- status: final
- generatedAt: 2026-12-08T11:07:49.620Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Continuar estabilización local con respaldo de configuración restaurable y verificación modular de banco/lista.

## Objetivo
- Avanzar Xadiva Pro local sin alterar materias reales, preservando reversión y validando el límite API candidato.

## Alcance
- Respaldo y restauración de configuración instalada en copia QA local
- Verificación del límite API del candidato 1.2.34
- Pruebas focales sintéticas de banco y listas académicas
- Preflight Classroom solo lectura
- Renombrado reversible de la carpeta QA completa y arranque del backend candidato bajo XadivaPro

## Restricciones
- No cargar el .env productivo en el runtime QA
- No cambiar ni reiniciar la instalación activa
- Sin escrituras en materias reales ni en Google Classroom
- No crear instalador ni publicar

## Acciones
- [ok] validation: Ejecucion de backup_config_dpapi_restore (2026-12-08T10:54:53.768Z)
- [ok] validation: Ejecucion de candidate_rate_limit_smoke (2026-12-08T10:54:53.768Z)
- [ok] validation: Ejecucion de backend_bank_list_focal (2026-12-08T10:54:53.768Z)
- [ok] validation: Ejecucion de frontend_bank_list_focal (2026-12-08T10:54:53.768Z)
- [omitido] validation: Ejecucion de classroom_readonly_preflight (2026-12-08T10:54:53.768Z)
- [ok] validation: Ejecucion de active_runtime_readonly (2026-12-08T10:54:53.768Z)

## Archivos leidos
- docs/specs/SPEC-147_instantaneas_local_streaming.spec.md
- scripts/api/evaluapro-client.mjs
- scripts/api/credential-store.windows.mjs
- apps/backend/tests/bancoPreguntas.controlador.test.ts
- apps/backend/tests/reactivosContrato.test.ts
- apps/backend/tests/listaAcademicaContratos.test.ts
- apps/backend/tests/listaAcademicaResumen.test.ts
- apps/backend/tests/utils/sqliteTestDatabase.ts
- apps/backend/src/infraestructura/baseDatos/sqlite.ts

## Archivos cambiados
- Sin cambios detectados.

## Validacion ejecutada
- backup_config_dpapi_restore: `Local QA: DPAPI CurrentUser round-trip of installed config archive` -> ok (exitCode=0, duracionMs=1600)
  resultado: 11/11 files; source parity; 10 JSON valid; .env syntax valid; no plaintext written or loaded into QA runtime.
- candidate_rate_limit_smoke: `node backend-rate-limit-default-smoke.mjs (QA isolated)` -> ok (exitCode=0, duracionMs=4600)
  resultado: Candidate 1.2.34 readiness/version HTTP 200; RateLimit-Limit=5000 with RATE_LIMIT_LIMIT unset.
- backend_bank_list_focal: `npm test -- tests/bancoPreguntas.controlador.test.ts tests/reactivosContrato.test.ts tests/listaAcademicaResumen.test.ts` -> ok (exitCode=0, duracionMs=2848)
  resultado: Vitest reported 3 files / 33 tests passed.
- frontend_bank_list_focal: `npm test -- tests/bancoListadoPreguntas.test.tsx tests/seccionPeriodos.listasInstitucionales.test.tsx` -> ok (exitCode=0, duracionMs=3946)
  resultado: 2 files / 8 tests passed.
- classroom_readonly_preflight: `Official EvaluaproClient recovery disabled for delete/set; existing Windows credential lookup and read-only session preflight` -> omitido (exitCode=0, duracionMs=700)
  resultado: No saved API credential; no Classroom request, OAuth flow, or write performed.
- active_runtime_readonly: `GET /api/salud/live, GET /api/version, GET UI /` -> ok (exitCode=0, duracionMs=500)
  resultado: API/UI HTTP 200; active runtime 1.2.33 build 47e8582d; active RateLimit-Limit=2000.
- backend_list_contract_integration: `npm test -- tests/integracion/listaAcademicaContratos.test.ts` -> ok (exitCode=0, duracionMs=27190)
  resultado: 1 file / 11 tests passed; isolated SQLite test directory under OS temp.
- qa_folder_rename_roundtrip: `Same-volume Directory.Move QA root to XadivaPro and back; compare DB/config hashes and artifact inventory` -> ok (exitCode=0, duracionMs=5800)
  resultado: Database hash and protected config ciphertext preserved; 38 attachment inventory entries unchanged; old QA root restored, no runtime started.
- candidate_api_xadiva_path_smoke: `node backend-xadiva-path-smoke.mjs while QA root is temporarily XadivaPro` -> ok (exitCode=0, duracionMs=8300)
  resultado: Candidate 1.2.34 ready/version HTTP 200 and RateLimit-Limit=5000; database hash unchanged; folder rolled back.
- active_runtime_after_qa: `GET local API health and UI root after QA round-trip` -> ok (exitCode=0, duracionMs=400)
  resultado: Active API/UI remain HTTP 200; active installation not touched.

## Decisiones
- Use DPAPI CurrentUser because installed .env is not EFS encrypted; retain only ciphertext in the isolated QA directory and verify restoration in a separate PowerShell process.
- Keep live Classroom blocked when no saved API credential exists; do not initiate OAuth or attempt another transport.
- Do not install candidate yet; active runtime and candidate are version-divergent.
- For the first route-migration proof, rename the existing isolated QA directory on the same volume rather than duplicating its 1.9 GB database and attachments; restore the original path in finally.
- Run the candidate API only against the moved QA path with empty.env and external integrations disabled; no installer, Hub, services, registry, or production paths are changed.

## Supuestos
- DPAPI CurrentUser archive is intended for recovery under the same Windows user profile on Tezkatli.

## Riesgos abiertos
- Classroom live read remains unverified because no API credential is present in Windows Credential Manager.
- The candidate code is committed locally but the active runtime remains 1.2.33 with limit 2000.
- This turn does not validate branding/folder migration rollback, full five-flow E2E, physical OMR, or release gates.
- The QA directory move proves filesystem reversibility and backend startup under the new QA root, not the full production migration of Hub/services/shortcuts/registry or rollback of an installed build.
- A one-off QA path smoke script remains in the isolated QA folder because automatic review rejected its cleanup; it uses a synthetic test JWT only and is not committed.

## Estado del arbol
```txt
?? apps/backend/spa.traineddata (preexisting file preserved)
```

## Siguiente paso recomendado
- Implement and test the product-level path migrator for installation/data/Hub identity with explicit preflight, staging, verification, rollback, and startup after restart; keep Tezkatli production unchanged until that migration and the remaining flow gates pass.

## Artefactos generados
- Local QA encrypted DPAPI CurrentUser configuration archive; restore manifest confirms parity and memory-only restore.
- QA folder move round-trip and backend smoke under XadivaPro; original QA folder restored; no production runtime changes.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

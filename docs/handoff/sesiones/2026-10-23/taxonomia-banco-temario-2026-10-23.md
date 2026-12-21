# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: taxonomia-banco-temario-2026-10-23
- parentSessionId: -
- status: draft
- generatedAt: 2026-10-23T16:17:47.455Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Pendiente de completar por el agente.

## Objetivo
- Pendiente de completar por el agente.

## Alcance
- Sin alcance declarado.

## Restricciones
- Sin restricciones declaradas.

## Acciones
- [omitido] validation: Ejecucion de lint (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de typecheck (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de test_frontend_ci (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de test_coverage_ci (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de test_tdd_enforcement_ci (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de test_backend_ci (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de test_portal_ci (2026-10-23T16:17:47.455Z)
- [omitido] validation: Ejecucion de perf_check (2026-10-23T16:17:47.455Z)
- [ok] validation: Ejecucion de pipeline_contract_check (2026-10-23T16:17:47.455Z)
- [ok] validation: Ejecucion de docs_check (2026-10-23T16:17:47.455Z)

## Archivos leidos
- Sin lecturas registradas.

## Archivos cambiados
- apps/backend/prisma/schema.prisma
- apps/backend/src/compartido/utilidades/aleatoriedad.ts
- apps/backend/src/infraestructura/baseDatos/sqlite.ts
- apps/backend/src/modulos/modulo_autenticacion/controladorAutenticacion.ts
- apps/backend/src/modulos/modulo_banco_preguntas/controladorBancoPreguntas.ts
- apps/backend/src/modulos/modulo_banco_preguntas/validacionesBancoPreguntas.ts
- apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generacionPlantillas.ts
- apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/controladorIntegracionesClassroom.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/rutasEvaluacionesClassroom.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
- apps/backend/tests/bancoPreguntas.controlador.test.ts
- apps/backend/tests/integracion/classroom.v2.test.ts
- apps/backend/tests/integracion/flujoExamen.test.ts
- apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
- apps/backend/tests/servicioClassroomGoogle.test.ts
- apps/backend/tests/variantes.test.ts
- apps/frontend/src/apps/app_docente/AppDocente.tsx
- apps/frontend/src/apps/app_docente/CentroClassroom.tsx
- apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx
- apps/frontend/src/apps/app_docente/SeccionBanco.helpers.ts
- apps/frontend/src/apps/app_docente/SeccionBanco.tsx
- apps/frontend/src/apps/app_docente/SeccionClassroomSync.tsx
- apps/frontend/src/apps/app_docente/SeccionCuenta.tsx
- apps/frontend/src/apps/app_docente/features/banco/components/BancoAjustePreguntas.tsx
- apps/frontend/src/apps/app_docente/features/banco/components/BancoGestionTemas.tsx
- apps/frontend/src/apps/app_docente/tipos.ts
- apps/frontend/src/styles/cards.css
- apps/frontend/src/styles/screens.css
- apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
- apps/frontend/tests/bancoGestionTemas.test.tsx
- apps/frontend/tests/centroClassroom.behavior.test.tsx
- apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx
- apps/frontend/tests/seccionClassroom.test.tsx
- apps/frontend/tests/seccionCuenta.test.tsx
- apps/frontend/tests/updateAvailabilityBanner.test.tsx
- docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
- package.json
- packaging/app-host/App.xaml.cs
- packaging/app-host/MainWindow.xaml.cs
- packaging/wix/README.md
- scripts/api/CRUD_CATALOG.md
- scripts/api/RESOURCE_LIFECYCLE.md
- scripts/api/openapi.json
- scripts/build-msi.ps1
- scripts/generate-installation-manifest.ps1
- scripts/icons/README.md
- scripts/installer-burn/InstallerBurnHelper.ps1
- scripts/installer-burn/modules/InstallerHubPayload.psm1
- scripts/tests/app-host-health.contract.test.mjs
- scripts/tests/installer-hub-architecture.contract.test.mjs
- scripts/tests/installer-hub-contract.test.mjs
- scripts/tests/native-startup.contract.test.mjs
- apps/frontend/src/apps/app_docente/VisorActividadesClassroom.tsx
- apps/frontend/tests/visorActividadesClassroom.test.tsx
- docs/handoff/sesiones/2026-10-23/
- docs/specs/SPEC-100_barajeo-y-diversidad-de-examenes.spec.md
- docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
- docs/specs/SPEC-102_taxonomia_banco_temario.spec.md
- packaging/app-host/ShortcutReconciler.cs
- scripts/migrate-banco-taxonomia-temario-sqlite.mjs
- scripts/tests/migrate-banco-taxonomia-temario-sqlite.test.mjs
- work/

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=960)
  resultado: ✔ ext_perf_arquitectura prepara sharp antes de perf:check (2.0003ms) | ✔ ext_funcionales usa el gate OMR canónico (0.7582ms) | ✔ ext_funcionales ejecuta PDF print y visual juntos (0.6306ms) | ✔ ext_funcionales conserva quality visual y journeys para UX (1.0407ms) | ... | npm notice run evaluapro@1.2.8 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1519)
  resultado: [docs] ok | npm notice run evaluapro@1.2.8 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Sin decisiones registradas.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- Sin riesgos abiertos.

## Estado del arbol
```txt
M apps/backend/prisma/schema.prisma
 M apps/backend/src/compartido/utilidades/aleatoriedad.ts
 M apps/backend/src/infraestructura/baseDatos/sqlite.ts
 M apps/backend/src/modulos/modulo_autenticacion/controladorAutenticacion.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/controladorBancoPreguntas.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/validacionesBancoPreguntas.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generacionPlantillas.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/controladorIntegracionesClassroom.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/rutasEvaluacionesClassroom.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
 M apps/backend/tests/bancoPreguntas.controlador.test.ts
 M apps/backend/tests/integracion/classroom.v2.test.ts
 M apps/backend/tests/integracion/flujoExamen.test.ts
 M apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
 M apps/backend/tests/servicioClassroomGoogle.test.ts
 M apps/backend/tests/variantes.test.ts
 M apps/frontend/src/apps/app_docente/AppDocente.tsx
 M apps/frontend/src/apps/app_docente/CentroClassroom.tsx
 M apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx
 M apps/frontend/src/apps/app_docente/SeccionBanco.helpers.ts
 M apps/frontend/src/apps/app_docente/SeccionBanco.tsx
 M apps/frontend/src/apps/app_docente/SeccionClassroomSync.tsx
 M apps/frontend/src/apps/app_docente/SeccionCuenta.tsx
 M apps/frontend/src/apps/app_docente/features/banco/components/BancoAjustePreguntas.tsx
 M apps/frontend/src/apps/app_docente/features/banco/components/BancoGestionTemas.tsx
 M apps/frontend/src/apps/app_docente/tipos.ts
 M apps/frontend/src/styles/cards.css
 M apps/frontend/src/styles/screens.css
 M apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
 M apps/frontend/tests/bancoGestionTemas.test.tsx
 M apps/frontend/tests/centroClassroom.behavior.test.tsx
 M apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx
 M apps/frontend/tests/seccionClassroom.test.tsx
 M apps/frontend/tests/seccionCuenta.test.tsx
 M apps/frontend/tests/updateAvailabilityBanner.test.tsx
 M docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
 M package.json
 M packaging/app-host/App.xaml.cs
 M packaging/app-host/MainWindow.xaml.cs
 M packaging/wix/README.md
 M scripts/api/CRUD_CATALOG.md
 M scripts/api/RESOURCE_LIFECYCLE.md
 M scripts/api/openapi.json
 M scripts/build-msi.ps1
 M scripts/generate-installation-manifest.ps1
 M scripts/icons/README.md
 M scripts/installer-burn/InstallerBurnHelper.ps1
 M scripts/installer-burn/modules/InstallerHubPayload.psm1
 M scripts/tests/app-host-health.contract.test.mjs
 M scripts/tests/installer-hub-architecture.contract.test.mjs
 M scripts/tests/installer-hub-contract.test.mjs
 M scripts/tests/native-startup.contract.test.mjs
?? apps/frontend/src/apps/app_docente/VisorActividadesClassroom.tsx
?? apps/frontend/tests/visorActividadesClassroom.test.tsx
?? docs/handoff/sesiones/2026-10-23/
?? docs/specs/SPEC-100_barajeo-y-diversidad-de-examenes.spec.md
?? docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
?? docs/specs/SPEC-102_taxonomia_banco_temario.spec.md
?? packaging/app-host/ShortcutReconciler.cs
?? scripts/migrate-banco-taxonomia-temario-sqlite.mjs
?? scripts/tests/migrate-banco-taxonomia-temario-sqlite.test.mjs
?? work/
```

## Siguiente paso recomendado
- Pendiente de completar por el agente.

## Artefactos generados
- docs/handoff/sesiones/2026-10-23/taxonomia-banco-temario-2026-10-23.json
- docs/handoff/sesiones/2026-10-23/taxonomia-banco-temario-2026-10-23.md

## Completitud semantica
- isComplete: false
- request.summary
- objective
- scope
- decisions
- risks
- nextStep

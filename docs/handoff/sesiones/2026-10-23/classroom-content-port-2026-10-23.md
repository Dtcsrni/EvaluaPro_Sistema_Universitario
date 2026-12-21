# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: classroom-content-port-2026-10-23
- parentSessionId: -
- status: final
- generatedAt: 2026-10-23T10:47:54.923Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: desktop

## Solicitud
- Continuar el port de temas, descripción y contenido de actividades Classroom al checkout canónico.

## Objetivo
- Habilitar consulta de temas y texto adjunto de actividades Classroom en las vistas docentes de EvaluaPro.

## Alcance
- Port a release/evaluapro-1.2.8
- Metadatos topic, descripción y materiales
- Extracción bajo demanda y límites Drive
- Contrato API, pruebas y accesibilidad

## Restricciones
- Preservar modificaciones locales ajenas
- Solo lectura de Classroom y Drive
- No persistir contenido descargado
- Google Drive usa scope amplio drive.readonly; la aplicación consulta solo adjuntos listados por Classroom

## Acciones
- [ok] implementation: Integrados servicio Drive, endpoint Classroom, vistas, contrato OpenAPI y pruebas focalizadas. (2026-10-23T10:47:54.923Z)

## Archivos leidos
- AGENTS.md
- docs/POLITICA_SDD.md
- docs/WCAG_UI_POLICY.md
- docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
- apps/frontend/src/apps/app_docente/CentroClassroom.tsx
- apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx

## Archivos cambiados
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/controladorIntegracionesClassroom.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/rutasEvaluacionesClassroom.ts
- apps/backend/tests/servicioClassroomGoogle.test.ts
- apps/backend/tests/integracion/classroom.v2.test.ts
- apps/frontend/src/apps/app_docente/CentroClassroom.tsx
- apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx
- apps/frontend/src/apps/app_docente/tipos.ts
- apps/frontend/src/styles/screens.css
- apps/frontend/tests/centroClassroom.behavior.test.tsx
- apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx
- docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
- scripts/api/openapi.json
- scripts/api/CRUD_CATALOG.md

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=1104)
  resultado: ✔ ext_perf_arquitectura prepara sharp antes de perf:check (3.46ms) | ✔ ext_funcionales usa el gate OMR canónico (1.3674ms) | ✔ ext_funcionales ejecuta PDF print y visual juntos (1.0609ms) | ✔ ext_funcionales conserva quality visual y journeys para UX (0.909ms) | ... | npm notice run evaluapro@1.2.8 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=19765)
  resultado: [docs] ok | npm notice run evaluapro@1.2.8 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Mostrar tema y descripción en la selección del parcial; ofrecer extracción de adjuntos bajo demanda en Centro Classroom.
- Limitar a tres archivos por actividad, cinco MiB por archivo y 50 000 caracteres por archivo.
- Mantener SPEC-101 como approved hasta verificación de consentimiento OAuth real.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- La cuenta docente debe reconectar Google y aprobar classroom.topics.readonly y drive.readonly; no se ejecutó consentimiento real.
- El audit global SDD continúa bloqueado por SPEC-100 preexistente sin frontmatter.
- El contrato API pasa OpenAPI pero el lifecycle audit señala HistorialClassroomEntrega preexistente.

## Estado del arbol
```txt
M apps/backend/src/compartido/utilidades/aleatoriedad.ts
 M apps/backend/src/modulos/modulo_autenticacion/controladorAutenticacion.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generacionPlantillas.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/controladorIntegracionesClassroom.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/rutasEvaluacionesClassroom.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
 M apps/backend/tests/integracion/classroom.v2.test.ts
 M apps/backend/tests/integracion/flujoExamen.test.ts
 M apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
 M apps/backend/tests/servicioClassroomGoogle.test.ts
 M apps/backend/tests/variantes.test.ts
 M apps/frontend/src/apps/app_docente/CentroClassroom.tsx
 M apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx
 M apps/frontend/src/apps/app_docente/SeccionCuenta.tsx
 M apps/frontend/src/apps/app_docente/tipos.ts
 M apps/frontend/src/styles/cards.css
 M apps/frontend/src/styles/screens.css
 M apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
 M apps/frontend/tests/centroClassroom.behavior.test.tsx
 M apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx
 M apps/frontend/tests/seccionCuenta.test.tsx
 M apps/frontend/tests/updateAvailabilityBanner.test.tsx
 M docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
 M packaging/app-host/App.xaml.cs
 M packaging/app-host/MainWindow.xaml.cs
 M packaging/wix/README.md
 M scripts/api/CRUD_CATALOG.md
 M scripts/api/openapi.json
 M scripts/generate-installation-manifest.ps1
 M scripts/icons/README.md
 M scripts/installer-burn/InstallerBurnHelper.ps1
 M scripts/tests/app-host-health.contract.test.mjs
 M scripts/tests/installer-hub-architecture.contract.test.mjs
 M scripts/tests/installer-hub-contract.test.mjs
?? docs/specs/SPEC-100_barajeo-y-diversidad-de-examenes.spec.md
?? docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
?? packaging/app-host/ShortcutReconciler.cs
?? work/
```

## Siguiente paso recomendado
- Reconectar la cuenta de Google en EvaluaPro y confirmar desde la interfaz la lectura de temas y adjuntos de una actividad real.

## Continuacion: visor conectado al runtime docente

- Fecha: 2026-10-23
- Cambio: Se agrego `VisorActividadesClassroom` en la pantalla activa de Classroom; consulta cursos, actividades, temas, descripciones y materiales por GET. La extraccion de texto continua bajo demanda y no persiste contenido.
- Pruebas focalizadas: `npm -C apps/frontend run test -- tests/seccionClassroom.test.tsx tests/visorActividadesClassroom.test.tsx` -> 2 archivos, 7 pruebas PASS.
- Suite frontend: `npm run test:frontend:ci` -> fallback con threads, 83 archivos y 432 pruebas PASS. El pool forks inicial fallo al abrir temporales del sandbox; un test de UX fallo en dos ejecuciones intermedias y paso al reintentar.
- Calidad/build: `npm run lint`, `npm run typecheck`, `npm run guard:wcag -- --skip-lint`, `npm -C apps/frontend run build:docente` y `npm run verify:docente:bundle` -> PASS.
- Runtime: API `/api/salud/live` y UI `http://localhost:4173/` -> HTTP 200. La pantalla Classroom activa mostro el visor. La promocion local uso `publish:docente:experimental` con respaldo y `verify:docente:experimental`; instalacion y ambos espejos coincidieron en SHA-256 `a52cfba065784fd04b93eddb0b1cf34d5157e8eb0cafcf8834eec39d802817fa`.
- Evidencia de EvaluaPro: el curso devolvio diez actividades; el filtro de titulo/tema `segundo parcial` devolvio cero. La captura aportada por el usuario confirma que tres de esos titulos estan bajo el tema `Segundo Parcial`: debate empresarial; marketing digital y psicologia del consumidor; investigacion comparativa de plataformas. El visor los sigue mostrando como `Sin tema de Classroom`.
- Diagnostico corregido: al solicitar el texto del primer adjunto, la UI recibio HTTP 404 `Cannot GET /api/evaluaciones/v2/classroom/cursos/887770769803/actividades/893595872615/contenido`. El backend activo usa el arbol instalado `AppData\\Local\\EvaluaPro`; su salida compilada no incluye las rutas Classroom actuales del checkout. El endpoint si existe en el codigo fuente. Se requiere compilar y promover los modulos backend Classroom con respaldo y reiniciar por el control de la instalacion antes de verificar temas/adjuntos.
- Bloqueo: la reconexion/consentimiento OAuth sigue pendiente para `classroom.topics.readonly` y `drive.readonly`. La interfaz requiere que el usuario complete esa autorizacion en Google; el agente no acepta ni altera permisos desde el navegador.
- Siguiente paso: completar el consentimiento Google, volver a EvaluaPro, verificar las actividades del tema `Segundo parcial` y solicitar texto de adjuntos relevantes. Despues elaborar y verificar el borrador del banco sin publicarlo.

## Artefactos generados
- Sin artefactos generados.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

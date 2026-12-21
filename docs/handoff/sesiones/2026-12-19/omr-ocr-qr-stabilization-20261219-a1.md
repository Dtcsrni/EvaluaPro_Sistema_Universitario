# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: omr-ocr-qr-stabilization-20261219-a1
- parentSessionId: -
- status: final
- generatedAt: 2026-12-19T19:20:27.000Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: coding-assistant
- channel: API

## Solicitud
- Estabilizar el flujo OMR/OCR/QR con recuperación de QR dañados, clasificación exacta de lote y validación automática conservadora.

## Objetivo
- Mejorar la identificación QR dañada y verificar que OMR/OCR/QR no reasigne ni califique ante identidad ambigua o desconocida.

## Alcance
- QR compacto autenticado por manifiesto firmado
- Reconstrucción matricial frente a daño y deformación
- Clasificación segura de QR ajeno/desconocido
- OCR de dos posiciones como sugerencia de revisión
- Pruebas aisladas de calificación e ingesta

## Restricciones
- No modificar instalación docente ni datos productivos
- SQLite temporal exclusivo para integraciones
- No ejecutar la suite OMR completa

## Acciones
- [omitido] validation: Ejecucion de lint (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de typecheck (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de test_frontend_ci (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de test_coverage_ci (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de test_tdd_enforcement_ci (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de test_backend_ci (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de test_portal_ci (2026-12-19T18:46:42.320Z)
- [omitido] validation: Ejecucion de perf_check (2026-12-19T18:46:42.320Z)
- [ok] validation: Ejecucion de pipeline_contract_check (2026-12-19T18:46:42.320Z)
- [falla] validation: Ejecucion de docs_check (2026-12-19T18:46:42.320Z)

## Archivos leidos
- Sin lecturas registradas.

## Archivos cambiados
- .agents/skills/evaluapro-exam-batch-qa/SKILL.md
- .agents/skills/evaluapro-exam-grading/SKILL.md
- .agents/skills/evaluapro-exam-workflow/SKILL.md
- .agents/skills/evaluapro-reactivo-review/SKILL.md
- apps/backend/prisma/schema.prisma
- apps/backend/src/compartido/preflight/controladorPreflight.ts
- apps/backend/src/compartido/salud/rutasSalud.ts
- apps/backend/src/compartido/utilidades/aleatoriedad.ts
- apps/backend/src/compartido/utilidades/calculoCalificacion.ts
- apps/backend/src/infraestructura/baseDatos/sqlite.ts
- apps/backend/src/modulos/modulo_analiticas/controladorAnaliticas.ts
- apps/backend/src/modulos/modulo_analiticas/servicioBonoExtracurricular.ts
- apps/backend/src/modulos/modulo_analiticas/servicioExportacionXlsxCalificaciones.ts
- apps/backend/src/modulos/modulo_analiticas/validacionesAnaliticas.ts
- apps/backend/src/modulos/modulo_autenticacion/controladorAutenticacion.ts
- apps/backend/src/modulos/modulo_autenticacion/middlewareAutenticacion.ts
- apps/backend/src/modulos/modulo_autenticacion/middlewarePermisos.ts
- apps/backend/src/modulos/modulo_autenticacion/rutasAutenticacion.ts
- apps/backend/src/modulos/modulo_autenticacion/servicioTokens.ts
- apps/backend/src/modulos/modulo_banco_preguntas/controladorBancoPreguntas.ts
- apps/backend/src/modulos/modulo_banco_preguntas/validacionesBancoPreguntas.ts
- apps/backend/src/modulos/modulo_calificacion/controladorCalificacion.ts
- apps/backend/src/modulos/modulo_calificacion/validacionesCalificacion.ts
- apps/backend/src/modulos/modulo_escaneo_omr/controladorIngestaPdfOmr.ts
- apps/backend/src/modulos/modulo_escaneo_omr/infra/imagenProcesamientoCanonico.ts
- apps/backend/src/modulos/modulo_escaneo_omr/infra/qrReferenciaPdf.ts
- apps/backend/src/modulos/modulo_escaneo_omr/omr/decision/estadoRespuesta.ts
- apps/backend/src/modulos/modulo_escaneo_omr/politicaAutoCalificacionOmr.ts
- apps/backend/src/modulos/modulo_escaneo_omr/rutasEscaneoOmr.ts
- apps/backend/src/modulos/modulo_escaneo_omr/servicioOmrCv.ts
- apps/backend/src/modulos/modulo_escaneo_omr/validacionesOmr.ts
- apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generacionPlantillas.ts
- apps/backend/src/modulos/modulo_generacion_pdf/controladorListadoGenerados.ts
- apps/backend/src/modulos/modulo_generacion_pdf/domain/qrExamen.ts
- apps/backend/src/modulos/modulo_generacion_pdf/domain/recoveryManifest.ts
- apps/backend/src/modulos/modulo_generacion_pdf/index.ts
- apps/backend/src/modulos/modulo_generacion_pdf/infra/pdfKitRenderer.ts
- apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/controladorIntegracionesClassroom.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/rutasEvaluacionesClassroom.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.ts
- apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
- apps/backend/src/modulos/modulo_recuperacion_examenes/servicioRecuperacionExamenes.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/controladorSincronizacion.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/rutasSincronizacionNube.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/validacionesSincronizacion.ts
- apps/backend/src/modulos/modulo_vinculacion_entrega/controladorVinculacionEntrega.ts
- apps/backend/src/modulos/modulo_vinculacion_entrega/validacionesVinculacion.ts
- apps/backend/tests/analiticas.xlsx.sv.contract.test.ts
- apps/backend/tests/autenticacionServicios.test.ts
- apps/backend/tests/bancoPreguntas.controlador.test.ts
- apps/backend/tests/calificacion.omr.payload.test.ts
- apps/backend/tests/calificacion.persistencia.test.ts
- apps/backend/tests/calificacion.test.ts
- apps/backend/tests/integracion/_flujoDocenteHelper.ts
- apps/backend/tests/integracion/classroom.v2.test.ts
- apps/backend/tests/integracion/flujoExamen.test.ts
- apps/backend/tests/integracion/omrJobsWorkflow.test.ts
- apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
- apps/backend/tests/integracion/qrEscaneoOmr.test.ts
- apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
- apps/backend/tests/listaFisicaParcial2.test.ts
- apps/backend/tests/listaFisicaParcial2.validaciones.test.ts
- apps/backend/tests/omr.consenso.robusto.test.ts
- apps/backend/tests/omr.estado-respuesta.test.ts
- apps/backend/tests/omr.geometry.reference.test.ts
- apps/backend/tests/omr.jobs.policy.test.ts
- apps/backend/tests/omr.politicaAutoCalificacion.test.ts
- apps/backend/tests/omr.test.ts
- apps/backend/tests/pdf.canonico.test.ts
- apps/backend/tests/pdf.layout.visual.guard.test.ts
- apps/backend/tests/pdf.paridad.test.ts
- apps/backend/tests/qr.examen.test.ts
- apps/backend/tests/recovery.manifest.test.ts
- apps/backend/tests/rutasSalud.test.ts
- apps/backend/tests/servicioClassroomGoogle.test.ts
- apps/backend/tests/sincronizacion.snapshot.test.ts
- apps/backend/tests/utils/sqliteTestDatabase.ts
- apps/backend/tests/variantes.test.ts
- apps/backend/tests/vinculacionEntrega.controlador.test.ts
- apps/frontend/Dockerfile
- apps/frontend/package.json
- apps/frontend/src/App.tsx
- apps/frontend/src/apps/app_docente/AppDocente.tsx
- apps/frontend/src/apps/app_docente/CentroClassroom.tsx
- apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx
- apps/frontend/src/apps/app_docente/ConsultaCalificaciones.tsx
- apps/frontend/src/apps/app_docente/ExtraordinariosCalificaciones.tsx
- apps/frontend/src/apps/app_docente/GuiaCalificacionesVisual.tsx
- apps/frontend/src/apps/app_docente/SeccionBanco.helpers.ts
- apps/frontend/src/apps/app_docente/SeccionBanco.tsx
- apps/frontend/src/apps/app_docente/SeccionCalificaciones.tsx
- apps/frontend/src/apps/app_docente/SeccionCalificar.tsx
- apps/frontend/src/apps/app_docente/SeccionClassroomSync.tsx
- apps/frontend/src/apps/app_docente/SeccionCuenta.tsx
- apps/frontend/src/apps/app_docente/SeccionInstantaneaLocal.tsx
- apps/frontend/src/apps/app_docente/SeccionPlantillas.tsx
- apps/frontend/src/apps/app_docente/SeccionRegistroEntrega.tsx
- apps/frontend/src/apps/app_docente/SeccionSincronizacion.tsx
- apps/frontend/src/apps/app_docente/features/banco/components/BancoAjustePreguntas.tsx
- apps/frontend/src/apps/app_docente/features/banco/components/BancoGestionTemas.tsx
- apps/frontend/src/apps/app_docente/features/plantillas/archivoOmr.ts
- apps/frontend/src/apps/app_docente/features/plantillas/components/PlantillasHistorialLotes.tsx
- apps/frontend/src/apps/app_docente/features/plantillas/components/PlantillasOmrWorkflow.tsx
- apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasGeneradosActions.ts
- apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasOmrActions.ts
- apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasPreviewActions.ts
- apps/frontend/src/apps/app_docente/tipos.ts
- apps/frontend/src/servicios_api/clienteApi.ts
- apps/frontend/src/servicios_api/clienteComun.ts
- apps/frontend/src/styles.css
- apps/frontend/src/styles/cards.css
- apps/frontend/src/styles/screens.css
- apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
- apps/frontend/src/ui/version/versionInfo.ts
- apps/frontend/tests/bancoGestionTemas.test.tsx
- apps/frontend/tests/centroClassroom.behavior.test.tsx
- apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx
- apps/frontend/tests/clienteComun.test.ts
- apps/frontend/tests/plantillas.hooks.test.tsx
- apps/frontend/tests/plantillasOmrWorkflow.test.tsx
- apps/frontend/tests/seccionCalificaciones.resumen.test.tsx
- apps/frontend/tests/seccionCalificar.test.tsx
- apps/frontend/tests/seccionClassroom.test.tsx
- apps/frontend/tests/seccionCuenta.test.tsx
- apps/frontend/tests/updateAvailabilityBanner.test.tsx
- apps/frontend/vite.config.ts
- docker-compose.yml
- docs/INSTANCE_LIFECYCLE.md
- docs/specs/SPEC-042_diseno_produccion_examenes_omr.spec.md
- docs/specs/SPEC-043_entrega_recepcion_acordeon.spec.md
- docs/specs/SPEC-059_consulta_calificaciones_por_alumno.spec.md
- docs/specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md
- docs/specs/SPEC-070_api_first_automatizacion_docente.spec.md
- docs/specs/SPEC-071_ingesta_clasificacion_lotes_omr.spec.md
- docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
- docs/specs/installer-hub-cleanup-on-failure.spec.md
- package.json
- packaging/app-host/App.xaml.cs
- packaging/app-host/MainWindow.xaml.cs
- packaging/wix/README.md
- scripts/api/CRUD_CATALOG.md
- scripts/api/README.md
- scripts/api/RESOURCE_LIFECYCLE.md
- scripts/api/evaluapro-client.mjs
- scripts/api/generate-openapi.mjs
- scripts/api/openapi.json
- scripts/build-msi.ps1
- scripts/detect-host-ip.mjs
- scripts/generate-installation-manifest.ps1
- scripts/icons/README.md
- scripts/installer-burn/InstallerBurnHelper.ps1
- scripts/installer-burn/modules/InstallerHubPayload.psm1
- scripts/installer-burn/modules/OperationalConfig.psm1
- scripts/launcher-broker.ps1
- scripts/launcher-dashboard.mjs
- scripts/launcher-tray.ps1
- scripts/start-docente-native.mjs
- scripts/start-tray.mjs
- scripts/tests/app-host-health.contract.test.mjs
- scripts/tests/evaluapro-client.test.mjs
- scripts/tests/installer-hub-architecture.contract.test.mjs
- scripts/tests/installer-hub-contract.test.mjs
- scripts/tests/native-startup.contract.test.mjs
- scripts/wait-api.mjs
- apps/backend/pnpm-workspace.yaml
- apps/backend/src/modulos/modulo_autenticacion/controladorApiDelegado.ts
- apps/backend/src/modulos/modulo_autenticacion/servicioApiDelegado.ts
- apps/backend/src/modulos/modulo_autenticacion/validacionesApiDelegado.ts
- apps/backend/src/modulos/modulo_calificacion/detectorBonoGuiaEstudio.ts
- apps/backend/src/modulos/modulo_escaneo_omr/infra/agruparPaginasPorIntentoOmr.ts
- apps/backend/src/modulos/modulo_escaneo_omr/infra/prepararAutocalificacionOmr.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/middlewareInstantaneaLocal.ts
- apps/backend/tests/autenticacionApiDelegado.test.ts
- apps/backend/tests/calificacion.bono.test.ts
- apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts
- apps/backend/tests/omr.intentos.repetidos.test.ts
- apps/backend/tests/omr.prepararAutocalificacion.test.ts
- apps/frontend/src/apps/app_docente/GestionApiLocal.tsx
- apps/frontend/src/apps/app_docente/VisorActividadesClassroom.tsx
- apps/frontend/src/ui/version/RuntimeEnvironmentRibbon.tsx
- apps/frontend/tests/RuntimeEnvironmentRibbon.test.tsx
- apps/frontend/tests/archivoOmr.test.ts
- apps/frontend/tests/gestionApiLocal.test.tsx
- apps/frontend/tests/visorActividadesClassroom.test.tsx
- docs/handoff/sesiones/2026-10-23/
- docs/specs/SPEC-100_barajeo-y-diversidad-de-examenes.spec.md
- docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
- docs/specs/SPEC-102_taxonomia_banco_temario.spec.md
- docs/specs/SPEC-103_puente_api_local_seguro.spec.md
- docs/specs/SPEC-115_instantaneas_local_streaming.spec.md
- docs/specs/SPEC-116_cotejo_artefacto_pdf_omr.spec.md
- docs/specs/SPEC-117_calificacion_automatica_local_omr.spec.md
- docs/specs/SPEC-118_integridad-clave-en-renderizado-examen.spec.md
- docs/specs/SPEC-119_bandeja-nativa-inicio-automatico.spec.md
- docs/specs/SPEC-127_omr_recuperacion_qr_geometria_en_ingesta.spec.md
- packaging/app-host/NativeTrayIcon.cs
- packaging/app-host/ShortcutReconciler.cs
- scripts/api/credential-manager.ps1
- scripts/api/credential-store.windows.mjs
- scripts/api/sesion-local.mjs
- scripts/migrate-api-local-credentials-sqlite.mjs
- scripts/migrate-banco-taxonomia-temario-sqlite.mjs
- scripts/runtime-profiles.mjs
- scripts/tests/app-host-tray-lifecycle.contract.test.mjs
- scripts/tests/migrate-api-local-credentials-sqlite.test.mjs
- scripts/tests/migrate-banco-taxonomia-temario-sqlite.test.mjs
- scripts/tests/omr-delegated-openapi.test.mjs
- scripts/tests/runtime-profiles.test.mjs
- work/
- worktrees/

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=903)
  resultado: ✔ ext_perf_arquitectura prepara sharp antes de perf:check (3.4159ms) | ✔ ext_funcionales usa el gate OMR canónico (0.6455ms) | ✔ ext_funcionales ejecuta PDF print y visual juntos (0.5973ms) | ✔ ext_funcionales conserva quality visual y journeys para UX (0.6009ms) | ... | npm notice run evaluapro@1.2.8 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> falla (exitCode=1, duracionMs=7361)
  resultado: npm notice run evaluapro@1.2.8 docs:check | npm notice run node scripts/docs.mjs --check | [docs] desactualizado: docs/AUTO_ENV.md | [docs] corre: npm run docs:generate

## Decisiones
- Mantener HMAC para QR históricos autocontenidos
- Abstenerse ante daño excesivo, candidatos próximos o identidad no registrada
- Usar igualdad exacta contra registros canónicos para distinguir lote ajeno
- OCR no asigna identidad ni escribe calificaciones
- Un QR exacto puede determinar orientación si falta el fiducial direccional opcional; la fusión conserva la orientación y una contradicción entre pases mantiene la abstención

## Validación focal posterior
- `omr.geometry.reference.test.ts`, `qr.examen.test.ts` y `omr.consenso.robusto.test.ts`: 87/87 aprobadas.
- TypeScript backend (`tsc --noEmit --project tsconfig.json`): aprobado.
- ESLint focal de los dos módulos OMR y sus pruebas: aprobado.
- Se reanalizó en modo lectura una página real: `Documento 2.pdf`, página fuente 19 / página 3 del examen. El QR coincide exactamente; la orientación quedó determinada por QR sin conflicto; homografía con 4 referencias, `geometryReferenceQuality=0.949976`, `geomQuality=0.854979`, estado `ok`; 7 respuestas detectadas y 2 ambiguas, sin forzar letras ni escribir calificaciones.

## Supuestos
- El PDF sintético de integración no sustituye validación física con lote real

## Riesgos abiertos
- Solo se reanalizó una página representativa con el código del worktree; falta repetir y cotejar el lote completo en QA aislado.
- No se validó el build instalado ni se actualizó la aplicación local.
- Falta comparación completa con la clave y una prueba física de impresión/escaneo; no se escribieron calificaciones.

## Estado del arbol
```txt
M .agents/skills/evaluapro-exam-batch-qa/SKILL.md
 M .agents/skills/evaluapro-exam-grading/SKILL.md
 M .agents/skills/evaluapro-exam-workflow/SKILL.md
 M .agents/skills/evaluapro-reactivo-review/SKILL.md
 M apps/backend/prisma/schema.prisma
 M apps/backend/src/compartido/preflight/controladorPreflight.ts
 M apps/backend/src/compartido/salud/rutasSalud.ts
 M apps/backend/src/compartido/utilidades/aleatoriedad.ts
 M apps/backend/src/compartido/utilidades/calculoCalificacion.ts
 M apps/backend/src/infraestructura/baseDatos/sqlite.ts
 M apps/backend/src/modulos/modulo_analiticas/controladorAnaliticas.ts
 M apps/backend/src/modulos/modulo_analiticas/servicioBonoExtracurricular.ts
 M apps/backend/src/modulos/modulo_analiticas/servicioExportacionXlsxCalificaciones.ts
 M apps/backend/src/modulos/modulo_analiticas/validacionesAnaliticas.ts
 M apps/backend/src/modulos/modulo_autenticacion/controladorAutenticacion.ts
 M apps/backend/src/modulos/modulo_autenticacion/middlewareAutenticacion.ts
 M apps/backend/src/modulos/modulo_autenticacion/middlewarePermisos.ts
 M apps/backend/src/modulos/modulo_autenticacion/rutasAutenticacion.ts
 M apps/backend/src/modulos/modulo_autenticacion/servicioTokens.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/controladorBancoPreguntas.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/validacionesBancoPreguntas.ts
 M apps/backend/src/modulos/modulo_calificacion/controladorCalificacion.ts
 M apps/backend/src/modulos/modulo_calificacion/validacionesCalificacion.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/controladorIngestaPdfOmr.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/infra/imagenProcesamientoCanonico.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/infra/qrReferenciaPdf.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/omr/decision/estadoRespuesta.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/politicaAutoCalificacionOmr.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/rutasEscaneoOmr.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/servicioOmrCv.ts
 M apps/backend/src/modulos/modulo_escaneo_omr/validacionesOmr.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generacionPlantillas.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/controladorListadoGenerados.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/domain/qrExamen.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/domain/recoveryManifest.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/index.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/infra/pdfKitRenderer.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/controladorIntegracionesClassroom.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/rutasEvaluacionesClassroom.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.ts
 M apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts
 M apps/backend/src/modulos/modulo_recuperacion_examenes/servicioRecuperacionExamenes.ts
 M apps/backend/src/modulos/modulo_sincronizacion_nube/controladorSincronizacion.ts
 M apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.ts
 M apps/backend/src/modulos/modulo_sincronizacion_nube/rutasSincronizacionNube.ts
 M apps/backend/src/modulos/modulo_sincronizacion_nube/validacionesSincronizacion.ts
 M apps/backend/src/modulos/modulo_vinculacion_entrega/controladorVinculacionEntrega.ts
 M apps/backend/src/modulos/modulo_vinculacion_entrega/validacionesVinculacion.ts
 M apps/backend/tests/analiticas.xlsx.sv.contract.test.ts
 M apps/backend/tests/autenticacionServicios.test.ts
 M apps/backend/tests/bancoPreguntas.controlador.test.ts
 M apps/backend/tests/calificacion.omr.payload.test.ts
 M apps/backend/tests/calificacion.persistencia.test.ts
 M apps/backend/tests/calificacion.test.ts
 M apps/backend/tests/integracion/_flujoDocenteHelper.ts
 M apps/backend/tests/integracion/classroom.v2.test.ts
 M apps/backend/tests/integracion/flujoExamen.test.ts
 M apps/backend/tests/integracion/omrJobsWorkflow.test.ts
 M apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
 M apps/backend/tests/integracion/qrEscaneoOmr.test.ts
 M apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
 M apps/backend/tests/listaFisicaParcial2.test.ts
 M apps/backend/tests/listaFisicaParcial2.validaciones.test.ts
 M apps/backend/tests/omr.consenso.robusto.test.ts
 M apps/backend/tests/omr.estado-respuesta.test.ts
 M apps/backend/tests/omr.geometry.reference.test.ts
 M apps/backend/tests/omr.jobs.policy.test.ts
 M apps/backend/tests/omr.politicaAutoCalificacion.test.ts
 M apps/backend/tests/omr.test.ts
 M apps/backend/tests/pdf.canonico.test.ts
 M apps/backend/tests/pdf.layout.visual.guard.test.ts
 M apps/backend/tests/pdf.paridad.test.ts
 M apps/backend/tests/qr.examen.test.ts
 M apps/backend/tests/recovery.manifest.test.ts
 M apps/backend/tests/rutasSalud.test.ts
 M apps/backend/tests/servicioClassroomGoogle.test.ts
 M apps/backend/tests/sincronizacion.snapshot.test.ts
 M apps/backend/tests/utils/sqliteTestDatabase.ts
 M apps/backend/tests/variantes.test.ts
 M apps/backend/tests/vinculacionEntrega.controlador.test.ts
 M apps/frontend/Dockerfile
 M apps/frontend/package.json
 M apps/frontend/src/App.tsx
 M apps/frontend/src/apps/app_docente/AppDocente.tsx
 M apps/frontend/src/apps/app_docente/CentroClassroom.tsx
 M apps/frontend/src/apps/app_docente/ClassroomEnCalificaciones.tsx
 M apps/frontend/src/apps/app_docente/ConsultaCalificaciones.tsx
 M apps/frontend/src/apps/app_docente/ExtraordinariosCalificaciones.tsx
 M apps/frontend/src/apps/app_docente/GuiaCalificacionesVisual.tsx
 M apps/frontend/src/apps/app_docente/SeccionBanco.helpers.ts
 M apps/frontend/src/apps/app_docente/SeccionBanco.tsx
 M apps/frontend/src/apps/app_docente/SeccionCalificaciones.tsx
 M apps/frontend/src/apps/app_docente/SeccionCalificar.tsx
 M apps/frontend/src/apps/app_docente/SeccionClassroomSync.tsx
 M apps/frontend/src/apps/app_docente/SeccionCuenta.tsx
 M apps/frontend/src/apps/app_docente/SeccionInstantaneaLocal.tsx
 M apps/frontend/src/apps/app_docente/SeccionPlantillas.tsx
 M apps/frontend/src/apps/app_docente/SeccionRegistroEntrega.tsx
 M apps/frontend/src/apps/app_docente/SeccionSincronizacion.tsx
 M apps/frontend/src/apps/app_docente/features/banco/components/BancoAjustePreguntas.tsx
 M apps/frontend/src/apps/app_docente/features/banco/components/BancoGestionTemas.tsx
 M apps/frontend/src/apps/app_docente/features/plantillas/archivoOmr.ts
 M apps/frontend/src/apps/app_docente/features/plantillas/components/PlantillasHistorialLotes.tsx
 M apps/frontend/src/apps/app_docente/features/plantillas/components/PlantillasOmrWorkflow.tsx
 M apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasGeneradosActions.ts
 M apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasOmrActions.ts
 M apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasPreviewActions.ts
 M apps/frontend/src/apps/app_docente/tipos.ts
 M apps/frontend/src/servicios_api/clienteApi.ts
 M apps/frontend/src/servicios_api/clienteComun.ts
 M apps/frontend/src/styles.css
 M apps/frontend/src/styles/cards.css
 M apps/frontend/src/styles/screens.css
 M apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
 M apps/frontend/src/ui/version/versionInfo.ts
 M apps/frontend/tests/bancoGestionTemas.test.tsx
 M apps/frontend/tests/centroClassroom.behavior.test.tsx
 M apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx
 M apps/frontend/tests/clienteComun.test.ts
 M apps/frontend/tests/plantillas.hooks.test.tsx
 M apps/frontend/tests/plantillasOmrWorkflow.test.tsx
 M apps/frontend/tests/seccionCalificaciones.resumen.test.tsx
 M apps/frontend/tests/seccionCalificar.test.tsx
 M apps/frontend/tests/seccionClassroom.test.tsx
 M apps/frontend/tests/seccionCuenta.test.tsx
 M apps/frontend/tests/updateAvailabilityBanner.test.tsx
 M apps/frontend/vite.config.ts
 M docker-compose.yml
 M docs/INSTANCE_LIFECYCLE.md
 M docs/specs/SPEC-042_diseno_produccion_examenes_omr.spec.md
 M docs/specs/SPEC-043_entrega_recepcion_acordeon.spec.md
 M docs/specs/SPEC-059_consulta_calificaciones_por_alumno.spec.md
 M docs/specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md
 M docs/specs/SPEC-070_api_first_automatizacion_docente.spec.md
 M docs/specs/SPEC-071_ingesta_clasificacion_lotes_omr.spec.md
 M docs/specs/SPEC-094_runtime_windows_nativo_sin_powershell.spec.md
 M docs/specs/installer-hub-cleanup-on-failure.spec.md
 M package.json
 M packaging/app-host/App.xaml.cs
 M packaging/app-host/MainWindow.xaml.cs
 M packaging/wix/README.md
 M scripts/api/CRUD_CATALOG.md
 M scripts/api/README.md
 M scripts/api/RESOURCE_LIFECYCLE.md
 M scripts/api/evaluapro-client.mjs
 M scripts/api/generate-openapi.mjs
 M scripts/api/openapi.json
 M scripts/build-msi.ps1
 M scripts/detect-host-ip.mjs
 M scripts/generate-installation-manifest.ps1
 M scripts/icons/README.md
 M scripts/installer-burn/InstallerBurnHelper.ps1
 M scripts/installer-burn/modules/InstallerHubPayload.psm1
 M scripts/installer-burn/modules/OperationalConfig.psm1
 M scripts/launcher-broker.ps1
 M scripts/launcher-dashboard.mjs
 M scripts/launcher-tray.ps1
 M scripts/start-docente-native.mjs
 M scripts/start-tray.mjs
 M scripts/tests/app-host-health.contract.test.mjs
 M scripts/tests/evaluapro-client.test.mjs
 M scripts/tests/installer-hub-architecture.contract.test.mjs
 M scripts/tests/installer-hub-contract.test.mjs
 M scripts/tests/native-startup.contract.test.mjs
 M scripts/wait-api.mjs
?? apps/backend/pnpm-workspace.yaml
?? apps/backend/src/modulos/modulo_autenticacion/controladorApiDelegado.ts
?? apps/backend/src/modulos/modulo_autenticacion/servicioApiDelegado.ts
?? apps/backend/src/modulos/modulo_autenticacion/validacionesApiDelegado.ts
?? apps/backend/src/modulos/modulo_calificacion/detectorBonoGuiaEstudio.ts
?? apps/backend/src/modulos/modulo_escaneo_omr/infra/agruparPaginasPorIntentoOmr.ts
?? apps/backend/src/modulos/modulo_escaneo_omr/infra/prepararAutocalificacionOmr.ts
?? apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.ts
?? apps/backend/src/modulos/modulo_sincronizacion_nube/middlewareInstantaneaLocal.ts
?? apps/backend/tests/autenticacionApiDelegado.test.ts
?? apps/backend/tests/calificacion.bono.test.ts
?? apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts
?? apps/backend/tests/omr.intentos.repetidos.test.ts
?? apps/backend/tests/omr.prepararAutocalificacion.test.ts
?? apps/frontend/src/apps/app_docente/GestionApiLocal.tsx
?? apps/frontend/src/apps/app_docente/VisorActividadesClassroom.tsx
?? apps/frontend/src/ui/version/RuntimeEnvironmentRibbon.tsx
?? apps/frontend/tests/RuntimeEnvironmentRibbon.test.tsx
?? apps/frontend/tests/archivoOmr.test.ts
?? apps/frontend/tests/gestionApiLocal.test.tsx
?? apps/frontend/tests/visorActividadesClassroom.test.tsx
?? docs/handoff/sesiones/2026-10-23/
?? docs/specs/SPEC-100_barajeo-y-diversidad-de-examenes.spec.md
?? docs/specs/SPEC-101_temas_classroom_por_actividad.spec.md
?? docs/specs/SPEC-102_taxonomia_banco_temario.spec.md
?? docs/specs/SPEC-103_puente_api_local_seguro.spec.md
?? docs/specs/SPEC-115_instantaneas_local_streaming.spec.md
?? docs/specs/SPEC-116_cotejo_artefacto_pdf_omr.spec.md
?? docs/specs/SPEC-117_calificacion_automatica_local_omr.spec.md
?? docs/specs/SPEC-118_integridad-clave-en-renderizado-examen.spec.md
?? docs/specs/SPEC-119_bandeja-nativa-inicio-automatico.spec.md
?? docs/specs/SPEC-127_omr_recuperacion_qr_geometria_en_ingesta.spec.md
?? packaging/app-host/NativeTrayIcon.cs
?? packaging/app-host/ShortcutReconciler.cs
?? scripts/api/credential-manager.ps1
?? scripts/api/credential-store.windows.mjs
?? scripts/api/sesion-local.mjs
?? scripts/migrate-api-local-credentials-sqlite.mjs
?? scripts/migrate-banco-taxonomia-temario-sqlite.mjs
?? scripts/runtime-profiles.mjs
?? scripts/tests/app-host-tray-lifecycle.contract.test.mjs
?? scripts/tests/migrate-api-local-credentials-sqlite.test.mjs
?? scripts/tests/migrate-banco-taxonomia-temario-sqlite.test.mjs
?? scripts/tests/omr-delegated-openapi.test.mjs
?? scripts/tests/runtime-profiles.test.mjs
?? work/
?? worktrees/
```

## Siguiente paso recomendado
- Reanalizar el lote completo en QA aislado con el build exacto, reconciliar identidades/páginas/respuestas contra la clave sin escribir calificaciones y luego validar la instalación física.

## Artefactos generados
- docs/handoff/sesiones/2026-12-19/omr-ocr-qr-stabilization-20261219-a1.json
- docs/handoff/sesiones/2026-12-19/omr-ocr-qr-stabilization-20261219-a1.md

## Completitud semantica
- isComplete: false
- Pendientes: reanalizar y reconciliar el lote completo en QA aislado con el build exacto; comprobar cada folio/variante/respuesta contra la clave sin escribir calificaciones; validar instalación y prueba física de impresión/escaneo.

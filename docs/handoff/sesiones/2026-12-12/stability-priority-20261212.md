# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: stability-priority-20261212
- parentSessionId: -
- status: final
- generatedAt: 2026-12-12T20:56:32.286Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: assistant
- channel: API

## Solicitud
- Estabiliza el sistema por prioridad, avanza poco a poco, evita regresiones y verifica las specs.

## Objetivo
- Cerrar un corte incremental de estabilización en OMR, paquetes PDF, instantáneas, host local y actualización/rollback con evidencia focal y límites explícitos.

## Alcance
- Prioridad 0: cierre OMR fail-closed conforme a SPEC-182 REQ-007.
- Prioridad 1: integridad/recuperación de lotes PDF y neutralidad de clave conforme a SPEC-068 y SPEC-149.
- Prioridad 1: snapshot local cifrado en streaming conforme a SPEC-147.
- Prioridad 2: ciclo de vida de host, staging, actualización y rollback conforme a SPEC-083 y SPEC-176.

## Restricciones
- Preservar el cierre OMR exacto y la validación productiva; corregir fixtures incompatibles, no relajar contratos.
- Mantener protocolo binario de snapshots y evitar dependencias nuevas.
- No desplegar, publicar ni escribir calificaciones o datos docentes reales.
- No afirmar validación global, E2E de instalación o captura OMR física si no se ejecutaron.

## Acciones
- [ok] diagnostico: El cierre OMR positivo falló porque el fixture directo omitía el QR firmado observado por página. (2026-12-12T20:55:21.628Z)
- [ok] cambio: El fixture OMR conserva resultado.qrTexto desde el manifiesto firmado y se actualizó la evidencia de SPEC-182. (2026-12-12T20:55:21.628Z)
- [ok] diagnostico: La suite de recuperación PDF rechazó en preview un fixture fijo de 40 reactivos para dos páginas, según el contrato de no emitir parciales. (2026-12-12T20:55:21.628Z)
- [ok] cambio: Se ajustó el fixture de recuperación a 8 reactivos; no se cambió el renderer PDF. (2026-12-12T20:55:21.628Z)
- [ok] cambio: La importación local antepone el prefijo de protocolo con Blob, eliminando el ArrayBuffer y Uint8Array del tamaño total. (2026-12-12T20:55:21.628Z)
- [ok] cambio: Se añadieron pruebas de limpieza del middleware ante finish, close e interrupción; SPEC-147 REQ-004 refleja la evidencia focal. (2026-12-12T20:55:21.628Z)
- [ok] validacion: Se ejecutaron pruebas focales OMR/PDF/snapshot/host/installer, typecheck, lint, build docente, SDD, documentación y guards. (2026-12-12T20:55:21.628Z)
- [ok] validacion: La auditoría de políticas final pasó después de actualizar la evidencia de SPEC-147 y SPEC-176; incluye pipeline, release, traceability, handoff y SDD. (2026-12-12T20:56:32.286Z)

## Archivos leidos
- AGENTS.md
- .agents/skills/xadiva-change-lifecycle/SKILL.md
- .agents/skills/xadiva-omr-e2e/SKILL.md
- docs/specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md
- docs/specs/SPEC-147_instantaneas_local_streaming.spec.md
- docs/specs/SPEC-148_cotejo_artefacto_pdf_omr.spec.md
- docs/specs/SPEC-149_integridad-clave-en-renderizado-examen.spec.md
- docs/specs/SPEC-182_catalogo_decisiones_y_cierre_seguro_omr.spec.md
- docs/specs/SPEC-083_host-lifecycle-resilience.spec.md
- docs/specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md
- apps/frontend/src/apps/app_docente/SeccionInstantaneaLocal.tsx
- apps/backend/src/modulos/modulo_sincronizacion_nube/middlewareInstantaneaLocal.ts
- apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
- apps/backend/tests/sincronizacion.upload.middleware.test.ts
- apps/backend/tests/sincronizacion.snapshot.test.ts
- apps/frontend/tests/seccionInstantaneaLocal.test.tsx
- apps/frontend/tests/clienteApi.test.tsx
- scripts/tests/installer-update-staging.contract.test.mjs
- scripts/tests/installer-hub-lifecycle-contract.test.mjs

## Archivos cambiados
- apps/backend/tests/integracion/omrJobsWorkflow.test.ts
- apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
- apps/frontend/src/apps/app_docente/SeccionInstantaneaLocal.tsx
- apps/frontend/src/apps/app_docente/SeccionSincronizacion.tsx
- apps/frontend/tests/clienteApi.test.tsx
- apps/frontend/tests/seccionInstantaneaLocal.test.tsx
- docs/release/evidencias/1.2.32/ci-installer-candidate-46771714621.md
- docs/release/evidencias/1.2.32/rollback_readiness.json
- docs/specs/SPEC-147_instantaneas_local_streaming.spec.md
- docs/specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md
- docs/specs/SPEC-182_catalogo_decisiones_y_cierre_seguro_omr.spec.md
- apps/backend/tests/sincronizacion.upload.middleware.test.ts

## Validacion ejecutada
- omr_suite_pre_fixture: `npm -C apps/backend test -- tests/omr.politicaAutoCalificacion.test.ts tests/calificacion.omr.lote.test.ts tests/integracion/omrJobsWorkflow.test.ts` -> falla (exitCode=1, duracionMs=357220)
  resultado: 72/73; el único fallo fue el fixture positivo sin QR observado. Otros 19 casos del workflow pasaron.
- omr_cierre_focal: `npm -C apps/backend test -- tests/integracion/omrJobsWorkflow.test.ts -t "finaliza idempotentemente un job persistido"` -> ok (exitCode=0, duracionMs=8318)
  resultado: 1/1 aprobada tras incluir el QR firmado observado por página.
- omr_politica: `npm -C apps/backend test -- tests/omr.job-finalization.policy.test.ts` -> ok (exitCode=0, duracionMs=1772)
  resultado: 17/17 aprobadas.
- recovery_pre_fixture: `npm -C apps/backend test -- tests/integracion/recoveryBundleGeneracion.test.ts tests/pdf.lote.integridad.test.ts` -> falla (exitCode=1, duracionMs=24720)
  resultado: Recovery 4/4 falló por 409 al preview con 40 reactivos; integridad PDF pasó 4/4.
- recovery_post_fixture: `npm -C apps/backend test -- tests/integracion/recoveryBundleGeneracion.test.ts tests/pdf.lote.integridad.test.ts` -> ok (exitCode=0, duracionMs=14380)
  resultado: 2 archivos, 8/8 aprobadas con fixture dentro de capacidad.
- pdf_paridad_layout: `npm -C apps/backend test -- tests/pdf.paridad.test.ts tests/pdf.layout.visual.guard.test.ts` -> ok (exitCode=0, duracionMs=127090)
  resultado: 59/59 aprobadas.
- snapshot_integridad: `npm -C apps/backend test -- tests/sincronizacion.snapshot.test.ts tests/sincronizacion.backupMeta.test.ts` -> ok (exitCode=0, duracionMs=16390)
  resultado: 17 aprobadas y 1 omitida (opt-in 66 MiB).
- snapshot_upload_middleware: `npm -C apps/backend test -- tests/sincronizacion.upload.middleware.test.ts` -> ok (exitCode=0, duracionMs=407)
  resultado: 3/3: chunks y cleanup en finish, close e interrupción de entrada.
- snapshot_66_mib: `EVALUAPRO_BACKUP_STREAMING_LARGE=1 npm -C apps/backend test -- tests/sincronizacion.snapshot.test.ts -t "mayor de 65 MiB"` -> ok (exitCode=0, duracionMs=5600)
  resultado: 1/1 aprobada; 11 pruebas omitidas por el filtro.
- snapshot_frontend_api: `npm -C apps/frontend test -- tests/seccionInstantaneaLocal.test.tsx tests/sincronizacion.behavior.test.tsx tests/clienteApi.test.tsx` -> ok (exitCode=0, duracionMs=2140)
  resultado: 3 archivos, 29/29; Blob preserva encabezado y archivo sin buffer JS total.
- host_lifecycle: `npm -C apps/backend test -- tests/arranqueApiDocenteLocal.test.ts tests/rutasSalud.test.ts` -> ok (exitCode=0, duracionMs=3960)
  resultado: 2 archivos, 16/16 aprobadas.
- installer_update_native_startup: `node --test scripts/tests/installer-update-staging.contract.test.mjs scripts/tests/native-startup.contract.test.mjs` -> ok (exitCode=0, duracionMs=75)
  resultado: 12/12 contratos aprobados.
- installer_lifecycle_rollback: `node --test scripts/tests/installer-hub-lifecycle-contract.test.mjs` -> ok (exitCode=0, duracionMs=248)
  resultado: 31/31 contratos aprobados; cubre rollback y recuperación de payload.
- apphost_shutdown: `node --test scripts/tests/app-host-shutdown.contract.test.mjs` -> ok (exitCode=0, duracionMs=73)
  resultado: 13/13 contratos aprobados.
- backend_typecheck: `npm -C apps/backend run typecheck` -> ok (exitCode=0, duracionMs=0)
  resultado: TypeScript y Prisma Client pasaron en ejecución final; duración no capturada.
- backend_lint: `npm -C apps/backend run lint` -> ok (exitCode=0, duracionMs=0)
  resultado: ESLint sin errores ni warnings; duración no capturada.
- frontend_typecheck: `npm -C apps/frontend run typecheck` -> ok (exitCode=0, duracionMs=0)
  resultado: TypeScript pasó y el build docente finalizó.
- frontend_lint: `npm -C apps/frontend run lint` -> ok (exitCode=0, duracionMs=0)
  resultado: ESLint pasó dentro del build docente.
- frontend_build_docente: `npm -C apps/frontend run build:docente` -> ok (exitCode=0, duracionMs=0)
  resultado: Build/guard de bundle OK; contraste WCAG 2.x 103/103 PASS.
- sdd_docs: `npm run sdd:audit; npm run docs:check` -> ok (exitCode=0, duracionMs=0)
  resultado: 151 specs; estructura/trazabilidad válida y docs check OK.
- policy_audit_pre_final_spec: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=0)
  resultado: Pipeline, gates de política, traceability, handoff y SDD pasaron antes de actualizar la evidencia de SPEC-176.
- ci_policy_audit_final: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=0)
  resultado: Exit 0 tras las últimas actualizaciones de specs; pipeline contract, políticas de release/seguridad, traceability, handoff y SDD pasaron. Tiempo global no capturado.

## Decisiones
- Mantener el cierre OMR exacto y fail-closed; la falla inicial era un fixture sintético que omitía un dato observado obligatorio.
- Mantener el rechazo del renderer a conjuntos fijos incompletos; corregir el fixture, no relajar la regla.
- Conservar el framing binario de snapshots y usar Blob para evitar una segunda copia JS de tamaño completo.
- Tratar las suites de installer como contratos locales, no como prueba de build Release o upgrade instalado.
- Este corte aporta evidencia focal; no certifica estabilidad global.

## Supuestos
- El candidato es la rama local main en commit 2e1d3c6a dentro del worktree aislado; no equivale a la app instalada ni a main remoto.
- Todos los escenarios de los tests son sintéticos y aislados.

## Riesgos abiertos
- La suite OMR integrada completa no se repitió tras el cambio de fixture; la prueba positiva pasó 1/1.
- No hay evidencia gold/blind física independiente; el gate global de autocalificación permanece cerrado.
- SPEC-147 REQ-001/002/005 cubre artefacto 66 MiB, pero el máximo 2 GiB y memoria pico no se midieron; REQ-004 tiene pruebas focales sin E2E HTTP.
- SPEC-176 contratos focales pasan, pero build Release del helper WiX y E2E de upgrade en raíz QA quedan pendientes.
- SPEC-068 REQ-005/009 y QA con lotes reales siguen pendientes.
- No se desplegó ni publicó; dos documentos históricos de release muestran ruido CRLF/LF sin cambio semántico.

## Estado del arbol
```txt
M apps/backend/tests/integracion/omrJobsWorkflow.test.ts
 M apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
 M apps/frontend/src/apps/app_docente/SeccionInstantaneaLocal.tsx
 M apps/frontend/src/apps/app_docente/SeccionSincronizacion.tsx
 M apps/frontend/tests/clienteApi.test.tsx
 M apps/frontend/tests/seccionInstantaneaLocal.test.tsx
 M docs/release/evidencias/1.2.32/ci-installer-candidate-46771714621.md
 M docs/release/evidencias/1.2.32/rollback_readiness.json
 M docs/specs/SPEC-147_instantaneas_local_streaming.spec.md
 M docs/specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md
 M docs/specs/SPEC-182_catalogo_decisiones_y_cierre_seguro_omr.spec.md
?? apps/backend/tests/sincronizacion.upload.middleware.test.ts
```

## Siguiente paso recomendado
- Priorizar las brechas con mayor impacto: build/E2E de actualización en QA aislado, engrapado y descarga 401 de SPEC-068, y evidencia OMR gold/blind antes de abrir el gate.

## Artefactos generados
- docs/handoff/sesiones/2026-12-12/stability-priority-20261212.json
- docs/handoff/sesiones/2026-12-12/stability-priority-20261212.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

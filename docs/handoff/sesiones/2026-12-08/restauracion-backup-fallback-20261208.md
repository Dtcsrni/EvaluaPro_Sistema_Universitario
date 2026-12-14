# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: restauracion-backup-fallback-20261208
- parentSessionId: -
- status: final
- generatedAt: 2026-12-08T09:39:39.721Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: assistant
- channel: API

## Solicitud
- Demostrar el respaldo local aislado y corregir el desajuste de ruta de artefactos en instantáneas.

## Objetivo
- Alinear las instantáneas con el almacenamiento de PDF y demostrar que una copia local de la base, artefactos y configuración instalada puede restaurarse y arrancar con el backend candidato sin tocar producción.

## Alcance
- Resolvedor compartido de directorio de exámenes
- Pruebas focales y SPEC-147
- Respaldo/restauración SQLite, 38 PDF y configuración instalada
- Arranque aislado del backend con entorno sintético

## Restricciones
- No modificar ni reiniciar el runtime docente activo.
- No cargar .env ni credenciales productivas en QA.
- No modificar materias reales ni usar Classroom.
- No crear instalador ni publicar; dejar spa.traineddata intacto.

## Acciones
- [ok] backup: Respaldé mediante SQLite Backup API y verifiqué integridad, relaciones, artefactos y configuración por SHA-256/EFS. (2026-12-08T09:39:15.098Z)
- [ok] fix: Centralicé el resolvedor de artefactos para que almacenamiento y snapshots compartan fallback y override. (2026-12-08T09:39:15.098Z)
- [ok] restore-smoke: Arranqué la API candidata en una copia adicional aislada y consulté readiness/version. (2026-12-08T09:39:15.098Z)

## Archivos leidos
- apps/backend/src/infraestructura/archivos/almacenLocal.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.ts
- apps/backend/tests/sincronizacion.snapshot.test.ts
- docs/specs/SPEC-147_instantaneas_local_streaming.spec.md

## Archivos cambiados
- apps/backend/src/infraestructura/archivos/almacenLocal.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.ts
- apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.ts
- apps/backend/tests/sincronizacion.snapshot.test.ts
- docs/specs/SPEC-147_instantaneas_local_streaming.spec.md
- docs/handoff/sesiones/2026-12-08/restauracion-backup-fallback-20261208.json
- docs/handoff/sesiones/2026-12-08/restauracion-backup-fallback-20261208.md

## Validacion ejecutada
- snapshot_focused_tests: `npm -C apps/backend run test -- tests/sincronizacion.snapshot.test.ts` -> ok (exitCode=0, duracionMs=19240)
  resultado: 11 aprobadas, 1 omitida; incluye fallback predeterminado RED/GREEN y override.
- backend_lint_focal: `npx eslint apps/backend/src/infraestructura/archivos/almacenLocal.ts apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.ts apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.ts apps/backend/tests/sincronizacion.snapshot.test.ts --max-warnings=0` -> ok (exitCode=0, duracionMs=4365)
  resultado: Sin errores ni advertencias.
- backend_typecheck: `npm -C apps/backend run typecheck` -> ok (exitCode=0, duracionMs=5045)
  resultado: Prisma Client generado; TypeScript sin errores.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=2331)
  resultado: 8/8 contratos de exclusión aprobados; deuda validada.
- sdd_audit: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=1248)
  resultado: Todas las especificaciones válidas.
- pipeline_contract: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=2885)
  resultado: Contrato aprobado; 94/94 pruebas. Un fallo aparece solo en fixture que verifica el cierre ante QA fallido.
- traceability_tests: `npm run test:ia:traceability` -> ok (exitCode=0, duracionMs=952)
  resultado: 7/7 pruebas aprobadas.
- handoff_tests: `npm run test:ia:handoff` -> ok (exitCode=0, duracionMs=772)
  resultado: 11/11 pruebas aprobadas.
- restore_file_parity: `Auditoría local de hashes de respaldo/restauración` -> ok (exitCode=0, duracionMs=10000)
  resultado: 38 PDF y 11 archivos de configuración instalados coinciden por SHA-256; EFS activo.
- restore_candidate_smoke: `Harness backend aislado con DB restaurada y entorno sintético` -> ok (exitCode=0, duracionMs=4744)
  resultado: API candidata 1.2.34: readiness 200 y version 200; 0 referencias a rutas productivas, SQLite íntegra, 0 violaciones FK.
- runtime_read_only_probe: `GET local salud/version API y estado Hub` -> ok (exitCode=0, duracionMs=547)
  resultado: Instalación 1.2.33, build 47e8582d-cfdf-42dd-93fa-ace26bc8ff43; Hub 1.2.33 idle; HTTP 200.

## Decisiones
- La ruta de adjuntos debe depender del mismo resolvedor que usa la generación de PDF, no de la ubicación de SQLite.
- La configuración instalada se conserva en un suplemento propio; el manifiesto anterior contenía configuración del checkout 1.2.34.
- Los 73 PDF faltantes pertenecen a periodos archivados y ya faltaban en la fuente; se conserva ese estado sin reconstruir ni reasignar.
- No se instala ni empaqueta hasta completar pruebas locales de estabilidad y gates de release.

## Supuestos
- La restauración local EFS sirve para reversión en este mismo Windows; no se ha probado recuperación EFS en otra máquina.

## Riesgos abiertos
- Los secretos reales de .env se conservaron cifrados y se verificaron por hash, pero no se cargaron en el clon.
- No se validaron GUI, OMR físico, flujos docentes completos, Classroom ni rollback de renombre/rutas.
- No se probó el instalador ni la versión estable final.

## Estado del arbol
```txt
M apps/backend/src/infraestructura/archivos/almacenLocal.ts
 M apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.ts
 M apps/backend/src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.ts
 M apps/backend/tests/sincronizacion.snapshot.test.ts
 M docs/specs/SPEC-147_instantaneas_local_streaming.spec.md
?? apps/backend/spa.traineddata
```

## Siguiente paso recomendado
- Continuar con pruebas locales modulares de los cinco flujos docentes y reversibilidad del cambio de marca/rutas; preparar instalador solo tras los gates completos.

## Artefactos generados
- Evidencia privada de respaldo/restauración EFS; sin PII ni credenciales.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

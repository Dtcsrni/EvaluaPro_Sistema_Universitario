# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: omr-autograding-integrity-20261129
- parentSessionId: -
- status: final
- generatedAt: 2026-11-29T21:06:49.310Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: assistant
- channel: local

## Solicitud
- Diagnosticar fallo de verificación QR en lotes OMR reales y comprobar guardas de autocalificación sin escribir notas.

## Objetivo
- Identificar causa reproducible de firmas QR inválidas y determinar si el estado local permite autocalificar ambos lotes con seguridad.

## Alcance
- QR firmados de 644A8439 y 457C4C74
- migración de claves OMR del instalador
- runtime local EvaluaPro
- pruebas OMR vigentes TV4

## Restricciones
- Solo lectura para datos reales; ninguna nota fue escrita.
- No divulgar JWT, QR completos, respuestas ni datos personales.
- No instalar artefactos unsigned ni publicar 1.2.30.
- Mantener cerrado el gate de piloto si falta verdad terreno suficiente.

## Acciones
- [ok] validation: Pruebas OMR focalizadas: 6 archivos y 126 casos aprobados; huella OMR aprobada. (2026-11-29T20:45:00.000Z)
- [ok] validation: Pruebas de migración installer: 2 casos aprobados, incluido JWT histórico como candidato y clave activa independiente. (2026-11-29T20:45:00.000Z)
- [falla] read: API local autenticada: 14 exámenes, 28 páginas QR metadata; 28 se parsean, 0 firmas válidas con JWT instalado. (2026-11-29T20:45:00.000Z)
- [falla] read: Verificación visual directa: 9 QR decodificados de 29 páginas; ninguno valida con JWT instalado ni JWT del checkout canónico. (2026-11-29T20:45:00.000Z)
- [falla] read: Runtime local responde HTTP 200, pero API y software instalado permanecen en 1.2.25; configuración activa no contiene clave/keyring OMR. (2026-11-29T20:45:00.000Z)
- [falla] read: Revisado .env del worktree histórico adicional: tampoco contiene keyId, secreto ni keyring OMR; las 9 firmas visualmente decodificadas siguen sin validar. (2026-11-29T21:01:01.000Z)
- [ok] validation: Revalidación elevada confirma mismo proceso AppHost y HTTP 200 en API/UI/Hub; el error de conexión visto en contexto no elevado no prueba una parada de la app. (2026-11-29T21:01:01.000Z)
- [ok] read: Consulta del registro Application no encontró eventos 1000 de crash de EvaluaPro o Node en las últimas cuatro horas. (2026-11-29T21:01:01.000Z)
- [ok] validation: La integración calificacion.omr.payload pasó 14/14; QR con firma inválida devuelve OMR_QR_FIRMA_INVALIDA y count de calificaciones del examen queda en cero. (2026-11-29T21:06:47.000Z)
- [ok] validation: npm run lint, npm run typecheck, npm run sdd:audit y npm run test:tdd:enforcement:ci pasaron. (2026-11-29T21:06:47.000Z)

## Archivos leidos
- AGENTS.md
- README.md
- docs/README.md
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/POLITICA_SDD.md
- docs/specs/SPEC-117_calificacion_automatica_local_omr.spec.md
- apps/backend/src/configuracion.ts
- apps/backend/src/modulos/modulo_generacion_pdf/domain/qrExamen.ts
- scripts/installer-burn/modules/OperationalConfig.psm1
- apps/backend/tests/qr.examen.test.ts
- apps/backend/tests/omr.tv4.real-lot-replay.test.ts
- scripts/tests/installer-hub-contract.test.mjs
- C:\Users\evega\Documents\EvaluaPro\worktrees\stabilize-latest-20261122\.env
- packaging/app-host/App.xaml.cs
- scripts/launcher-dashboard.mjs

## Archivos cambiados
- apps/backend/tests/calificacion.omr.payload.test.ts
- docs/specs/SPEC-117_calificacion_automatica_local_omr.spec.md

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=4513)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (2.6376ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (614.7519ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (572.6777ms) | ... | npm notice run evaluapro@1.2.30 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=2003)
  resultado: [docs] ok | npm notice run evaluapro@1.2.30 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- No usar JWT como sustituto de una clave OMR histórica sin validar la firma.
- No aflojar el gate ni persistir calificaciones mientras los QR esperados no autentiquen.
- No hay evidencia que justifique editar el código fuente: las pruebas de migración ya cubren instalación histórica y la clave de los QR reales falta en la instalación.
- No atribuir la caída de conexión a un cierre de la aplicación: el mismo PID seguía vivo y volvió a responder en la comprobación elevada.
- Se añadió una aserción de persistencia nula al contrato de rechazo de firma inválida; no se modificó lógica de producción.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- La clave OMR histórica que firmó los QR no se encuentra en el .env instalado, el .env del checkout canónico ni las copias locales de configuración inspeccionadas.
- La política de piloto real continúa cerrada porque no existe un reporte aprobado con capturas etiquetadas independientemente suficientes.
- Un instalador 1.2.30 local existe unsigned; instalación/publicación no realizada.
- La clave que firmó QR-H1-V1 no está en ninguno de los tres archivos .env disponibles; no se puede inferir ni regenerar desde las firmas.

## Estado del arbol
```txt
M apps/backend/tests/calificacion.omr.payload.test.ts
 M docs/specs/SPEC-117_calificacion_automatica_local_omr.spec.md
?? .tmp/
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-11-29/omr-autograding-integrity-20261129.json
?? docs/handoff/sesiones/2026-11-29/omr-autograding-integrity-20261129.md
?? docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.json
?? docs/handoff/sesiones/2026-11-29/omr-differential-coverage-20261129.md
?? docs/handoff/sesiones/2026-11-29/sesion-2026-11-29T20-47-02.566Z.json
?? docs/handoff/sesiones/2026-11-29/sesion-2026-11-29T20-47-02.566Z.md
```

## Siguiente paso recomendado
- Recuperar de una copia segura el .env vigente cuando se generaron los lotes o el keyring OMR histórico; validar firmas en memoria. Si no existe, detener recuperación automática y definir revisión humana de evidencia por separado.

## Artefactos generados
- Sin artefactos generados.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

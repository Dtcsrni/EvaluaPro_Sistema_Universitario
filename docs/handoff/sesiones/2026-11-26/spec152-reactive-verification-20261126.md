# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: spec152-reactive-verification-20261126
- parentSessionId: -
- status: final
- generatedAt: 2026-11-26T06:39:37.184Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: assistant
- channel: desktop

## Solicitud
- Evitar que claves erróneas del banco causen calificaciones incorrectas mediante verificación independiente y controles de regresión.

## Objetivo
- Implementar registro de verificación semántica ligado al hash, impedir el uso de reactivos no verificados en publicación y nuevos blueprints, probar los flujos y corregir las skills.

## Alcance
- SPEC-152 aprobada: constancias por versión canónica y legacy
- API, UI de revisión, publicación y blueprint/generación
- Pruebas de regresión para claves, migración, variantes y flujo E2E
- Skills de revisión, creación de examen y calificación

## Restricciones
- No modificar notas históricas ni revisar datos reales del banco
- La evidencia exige una revisión humana independiente; el sistema no puede garantizar por sí mismo la verdad semántica
- No inventar ni exponer secretos de prueba

## Acciones
- [ok] implementation: Agregado registro append-only de verificación semántica, gate por hash, copy-forward transaccional a representación legacy, migración aditiva y bloqueo UI hasta evidenciar revisión. (2026-11-26T06:35:00.000Z)
- [ok] tests: Pruebas focales backend, frontend y E2E pasaron. Runner backend directo no reportó fallas; cobertura instrumentada se detuvo manualmente por lote sin progreso. (2026-11-26T06:36:00.000Z)

## Archivos leidos
- AGENTS.md
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/POLITICA_SDD.md
- docs/POLITICA_ECONOMIA_TOKENS_CODEX.md
- docs/IA_SKILLS_MCP_POLICY.md
- README.md
- docs/README.md
- docs/specs/SPEC-152_verificacion-semantica-claves-reactivos.spec.md
- apps/backend/src/modulos/modulo_banco_preguntas/servicioReactivos.ts
- apps/frontend/src/apps/app_docente/SeccionBanco.tsx

## Archivos cambiados
- .agents/skills/evaluapro-exam-grading/SKILL.md
- .agents/skills/evaluapro-exam-workflow/SKILL.md
- .agents/skills/evaluapro-reactivo-review/SKILL.md
- apps/backend/prisma/schema.prisma
- apps/backend/src/infraestructura/baseDatos/sqlite.ts
- apps/backend/src/modulos/modulo_banco_preguntas/controladorReactivos.ts
- apps/backend/src/modulos/modulo_banco_preguntas/rutasBancoPreguntas.ts
- apps/backend/src/modulos/modulo_banco_preguntas/servicioReactivos.ts
- apps/backend/src/modulos/modulo_banco_preguntas/validacionesBancoPreguntas.ts
- apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
- apps/backend/tests/calificacion.omr.payload.test.ts
- apps/backend/tests/integracion/_flujoDocenteHelper.ts
- apps/backend/tests/integracion/_reactivosHelper.ts
- apps/backend/tests/integracion/archivarExamenGenerado.test.ts
- apps/backend/tests/integracion/calificacionOmrPrioridad.test.ts
- apps/backend/tests/integracion/examenesRetention.test.ts
- apps/backend/tests/integracion/flujoExamen.test.ts
- apps/backend/tests/integracion/omrJobsWorkflow.test.ts
- apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
- apps/backend/tests/integracion/qrEscaneoOmr.test.ts
- apps/backend/tests/integracion/reactivosIngesta.test.ts
- apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
- apps/backend/tests/reactivosContrato.test.ts
- apps/backend/tests/reactivosPublicacionConcurrencia.test.ts
- apps/backend/tests/utils/sqliteTestDatabase.ts
- apps/frontend/src/apps/app_docente/SeccionBanco.tsx
- apps/frontend/tests/banco.refactor.test.tsx
- docs/specs/SPEC-070_api_first_automatizacion_docente.spec.md
- scripts/api/CRUD_CATALOG.md
- scripts/api/README.md
- scripts/api/RESOURCE_LIFECYCLE.md
- scripts/api/evaluapro-client.mjs
- scripts/api/openapi.json
- scripts/tests/evaluapro-client.test.mjs
- tests/gui-responsive/banco-reactivos.spec.ts
- apps/backend/spa.traineddata
- apps/backend/tests/utils/verificarReactivoPrueba.ts
- docs/handoff/sesiones/2026-11-26/
- docs/specs/SPEC-152_verificacion-semantica-claves-reactivos.spec.md
- scripts/migrate-reactivo-verificaciones-sqlite.mjs
- scripts/tests/migrate-reactivo-verificaciones-sqlite.test.mjs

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=2838)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (2.8095ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (427.7666ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (382.5743ms) | ... | npm notice run evaluapro@1.2.29 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> falla (exitCode=1, duracionMs=1461)
  resultado: npm notice run evaluapro@1.2.29 docs:check | npm notice run node scripts/docs.mjs --check | [docs] desactualizado: docs/AUTO_ENV.md | [docs] corre: npm run docs:generate

## Decisiones
- Cada reactivo requiere solución independiente, razonamiento, evaluación de cinco opciones y fuente o derivación antes de avanzar.
- La constancia se liga a hash/contenido exacto; los cambios invalidan la evidencia.
- Al publicar, el backend copia evidencia a la representación legacy de contenido idéntico dentro de la misma transacción.
- Los legacy sin evidencia quedan bloqueados para nuevos blueprints y no se reescriben calificaciones previas.

## Supuestos
- La verdad semántica final depende de la calidad de la revisión y las fuentes del docente; tests sintéticos solo validan controles.

## Riesgos abiertos
- npm run test:coverage:ci no terminó: un lote no produjo progreso durante más de 13 minutos y se detuvo manualmente.
- npm run test:backend:ci fue bloqueado antes de ejecutar pruebas por huella OMR desactualizada; el runner de lotes directos sí terminó sin fallas.
- npm run perf:check requiere JWT_SECRETO en entorno de prueba/producción y quedó sin ejecutar por no inventar credenciales.

## Estado del arbol
```txt
M .agents/skills/evaluapro-exam-grading/SKILL.md
 M .agents/skills/evaluapro-exam-workflow/SKILL.md
 M .agents/skills/evaluapro-reactivo-review/SKILL.md
 M apps/backend/prisma/schema.prisma
 M apps/backend/src/infraestructura/baseDatos/sqlite.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/controladorReactivos.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/rutasBancoPreguntas.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/servicioReactivos.ts
 M apps/backend/src/modulos/modulo_banco_preguntas/validacionesBancoPreguntas.ts
 M apps/backend/src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.ts
 M apps/backend/tests/calificacion.omr.payload.test.ts
 M apps/backend/tests/integracion/_flujoDocenteHelper.ts
 M apps/backend/tests/integracion/_reactivosHelper.ts
 M apps/backend/tests/integracion/archivarExamenGenerado.test.ts
 M apps/backend/tests/integracion/calificacionOmrPrioridad.test.ts
 M apps/backend/tests/integracion/examenesRetention.test.ts
 M apps/backend/tests/integracion/flujoExamen.test.ts
 M apps/backend/tests/integracion/omrJobsWorkflow.test.ts
 M apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
 M apps/backend/tests/integracion/qrEscaneoOmr.test.ts
 M apps/backend/tests/integracion/reactivosIngesta.test.ts
 M apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts
 M apps/backend/tests/reactivosContrato.test.ts
 M apps/backend/tests/reactivosPublicacionConcurrencia.test.ts
 M apps/backend/tests/utils/sqliteTestDatabase.ts
 M apps/frontend/src/apps/app_docente/SeccionBanco.tsx
 M apps/frontend/tests/banco.refactor.test.tsx
 M docs/specs/SPEC-070_api_first_automatizacion_docente.spec.md
 M reports/qa/latest/global-grade.json
 M scripts/api/CRUD_CATALOG.md
 M scripts/api/README.md
 M scripts/api/RESOURCE_LIFECYCLE.md
 M scripts/api/evaluapro-client.mjs
 M scripts/api/openapi.json
 M scripts/tests/evaluapro-client.test.mjs
 M tests/gui-responsive/banco-reactivos.spec.ts
?? apps/backend/spa.traineddata
?? apps/backend/tests/utils/verificarReactivoPrueba.ts
?? docs/specs/SPEC-152_verificacion-semantica-claves-reactivos.spec.md
?? scripts/migrate-reactivo-verificaciones-sqlite.mjs
?? scripts/tests/migrate-reactivo-verificaciones-sqlite.test.mjs
```

## Siguiente paso recomendado
- Revisar diff; reparar o actualizar la huella OMR únicamente si la causa se atribuye a cambios de sus archivos fuente; proporcionar secreto efímero autorizado para perf:check; repetir cobertura completa; después mergear conforme al flujo del repositorio.

## Artefactos generados
- docs/handoff/sesiones/2026-11-26/spec152-reactive-verification-20261126.json
- docs/handoff/sesiones/2026-11-26/spec152-reactive-verification-20261126.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

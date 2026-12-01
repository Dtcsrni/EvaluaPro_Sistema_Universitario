# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: 2026-11-29-omr-coverage-closeout
- parentSessionId: -
- status: final
- generatedAt: 2026-11-29T15:37:47.931Z
- validationProfile: full

## Agente
- name: Codex
- version: unknown
- provider: unknown
- kind: assistant
- channel: desktop

## Solicitud
- Cerrar pendientes verificables de OMR, cobertura y documentación, preservando el gate vigente.

## Objetivo
- Validar autocalificación en la plantilla TV4 vigente y corregir el timeout de cobertura sin relajar umbrales ni criterios de elegibilidad.

## Alcance
- Replay sintético TV4 generado desde la plantilla canónica vigente
- Aislamiento del test de plantillas que excedía timeout al compartir lote
- Regeneración de docs/AUTO_ENV.md con el generador oficial
- Trazabilidad de gates y límites externos

## Restricciones
- No publicar una release ni abrir el gate del piloto real
- No guardar calificaciones reales ni escribir en Classroom
- No crear ni divulgar JWT_SECRETO
- Preservar .tmp y artefactos locales ajenos

## Acciones
- [ok] validation: Ejecucion de omr_tv4_current_template_replay (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de omr_focused_tests (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de plantillas_preview_isolated_timeout_case (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de coverage_batch_plan_test (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de omr_evaluator_fingerprint_check (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de docs_generate (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de docs_check (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de lint (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de typecheck (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de tdd_enforcement_ci (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de pipeline_contract_check (2026-11-29T15:37:47.931Z)
- [falla] validation: Ejecucion de perf_check (2026-11-29T15:37:47.931Z)
- [omitido] validation: Ejecucion de backend_ci (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de traceability_contract_tests (2026-11-29T15:37:47.931Z)
- [ok] validation: Ejecucion de handoff_envelope_tests (2026-11-29T15:37:47.931Z)
- [falla] validation: Ejecucion de test_coverage_ci_clean_attempt (2026-11-29T15:37:47.931Z)

## Archivos leidos
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/POLITICA_SDD.md
- docs/specs/SPEC-142_calificacion_automatica_ingestas_omr.spec.md
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs

## Archivos cambiados
- docs/AUTO_ENV.md
- docs/specs/SPEC-156_aislamiento_preview_plantillas_cobertura.spec.md
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs

## Validacion ejecutada
- omr_tv4_current_template_replay: `npm run test:omr:tv4:synthetic:ci` -> ok (exitCode=0, duracionMs=0)
  resultado: 12 capturas, 120 reactivos, 6 variantes; precisión/recall/F1 0.990909, autoCoverage 1.0, autoGradeTrust 1.0 y discordancias automáticas 0.
- omr_focused_tests: `npm -C apps/backend run test -- tests/omr.politicaAutoCalificacion.test.ts tests/calificacion.omr.local.test.ts tests/omr.tv4.synthetic.metrics.test.ts` -> ok (exitCode=0, duracionMs=0)
  resultado: 68/68 pruebas pasaron tras revertir la regla experimental.
- plantillas_preview_isolated_timeout_case: `npm -C apps/backend run test -- --coverage --coverage.thresholds.lines=0 --coverage.thresholds.functions=0 --coverage.thresholds.branches=0 --coverage.thresholds.statements=0 tests/integracion/plantillasCrudYPreview.test.ts -t "ajusta conteos por alumno con semilla estable y reanuda el mismo mapa de lote"` -> ok (exitCode=0, duracionMs=60850)
  resultado: Caso previamente expirado pasó aislado en 60.85 s; 8 casos omitidos por filtro; límite original de 90 s conservado.
- coverage_batch_plan_test: `node --test scripts/tests/backend-coverage-batches.test.mjs` -> ok (exitCode=0, duracionMs=0)
  resultado: 2/2 pruebas pasaron; el test lento aparece una vez en lote exclusivo con un worker.
- omr_evaluator_fingerprint_check: `npm -C apps/backend run omr:fingerprint:check` -> ok (exitCode=0, duracionMs=0)
  resultado: Huella coincide con el evaluador vigente después de revertir la regla experimental.
- docs_generate: `npm run docs:generate` -> ok (exitCode=0, duracionMs=0)
  resultado: Generador oficial actualizó AUTO_ENV; no incorpora valores de secretos.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=0)
  resultado: Documentación generada coincide con las fuentes.
- lint: `npm run lint` -> ok (exitCode=0, duracionMs=0)
  resultado: Pasó en backend, frontend y portal.
- typecheck: `npm run typecheck` -> ok (exitCode=0, duracionMs=0)
  resultado: Pasó.
- tdd_enforcement_ci: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=0)
  resultado: Coverage exclusions debt: 7 entradas verificadas.
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=0)
  resultado: 76/76 pruebas pasaron; pipeline contract OK.
- perf_check: `npm run perf:check` -> falla (exitCode=1, duracionMs=0)
  resultado: Configuración de producción requiere JWT_SECRETO; secreto no disponible en el entorno.
- backend_ci: `npm run test:backend:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: Suite global no completada en esta sesión.
- traceability_contract_tests: `npm run test:ia:traceability` -> ok (exitCode=0, duracionMs=0)
  resultado: 7/7 pruebas pasaron.
- handoff_envelope_tests: `npm run test:ia:handoff` -> ok (exitCode=0, duracionMs=0)
  resultado: 11/11 pruebas pasaron.
- test_coverage_ci_clean_attempt: `npm run test:coverage:ci` -> falla (exitCode=1, duracionMs=1210000)
  resultado: Corrida limpia autorizada se detuvo manualmente a ~20 min: log de backend-integracion-omr-jobs-workflow sin cambios desde 09:16:33; su timeout de 35 min aún no había vencido, por lo que no se declara timeout del runner. La primera corrida se abortó por EACCES loopback en sandbox y generó colisión de cobertura al solaparse.

## Decisiones
- Se revirtió la regla experimental que permitía autocalificar páginas con marcas dobles: no logró cumplir simultáneamente discordancias cero y cobertura canónica completa.
- El test de plantillas se ejecuta en lote exclusivo con un worker; se conservan todos los casos y el timeout general vigente.
- Las métricas sintéticas no habilitan autocalificación del piloto real; las páginas ambiguas siguen requiriendo revisión.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- perf:check requiere JWT_SECRETO de producción, no disponible en el entorno; no se creó ni divulgó secreto.
- La suite global test:coverage:ci no se completó: luego de una corrida de diagnóstico con colisiones por ejecución solapada, la corrida limpia quedó sin actualizar el log de omrJobsWorkflow desde 09:16:33 y se detuvo a las 09:33:50 antes del timeout de 35 min.
- No se completó backend CI ni se validó Classroom real; no hubo escrituras de calificaciones.

## Estado del arbol
```txt
tracked changes documented; unrelated local artifacts preserved
```

## Siguiente paso recomendado
- Revisar por qué omrJobsWorkflow no produjo salida reciente, luego completar test:coverage:ci y backend CI; correr perf:check con JWT_SECRETO provisto por el entorno autorizado y mantener cerrado el gate del piloto OMR real hasta validación independiente.

## Artefactos generados
- .tmp/omr-tv4-current-template
- reports/qa/latest/omr/canonical-synthetic-eval.json

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

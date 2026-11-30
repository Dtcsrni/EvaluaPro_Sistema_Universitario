# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: codex-perf-jwt-coverage-2026-11-30
- parentSessionId: -
- status: final
- generatedAt: 2026-11-30T17:42:49.958Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Estabilizar EvaluaPro 1.2.32, transferir Revisar lote contestado, corregir el fallo de docs-check detectado por CI y mantener No-Go hasta la validación completa.

## Objetivo
- Conservar una candidata estable 1.2.32 con collectors de performance aislados, cobertura determinista y carga XLSX estrictamente validada; integrar el trabajo API del lote y promover solo tras gates exactos de release.

## Alcance
- Aislamiento de entorno JWT para benchmarks locales del producto Docente
- Runner de cobertura backend y pruebas modulares
- Suite de plantillas y capacidad física por examen
- Trazabilidad SDD/TDD y estado candidato de release
- Integración del contexto del hilo Revisar lote contestado y autenticación API local
- Corrección multipart XLSX y routes-check a partir del fallo CI del SHA d059caf9

## Restricciones
- No leer, copiar, inventar ni exponer secretos de producción
- No cambiar notas, Classroom ni datos de la instalación
- Preservar .tmp/, apps/backend/spa.traineddata y reports/qa/latest/global-grade.json fuera del commit
- No instalar ni publicar artefactos candidatos mientras falten gates obligatorios
- No incrementar 1.2.32 por arreglos de tooling o documentación

## Acciones
- [ok] diagnóstico: La cobertura había fallado porque una aserción exigía que ocho conteos variaran; SPEC-068 solo permite esa variación y la muestra observada produjo conteos iguales. (2026-11-30T17:19:41.580Z)
- [ok] corrección de prueba: Se reemplazó la expectativa probabilística por límites de capacidad e igualdad exacta entre el mapa de preguntas y questionMap; no cambió el generador. (2026-11-30T17:19:41.580Z)
- [ok] TDD: El parser de progreso falló primero por export ausente y después pasó; el progreso público solo contiene contador, estado y duración, mientras el log completo permanece en archivo. (2026-11-30T17:19:41.580Z)
- [ok] cobertura backend: La suite de plantillas pasó 9/9 con cobertura en 79.61 s; se sustituyó el blob fallido y el merge de los 77 blobs terminó con exit 0, reutilizando los otros 76 blobs ya verdes. (2026-11-30T17:19:41.580Z)
- [ok] cobertura portal y frontend: Portal coverage 11/11 archivos y 32/32 pruebas; frontend coverage mínimo exit 0 con 79.14% líneas. (2026-11-30T17:19:41.580Z)
- [ok] JWT y rendimiento: El contrato aislado pasó 3/3; perf:check aprobó 4 presupuestos y perf:check:business 6 usando entorno/DB de prueba, sin JWT de producción. (2026-11-30T17:19:41.580Z)
- [ok] gates locales: Lint, typecheck, SDD strict, auditoría de políticas, docs check, contrato API, versión y huella OMR pasaron. (2026-11-30T17:19:41.580Z)
- [ok] release: GitHub sigue en hub-v1.2.29; 1.2.32 permanece No-Go por falta de CI del SHA candidato, artefacto firmado/E2E de actualización y Classroom real de solo lectura con sesión válida. (2026-11-30T17:19:41.580Z)
- [ok] traspaso de hilo: Se revisó Revisar lote contestado; la corrección de recuperación API ya está en este checkout y el lote PDF queda registrado como pendiente por falta de runtime/sesión live. (2026-11-30T17:29:39.876Z)
- [falla] salud runtime local: Los GET de salud de API, UI y broker no obtuvieron respuesta; no se reinició ni modificó el runtime. (2026-11-30T17:29:39.876Z)
- [falla] fallo CI diagnóstico: CI Checks run 2134 para d059caf9 falló en docs-check: dos POST multipart XLSX no se reconocían como rutas con validación estricta. (2026-11-30T17:42:49.958Z)
- [ok] corrección TDD: La prueba focal pasó primero en rojo por export faltante; validador multipart estricto y routes-check acotado dejaron el test XLSX 6/6, rutas 2/2, lint, typecheck y SDD en verde. (2026-11-30T17:42:49.958Z)

## Archivos leidos
- AGENTS.md
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/POLITICA_SDD.md
- scripts/perf-collect.ts
- scripts/perf-collect-business.ts
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- ci/pipeline.matrix.json
- ci/pipeline.contract.md
- README.md
- docs/README.md
- docs/POLITICA_TDD.md
- docs/specs/SPEC-156_aislamiento_preview_plantillas_cobertura.spec.md
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
- docs/specs/SPEC-162_aislamiento_performance_jwt.spec.md
- apps/backend/tests/integracion/plantillasCrudYPreview.test.ts

## Archivos cambiados
- apps/backend/src/modulos/modulo_escaneo_omr/evaluatorCodeFingerprint.ts
- apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
- docs/RELEASE_STATUS.md
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.json
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.md
- docs/specs/SPEC-101_experiencia_classroom_personas_agentes.spec.md
- docs/specs/SPEC-103_classroom_oauth_distribuido_y_multinstalacion.spec.md
- docs/specs/SPEC-156_aislamiento_preview_plantillas_cobertura.spec.md
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
- reports/qa/latest/global-grade.json
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/testing/run-backend-test-batches.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- scripts/tests/backend-test-batches.test.mjs
- .tmp/
- apps/backend/spa.traineddata
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.handoff.json

## Validacion ejecutada
- sdd_strict: `npm run sdd:audit -- --strict` -> ok (exitCode=0, duracionMs=0)
  resultado: Specs válidas; exit 0.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=0)
  resultado: Deuda de exclusiones OK (7); este gate no verifica cronología Rojo-Verde.
- coverage_runner_tests: `node --test scripts/tests/backend-coverage-batches.test.mjs` -> ok (exitCode=0, duracionMs=0)
  resultado: 6/6; incluye filtrado seguro, fragmentación, ANSI y plan de suites.
- plantillas_preview_coverage: `Vitest cobertura plantillasCrudYPreview.test.ts` -> ok (exitCode=0, duracionMs=0)
  resultado: 9/9, 79.61 s; el retry con loopback autorizado pasó tras EACCES del sandbox.
- backend_coverage_merge: `Vitest --merge-reports backend-coverage-batches` -> ok (exitCode=0, duracionMs=0)
  resultado: 77 blobs fusionados y thresholds globales; 76 previos verdes + blob regenerado; sin repetir los 77 lotes.
- portal_coverage: `npm run test:coverage (apps/portal_alumno_cloud)` -> ok (exitCode=0, duracionMs=0)
  resultado: 11/11 archivos, 32/32; retry con loopback autorizado tras EACCES del sandbox.
- frontend_coverage_min: `npm run test:frontend:coverage:min` -> ok (exitCode=0, duracionMs=0)
  resultado: Exit 0; 79.14% líneas.
- perf_contract: `npm run test:perf:contract` -> ok (exitCode=0, duracionMs=0)
  resultado: 3/3; loopback autorizado.
- perf_check: `npm run perf:check` -> ok (exitCode=0, duracionMs=0)
  resultado: 4 presupuestos verificados.
- perf_check_business: `npm run perf:check:business` -> ok (exitCode=0, duracionMs=0)
  resultado: 6 presupuestos de rutas del mismo perfil Docente.
- lint: `npm run lint` -> ok (exitCode=0, duracionMs=0)
  resultado: Exit 0 en backend, frontend y portal.
- typecheck: `npm run typecheck` -> ok (exitCode=0, duracionMs=0)
  resultado: Exit 0 en los tres workspaces.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=0)
  resultado: [docs] ok.
- policy_audit: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=0)
  resultado: Exit 0; políticas, SDD, trazabilidad y contratos.
- api_contract: `npm run api:contract:check` -> ok (exitCode=0, duracionMs=0)
  resultado: 277 rutas, 315 operaciones; 82/82 modelos con ciclo de vida.
- version_check: `npm run version:check` -> ok (exitCode=0, duracionMs=0)
  resultado: Versiones alineadas: 1.2.32.
- omr_fingerprint: `npm -C apps/backend run omr:fingerprint:check` -> ok (exitCode=0, duracionMs=0)
  resultado: Huella OMR vigente.
- backend_ci_current: `npm run test:backend:ci` -> omitido (exitCode=-, duracionMs=0)
  resultado: No repetido tras cambios focales; ejecución previa completa terminó exit 0.
- classroom_live: `Preflight Classroom GET read-only` -> omitido (exitCode=-, duracionMs=0)
  resultado: La sesión previa devolvió 401; no se intentó OAuth ni escritura.
- evaluapro_client_tests: `node --test scripts/tests/evaluapro-client.test.mjs` -> ok (exitCode=0, duracionMs=286)
  resultado: 52/52 pruebas pasaron; incluye recuperación persistida, un reintento protegido y credencial ausente/revocada.
- local_runtime_health_get: `GET API /api/salud/live, UI / y broker /api/status en 127.0.0.1` -> falla (exitCode=1, duracionMs=2000)
  resultado: Los tres servicios no respondieron dentro del timeout; solo consultas GET, sin cambios al runtime.
- xlsx_route_tests: `npm --prefix apps/backend test -- tests/analiticas.xlsx.plantilla.test.ts` -> ok (exitCode=0, duracionMs=2570)
  resultado: 6/6 pruebas; incluye archivo ausente, vacío, extensión, tamaño y procesamiento estructural.
- routes_check_contract: `node --test scripts/tests/routes-check.contract.test.mjs` -> ok (exitCode=0, duracionMs=1695)
  resultado: 2/2 pruebas; routes-check acepta únicamente los middlewares multipart y binario explícitamente validados.
- backend_lint: `npm --prefix apps/backend run lint` -> ok (exitCode=0, duracionMs=11800)
  resultado: ESLint backend sin errores.
- backend_typecheck: `npm --prefix apps/backend run typecheck` -> ok (exitCode=0, duracionMs=7756)
  resultado: Typecheck backend pasó y Prisma Client se generó.
- sdd_strict_after_xlsx: `npm run sdd:audit -- --strict` -> ok (exitCode=0, duracionMs=3654)
  resultado: Auditoría estricta de especificaciones aprobada.
- ci_checks_d059caf9: `GitHub Actions CI Checks run 2134, Core Contract/Docs/Gov, docs-check` -> falla (exitCode=1, duracionMs=0)
  resultado: routes-check detectó dos rutas POST multipart XLSX sin middleware nombrado estricto; fix aplicado en el worktree, CI nuevo pendiente.

## Decisiones
- Mantener perf:check:business porque mide rutas autenticadas del mismo perfil Docente.
- No exigir que una muestra finita de exámenes tenga distintos conteos; exigir límites físicos, mapas consistentes y reanudación idéntica.
- No cambiar lógica de calificación OMR ni elevar la versión 1.2.32.
- No repetir los 76 lotes pesados ya aprobados; regenerar solo el blob fallido y fusionar el set completo.
- Distinguir la cobertura backend compuesta de blobs previos + lote corregido de una nueva ejecución integral desde cero.
- La recuperación de credencial de scripts/api/evaluapro-client.mjs ya está integrada en HEAD y las pruebas actuales cubren la restauración y reintento acotado.
- El perfil perf:check:business se conserva porque mide rutas autenticadas del mismo producto Docente, no un producto de alcance separado.
- No se escribieron calificaciones del lote: el runtime no respondió y falta comprobar la sesión real.
- Los dos POST XLSX no llevan JSON: el cuerpo es un único archivo multipart. La ruta ahora valida presencia, buffer, extensión y límite; multer limita a un archivo/cero campos y el servicio valida la estructura XLSX.
- routes-check reconoce el middleware con allowlist explícita; no se omite la regla de entradas estrictas.
- El PR #336 permanece borrador; el fallo de CI de d059caf9 se corrige en el siguiente SHA, aún no ejecutado.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- El cierre de cobertura se compuso con 76 blobs de la corrida integral anterior y el blob nuevo del lote corregido; el runner completo no se repitió desde cero.
- La sesión Classroom previamente disponible respondió 401 y no hay evidencia live de esta candidata.
- La rama requiere GitHub CI para el SHA que se commitee, instalador firmado, checksum/manifiesto y E2E aislada de instalación/actualización/preservación/rollback.
- El runtime local no tenía listeners en la última comprobación; la versión instalada 1.2.31 proviene de la observación previa y no fue revalidada en este turno.
- test:tdd:enforcement:ci valida deuda de exclusiones de cobertura; el orden Rojo-Verde se documenta como evidencia de sesión y no queda probado automáticamente por ese alias.
- El lote Documento 20-nov-26.pdf del hilo Revisar lote contestado sigue pendiente: API/UI/broker no respondieron en los GET actuales, por lo que no se pudo validar autenticación real ni calificar/leer de retorno.
- El cambio de recuperación API ya está en el checkout y la suite cliente pasó 52/52; la prueba live del runtime y el lote siguen siendo evidencia pendiente.
- CI run 2134 del SHA d059caf9 falló en docs-check/routes-check porque no reconocía el validador multipart XLSX. Fix focal aprobado localmente; el SHA corregido aún requiere CI.
- El ejecutable instalado y package.json 1.2.31 existen, pero no se halló manifest.json y no hay procesos/listeners locales; instalación de 1.2.32 y batch live siguen bloqueados.

## Estado del arbol
```txt
M docs/RELEASE_STATUS.md
 M docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
 M reports/qa/latest/global-grade.json
?? .tmp/
?? apps/backend/spa.traineddata
```

## Siguiente paso recomendado
- Cometer selectivamente la validación multipart y su TDD/SDD, subir el nuevo SHA y seguir los workflows de la PR #336. No publicar ni instalar mientras falte CI completo, instalador firmado, E2E de actualización/rollback y runtime API autenticado.

## Artefactos generados
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.json
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.md
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.handoff.json

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

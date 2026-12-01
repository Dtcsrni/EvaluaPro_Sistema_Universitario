# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: codex-perf-jwt-coverage-2026-11-30
- parentSessionId: -
- status: final
- generatedAt: 2026-11-30T19:49:07.462Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Corregir y estabilizar la candidata docente 1.2.32; separar la configuración JWT instalada del estado de sesión/runtime y mantener la release No-Go hasta gates completos.

## Objetivo
- Corregir y estabilizar la candidata docente 1.2.32; separar la configuración JWT instalada del estado de sesión/runtime y mantener la release No-Go hasta gates completos.

## Alcance
- Aislamiento de entorno JWT para benchmarks locales del producto Docente
- Runner de cobertura backend y pruebas modulares
- Suite de plantillas y capacidad física por examen
- Trazabilidad SDD/TDD y estado candidato de release
- Integración del contexto del hilo Revisar lote contestado y autenticación API local
- Corrección multipart XLSX y routes-check a partir del fallo CI del SHA d059caf9
- Diagnóstico del E2E de popup Classroom en CI
- Endurecimiento del parser de texto XML XLSX y regresión TDD
- Actualización de estado de release y trazabilidad
- E2E OAuth en popup permitido y bloqueado
- Parser estricto del árbol XML de XLSX y regresiones TDD
- Estado de release, traza y handoff
- Validar el alcance del gate perf-business frente al producto docente-local
- Verificación local modular de UI, parser XLSX, cobertura focal y rendimiento
- Diagnóstico de JWT instalado mediante import seguro de configuración
- Corrección del selector modular de cobertura backend para cambios locales
- Estado real de arranque AppHost y de release

## Restricciones
- No leer, copiar, inventar ni exponer secretos de producción
- No cambiar notas, Classroom ni datos de la instalación
- Preservar .tmp/, apps/backend/spa.traineddata y reports/qa/latest/global-grade.json fuera del commit
- No instalar ni publicar artefactos candidatos mientras falten gates obligatorios
- No incrementar 1.2.32 por arreglos de tooling o documentación
- No leer ni mostrar el valor JWT; no modificar notas ni usar Classroom OAuth
- Preservar reports/qa/latest/global-grade.json, .tmp/ y apps/backend/spa.traineddata fuera del commit
- No publicar ni instalar la candidata mientras no pasen los gates exactos del SHA, firma y E2E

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
- [falla] diagnóstico CI: En 1bbbb9a, el E2E responsive esperaba siempre el enlace y el botón anterior aunque el popup permitido no lo muestra; CodeQL señaló el stripping de tags seguido de decodificación XML en el exportador XLSX. (2026-11-30T18:31:52.704Z)
- [ok] corrección E2E: La prueba responsive fuerza window.open a null y valida el fallback; la apertura exitosa sigue cubierta en la suite de componente. El runner admite bypass-lock solo con E2E_VITE_BYPASS_LOCK=1 para ejecutar en un puerto aislado. (2026-11-30T18:31:52.704Z)
- [ok] corrección seguridad XLSX: TDD rojo confirmó que tags anidados en el texto de matrícula se eliminaban y reinterpretan; el parser ahora rechaza markup anidado, mantiene entidades/CDATA como texto y el preview solo devuelve conteos. (2026-11-30T18:31:52.704Z)
- [ok] validación focal: E2E Edge 1/1, Classroom componente 16/16, XLSX backend 8/8, lint/typecheck frontend y backend, WCAG 103/103, SDD strict, docs-check y version:check pasaron. (2026-11-30T18:31:52.704Z)
- [falla] revisión de regresión XML: Una prueba adicional detectó que un elemento podía envolver <t> y evitar el rechazo anterior; ambas variantes maliciosas fallaron en rojo. (2026-11-30T18:42:26.424Z)
- [ok] cierre de parser XML: El lector ahora valida raíces/ancestros de texto, rechaza tags anidados no permitidos y preserva entidades y CDATA como texto literal; suite XLSX final 10/10. (2026-11-30T18:42:26.424Z)
- [ok] typecheck de parser: La primera implementación usó Array.at no disponible en la lib objetivo; se sustituyó por índices compatibles y el typecheck final pasó. (2026-11-30T18:42:26.424Z)
- [ok] diagnóstico JWT instalada: Importación de la configuración de producción cargando el .env instalado: jwtConfigured=true y sin fallback; nunca se imprimió el secreto. (2026-11-30T19:49:07.377Z)
- [ok] separación de JWT y sesión: Logs históricos muestran GET /perfil 401, distinto de la clave de firma. El GET actual no llega a la API porque el runtime está detenido. (2026-11-30T19:49:07.377Z)
- [falla] preflight de runtime local: API/UI/dashboard no responden; no se borraron locks ni se alteraron credenciales. El propietario de la ventana AppHost sigue sin confirmarse. (2026-11-30T19:49:07.377Z)
- [ok] decisión de gate business: Se conserva porque mide rutas autenticadas del mismo producto docente-local; no es otra distribución. (2026-11-30T19:49:07.377Z)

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
- apps/frontend/src/apps/app_docente/SeccionClassroomSync.tsx
- tests/gui-responsive/responsive-docente.spec.ts
- apps/backend/src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.ts
- apps/backend/tests/analiticas.xlsx.plantilla.test.ts
- docs/specs/SPEC-134_ux_conexion_classroom_docente.spec.md
- docs/specs/SPEC-153_exportar_calificaciones_a_plantilla_existente.spec.md
- docs/RELEASE_STATUS.md
- scripts/testing/start-frontend-e2e-server.mjs
- apps/backend/src/configuracion.ts
- scripts/runtime-env.mjs
- scripts/runtime-profiles.mjs

## Archivos cambiados
- apps/backend/src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.ts
- apps/backend/tests/analiticas.xlsx.plantilla.test.ts
- docs/AUTO_ENV.md
- docs/RELEASE_STATUS.md
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.handoff.json
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.json
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.md
- docs/specs/SPEC-134_ux_conexion_classroom_docente.spec.md
- docs/specs/SPEC-153_exportar_calificaciones_a_plantilla_existente.spec.md
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
- reports/qa/latest/global-grade.json
- scripts/testing/run-backend-coverage-batches.mjs
- scripts/testing/start-frontend-e2e-server.mjs
- scripts/tests/backend-coverage-batches.test.mjs
- scripts/tests/backend-test-batches.test.mjs
- tests/gui-responsive/responsive-docente.spec.ts
- .tmp/
- apps/backend/spa.traineddata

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
- classroom_e2e_edge: `$env:GUI_RESPONSIVE_PORT=4374; $env:E2E_VITE_BYPASS_LOCK=1; $env:E2E_BROWSER_CHANNEL=msedge; npm run test:gui:responsive:e2e:docente -- --grep "audita fallback de conexión Classroom cuando el navegador bloquea el popup"` -> ok (exitCode=0, duracionMs=12437)
  resultado: 1/1 PASS; fixture local, popup bloqueado, fallback, URL, vigencia, contraste y reflow.
- classroom_component: `npm -C apps/frontend test -- tests/seccionClassroom.test.tsx` -> ok (exitCode=0, duracionMs=6881)
  resultado: 1 archivo, 16/16 pruebas PASS; popup permitido y fallback accesible.
- xlsx_tdd_red: `npm --prefix apps/backend test -- tests/analiticas.xlsx.plantilla.test.ts` -> falla (exitCode=1, duracionMs=6559)
  resultado: La regresión recién añadida falló como se esperaba: el libro con tag XML anidado fue aceptado y reinterpretó matrícula alert(1).
- xlsx_backend: `npm --prefix apps/backend test -- tests/analiticas.xlsx.plantilla.test.ts` -> ok (exitCode=0, duracionMs=6342)
  resultado: 8/8 PASS; incluye tag anidado rechazado y entidad XML válida conservada como texto.
- frontend_typecheck: `npm -C apps/frontend run typecheck` -> ok (exitCode=0, duracionMs=4003)
  resultado: Typecheck frontend PASS.
- frontend_lint: `npm -C apps/frontend run lint` -> ok (exitCode=0, duracionMs=14900)
  resultado: Lint frontend sin advertencias.
- backend_typecheck: `npm --prefix apps/backend run typecheck` -> ok (exitCode=0, duracionMs=8436)
  resultado: Prisma Client generado y typecheck backend PASS.
- backend_lint: `npm --prefix apps/backend run lint` -> ok (exitCode=0, duracionMs=11100)
  resultado: Lint backend sin errores.
- wcag: `npm run guard:wcag -- --skip-lint` -> ok (exitCode=0, duracionMs=3251)
  resultado: 103/103 pares PASS.
- sdd_strict: `npm run sdd:audit -- --strict` -> ok (exitCode=0, duracionMs=3804)
  resultado: Auditoría estricta de specs PASS.
- docs_generate: `npm run docs:generate` -> ok (exitCode=0, duracionMs=3344)
  resultado: AUTO_ENV.md y AUTO_DOCS_INDEX.md regenerados con script oficial.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=3759)
  resultado: Documentación generada sincronizada.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=3621)
  resultado: Deuda de exclusiones validada (7); la secuencia Rojo-Verde consta en esta traza.
- version_check: `npm run version:check` -> ok (exitCode=0, duracionMs=2774)
  resultado: Proyecciones alineadas en 1.2.32.
- docs_check_initial: `npm run docs:check` -> falla (exitCode=1, duracionMs=4057)
  resultado: AUTO_ENV.md desactualizado; corregido mediante docs:generate oficial y la verificación posterior pasó.
- ci_extended_previous_sha: `GitHub PR #336 checks para 1bbbb9a201e8fd732c28bd67ae3426bf7b6c4d44` -> falla (exitCode=1, duracionMs=0)
  resultado: Extended Funcionales falló en el E2E obsoleto; Core y build Windows pasaron.
- codeql_previous_sha: `GitHub CodeQL check run 142054999712 en 1bbbb9a201e8fd732c28bd67ae3426bf7b6c4d44` -> falla (exitCode=1, duracionMs=0)
  resultado: Una alerta alta en servicioPlantillaCalificaciones.ts:66; parche local por validar en el siguiente SHA.
- xlsx_wrapper_tdd_red: `npm --prefix apps/backend test -- tests/analiticas.xlsx.plantilla.test.ts` -> falla (exitCode=1, duracionMs=6403)
  resultado: La regresión de tag que envuelve t falló en rojo: el reader aceptó la matrícula alert(1).
- xlsx_parser_10: `npm --prefix apps/backend test -- tests/analiticas.xlsx.plantilla.test.ts` -> ok (exitCode=0, duracionMs=7707)
  resultado: 10/10 PASS: markup dentro y alrededor de t rechazado; entidades XML y CDATA válidos conservados.
- backend_typecheck_parser_first: `npm --prefix apps/backend run typecheck` -> falla (exitCode=1, duracionMs=7830)
  resultado: Array.at no pertenece a la lib TypeScript objetivo; se cambió a indexación compatible.
- backend_typecheck_parser_final: `npm --prefix apps/backend run typecheck` -> ok (exitCode=0, duracionMs=7614)
  resultado: Prisma Client generado y typecheck backend PASS.
- backend_lint_parser_final: `npm --prefix apps/backend run lint` -> ok (exitCode=0, duracionMs=12164)
  resultado: Lint backend sin errores.
- wcag_final: `npm run guard:wcag -- --skip-lint` -> ok (exitCode=0, duracionMs=2900)
  resultado: 103/103 pares PASS.
- lint_final: `npm run lint` -> ok (exitCode=0, duracionMs=29600)
  resultado: Lint backend, frontend y portal PASS.
- typecheck_final: `npm run typecheck` -> ok (exitCode=0, duracionMs=10100)
  resultado: Typecheck de backend, frontend y portal PASS; Prisma Client regenerado.
- frontend_ci_final: `npm run test:frontend:ci` -> ok (exitCode=0, duracionMs=108690)
  resultado: 112 archivos y 968/968 pruebas PASS.
- xlsx_focused_final: `npm --prefix apps/backend test -- tests/analiticas.xlsx.plantilla.test.ts` -> ok (exitCode=0, duracionMs=6500)
  resultado: 10/10 pruebas PASS; huella del evaluador OMR sin cambios.
- perf_contract_sandbox: `npm run test:perf:contract` -> falla (exitCode=1, duracionMs=9700)
  resultado: 1 prueba falló al abrir loopback 127.0.0.1:9723 por EACCES del sandbox; dos pruebas pasaron.
- perf_contract_loopback: `npm run test:perf:contract (loopback autorizado)` -> ok (exitCode=0, duracionMs=8400)
  resultado: 3/3 pruebas PASS; collector utiliza configuración y DB de prueba.
- xlsx_focused_coverage: `npm -C apps/backend test -- --coverage --coverage.include=src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.ts tests/analiticas.xlsx.plantilla.test.ts --coverage.thresholds.lines=0 --coverage.thresholds.functions=0 --coverage.thresholds.branches=0 --coverage.thresholds.statements=0 --coverage.reporter=text` -> ok (exitCode=0, duracionMs=10000)
  resultado: 10/10 PASS; servicio XLSX: 91.87% líneas, 82.72% statements, 66.02% branches, 100% funciones.
- perf_business_sandbox: `npm run perf:check:business` -> falla (exitCode=1, duracionMs=13300)
  resultado: Sandbox negó loopback de Supertest: EACCES 127.0.0.1:36453; sin datos productivos.
- perf_business_loopback: `npm run perf:check:business (loopback autorizado)` -> ok (exitCode=0, duracionMs=11600)
  resultado: 6/6 budgets PASS sobre rutas autenticadas Docente y SQLite temporal; sin JWT productivo.
- perf_check_final: `npm run perf:check (loopback autorizado)` -> ok (exitCode=0, duracionMs=7900)
  resultado: 4/4 budgets PASS.
- tdd_enforcement_final: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=3300)
  resultado: Deuda de exclusiones validada (7); el ciclo Rojo-Verde se registra en spec y traza.
- pipeline_contract_final: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=6000)
  resultado: 76/76 pruebas del contrato de pipeline PASS.
- docs_check_final: `npm run docs:check` -> ok (exitCode=0, duracionMs=3500)
  resultado: Documentación generada sincronizada.
- sdd_strict_final: `npm run sdd:audit -- --strict` -> ok (exitCode=0, duracionMs=3300)
  resultado: Auditoría estricta SDD PASS.
- version_check_final: `npm run version:check` -> ok (exitCode=0, duracionMs=2700)
  resultado: Proyecciones alineadas en 1.2.32.
- runtime_listeners_readonly: `Get-NetTCPConnection -State Listen puertos 4000, 4001, 4173 y 4519` -> ok (exitCode=0, duracionMs=2100)
  resultado: Sin listeners API/UI/broker en los puertos inspeccionados; solo lectura.
- jwt_installed_import_safe: `node instalado: cargar .env y configuración productiva; imprimir solo booleanos` -> ok (exitCode=0, duracionMs=0)
  resultado: production/docente-local; jwtConfigured=true; fallback=false; secreto no emitido.
- runtime_health_get: `GET 127.0.0.1:4000/api/salud/live, 127.0.0.1:4173/ y 127.0.0.1:4519/api/status` -> ok (exitCode=0, duracionMs=0)
  resultado: Consulta completada: conexión rechazada en los tres puertos; no hay runtime live.
- runner_runtime_tests: `node --test scripts/tests/backend-coverage-batches.test.mjs scripts/tests/backend-test-batches.test.mjs scripts/tests/runtime-env.test.mjs` -> ok (exitCode=0, duracionMs=0)
  resultado: 37/37 pruebas PASS; incluye selección de cambios staged/worktree/nuevos y fallback completo.
- backend_focal: `npm -C apps/backend run test -- tests/configuracion.produccion.test.ts tests/analiticas.xlsx.plantilla.test.ts` -> ok (exitCode=0, duracionMs=0)
  resultado: 2 archivos; 26/26 pruebas PASS.
- lint_typecheck: `npm run lint; npm run typecheck` -> ok (exitCode=0, duracionMs=0)
  resultado: Ambos comandos completaron sin errores.
- docs_sdd: `npm run docs:check; npm run sdd:audit -- --strict` -> ok (exitCode=0, duracionMs=0)
  resultado: docs:check y auditoría SDD estricta PASS.
- tdd_version: `npm run test:tdd:enforcement:ci; npm run version:check` -> ok (exitCode=0, duracionMs=0)
  resultado: 7 exclusiones verificadas; versiones alineadas 1.2.32.
- pipeline_contract: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=0)
  resultado: 76/76 pruebas PASS.
- policy_audit: `npm run ci:policy:audit` -> ok (exitCode=0, duracionMs=0)
  resultado: Auditoría de política completa PASS.
- diff_check: `git -c core.fsmonitor=false diff --check` -> ok (exitCode=0, duracionMs=0)
  resultado: Sin errores de whitespace.

## Decisiones
- Mantener perf:check:business porque mide rutas autenticadas del mismo perfil Docente.
- No exigir que una muestra finita de exámenes tenga distintos conteos; exigir límites físicos, mapas consistentes y reanudación idéntica.
- No cambiar lógica de calificación OMR ni elevar la versión 1.2.32.
- No repetir los 76 lotes pesados ya aprobados; regenerar solo el blob fallido y fusionar el set completo.
- Distinguir la cobertura backend compuesta de blobs previos + lote corregido de una nueva ejecución integral desde cero.
- La recuperación de credencial de scripts/api/evaluapro-client.mjs ya está integrada en HEAD y las pruebas actuales cubren la restauración y reintento acotado.
- No se escribieron calificaciones del lote: el runtime no respondió y falta comprobar la sesión real.
- Los dos POST XLSX no llevan JSON: el cuerpo es un único archivo multipart. La ruta ahora valida presencia, buffer, extensión y límite; multer limita a un archivo/cero campos y el servicio valida la estructura XLSX.
- routes-check reconoce el middleware con allowlist explícita; no se omite la regla de entradas estrictas.
- El PR #336 permanece borrador; el fallo de CI de d059caf9 se corrige en el siguiente SHA, aún no ejecutado.
- No elevar la versión 1.2.32 por correcciones de candidata no publicada.
- El E2E responsive debe probar explícitamente popup bloqueado; no asumir que el enlace aparece en el camino popup exitoso.
- El parser XLSX rechaza markup anidado inválido y conserva texto codificado como dato; no lo convierte en HTML.
- El parser valida la jerarquía del nodo <t> y nunca elimina tags para reconstruir texto.
- Los lectores de prueba se ejecutan por módulo; la suite backend integral se reserva para CI exacto de la candidata.
- No aumentar 1.2.32 por estas correcciones pre-release.
- Conservar perf:check:business: sus seis rutas son operaciones autenticadas del mismo producto Docente, no una distribución Business distinta; el único instalador soportado es docente-local.
- Se conserva perf:check:business: sus seis rutas autenticadas son del mismo producto docente-local.
- No se rota ni modifica JWT: el .env y la configuración instalada prueban que está definido; un HTTP 401 de /perfil es estado de sesión distinto.
- No se elimina lock ni se fuerza otro arranque mientras el AppHost no permita identificar con seguridad al propietario de la ventana detectada.

## Supuestos
- La UI visible puede conservar una vista ya cargada; su apariencia no prueba que API o sesión estén activas.

## Riesgos abiertos
- El código local pasó los gates focales, pero CodeQL y workflows aún deben volver a ejecutarse en el SHA que se commitee.
- La última release pública verificada sigue hub-v1.2.29; publicación, artefacto firmado y E2E del asset continúan pendientes.
- El runtime API/UI/broker local no respondió; Classroom devolvió 401 y no se hizo OAuth ni escritura.
- Documento 20-nov-26.pdf sigue pendiente; no se revisaron ni persistieron calificaciones.
- Cobertura backend global compuesta de blobs previos + shard corregido; el runner completo no se repitió desde cero.
- Sin CI/CodeQL del SHA corregido; aún sin firma, asset E2E, instalación/actualización aisladas ni validación real Classroom.
- La cobertura de este turno fue focal del lector XLSX; no se repitió la suite global compuesta de 77 lotes.
- No hay listeners locales en 4000/4001/4173/4519; no se pudo validar API/Classroom ni la versión instalada en runtime.
- GET preflight actual no conecta a API 4000, UI 4173 ni dashboard 4519; AppHost reportó una ventana de instancia previa y no se recuperó el runtime.
- La instalación permanece en 1.2.31 y la candidata 1.2.32 no está publicada; siguen pendientes CI exacto, artefacto firmado y E2E aislada de instalación/actualización.
- Classroom live devolvió 401 en la evidencia previa; no se intentó OAuth, importación ni escritura.

## Estado del arbol
```txt
16 archivos rastreados modificados; reports/qa/latest/global-grade.json, .tmp/ y apps/backend/spa.traineddata preservados y excluidos del commit.
```

## Siguiente paso recomendado
- Commit y push selectivos excluyendo artifacts protegidos; revisar CI/CodeQL del SHA exacto. Mantener No-Go y no instalar/publicar hasta CI verde, bundle firmado y E2E aislada; resolver el bloqueo AppHost sin borrar locks ni tocar secretos.

## Artefactos generados
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.json
- docs/handoff/sesiones/2026-11-30/codex-perf-jwt-coverage-2026-11-30.md
- docs/RELEASE_STATUS.md
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: api-request-volume-2026-12-08
- parentSessionId: -
- status: final
- generatedAt: 2026-12-08T10:30:07.578Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Reducir solicitudes redundantes a la API local y aumentar la cuota global.

## Objetivo
- Evitar amplificación de peticiones 429 y sondeos innecesarios, y aumentar de forma acotada la cuota general del backend local.

## Alcance
- Cliente HTTP frontend y consultas de capacidades
- Verificación de coherencia de build
- Default de rate limit general del backend local

## Restricciones
- No alterar la instalación/runtime docente activo ni reiniciarlo
- No modificar límites específicos de login y refresh
- Pruebas con mocks y configuración sintética local

## Acciones
- [falla] validation: Ejecucion de red_cliente_429 (2026-12-08T10:30:07.578Z)
- [falla] validation: Ejecucion de red_build_poll (2026-12-08T10:30:07.578Z)
- [falla] validation: Ejecucion de red_oauth_poll (2026-12-08T10:30:07.578Z)
- [falla] validation: Ejecucion de red_capabilities_retry (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de frontend_focal_green (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de backend_limits_green (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de frontend_typecheck (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de backend_typecheck (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de frontend_lint (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de sdd_audit (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de tdd_enforcement (2026-12-08T10:30:07.578Z)
- [falla] validation: Ejecucion de docs_check_initial (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de docs_generate_check (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de traceability_tests (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de handoff_tests (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de pipeline_contract (2026-12-08T10:30:07.578Z)
- [ok] validation: Ejecucion de local_api_readonly (2026-12-08T10:30:07.578Z)

## Archivos leidos
- AGENTS.md
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/POLITICA_SDD.md
- docs/specs/SPEC-085_reintentos-seguros-flujos-api.spec.md
- apps/frontend/src/servicios_api/clienteComun.ts
- apps/frontend/src/apps/app_docente/AppDocente.tsx
- apps/frontend/src/ui/version/RuntimeBuildGuard.tsx
- apps/frontend/src/App.tsx
- apps/backend/src/configuracion.ts

## Archivos cambiados
- apps/backend/src/configuracion.ts
- apps/backend/tests/configuracion.entorno.test.ts
- apps/frontend/src/App.tsx
- apps/frontend/src/apps/app_docente/AppDocente.tsx
- apps/frontend/src/servicios_api/clienteComun.ts
- apps/frontend/src/ui/version/RuntimeBuildGuard.tsx
- apps/frontend/tests/app.selector.test.tsx
- apps/frontend/tests/appDocente.test.tsx
- apps/frontend/tests/clienteComun.test.ts
- apps/frontend/tests/runtimeBuildGuard.test.tsx
- docs/AUTO_ENV.md
- docs/specs/SPEC-085_reintentos-seguros-flujos-api.spec.md

## Validacion ejecutada
- red_cliente_429: `npm run test -- tests/clienteComun.test.ts (cwd=apps/frontend)` -> falla (exitCode=1, duracionMs=1850)
  resultado: Regresión roja: 429 produjo 6 llamadas con 5 reintentos configurados.
- red_build_poll: `npm run test -- tests/runtimeBuildGuard.test.tsx (cwd=apps/frontend)` -> falla (exitCode=1, duracionMs=2030)
  resultado: Regresión roja: 4 llamadas en 60 s con sondeo cada 15 s.
- red_oauth_poll: `npm run test -- tests/app.selector.test.tsx (cwd=apps/frontend)` -> falla (exitCode=1, duracionMs=3060)
  resultado: Regresión roja: consultó capacidades aunque Client ID ya venía en el bundle.
- red_capabilities_retry: `npm run test -- tests/appDocente.test.tsx -t "no amplifica una respuesta 429" (cwd=apps/frontend)` -> falla (exitCode=1, duracionMs=2290)
  resultado: Regresión roja: 9 llamadas en 10 s antes de terminar la prueba.
- frontend_focal_green: `npm run test -- tests/clienteComun.test.ts tests/runtimeBuildGuard.test.tsx tests/app.selector.test.tsx tests/appDocente.test.tsx (cwd=apps/frontend)` -> ok (exitCode=0, duracionMs=13300)
  resultado: 4 archivos, 53/53 pruebas aprobadas.
- backend_limits_green: `npm run test -- tests/configuracion.entorno.test.ts tests/rateLimit.test.ts (cwd=apps/backend)` -> ok (exitCode=0, duracionMs=13550)
  resultado: 2 archivos, 5/5 pruebas aprobadas; los overrides pequeños siguen produciendo 429.
- frontend_typecheck: `npm run typecheck (cwd=apps/frontend)` -> ok (exitCode=0, duracionMs=0)
  resultado: Typecheck aprobado; tiempo no registrado por el wrapper.
- backend_typecheck: `npm run typecheck (cwd=apps/backend)` -> ok (exitCode=0, duracionMs=0)
  resultado: Prisma generate y typecheck aprobados; tiempo no registrado por el wrapper.
- frontend_lint: `npm run lint (cwd=apps/frontend)` -> ok (exitCode=0, duracionMs=0)
  resultado: Lint frontend aprobado; tiempo no registrado por el wrapper.
- sdd_audit: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=1717)
  resultado: Auditoría SDD aprobada.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=2697)
  resultado: 8/8 pruebas del contrato TDD y registro vigente aprobados.
- docs_check_initial: `npm run docs:check` -> falla (exitCode=1, duracionMs=2564)
  resultado: Detectó AUTO_ENV desactualizado por nuevos usos de RATE_LIMIT_LIMIT en test.
- docs_generate_check: `npm run docs:generate && npm run docs:check` -> ok (exitCode=0, duracionMs=2506)
  resultado: AUTO_ENV regenerado y docs:check aprobado.
- traceability_tests: `npm run test:ia:traceability` -> ok (exitCode=0, duracionMs=1424)
  resultado: 7/7 pruebas de trazabilidad aprobadas.
- handoff_tests: `npm run test:ia:handoff` -> ok (exitCode=0, duracionMs=1333)
  resultado: 11/11 pruebas de envelope aprobadas.
- pipeline_contract: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=3910)
  resultado: 94/94 pruebas del contrato de pipeline aprobadas.
- local_api_readonly: `GET http://127.0.0.1:4000/api/version` -> ok (exitCode=0, duracionMs=0)
  resultado: HTTP 200, API activa 1.2.33, RateLimit-Limit 2000; solo lectura.

## Decisiones
- No reintentar automáticamente 429; conservar reintentos GET limitados para 502/503/504 y fallos de red.
- Eliminar la recursión externa duplicada de consulta de capacidades; dejar que el cliente común gestione fallos transitorios.
- Consultar versión cada 60 s en primer plano, sin sondeo oculto, con verificación al volver visible o recuperar red.
- Usar 5,000 como default global del backend local y conservar cuotas separadas de credenciales y refresh.
- No tocar ni reiniciar el runtime activo mientras la candidata no esté estable.

## Supuestos
- RATE_LIMIT_LIMIT puede sobrescribir el default; la instalación candidata debe comprobar su header efectivo al desplegarse.

## Riesgos abiertos
- El runtime activo 1.2.33 sigue anunciando 2,000; este parche no fue instalado y la elevación efectiva queda pendiente del candidato estable.

## Estado del arbol
```txt
M apps/backend/src/configuracion.ts
 M apps/backend/tests/configuracion.entorno.test.ts
 M apps/frontend/src/App.tsx
 M apps/frontend/src/apps/app_docente/AppDocente.tsx
 M apps/frontend/src/servicios_api/clienteComun.ts
 M apps/frontend/src/ui/version/RuntimeBuildGuard.tsx
 M apps/frontend/tests/app.selector.test.tsx
 M apps/frontend/tests/appDocente.test.tsx
 M apps/frontend/tests/clienteComun.test.ts
 M apps/frontend/tests/runtimeBuildGuard.test.tsx
 M docs/AUTO_ENV.md
 M docs/specs/SPEC-085_reintentos-seguros-flujos-api.spec.md
?? apps/backend/spa.traineddata
```

## Siguiente paso recomendado
- Al completar los gates de estabilidad e instalar la versión candidata exacta, verificar que /api/version anuncia RateLimit-Limit 5000 y confirmar que disminuyeron los 429.

## Artefactos generados
- Sin artefactos generados.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

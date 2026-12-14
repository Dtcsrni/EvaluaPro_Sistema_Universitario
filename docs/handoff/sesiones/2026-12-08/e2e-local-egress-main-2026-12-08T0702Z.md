# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: e2e-local-egress-main-2026-12-08T0702Z
- parentSessionId: -
- status: final
- generatedAt: 2026-12-08T07:08:20.323Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Continuar la validación en una copia local aislada y evitar que E2E dependa de Internet.

## Objetivo
- Aislar las pruebas E2E locales de servicios externos, corregir la carga innecesaria de OAuth y verificar el recorrido sintético docente sin tocar la instalación ni datos reales.

## Alcance
- Banner de actualización y carga condicional de Google OAuth
- Entorno frontend E2E y limpieza del Client ID OAuth heredado
- Bloqueo y reporte de solicitudes HTTP(S) externas en Playwright
- Regresión UI integral en sandbox SQLite efímero

## Restricciones
- Solo localhost/loopback para solicitudes no simuladas
- Sin leer credenciales ni materializar configuración DPAPI
- Sin modificar materias reales, Classroom real o runtime instalado
- Sin crear, instalar o publicar un instalador

## Acciones
- [ok] diagnostic: Se reprodujo una solicitud externa de GitHub y otra de Google Identity Services; el guard de red bloqueó la salida y expuso el origen. (2026-12-08T07:05:28.596Z)
- [ok] implementation: El banner respeta VITE_DISABLE_UPDATE_CHECK; el launcher E2E elimina GOOGLE_OAUTH_CLIENT_ID; App solo monta GoogleOAuthProvider cuando hay Client ID; el fixture aborta e informa HTTP(S) no local. (2026-12-08T07:05:28.596Z)
- [ok] validation: El journey docente integral pasó 1/1 en sandbox aislado (2.2 min reportados); el log no contiene solicitudes a GitHub/Google y cuatro puertos QA quedaron sin listeners. (2026-12-08T07:05:28.596Z)
- [ok] validation: Contratos API y CI/pipeline, más diff-check, aprobados localmente. (2026-12-08T07:08:20.323Z)

## Archivos leidos
- apps/frontend/src/App.tsx
- apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
- apps/frontend/tests/app.selector.test.tsx
- apps/frontend/tests/updateAvailabilityBanner.test.tsx
- scripts/start-docente-native.mjs
- scripts/testing/e2e-sandbox.mjs
- tests/gui-responsive/visual-fixtures.ts
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md

## Archivos cambiados
- apps/frontend/src/App.tsx
- apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
- apps/frontend/tests/app.selector.test.tsx
- apps/frontend/tests/updateAvailabilityBanner.test.tsx
- docs/AUTO_ENV.md
- docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
- scripts/start-docente-native.mjs
- scripts/tests/native-startup.contract.test.mjs
- tests/gui-responsive/visual-fixtures.ts

## Validacion ejecutada
- red_update_banner: `npm -C apps/frontend run test -- tests/updateAvailabilityBanner.test.tsx -t "no consulta releases externas cuando el build E2E desactiva la red de actualización" --reporter=dot` -> falla (exitCode=1, duracionMs=0)
  resultado: Antes del fix, fetch intentó api.github.com aunque el flag estaba activo; duración exacta no registrada.
- red_app_oauth: `npm -C apps/frontend run test -- tests/app.selector.test.tsx -t "no monta Google OAuth cuando el backend no tiene un Client ID configurado" --reporter=dot` -> falla (exitCode=1, duracionMs=2957)
  resultado: Regresión roja confirmada: se montó el provider con Client ID vacío.
- e2e_detected_google_egress: `npx playwright test -c tests/gui-responsive/playwright.ciclo.config.mjs --grep "recorre diseño, generación, entrega, evaluación, calificación y publicación"` -> falla (exitCode=1, duracionMs=0)
  resultado: El guard bloqueó accounts.google.com/gsi/client; fallo de diagnóstico esperado, no hubo egreso real.
- frontend_focal_tests: `npm -C apps/frontend run test -- tests/app.selector.test.tsx tests/updateAvailabilityBanner.test.tsx --reporter=dot` -> ok (exitCode=0, duracionMs=2800)
  resultado: 2 archivos, 22/22 pruebas aprobadas.
- frontend_typecheck: `npm -C apps/frontend run typecheck` -> ok (exitCode=0, duracionMs=1121)
  resultado: Typecheck frontend aprobado.
- frontend_lint: `npm -C apps/frontend run lint` -> ok (exitCode=0, duracionMs=9935)
  resultado: ESLint frontend sin warnings ni errores.
- native_startup_contract: `node --test scripts/tests/native-startup.contract.test.mjs` -> falla (exitCode=1, duracionMs=77)
  resultado: La aserción esperaba el puerto fijo 8080 del contrato anterior; se actualizó al asignador de puertos E2E.
- native_startup_contract_final: `node --test scripts/tests/native-startup.contract.test.mjs` -> ok (exitCode=0, duracionMs=73)
  resultado: 7/7 contratos aprobados.
- playwright_journey_no_egress: `npx playwright test -c tests/gui-responsive/playwright.ciclo.config.mjs --grep "recorre diseño, generación, entrega, evaluación, calificación y publicación"` -> ok (exitCode=0, duracionMs=132000)
  resultado: 1/1 aprobada; Playwright reportó 2.2 min (valor redondeado). Egress GitHub/Google=0; sandbox run 843059c5-0a2a-451d-a9fa-f73a773bcf11.
- sandbox_ports_released: `Verificar Get-NetTCPConnection en cuatro puertos derivados de E2E_RUN_ID` -> ok (exitCode=0, duracionMs=2000)
  resultado: docenteApi=0, docenteWeb=0, portalApi=0, alumnoWeb=0 listeners.
- wcag: `npm run guard:wcag` -> ok (exitCode=0, duracionMs=10012)
  resultado: WCAG contraste 103/103 PASS; política, semántica y diff CSS aprobados.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=1795)
  resultado: Gate TDD aprobado; subpruebas 8/8.
- sdd_audit: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=868)
  resultado: Auditoría SDD exitosa; SPEC-158 aprobado.
- docs_regeneration: `npm run docs:generate && npm run docs:check` -> ok (exitCode=0, duracionMs=2312)
  resultado: AUTO_ENV/AUTO_DOCS_INDEX regenerados por generador oficial y docs:check aprobado.
- api_contract_final: `npm run api:contract:check` -> ok (exitCode=0, duracionMs=1012)
  resultado: OpenAPI sincronizado y consistente: 279 rutas; ciclo de vida 82/82; tests del contrato 2/2.
- pipeline_contract_final: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=2879)
  resultado: 94/94 pruebas del contrato y pipeline-contract OK; escenarios simulados esperados de qa:full conservaron fail-closed.
- diff_check: `git diff --check` -> ok (exitCode=0, duracionMs=177)
  resultado: Sin errores de whitespace.

## Decisiones
- En E2E solo se permiten solicitudes loopback salvo mocks explícitos de la prueba; las demás se abortan y el test verde se convierte en fallo si hubo intento.
- GoogleOAuthProvider solo debe montarse tras recibir un Client ID; la función reaparece al llegar configuración válida.
- No se ejecutaron suites backend/coverage completas ni se usó Classroom real: no cambiaron entradas del alcance y ya hay pruebas focales para el diff.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- Classroom real permanece sin validar; el journey usa stubs locales.
- La materialización/restauración de configuración protegida DPAPI sigue bloqueada; no se reintentó.
- La autocalificación OMR global sigue cerrada hasta evidencia física gold/blind con cero discordancias.
- No se instaló ni publicó; la estabilidad completa y el paquete exacto siguen pendientes.

## Estado del arbol
```txt
M .github/workflows/release-stable-gate.yml
 M apps/backend/src/compartido/salud/rutasSalud.ts
 M apps/backend/tests/salud.test.ts
 M apps/frontend/src/App.tsx
 M apps/frontend/src/ui/version/UpdateAvailabilityBanner.tsx
 M apps/frontend/tests/app.selector.test.tsx
 M apps/frontend/tests/updateAvailabilityBanner.test.tsx
 M apps/frontend/vite.config.ts
 M docs/AUTO_ENV.md
 M docs/specs/SPEC-158_pruebas_locales_concurrencia.spec.md
 M package.json
 M scripts/api/CRUD_CATALOG.md
 M scripts/api/generate-openapi.mjs
 M scripts/api/openapi.json
 M scripts/start-docente-native.mjs
 M scripts/testing/start-frontend-e2e-server.mjs
 M scripts/tests/native-startup.contract.test.mjs
 M tests/gui-responsive/playwright.ciclo.config.mjs
 M tests/gui-responsive/visual-fixtures.ts
?? apps/backend/spa.traineddata
?? scripts/testing/e2e-sandbox.mjs
?? scripts/tests/e2e-sandbox.test.mjs
?? tests/gui-responsive/e2e-global-setup.mjs
```

## Siguiente paso recomendado
- Continuar el resto de la estabilización en copia local aislada: cerrar respaldo restaurable, leer Classroom solo si la sesión vigente está conectada, y completar los demás flujos sin instalar hasta pasar los gates locales.

## Artefactos generados
- Sin artefactos generados.

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: 2026-11-30-api-credential-reuse-jwt
- parentSessionId: -
- status: final
- generatedAt: 2026-12-01T01:33:52.846Z
- validationProfile: quick

## Agente
- name: unknown
- version: unknown
- provider: unknown
- kind: unknown
- channel: unknown

## Solicitud
- Aclarar las credenciales API locales duplicadas, limpiar las antiguas y prevenir nuevas emisiones innecesarias.

## Objetivo
- Confirmar el JWT local, reutilizar la sesión autorizada y dejar una única credencial activa para el cliente API local.

## Alcance
- CLI de autorización local y pruebas de regresión
- SPEC-070, skill y estado de release
- Verificación del runtime y limpieza de credenciales CLI

## Restricciones
- No imprimir ni extraer tokens o secretos.
- No revocar credenciales de clientes distintos.
- No modificar calificaciones ni datos de Classroom.
- No publicar ni instalar el candidato con gates incompletos.

## Acciones
- [ok] credential_cleanup: Se revocaron 17 entradas antiguas de EvaluaPro API CLI; quedó una activa y el status posterior siguió authenticated=true. (2026-12-01T01:23:15.082Z)

## Archivos leidos
- apps/backend/src/modulos/modulo_autenticacion/controladorApiDelegado.ts
- apps/frontend/src/apps/app_docente/GestionApiLocal.tsx
- scripts/api/evaluapro-client.mjs
- scripts/api/credential-store.windows.mjs
- SPEC-162_aislamiento_performance_jwt.spec.md

## Archivos cambiados
- .agents/skills/evaluapro-exam-workflow/SKILL.md
- docs/IA_TRAZABILIDAD_AGENTES.md
- docs/RELEASE_STATUS.md
- docs/specs/SPEC-070_api_first_automatizacion_docente.spec.md
- scripts/api/sesion-local-auth.mjs
- scripts/api/sesion-local.mjs
- scripts/tests/api-session-permissions.test.mjs

## Validacion ejecutada
- api_session_tests: `node --test scripts/tests/evaluapro-client.test.mjs scripts/tests/api-session-permissions.test.mjs` -> ok (exitCode=0, duracionMs=377)
  resultado: ✔ la autorización OMR pide solo scopes usados por el flujo de calificación (1.1753ms) | ✔ la sesión conserva el conjunto de solo lectura si no se indica propósito (0.1044ms) | ✔ status sin propósito conserva la consulta de autenticación sin exigir scopes (0.1013ms) | ✔ los scopes personalizados se limpian y deduplican (0.1191ms) | ... | ℹ todo 0 | ℹ duration_ms 276.3746
- lint: `npm run lint` -> ok (exitCode=0, duracionMs=31225)
  resultado: npm notice run evaluapro@1.2.32 lint | npm notice run npm run --workspaces --if-present lint | npm notice run backend@1.2.32 lint | npm notice run eslint "src/**/*.ts" "tests/**/*.ts" "scripts/**/*.ts" --max-warnings=0 | ... | npm notice run portal-alumno-cloud@1.2.32 lint | npm notice run eslint "src/**/*.ts" "tests/**/*.ts" --max-warnings=0
- typecheck: `npm run typecheck` -> ok (exitCode=0, duracionMs=8573)
  resultado: ✔ Generated Prisma Client (v7.10.1) to .\..\..\node_modules\@prisma\client in 513ms | Start by importing your Prisma Client (See: https://pris.ly/d/importing-client) | ✔ Generated Prisma Client (7.10.1) to .\src\infraestructura\baseDatos\generado\cliente in 82ms | npm notice run evaluapro@1.2.32 typecheck | ... | Loaded Prisma config from prisma.config.mjs. | Prisma schema loaded from prisma\schema.prisma.
- version_check: `npm run version:check` -> ok (exitCode=0, duracionMs=688)
  resultado: Versiones alineadas: 1.2.32 | npm notice run evaluapro@1.2.32 version:check | npm notice run node scripts/version-management.mjs check
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=1451)
  resultado: [coverage-exclusions-debt] OK (7 entradas verificadas) | npm notice run evaluapro@1.2.32 test:tdd:enforcement:ci | npm notice run npm run test:coverage:exclusions:debt | npm notice run evaluapro@1.2.32 test:coverage:exclusions:debt | npm notice run node scripts/testing/check-coverage-exclusions-debt.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1605)
  resultado: [docs] ok | npm notice run evaluapro@1.2.32 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- Cada consentimiento emite un registro nuevo, aunque coincidan nombre y scopes; renovar la sesión no los consolida.
- authorize ahora reutiliza una credencial autenticada que satisfaga los scopes, falla cerrado ante errores de red y reautoriza una credencial inválida confirmada por HTTP 401/403.
- Se conservaron los 10 scopes de la credencial actual y se revocaron 17 credenciales históricas del mismo cliente API CLI.
- El estado autenticado se verificó después de la limpieza; la clave JWT docente funciona en el runtime.
- business-auth mide rutas de la misma API Docente y se mantiene.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- Classroom continúa desconectado; no se hicieron lecturas reales de cursos o actividades.
- La release candidata sigue No-Go hasta gates para SHA exacto de main, Classroom lectura real e instalador firmado con E2E de instalación/rollback.

## Estado del arbol
```txt
M .agents/skills/evaluapro-exam-workflow/SKILL.md
 M docs/IA_TRAZABILIDAD_AGENTES.md
 M docs/RELEASE_STATUS.md
 M docs/specs/SPEC-070_api_first_automatizacion_docente.spec.md
 M reports/qa/latest/global-grade.json
 M scripts/api/sesion-local.mjs
 M scripts/tests/api-session-permissions.test.mjs
?? .tmp/
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-12-01/
?? scripts/api/sesion-local-auth.mjs
```

## Siguiente paso recomendado
- Completar la vinculación autorizada de Classroom para validar lecturas; luego cerrar los gates de main y del instalador firmado antes de promover la release.

## Artefactos generados
- docs/handoff/sesiones/2026-12-01/2026-11-30-api-credential-reuse-jwt.json
- docs/handoff/sesiones/2026-12-01/2026-11-30-api-credential-reuse-jwt.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

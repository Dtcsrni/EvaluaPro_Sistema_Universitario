# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: api-limit-runtime-env-2026-12-08
- parentSessionId: -
- status: final
- generatedAt: 2026-12-08T12:09:15.733Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Reducir las solicitudes redundantes a la API y elevar el límite local efectivo.

## Objetivo
- Mantener la cuota local en 10000 por 15 minutos, evitar heredar límites obsoletos del supervisor y validar localmente la política de reintentos/sondeos sin desalinear componentes instalados.

## Alcance
- Rate limit docente-local
- Carga de .env instalado en launcher
- Política de reintentos y sondeos frontend

## Restricciones
- Sin escribir en registros académicos reales
- Sin crear ni instalar instalador
- No actualizar frontend o backend por separado
- Mantener límites de credenciales y refresh separados

## Acciones
- [ok] test: TDD rojo: dos pruebas reprodujeron herencia del límite 5000 y valores heredados cuando .env no los define. (2026-12-08T12:09:15.733Z)
- [ok] test: Runtime env verde: 16/16 pruebas de override, limpieza y aislamiento de perfiles. (2026-12-08T12:09:15.733Z)
- [ok] test: Backend focal verde: 5/5 pruebas de configuración y rate limit; typecheck backend aprobado. (2026-12-08T12:09:15.733Z)
- [ok] validation: La API instalada 1.2.33 anuncia RateLimit-Limit 10000 y 10000;w=900; readiness, UI y Hub responden HTTP 200. (2026-12-08T12:09:15.733Z)
- [ok] validation: El commit de reducción de solicitudes está en el checkout fuente, pero no es ancestro del build instalado 1.2.33; no se desplegó parcialmente para evitar desfase. (2026-12-08T12:09:15.733Z)

## Archivos leidos
- Sin lecturas registradas.

## Archivos cambiados
- apps/backend/src/configuracion.ts
- apps/backend/tests/configuracion.entorno.test.ts
- docs/AUTO_ENV.md
- docs/specs/SPEC-085_reintentos-seguros-flujos-api.spec.md
- scripts/runtime-env.mjs
- scripts/tests/runtime-env.test.mjs
- apps/backend/spa.traineddata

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
- pipeline_contract_check: `npm run pipeline:contract:check` -> ok (exitCode=0, duracionMs=2705)
  resultado: ✔ Stable Gate invoca el mismo guard para checkout inicial, checkpoints y guard final (2.5155ms) | ▶ el guard del checkout candidato solo permite EOL sin cambios semánticos | ✔ acepta diferencias CRLF/LF sin contenido distinto (439.668ms) | ✔ acepta EOL-only en JSON de evidencia fuera de la allowlist histórica (355.1126ms) | ... | npm notice run evaluapro@1.2.34 pipeline:contract:check | npm notice run node scripts/pipeline-contract-check.mjs
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1034)
  resultado: [docs] ok | npm notice run evaluapro@1.2.34 docs:check | npm notice run node scripts/docs.mjs --check

## Decisiones
- El default de docente-local es 10000 por 15 minutos; los otros perfiles conservan 5000.
- Los cuatro límites API de docente-local se leen autoritativamente del .env instalado y se eliminan del entorno hijo si faltan.
- La optimización de reintentos y sondeos permanece integrada en el código fuente; su aplicación a runtime queda para una promoción coherente de todos los componentes después de estabilidad local.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- El frontend instalado 1.2.33 aún no contiene el commit de reducción de solicitudes; el API sí tiene la cuota elevada efectiva.

## Estado del arbol
```txt
M apps/backend/src/configuracion.ts
 M apps/backend/tests/configuracion.entorno.test.ts
 M docs/AUTO_ENV.md
 M docs/specs/SPEC-085_reintentos-seguros-flujos-api.spec.md
 M scripts/runtime-env.mjs
 M scripts/tests/runtime-env.test.mjs
?? apps/backend/spa.traineddata
```

## Siguiente paso recomendado
- Incluir frontend, backend y launcher con identidad de build única en el candidato local; ejecutar sus pruebas por módulo y completar la estabilidad antes de crear el instalador.

## Artefactos generados
- docs/handoff/sesiones/2026-12-08/api-limit-runtime-env-2026-12-08.json
- docs/handoff/sesiones/2026-12-08/api-limit-runtime-env-2026-12-08.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: fixed-question-set-main-integration-2026-12-08
- parentSessionId: -
- status: final
- generatedAt: 2026-12-08T13:55:54.991Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Integrar la guardia de conjunto fijo y comprobar generación de un lote sintético completo de 14 exámenes; reducir solicitudes redundantes y elevar la cuota local de API.

## Objetivo
- Mantener los componentes API y frontend coordinados en fuente, bloquear PDFs/lotes incompletos y verificar estructura, QR y reintento idempotente del lote sintético.

## Alcance
- Cuota y reintentos API
- Generación y previsualización PDF
- Integración de lote sintético de 14 alumnos
- SPEC-042 y trazabilidad

## Restricciones
- No escribir en materias ni registros reales
- No habilitar OMR global
- No crear ni instalar instalador
- Conservar los cambios ajenos del árbol

## Acciones
- [ok] integration: Integrados en main los cambios API de cuota local de 10,000/15 min y la guardia para conjuntos fijos; commits 1e357e9f y 32f45a1f. (2026-12-08T13:55:54.991Z)
- [ok] test: En SQLite sintética, la regresión de conjunto fijo incompleto y el pool explícito pasan; el lote de 14 comprueba 14 folios, 28 páginas, QR firmado concordante con mapas y reintento sin duplicados. (2026-12-08T13:55:54.991Z)
- [ok] validation: ESLint focal, typecheck backend, SDD audit, TDD enforcement (8/8) y docs check aprobados. (2026-12-08T13:55:54.991Z)
- [ok] validation: La instalación activa responde readiness/version HTTP 200 y anuncia RateLimit-Limit=10000; su build sigue siendo 1.2.33, anterior al frontend que reduce sondeos/reintentos. (2026-12-08T13:55:54.991Z)

## Archivos leidos
- docs/handoff/sesiones/2026-12-07/xadiva-fixed-set-capacity-2026-12-06.md
- docs/specs/SPEC-042_diseno_produccion_examenes_omr.spec.md
- docs/specs/SPEC-085_reintentos-seguros-flujos-api.spec.md

## Archivos cambiados
- apps/backend/src/configuracion.ts
- apps/backend/tests/configuracion.entorno.test.ts
- scripts/runtime-env.mjs
- scripts/tests/runtime-env.test.mjs
- apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generacionPlantillas.ts
- apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/previsualizacionPlantillas.ts
- apps/backend/src/modulos/modulo_generacion_pdf/domain/politicaCapacidadReactivos.ts
- apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
- docs/specs/SPEC-042_diseno_produccion_examenes_omr.spec.md

## Validacion ejecutada
- fixed_set_capacity: `npm run test -- tests/integracion/plantillasCrudYPreview.test.ts -t 'respeta la capacidad por alumno|no confirma ni persiste un conjunto explícito' --reporter=dot` -> ok (exitCode=0, duracionMs=23350)
  resultado: 2 aprobadas, 8 omitidas por filtro; SQLite temporal.
- batch_14_e2e: `npm run test -- tests/integracion/plantillasCrudYPreview.test.ts -t 'genera por defecto un lote único' --reporter=dot` -> ok (exitCode=0, duracionMs=16200)
  resultado: 1 aprobada, 9 omitidas; 14 exámenes, 28 páginas PDF, folios únicos, QR firmado/mapa concordantes y reintento idempotente.
- backend_eslint: `npx eslint tests/integracion/plantillasCrudYPreview.test.ts --max-warnings=0` -> ok (exitCode=0, duracionMs=5003)
  resultado: Sin warnings.
- backend_typecheck: `npm run typecheck` -> ok (exitCode=0, duracionMs=5478)
  resultado: Prisma Client generado y TypeScript sin errores.
- sdd_audit: `npm run sdd:audit` -> ok (exitCode=0, duracionMs=1146)
  resultado: Todas las especificaciones cumplen la política.
- tdd_enforcement: `npm run test:tdd:enforcement:ci` -> ok (exitCode=0, duracionMs=2031)
  resultado: 8/8 checks aprobados.
- docs_check: `npm run docs:check` -> ok (exitCode=0, duracionMs=1727)
  resultado: Documentación válida.
- api_live_readonly: `GET /api/salud/ready; GET /api/version` -> ok (exitCode=0, duracionMs=500)
  resultado: HTTP 200 en ambos; límite 10,000/900 s. No se emitieron operaciones de escritura.

## Decisiones
- No se desplegó frontend por separado: la instalación permanece en build 1.2.33 y el requisito exige mantener backend/frontend coordinados.
- Se conserva el perfil OMR/fingerprint vigente; no se importó lógica de perfil visual ausente en main y no se habilitó la autocalificación global.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- El sondeo reducido del frontend aún no está instalado localmente; requiere una actualización conjunta tras superar estabilidad.
- La prueba de lote es sintética por API/SQLite; no cubre GUI instalada ni impresión física/Epson.
- La instalación, reversión completa de rutas, Classroom real de solo lectura y los demás flujos siguen pendientes.

## Estado del arbol
```txt
M apps/backend/src/index.ts
 M apps/backend/tests/integracion/plantillasCrudYPreview.test.ts
 M docs/specs/SPEC-042_diseno_produccion_examenes_omr.spec.md
 M docs/specs/docente_release_smoke_runtime.spec.md
?? apps/backend/spa.traineddata
?? apps/backend/src/arranqueMantenimiento.ts
?? apps/backend/tests/arranqueMantenimiento.test.ts
```

## Siguiente paso recomendado
- Probar generación/regeneración por la interfaz local aislada y avanzar con los flujos docentes restantes; no empaquetar hasta superar los gates locales de estabilidad.

## Artefactos generados
- docs/handoff/sesiones/2026-12-08/fixed-question-set-main-integration-2026-12-08.json
- docs/handoff/sesiones/2026-12-08/fixed-question-set-main-integration-2026-12-08.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

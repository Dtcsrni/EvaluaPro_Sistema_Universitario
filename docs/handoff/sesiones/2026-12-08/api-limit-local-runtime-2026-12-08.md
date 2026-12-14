# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: api-limit-local-runtime-2026-12-08
- parentSessionId: api-request-volume-2026-12-08
- status: final
- generatedAt: 2026-12-08T11:25:02.720Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: Codex desktop

## Solicitud
- Aplicar en Tezkatli el límite API elevado solicitado y verificar el runtime local.

## Objetivo
- Aumentar de forma controlada el límite efectivo de solicitudes de la API local, preservando la coherencia de versión y el respaldo reversible.

## Alcance
- Configuración local RATE_LIMIT_LIMIT
- Reinicio administrado del proceso prod por Installer Hub
- Verificación HTTP de API, UI y Hub

## Restricciones
- No modificar materias reales ni datos académicos.
- No instalar un paquete ni cambiar solo frontend o backend.
- Conservar el respaldo DPAPI y la reversión de RATE_LIMIT_LIMIT=2000.

## Acciones
- [ok] backup: Validado manifiesto protegido y SHA-256 del respaldo cifrado DPAPI de 11 archivos antes de cambiar configuración. (2026-12-08T11:21:58.391Z)
- [ok] configuration: Actualizada únicamente RATE_LIMIT_LIMIT de 2000 a 5000 en el .env de la instalación local. (2026-12-08T11:21:58.391Z)
- [ok] runtime-validation: Reinicio de prod solicitado al Hub; API anuncia 5000 por ventana de 900 s, UI y Hub responden HTTP 200. (2026-12-08T11:21:58.391Z)
- [ok] validation: Contratos de trazabilidad y handoff: 18/18 pruebas aprobadas. (2026-12-08T11:23:41.373Z)
- [ok] version-validation: Confirmada coherencia de versión/build entre API, Hub y bundle frontend instalado. (2026-12-08T11:24:39.301Z)

## Archivos leidos
- docs/handoff/sesiones/2026-12-08/api-request-volume-2026-12-08.md
- scripts/launcher-dashboard.mjs
- scripts/runtime-env.mjs
- apps/backend/src/configuracion.ts
- runtime/apps/frontend/dist-docente/index.html
- runtime/apps/frontend/dist-docente/assets/index-DYBBYcj3-hf.js

## Archivos cambiados
- runtime local: .env (solo RATE_LIMIT_LIMIT=2000→5000)

## Validacion ejecutada
- rate_limit_before: `GET http://127.0.0.1:4000/api/version` -> ok (exitCode=0, duracionMs=0)
  resultado: HTTP 200; RateLimit-Limit=2000; RateLimit-Policy=2000;w=900; duración individual no medida.
- local_config_restart_smoke: `Validar respaldo DPAPI; cambiar solo RATE_LIMIT_LIMIT; POST Hub /api/restart task=prod; consultar API /api/version, UI / y Hub /api/status.` -> ok (exitCode=0, duracionMs=4183)
  resultado: HTTP 200; límite efectivo 5000; política 5000;w=900; UI 200; Hub 1.2.33 y prod en ejecución; hash del archivo DPAPI coincide con manifiesto.
- traceability_tests: `npm run test:ia:traceability` -> ok (exitCode=0, duracionMs=0)
  resultado: 7/7 pruebas aprobadas; duración externa no capturada por el wrapper.
- handoff_tests: `npm run test:ia:handoff` -> ok (exitCode=0, duracionMs=0)
  resultado: 11/11 pruebas aprobadas; duración externa no capturada por el wrapper.
- local_build_coherence: `GET API /api/version; GET Hub /api/status; GET frontend / and served JS bundle; compare build IDs.` -> ok (exitCode=0, duracionMs=0)
  resultado: API, Hub y UI en 1.2.33; build ID 47e8582d-cfdf-42dd-93fa-ace26bc8ff43 coincide en API/Hub y aparece en el bundle docente; RateLimit-Limit=5000. Duración no medida.

## Decisiones
- El límite activo local quedó en 5000; el default del backend fuente también es 5000.
- La versión instalada se mantuvo coherente en 1.2.33; no se copió un artefacto frontend/backend aislado ni se creó instalador.
- La reducción de solicitudes está implementada y probada en la candidata fuente, pero aún no está activa en la UI/backend instalados; se aplicará conjuntamente cuando la versión local completa pase sus gates.
- La instancia activa conserva 1.2.33/build 47e8582d en front, back y Hub; el código de reducción de solicitudes de la candidata 1.2.34 no se inyectó parcialmente.
- La traza sustituye la ruta personal del checkout por un alias para no registrar datos del usuario.

## Supuestos
- Sin supuestos declarados.

## Riesgos abiertos
- La versión instalada 1.2.33 aún no contiene el cambio candidato de reducción de llamadas; la activación debe reemplazar front y back juntos tras validar la versión local completa.

## Estado del arbol
```txt
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-12-08/api-limit-local-runtime-2026-12-08.json
?? docs/handoff/sesiones/2026-12-08/api-limit-local-runtime-2026-12-08.md
```

## Siguiente paso recomendado
- Completar y validar localmente el candidato completo de forma coherente; después activar las mejoras de cliente y backend juntas sin crear el instalador antes del gate de estabilidad.

## Artefactos generados
- XadivaQA/config-restore-20261208-01/config-backup.dpapi
- XadivaQA/config-restore-20261208-01/rate-limit-change-20261208.json

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

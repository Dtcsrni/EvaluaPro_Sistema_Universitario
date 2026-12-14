# Handoff IA - Sesion

- traceSchemaVersion: 1.0.0
- sessionId: goal-local-teacher-e2e-2026-12-12
- parentSessionId: -
- status: final
- generatedAt: 2026-12-12T16:15:33.010Z
- validationProfile: quick

## Agente
- name: Codex
- version: unknown
- provider: OpenAI
- kind: assistant
- channel: API

## Solicitud
- Continuar la estabilización local y validar los flujos docentes con una copia sintética aislada.

## Objetivo
- Demostrar generación de lotes de 14 alumnos y un recorrido docente sintético de banco a OMR, calificación, lista y portal, preservando el runtime productivo.

## Alcance
- E2E de banco y generación PDF
- E2E de lote de 14 exámenes
- E2E integral con OMR sintético, lista y portal QA
- Preflight Classroom solo lectura

## Restricciones
- SQLite, puertos, perfil y artefactos de E2E aislados en TEMP
- No modificar la instalación activa ni materias reales
- No escribir en Classroom real ni leer cursos al detectar identidad desconectada

## Acciones
- [ok] validation: E2E de banco y lote sintético de un examen aprobado. (2026-12-12T16:15:33.009Z)
- [ok] validation: E2E de interfaz con 14 alumnos, 28 páginas y hash PDF aprobado. (2026-12-12T16:15:33.009Z)
- [ok] validation: Recorrido integral docente con OMR sintético, calificación, lista y portal de prueba aprobado. (2026-12-12T16:15:33.009Z)
- [falla] diagnostic: Classroom local permanece desconectado y la identidad de integración no coincide; se detuvo antes de leer cursos. (2026-12-12T16:15:33.009Z)

## Archivos leidos
- tests/gui-responsive/journey-docente-integral.spec.ts
- tests/gui-responsive/banco-reactivos.spec.ts
- tests/gui-responsive/playwright.ciclo.config.mjs
- scripts/testing/e2e-sandbox.mjs
- .agents/skills/xadiva-local-e2e/SKILL.md
- .agents/skills/evaluapro-exam-batch-qa/SKILL.md
- .agents/skills/evaluapro-classroom-grade-audit/SKILL.md

## Archivos cambiados
- Sin cambios detectados.

## Validacion ejecutada
- e2e_banco_sintetico: `npm exec -- playwright test -c tests/gui-responsive/playwright.ciclo.config.mjs tests/gui-responsive/banco-reactivos.spec.ts` -> ok (exitCode=0, duracionMs=38100)
  resultado: 1/1; recorrido banco → preview → lote 1 examen/2 páginas → descarga → calificación sintética; sandbox temporal.
- e2e_lote_14: `npm exec -- playwright test -c tests/gui-responsive/playwright.ciclo.config.mjs tests/gui-responsive/journey-docente-integral.spec.ts --grep "lote sintético completo de 14 alumnos"` -> ok (exitCode=0, duracionMs=24800)
  resultado: 1/1; 14 exámenes, 28 páginas, 14 folios únicos, un POST de lote y SHA de descarga coincidente.
- e2e_journey_integral: `npm exec -- playwright test -c tests/gui-responsive/playwright.ciclo.config.mjs tests/gui-responsive/journey-docente-integral.spec.ts --grep "recorre diseño, generación, entrega, evaluación, calificación y publicación"` -> ok (exitCode=0, duracionMs=132000)
  resultado: 1/1 (2.2m); OMR de captura sintética generada, vínculo, calificación, lectura/exportación de lista y portal de prueba; sin Classroom.
- api_session_status: `node scripts/api/sesion-local.mjs status` -> ok (exitCode=0, duracionMs=700)
  resultado: API 1.2.33; authenticated; classroom:pull y scopes requeridos presentes; no se imprimieron credenciales.
- classroom_readonly_preflight: `EvaluaproClient.preflight({ comprobarClassroom: true, requiredPermissions: ["classroom:pull"] })` -> ok (exitCode=0, duracionMs=700)
  resultado: authenticated=true; permiso satisfecho; conectado=false e identidadCoincidente=false; no se consultaron cursos ni actividades.

## Decisiones
- Mantener autocalificación global cerrada: estas pruebas son sintéticas y no validan capturas físicas ciegas.
- No instalar ni empaquetar; la instalación activa continúa en 1.2.33 y los gates de estabilidad no han cerrado.
- No consultar Classroom real mientras la integración reporte disconnected e identidad no coincidente.

## Supuestos
- Las bases y datos de los E2E fueron generados por el sandbox de Playwright con fixtures ficticios.

## Riesgos abiertos
- Classroom real no verificado por desconexión/identidad discordante.
- Falta evidencia OMR física ciega con cero discordancias y validación de firma/hash del instalador exacto.
- No se actualizó la instalación activa; los cambios de main aún no están en runtime.

## Estado del arbol
```txt
?? apps/backend/spa.traineddata
?? docs/handoff/sesiones/2026-12-08/local-gui-journey-2026-12-08.json
?? docs/handoff/sesiones/2026-12-08/local-gui-journey-2026-12-08.md
?? docs/handoff/sesiones/2026-12-12/sesion-2026-12-12T07-15-16.356Z.json
?? docs/handoff/sesiones/2026-12-12/sesion-2026-12-12T07-15-16.356Z.md
?? docs/handoff/sesiones/2026-12-12/sesion-2026-12-12T13-27-08.601Z.json
?? docs/handoff/sesiones/2026-12-12/sesion-2026-12-12T13-27-08.601Z.md
?? docs/handoff/sesiones/2026-12-12/thread-6b102bcc-0f1c-83e9-80ee-ed523bde10c6.json
?? docs/handoff/sesiones/2026-12-12/thread-6b102bcc-0f1c-83e9-80ee-ed523bde10c6.md
```

## Siguiente paso recomendado
- Resolver la identidad/conexión Classroom mediante el flujo OAuth aprobado y continuar la validación local de OMR físico y del candidato exacto; no publicar hasta cerrar todos los gates.

## Artefactos generados
- docs/handoff/sesiones/2026-12-12/goal-local-teacher-e2e-2026-12-12.json
- docs/handoff/sesiones/2026-12-12/goal-local-teacher-e2e-2026-12-12.md

## Completitud semantica
- isComplete: true
- Sin pendientes semanticos.

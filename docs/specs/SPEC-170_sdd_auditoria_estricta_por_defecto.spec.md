---
id: SPEC-170
titulo: Auditoría SDD estricta y modular
version: 1.0.0
fecha: 2026-12-02
autor: Codex
modulo: calidad_sdd_ci
estado: approved
---

## Contexto

`npm run sdd:audit` actualmente acepta el modo permisivo, que puede pasar una
spec aunque su matriz no vincule una prueba. El modo estricto ya existe y se
puede ejecutar por separado; la rama principal de CI no lo ejecuta en cada
cambio. Esto deja que una modificación de código o gobernanza llegue a los
gates posteriores sin validar el contrato básico de las specs. La auditoría es
local y pequeña, por lo que puede correr como preflight en cada CI y como gate
focal al cambiar specs, políticas o el propio auditor.

La auditoría valida estructura y existencia de pruebas, no demuestra cobertura
semántica ni el orden histórico Rojo-Verde. Ese límite debe conservarse en la
política TDD y en los reportes de cierre.

## Requisitos Funcionales

- **REQ-001:** `validateSpecContent()`, `runSddAudit()` y `npm run sdd:audit`
  usan modo estricto por defecto; las llamadas que necesiten validar formato
  histórico permisivo deben solicitarlo explícitamente.
- **REQ-002:** El workflow `CI Checks` ejecuta `npm run sdd:audit` para cada
  evento que active la verificación, antes de los jobs de gates.
- **REQ-003:** El mapa local de pruebas afectadas selecciona `sdd:audit` y
  `test:sdd:policy` cuando cambian specs, políticas SDD/TDD, el auditor o sus
  pruebas, sin seleccionar suites funcionales grandes.

## Criterios de Aceptación

1. Una spec sin una ruta de test existente falla al llamar al validador sin
   opciones; el modo permisivo solo pasa cuando se pide explícitamente.
2. El contrato de workflow demuestra que el job siempre ejecutado
   `detectar_cambios` invoca `npm run sdd:audit`.
3. Los cambios de SDD/TDD/specs y del auditor activan el grupo local `docs` y
   exponen ambos comandos SDD en la salida de impacto.
4. `npm run sdd:audit`, `npm run test:sdd:policy`,
   `node scripts/tests/ci-workflow-contract.test.mjs`,
   `node scripts/tests/affected-ci-resolver.test.mjs` y
   `npm run pipeline:contract:check` pasan localmente.
5. La documentación declara que el gate de estructura no prueba por sí solo el
   contenido semántico de las pruebas ni el orden Rojo-Verde.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | La API de auditoría usa estricto por defecto y el modo permisivo es explícito | `scripts/tests/sdd-audit.test.mjs` | Verde local; CI del SHA nuevo pendiente |
| REQ-002 | CI Checks ejecuta la auditoría SDD en su job de detección | `scripts/tests/ci-workflow-contract.test.mjs` | Verde local; CI del SHA nuevo pendiente |
| REQ-003 | El resolver local asigna comandos SDD focales a cambios de gobernanza | `scripts/tests/affected-ci-resolver.test.mjs` | Verde local; CI del SHA nuevo pendiente |

---
id: SPEC-161
titulo: Incrementos SemVer por hitos significativos y promoción con gates verdes
version: 1.0.0
fecha: 2026-11-30
autor: Codex
modulo: devops
estado: approved
---

## Contexto

El comando de versión canónica permite elevar SemVer sin indicar el impacto del cambio ni relacionarlo con una spec. Esto facilita incrementos por commits, documentación o correcciones aisladas. La versión debe representar un hito de producto y la promoción estable debe conservar el gate Go/No-Go existente.

## Requisitos Funcionales

- REQ-001: `version:set` exige impacto SemVer `major`, `minor` o `patch` para elevar la base, o transición `prerelease`/`promotion` para avanzar el canal; también exige spec aprobada/implementada y justificación. Sin esos datos no modifica archivos.
- REQ-002: La clasificación elegida debe corresponder al movimiento de SemVer solicitado; el comando rechaza incrementos incongruentes antes de escribir proyecciones.
- REQ-003: Documentación, refactor, pruebas y correcciones ordinarias se agrupan en el hito vigente y no elevan la versión por commit. Un incremento identifica una candidata significativa, no autoriza publicación ni instalación.
- REQ-004: La publicación estable continúa condicionada a todos los checks verdes del gate estable, al candidato/SHA exacto y a las evidencias requeridas. Si cualquier gate falta o falla, la decisión es No-Go.
- REQ-005: Las correcciones de una candidata no publicada conservan su versión; una versión pública nunca se reutiliza con contenido distinto.
- REQ-006: Cada incremento registra versión origen/destino, tipo de impacto, spec y justificación en `docs/release/version-history.json`; el registro y las proyecciones se escriben atómicamente, y `version:check` detecta historial ausente, inválido o desalineado.

## Criterios de Aceptación

1. `version:set` sin clasificación, spec o justificación falla sin modificar ningún destino.
2. Una spec inexistente o en estado `draft` no habilita el incremento.
3. `patch`, `minor` y `major` aceptan solo movimientos compatibles con SemVer; `prerelease` y `promotion` aceptan solo transiciones válidas de canal. Los demás movimientos fallan sin escrituras parciales.
4. Una justificación válida con spec aprobada actualiza todas las proyecciones como operación atómica.
5. Cambios de una candidata no publicada pueden corregirse sin otro incremento; el gate estable mantiene No-Go ante evidencia faltante o checks fallidos.
6. El historial conserva cada decisión, verifica su cadena desde la versión base y no acepta una edición manual de versión que no tenga registro correspondiente.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-003, REQ-005, REQ-006 | Rechazo de intención ausente, spec inválida y clasificación SemVer incongruente; historial encadenado e íntegro | `scripts/tests/version-management.test.mjs` | Rojo reproducido por intención/clasificación e historial ausentes; Verde 5/5, incluido append atómico y detección de deriva |
| REQ-004 | No-Go ante gates/evidencias faltantes y Go solo con candidato exacto | `scripts/tests/release-stable-promotion.test.mjs` | Gate local 31/31; requiere CI externo y evidencia real antes de promover |

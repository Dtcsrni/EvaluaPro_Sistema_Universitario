---
id: SPEC-157
titulo: Auditoría verificable de trazabilidad SDD
version: 1.0.0
fecha: 2026-11-30
autor: Codex
modulo: gobernanza
estado: approved
---

## Contexto

El auditor SDD puede aceptar matrices sin pruebas reconocibles y encabezados presentes fuera de sus secciones. Una auditoría estructural no demuestra el orden temporal del ciclo TDD.

## Requisitos Funcionales

- REQ-001: Las especificaciones nuevas o modificadas deben vincular al menos un archivo de prueba existente en su matriz, dentro del repositorio.
- REQ-002: El auditor debe identificar las secciones como encabezados Markdown y rechazar rutas de pruebas fuera del repositorio.
- REQ-003: La política debe distinguir la evidencia automatizable de trazabilidad y cobertura de la evidencia del ciclo rojo-verde-refactor.
- REQ-004: SDD y TDD deben exigir análisis de impacto de cambios sobre contratos, consumidores, datos históricos y pruebas, con regresiones proporcionales al riesgo y registro explícito de validaciones faltantes.

## Criterios de Aceptación

1. Una matriz vacía o sin archivo de prueba reconocible falla en el modo estricto para cambios nuevos.
2. Un encabezado citado en texto y una ruta que escape del repositorio no satisfacen el contrato.
3. El auditor informa sus límites y conserva una vía explícita para diagnosticar deuda histórica.
4. Las políticas indican cómo seleccionar y ampliar pruebas cuando se modifica comportamiento existente sin afirmar que el análisis automatizado demuestra ausencia de regresiones.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Validación de matriz, encabezados y rutas | `scripts/tests/sdd-audit.test.mjs` | 11 pruebas focales aprobadas; `npm run sdd:audit` verde |
| REQ-003 | Política de evidencia TDD y SDD | `scripts/tests/sdd-audit.test.mjs` | 11 pruebas focales aprobadas; auditoría de políticas local aprobada |
| REQ-004 | Políticas de impacto y prevención de regresiones | `scripts/tests/sdd-audit.test.mjs` | 11 pruebas focales aprobadas; auditoría de políticas local aprobada |

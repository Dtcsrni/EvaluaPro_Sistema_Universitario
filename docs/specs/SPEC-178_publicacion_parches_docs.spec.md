---
id: SPEC-178
titulo: Aplicacion robusta de parches de documentacion generada
version: 1.0.0
fecha: 2026-12-05
autor: Codex
modulo: devops
estado: approved
---

# SPEC-178: Aplicacion robusta de parches de documentacion generada

## Contexto

El workflow `Auto-Generate Docs` produce un parche binario desde el índice del job generador y lo aplica en un checkout limpio de publicación. `git apply --index` puede rechazar archivos de texto generados cuando la representación del árbol de trabajo y el índice no coinciden. La publicación debe validar el parche contra el árbol de trabajo, aplicarlo allí y volver a indexar los documentos antes del commit. El cambio solo afecta automatización de documentación; no cambia producto, datos ni versión.

## Requisitos Funcionales

- **REQ-001:** El job publicador valida que el parche puede aplicarse antes de modificar archivos.
- **REQ-002:** El job aplica el parche al árbol de trabajo sin la opción `--index`, luego indexa `docs` explícitamente y confirma únicamente si hay cambios.
- **REQ-003:** El contrato de workflow evita volver a introducir `git apply --index` para este artefacto.
- **REQ-004:** La corrección no incrementa la versión del producto ni altera los artefactos existentes de QA.
- **REQ-005:** Un cambio acotado al publicador automático de docs selecciona el contrato Core de docs y no escala a gates Extended ajenos.

## Criterios de Aceptación

1. La prueba de contrato falla con el workflow que usa `git apply --index` y pasa al validar, aplicar e indexar en pasos separados.
2. La prueba focal del contrato de workflows queda en verde.
3. El diff del arreglo se limita a la especificación, la prueba de contrato y `autogen-docs.yml`.
4. No se modifica la versión del producto ni se publica una release con gates incompletos.
5. La matriz afectada confirma `escalation=affected`, activa `core_contract_docs_gov` y omite los jobs Extended funcional, performance y compliance.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-003 | El publicador valida/aplica al árbol de trabajo y luego indexa `docs`, sin `git apply --index` | `scripts/tests/ci-redesign-contract.test.mjs` | Local 1/1 y pipeline 94/94 verdes; CI docs-only pendiente |
| REQ-004 | La corrección no cambia producto/versiones ni publica con gates incompletos | `scripts/tests/ci-redesign-contract.test.mjs` | Confirmado por diff: sin cambio de versión; promoción estable sigue bloqueada por gate Classroom |
| REQ-005 | El selector ejecuta solo Core docs para el publicador y omite gates Extended ajenos | `scripts/tests/ci-redesign-contract.test.mjs` | Local focal verde; pendiente CI de SHA final |

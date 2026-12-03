---
id: SPEC-089
titulo: CI del candidato para promoción estable
version: 1.1.0
fecha: 2026-12-03
autor: Codex
modulo: release
estado: approved
---

## Contexto

El gate estable exige diez ejecuciones verdes consecutivas de CI. Ese conteo histórico no prueba que el código que se va a publicar haya pasado sus propios controles y retrasa una promoción aunque el candidato exacto esté validado. La promoción debe decidirse con evidencia trazable al SHA inmutable del candidato.

## Requisitos Funcionales

- **REQ-001:** El gate estable no debe exigir una cantidad fija de ejecuciones históricas consecutivas.
- **REQ-002:** El gate debe exigir una ejecución completada y exitosa de `CI Checks` para el SHA completo del candidato en la rama `main`.
- **REQ-003:** El artefacto Installer Windows usado para promoción debe provenir de una ejecución completada y exitosa de `CI Installer Windows` para el mismo SHA candidato en `main`.
- **REQ-004:** La decisión estable debe registrar el SHA y el identificador de ejecución de CI del candidato; debe rechazar ejecuciones de otro SHA, rama, workflow, estado o conclusión.
- **REQ-005:** El contrato de evidencia y el generador no deben requerir `ciConsecutivoVerde`; la evidencia histórica existente se conserva como registro histórico, sin participar en la decisión actual.
- **REQ-006:** La QA automatizada, la evidencia versionada, el manifiesto firmado del instalador y la preparación de rollback continúan como gates independientes.
- **REQ-007:** El gate estable ejecuta `npm run test:coverage:ci` dentro del checkout inmutable del SHA candidato; un fallo o ejecución incompleta impide la promoción.
- **REQ-008:** La prueba real obligatoria de Classroom se valida desde el archivo `classroom-e2e-real.json` dentro del directorio de evidencia versionada de la misma versión, y la ruta efectiva se pasa explícitamente al validador.

## Criterios de Aceptación

- **AC-001 (REQ-001):** Una sola ejecución verde del SHA candidato satisface el control CI sin consultar una racha anterior.
- **AC-002 (REQ-002, REQ-003):** El gate acepta ejecuciones exitosas coincidentes en SHA y rama y rechaza SHA o rama distintos, ejecución pendiente, fallo, workflow no esperado o ausencia de ejecución.
- **AC-003 (REQ-004):** `decision.json` identifica el SHA, workflow, run ID y conclusión usados para el control CI.
- **AC-004 (REQ-005):** La validación de evidencia acepta manifiestos nuevos sin `ciConsecutivoVerde` y mantiene la lectura de evidencias históricas.
- **AC-005 (REQ-006):** Un CI candidato verde no omite ni reemplaza los controles de QA, evidencia, instalador o rollback.
- **AC-006 (REQ-007):** El workflow ejecuta la cobertura completa del checkout `candidate` y termina antes de emitir la decisión estable; no acepta cobertura de otro SHA.
- **AC-007 (REQ-008):** Con `evidence_dir` explícito o predeterminado, el workflow valida `<evidence_dir>/classroom-e2e-real.json`; no usa la ruta manual histórica por defecto.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-003 | Selección y validación de la ejecución del SHA candidato | `scripts/tests/release-ci-candidate.test.mjs` | Implementado |
| REQ-004, REQ-006 | Decisión estable conserva CI del candidato y gates independientes | `scripts/tests/release-stable-promotion.test.mjs` | Implementado |
| REQ-005 | Compatibilidad del manifiesto sin contador de racha | `scripts/tests/release-evidence-contract.test.mjs` | Implementado |
| REQ-001, REQ-002, REQ-003 | El workflow consulta CI Checks y valida Installer Windows del mismo candidato | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-007, REQ-008 | Cobertura y Classroom se validan desde el SHA y la carpeta de evidencia de la candidata | `scripts/tests/ci-workflow-contract.test.mjs` | En implementación |

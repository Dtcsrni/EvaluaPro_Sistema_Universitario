---
id: SPEC-168
titulo: No fallar contratos de empaquetado por artefactos locales no versionados
version: 1.0.0
fecha: 2026-12-01
autor: Codex
modulo: installer_hub_build
estado: approved
---

## Contexto

La prueba de empaquetado del Installer Hub comprueba que varios modelos OCR no existan físicamente en el checkout. Un modelo local no versionado que el build ya elimina del staging hace fallar la prueba aunque no pueda formar parte del release; esto convierte datos locales preservados en un falso bloqueo de QA.

La política de staging considera archivos nuevos no ignorados para que builds locales incluyan código aún no comprometido. Por eso, la prueba debe distinguir contenido versionado de artefactos locales y conservar la aserción de exclusión del payload.

## Requisitos Funcionales

- **REQ-001:** El contrato de OCR comprueba que los modelos obsoletos no están versionados, no que no existan físicamente en el checkout.
- **REQ-002:** El build conserva la eliminación explícita de los modelos OCR obsoletos antes de completar el payload docente.
- **REQ-003:** Un archivo local no versionado permanece intacto y no produce un falso fallo del contrato.
- **REQ-004:** Si cualquiera de las rutas de modelo se añade al índice Git, el contrato falla.

## Criterios de Aceptación

1. El contrato falla en el checkout actual antes del cambio porque detecta `apps/backend/spa.traineddata` aunque no esté versionado.
2. Después del cambio, las rutas OCR no versionadas pasan el contrato y la política de build aún elimina los duplicados del staging.
3. El test no borra, mueve ni modifica archivos locales.
4. El test distingue error de Git de un path no versionado y falla si no puede comprobar el índice.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003, REQ-004 | Distinguir archivos OCR versionados de artefactos locales sin borrar el archivo | `scripts/tests/installer-hub-lifecycle-contract.test.mjs` | Rojo local reproducido; Verde: suite lifecycle 31/31 y archivo preservado |
| REQ-002 | El staging sigue eliminando los modelos antes de empaquetar | `scripts/tests/installer-hub-lifecycle-contract.test.mjs`; `scripts/build-msi.ps1` | Verde local: exclusión validada por el contrato 31/31 |

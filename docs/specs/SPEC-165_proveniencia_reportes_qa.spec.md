---
id: SPEC-165
titulo: Proveniencia de reportes QA por commit
version: 1.0.0
fecha: 2026-12-01
autor: Codex
modulo: devops
estado: approved
---

## Contexto

El manifiesto QA se genera en un job distinto de los gates que producen sus reportes. Actualmente ese job puede incluir archivos preexistentes del checkout y asociarlos al SHA actual solo por su existencia y fecha de modificación. Además, el workflow no ejecuta los gates de política y E2E de evaluaciones antes de consolidar el manifiesto. Esto permite que evidencia vieja parezca corresponder a la revisión candidata y debilita la promoción estable.

La implementación debe conservar la modularidad de CI: los gates productores se ejecutan cuando se solicita manifiesto QA o un flujo extendido que lo requiera, y los resultados se transfieren como artefactos entre jobs.

## Requisitos Funcionales

- **REQ-001:** Cada reporte QA requerido registra el SHA Git observado al ejecutarse.
- **REQ-002:** El validador rechaza reportes requeridos sin SHA o cuyo SHA difiere del commit del manifiesto.
- **REQ-003:** El generador del manifiesto marca como obsoleta y rechaza evidencia con SHA ausente o distinto; la fecha de modificación no sustituye la procedencia.
- **REQ-004:** El job que consolida el manifiesto espera a los productores funcionales y de arquitectura, descarga sus artefactos y consolida únicamente los reportes de la ejecución actual.
- **REQ-005:** Al solicitar el manifiesto QA, el workflow ejecuta todos los gates que producen los ocho reportes requeridos, incluidos los gates de política y E2E de evaluaciones.
- **REQ-006:** Un reporte faltante, inválido o de otra revisión mantiene el gate en fallo sin degradar umbrales ni reutilizar evidencia antigua.

## Criterios de Aceptación

- **CA-001:** Pruebas unitarias demuestran aceptación de SHA coincidente y rechazo de SHA ausente, inválido y distinto.
- **CA-002:** La generación del manifiesto falla de forma determinista ante reportes obsoletos y expone sus rutas.
- **CA-003:** El contrato del workflow demuestra dependencias, transferencia de artefactos y ejecución de todos los productores antes de consolidar.
- **CA-004:** Los reportes de dataset y arquitectura incluyen procedencia igual al SHA actual; el wrapper común aplica a los gates funcionales.
- **CA-005:** Las suites focales locales de manifiesto, escritor QA, promoción estable y contrato CI pasan.
- **CA-006:** El manifiesto candidato solo queda verde cuando los ocho reportes corresponden al mismo commit.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Reportes con commit coincidente y discordante | `scripts/tests/qa-full-runner.test.mjs` | Verificado localmente; CI pendiente |
| REQ-003 | Generación rechaza reportes sin SHA o de otro commit | `scripts/tests/qa-manifest-generation.test.mjs` | Verificado localmente; CI pendiente |
| REQ-004, REQ-005 | Dependencias/artifact handoff y gates obligatorios | `scripts/tests/ci-workflow-contract.test.mjs` | Verificado localmente; CI pendiente |
| REQ-006 | Gate fail-closed ante evidencia incompleta | `scripts/tests/qa-full-runner.test.mjs` | Verificado localmente; CI pendiente |

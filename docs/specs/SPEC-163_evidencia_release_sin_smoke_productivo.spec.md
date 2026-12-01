---
id: SPEC-163
titulo: Evidencia estable sin exigir smoke productivo opcional
version: 1.0.0
fecha: 2026-12-01
autor: Codex
modulo: release
estado: approved
---

# SPEC-163: Evidencia estable sin exigir smoke productivo opcional

## Contexto

`docs/RELEASE_GATE_STABLE.md` define el flujo humano docente general en producción como opcional. Sin embargo, el contrato de evidencia estable exige `gateHumanoProduccion`, `metrics_snapshot.txt` e `integridad_sha256.json` en todos los casos. Esto contradice la política, obliga a recopilar datos que solo produce ese smoke y puede incentivar evidencia artificial o escrituras en producción. La E2E real de Google Classroom, la QA automatizada, el candidato Windows y la preparación de rollback sí siguen siendo gates obligatorios.

## Requisitos Funcionales

- **REQ-001:** La evidencia mínima de promoción estable valida manifest, timeline, evidencia Windows y rollback readiness sin requerir `gateHumanoProduccion` ni los artefactos CSV/DOCX/metrics del smoke opcional.
- **REQ-002:** Si el manifest incluye `gateHumanoProduccion`, el contrato valida sus campos y exige `metrics_snapshot.txt` e `integridad_sha256.json` completos.
- **REQ-003:** Omitir el smoke productivo no omite ni debilita la E2E real de Google Classroom, QA fresca ligada al SHA, firma/manifiesto del instalador ni rollback readiness.
- **REQ-004:** El gate no crea ni marca como aprobada evidencia humana de producción que no se ejecutó.
- **REQ-005:** El cambio de control de release no modifica la versión del producto y puede registrarse como control posterior al candidato sin cambiar su artefacto.

## Criterios de Aceptación

1. Evidencia mínima con `manifest.json`, `timeline.md`, rollback readiness y archivo Windows existente pasa aunque no existan el bloque del smoke, métricas o integridad CSV/DOCX.
2. Evidencia que sí declara `gateHumanoProduccion` falla si faltan métricas, integridad o campos requeridos del smoke.
3. La validación de promoción sigue devolviendo No-Go si falta la evidencia real de Classroom, aunque la evidencia del smoke productivo se omita.
4. `ci/pipeline.matrix.json` y `docs/RELEASE_GATE_STABLE.md` describen el mismo contrato: smoke humano general opcional; Classroom real y controles de release obligatorios.
5. Los tests focales de contrato de evidencia y promoción estable pasan localmente.

## Matriz de Trazabilidad

| Requisito | Verificación | Archivo |
| --- | --- | --- |
| REQ-001 | Evidencia mínima sin smoke ni exportaciones | `scripts/tests/release-evidence-contract.test.mjs` |
| REQ-002 | Smoke declarado exige sus campos y artefactos | `scripts/tests/release-evidence-contract.test.mjs` |
| REQ-003 | Promoción conserva Classroom/QA/manifiesto/rollback | `scripts/tests/release-stable-promotion.test.mjs` |
| REQ-004 | Contrato no inventa resultados humanos | `scripts/tests/release-evidence-contract.test.mjs` |
| REQ-005 | SHA candidato conservado con commit de evidencia posterior | `scripts/tests/ci-workflow-contract.test.mjs` |

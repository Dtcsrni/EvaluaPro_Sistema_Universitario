---
id: SPEC-185
titulo: Selección de pruebas OMR por impacto funcional
version: 1.0.0
fecha: 2026-12-13
autor: Codex
modulo: modulo_escaneo_omr
estado: draft
---

## Contexto

La lectura óptica de marcas (OMR) incluye lotes de imágenes costosos. El selector compara el código con la base Git antes de ejecutar pruebas.

## Requisitos Funcionales

- **REQ-001:** Los cambios exclusivos de documentación, instalador, pruebas o líneas vacías y comentarios simples no activan OMR.
- **REQ-002:** El backend y la cobertura seleccionan las pruebas de los módulos afectados. Un lote sin archivos se omite.
- **REQ-003:** La CI reserva los lotes ópticos extendidos para cambios en motor o geometría. La programación periódica por sí sola no los activa.

## Criterios de Aceptación

- `npm run test:omr:plan -- --base=SHA_INICIAL` informa los módulos sin cargar el motor. Sin impacto, `npm run test:omr:affected -- --base=SHA_INICIAL` termina sin iniciar Vitest.
- Las extensiones explícitas con `--extended=MODULO` rechazan módulos ajenos al cambio.

## Matriz de Trazabilidad

| Requisito | Evidencia | Estado |
| --- | --- | --- |
| REQ-001 | `scripts/tests/omr-impact.test.mjs` | Git temporal y selección local |
| REQ-002 | `scripts/tests/backend-test-batches.test.mjs`, `scripts/tests/backend-coverage-batches.test.mjs` | Contratos de selección |
| REQ-003 | `scripts/tests/affected-ci-resolver.test.mjs`, `scripts/tests/ci-workflow-contract.test.mjs` | Contrato local de CI |

## Riesgos y límites

El filtro usa rutas y líneas modificadas. Cuando cambien nombres o dependencias compartidas, revisar el mapa en `scripts/testing/omr-impact.mjs` y ejecutar `npm run test:omr:selection`. La huella estática del evaluador se conserva.

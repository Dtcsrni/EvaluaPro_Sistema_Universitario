---
id: SPEC-159
titulo: Contrato OMR histórico para hojas emitidas
version: 1.0.0
fecha: 2026-11-30
autor: Codex
modulo: modulo_generacion_pdf
estado: approved
---

## Contexto

Las hojas emitidas conservan marcadores y manifiestos firmados. Su interpretación debe depender del contrato registrado, aunque cambie la versión activa.

## Requisitos Funcionales

- REQ-001: La lectura de los marcadores TV4 y O1.1.0 conserva su identidad de contrato y versión independiente de la plantilla activa.
- REQ-002: La verificación de manifiestos históricos comprueba el contrato registrado sin aceptar identificadores desconocidos ni omitir la firma y los hashes.
- REQ-003: Los marcadores no registrados permanecen rechazados; no se modifican artefactos ni calificaciones históricas.
- REQ-004: La huella del evaluador incluye los contratos QR, plantillas y manifiestos consumidos en la identificación y calificación, para invalidar evidencia del piloto cuando cambien.

## Criterios de Aceptación

1. Los marcadores históricos se resuelven al contrato OMR 1.0.0, incluso ante una versión activa distinta simulada.
2. Un marcador o contrato desconocido se rechaza y las firmas alteradas no se aceptan.
3. El cálculo de la huella cambia al modificar cualquiera de los archivos del contrato OMR declarado y permanece reproducible para saltos de línea equivalentes.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003 | Identidad histórica y marcador desconocido | `apps/backend/tests/qr.examen.test.ts` | 12 pruebas aprobadas; marcador activo distinto simulado |
| REQ-002 | Integridad de manifiestos | `apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts` | 4 pruebas aprobadas; contrato y firma alterados rechazados |
| REQ-004 | Huella cubre dependencias del contrato histórico | `scripts/tests/omr-version-policy.test.mjs` | 9 pruebas aprobadas; huella regenerada |

La compatibilidad de marcadores y manifiestos no acredita por sí sola el lector
completo, la clave HMAC histórica ni la exactitud del lote real. El gate de
autocalificación permanece sujeto a SPEC-117.

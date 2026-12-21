---
id: SPEC-100
titulo: Barajeo, selección de reactivos y distribución de variantes
version: 1.0.0
fecha: 2026-12-19
autor: Codex
modulo: modulo_generacion_pdf
estado: draft
---

# SPEC-100: Barajeo, selección de reactivos y distribución de variantes

## Estado

Implementación en EvaluaPro 1.2.8, pendiente de revisión del cambio.

## Contexto

La generación de lotes OMR necesita ofrecer variantes que reduzcan la copia y mantengan la misma cobertura de aprendizaje. La selección de reactivos, el orden visible y la clave OMR deben conservar una correspondencia verificable hasta la persistencia.

## Objetivo

Reducir la repetición de reactivos y la copia entre exámenes OMR, conservando la clave correcta, la cobertura por tema, el blueprint confirmado y la recuperación idempotente de lotes.

## Requisitos Funcionales

1. El barajeo de preguntas y opciones usa un generador aleatorio uniforme para rangos acotados.
2. El reactivo correcto debe conservarse al traducir el índice original de opción a su letra visible y a la clave OMR.
3. Un lote no persiste exámenes nuevos con mapas de variante repetidos. Si no se obtiene una variante distinta durante el preflight, el lote falla sin persistir el conjunto nuevo.
4. Al limitar un banco por `reactivosObjetivo`, la selección conserva cobertura round-robin entre temas y aleatoriza los reactivos dentro de cada tema. La vista previa congela la selección aprobada en el blueprint. Cada nuevo preview puede elegir un subconjunto distinto.
5. El orden de impresión se ordena de forma estable por nombre del alumno y, ante empate, por ID. El PDF muestra `ORDEN n/N` para alternar la entrega manualmente. No existe asignación a asientos.
6. El preflight existente valida todos los PDFs individuales antes de persistir el primer examen nuevo.

## Alcance y límites

- Dentro de un lote, los alumnos comparten el conjunto congelado por la plantilla; se barajean el orden de preguntas y el de opciones por examen.
- Los subconjuntos distintos se seleccionan al crear un nuevo preview. La selección no cambia por alumno dentro del mismo lote.
- La etiqueta `ORDEN n/N` identifica la secuencia de impresión, no una clave reutilizable de formulario. Se debe repartir según el orden del paquete.
- Si la aleatoriedad no produce una variante nueva dentro del límite de intentos, la generación falla cerrada antes de persistir los exámenes nuevos; no se acepta una repetición silenciosa.

## Verificación

- Pruebas unitarias de barajeo y correspondencia de opción correcta.
- Pruebas de integración de generación por lote con firmas de variante distintas.
- Typecheck y prueba de regresión del flujo de plantillas y previsualización.

## Criterios de Aceptación

1. Cada variante generada conserva la respuesta correcta al transformar el orden original de opciones.
2. El preflight rechaza el lote antes de persistirlo cuando no logra variantes distintas para todos los alumnos.
3. La cobertura por tema y el subconjunto aprobado permanecen congelados al generar el lote.
4. Las pruebas unitarias y de integración confirman las reglas de barajeo, variantes y persistencia.

## Matriz de Trazabilidad

| Requisito | Prueba | Estado |
| --- | --- | --- |
| REQ-001..REQ-002 | `apps/backend/tests/variantes.test.ts` | Implementado; verifica la correspondencia de opciones de cada variante |
| REQ-003..REQ-006 | `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` | Implementado; verifica preflight y variantes de lote |

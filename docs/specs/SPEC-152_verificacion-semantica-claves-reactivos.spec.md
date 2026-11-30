---
id: SPEC-152
titulo: Verificación independiente de reactivos y claves de respuesta
version: 1.0.0
fecha: 2026-11-25
autor: Codex
modulo: modulo_banco_preguntas
estado: approved
---

## Contexto

La validación actual comprueba que haya cinco opciones A–E y una opción marcada
como correcta, pero esas reglas estructurales no prueban que la respuesta marcada
sea verdadera. Una clave errónea puede convertirse en una calificación errónea
para todos los alumnos. La skill de revisión ya recomendaba resolver cada
pregunta, pero el backend permite publicar sin evidencia de esa revisión.

Esta spec propone un control trazable para reactivos de cualquier origen y para
cualquier tipo de examen. Una persona revisora debe resolver cada pregunta de
forma independiente, comprobar todas las opciones y sustentar la respuesta en
fuentes fiables o una derivación reproducible. La evidencia debe pertenecer a la
versión exacta revisada. El sistema puede exigir y validar esa evidencia, pero no
puede demostrar por sí solo la verdad semántica de una respuesta; la decisión de
contenido sigue siendo humana y auditable.

## Requisitos Funcionales

- REQ-001: Cada versión de reactivo debe poder conservar una constancia de
  verificación independiente: hash exacto de contenido, respuesta derivada,
  respuesta marcada, razonamiento breve, evaluación de cada distractor,
  referencias o derivación reproducible, revisor, fecha y disposición.
- REQ-002: La revisión debe resolver primero el enunciado sin consultar la clave
  propuesta y después contrastar ambas respuestas. La constancia no puede
  provenir únicamente del generador, la clave almacenada, una calificación previa
  o una validación estructural.
- REQ-003: Editar enunciado, opciones, supuestos o clave debe invalidar la
  constancia previa. Una evidencia con hash distinto, incompleta o con respuesta
  derivada diferente de la clave debe impedir la publicación.
- REQ-004: La publicación debe exigir una constancia vigente para la versión
  exacta y revalidarla dentro de la misma operación transaccional/concurrente que
  cambia el estado y actualiza la representación compatible.
- REQ-005: La selección de reactivos para cualquier tipo de examen debe excluir o
  bloquear versiones sin constancia vigente; la huella del blueprint debe
  conservar la versión y la evidencia de verificación utilizada.
- REQ-006: Las rutas manuales, JSON/JSONL, DOCX y XLSX deben compartir el mismo
  gate canónico. Ningún adaptador puede marcar automáticamente un reactivo como
  semánticamente verificado.
- REQ-007: El cliente debe poder consultar el estado de verificación y explicar
  el motivo del bloqueo sin exponer secretos ni datos personales ajenos.
- REQ-008: Las pruebas deben demostrar rechazo de evidencia ausente, incompleta,
  vencida por cambio de contenido, hash incorrecto y clave distinta; aceptación
  solo cuando constancia, versión y clave coinciden; y protección frente a
  cambios concurrentes entre revisión y publicación.
- REQ-009: Las pruebas de selección/generación/calificación deben cubrir que la
  clave verificada y la clave congelada del examen coincidan tras ordenamientos o
  variantes, incluyendo regresiones con reactivos de control de respuesta
  conocida. Las pruebas automáticas acreditan los controles implementados, no la
  verdad semántica de reactivos reales no revisados por una persona.
- REQ-010: Reactivos históricos o legacy sin evidencia deben quedar como no
  verificados y no podrán alimentar nuevos blueprints automáticamente; se
  habilitará una vía de revisión/migración explícita sin alterar notas históricas.

## Criterios de Aceptación

- La publicación falla con un motivo identificable si la constancia falta, no
  corresponde a `contentHash`, no cubre todas las opciones o no coincide con la
  respuesta marcada.
- La publicación exitosa confirma de forma atómica la misma versión y evidencia
  revisadas; una carrera de edición/publicación no puede aceptar evidencia vieja.
- Un cambio solo de contenido, opciones, supuestos o clave crea/selecciona una
  versión sin verificación vigente hasta nueva revisión.
- Blueprint y generación rechazan reactivos no verificados de todos los tipos de
  examen; el bloqueo no depende de que el flujo se haya iniciado desde UI, API,
  JSON, DOCX o XLSX.
- La conversión a clave OMR y el orden de opciones de una variante preservan la
  respuesta validada; pruebas de regresión comprueban correspondencia por
  contenido/identificador, no solo por distribución de letras.
- Los registros históricos y sus calificaciones no se reescriben. Los reactivos
  legacy sin verificación requieren revisión antes de nuevos usos.
- Skills de revisión, creación de exámenes y calificación describen el control y
  no presentan instrucción documental como si fuera enforcement de aplicación.
- La revisión de contenido registra fuentes específicas actuales cuando el dato
  sea externo o cambiante; si no hay respaldo suficiente, el reactivo se pone en
  cuarentena y no se publica.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001–003 | Evidencia completa, independiente y ligada al hash; invalidación por cambio | `apps/backend/tests/reactivosContrato.test.ts`, `apps/backend/tests/integracion/reactivosIngesta.test.ts` | Implementado; 34 pruebas backend focales pasan |
| REQ-004 | Bloqueo de publicación sin evidencia vigente y manejo concurrente | `apps/backend/tests/reactivosPublicacionConcurrencia.test.ts`, `apps/backend/tests/integracion/reactivosIngesta.test.ts` | Implementado; 34 pruebas backend focales pasan |
| REQ-005 | Rechazo de reactivos no verificados en blueprint/generación | `apps/backend/tests/integracion/reactivosIngesta.test.ts`, `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` | Implementado; 34 pruebas backend focales pasan |
| REQ-006–007 | El flujo GUI solicita evidencia sin revelar la clave y bloquea la transición hasta verificar | `apps/frontend/tests/banco.refactor.test.tsx`, `tests/gui-responsive/banco-reactivos.spec.ts` | Unitario y E2E aprobados; el E2E recorre captura manual, verificación, revisión, publicación, blueprint, lote y calificación |
| REQ-006–008 | El fixture del recorrido integral registra evidencia ligada al hash vigente y evalúa A–E antes de revisar/publicar reactivos importados | `tests/gui-responsive/journey-docente-integral.spec.ts` | E2E local en Edge 1/1; el SHA corregido aún requiere CI |
| REQ-008 | Casos negativos/positivos del contrato y publicación | `apps/backend/tests/integracion/reactivosIngesta.test.ts` | Implementado; 34 pruebas backend focales pasan |
| REQ-001–004, REQ-010 | Migración aditiva, respaldo, idempotencia y conservación de datos | `scripts/tests/migrate-reactivo-verificaciones-sqlite.test.mjs` | Implementado; incluido en 48 pruebas SDK/migración aprobadas |
| REQ-009 | Concordancia entre clave derivada, almacenada y congelada; barajeo de opciones y calibración OMR | `apps/backend/tests/integracion/reactivosIngesta.test.ts` | Implementado; caso focal incluido en 34 pruebas backend aprobadas y suite backend general aprobada por runner directo |
| REQ-010 | Reactivo histórico sin evidencia bloqueado para nuevo blueprint | `apps/backend/tests/integracion/reactivosIngesta.test.ts` | Implementado; 34 pruebas backend focales pasan; no modifica notas históricas |

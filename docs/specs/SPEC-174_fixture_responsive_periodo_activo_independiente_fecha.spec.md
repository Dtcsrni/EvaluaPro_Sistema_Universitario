---
id: SPEC-174
titulo: Fixture responsive de periodo activo determinista en cualquier fecha
version: 1.0.0
fecha: 2026-12-04
autor: Codex
modulo: pruebas_gui_responsive_docente
estado: approved
---

## Contexto

La prueba `audita Materias activas y archivadas con catálogo ficticio` usa el
fin fijo `2026-12-18`. En el runner Ubuntu del 4-dic-2026 quedaban exactamente
14 días y la regla vigente clasifica ese periodo como `por_finalizar`; en la
zona local del equipo aún era 3-dic y el mismo caso seguía como `en_curso`.
Por eso el test E2E era dependiente de la fecha/huso del host.

El periodo ficticio conserva sus fechas y asserts de presentación; la prueba
fija el reloj del navegador en una fecha estable (2026-10-01) antes de navegar.
Así valida explícitamente el estado `en_curso` sin cambiar la regla del producto.

## Requisitos Funcionales

- **REQ-001:** El reloj de página debe fijarse antes de cargar la app y usar una
  fecha de calendario estable, suficientemente anterior al fin del fixture.
- **REQ-002:** Las fechas ficticias existentes (`2026-08-10` a `2026-12-18`) y
  las aserciones de texto/estado responsive deben conservarse.
- **REQ-003:** La prueba debe mantener sus respuestas API interceptadas y no
  escribir datos en API ni en la instalación local.
- **REQ-004:** No cambia código productivo, versión ni dependencias.

## Criterios de Aceptación

1. Con el reloj fijado al 2026-10-01, el fixture conserva más de 14 días hasta
   la fecha final y muestra `.chip--en_curso` de forma determinista.
2. Las fechas visibles siguen siendo `10 ago 2026` y `18 dic 2026`.
3. La ejecución focal de Playwright pasa con las mismas aserciones responsive
   que fallaron en CI.
4. No cambia el comportamiento ni la persistencia del producto.

## Matriz de Trazabilidad

| ID Requisito | Descripcion del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | El reloj fijo mantiene el estado activo y las fechas renderizadas | `tests/gui-responsive/responsive-docente.spec.ts` | Local E2E 1/1 verde; CI pendiente |
| REQ-003, REQ-004 | Fixtures interceptados y sin cambios productivos/versiones | `tests/gui-responsive/responsive-docente.spec.ts` | Revisado: solo se fijó el reloj del test |

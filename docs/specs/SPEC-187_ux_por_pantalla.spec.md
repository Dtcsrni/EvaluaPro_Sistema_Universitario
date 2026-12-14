---
id: SPEC-187
titulo: Mejora progresiva de las pantallas de Xadiva Pro
version: 1.0.0
fecha: 2026-12-13
autor: Codex
modulo: experiencia de usuario
estado: draft
---

## Contexto

El [plan por pantalla](../PLAN_UX_PANTALLAS.md) aplica la prioridad de SPEC-186. Una mejora visual no cierra una función. Cada entrega incluye un recorrido verificable y mantiene las reglas de negocio.

## Requisitos Funcionales

- **REQ-001:** Vincular cada pantalla a una función o al ámbito administrativo, una spec, un cambio concreto y una prueba de aceptación. Conservar el identificador aunque cambie el orden.
- **REQ-002:** Mantener una jerarquía clara de título, contexto, acción principal y contenido. Mostrar estados vacíos, carga, errores, recuperación y confirmación según corresponda. No ocultar acciones necesarias por ancho, tema o permisos mal resueltos.
- **REQ-003:** En F01 diferenciar fallos de servicios, inicialización de ventana y navegación. Mostrar orientación y un reintento accesible por teclado. Conservar un código de diagnóstico sin revelar excepciones, rutas personales ni credenciales en pantalla.
- **REQ-004:** Antes de cerrar una pantalla, registrar comparación visual y funcional, recorrido de teclado, medida de aceptación y evidencia de la spec correspondiente. Mantener los datos y el contexto al recuperarse de un error.

## Criterios de Aceptación

1. Las once funciones de SPEC-186 tienen al menos una tarea. La prioridad crítica cubre inicio, instalación, actualización y recuperación antes de los flujos académicos.
2. En Materias se verifica la posición de la primera materia, la apertura y cancelación del alta y el retorno al listado con un aviso de asistencia presente.
3. El error de inicio muestra una causa comprensible y permite reintentar sin iniciar dos procesos. La validación de interfaz en el candidato instalado queda separada de la compilación.
4. Una pantalla terminada tiene una referencia de evidencia con versión, tamaño, estado y resultado. Los bloqueos permanecen abiertos.

## Matriz de Trazabilidad

| Requisito | Prueba | Alcance |
| --- | --- | --- |
| REQ-001, REQ-002, REQ-004 | `scripts/tests/ux-screen-plan.test.mjs` | Cobertura, orden y trazabilidad. Medición y revisión visual por pantalla pendientes |
| REQ-003 | `scripts/tests/app-host-health.contract.test.mjs`, `scripts/tests/app-host-shutdown.contract.test.mjs` | Mensajes, foco y exclusión de reintentos. Ensayo en Windows por candidato |

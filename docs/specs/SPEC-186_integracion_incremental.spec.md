---
id: SPEC-186
titulo: Integración incremental y conservación del trabajo pendiente
version: 1.3.0
fecha: 2026-12-13
autor: Codex
modulo: gobernanza
estado: draft
---

## Contexto

El [tablero de integración](../PENDIENTES_INTEGRACION.md) coordina las copias con cambios, las ramas y la limpieza pendiente de Xadiva Pro. La unidad de revisión es un commit de partida. Distintas ramas pueden apuntar al mismo commit y contener cambios locales diferentes.

## Requisitos Funcionales

- **REQ-001:** Mantener un inventario versionado con prioridad, identificador estable, commit, área tentativa y referencias a requisitos. Excluir rutas personales, secretos, contenidos de bases de datos y manifiestos locales.
- **REQ-002:** Revisar las copias asociadas antes de integrar o retirar una rama. Comparar el contenido vigente y los parches, comprobar si hubo reversiones y distinguir los cambios propios de los artefactos generados.
- **REQ-003:** Para cerrar un lote registrar la decisión, la spec funcional y requisito aplicables, evidencia de verificación, referencia de destino y forma de reversión. Aplicar SPEC-185 a los cambios OMR. Una equivalencia de parche por sí sola no acredita el cierre.
- **REQ-004:** Mantener separados el cierre del lote, la retirada de ramas y el borrado de archivos locales. Antes de retirar referencias comprobar la integración remota, los PR abiertos y la ausencia de cambios únicos. Para limpiar archivos verificar autorización, inventario, espacio y disponibilidad posterior.
- **REQ-005:** Priorizar el riesgo y las dependencias del recorrido docente por encima del tamaño de rama. Separar la disponibilidad de cada función de la verificación de su contrato común en interfaz y API. Conservar las vías locales de calificación y recuperación aunque los servicios externos no estén disponibles.

- **REQ-006:** Habilitar primero los recorridos locales críticos. La calificación manual depende de la identidad académica y de una evaluación disponible. Debe seguir funcionando si fallan generación, lectura automática o publicación. Distinguir disponibilidad, contrato y estabilidad al cerrar cada función.

- **REQ-007:** Priorizar el instalador (F10), el actualizador automático (F11) y la recuperación (F09) junto al inicio. Validar cada función por separado antes de distribuir. Mantener la detección automática y la autorización de descarga y aplicación de SPEC-091. Restringir la distribución al repositorio oficial según SPEC-184.

## Criterios de Aceptación

1. El corte de 2026-12-13 conserva 125 lotes distintos, con 20 P0, 60 P1, 38 P2 y 7 P3. Los lotes posteriores se registran aparte para no alterar el corte.
2. Cada lote se puede localizar por SHA y enlaza esta spec. Las tareas transversales tienen un criterio de cierre y se mantienen abiertas hasta adjuntar la evidencia.
3. El registro de cierre distingue integración, equivalencia demostrada y descarte justificado. Un bloqueo conserva el lote abierto. El último paso comprueba ambas ramas main y las copias locales.
4. Cada función tiene condición de entrada, resultado observable, spec y estado. Para cerrarla se requieren evidencias de habilitación, estandarización y rechazo seguro, con un identificador de prueba trazable.

5. El cierre funcional identifica SHA, SPEC y REQ y aporta resultados diferenciados del recorrido completo, contrato negativo y recuperación con reintento. Verificar integridad y ausencia de duplicados antes de reactivar la operación afectada.

6. El tablero distingue instalación limpia y reparación, detección de actualizaciones y reversión. Para cada candidato registrar evidencia de éxito, fallo y reintento en Windows. Verificar que un rechazo de firma impida ejecutar el archivo y que un fallo de actualización conserve datos y permita abrir la versión recuperada.

## Matriz de Trazabilidad

| Requisito | Evidencia | Alcance |
| --- | --- | --- |
| REQ-001 | `scripts/tests/integration-backlog.test.mjs` | Identidad, prioridades, referencias y enlaces |
| REQ-002, REQ-003 | `scripts/tests/integration-backlog.test.mjs` | Formato y referencia de cierre. Revisión humana del contenido y evidencia por lote |
| REQ-004 | `scripts/tests/integration-backlog.test.mjs` | Separación de controles finales. Comprobación operativa pendiente |
| REQ-005 | `scripts/tests/integration-backlog.test.mjs` | Orden, dependencias y referencias. El comportamiento se demuestra por función en el tablero. |
| REQ-006 | `scripts/tests/integration-backlog.test.mjs` | Prioridad local y estructura de las evidencias. Verificar cada recuperación en su módulo. |
| REQ-007 | `scripts/tests/integration-backlog.test.mjs`, `scripts/tests/update-manager.test.mjs`, `scripts/tests/installer-update-staging.contract.test.mjs` | Orden y contratos. Validación en Windows por candidato pendiente. |

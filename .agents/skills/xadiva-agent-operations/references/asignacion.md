# Asignación y presupuesto sin trabajo duplicado

| Tipo de tarea | Unidad útil | Escalar si… |
| --- | --- | --- |
| Inventario/lectura | Hallazgo comprobado + fuente | el origen o estado no se puede verificar de forma segura |
| Cambio pequeño | Archivo o contrato con prueba focal y diff | la corrección afecta varios contratos o no se reproduce |
| Diagnóstico complejo | Primera hipótesis falsificable + comparación | hay permiso/entorno bloqueante, evidencia contradictoria o riesgo en datos |
| Integración | Un solo responsable, validación por SHA | aparece solapamiento, baseline desactualizada o fallo de gate |
| Revisión | Búsqueda de contraejemplos a la aceptación | no hay evidencia independiente o revisable |

Una ficha por tarea: ID, resultado verificable, worktree/scope, quién escribe qué, fuentes, presupuesto de intentos, criterios, siguiente paso. No cedas decisiones de publicación/privilegios al agente que propone el cambio. Si un pedido de estado es suficiente, no conviertas el reporte en otra corrida.

Compara alternativas con casos equivalentes, mismo criterio de aceptación y entorno, e incluye tiempo, reintentos, tokens observados separados por clase disponible y cambios aceptados sin regresión. Si no hay telemetría comparable, registra «no medido»; los tokens de una sesión abortada no son estimación de ahorro. Mantén los perfiles de modelo en la capacidad real del cliente, no en precios/nombres memorizados.

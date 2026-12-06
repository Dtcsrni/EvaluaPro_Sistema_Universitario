# Política de ingeniería asistida por IA

**Referencia canónica de Xadiva Pro, adoptada el 6 de diciembre de 2026.**

## Regla

Maximiza software funcional, validado, mantenible y entregado por costo total. La IA amplifica fortalezas y deficiencias: resuelve cuellos de botella antes de aumentar generación. Trabaja en cambios pequeños, controlados y reversibles; fortalece especificaciones, pruebas, CI y control de versiones. No reduzcas criterios de aceptación ni declares cierre sin evidencia. No cambian permisos ni gates de OMR, Classroom, reproducibilidad, compatibilidad, restauración, instalación o release.

## Flujo

- **Objetivos y planificación:** fija resultado verificable, alcance, base, responsable, riesgo, aceptación y reversión. Un integrador por candidato; QA independiente donde corresponda.
- **Modelos, agentes y skills:** ajusta modelo y razonamiento a dificultad, incertidumbre y criticidad; compara costo por tarea aceptada, no precio por token. No escales por un bloqueo de permisos o entorno. Enlaza esta fuente en nuevas skills cuando aplique, sin copiarla. Envía solo contexto necesario.
- **Validación y entrega:** conserva SHA, entorno, pruebas y exclusiones. Modulariza o paraleliza CI solo si mantiene cobertura y trazabilidad. Reusa resultados existentes, muestra tiempos y fallos por etapa y no repitas pruebas sin una precondición nueva. Separa evidencia de prueba, instalación y despliegue.
- **Mejora continua:** en cada retrospectiva de release, o ante un bloqueo recurrente, contrasta línea base y resultados, registra el cuello de botella, responsable, decisión y siguiente revisión. Distingue fuente original, adaptación e hipótesis.

## Medición

Por cohortes comparables de tipo, riesgo, entorno y ventana, registra costo y tiempo por tarea validada, costo de verificación, aceptación al primer intento, frecuencia de entrega, tiempo de entrega de cambios, tasa de fallos de cambios, tiempo de recuperación de despliegues fallidos, tasa de retrabajo de despliegues, regresiones y deuda generada o eliminada. Reusa CI y handoff; no generes cómputo solo para medir. Incluye todos los intentos elegibles, fallas, verificación, correcciones, regresiones y mantenimiento en la ventana; cuenta cada tarea aceptada una sola vez. Si no hubo aceptaciones, no calcules el cociente. Distingue tiempo transcurrido de esfuerzo paralelo. Registra fuente, unidad, ventana, denominador y supuestos; separa observado, estimado, desconocido y no aplicable. No dupliques el beneficio de capacidad liberada ni tomes tamaño de archivo como tokens o costo.

## Procedencia

- **Referencia externa:** Google Cloud, [DORA: ROI of AI-assisted Software Development](https://cloud.google.com/resources/content/dora-roi-of-ai-assisted-software-development). El informe relaciona el desempeño de entrega de software con el impacto financiero e incluye una calculadora interactiva.
- **Versión de esta adaptación:** v. 2026.1, adoptada por Xadiva Pro el 6 de diciembre de 2026. Es una versión interna; la página consultada de Google Cloud no publica un número de edición para el informe.
- **Uso de la calculadora:** [DORA ROI](https://dora.dev/ai/roi/calculator/) estima resultados con datos del equipo; no sustituye mediciones observadas del proyecto.
- **Adaptación:** costo total por tarea validada, objetivos comprobables, pruebas por impacto y separación entre Estabilización y QA, sin relajar controles.
- **Hipótesis:** que menor esfuerzo en tareas acotadas o modularizar gates lentos reduce costo total sin empeorar estabilidad ni mantenimiento. Validar con datos comparables, no asumir ahorro.

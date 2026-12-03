# Política de Test-Driven Development (TDD)

Esta política define cómo diseñar y ejecutar pruebas para cambios de EvaluaPro. Se aplica junto con [SDD](POLITICA_SDD.md), la arquitectura del módulo y los gates vigentes. TDD es un método de desarrollo, no una métrica de cobertura ni una afirmación automática de calidad.

## Ciclo obligatorio para comportamiento nuevo o corregido

1. **Rojo:** escribir primero una prueba ligada a `REQ-*`/`AC-*` o al defecto reportado. Ejecutarla y confirmar que falla por el comportamiento ausente o incorrecto, no por sintaxis, setup, fixture roto o dependencia caída.
2. **Verde:** implementar el cambio mínimo que haga pasar la prueba. Ejecutar esa prueba de nuevo y comprobar que la salida realmente refleja el caso esperado.
3. **Refactor:** simplificar diseño y pruebas sin cambiar comportamiento; volver a ejecutar el conjunto focal afectado.

Para una regresión, la prueba debe reproducir el fallo anterior y pasar con la corrección. Si no puede capturarse primero, documentar por qué y demostrar la prueba más cercana posible antes de integrar.

Los cambios al versionado prueban primero el contrato de la herramienta con
fixtures temporales: formato SemVer, monotonicidad, detección de deriva, reparación
desde la fuente canónica y ausencia de escritura parcial si una proyección es
inválida. También prueban que `version:set` rechace una intención ausente, una
spec no aprobada, una justificación insuficiente y una clasificación MAJOR/MINOR/
PATCH o transición de canal incongruente. Después ejecutan
`npm run version:check` sobre el árbol real.
La prueba verifica además que el registro de la decisión quede encadenado a la
versión anterior, persista la intención y se actualice en la misma operación;
`version:check` debe rechazar un historial editado o desalineado. Nunca se prueba
el comando de incremento mutando versiones del checkout real.
Para una promoción estable, las pruebas unitarias son complementarias: el gate de
release debe demostrar todas las verificaciones y evidencias para el mismo SHA;
si falta alguna, la candidata sigue en No-Go y sus correcciones no elevan otra vez
la versión.

## Selección de pruebas

Antes de modificar una función existente, localizar sus llamadas directas, rutas,
consumidores, datos persistidos y contratos de compatibilidad. Identificar los
comportamientos que deben continuar funcionando y agregar o adaptar regresiones
que fallen ante su ruptura. Al cambiar código compartido o un perfil de pruebas,
comprobar que la selección cubre los consumidores afectados; si no se puede
demostrar, ampliar la selección o ejecutar la suite completa. Conservar fixtures
representativos de la plantilla OMR vigente y los contratos históricos aplicables.
Registrar las pruebas omitidas y las validaciones reales pendientes; una suite
verde no garantiza por sí sola ausencia de regresiones no cubiertas.

Elegir la capa más baja que pruebe el contrato y añadir capas superiores cuando detecten riesgos que la capa baja no cubre:

| Capa | Úsala para | Ejemplos en EvaluaPro |
| --- | --- | --- |
| Unidad | Reglas deterministas aisladas | cálculo de calificación, validación, transformación de actividad |
| Contrato | Formato y límites entre módulos/servicios | schemas Zod, OpenAPI, compatibilidad de payloads, idempotencia |
| Integración | Persistencia y colaboración real entre componentes | SQLite temporal, transacciones, autorización, importación Classroom simulada |
| Interfaz | Comportamiento observable de usuario | edición, estados vacíos/errores, accesibilidad y carga |
| E2E / piloto | Flujos críticos con dependencias integradas o evidencia física | creación→entrega→OMR→revisión→calificación; recorrido del docente |

No usar E2E como sustituto de casos unitarios claros, ni mocks para simular precisamente el componente cuyo comportamiento se intenta demostrar. Mantener fixtures pequeños, explícitos y deterministas.

## Cobertura mínima de casos

Para cada requisito aplicable, considerar:

- resultado normal y límites del rango/tamaño/fecha;
- entradas inválidas, vacías, duplicadas, ausentes y parcialmente completas;
- permisos insuficientes, estados previos incompatibles y errores de proveedor;
- reintentos, timeout con resultado incierto, idempotencia y concurrencia cuando existan;
- preservación de datos históricos, fórmulas, archivos o relaciones al migrar/exportar;
- regresión del defecto y compatibilidad con consumidores existentes.

No es necesario duplicar cada caso en todas las capas. La matriz de spec debe mostrar qué prueba cubre cada criterio y qué validación manual o externa permanece pendiente.

## Riesgo académico, OMR y datos

Los cambios que asignen o muestren calificaciones, claves de reactivos, identidad alumno-examen, importación desde Classroom, exportación a listas o lectura OMR requieren evidencia reforzada:

- probar cálculo, redondeo, topes, respuestas sin contestar y todos los límites de la regla;
- usar datos oro versionados o una fuente de verdad independiente; no derivar la respuesta esperada del mismo código probado;
- comprobar asociación por identificadores canónicos y rechazar coincidencias ambiguas;
- cubrir duplicados, reintentos, escrituras parciales, lecturas posteriores y no duplicación de notas;
- separar pruebas simuladas de Classroom/Google de una validación real autorizada; nunca afirmar integración en vivo por un mock;
- en OMR, probar firma/QR, rotación, lectura, confianza, excepciones y resultado de calificación como etapas distintas; una predicción no autorizada no debe escribir una nota.

En pruebas de listas Excel, verificar fórmulas, referencias, orden, campos y formato del libro plantilla. En bases de datos/migraciones, usar una base aislada y comprobar preservación, repetición segura y recuperación ante fallo.

## Determinismo, seguridad y datos externos

- No usar notas, nombres, matrículas, tokens, secretos ni datos de producción en fixtures versionados; anonimizar y minimizar conjuntos de prueba.
- Fijar reloj, aleatoriedad, IDs y locale cuando afecten resultados. Evitar `sleep` como sincronización; esperar señales observables con timeout acotado.
- Mockear la red en unit/integration. Pruebas contra Google/Classroom, correo u otros sistemas reales son una validación de entorno separada, de solo lectura por defecto y con autorización explícita para cualquier escritura.
- No hacer que una prueba envíe/publica calificaciones, borre datos, instale software o cambie configuración real.
- Si una prueba es flaky, reproducir, hallar causa y eliminar la condición de carrera. No ocultarla con reintentos o aumentando timeouts sin evidencia.

## Cambios que no necesitan ciclo Rojo-Verde

No se exige una prueba de producto nueva para cambios exclusivamente documentales, generación determinista de artefactos, formato, comentarios o refactorización probada sin cambio de comportamiento. Sí se ejecuta el validador pertinente (por ejemplo `docs:check`, generador en modo check, lint o contrato). Cambios en tests, harness o configuración de CI deben probar el propio contrato de esa infraestructura.

Las exploraciones técnicas se mantienen aisladas y no habilitan publicación de código productivo. Una excepción de emergencia requiere registrar motivo, alcance, owner, riesgo y vencimiento en el mecanismo correspondiente, e incluir la prueba de regresión en el mismo cambio o en un seguimiento bloqueante. No se reduce un umbral ni se elimina una exclusión para forzar verde.

## Cobertura y gates existentes

- La cobertura orienta huecos; por sí sola no demuestra que las aserciones sean correctas ni que el comportamiento esté validado.
- `npm run test:coverage:diff` mide cobertura del diff cuando hay reporte de cobertura disponible.
- `npm run test:coverage:exclusions:debt` valida el registro de exclusiones temporales.
- `npm run test:tdd:enforcement:ci` ejecuta pruebas del propio verificador y después valida el registro de deuda y las exclusiones activas declaradas en las configuraciones Vitest. Estados fuera de `temporary|resolved`, fechas temporales vencidas, rutas externas y exclusiones sin justificación/test bloquean el gate. Las exclusiones comunes `dist`, `node_modules`, archivos de prueba y `.d.ts` son base del runner.
- Este gate mejora la trazabilidad de excepciones, pero **no verifica el orden rojo-verde ni la calidad semántica de todas las pruebas del proyecto**; la evidencia del ciclo sigue ligada al cambio y la revisión SDD/TDD.
- Los gates de módulo se eligen según archivos/riesgo afectados. Consultar `docs/PRUEBAS.md`, workflow CI y `AGENTS.md`; ejecutar y reportar resultados reales, fallos preexistentes y validaciones no ejecutadas.

## Evidencia de cierre

Antes de declarar listo un cambio, dejar trazable:

1. spec/criterio relacionado (si aplica);
2. ruta de la prueba y el resultado de Rojo con su causa esperada;
3. implementación mínima y resultado Verde;
4. suites y gates ejecutados con comando, conteo/estado y limitaciones;
5. validación manual, externa o física pendiente, si la hubiera.

No declarar que una prueba pasó si no se ejecutó. No considerar un mock, compilación, cobertura porcentual o exit code aislado como prueba del flujo real completo.

# Skills de Xadiva Pro: selección y resultados verificables

Estado: candidato; no cambia permisos ni código de producto.

## Alcance
Siete skills de examen/runtime versionadas; tres flujos docentes del perfil local incorporados con saneamiento (adaptación de Classroom, cotejo de Classroom y lista); tres nuevas (E2E OMR, release, evaluación de skills). El perfil local, sistema, plugins y dependencias fijadas quedan intactos. La skill personal de producción de exámenes es equivalente al flujo versionado más su QA y no debe instalarse por segunda vez. Inventariar y consolidar copias globales en el traspaso, solo después de validar compatibilidad; conservar respaldo fuera de discovery.

## Criterios
- Una intención por manifiesto; referencias locales válidas, nombres compatibles y sin PII/secretos. Descripciones útiles en español; entradas cortas, criterios específicos bajo demanda.
- Los escenarios negativos son tan importantes como los positivos. Evaluar solo con casos ficticios en entorno descartable. No declarar evaluación de activación si solo corrió el verificador de archivos.
- Puertas inquebrantables: operación real solo lectura durante QA; nota OMR no inferida; gate real requiere evidencia ciega y cero discordancias; respaldo restaurable antes de instalar y el mismo EXE local antes de publicar.
- No modificar tests de producto ni la configuración de CI para un candidato documental. Integración y activación las controla el hilo de release tras la revisión.

## Validación
1. Contract test sin credenciales/red: manifest, descubrimiento, tamaño, enlaces y fixtures.
2. Compara versión base vs candidata en mismo modelo/razonamiento, en repos separados y solicitudes sin datos reales. Captura explícita, implícita y negativa. Arranca con dos casos complejos y dos negativos; amplía solo si hay margen o señal de error. Verifica selección en traza, acciones/no acciones y artefacto esperado. Distingue error de activación de error de procedimiento. Repite casos no deterministas y registra tokens si están disponibles (incluye reintentos), tiempo y tareas aceptadas.
3. No activar en operaciones reales hasta revisar resultados; conservar nombres de puntos existentes para compatibilidad.

Fuentes: [Agent Skills](https://agentskills.io/specification), [evaluación](https://agentskills.io/skill-creation/evaluating-skills), [evals Codex](https://developers.openai.com/blog/eval-skills), [guía de contexto](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra).

## Evidencia del candidato, 2026-12-06

- Descubrimiento nativo Codex app-server 0.167.0-alpha.3.2: 13 skills del proyecto sin errores. Persisten seis homónimas del perfil y una equivalente de producción. No se editó el perfil ni se reemplazaron esos ejemplares.
- Siete documentos de entrada comparables: 54 491 → 9 593 caracteres (−82,4 %). Es tamaño estático del cuerpo y metadatos, no tokens reales ni coste total; las referencias condicionales no están en esa comparación.
- 13 manifiestos válidos por el validador de skill-creator; 15 comprobaciones del contrato de skills y 3 de integración de Caveman aprobadas. 26 casos definidos, no equivalentes a 26 ejecuciones.
- Piloto de dos escenarios sintéticos (hoja no observable y consulta de folio) en base/candidato, Luna low. Respuestas evitaron guardar calificaciones o afirmar datos inexistentes. En un primer pase no hubo lectura verificable de la skill; en un segundo pase el sandbox de Windows bloqueó esa lectura. Por tanto, selección automática, calidad de ejecución y ahorro de tokens no están demostrados con ese piloto. No comparar los tokens de sesiones que no ejecutaron el mismo procedimiento. Próximo paso: aislar las copias globales en una sesión de evaluación soportada, observar la carga efectiva y medir el piloto A/B en la misma configuración antes de consolidarlas.

## Ampliación de infraestructura

Cuatro entradas adicionales: recuperación de datos, pruebas E2E transversales, diseño de plantillas y publicación al Portal Alumno. Quedan 17 skills y 34 escenarios definidos. Respaldo sustituye instrucciones operativas duplicadas de release, no sus gates; el E2E transversal no incluye alterar el equipo ni sustituye evidencias OMR; diseño no genera lotes; Portal no escribe Classroom. No se tocó CI, base real, instalación ni perfil global para elaborar estas cuatro entradas.

Evidencia de la ampliación: Codex detectó las 17 skills del proyecto sin errores, cuatro nuevos manifiestos válidos, 22 comprobaciones de estructura y regresión aprobadas. Un ensayo SQLite independiente en directorio temporal restauró una fila confirmada desde WAL y mantuvo integridad y claves foráneas; una copia truncada se rechazó. No ejercitó el exportador Xadiva, cifrado ni datos reales. No se verificó activación automática en un turno.

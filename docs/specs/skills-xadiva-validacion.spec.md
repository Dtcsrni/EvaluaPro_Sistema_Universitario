---
id: XADIVA-SKILLS-001
titulo: Skills de Xadiva Pro, selección y resultados verificables
version: 1.0.0
fecha: 2026-12-06
autor: Codex
modulo: calidad_infraestructura_ia
estado: draft
---

# Skills de Xadiva Pro: selección y resultados verificables

Estado: candidato; no cambia permisos ni código de producto.

## Contexto
Siete skills de examen/runtime versionadas; tres flujos docentes del perfil local incorporados con saneamiento (adaptación de Classroom, cotejo de Classroom y lista); tres nuevas (E2E OMR, release, evaluación de skills). El perfil local, sistema, plugins y dependencias fijadas quedan intactos. La skill personal de producción de exámenes es equivalente al flujo versionado más su QA y no debe instalarse por segunda vez. Inventariar y consolidar copias globales en el traspaso, solo después de validar compatibilidad; conservar respaldo fuera de discovery.

## Requisitos Funcionales

- **REQ-001:** Mantener un punto de entrada acotado por operación y referencias bajo demanda, con manifiestos validables y sin datos reales.
- **REQ-002:** Definir escenarios de activación y contraejemplos, con decisiones observables y sin mutaciones a recursos de producción.
- **REQ-003:** Distinguir detección de la skill, carga efectiva, ejecución de una operación y medición de coste; conservar respaldo y rollback antes de consolidar las copias del perfil.

## Criterios de Aceptación
- Una intención por manifiesto; referencias locales válidas, nombres compatibles y sin PII/secretos. Descripciones útiles en español; entradas cortas, criterios específicos bajo demanda.
- Los escenarios negativos son tan importantes como los positivos. Evaluar solo con casos ficticios en entorno descartable. No declarar evaluación de activación si solo corrió el verificador de archivos.
- Puertas inquebrantables: operación real solo lectura durante QA; nota OMR no inferida; gate real requiere evidencia ciega y cero discordancias; respaldo restaurable antes de instalar y el mismo EXE local antes de publicar.
- No modificar tests de producto ni la configuración de CI para un candidato documental. Integración y activación las controla el hilo de release tras la revisión.

## Matriz de Trazabilidad

| Requisito | Evidencia | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Nombres, manifiestos, extensiones, referencias y ausencia de rutas privadas | `scripts/tests/xadiva-skills.contract.test.mjs` | Validación estructural |
| REQ-002 | Cobertura de escenarios e invariantes de su matriz | `scripts/tests/xadiva-skills.contract.test.mjs` | Validación estructural; no prueba activación funcional |
| REQ-003 | Piloto aislado y revisión del ámbito de consolidación | `scripts/tests/xadiva-skills.contract.test.mjs` | Evaluación de carga y duplicados por separado |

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

## Auditoría de integración y cobertura del ciclo de software

Se incorpora xadiva-change-lifecycle como router para un cambio de varias etapas desde la spec hasta la entrega, sin duplicar el flujo de release. Total: 18 skills y 36 escenarios definidos.

Prueba de uso en cuatro sesiones aisladas Codex Luna low con datos ficticios: carga explícita por app-server y respuesta conforme para respaldo y publicación con timeout; los dos casos implícitos identificaron consulta y rediseño, pero Windows no permitió la lectura local de la skill. Son 2 usos efectivos explícitos y 2 selecciones orientativas no validadas. No se probaron 36 sesiones ni un ahorro de tokens. No se toca la instalación docente ni se consolidan perfiles globales hasta verificar este límite.

## Operación diaria del agente y Windows

20 skills y 40 escenarios definidos. `xadiva-agent-operations` cubre la organización de ejecución y coste; `xadiva-skill-evals` mide activación. `xadiva-windows-operations` identifica la capa del fallo (runner, permisos, host o producto) y aporta diagnóstico seguro de solo lectura; no sustituye el flujo de sesión ni el instalador. Una decisión sobre modelo o una hipótesis de proceso no concede permisos ni autoriza cambios del sistema.

Evidencia: Codex detectó 20 manifiestos sin errores; 25 comprobaciones focalizadas, docs y SDD estricto aprobados. Dos casos ficticios con selección explícita confirmaron decisiones esperadas: no paralelizar una escritura compartida ni usar modelo más caro por permisos, y no confundir runner bloqueado con fallo de aplicación. En Windows, una sonda de solo lectura verificó el PID de un listener efímero propio de QA. Nada de esto demuestra activación implícita o reparación del runtime en producción.

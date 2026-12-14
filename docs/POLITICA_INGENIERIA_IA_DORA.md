# Política de ingeniería asistida por IA

**Aplicación:** todo el proyecto Xadiva Pro, incluidos código, pruebas, documentación, CI/CD y mantenimiento. Complementa TDD, SDD, seguridad y gates de release; no los reemplaza ni reduce.

## Principio

La asistencia de IA amplifica el sistema de ingeniería existente. Optimizar por software útil, correcto, seguro, mantenible y entregado con menor costo total; no por cantidad de código, commits o rapidez de generación. Antes de escalar el uso de agentes, atender los cuellos de botella de contexto, datos, plataforma, pruebas, revisión y despliegue que puedan convertir velocidad local en retrabajo o inestabilidad.

## Flujo de trabajo

- **Definir el resultado:** cada tarea identifica problema y evidencia, alcance, responsable, aceptación observable, riesgo, pruebas afectadas y reversión. Mantener un integrador por candidato y revisión independiente cuando el riesgo lo justifique.
- **Elegir el apoyo:** adecuar modelo, razonamiento, agentes y herramientas a incertidumbre, dificultad e impacto. Pasar solo el contexto necesario y no iniciar trabajo paralelo que compita por el mismo cambio o evidencia. Un bloqueo de permisos o entorno no se resuelve elevando el modelo ni eludiendo controles.
- **Construir en lotes pequeños:** conservar contratos y compatibilidad; usar TDD/SDD; preferir cambios cortos, reversibles y fáciles de revisar. Actualizar contexto técnico y pruebas cuando sean una fuente de verdad obsoleta o insuficiente.
- **Validar opciones antes de escalar:** usar prototipos y experimentos pequeños para comprobar hipótesis de usuario con bajo costo. La frecuencia de experimentación es un indicador adelantado de aprendizaje, no prueba de valor; comprometerse con código que añade mantenimiento solo después de validar el resultado y sus criterios de aceptación.
- **Validar y entregar:** correr primero pruebas locales focalizadas por impacto; ampliar cobertura según riesgo. Paralelizar CI solo cuando el aislamiento, la cobertura y la trazabilidad del mismo SHA estén demostrados. Registrar fallas originales, cancelaciones y reintentos por separado; reutilizar resultados solo si siguen correspondiendo al mismo código, configuración y entorno.
- **Mejorar el sistema:** en retrospectivas de releases o ante bloqueos recurrentes, contrastar baseline y resultado, identificar el cuello de botella y asignar acción, responsable y fecha de revisión. Separar hechos medidos, estimaciones, hipótesis y decisiones.

## Medición de valor y costo

Antes de afirmar que IA o un cambio de proceso ahorra tiempo/costo o eleva productividad:

1. Definir línea base, unidad, población/cohorte, ventana, fuente, condiciones comparables y criterios de aceptación.
2. Contabilizar el ciclo completo y los costos habilitadores: preparación, generación, licencias y uso, infraestructura, integración de plataforma y datos, capacitación, revisión/verificación, pruebas, correcciones, retrabajo, fallos, regresiones, mantenimiento y operación. Incluir la fricción temporal de adopción y la curva inicial de aprendizaje (J-curve) en la ventana definida. La reducción del tiempo de escritura no equivale por sí sola a ahorro financiero; la capacidad liberada puede ser reinvertida y debe contabilizarse una sola vez.
3. Evaluar conjuntamente throughput y estabilidad. Según aplique, registrar frecuencia de entrega y experimentación, tiempo de entrega de cambios, aceptación al primer intento, fallos de cambios, tiempo de recuperación, retrabajo y defectos/regresiones. Relacionarlos con resultados observables de productividad, experiencia de desarrollo, experiencia de usuario, eficiencia y crecimiento; la atribución financiera se vuelve menos directa a lo largo de esa cadena y no debe inferirse de métricas de actividad.
4. Informar numerador, denominador, muestra, ventana, supuestos e incertidumbre. Distinguir observado, estimado, desconocido y no aplicable. Contar cada tarea aceptada una sola vez e incluir los intentos fallidos elegibles; si no hay tareas aceptadas, no calcular costo por tarea aceptada. Separar tiempo transcurrido de esfuerzo paralelo.
5. Tratar proyecciones de ROI como escenarios, no como hechos: mostrar supuestos conservadores/base/alto cuando haya datos suficientes, costos directos e indirectos y periodo de recuperación. No extrapolar resultados generales del informe a Xadiva Pro sin medición local.

## Cadena de evidencia y secuencia de inversión

- Evaluar el valor como una cadena: adopción de IA → capacidades del equipo y la plataforma → métricas de entrega → resultados de usuario y experiencia → resultados financieros. Una mejora en una etapa es una señal para investigar la siguiente, no prueba automática de causalidad ni de ROI.
- Tratar frecuencia de experimentación, throughput y estabilidad como indicadores adelantados. Medir conjuntamente volumen/velocidad y fallos/retrabajo; no premiar más experimentos, commits o despliegues si empeoran la confiabilidad o no mejoran un resultado observable para usuarios.
- Invertir según el cuello de botella observado: primero contexto técnico fiable, plataforma y datos accesibles; después habilidades para orientar y verificar resultados; automatizar controles de seguridad y calidad para sostener la velocidad. Esta secuencia guía la priorización, no obliga a comprar herramientas ni a adoptar una arquitectura nueva.
- Usar prototipos de bajo costo como opciones para comprobar hipótesis con usuarios. Escalar a código que añada costo de soporte, seguridad y mantenimiento solo cuando la evidencia de uso justifique esa inversión; conservar el resultado negativo de un experimento como aprendizaje, sin presentarlo como valor entregado.
- Planificar una posible curva inicial de aprendizaje e inestabilidad. Incluir el costo de adaptación y verificación en la ventana de evaluación; continuar, ajustar o detener la adopción según resultados comparables y riesgo, no por una fecha de recuperación supuesta.
- No sumar dos veces capacidad recuperada: si las horas liberadas se reinvierten en funciones, no volver a contarlas como ahorro contable salvo que exista evidencia financiera separada. Distinguir capacidad disponible, contratación evitada, ahorro realizado e ingresos incrementales.

## Estabilidad, revisión y guardrails

- La productividad solo cuenta cuando se conserva o mejora la calidad observable y el valor para usuarios. Más commits, líneas, tests generados o tareas iniciadas no prueban valor.
- Incluir el tiempo de verificación de salidas de IA (el “impuesto de verificación”) y el costo de inestabilidad/retrabajo en decisiones de eficiencia.
- Mantener gates automatizados obligatorios de seguridad, calidad y release. La automatización puede hacer la verificación más rápida y consistente; no puede omitirla ni convertir fallos, skips o resultados faltantes en PASS.
- Las pruebas, mocks y benchmarks deben ser representativos del contrato que afirman validar. Identificar validaciones reales, físicas o externas que siguen pendientes.
- Considerar una curva inicial de aprendizaje/adaptación (“J-curve”): medirla y reconocerla en la planificación, sin tratarla automáticamente como éxito ni como fracaso. Continuar o detener una inversión según resultados y riesgos observados.
- Tratar plataforma interna, documentación vigente, APIs limpias, datos fiables y contexto de agentes como dependencias de calidad. Corregir su fragmentación cuando genere duplicación o decisiones erróneas.
- Dirigir la velocidad liberada a problemas de usuario comprobables y aprendizaje de bajo costo; no escalar una solución antes de validar sus supuestos.
- Tratar capacidad recuperada como oportunidad de reinversión en innovación, experiencia docente y reducción de deuda/retrabajo. No asumir reducción de personal ni ahorro contable automático: distinguir capacidad disponible, costo evitado y ahorro realizado, con evidencia financiera para este último.

## Capacidades que deben acompañar la adopción

No ampliar el uso de IA por compra, novedad o velocidad aparente. Preparar el sistema de ingeniería que la rodea, según el riesgo y el cuello de botella observado:

1. **Confianza informada:** definir qué usos están permitidos y qué evidencia se exige. La confianza no reemplaza revisión; debe permitir delegar con verificación técnica y humana proporcionada.
2. **Plataforma interna como producto:** ofrecer rutas locales, herramientas, contratos y pasos de entrega consistentes, de bajo esfuerzo cognitivo y con guardrails integrados. Mejorar la plataforma cuando la fricción repetida o los fallos lo demuestren.
3. **Datos y contexto accesibles:** mantener documentación vigente, APIs claras, esquemas y fuentes de verdad coherentes para que el agente pueda usar contexto correcto. Tratar documentos fragmentados o desactualizados como deuda que puede generar duplicación y mantenimiento adicional.
4. **Valor de usuario:** dirigir capacidad liberada a necesidades docentes demostrables. Más experimentos o commits solo cuentan como indicadores de aprendizaje, no como resultado final.
5. **Guardrails automatizados:** mantener gates obligatorios de seguridad, calidad e integridad; automatizarlos para sostener velocidad con riesgo controlado, nunca para omitir validación.

Secuenciar inversiones en dos frentes complementarios: fortalecer primero contexto/plataforma/datos; acompañar la adopción con capacitación en contexto de tarea y capacidad de revisión humana. Medir como señales adelantadas la frecuencia de experimentos y de entrega, junto con fallos de cambio y retrabajo para asegurar que throughput no crezca a costa de estabilidad. No presupuestar ahorro neto sin incluir ambas partes y el retrabajo observado.

## Métricas y reporte

Reusar reportes de CI, trazabilidad y handoff ya existentes; no crear ejecuciones costosas solo para producir métricas. Para una comparación, registrar como mínimo:

| Dimensión | Medición posible | Precaución |
| --- | --- | --- |
| Flujo | tiempo a primera señal, tiempo total, frecuencia de entrega | distinguir tiempo de pared de tiempo de trabajo paralelo |
| Adopción | frecuencia de experimentos con IA y de despliegue | indicadores adelantados; no sustituyen valor de usuario ni calidad |
| Calidad/estabilidad | aceptación inicial, fallos de cambio, recuperaciones, retrabajo, regresiones | mismo catálogo de criterios y ventana comparable |
| Verificación | esfuerzo de revisión, pruebas y validación externa | incluir intentos y correcciones |
| Costo | costo observado por tarea aceptada y costos operativos relevantes | declarar fuente y denominador; no derivar costo de bytes o tokens si no hay tarifa/telemetría real |
| Valor y experiencia | resultado/flujo docente, experiencia de desarrollo y usuario | medir resultado, no actividad de desarrollo como sustituto |

No presentar una hipótesis de ahorro como mejora medida. Si no existe baseline o telemetría fiable, registrar el dato como desconocido y proponer una medición proporcionada al riesgo.

## Procedencia y adaptación

- **Fuente primaria:** Google Cloud / DORA, *The ROI of AI-assisted Software Development*, v. 2026.1, pp. 4–6 (valor y estabilidad), 15–37 (drivers, costos y ROI), 39–49 (fundamentos y ruta de adopción). [Informe oficial](https://cloud.google.com/resources/content/dora-roi-of-ai-assisted-software-development). El PDF consultado indica licencia CC BY-NC-SA 4.0; esta política es una adaptación resumida, no una reproducción del informe.
- **Adaptación para Xadiva Pro:** costo total por tarea aceptada, gates vigentes, cambios focalizados y reversibles, priorización de valor docente y evidencia local antes de afirmar beneficio.
- **Hipótesis por validar:** que una herramienta, modelo, skill o paralelización concreta reduce el costo total sin deteriorar estabilidad, seguridad, mantenibilidad o resultado docente. Requiere comparación local con criterios y muestra declarados.

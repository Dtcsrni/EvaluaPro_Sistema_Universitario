---
name: evaluapro-exam-grading
description: Revisa, interpreta y califica exámenes de EvaluaPro con clave, variante y evidencia OMR verificadas. Úsala para revisar hojas contestadas o resultados; persiste calificaciones solo cuando el usuario lo solicite explícitamente.
---

# Revisión y calificación de exámenes en EvaluaPro

Usa EvaluaPro como sistema de registro. Mantén separadas la lectura OMR, la calificación calculada, la calificación persistida y cualquier exportación o sincronización posterior.

Antes de confiar en una calificación automática, confirma que las versiones congeladas de los reactivos del examen cuentan con evidencia de revisión independiente, vigente y ligada a su hash. La comparación OMR exitosa solo demuestra coincidencia con la clave almacenada; no demuestra que esa clave sea sustantivamente correcta. Si falta esa evidencia o está desactualizada, detén la confirmación de notas y envía cada reactivo/versión afectado a revisión; no trates la clave vigente como verdad por defecto.

## Verificación antes de calificar

1. Identifica el examen exacto con sus datos registrados: `loteId`, `folio`, `examId`, alumno, tipo, plantilla y variante. Conserva los identificadores por separado; muestra `LOTE-FOLIO` como clave legible cuando corresponda.
2. Verifica que la hoja corresponda a ese examen y alumno mediante los identificadores disponibles. No emparejes por nombre de archivo solamente ni combines páginas de folios distintos.
3. Recupera la clave de respuestas y el orden de preguntas/opciones de la variante registrada. Si la clave o la variante no se puede confirmar, no emitas una calificación final.
4. Procesa la hoja con el flujo OMR soportado por la instancia de EvaluaPro. Inspecciona sus advertencias, confianza y estados por pregunta. Usa la API documentada y `scripts/api/evaluapro-client.mjs`; no accedas directamente a SQLite/Prisma ni uses una IA externa para asociar alumno/examen o convertir predicciones en notas.
   Si el acceso interactivo al portal es necesario, aplica antes `evaluapro-local-session-readiness` y confirma que API y UI respondan antes de abrir el navegador.
5. Mantén QR/folio e imagen de respuestas como análisis separados. Si una rotación se aplicó para recuperar el QR, vuelve a la página fuente para leer OMR; no reutilices la imagen rotada como evidencia de respuestas.

## Revisión semántica manual

- Si falta evidencia independiente y hash-vinculada para cualquier versión congelada, no des por válida la clave ni aceptes la autocalificación. Revisa cada examen por la variante que recibió cada alumno, en el orden impreso.
- Para cada pregunta, resuelve el enunciado primero sin mirar la clave; luego compara respuesta derivada, respuesta marcada y clave. Revisa todas las opciones/distractores. Investiga conceptos con ChatGPT Web o búsqueda web cuando haga falta, citando fuente primaria y sección; para cálculos, conserva la derivación reproducible.
- Registra por folio las preguntas incorrectas y correctas, aciertos/total, nota, hash del escaneo, variante y fuentes. Una clave discutible o una fuente conflictiva queda como excepción docente; no marques incorrecta una respuesta válida solo por desacuerdo con la clave.

## Interpretación

- Separa respuestas detectadas, respuestas ambiguas, omisiones, errores de lectura y reactivos anulados. No conviertas una detección ausente o ilegible en una respuesta elegida.
- Antes de enviar un lote a revisión, intenta rescates deterministas soportados por EvaluaPro: fiduciales y geometría de las marcas, OCR contextual de la zona de respuestas y lectura independiente de QR/folio. QR identifica examen/página; no sustituye la lectura OMR. Si las señales no convergen en una sola opción válida, no inventes una respuesta.
- Regla de puntaje acordada: respuesta ambigua, doble marca, tachada o sin opción se califica incorrecta. La revisión puede conservar una bandera diagnóstica, pero no bloquea la calificación automática ni convierte el reactivo en correcto sin evidencia inequívoca.
- Una confianza histórica ausente se muestra como “Sin dato”; no equivale a 0% ni se incluye en promedios. Un 0 numérico explícito sí es una lectura medida con confianza 0. La confianza orienta la revisión, pero no cambia la regla de puntaje de una opción ya registrada.
- Calcula el puntaje solo con la clave y regla de puntuación vigentes para ese examen; declara escala, denominador y redondeo si el resultado depende de ellos. No inventes tolerancias ni ajustes.
- Distingue una omisión OMR legible de trabajo pendiente o dato faltante en otra fuente. Nunca conviertas una tarea pendiente, una imagen ilegible o un fallo de importación en cero.
- Mantén el resultado OMR separado de componentes manuales y de calificaciones de Classroom. No copies el resultado a una columna de lista institucional ni sincronices Classroom por inferencia.
- Bono de guía de estudio («acordeón»): para parciales y globales, usa la vista previa de EvaluaPro. La app alinea la zona impresa con QR/fiduciales y concede automáticamente +0.25 sobre 5 solo si dos lecturas OCR independientes reconocen `+0.25` con confianza >= 80/100. Si la lectura queda dudosa, revisa el recorte y confirma solo si la marca manuscrita está presente; si hay error o no corresponde, deja el bono desactivado. La nota base 5.00 no recibe bono. El backend repite la detección al guardar e incorpora decisión/método a `omrAuditoria`; no sumes `bonoSolicitado` ni uses la marca de entrega como evidencia del examen.

## Autocalificación OMR local

- Antes de usarla, verifica que la función esté disponible en la UI/API del runtime activo y que el gate de precisión esté abierto. Cambios de worktree, pruebas sintéticas o respuestas antiguas de la UI no prueban que la instalación la tenga habilitada.
- Envía las capturas originales al servidor para que vuelva a validar QR, lote, folio, página, variante y clave registrados. No uses OCR generativo, nombres de archivo ni datos aportados por el cliente como autoridad para identidad o respuestas.
- Permite nota automática solo cuando todas las páginas y reactivos requeridos estén presentes y no duplicados, con identidad/variante exactas, legibilidad global suficiente y capturas originales verificadas. Una respuesta ambigua, doble, tachada o sin opción cuenta como incorrecta y conserva su bandera diagnóstica; no se convierte en acierto ni bloquea por sí sola una página legible. Una página ilegible, identidad incierta o evidencia incompleta queda en revisión.
- Procesa los exámenes elegibles por separado. Una excepción de un alumno no debe detener a los demás ni permitir que una respuesta o bono se comparta entre folios.
- Para lote, prepara una tabla con `loteId`, `folio`, `examId`, `alumnoId`, páginas, variante, clave, respuestas, excepciones, aciertos/total, bono y estado de escritura. Muestra primero solo las excepciones que requieren revisión.
- Tras registrar, vuelve a leer cada nota y verifica identidad, folio, aciertos, total, bono y nota final. Un timeout o respuesta incierta exige consultar el job/historial antes de reintentar.
- No habilites autocalificación general hasta validar el gate con capturas reales representativas y verdad terreno revisada independientemente. Exige que el límite inferior unilateral exacto Clopper–Pearson al 95% de concordancia de notas sea `>= 0.98`; con cero discordancias requiere 149 exámenes completos e independientes. Cuenta una observación por examen, no por página ni recaptura. Reporta por separado cota, concordancia observada y cobertura; el éxito sintético no sustituye evidencia real.

### Si el gate sigue cerrado: capturar verdad terreno

1. Usa la ingesta local del `loteId` exacto y conserva separado el PDF escaneado del PDF generado. Etiqueta solo páginas con asociación canónica confirmada a `examId`, folio, alumno y número de página; resuelve primero cualquier página sin identidad segura.
2. Abre la captura original y registra cada reactivo desde esa imagen sin consultar la predicción, confianza, candidata OMR/OCR ni la clave. La UI debe indicar revisión ciega y bloquear el guardado hasta mostrar la imagen y confirmar la revisión.
3. Usa el selector único por reactivo: opción `A–E`, en blanco, doble marca o tachadura. Para una doble marca, registra todas las opciones observadas; no conviertas tachaduras o dudas en una respuesta única.
4. En la primera página del examen indica si el área de calificaciones muestra literalmente `+0.25`; no deduzcas el bono de que el alumno haya entregado o aparezca en un escaneo.
5. Guarda la etiqueta en el registro independiente y exporta solo las páginas elegibles con hash de imagen y procedencia de revisión ciega. La API debe persistir `reviewerAttested: true` junto con el revisor seudonimizado y la fecha; las etiquetas históricas sin esa marca no cuentan como verdad terreno y requieren una nueva ingesta porque son inmutables. Una etiqueta no cambia el resultado OMR ni escribe una calificación.
6. Ejecuta el validador de piloto y revisa concordancia de nota y bono, límite inferior, cobertura y discordancias. Las páginas del mismo examen, duplicados y recapturas no aumentan el tamaño independiente de muestra. Si el gate no pasa, conserva la autocalificación cerrada.

## Escala del examen y bono de acordeón

- El componente de examen usa escala 0–5 y nunca supera 5.
- El bono es exactamente `+0.25` y solo procede si aparece impreso explícitamente como `+0.25` en el área de calificaciones de esa hoja. Haber entregado o escaneado el examen no demuestra el bono. Si OCR no confirma el contenido del área, no asumas que está vacío: marca revisión docente y no guardes aún la nota automática.
- Si la revisión visual confirma que no aparece, el bono es cero. El resultado final es `min(5, nota base + bono confirmado)`; una nota base de 5 permanece en 5.

## Persistencia

- Una petición de revisar o calcular permite preparar el resultado; escribirlo requiere una petición explícita para registrar, importar o publicar las calificaciones.
- Para procesar lotes, consulta primero el estado/job existente y su progreso; reanuda el mismo `jobId`/`clientRequestId` tras interrupciones y no vuelve a subir ni duplica páginas ya aceptadas. Separa automáticamente las hojas identificadas y legibles de las excepciones de identidad/archivo, y calcula el puntaje de todas las hojas con respuestas inequívocas o respuestas ausentes conforme a la regla anterior.
- Para una escritura autorizada, sigue el contrato de la ruta: permisos, `{ confirmarEscritura: true }`, `clientRequestId` UUID persistido antes del POST y estable para reintentos del mismo payload; envía `X-EvaluaPro-Equipo`/lease cuando esté configurado. Presenta el alcance exacto, resultados finales, pendientes y destino. Si la respuesta queda incierta, consulta por ID/historial antes de repetir; nunca reuses una clave con payload distinto.
- Usa Classroom solo a través de la UI/API de EvaluaPro. Si la integración no está disponible, detente antes de importar o modificar calificaciones.
- No cambies la clave, las respuestas ni las puntuaciones almacenadas para hacerlas coincidir con una expectativa. Conserva auditoría y resultado original; una corrección debe pasar por el flujo autorizado y trazable.
- Si una nota se copia a la lista, su mismo componente/valor debe existir en la BD de EvaluaPro. Si `calificarExamen()` ya creó el registro oficial del examen, verifica ese registro; usa `guardarCalificacionLista()` solo para el componente de lista que aún falte. Haz lectura posterior de ambos destinos y concilia alumno, periodo, examen/componente y valor.
- Orden obligatorio antes de exportar una lista: valida cada respuesta frente al reactivo, clave vigente y variante exacta; resuelve discrepancias y verifica las preguntas correctas/incorrectas. Solo entonces guarda la nota final en EvaluaPro con autorización y contrato vigentes, vuelve a leerla y concilia identidad, folio, aciertos, bono y valor. Después deriva a `evaluapro-lista-academica`; exporta únicamente esa calificación persistida y verificada. Si hay una pregunta, clave o lectura sin resolver, no cierres ni exportes esa nota como final.

## Informe y publicación

- Para Excel e informe final, enruta a `evaluapro-lista-academica`: un solo libro identificado por materia y periodo, conserva fórmulas/campos, coloca la nota de examen en su columna por encabezado y añade el informe en otra hoja del mismo libro. El informe muestra folio/matrícula, variante, incorrectas en orden impreso, correctas o conteo, nota, fórmula y evidencia de validación de clave.
- Guardar en EvaluaPro, actualizar el Excel y publicar al Portal Alumno son estados distintos. La publicación al portal requiere solicitud/autorización docente expresa, `calificaciones:publicar`, revisión del periodo y lectura del historial posterior. El endpoint documentado es `POST /sincronizaciones/publicar` con `periodoId`; ante resultado incierto consulta `GET /sincronizaciones` y no repitas el POST a ciegas.
- La importación `classroom:pull` no publica a Classroom. No declares ni simules publicación en Google Classroom sin una ruta oficial de escritura documentada.

## Bono manuscrito de guía de estudio

- El bono es independiente por examen parcial o Global: suma `+0.25` a la calificación del examen, nunca a fórmulas de la lista institucional, y el resultado no supera `5.00`.
- La GUI solicita primero una vista previa del OCR del área impresa de calificación. Solo dos lecturas locales coincidentes con la confianza mínima del detector seleccionan el bono automáticamente; muestra el recorte, las lecturas, la página y la confianza para que el docente lo revise y pueda desmarcarlo.
- Si el OCR queda incierto, no otorgues puntos automáticamente. La GUI puede habilitar confirmación manual solo cuando existe el recorte que el docente puede inspeccionar. Sin recorte no se ofrece la confirmación manual.
- El guardado vuelve a leer la captura en el backend. No confíes en `bonoSolicitado` ni en el resultado de OCR del navegador. Guarda nota base, decisión, método, exclusión/confirmación, página/región, lecturas, confianza y versión del detector en la auditoría interna.
- Si la nota base ya es `5.00`, no agregues bono. Antes de declarar confiable la detección para un lote, compara positivos y negativos contra adjudicación visual independiente de escaneos reales; tests sintéticos y consenso OCR por sí solos no demuestran precisión del lote.

## Entrega

Informa cuántos exámenes se revisaron, cuántos quedaron calificados y cuántos requieren revisión; resume el puntaje y la evidencia relevante. Si hubo una escritura autorizada, identifica el destino, el resultado de persistencia y la comprobación de lectura. No afirmes que se imprimió, publicó o sincronizó si solo se procesó el escaneo.

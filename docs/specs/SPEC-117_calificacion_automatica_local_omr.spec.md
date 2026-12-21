---
id: SPEC-117
titulo: Calificación automática local de intentos OMR
version: 0.6.0
fecha: 2026-12-19
autor: EvaluaPro Team
modulo: modulo_escaneo_omr, modulo_calificacion
estado: approved
---

## Contexto

La ingesta OMR detecta y clasifica páginas, pero no genera calificaciones. La
calificación manual de cada lote duplica trabajo y puede transcribir respuestas de
forma inconsistente. El nuevo paso usa análisis OMR local y la clave/variante
registradas en EvaluaPro. Reutiliza la persistencia existente, con identidad y
estructura verificadas y abstención ante fallos globales.

La política docente ya aprobada en SPEC-129 prevalece: en una página legible,
blancos confirmados, dobles equivalentes y respuestas ambiguas cuentan como
incorrectos. Identidad, QR, clave, variante, cobertura, páginas faltantes e
ilegibilidad siguen bloqueando la nota automática.

## Requisitos Funcionales

- **REQ-001 — Análisis local:** QR, CV/OMR y cualquier OCR de apoyo se ejecutan en
  EvaluaPro local. El cliente no puede aportar respuestas para eludir el análisis
  del servidor ni se envían capturas a servicios externos.
- **REQ-002 — Integridad por página:** verificar propietario, lote, examen, folio,
  manifiesto firmado y coincidencia exacta de cada QR contra su página registrada;
  los QR autocontenidos con clave/variante en el payload deben además superar HMAC. Exigir una ocurrencia
  de cada página esperada. QR repetidos forman intentos separados, pero su identidad
  queda pendiente hasta confirmación humana.
- **REQ-003 — Política de respuesta:** `respondida` requiere opción válida y
  confianza individual suficiente. En una página legible, `sin_marca`, `ambigua`,
  `doble_marca` o `tachada` producen cero aciertos por reactivo, sin bloquear el
  examen. Una marca solo es seleccionable si el círculo está completamente o casi
  completamente relleno y el contraste la distingue con claridad de las opciones
  competidoras. Si el contraste no permite identificar cuál se marcó, la respuesta
  queda sin opción y cuenta cero; nunca se adivina. Una marca fuerte puede prevalecer
  sobre una marca tenue borrada o tachada solo cuando la diferencia entre ambas es
  clara. Una página ilegible o con cobertura incompleta no equivale a respuesta
  incorrecta y mantiene el bloqueo global.
- **REQ-004 — Clave y variante:** cotejar todos los reactivos contra la variante,
  orden de opciones, snapshot de clave y mapa del examen generado. Una clave o
  integridad no verificable bloquea el intento.
- **REQ-005 — Vista previa:** mostrar identidad, páginas, respuestas, aciertos,
  escala y excepciones por intento antes de solicitar persistencia. No cambiar la
  lectura para coincidir con la clave.
- **REQ-006 — Persistencia protegida:** persistir solo con permiso
  `calificaciones:calificar`, identidad confirmada, `confirmarEscritura`, clave de
  idempotencia estable, auditoría y lectura posterior. Un reintento idéntico no
  duplica la nota; un payload distinto para el mismo intento genera conflicto.
- **REQ-007 — Aislamiento por intento:** calificar intentos elegibles aunque otros
  del lote sigan pendientes; no mezclar respuestas, identidad ni puntuación entre
  folios/copias. No publicar resultados a Classroom.
- **REQ-008 — Prueba de exactitud:** En perfiles horizontales compactos, contrastar la pasada inicial con una segunda hipótesis geométrica; si dos lecturas válidas y confiables discrepan, la respuesta queda ambigua y cuenta cero, conservando ambas evidencias. Conservar salida OMR por reactivo y evidencia
  trazable. Separar pruebas sintéticas, resultados de lotes reales y exactitud
  contra etiquetas humanas independientes; no declarar precisión certificada sin
  verdad terreno revisada independientemente.
- **REQ-009 — Diagnóstico de cobertura:** distinguir páginas esperadas faltantes o
  duplicadas de páginas extra fuera del mapa. Una página faltante bloquea el intento
  como incompleto, pero no se etiqueta como página extra; toda página con número no
  incluido en el mapa bloquea con `OMR_PAGINAS_FUERA_DE_MAPA`.

## Criterios de Aceptación

1. Una copia con páginas completas, QR exactos, identidad/variante/clave válidas y
   respuestas legibles calcula la nota mediante la regla canónica de EvaluaPro.
2. Una respuesta vacía o indeterminada por contraste insuficiente en página legible
   suma cero; una opción marcada solo se acepta con relleno casi completo y
   contraste claramente dominante. Baja confianza de una opción seleccionada,
   páginas incompletas o página ilegible bloquean.
3. Copias con QR reutilizado no heredan automáticamente al alumno del QR y requieren
   confirmar identidad antes de persistir.
4. El servidor rechaza QR ajeno, página faltante/duplicada, mapa o clave no
   verificables y cliente sin permiso de calificación.
5. El resultado registrado coincide por lectura posterior en alumno, examen,
   reactivos, aciertos y cálculo. Los reintentos no duplican calificaciones.
6. La ingesta por sí sola sigue sin crear calificaciones.
7. En páginas horizontales compactas con dos lecturas confiables diferentes, ningún resultado contradictorio se acepta como letra: el reactivo queda ambiguo, suma cero y registra trazabilidad del desacuerdo; las lecturas coincidentes se conservan.
8. Una página faltante y una página extra generan diagnósticos distintos; la ausencia por sí sola nunca emite `OMR_PAGINAS_FUERA_DE_MAPA`, y una página extra siempre lo emite sin habilitar calificación.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-002, REQ-007 | Separación por QR repetido e intento incompleto | `apps/backend/tests/omr.intentos.repetidos.test.ts` | En implementación |
| REQ-003, REQ-004 | Respuesta ambigua o de contraste insuficiente = cero en página legible; una marca fuerte solo prevalece sobre una tenue con dominancia clara; identidad, calidad global, cobertura, clave y variante conservan gates | `apps/backend/tests/omr.estado-respuesta.test.ts`, `apps/backend/tests/omr.test.ts`, `apps/backend/tests/omr.politicaAutoCalificacion.test.ts`, `apps/backend/tests/omr.jobs.policy.test.ts`, `apps/backend/tests/omr.prepararAutocalificacion.test.ts` | Política y regresiones sintéticas focales aprobadas: 513/513 pruebas en 21 archivos; el subconjunto de política/preparación pasó 155/155. La instalación 1.2.39 no contiene estos cambios y no se ejecutó replay del lote; queda pendiente validación de runtime y concordancia ciega real. |
| REQ-005, REQ-006 | Preview, autorización, idempotencia, scope API delegable y lectura de vuelta | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts`, `apps/backend/tests/autenticacionApiDelegado.test.ts` | En validación |
| REQ-008 | Diferenciar detección de exactitud etiquetada y abstenerse ante lecturas confiables discrepantes | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | Pendiente |
| REQ-009 | Separar el bloqueo por cobertura incompleta del diagnóstico de página fuera del mapa | `apps/backend/tests/omr.prepararAutocalificacion.test.ts` | Prueba focal 1/1; faltante no emite fuera-de-mapa, extra sí y permanece bloqueada |

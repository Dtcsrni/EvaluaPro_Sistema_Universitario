---
id: SPEC-142
titulo: Calificación automática al completar una ingesta OMR
version: 1.5.0
fecha: 2026-12-07
autor: Codex
modulo: modulo_escaneo_omr
estado: approved
---

## Contexto

La ingesta PDF valida el QR, separa páginas por examen y ejecuta el motor OMR,
pero se detiene antes del caso de uso canónico que calcula y guarda la nota. La
calificación automática debe ocurrir dentro de EvaluaPro al concluir una ingesta,
con los mismos controles, clave, variante, persistencia y auditoría de la ruta
docente de calificación.

## Requisitos Funcionales

- **REQ-001:** Una ingesta solo calificará automáticamente cuando cada página
  evaluable del examen aparezca exactamente una vez, el QR firmado coincida con
  el examen/página y referencia local, el alumno esté asociado, el mapa OMR y la
  variante tengan un conjunto completo y único de reactivos, y cada página pase
  la política automática vigente.
- **REQ-002:** La nota se calculará y persistirá con el caso de uso canónico de
  EvaluaPro, incluyendo la validación de clave, variante, reglas, auditoría y
  persistencia de respuestas. La operación de carga requiere los permisos
  `omr:analizar` y `calificaciones:calificar`.
- **REQ-003:** Solo una omisión `sin_marca` con evidencia completa de ausencia
  puede contarse como incorrecta sin revisión humana. Las respuestas ambiguas,
  dobles o tachadas requieren revisión humana, aunque tengan `opcion: null` y
  las métricas globales sean altas. Una proporción de respuestas ambiguas fuera
  del umbral automático bloquea la escritura; valores no finitos o fuera de
  rango se tratan como evidencia inválida.
- **REQ-004:** Un examen que ya tenga calificación no se sobrescribe. Las
  escrituras automáticas usan una clave UUID estable por examen, con hash del
  payload, para recuperar resultados tras reintento y rechazar payloads distintos.
- **REQ-005:** El estado de calificación automática (guardada, ya existente,
  revisión requerida o error) y su resultado/resumen quedan en el job y se
  muestran en la GUI junto al progreso de la ingesta.
- **REQ-006:** Las capturas enviadas por `/omr/jobs` y los PDF de `/omr/ingestas`
  usan el mismo caso de uso canónico de autocalificación. Una rotación o rescate
  geométrico se acepta si el motor normaliza la página y verifica el QR exacto,
  el conjunto completo de reactivos y los umbrales OMR; el rescate por sí solo
  no obliga a revisión ni rebaja los controles de identidad/calidad.
- **REQ-007:** Una respuesta parcial solo puede recuperarse si exactamente una
  opción cumple todos los umbrales vigentes de marca clara y las opciones restantes
  no cumplen esos umbrales. Una señal débil dominante, score aislado, opción
  circular que no satisfaga esos umbrales, o dos opciones claramente marcadas no
  puede convertirse en respuesta calificable. Un indicador inicial de doble marca
  puede descartarse solo cuando la lectura completa posterior demuestra una única
  opción clara y ninguna competidora clara.
- **REQ-009:** Una respuesta candidata que conserve `bajo_contraste` requiere
  revisión humana aunque tenga opción, estado `respondida`, confianza y score
  altos, y aunque coincida con la clave. El resultado de puntuación o la clave no
  pueden convertir una señal débil en evidencia de marca; el caso no llama al
  persistidor automático y conserva la opción solo como candidata para revisar.

## Criterios de Aceptación

- **AC-001:** Un lote sintético completo, con QR válido y páginas OMR dentro de
  los umbrales, produce una sola fila canónica de `Calificacion`, calculada con
  la clave oficial, y la GUI/API reporta el ID y el resultado guardado.
- **AC-002:** Repetir la misma ingesta o recuperar una escritura incierta devuelve
  la misma calificación; una clave reutilizada con respuestas distintas produce
  conflicto y no crea otra nota.
- **AC-003:** Un lote incompleto, duplicado, con QR no exacto, sin alumno, fuera
  de umbrales, con respuesta ambigua, doble, tachada, con opción en estado
  inválido o con estado/opción inconsistente no escribe calificación y reporta
  el motivo.
- **AC-004:** Solo `sin_marca` con opción nula, cinco señales `no_marcada` y
  evidencia individual de ausencia bajo los umbrales vigentes puede contar cero.
  `ambigua`, `doble_marca` y `tachada` siempre exigen revisión humana.
- **AC-005:** La autorización de ruta exige ambos permisos; los contratos API,
  pruebas y GUI describen la persistencia automática y los casos pendientes.
- **AC-006:** CI evalúa las doce páginas y los 120 reactivos del corpus
  sintético de la plantilla canónica TV4 vigente. Una captura solo cuenta como
  claramente autocalificable si todas sus respuestas son marcas válidas o
  omisiones confirmadas; una marca débil, doble o ambigua debe abstenerse. La
  cobertura y confianza de autocalificación son 100%, sin discordancias. Si el
  corpus desaparece, queda vacío o usa una plantilla anterior, CI falla.
- **AC-007:** Pruebas unitarias y replay sintético TV4 demuestran que un score
  dominante bajo el umbral de marca clara queda en revisión, una respuesta
  parcial se recupera solo con una única marca clara y los indicadores de doble
  marca o evidencia circular insuficiente bloquean la recuperación.
- **AC-008:** `ratioAmbiguas` participa en cada ruta: `autoAmbiguasMax` limita
  la ruta base y `autoRescueAmbigMax` limita el rescate de alta precisión;
  `autoHardStopAmbiguasMin` produce hard-stop con independencia de la ruta.
  Valores no finitos, fuera de rango o umbrales ambientales inválidos producen
  hard-stop. Sin respuestas detalladas no se permite autocalificar.
- **AC-009:** La cobertura diferencial de `politicaAutoCalificacionOmr.ts` usa
  pruebas focalizadas de política, calificación local, replay sintético TV4,
  fallback de scoring e integración de evaluaciones; restringe la cobertura
  instrumentada a la política OMR y la huella del evaluador, sin delegar a la
  expansión global de dependencias de `--changed`. Este perfil no sustituye la
  suite global.
- **AC-010:** Las capturas débiles/dobles del corpus se verifican en casos
  independientes bajo coverage, ejecutando el pipeline OMR completo una vez por
  captura y conservando todas sus aserciones. Las comprobaciones adicionales de
  una misma página reutilizan ese resultado. Si una captura rebasa el timeout de
  test vigente, el gate reporta el caso concreto; no se omiten capturas, no se
  reducen aserciones ni se amplían límites temporales para forzar verde.
- **AC-011:** Una regresión entrega al evaluador una respuesta `respondida` con
  opción y señales numéricas fuertes junto con `bajo_contraste`; la política debe
  retornar revisión con motivo explícito y `calificarGrupoIngestaOmr` no debe
  invocar el calificador ni crear una fila de nota, independientemente de que la
  opción coincida con la clave.
- **AC-012:** La vista de ingesta muestra una explicación en español para
  `OMR_MARCA_DEBIL_REQUIERE_REVISION`, indica revisar la página original y que la
  nota automática no se guardó; no expone el código técnico como explicación
  docente.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003 | Página incompleta no crea calificación; QR fuera de lote permanece en revisión | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | Aprobado en integración sintética focalizada |
| REQ-002, AC-001 | `calificarGrupoIngestaOmr` invoca el calificador canónico, persiste una nota y devuelve el ID | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | Aprobado; 1/1 |
| REQ-004, AC-002 | Repetir paquete devuelve el mismo ID; clave/payload distintos producen conflicto | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | Aprobado en integración |
| REQ-003, AC-003, AC-004 | Estados inválidos o señales no claras quedan en hard-stop | `apps/backend/tests/omr.politicaAutoCalificacion.test.ts` | 46/46 pruebas de política aprobadas; grupo OMR focal 78/78 |
| REQ-007, AC-007 | Señales débiles dominantes, dos marcas claras y criterios circulares incompletos no recuperan opción; una única marca clara sobrevive al indicador inicial de doble marca | `apps/backend/tests/omr.politicaAutoCalificacion.test.ts`, `apps/backend/tests/omr.tv4.synthetic.metrics.test.ts`, `apps/backend/tests/omr.etapaScoring.fallback.test.ts` | Grupo OMR focal 78/78; replay TV4 actual: 12 páginas/120 reactivos, cero discordancias |
| REQ-003, AC-004, AC-008 | Solo omisión confirmada cuenta cero; ambigüedad inválida/global y falta de respuestas detalladas no autocalifican | `apps/backend/tests/omr.politicaAutoCalificacion.test.ts` | 46/46 pruebas de política aprobadas, incluidos NaN, límites y configuración inválida |
| REQ-009, AC-011 | Una candidata con `bajo_contraste` queda en revisión y no invoca ni persiste la calificación aunque opción y señales parezcan correctas | `apps/backend/tests/omr.politicaAutoCalificacion.test.ts`, `apps/backend/tests/calificacion.omr.lote.test.ts` | Roja/verde focal aprobada; 53/53 pruebas políticas/lote, integración positiva sintética 1/1; sin gate físico/ciego |
| REQ-009, AC-012 | La vista indica por qué la candidata de bajo contraste requiere revisión humana | `apps/frontend/tests/plantillasOmrWorkflow.test.tsx` | Prueba focal aprobada 1/1; lint, typecheck y WCAG aprobados |
| AC-009 | El cambio de política obtiene cobertura focal de cinco grupos OMR y acota las fuentes instrumentadas | `scripts/tests/backend-coverage-batches.test.mjs`, `apps/backend/tests/integracion/evaluaciones.modulo.test.ts` | Perfil diferencial previo: 86/86 pruebas; la política instrumentada obtuvo 76.8% líneas, 72.84% sentencias, 73.58% funciones y 56.93% ramas. En esta revalidación, los 77 lotes backend pasaron, pero el merge combinado falló al leer un blob Vitest 5.1.2 preexistente; tras aislar el directorio, el merge de los 77 blobs de esa ejecución pasó (74.18% sentencias, 76.8% líneas). Portal 32/32 y frontend coverage pasaron por separado. No se repitió el gate combinado completo después del arreglo; el perfil focal es complementario al gate global. |
| REQ-005, AC-005 | OpenAPI declara ambos permisos y la GUI muestra guardado/revisión | `apps/frontend/tests/plantillasOmrWorkflow.test.tsx` | Contrato API aprobado; GUI OMR cubierta por la suite frontend completa 963/963 |
| AC-006 | Runner valida las 12 páginas TV4; el evaluador sintético valida 120 reactivos sin discordancias | `scripts/tests/omr-canonical-gate-runner.test.mjs`, `apps/backend/tests/omr.tv4.synthetic.metrics.test.ts` | Replay sintético TV4: 12 páginas/120 reactivos sin discordancias. El piloto real no tiene capturas ni verdad terreno importadas; las fuentes se indican fuera del repositorio, por lo que no se afirma validación real y el gate permanece cerrado. |
| AC-010 | Cobertura de cada captura débil/doble con una ejecución del pipeline completo y timeout independiente | `apps/backend/tests/omr.tv4.synthetic.metrics.test.ts`, `scripts/tests/backend-coverage-batches.test.mjs` | Validado localmente: el caso por captura conserva el pipeline y aserciones; Q19/eligibilidad comparte el análisis de `TV4-SYNTH-003-P2`. Cobertura oficial backend: 17/17 pruebas de esta suite; lote `backend-root-42` exit 0 en 470 s, sin modificar motor, timeout ni corpus. |

---
id: SPEC-182
titulo: Catálogo de decisiones OMR y cierre seguro de jobs
version: 1.0.2
fecha: 2026-12-06
autor: Codex
modulo: modulo_escaneo_omr
estado: approved
---

# SPEC-182: Catálogo de decisiones OMR y cierre seguro de jobs

## Contexto

El pipeline OMR ya separa geometría, scoring, consenso, estado de respuesta,
revisión y persistencia. Sin embargo, el endpoint legacy de cierre de jobs no
valida el mapa de páginas ni que la revisión haya resuelto todos los reactivos.
El cierre debe preservar la abstención: ningún dato dudoso, ausente o
contradictorio puede convertirse implícitamente en cero o en resultado final.

Esta especificación consolida el catálogo de incidentes sobre el motor vigente;
no introduce un lector paralelo, no cambia umbrales y no habilita el gate OMR
global. La autocalificación global sigue bloqueada hasta que el corpus gold y
blind real, anotado de forma independiente por plantilla/examen, apruebe con
cero discordancias.

## Requisitos Funcionales

- **REQ-001 — Geometría verificable:** inclinación, rotación o perspectiva solo
  se corrigen cuando QR, plantilla y fiduciales disponibles corroboran una
  misma página. Discordancia, recorte o geometría fuera de los límites lleva a
  revisión/recaptura; no se extrapolan coordenadas.
- **REQ-002 — Iluminación acotada:** sombras y contraste pueden normalizarse y
  reprocesarse dentro de límites existentes. El reproceso es acotado y no
  reduce umbrales ni acepta una señal débil.
- **REQ-003 — Marca frente a blanco:** una marca requiere evidencia clara bajo
  la política vigente. Un blanco automático exige captura válida y evidencia
  positiva de ausencia en las cinco regiones de opción; la falta de señal no
  equivale a blanco.
- **REQ-004 — Marcas múltiples:** dos marcas fuertes nunca se resuelven
  eligiendo la más oscura ni consultando la clave. Solo una regla explícita del
  examen que admita selección múltiple puede clasificarlas automáticamente;
  si no, quedan en revisión humana.
- **REQ-005 — Borrado y trazo débil:** una elección solo se recupera si una
  regla independiente demuestra una única marca clara con los umbrales
  vigentes y captura válida. En otro caso requiere recaptura o revisión.
- **REQ-006 — Integridad del intento:** página ausente, extra, repetida,
  contradictoria, fuera de orden, QR/identidad/variante discrepante o mapa
  incompleto bloquea calificación final. Duplicados idénticos se consideran
  una sola observación solo cuando identidad y página se corroboran; duplicados
  contradictorios bloquean.
- **REQ-007 — Cierre verificable:** `/omr/jobs/:jobId/finalize` solo finaliza
  si todas las páginas y reactivos esperados existen exactamente una vez,
  cada respuesta es una elección clara, un blanco con evidencia, o una decisión
  humana registrada con motivo, y no quedan errores ni estados pendientes.
  Una página esperada sin reactivos no invalida por sí sola el mapa cuando el
  mapa completo sí contiene reactivos; debe estar presente, aceptada y tener
  identidad y QR esperado verificados. Se cierra sin revisión manual únicamente
  como no calificable (`autoGradable=false`), sin crear respuestas ni notas.
  Una página ausente, discrepante, con respuestas inesperadas o un mapa sin
  reactivos evaluables se rechaza. Rechazar el cierre no escribe calificaciones.
- **REQ-008 — Resolución humana íntegra:** la API de resolución valida
  identidad/captura, motivo, unicidad y cobertura exacta de reactivos según el
  mapa vigente. Una lista parcial, duplicada o fuera del mapa no muta el job.
- **REQ-009 — Auditoría y revisión:** folio, página, reactivo, estado,
  candidatos y acción necesaria se conservan para revisión. Los estados
  `ambigua`, `doble_marca`, `tachada`, `manual_review` no resuelta y dato
  faltante no se puntúan ni exportan como resultado oficial.

## Criterios de Aceptación

- **AC-001:** Los casos de geometría y desacuerdo QR/fiduciales permanecen en
  abstención salvo corroboración de identidad y plantilla.
- **AC-002:** Contraste/sombra no altera umbrales ni convierte un scoring débil
  en marca aceptada.
- **AC-003:** `sin_marca` sin las cinco señales válidas de ausencia bloquea;
  con evidencia positiva, captura válida y política vigente puede contar cero.
- **AC-004:** Doble marca/tachadura/no concluyente permanece en revisión; ninguna
  ruta toma la opción de mayor score o usa la clave para adivinar intención.
- **AC-005:** Página cortada/ausente, QR o identidad discrepante, página
  duplicada/fuera de orden, plantilla no compatible o respuesta incompleta no
  genera nota ni permite finalizar el job.
- **AC-006:** Una resolución API incompleta o duplicada devuelve error estable y
  deja la metadata persistida sin cambios; una resolución completa auditada
  permite cerrar solo si el conjunto entero cumple REQ-007.
- **AC-007:** Las pruebas sintéticas cubren cada regla. Las pruebas gold/blind
  reales se reportan aparte por examen/plantilla; la cobertura sintética no las
  sustituye. Hasta cero discordancias reales no se habilita autocalificación
  global.

## Matriz de Trazabilidad

| Requisito | Prueba vinculada | Estado |
| --- | --- | --- |
| REQ-001 | `apps/backend/tests/omr.geometry.reference.test.ts`, `apps/backend/tests/omr.fiduciales.local.test.ts` | Reglas existentes; verificar junto con fixture vigente |
| REQ-002–005 | `apps/backend/tests/omr.estado-respuesta.test.ts`, `apps/backend/tests/omr.consenso.robusto.test.ts`, `apps/backend/tests/omr.politicaAutoCalificacion.test.ts` | Reglas existentes; no modificar umbrales |
| REQ-006 | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts`, `apps/backend/tests/omr.paginasCapturables.test.ts` | Prueba focal: cierre bloqueado con página esperada ausente; cobertura general de ingesta existente |
| REQ-007 | `apps/backend/tests/omr.jobs.policy.test.ts`, `apps/backend/tests/omr.job-finalization.policy.test.ts`, `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | La conversión unitaria acepta solo página vacía con identidad/QR verificados y la deja no calificable; 4 controles negativos conservan revisión. La ruta API finaliza una proyección sintética verificada de un job de 2 páginas/1 reactivo sin crear nota. Página faltante sigue bloqueando. La lectura QR raster real fue intermitente y quedó en revisión cuando no leyó el QR; este caso no pretende validar ese lector. Evidencia sintética; no sustituye gold/blind real |
| REQ-008 | `apps/backend/tests/omr.job-finalization.policy.test.ts`, `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | La integración rechazó resolución incompleta con 422 y confirmó que no mutó el job; la política cubre mapa y respuestas. Falta ampliar a toda variante real de mapa |
| REQ-009 | `apps/backend/tests/omr.respuestaRevision.test.ts`, `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | Parcial; revisar estados expuestos en GUI y exportación en siguiente corte |

## Límites y no objetivos de este corte

- No se modifica el comportamiento de scoring ni se relajan umbrales.
- No se escriben calificaciones, se publican notas o se envían datos a
  Classroom en las pruebas de este corte.
- No se declara exactitud de producción a partir de mocks o capturas sintéticas.
- El fixture del cierre inyecta estado analítico verificado después de crear el job para aislar la política de cierre del lector QR; la extracción de QR debe validarse por su suite/corpus específico. Una captura sin QR leído permanece en revisión y no se convierte en página aceptada.
- La matriz registra un corte incremental; los requisitos no verificados siguen
  bloqueados y no autorizan habilitar el gate global.

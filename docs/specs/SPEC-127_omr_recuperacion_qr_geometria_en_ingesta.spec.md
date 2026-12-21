---
id: SPEC-127
titulo: Recuperación geométrica de identidad QR en ingesta OMR
version: 1.4.0
fecha: 2026-12-19
autor: EvaluaPro Team
modulo: modulo_escaneo_omr
estado: approved
---

## Contexto

Un QR puede conservar la geometría conocida del examen aunque el lector QR no
decodifique el payload completo por zonas borradas, desgaste o deformación local.
Cada examen ya persiste la página esperada, la geometría QR, el nivel de corrección
y el manifiesto firmado. La recuperación por patrón debe apoyarse en esos datos,
devolver solo una identidad registrada inequívoca y abstenerse ante daño excesivo.

## Requisitos Funcionales

- **REQ-001 — Reconstrucción por candidatos registrados:** cuando los decodificadores
  habituales no recuperen un QR, la reserva rectificada puede cotejarse contra los
  payloads exactos registrados para el examen/lote. No se inventan folios, páginas,
  variantes ni claves.
- **REQ-002 — Borrados y deformación:** usar geometría de página y matriz/tamaño/nivel
  persistidos. Tratar contraste insuficiente y regiones planas compatibles con una
  zona tapada como borrados. Aceptar solo hasta 45 % de módulos borrados, 1.5 % de
  errores entre módulos observables y un margen de al menos 0.12 respecto al segundo
  candidato.
- **REQ-003 — Abstención segura:** si no hay geometría/matriz válida, los candidatos
  exceden 1200, la evidencia observable es insuficiente, el daño supera el límite,
  la matriz no coincide o dos candidatos quedan próximos, no se devuelve un payload.
- **REQ-004 — Identidad separada de calificación:** recuperar el QR solo determina
  identidad geométrica. La clasificación vuelve a exigir coincidencia exacta con el
  snapshot del manifiesto firmado; la calificación conserva sus verificaciones de
  propietario, lote, clave, variante, cobertura y revisión OMR.
- **REQ-005 — Compatibilidad e integridad:** los QR compactos nuevos contienen solo
  folio/página/versión, omiten HMAC y requieren cotejo exacto con la página del
  manifiesto firmado local antes de resolver clave/variante o calificar. Los QR
  autocontenidos legados mantienen HMAC y lectura compatible. Un payload recuperado
  no evita validar una firma histórica inválida ni el manifiesto.
- **REQ-006 — Integración aislada:** las pruebas de ingesta y calificación crean su
  SQLite exclusivamente en un directorio temporal propio y pasan al CLI de Prisma el
  `prisma.config.mjs` del backend para que `db push` use la URL temporal. El helper no
  puede recurrir a la base local de la aplicación.
- **REQ-007 — Orientación QR y fusión de pases:** un QR decodificado con geometría
  utilizable o un patrón QR esperado inequívoco puede determinar la orientación aunque
  falte el fiducial direccional opcional. La fusión de pases conserva esa evidencia;
  si dos orientaciones determinadas se contradicen, el sistema se abstiene.
- **REQ-008 — Rescate por matriz del detector:** si la decodificación normal y la
  comparación geométrica estricta fallan, el detector QR puede rectificar el símbolo de
  una región focalizada y comparar su matriz con payloads exactos registrados. Solo
  acepta dimensión idéntica, error de módulos ≤15 % y margen ≥0.12 frente al segundo
  candidato; limita el conjunto a 1200 payloads. Devuelve el texto registrado exacto,
  nunca un payload inferido. Esta vía solo determina identidad y no aporta coordenadas
  para leer respuestas.

## Criterios de Aceptación

1. Un QR con un bloque blanco que impide la decodificación habitual se recupera desde
   su geometría/candidato registrado cuando supera los umbrales de REQ-002.
2. Una deformación local suave de la captura no cambia folio/página ni geometría OMR.
3. Daño por encima del umbral, coincidencia ambigua o QR ajeno al conjunto esperado
   devuelve abstención y mantiene la página en revisión.
4. La recuperación no altera ni rota la imagen utilizada para leer respuestas.
5. Las pruebas de matrices QR cubren nuevos QR sin HMAC, formato autocontenido HMAC
   legado y coincidencia exacta con manifiesto.
6. Las pruebas de integración pueden inicializar el SQLite temporal con Prisma 7 y no
   consultan ni modifican la base local de la aplicación.
7. Un QR exacto orienta la hoja cuando falta el fiducial direccional; la fusión del
   segundo pase conserva esa decisión y mantiene abstención ante orientaciones
   contradictorias.
8. Un QR parcialmente dañado o deformado puede recuperarse mediante la matriz
   rectificada por ZXing cuando el candidato registrado supera los umbrales de REQ-008;
   candidato ambiguo, dimensión distinta, daño mayor o conjunto excesivo se abstienen.
9. La recuperación matricial conserva la imagen original y no cambia la geometría usada
   por OMR ni evita la validación exacta del manifiesto/HMAC legado.
10. Resolver manualmente la identidad de una página vuelve a analizar y conserva la
    evidencia OMR diagnóstica (`analysisEvidence`) para revisión; la página permanece
    `needs_review`, con revisión manual requerida y sin habilitar calificación automática.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | QR parcialmente borrado/deformado reconstruido contra geometría y payload esperado | `apps/backend/tests/omr.geometry.reference.test.ts` | Prueba focal aprobada |
| REQ-003 | Abstención cuando el daño supera el umbral o dos candidatos QR quedan demasiado próximos | `apps/backend/tests/omr.geometry.reference.test.ts` | Daño excesivo y candidatos próximos aprobados; la matriz de un candidato único se recupera en el mismo caso comparativo |
| REQ-004, REQ-005 | QR nuevo mínimo sin HMAC, cotejo exacto con manifiesto firmado y compatibilidad con QR histórico autocontenido HMAC | `apps/backend/tests/qr.examen.test.ts`, `apps/backend/tests/calificacion.omr.payload.test.ts` | Pruebas focales unitarias e integración aprobadas (20/20 en `qr.examen`, `calificacion.omr.payload` y `qrEscaneoOmr`). |
| REQ-006 | `db push` del helper usa configuración del backend y URL SQLite temporal aislada | `apps/backend/tests/utils/sqliteTestDatabase.ts`, `apps/backend/tests/integracion/qrEscaneoOmr.test.ts` | Aprobado; las suites levantan SQLite temporal con Prisma 7 |
| REQ-007 | QR suple fiducial direccional ausente; la fusión conserva orientación y rechaza contradicciones | `apps/backend/tests/omr.geometry.reference.test.ts`, `apps/backend/tests/omr.consenso.robusto.test.ts` | Pruebas focales aprobadas; página real repetida en modo análisis sin escribir calificaciones |
| REQ-008 | Detector rectifica QR deformado; cotejo exacto de candidatos, límites de error, margen y abstención, también desde la captura fuente | `apps/backend/tests/omr.qr.matrix-rescue.test.ts`; replay local de solo lectura del lote | Fallback de captura fuente 1/1; 34/34 geométricas y 3/3 páginas reales con QR exacto; 51 candidatos de 52 referencias decodificables; CI pendiente |
| REQ-009 | Resolución manual conserva evidencia diagnóstica sin abrir la calificación automática | `apps/backend/tests/integracion/omrJobsWorkflow.test.ts` | Integración focal 1/1; GET posterior confirma persistencia y mantiene `needs_review`/no auto-calificable |

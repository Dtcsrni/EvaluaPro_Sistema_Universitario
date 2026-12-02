---
id: SPEC-154
titulo: Importación completa y persistente de Classroom
version: 1.0.1
fecha: 2026-12-02
autor: Codex
modulo: modulo_integraciones_classroom
estado: approved
---

## Contexto

La integración docente necesita consultar e importar de forma consistente actividades,
calificaciones asignadas, descripciones, materiales y publicaciones del muro de Google
Classroom. Las actividades deben poder mapearse a cualquiera de los tres cortes; el
corte 3 representa el bloque Global de la lista vigente, con la actividad Integradora
como evaluación continua y el examen global en su componente separado. La conexión
debe usar acceso offline renovable y solicitar consentimiento humano solo al vincular
la cuenta o al habilitar por primera vez un alcance nuevo.

## Requisitos Funcionales

- **REQ-001:** Consultar cursos, temas y todas las páginas de actividades; mostrar al
  usuario si alguna consulta fue parcial y bloquear una sincronización que dependa de
  una lista incompleta.
- **REQ-002:** Importar únicamente `assignedGrade`, normalizarlo contra `maxPoints`,
  preservar la distinción entre calificada, pendiente, sin calificación y faltante
  confirmado; nunca inferir cero desde un borrador.
- **REQ-003:** Persistir el corte y destino de cada actividad y hacer que la proyección
  académica y el XLSX reconozcan los cortes 1, 2 y 3. Para el corte 3/Global, la
  actividad Integradora aporta a evaluación continua; el examen global conserva su
  campo separado.
- **REQ-004:** Conservar descripción, tema, fechas, puntaje máximo y metadatos de
  materiales. Leer texto adjunto solo de documentos Google Docs accesibles; los demás
  adjuntos se presentan mediante enlace seguro y tipo, sin afirmar que su texto se
  extrajo.
- **REQ-005:** Consultar y mostrar anuncios publicados del muro de Classroom, con
  paginación completa, texto y enlaces/materiales permitidos; no crear ni modificar
  publicaciones.
- **REQ-006:** Obtener el detalle de una actividad por su ID, sin volver a descargar
  toda la lista del curso para abrir una sola ficha.
- **REQ-007:** Mantener OAuth de lectura con `access_type=offline`, refresh token cifrado
  y deduplicación de renovaciones concurrentes. Solicitar en una autorización el
  conjunto completo de scopes de lectura del cliente Desktop y no enviar
  `include_granted_scopes`, porque Google no admite autorización incremental para apps
  instaladas. No forzar `prompt=consent` cuando existe un refresh token activo reutilizable
  de la misma identidad; solicitar consentimiento al vincular o renovar explícitamente
  el grant completo.
- **REQ-008:** Usar alcances de solo lectura para anuncios y Google Docs. Si Google no
  devuelve un alcance necesario, deshabilitar solo esa capacidad y explicar el permiso
  faltante sin invalidar las demás funciones Classroom.
- **REQ-009:** Mantener el flujo preview→confirmación docente→importación idempotente y
  releer evidencias después de persistir; nunca cambiar notas en Classroom.

## Criterios de Aceptación

- Los cursos y recursos paginados se marcan completos/incompletos y el UI nunca presenta
  un resultado parcial como padrón completo.
- Las notas verificadas usan `assignedGrade / maxPoints * 10`; pendientes y borradores
  permanecen sin nota; los faltantes solo cuentan como cero con confirmación explícita.
- Las asignaciones para cortes 1, 2 y Global (corte 3) conservan destino y escala en la
  proyección, lista y resumen Classroom.
- El detalle de la actividad incluye descripción, tema y materiales; el contenido de
  Google Docs soportado se extrae en lectura y el resto declara su límite.
- El muro carga anuncios por páginas y los enlaces se restringen a HTTPS/hosts permitidos.
- La apertura de detalle no vuelve a cargar la colección entera de actividades.
- Las pruebas demuestran renovación offline, ausencia de `include_granted_scopes`,
  `prompt=consent` solo para vínculo sin refresh token reutilizable, uso del conjunto
  completo de alcances solicitados y error claro si Google no concedió un alcance.
- No se escribe ni publica información en Google Classroom.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-006 | Actividades completas/errores parciales y detalle por ID | `apps/backend/tests/servicioConsultaActividadesClassroom.test.ts`; `apps/backend/tests/integracion/classroom.v2.test.ts` | Pruebas focales aprobadas con loopback habilitado; backend completo llegó al lote 76/76 sin fallos de test observados, pero el wrapper no entregó código final |
| REQ-002, REQ-003, REQ-009 | Normalización de notas, cortes y persistencia idempotente | `apps/backend/tests/servicioClassroomGoogle.test.ts`; `apps/backend/tests/listaAcademicaResumen.test.ts`; `apps/backend/tests/listaFisicaParcial2.test.ts`; `apps/backend/tests/integracion/classroom.v2.test.ts` | Pruebas focales aprobadas; integración simulada aprobada. No se ejecutó E2E con cuenta Classroom real |
| REQ-004 | Descripción y lectura segura de materiales Google Docs | `apps/backend/tests/classroomContenidoYMuro.test.ts`; `apps/backend/tests/servicioConsultaActividadesClassroom.test.ts` | Aprobado en pruebas focalizadas |
| REQ-005 | Lectura paginada de anuncios del muro | `apps/backend/tests/classroomContenidoYMuro.test.ts`; `apps/frontend/tests/centroClassroom.test.tsx` | Aprobado en pruebas focalizadas |
| REQ-007, REQ-008 | OAuth Desktop offline sin autorización incremental y permisos de lectura | `apps/backend/tests/servicioClassroomGoogle.test.ts`; `apps/backend/tests/classroomContenidoYMuro.test.ts` | Pruebas focales OAuth/alcances aprobadas; no se conectó una cuenta Google real |

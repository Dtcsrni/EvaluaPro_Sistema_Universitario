---
id: SPEC-101
titulo: Exponer temas de Google Classroom por actividad en EvaluaPro
version: 1.1.0
fecha: 2026-10-23
autor: Codex
modulo: modulo_integraciones_classroom
estado: approved
---

## Contexto

EvaluaPro consulta actividades de Google Classroom y permite asignarlas a un parcial,
pero su vista omite el tema (Topic) que Classroom ya asocia a cada actividad. Esto impide
identificar desde EvaluaPro las actividades bajo el tema "Segundo parcial" sin abrir
Classroom o inferirlo por el título. La aplicación debe mostrar la categoría de origen y
facilitar la localización de las actividades del segundo parcial.

La lectura de nombres de temas requiere el scope OAuth de solo lectura
`https://www.googleapis.com/auth/classroom.topics.readonly`. La lectura de adjuntos
seleccionados por una actividad requiere `https://www.googleapis.com/auth/drive.readonly`;
este scope da a Google permiso de lectura amplio sobre Drive. La aplicación solo consulta
IDs de archivos que Classroom incluye en la actividad solicitada y no persiste su contenido.
No se solicitan permisos para crear, editar o borrar recursos de
Classroom o Drive. La conexión existente puede requerir reconexión para otorgar los scopes.

## Requisitos Funcionales

- REQ-001: El endpoint de lectura de actividades devuelve, por cada actividad,
  `topicId` y `topicName` obtenidos de Google Classroom. Si no tiene tema, ambos campos
  quedan ausentes o `null`; si Classroom devuelve un ID no resoluble, se conserva el ID y
  el nombre queda ausente. No inferir el tema desde el título o la descripción.
- REQ-002: El backend obtiene las definiciones de temas para el mismo curso mediante la
  API de lectura de Classroom y relaciona cada `topicId` con su nombre. La lectura sigue
  siendo por curso y conserva el manejo existente de errores y permisos.
- REQ-003: La UI docente muestra el tema de Classroom junto al título de cada actividad,
  incluyendo un estado explícito para actividades sin tema.
- REQ-004: La búsqueda de actividades permite encontrar una actividad por título o por
  nombre del tema. No cambia ni asigna el campo independiente "Parcial destino".
- REQ-005: Las modificaciones no cambian notas, entregas, mapeos de parcial, ni crean o
  modifican actividades o temas en Google Classroom.
- REQ-006: Los clientes OAuth nuevos solicitan únicamente el scope adicional de lectura
  de temas y el scope Drive readonly requerido para obtener adjuntos vinculados.
- REQ-007: La respuesta de actividades incluye descripción y materiales enlazados de
  Classroom. La UI permite buscar por título o tema, y muestra la descripción y materiales
  sin cambiar el parcial destino.
- REQ-008: La UI permite solicitar bajo demanda la extracción de texto de hasta 3 adjuntos
  Drive por actividad; cada archivo se limita a 5 MiB y 50 000 caracteres. Se verifican
  permisos de descarga de Google y tipos de archivo compatibles; los errores se presentan
  por adjunto y no detienen la lectura de los demás. La operación es de solo lectura y no
  persiste contenido.
- REQ-009: La pantalla docente visible de Google Classroom expone un visor de solo lectura
  para elegir periodo local y curso, consultar actividades por tema y solicitar el texto
  de sus adjuntos. El visor usa únicamente GET y no modifica mapeos, entregas ni notas.

## Criterios de Aceptación

- Una actividad asociada al tema "Segundo parcial" muestra exactamente ese nombre en
  EvaluaPro y puede localizarse buscando "Segundo parcial".
- Una actividad sin `topicId` se muestra como "Sin tema de Classroom" y sigue visible.
- Un `topicId` que Classroom no devuelve conserva el identificador sin inventar un nombre.
- Los tests prueban la asociación ID-nombre, el tema faltante, la búsqueda por tema y que
  los cambios del formulario "Parcial destino" siguen siendo independientes.
- La autorización Google solicita solo lectura de temas y Drive, sin scopes de escritura.
- La extracción limita cantidad y tamaño de adjuntos y rechaza archivos no descargables.
- El visor está montado en la sección docente visible y su prueba confirma las rutas de
  solo lectura para cursos, actividades y contenido.
- El visor aparece en la ruta docente activa, requiere permiso de consulta, permite elegir
  periodo y curso, y no invoca operaciones de escritura al consultar actividades o adjuntos.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Resolver `topicId` y manejar temas ausentes/no resueltos | `apps/backend/tests/integracion/classroom.v2.test.ts` | Completado |
| REQ-003, REQ-004, REQ-005 | Mostrar tema, buscar por tema y conservar el mapeo independiente | `apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx` | Completado |
| REQ-006 | Solicitar scopes de lectura Classroom Topics y Drive | `apps/backend/tests/servicioClassroomGoogle.test.ts` | Completado |
| REQ-007, REQ-008 | Mostrar descripción/materiales, búsqueda por tema y contenido de adjuntos bajo demanda | `apps/frontend/tests/centroClassroom.behavior.test.tsx` | Completado |
| REQ-003, REQ-004 | Mostrar tema/descripción y buscar por tema al asignar parcial | `apps/frontend/tests/classroomEnCalificaciones.mapeoCortes.test.tsx` | Completado |
| REQ-008 | Aplicar permisos de Drive, límites de archivo y descarga | `apps/backend/tests/servicioClassroomGoogle.test.ts` | Completado |
| REQ-001, REQ-002, REQ-008 | Exponer temas y contenido bajo permiso `classroom:pull` | `apps/backend/tests/integracion/classroom.v2.test.ts` | Completado |
| REQ-009 | Conectar el lector de actividades y adjuntos a la pantalla docente visible mediante consultas de solo lectura | `apps/frontend/tests/visorActividadesClassroom.test.tsx`; validación UI local | Completado; temas reales pendientes de reconsentimiento OAuth |

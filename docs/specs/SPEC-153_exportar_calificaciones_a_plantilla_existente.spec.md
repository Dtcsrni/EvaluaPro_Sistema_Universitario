---
id: SPEC-153
titulo: Exportar calificaciones a plantilla XLSX existente desde EvaluaPro
version: 1.1.1
fecha: 2026-11-30
autor: Codex
modulo: modulo_analiticas
estado: implemented
---

## Contexto

La vista `Calificaciones > Reportes y exportación` permite descargar CSV/XLSX/HTML,
pero el XLSX se genera desde una plantilla interna fija. No ofrece cargar la lista
oficial del curso ni completar una copia de ese libro. Por ello no garantiza conservar
las hojas, fórmulas y formato de la lista que el docente ya utiliza.

La operación debe poder completarse manualmente desde EvaluaPro y conservar el libro
seleccionado como plantilla. EvaluaPro sigue siendo la fuente de las calificaciones;
el archivo fuente no se modifica ni se guarda en la base de datos.

## Requisitos Funcionales

- **REQ-001:** Agregar en `Calificaciones > Reportes y exportación` una acción para
  seleccionar una plantilla `.xlsx` y generar una copia completada desde la interfaz.
- **REQ-002:** Leer las calificaciones del periodo seleccionado usando los mismos
  servicios y datos canónicos persistidos que usa el reporte XLSX actual; no aceptar
  borradores ni valores de calificación enviados desde el cliente, duplicar cálculos,
  ni escribir en la base de datos durante la exportación.
- **REQ-003:** Relacionar filas únicamente por matrícula exacta. No usar nombre,
  posición ni semejanza. Detener la exportación si hay matrículas duplicadas,
  filas ambiguas o una estructura no reconocida.
- **REQ-004:** Detectar la estructura común de las listas académicas aunque cambien
  materia, periodo, nombres y matrícula del alumnado; presentar una vista previa de
  filas/campos actualizados y sin dato antes de descargar.
- **REQ-005:** Modificar solamente celdas de entrada de calificación reconocidas;
  conservar fórmulas, campos, estilos, hojas, tablas, merges y demás contenido de la
  plantilla. Nunca escribir sobre una celda con fórmula.
- **REQ-006:** No sustituir valores existentes por vacíos si EvaluaPro no tiene un dato
  para ese campo. Mostrar en la vista previa los campos sin dato y dejarlos sin cambio.
- **REQ-007:** Descargar un archivo nuevo con nombre identificable del periodo, sin
  sobrescribir ni alterar la plantilla seleccionada.
- **REQ-008:** Validar antes de habilitar descarga que fórmulas, campos/hojas y estilos
  estructurales se conservan; si la biblioteca XLSX no puede preservar alguna
  estructura detectada, detenerse con un error claro y mantener el original intacto.
- **REQ-009:** Proteger la función con el permiso de lectura de analíticas/calificaciones
  ya requerido para el reporte actual y mantener la generación en sesión docente.
- **REQ-010:** Para calificaciones derivadas de exámenes, completar el flujo en orden:
  revisar cada respuesta y reactivo contra la clave y variante exactas; resolver cualquier
  discrepancia; guardar la calificación validada en la base de datos de EvaluaPro; leerla
  nuevamente y conciliarla por examen/alumno; después exportar desde la proyección
  persistida. No exportar valores temporales ni notas con validación pendiente.
- **REQ-011:** Los endpoints de vista previa y descarga validan estrictamente `periodoId`
  y aceptan solo un archivo multipart `archivo`, obligatorio, no vacío, `.xlsx` y de hasta
  8 MiB. Rechazan campos multipart adicionales y libros XLSX inválidos antes de generar
  la salida. Los nodos XML de texto deben tener una jerarquía compatible; no se eliminan
  etiquetas anidadas para reinterpretar su contenido como dato.
- **REQ-012:** La política `routes-check` acepta un middleware nombrado de validación
  multipart solo si valida explícitamente la presencia y límites del archivo, y las
  pruebas cubren sus rutas y la validación de libro XLSX; no se exenta la ruta de su
  contrato de entrada estricto.

## Criterios de Aceptación

- El recorrido completo (selección, vista previa, descarga y mensajes de error) se
  realiza en la GUI de EvaluaPro; no requiere comandos ni edición externa.
- La matrícula es la única clave de asociación y errores de identidad bloquean la salida.
- Una plantilla de prueba con estilos, fórmulas, tablas, celdas combinadas y más de una
  hoja conserva esas estructuras tras completar valores.
- Ninguna fórmula cambia y ninguna celda con fórmula recibe un valor de calificación.
- Las calificaciones presentes en EvaluaPro aparecen en las celdas correspondientes;
  los datos ausentes quedan intactos y son visibles en el resumen previo.
- El archivo plantilla original conserva su hash; se entrega una copia XLSX que abre sin
  reparación en Excel.
- El lector rechaza markup XML anidado inválido en nodos de texto, conserva entidades
  válidas como datos literales y no expone el contenido del libro en el preview.
- La interfaz explica el orden revisión→guardado verificado en EvaluaPro→exportación; la
  exportación consume datos persistidos y no acepta calificaciones suministradas por el
  navegador.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-004, REQ-007 | Flujo GUI de selección, vista previa y descarga | `apps/frontend/tests/seccionCalificaciones.manualSelector.test.tsx` | Implementado; test focal aprobado |
| REQ-002, REQ-003, REQ-005, REQ-006, REQ-008 | Completar plantilla sin cambiar identidad, fórmulas o estructura | `apps/backend/tests/analiticas.xlsx.plantilla.test.ts` | Implementado; 10/10 tests focales, incluye markup anidado, entidades XML y CDATA |
| REQ-009 | Acceso con permisos de la sección de reportes | `apps/frontend/tests/seccionCalificaciones.manualSelector.test.tsx`; `scripts/api/check-openapi-contract.mjs` | Implementado con `analiticas:leer`; contrato OpenAPI aprobado |
| REQ-010 | Orden de validación del examen, persistencia/read-back y exportación de datos guardados | `apps/frontend/tests/seccionCalificaciones.manualSelector.test.tsx`; `apps/backend/tests/analiticas.xlsx.plantilla.test.ts`; `apps/backend/src/modulos/modulo_analiticas/controladorAnaliticas.ts` | Fuente canónica en BD verificada en controlador; mensaje de secuencia cubierto por prueba |
| REQ-011 | Contrato estricto de carga XLSX: requerido, no vacío, extensión, límite y estructura del libro | `apps/backend/tests/analiticas.xlsx.plantilla.test.ts` | 10/10; rechaza markup inválido en nodos o ancestros y conserva entidades/CDATA válidos como texto |
| REQ-012 | Reconocimiento de validación multipart estricta por routes-check y uso en ambos endpoints | `scripts/tests/routes-check.contract.test.mjs` | 2/2; `npm run docs:check` exit 0 |

## Alcance aprobado

- Aceptar cualquier lista del curso que conserve la misma estructura de Ingeniería en
  Software; los nombres de materia/periodo y las filas de alumnos pueden variar.
- No ofrecer un mapeo genérico para libros con estructura distinta.
- Preservar la fidelidad visual y las fórmulas/estructura; el contenedor ZIP XLSX puede
  reserializarse, así que no se promete identidad binaria del archivo final.

### Lectura segura del texto XML (2026-11-30)

- Hallazgo CodeQL: la expresión quitaba etiquetas del texto XLSX y luego decodificaba
  entidades, por lo que XML anidado como `<script>` podía reinterpretarse como el texto
  `alert(1)` en una matrícula. No se encontró un sink HTML directo; aun así, el parser
  aceptaba markup inválido y alteraba la clave de asociación.
- Cambio: el lector comprueba la estructura y jerarquía XML, rechaza tags no compatibles
  dentro o alrededor de `<t>` y procesa entidades/CDATA válidos como texto, sin un filtro
  de etiquetas incompleto. El preview continúa devolviendo solo conteos.
- TDD: las regresiones de tag dentro del texto y tag envolviendo `<t>` fallaron en rojo
  porque el libro se aceptaba; el control de entidades y CDATA conserva su comportamiento.
  Después de corregir, pasan los 10 casos. Lint/typecheck del
  backend, `docs:check`, `sdd:audit --strict`, `ci:policy:audit` y `git diff --check` PASS.

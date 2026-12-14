---
id: SPEC-183
titulo: Reducción de solicitudes API redundantes
version: 1.0.9
fecha: 2026-12-12
autor: Codex
modulo: frontend_api_local
estado: approved
---

## Contexto y línea base

En la ventana observada en Tezkatli (`2026-12-12 08:17:03–08:18:03 UTC`) se registraron 23 GET: diez a `/api/version`, diez a `/api/autenticacion/capacidades-integraciones` y tres a salud. Veinte solicitudes repitieron rutas ya consultadas dentro de la ventana. Los logs no identifican pestaña o cliente, así que no demuestran si hubo varias instancias abiertas. No se observó HTTP 429 en esa ventana. El runtime anunció `RateLimit-Limit: 10000`, que ya es el máximo configurado; no se aumentará sin evidencia de rechazos por cuota.

El cliente ya eliminó una consulta duplicada de capacidades y amplió varios intervalos. Esta versión cierra la brecha restante: sondeos automáticos sin reintento, coalescencia por política efectiva y límites mínimos de un minuto para actividad de progreso y eventos de reconexión/visibilidad.

## Requisitos Funcionales

- REQ-001: GET idénticos concurrentes de clientes del mismo documento y con la misma URL, identidad, cabeceras, timeout y política de reintento comparten una petición. GET secuenciales o con políticas distintas no se deduplican.
- REQ-002: GET ordinarios reintentan como máximo una vez ante fallos transitorios 502/503/504. Los sondeos periódicos pueden fijar cero reintentos. Un 429 nunca se reintenta automáticamente. POST/PUT/DELETE y renovación POST no se reintentan automáticamente.
- REQ-003: `AppDocente` consulta capacidades una vez al cargar. Eventos `online` concurrentes comparten la solicitud y las consultas automáticas subsiguientes se limitan a una cada 60 segundos. La acción explícita de reconexión es inmediata.
- REQ-004: `RuntimeBuildGuard` consulta inicialmente y luego cada cinco minutos con la página visible. Eventos automáticos de visibilidad o conexión se limitan a una consulta cada 60 segundos; el botón manual sigue inmediato.
- REQ-005: El detector de actualización de recursos web se ejecuta cada cinco minutos con la página visible y limita comprobaciones de visibilidad a una por minuto.
- REQ-006: `App` no duplica la lectura de capacidades; comparte el Client ID que carga `AppDocente` con el proveedor OAuth.
- REQ-007: El sondeo de progreso hace como máximo una consulta automática por minuto y por lote activo, se pausa con la pestaña oculta y no se solapa. Al completar el POST se conserva una lectura final de reconciliación como operación aparte.
- REQ-008: El historial de sincronización se refresca como máximo una vez por minuto, aun si la configuración solicita menos, se pausa en segundo plano, no se solapa y no reintenta automáticamente.
- REQ-009: Fallos de conectividad concurrentes o consecutivos del mismo tipo se consolidan en un solo aviso por ventana de 60 segundos, aunque fallen varios sondeos de fondo o el mismo evento sea recibido por más de un `ToastProvider` del documento.
- REQ-010: El perfil docente se refresca como máximo cada 15 minutos, solo con página visible, y comparte la lectura en vuelo entre los eventos de visibilidad y el temporizador.
- REQ-011: Un fallo de transporte o timeout no repite automáticamente la misma petición; el cliente conserva reintentos acotados solo cuando recibió HTTP 502, 503 o 504. Los 429 y las escrituras no se reintentan.
- REQ-012: Los avisos globales con el mismo ID no se muestran simultáneamente en proveedores de notificaciones duplicados del mismo documento; el proveedor dueño puede actualizar su aviso existente normalmente.
- REQ-013: El estado de una ingesta OMR en curso se consulta con espera creciente de 5, 10 y hasta 15 segundos; tras alcanzar 15 segundos, no se exceden cuatro GET por minuto y job. Se conserva la consulta inicial y la lectura que detecta el estado terminal.
- REQ-014: El catálogo docente puede solicitar materias activas y archivadas juntas con `GET /periodos?activo=todos`; los filtros existentes y el valor predeterminado (solo activas) conservan su comportamiento.
- REQ-015: El control de autoactualización del historial anuncia exactamente la cadencia efectiva; con el mínimo actual muestra `1 min`, derivado de la misma constante que usa el sondeo. El refresco manual permanece inmediato.

## Criterios de Aceptación

- CA-001: Dos GET equivalentes concurrentes, incluso desde distintas instancias del cliente dentro del mismo documento, producen una sola llamada de red; una consulta posterior al terminar produce una nueva llamada.
- CA-002: GET con políticas distintas no comparten respuesta; un sondeo con `retry: { intentos: 0 }` hace exactamente una llamada incluso con error de red.
- CA-003: 429 produce una sola llamada; escrituras y renovación de sesión no se repiten automáticamente.
- CA-004: Pruebas focales confirman una sola carga inicial de capacidades, eventos `online` repetidos con máximo dos consultas por minuto contando la inicial y reintento manual inmediato.
- CA-005: Build y actualización de recursos usan el intervalo de cinco minutos y no generan otra llamada automática de reconexión/visibilidad antes de un minuto.
- CA-006: Progreso de generación, historial y perfil respetan sus límites, pausa en segundo plano y evitan solapamientos.
- CA-007: Avisos de red repetidos dentro de 60 segundos no crean notificaciones superpuestas; pasado ese plazo, un nuevo fallo puede volver a mostrarse.
- CA-008: No se cambia ni amplía la cuota del servidor. La medición posterior a instalar la candidata debe comparar la misma ventana, endpoints y condiciones; todavía no hay medición de runtime posterior.
- CA-009: Ante una excepción de red o timeout, una consulta GET produce una única llamada de red y devuelve error; una respuesta HTTP 503 todavía admite el único reintento configurado y 429 produce uno solo.
- CA-010: Dos `ToastProvider` montados en árboles distintos reciben un aviso `api-unreachable` sin crear más de una notificación ni duplicar la acción de reconexión; las actualizaciones del proveedor que lo presentó siguen reemplazando ese aviso.
- CA-011: Las rutas de creación y reintento de ingesta OMR esperan 5, 10 y luego 15 segundos entre GET de estado, continúan actualizando el estado visible y terminan al observar el estado terminal; no ejecutan GET redundantes durante la espera.
- CA-012: Al cargar o refrescar recursos académicos, la GUI realiza una sola consulta al catálogo de periodos y particiona correctamente activos/archivados; la API devuelve ambos estados solo para `activo=todos`, mantiene compatibilidad con consultas previas y limita resultados al docente autenticado.
- CA-013: La pantalla muestra `Auto-actualizar (1 min)` cuando el sondeo es de 60 segundos y no muestra el valor obsoleto `45s`; la prueba verifica la etiqueta accesible y el intervalo que aplica el hook.

## Alcance y límite de medición

Los límites automáticos aplican por pestaña/cliente local; abrir varias pestañas puede multiplicar sondeos. La línea base no permite atribuir las 23 solicitudes a una sola pestaña. Tras actualizar el runtime se debe volver a medir una ventana de 60 segundos; el resultado no se inferirá desde pruebas unitarias.

## Matriz de Trazabilidad

| Requisito | Prueba |
|---|---|
| REQ-001 / CA-001–002 | `apps/frontend/tests/clienteComun.test.ts` |
| REQ-002 / CA-002–003 | `apps/frontend/tests/clienteComun.test.ts`, `apps/frontend/tests/clienteApi.test.tsx` |
| REQ-003 / REQ-006 / CA-004 | `apps/frontend/tests/app.selector.test.tsx`, `apps/frontend/tests/appDocente.test.tsx` |
| REQ-004 / CA-005 | `apps/frontend/tests/runtimeBuildGuard.test.tsx` |
| REQ-005 / CA-005 | `apps/frontend/tests/app.selector.test.tsx` |
| REQ-007 / CA-006 | `apps/frontend/tests/plantillas.refactor.test.tsx`, E2E local de generación |
| REQ-008 / CA-006 | `apps/frontend/tests/useEstadoSincronizacion.test.tsx` |
| REQ-009 / CA-007 | `apps/frontend/tests/clienteComun.test.ts` |
| REQ-010 / CA-006 | `apps/frontend/tests/useSesionDocente.requests.test.tsx` |
| REQ-011 / CA-009 | `apps/frontend/tests/clienteComun.test.ts` |
| REQ-012 / CA-010 | `apps/frontend/tests/toastProvider.test.tsx` |
| REQ-013 / CA-011 | `apps/frontend/tests/plantillas.hooks.test.tsx`, E2E local OMR |
| REQ-014 / CA-012 | `apps/frontend/tests/recursosAcademicos.hooks.test.tsx`, `apps/backend/tests/integracion/periodosBorradoDuplicados.test.ts`, API contract |
| REQ-015 / CA-013 | `apps/frontend/tests/seccionSincronizacion.test.tsx`, `apps/frontend/tests/useEstadoSincronizacion.test.tsx` |

## Evidencia focal 2026-12-12

- Extensión de CA-001: dos instancias equivalentes del cliente que solicitan el mismo GET concurrentemente comparten la llamada de red, pero un GET posterior vuelve a consultar.
- La identidad de la petición incluye URL, token, credenciales, cabeceras, timeout, silencio, política de reintentos y descriptores de error. Cualquier diferencia conserva ejecución independiente.
- Regresión entre instancias reales: aunque cada instancia cree closures propios para refrescar el token y formatear el error HTTP, dos GET equivalentes comparten una llamada; con fallo de red se entrega un error a ambos consumidores y se emite un solo aviso.
- Esta coalescencia se limita a solicitudes en vuelo; no agrega caché ni cambia cuotas/intervalos de renovación de lease.
- TDD: la regresión entre instancias falló antes del cambio con dos llamadas (`expected 1, got 2`) y pasó después con una llamada compartida; el GET secuencial posterior elevó el conteo a dos. El fallo concurrente también hizo una sola solicitud y emitió un aviso.
- Validación local: suites focales de cliente, capacidades, versión/build, perfil, historial, progreso OMR y notificaciones: 8 archivos / 109 pruebas aprobadas; typecheck frontend, ESLint focal y `sdd:audit` aprobados. Cadencia del Hub/dashboard: 10/10 pruebas aprobadas.

- `plantillas.hooks.test.tsx`: 16/16 pruebas pasan. La regresión focal verifica una sola lectura automática por minuto, pausa de sondeo con la pestaña oculta, reanudación al volver visible y lectura terminal. El comportamiento anterior de 5/10/15 segundos contradecía REQ-007 y se reemplazó.
- En el cambio de cadencia focal: typecheck frontend, lint frontend y `guard:wcag` pasaron; el guard revisó 103 pares de contraste. La prueba se cambió primero y falló con la cadencia previa; pasó tras aplicar el intervalo de 60 segundos.
- E2E sintético aislado `journey-docente-integral.spec.ts` (recorrido docente integral): 1/1 aprobado en 2.7 min tras el cambio. No prueba captura física, Classroom real ni la instalación activa.
- Un handoff previo resume un recorrido Playwright sintético y conteos por ruta (17→4 GET de estado OMR en ventanas comparadas; 220→214 solicitudes totales; `/api/periodos/` 13→7; sin 429). El archivo `results-13060/.last-run.json` citado en ese resumen no está presente en este checkout y tampoco se conservaron los logs fuente; estos números se registran como evidencia histórica referida, no como medición reproducible ni gate independiente.
- Ese recorrido se describió como aislado con DB/portal desechables, sin Classroom; no acredita autocalificación física ni comportamiento del runtime instalado. La lectura final sigue siendo necesaria para conocer el estado terminal.

La línea base de Tezkatli mostró 23 GET en una ventana de 60 s, pero no permite atribuirlos a una sola pestaña. La validación posterior de la versión instalada queda pendiente hasta actualizar el runtime por el proceso estable; por ello, no se afirma todavía una tasa de producción después del cambio.

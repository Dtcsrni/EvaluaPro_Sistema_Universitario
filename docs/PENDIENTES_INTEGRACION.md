# Xadiva Pro · Pendientes de integración

Corte del 14 de diciembre de 2026 · [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [125 lotes de revisión](LOTES_INTEGRACION.md)

[Plan UX/UI por pantalla](PLAN_UX_PANTALLAS.md) · [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md)

**Siguiente paso** — Verificar F01 en modo de solo lectura. Si el equipo no inicia, atender F10 o F09 según el fallo. Con acceso confirmado, comprobar la detección de F11 sin descargar y continuar con F09 y verificar la reversión ante un fallo de salud posterior al reemplazo. En paralelo, P0.1 protege los cambios locales antes de incorporarlos. El PR de limpieza, los respaldos antiguos y el número de archivos de una rama no condicionan estas comprobaciones.

## Prioridad de servicio

1. **Contener riesgos e iniciar (F01).** Si se pierde información, se expone una cuenta o se asigna una nota incorrecta, detener la operación afectada y comprobar la recuperación antes de continuar. Si una actualización impide iniciar, aplicar F09 en modo de recuperación y repetir F01.
2. **Mantener la operación local (F02, F03, F06).** Recuperar documentos emitidos y verificar identidad académica. Con F03 comprobada, habilitar captura manual y exportación aunque F02 esté bloqueada. Tras una interrupción, releer la misma nota por alumno y periodo y descartar duplicados.
3. **Producir exámenes (F04, F05).** El banco puede avanzar con F01. Ante un fallo de emisión, preservar el lote anterior y verificar que reintentar no cambie la clave ni los folios.
4. **Automatizar y publicar (F07, F08).** Habilitar cada vía por separado. Si falla la identidad, dejar el caso en revisión. Si falla la conexión, conservar el registro local y reconciliarlo antes de reenviar. Una incidencia externa no bloquea la captura manual.

### Prioridad crítica transversal · Instalador y actualizador

Atender F10, F11 y F09 junto con el inicio, sin esperar a Classroom ni a la limpieza de ramas. Si el equipo funciona, mantener disponible el trabajo local mientras se revisa el canal. Si no arranca, recuperar primero la instalación y repetir F01. Una falla de firma, integridad o recuperación bloquea la distribución del candidato.

- **F10 · Instalador.** En Windows de prueba verificar instalación limpia, primera apertura, reparación de la misma versión y desinstalación con conservación de datos. Cancelar la elevación y simular bloqueo de archivos. Verificar que se pueda reintentar sin registros MSI duplicados ni pérdida de configuración.
- **F11 · Actualizador automático.** Comprobar al inicio y sin bloquear la interfaz, incluso sin red. Comparar por separado las versiones de la aplicación y del Hub. Probar versión actual, inferior, beta, incompatible y superior estable. Validar posposición, cancelación, descarga interrumpida y reintento. Exigir acción informada para descargar y autorización reforzada para aplicar. Revalidar el origen, manifiesto, hash y editor antes de ejecutar. Rechazar archivos alterados y versiones retiradas. Comprobar que un reinicio pendiente no se informe como éxito definitivo.
- **F09 · Recuperación.** Verificar respaldo antes de aplicar. Inyectar por separado un fallo antes de confirmar el MSI y un fallo de salud después del reemplazo. Verificar la restauración del registro, la asociación de actualización, los archivos, la configuración y los datos. Confirmar disponibilidad tras reiniciar y que se pueda volver a actualizar.

Para distribuir, registrar por separado los tres resultados sobre el mismo candidato identificado por versión y SHA. Las pruebas de contrato complementan el ensayo real en Windows. El ensayo previo de SPEC-176 cubre el fallo antes de confirmar el MSI y no acredita por sí solo F10 ni F11.

### Verificación parcial en Windows · 2026-12-13

- **F01 · SPEC-086 REQ-001, REQ-002 y REQ-011, SPEC-175 REQ-007.** En 1.2.35 coincidieron PID, puerto y raíz del supervisor con el registro de inicio, los tres puertos pertenecían al runtime instalado y SQLite respondió correctamente. La renovación devolvía 500 por un permiso histórico fuera de catálogo. Tras respaldo y corrección autorizada, la sesión conservó diez permisos, permitió consultar periodos y rechazó accesos sin sesión (401) y fuera de alcance (403). La corrección general del backend y la pantalla de Xadiva Pro requieren empaquetado. En el AppHost Release compilado los sondeos sobre dos puertos cerrados pasaron de 4010 a 2011 ms en una comparación local. Falta medir el arranque completo instalado.
- **F10 · SPEC-176.** Reparación elevada del Hub 1.2.35 verificado con Authenticode y manifiesto Ed25519, salida 0. Se conservaron los 19 archivos críticos y la identidad del producto. Faltan instalación limpia, cancelación y desinstalación sobre un entorno de prueba sin datos reales.
- **F11 · SPEC-091 REQ-001 y REQ-009.** Tras el reinicio, la detección automática pasó de unknown a local-ahead-of-official sin ofrecer una degradación. Tanto la aplicación como el Hub indicaron 1.2.35. Sigue pendiente un candidato superior firmado disponible en el repositorio oficial para comprobar descarga y aplicación reales.
- **F09 · SPEC-176.** El candidato de ensayo 1.2.36 retiró el registro anterior y se registró de forma provisional. Tras el fallo intencional anterior al commit, Burn terminó en 30 y la reversión del MSI en 0. Se recuperaron 1.2.35, asociación de actualización, caché, configuración y servicios. Sin diferencias en los recuentos de 83 tablas ni en los hashes de 38 archivos de datos. Pendientes fallo de salud posterior al reemplazo y comprobación conjunta del mismo candidato distribuible.

### Verificación local en Windows · 2026-12-14

- **F01 y F10.** Actualización firmada 1.2.35 a 1.2.36 con salida 0. Un producto MSI, función principal instalada y 19 archivos críticos verificados. Sin diferencias en recuentos de 83 tablas ni hashes de 38 archivos de datos. Xadiva Pro responde con sesión de diez permisos, API lista, SQLite correcto y web HTTP 200. Faltan instalación limpia, cancelación y desinstalación con conservación de datos.
- **F11 y F09.** Aplicación y Hub 1.2.36. La consulta automática devolvió `local-ahead-of-official`. Pendientes descarga de una versión estable superior desde el repositorio oficial y reversión por fallo de salud posterior al reemplazo.

## Orden funcional

Atender primero cualquier riesgo confirmado de pérdida de datos, acceso indebido o calificación incorrecta. Después elegir la primera fila pendiente con sus requisitos disponibles. Si hay empate, comenzar por la brecha más antigua que permita probar un cambio pequeño. La columna de lotes sugiere diferencias que revisar, sin presuponer que deban fusionarse. P0–P3 conservan la clasificación histórica del inventario.

| Orden | Función y condición de entrada | Resultado mínimo comprobable | Contrato | Lotes candidatos | Estado |
| --- | --- | --- | --- | --- | --- |
| F01 | Inicio y permisos · sin prerrequisitos | Confirmar identidad y versión de AppHost, API y SQLite. Obtener permisos efectivos. Una sesión sin permiso debe fallar sin exponer datos ni escribir. | [SPEC-086](specs/SPEC-086_identidad-y-readiness-app-host.spec.md) · [SPEC-175](specs/SPEC-175_api_local_credencial_unica_y_scopes.spec.md) · [SPEC-070](specs/SPEC-070_api_first_automatizacion_docente.spec.md) | INT-fedb7232, INT-3b977c6f | en revisión |
| F10 | Instalador y reparación · Windows de prueba, sin instalación funcional previa obligatoria | Instalar, reparar y retirar sin perder datos. Verificar el arranque y el registro tras reintentar. | [SPEC-084](specs/SPEC-084_transaccion-payload-instalador.spec.md) · [SPEC-119](specs/SPEC-119_installer_hub_inicio_visible_y_deteccion_local.spec.md) · [SPEC-123](specs/SPEC-123_installer_related_bundle_idempotence.spec.md) · [SPEC-176](specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md) | INT-fb8df0f5 | en revisión |
| F11 | Actualizador automático · F01 e instalación compatible | Detectar solo versiones válidas del repositorio oficial. Posponer, descargar con acción explícita, aplicar con autorización y verificar la versión efectiva después del reinicio. | [SPEC-091](specs/SPEC-091_actualizacion_app_y_installer_hub.spec.md) · [SPEC-184](specs/SPEC-184_firma_privada_xadiva_pro.spec.md) · [SPEC-176](specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md) | INT-7f1d023b | en revisión |
| F09 | Actualización y recuperación · candidato de prueba con respaldo y versión previa conocida | Restaurar el estado anterior sin reinstalar dos veces el Hub. Verificar MSI, datos, arranque y próxima detección. | [SPEC-176](specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md) · [SPEC-084](specs/SPEC-084_transaccion-payload-instalador.spec.md) · [SPEC-086](specs/SPEC-086_identidad-y-readiness-app-host.spec.md) · [SPEC-091](specs/SPEC-091_actualizacion_app_y_installer_hub.spec.md) | INT-3b4e03b2 | en revisión |
| F02 | Recuperar un lote existente · F01 y lote de prueba | Archivar desde la interfaz, consultar por API, restaurar y volver a abrir. Conservar identificador, PDF, páginas y estado tras reintento. Comprobar paginación y denegación sin cambios. | [SPEC-070](specs/SPEC-070_api_first_automatizacion_docente.spec.md) · [SPEC-068](specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md) · [SPEC-085](specs/SPEC-085_reintentos-seguros-flujos-api.spec.md) | INT-5a3a04ef | cerrada |
| F03 | Periodo, grupo y alumnado · F01 | Crear o seleccionar un grupo de prueba. Conciliar matrícula e identificador del alumno en lista y asistencia. Rechazar cruces entre periodos y duplicados. | [SPEC-038](specs/SPEC-038_alumnos_roster_management.spec.md) · [SPEC-039](specs/SPEC-039_asistencias_seguimiento.spec.md) · [SPEC-070](specs/SPEC-070_api_first_automatizacion_docente.spec.md) | Validar en main | cerrada |
| F06 | Calificación manual y listas · F03 y evaluación de prueba | Guardar una nota autorizada, releerla tras recargar y comprobar el cálculo y la exportación. Conservar fórmulas y no duplicar revisiones. Debe funcionar sin OMR ni Classroom. | [SPEC-075](specs/SPEC-075_rehidratacion_y_origen_calificacion_manual.spec.md) · [SPEC-098](specs/SPEC-098_trazabilidad_calificaciones_historial_classroom.spec.md) · [SPEC-153](specs/SPEC-153_exportar_calificaciones_a_plantilla_existente.spec.md) | Validar en main | cerrada |
| F04 | Banco y plantilla · F01 | Versionar un reactivo, validar la clave y previsualizar la plantilla. Conservar la versión de exámenes ya emitidos. Una clave inválida debe impedir la emisión. | [SPEC-061](specs/SPEC-061_banco_reactivos_ia_versionado.spec.md) · [SPEC-152](specs/SPEC-152_verificacion-semantica-claves-reactivos.spec.md) · [SPEC-070](specs/SPEC-070_api_first_automatizacion_docente.spec.md) | Validar en main | pendiente |
| F05 | Generación y entrega de PDF · F02, F03 y F04 | Emitir un lote y recuperar el mismo documento tras interrupción. Verificar folios, QR y reserva de engrapado interior en extraordinarios según REQ-005 de SPEC-068. | [SPEC-068](specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md) · [SPEC-073](specs/SPEC-073_examenes_extraordinarios.spec.md) · [SPEC-070](specs/SPEC-070_api_first_automatizacion_docente.spec.md) | INT-5a3a04ef | pendiente |
| F07 | Lectura OMR y revisión · F05 y F06 | Probar un lote completo y otro incompleto. QR ajeno, firma inválida o páginas faltantes deben impedir el cierre automático. Revisar la excepción sin escribir una nota implícita. | [SPEC-182](specs/SPEC-182_catalogo_decisiones_y_cierre_seguro_omr.spec.md) · [SPEC-044](specs/SPEC-044_calificaciones_motor_omr.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md) | INT-09d38ea8, INT-0389f8a2, INT-5c79d9d8 | pendiente |
| F08 | Sincronización y publicación · F06, autorización y destino de prueba | Conciliar identidad y nota antes de publicar. Simular pérdida de conexión y reintento sin duplicados. Comprobar privacidad por alumno y conservar el trabajo local si falla Classroom. | [SPEC-046](specs/SPEC-046_google_classroom_sync.spec.md) · [SPEC-098](specs/SPEC-098_trazabilidad_calificaciones_historial_classroom.spec.md) · [SPEC-047](specs/SPEC-047_portal_alumno_cloud.spec.md) · [SPEC-048](specs/SPEC-048_sincronizacion_offline_cloud.spec.md) | INT-97cbca2f | pendiente |

### Contrato común de cierre

Aplicar [SPEC-070](specs/SPEC-070_api_first_automatizacion_docente.spec.md) REQ-014 y REQ-015 y [SPEC-085](specs/SPEC-085_reintentos-seguros-flujos-api.spec.md) cuando corresponda. Para cada operación, documentar quién puede ejecutarla, el recurso y su identificador, entradas válidas, estado inicial, resultado y error recuperable. La interfaz y la API deben usar las mismas reglas de dominio. En escrituras, comprobar autorización, reintento sin efecto doble, auditoría y lectura posterior desde ambos canales. En operaciones de escritorio sin API equivalente, adjuntar señales de salud y evidencia del proceso. Registrar las excepciones justificadas.

Registrar tres evidencias distintas bajo un encabezado de tercer nivel con el ID de la función. Usar una línea por campo y adjuntar el resultado observado.

- **Habilitada** — completar la tarea de principio a fin con datos de prueba y releer el resultado.
- **Estandarizada** — comprobar el contrato común y un caso de denegación o entrada inválida.
- **Estabilizada** — reproducir una interrupción o fallo controlado en pruebas, recuperar el servicio y repetir la operación. Verificar el estado persistido, la ausencia de pérdidas o duplicados y la prueba de regresión correspondiente.

Para cerrar, escribir los campos como `habilitada: evidencia`, `estandarizada: evidencia` y `estabilizada: evidencia`, más el commit (`SHA: abc1234`), SPEC y REQ. Mantener bloqueada con motivo y siguiente paso si falta una condición. Usar datos de prueba y no publicar ni modificar notas reales.

### F02

SHA: 08989549 · SPEC-070 REQ-030 · 2026-12-14 · [Inventario de recursos](../scripts/api/RESOURCE_LIFECYCLE.md)

habilitada: archivo y restauración desde el historial, consulta por API y descarga del mismo PDF de 28 páginas para 14 alumnos ficticios con idéntica huella SHA-256.

estandarizada: restauración sin sesión rechazada con 401 y PDF archivado con 410. Paginación comprobada en `examenesLotesApi.test.ts` y `plantillasHistorialLotes.archivo.test.tsx`.

estabilizada: `journey-docente-integral.spec.ts` sustituye la respuesta de archivo confirmado por un 503. El reintento desde la interfaz reutiliza la solicitud y la auditoría contiene exactamente un archivo y una restauración.


### F03

SHA: 5073be57 · SPEC-038 REQ-001 y SPEC-039 REQ-004, REQ-007 · 2026-12-14 · Validación local del código, pendiente de distribución.

habilitada: `journey-docente-integral.spec.ts` verificó el mismo identificador y matrícula en el grupo y el pase de lista tras recargar, con dos materias que comparten matrícula.

estandarizada: `alumnosEdicion.test.ts` verificó 409 al duplicar matrícula en alta y edición y 404 al intentar transferir a una materia de otro docente. Se conserva el padrón.

estabilizada: el envío con un alumno de otro periodo devolvió 400 sin registros parciales. La captura válida posterior persistió al reabrir. `asistencia.reglas.test.ts` también verificó rechazo atómico entre grupos.

### F06

Validación parcial sobre el árbol de `main` en `d330bd69`. Pasaron 25 pruebas de backend y 39 de frontend con datos sintéticos. Se comprobó la captura manual versionada, el reintento sin nueva revisión, la lectura del dato guardado y la exportación XLSX por matrícula con conservación de fórmulas, estilos y otras hojas.

El contrato en `listaAcademicaContratos.test.ts` guarda por API, relee desde SQLite y descarga una plantilla sintética. El XLSX conserva el mismo 4,67, el estilo de la celda y la fórmula contigua. Pasaron los 21 casos de integración y plantilla.

E2E en Tezkatli con Edge, SQLite temporal y datos ficticios. Pasó el guardado desde Calificaciones, la recarga y la reapertura del mismo alumno por matrícula. El campo volvió a mostrar 4,67 y el endpoint de descarga escribió 4,67 en la plantilla, conservando la fórmula y el estilo de celda. SPEC-075 y SPEC-153.

SHA: b16c8975 · SPEC-075, SPEC-153 REQ-010 · Tezkatli.

habilitada: Edge guardó la nota ficticia 4,67 y volvió a mostrarla tras recargar y abrir el alumno por matrícula.

estandarizada: el panel exigió revisar la plantilla antes de descargar, mostró una matrícula coincidente y descargó el XLSX con 4,67, fórmula y estilo conservados.

estabilizada: el contrato de API verificó que repetir la solicitud conserva la versión y que la exportación relee el valor persistido. Las pruebas usaron SQLite temporal y datos ficticios.

## Cola de integración y mantenimiento

Las tareas con casilla son independientes del cierre de lotes. Cada cambio de estado debe incluir fecha y evidencia en el registro de cierre.

- [ ] **P0.1 · Proteger el trabajo local** — Clasificar las 91 alertas por nombre y revisar las copias sin rama. Preservar los cambios únicos y documentar el resultado sin datos sensibles. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-168](specs/SPEC-168_no_rechazar_artefactos_locales_no_versionados.spec.md)

- [ ] **P0.2 · Terminar el [PR #364](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/pull/364)** — Comprobar los cuatro controles exigidos para el SHA vigente. En 71c702d2 pasaron CI Checks, CI Installer Windows y Security CodeQL. Confirmar las seis retiradas en main remoto después de la fusión. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-180](specs/SPEC-180_publicacion_estable_por_evidencia.spec.md)

- [ ] **P0.3 · Reconciliar las dos bases** — Al corte, main local 37509777 y remoto c9130eb8 compartían 8d839698, con 60 y 2 commits exclusivos. Actualizar referencias tras #364. Revisar los nueve conflictos de instrucciones, DORA, SPEC-182, cierre OMR, huella y pruebas. Conservar las verificaciones del QR firmado y del cierre incompleto. Validar el resultado antes del PR. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-157](specs/SPEC-157_auditoria_sdd_trazabilidad.spec.md) · [SPEC-182](specs/SPEC-182_catalogo_decisiones_y_cierre_seguro_omr.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md)

- [ ] **P0.4 · Recuperar los cambios sin commit** — Revisar las 39 copias modificadas, incluso las que no coincidan por nombre con los 20 lotes P0. Separar artefactos y cambios funcionales. Registrar un destino comprobado para cada cambio propio. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-168](specs/SPEC-168_no_rechazar_artefactos_locales_no_versionados.spec.md)

- [ ] **P1.1 · Verificar equivalencias** — Para la revisión de firma de F11, contrastar INT-7f1d023b, contrato de firma. Contrastar comportamiento actual y pruebas con el parche. Hay 35 candidatos en total, 31 fuera de P0. Ya están incluidos en los lotes. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-184](specs/SPEC-184_firma_privada_xadiva_pro.spec.md)

- [ ] **P1.2 · Integrar cambios pequeños** — Continuar con los 60 lotes P1 de hasta cinco archivos. Atender primero seguridad, actualización y riesgo de pérdida de datos. Separar dependencias incompatibles. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-176](specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md) · [SPEC-184](specs/SPEC-184_firma_privada_xadiva_pro.spec.md)

- [ ] **P2.1 · Separar por módulo** — Revisar 38 lotes de 6 a 50 archivos. Elegir la spec funcional tras leer el diff y ejecutar los controles del área afectada. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-157](specs/SPEC-157_auditoria_sdd_trazabilidad.spec.md) · [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md)

- [ ] **P3.1 · Dividir lotes extensos** — Separar los siete lotes mayores de 50 archivos en cambios comprobables. Vincular cada parte con su PR y reversión. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-157](specs/SPEC-157_auditoria_sdd_trazabilidad.spec.md)

- [ ] **P4.1 · Retirar referencias redundantes** — Revalidar las 16 ramas locales y 27 remotas alcanzables desde ambas bases, la rama adicional solo integrada localmente y las restantes tras cada PR. Comprobar ocho referencias de seguimiento obsoletas y dos copias ausentes. Terminar con solo main local y remoto, sin cambios únicos pendientes. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md)

- [ ] **M.1 · Liberar la cuarentena local** — Borrado bloqueado por revisión automática. Cotejar primero los 3.435 archivos y 13.110.533.555 bytes. Registrar la variación real de espacio y comprobar API, SQLite, AppHost y versión. Mantener separado de Git. [SPEC-186](specs/SPEC-186_integracion_incremental.spec.md) · [SPEC-176](specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md)

## Cómo continuar

1. Actualizar las referencias y localizar el SHA del lote con `git branch -a --points-at SHA`. Si una rama avanzó, comparar el nuevo extremo con el original. Registrar nuevos lotes aparte.
2. Revisar diferencias con la base común y el contenido actual de main. Identificar la spec funcional y su REQ antes de cambiar código. Si falta, crearla. Consultar el inventario privado de copias, incluidos archivos sin seguimiento.
3. Trabajar un lote a la vez. Pasar de pendiente a en revisión o bloqueado. Para cerrar, añadir una entrada con el identificador en este registro y enlazarla desde la tabla de lotes. Revalidar el SHA remoto antes de retirar cualquier rama.

## Registro de cierre

Usar un encabezado de tercer nivel con el identificador del lote o de la tarea. Indicar fecha, decisión (integrado, equivalente o descartado), SPEC y REQ, justificación, PR o SHA de destino, pruebas con resultado, riesgos y reversión. Para bloqueos, anotar el impedimento y el siguiente paso.

## Alcance del corte

63 ramas locales y 142 remotas, incluidas las dos bases. Las 158 referencias que requieren comparación corresponden a 125 SHA distintos. El inventario privado contiene 48 copias accesibles, 863 modificaciones y 32.361 entradas sin seguimiento. Las 24.614 clasificadas como posibles artefactos requieren revisión. Los recuentos son por copia.

Se conservaron fuera de Git los inventarios detallados, el parche provisional y el registro de pruebas. El parche reproduce el árbol preparado desde 37509777. La fusión se dejó sin aplicar. En la preparación pasaron 23 pruebas del contrato de skills y 37 de los módulos OMR `omr.job-finalization.policy.test.ts` y `omrJobsWorkflow.test.ts` con base temporal gestionada por el entorno de pruebas. Repetir los controles afectados sobre la integración final. El inventario orienta el trabajo y no acredita que las ramas estén integradas.

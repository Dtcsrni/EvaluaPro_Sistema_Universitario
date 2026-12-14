# Xadiva Pro · Plan de experiencia por pantalla

[Prioridades funcionales](PENDIENTES_INTEGRACION.md) · [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md)

**Primera entrega** — UX-01, recuperación del inicio. Siguiente pantalla UX-02, acceso docente. Mantener instalación, actualización y reversión en la misma prioridad crítica. Los cambios administrativos siguen al flujo docente y del alumno. Si hay riesgo de pérdida, acceso indebido o calificación incorrecta, resolverlo antes del cambio visual.

## Método por pantalla

1. Recorrer la tarea con datos ficticios y guardar el estado inicial, pasos, desplazamiento necesario y errores observados. Registrar obstáculos comprobados por separado de las propuestas.
2. Implementar un cambio acotado. Mantener Xadiva Pro, un título, una acción principal, contexto persistente y ayuda secundaria bajo demanda. Reservar color intenso para acciones o avisos importantes y acompañarlo de texto. Conservar accesos, permisos y confirmaciones.
3. Comparar antes y después con iguales datos y tamaño. En web comprobar 390 × 844, 1280 × 720 y 1920 × 1080, temas claro y oscuro, zoom 200 %, teclado y foco visible. En Windows comprobar 900 × 600 y 1280 × 820 a 100 % y 150 % de escala. Probar carga, vacío, error, reintento y éxito donde apliquen. Registrar excepciones justificadas.
4. Aplicar [SPEC-058](specs/SPEC-058_wcag_accesibilidad_guardrail.spec.md) y [SPEC-185](specs/SPEC-185_seleccion_modular_omr.spec.md). Marcar verificada solo con evidencia de resultado y regresión. Adjuntar bajo el ID versión, spec y REQ, entorno, medición, comparación visual anonimizada, prueba negativa y reversión. Un contrato automático no acredita la experiencia visual.

## Materias · escenario de referencia UX-10

En la captura de 1.2.35 aparecen dos accesos al alta, una fila completa de ayuda y varios recuentos antes de la primera materia. Con una materia activa, dos grupos y un aviso de asistencia, medir la posición del primer curso desde la parte superior del área visible.

- En escritorio a 1280 × 720 y zoom normal, mostrar nombre, grupos, cierre y acción de la primera materia sin desplazamiento inicial. Conservar el aviso de asistencia y su acción.
- Usar una sola acción principal «Registrar materia». Desplegar campos únicamente al solicitar el alta. Al cancelar, devolver el foco y conservar el listado. Si hay cambios, proteger el borrador.
- Integrar ayuda y acceso a archivadas en la cabecera. Mostrar cada cifra una vez y diferenciar indicadores de botones. En móvil permitir desplazamiento vertical sin desbordamiento horizontal ni acciones ocultas.

## Cola por función

| ID | Función | Pantalla | Cambio propuesto | Comprobación | Spec | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| UX-01 | F01 | Inicio y recuperación | Sustituir errores técnicos por causa, siguiente acción y referencia de diagnóstico. | Provocar tres fallos de inicio. Verificar foco, reintento único y regreso a la ventana sin duplicados. | [SPEC-086](specs/SPEC-086_identidad-y-readiness-app-host.spec.md) | en revisión |
| UX-02 | F01 | Acceso docente | Priorizar el campo inicial, recuperación y acceso local. Separar Google desactivado de un fallo temporal. | A 390 y 1280 px llegar al acceso sin recorrer la presentación. Reintentar sin perder el correo. | [SPEC-127](specs/SPEC-127_ux_acceso_docente.spec.md) | pendiente |
| UX-03 | F01 | Marco docente y navegación | Reducir cabecera, unificar iconos y mantener sección activa, identidad y contexto visibles. | Recorrer las 13 secciones autorizadas por teclado sin perder el foco ni ocultar Salir. | [SPEC-054](specs/SPEC-054_identidad_visual_frontend_completa.spec.md) | pendiente |
| UX-04 | F01 | Cuenta y permisos | Separar perfil, seguridad y autorizaciones. Mostrar cliente y permisos antes de aprobar. | Cancelar y volver al origen. Comprobar que no se exhiban secretos ni se amplíen permisos. | [SPEC-049](specs/SPEC-049_cuenta_perfil_docente.spec.md) | pendiente |
| UX-05 | F01 | Avisos, ayuda y diálogos | Diferenciar avisos urgentes de ayuda opcional. Evitar que se superpongan al control activo. | Con zoom al 200 % cerrar el aviso y recuperar el foco. Confirmar una acción destructiva solo de forma explícita. | [SPEC-131](specs/SPEC-131_toast_ux_accesible.spec.md) | pendiente |
| UX-06 | F10 | Instalador y reparación | Mostrar instalación detectada, versión, acción recomendada y datos que se conservarán. | Distinguir instalar, reparar y retirar. Cancelar la elevación y recuperar los controles. | [SPEC-124](specs/SPEC-124_installer_hub_operational_ux_refresh.spec.md) | pendiente |
| UX-07 | F11 | Actualizador y aviso de versión | Distinguir comprobación, descarga, verificación, aplicación y reinicio. Ofrecer posponer. | Simular falta de red y firma inválida. Mantener el trabajo local y evitar ejecución no autorizada. | [SPEC-091](specs/SPEC-091_actualizacion_app_y_installer_hub.spec.md) | pendiente |
| UX-08 | F09 | Recuperación de versión | Distinguir fallo de actualización, reversión en curso y versión recuperada. | Mostrar la versión efectiva tras reiniciar y una acción de recuperación si no hay servicio. | [SPEC-176](specs/SPEC-176_actualizacion-sin-bloqueos-de-apphost.spec.md) | pendiente |
| UX-09 | F02 | Rehidratación e historial de lotes | Explicar la recuperación con lenguaje docente. Mostrar folio, estado, fecha y páginas. | Archivar, filtrar y restaurar el mismo lote sin perder la página del listado. | [SPEC-138](specs/SPEC-138_ux_rehidratacion_estados.spec.md) | pendiente |
| UX-10 | F03 | Materias y grupos | Unificar el alta y liberar espacio para materias activas. Mostrar cierre y grupos en la misma fila. | Aplicar el escenario de Materias descrito abajo y verificar alta, archivo y cancelación. | [SPEC-057](specs/SPEC-057_materias_liquid_mineral_glass.spec.md) | pendiente |
| UX-11 | F03 | Alumnos | Mantener materia y grupo al buscar. Señalar matrículas duplicadas junto al campo. | Encontrar dos homónimos y seleccionar el correcto sin cambiar de grupo. | [SPEC-126](specs/SPEC-126_google_desktop_login_docente_local.spec.md) | pendiente |
| UX-12 | F03 | Asistencias | Destacar fecha, pendientes y estado de guardado. Limitar el recordatorio a una acción. | Interrumpir el guardado y reanudar sin duplicar asistencias. | [SPEC-129](specs/SPEC-129_ux_asistencias.spec.md) | pendiente |
| UX-13 | F06 | Calificación manual y listas | Mantener alumno, evaluación y estado del guardado junto a la captura. | Releer la nota tras recargar y comprobar el flujo sin Classroom ni lectura automática. | [SPEC-097](specs/SPEC-097_redisenio_uxui_calificaciones.spec.md) | pendiente |
| UX-14 | F06 | Evaluaciones | Separar borradores de evaluaciones cerradas y explicar ponderaciones. | Detectar suma inválida antes de guardar y conservar lo editado. | [SPEC-128](specs/SPEC-128_login_cuenta_google_institucional.spec.md) | pendiente |
| UX-15 | F06 | Exportación de calificaciones | Previsualizar coincidencias y celdas que cambiarán en una copia. | Verificar fórmulas intactas, conflictos visibles y cancelación sin escritura. | [SPEC-153](specs/SPEC-153_exportar_calificaciones_a_plantilla_existente.spec.md) | pendiente |
| UX-16 | F04 | Temarios | Conservar posición en el árbol y mostrar relaciones antes de editar. | Volver del detalle al mismo tema y detectar duplicados. | [SPEC-130](specs/SPEC-130_ux_temarios.spec.md) | pendiente |
| UX-17 | F04 | Banco de reactivos | Acercar filtros, clave y vista previa. Distinguir revisión de publicación. | Editar y regresar con filtros intactos. Bloquear publicación sin clave válida. | [SPEC-132](specs/SPEC-132_ux_banco_reactivos.spec.md) | pendiente |
| UX-18 | F04 | Diseño de exámenes | Separar selección, configuración y previsualización. Resaltar bloqueos por paso. | Corregir una plantilla sin perder selección ni orden. | [SPEC-136](specs/SPEC-136_ux_diseno_generacion_examenes.spec.md) | pendiente |
| UX-19 | F05 | Generación de PDF y extraordinarios | Mostrar lote, avance verificable, folios y descarga recuperable. | Recuperar el PDF tras interrupción y validar reserva interior según REQ-005. | [SPEC-068](specs/SPEC-068_generacion_lotes_pdf_integridad.spec.md) | pendiente |
| UX-20 | F05 | Entrega y custodia | Mantener folio, destinatario y confirmación en un mismo contexto. | Detectar folio repetido y evitar una segunda entrega. | [SPEC-137](specs/SPEC-137_ux_entrega_custodia.spec.md) | pendiente |
| UX-21 | F07 | Escaneo y captura | Mostrar páginas esperadas y recibidas, orientación e incidencias por hoja. | Un lote incompleto permanece en revisión y permite localizar la página faltante. | [SPEC-182](specs/SPEC-182_catalogo_decisiones_y_cierre_seguro_omr.spec.md) | pendiente |
| UX-22 | F07 | Revisión visual y calificación automática | Vincular imagen, respuesta y explicación de abstención. Separar revisión de guardado. | Un QR ajeno no genera nota. Volver al reactivo pendiente tras revisar. | [SPEC-117](specs/SPEC-117_calificacion_automatica_local_omr.spec.md) | pendiente |
| UX-23 | F08 | Conexión e importación Classroom | Identificar cuenta, curso, destino y última actualización. Separar reconexión e importación. | Cancelar la vista previa sin modificar registros y explicar permisos faltantes. | [SPEC-134](specs/SPEC-134_ux_conexion_classroom_docente.spec.md) | pendiente |
| UX-24 | F08 | Sincronización, equipos y respaldo | Mostrar origen, destino, antigüedad, conflictos y estado de conexión. | Reintentar sin duplicar cambios y comprobar el respaldo antes de restaurar. | [SPEC-140](specs/SPEC-140_ux_sincronizacion_respaldo_docente.spec.md) | pendiente |
| UX-25 | F08 | Publicación | Separar vista previa y envío. Mostrar alcance y resultados parciales. | Reintentar solo pendientes y comprobar el destino antes de confirmar. | [SPEC-048](specs/SPEC-048_sincronizacion_offline_cloud.spec.md) | pendiente |
| UX-26 | F08 | Acceso del alumno | Priorizar código y explicación de caducidad en móvil. | Recuperarse de un código inválido sin revelar datos de otra persona. | [SPEC-133](specs/SPEC-133_ux_portal_alumno.spec.md) | pendiente |
| UX-27 | F08 | Resultados y solicitudes de revisión | Agrupar resultados por evaluación y dejar visible el estado de solicitud. | Abrir el detalle propio, volver al listado y evitar peticiones duplicadas. | [SPEC-059](specs/SPEC-059_consulta_calificaciones_por_alumno.spec.md) | pendiente |
| UX-28 | ADM | Resumen de administración | Separar alertas, métricas y fecha de actualización. | Distinguir ausencia de datos de un valor cero. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-29 | ADM | Organizaciones | Explicar el identificador y validar responsable antes del alta. | Detectar duplicados sin perder el formulario. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-30 | ADM | Planes | Comparar límites y vigencia antes de modificar. | Identificar el plan afectado y cancelar sin guardar. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-31 | ADM | Suscripciones | Presentar estado actual, renovación y efectos de cancelación. | Previsualizar cambios de vigencia antes de confirmar. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-32 | ADM | Licencias | Mostrar estado de verificación y vencimiento sin exponer claves. | Distinguir licencia vencida de firma inválida. | [SPEC-179](specs/SPEC-179_firma_licencias_separada.spec.md) | pendiente |
| UX-33 | ADM | Cupones | Reunir vigencia, límite y elegibilidad. | Rechazar combinaciones incompatibles junto al campo. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-34 | ADM | Campañas | Mostrar audiencia y alcance antes del envío. | Cancelar en vista previa sin emitir mensajes. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-35 | ADM | Plantillas de notificación | Previsualizar variables con ejemplos ficticios. | Identificar variables faltantes antes de publicar. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-36 | ADM | Cobranza | Distinguir vencimientos, saldo y conciliación. | Revisar un movimiento sin ejecutar cobros. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |
| UX-37 | ADM | Auditoría | Filtrar por fecha, acción y resultado con detalle progresivo. | Volver al filtro anterior sin mostrar secretos. | [SPEC-187](specs/SPEC-187_ux_por_pantalla.spec.md) | pendiente |

## Evidencias

### UX-01

SPEC-187 REQ-003. Validar en Windows la lectura del aviso, foco, reintento y recuperación en el paquete firmado antes de cerrar.

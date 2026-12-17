---
id: SPEC-091
titulo: Deteccion y actualizacion segura desde la aplicacion y Installer Hub
version: 1.5.0
fecha: 2026-11-25
autor: Codex
modulo: modulo_actualizacion_instalador
estado: approved
---

## Contexto

El flujo vigente comprueba actualizaciones desde el launcher/dashboard local. El docente usa la aplicacion y el Installer Hub, por lo que puede no ver ese aviso. La aplicacion debe mostrar un banner discreto al detectar una release estable compatible; el Hub debe permitir continuar el flujo desde una version anterior. Descargar o instalar nunca debe ocurrir sin una accion informada del usuario.

La actualizacion debe seguir funcionando sin Classroom, portal, dashboard visible ni credenciales de sincronizacion remota. Debe conservar los datos docentes locales y recuperarse si falla el reemplazo, el reinicio de servicios o la comprobacion de salud.

## Requisitos Funcionales

- REQ-001: Al abrir la aplicacion instalada, consultar de forma asincrona la version estable publicada y mostrar un banner discreto solo si existe una version superior compatible para el mismo flavor. No mostrar betas en el canal estable, no degradar, ocultar el banner cuando la instalacion ya este al dia y no bloquear el uso normal mientras se consulta.
- REQ-002: El banner debe indicar version disponible y ofrecer acciones accesibles para ver novedades, iniciar descarga, posponer y abrir el flujo de actualizacion. No descargar ni aplicar en segundo plano sin una accion del docente.
- REQ-003: Desde una instalacion existente, la aplicacion debe iniciar por el AppHost una comprobacion estable del Hub y pedir confirmacion antes de descargar. Al resolver un Hub local, el AppHost debe examinar todos los candidatos del manifiesto, del registro de Windows y del directorio de actualizaciones verificadas; debe omitir rutas inexistentes o que no superen firma/hash y continuar hasta encontrar un candidato confiable, sin que una ruta obsoleta bloquee candidatos válidos posteriores. Si se abre el Hub descargado, este debe ejecutar la actualizacion guiada de la instalacion detectada. Un Hub ya abierto no puede reemplazarse a si mismo en ejecucion; debe delegar al nuevo instalador y cerrar o esperar de forma controlada.
- REQ-004: Antes de aplicar, volver a resolver la release para evitar ejecutar una version retirada o sustituida; exigir tag/asset/version compatibles, hash SHA-256 valido y firma Authenticode valida del editor esperado. Fallos de red, metadatos, hash o firma deben bloquear la ejecucion y dejar un mensaje recuperable.
- REQ-005: La actualizacion no depende de dashboard visible ni de sincronizacion cloud. Crear y verificar un respaldo local coherente de los datos antes de detener servicios; migraciones de datos deben ser compatibles con rollback o documentar una ruta de recuperacion verificada.
- REQ-006: Detener servicios de esta instalacion de forma fail-closed: si no se puede enumerar/detener el proceso propio, no reemplazar payload. Aplicar el payload con transaccion recuperable; ante fallo, restaurar el payload previo, reanudar los servicios que estaban activos y comprobar salud. Informar claramente cuando la recuperacion no pueda completarse.
- REQ-007: Mantener el servicio de actualizacion local restringido a loopback y conservar autorizacion reforzada para aplicar. La UI no puede convertir el endpoint de actualizacion en una ruta remota ni incluir secretos en mensajes o logs.
- REQ-008: Añadir validacion automatizada para releases stable/beta, versiones iguales y menores, assets ausentes, errores de red, confirmacion, descarga/hash/firma, cancelacion, fallos en stop/install/start/health, rollback y preservacion de datos. Cubrir el banner con pruebas de interfaz y el ciclo Windows con smoke/E2E de actualizacion entre versiones.
- REQ-009: Comparar por separado la versión de la aplicación y la del Installer Hub. El banner `hub-vX.Y.Z` debe compararse con la versión Hub instalada. En el Hub, con diagnóstico sano, preseleccionar actualización cuando la aplicación incluida sea superior a la instalada o cuando sea igual y la versión Hub sea superior; nunca permitir que este flujo degrade la versión de la aplicación. Si la versión App instalada es legible pero la versión Hub no, se conserva la detección de bundle anterior como fallback; si la versión App no se puede determinar, no actualizar automáticamente.
- REQ-010: El supervisor compara releases `hub-vX.Y.Z` con `config/hub-version.json` o un registro local confiable de Hub, nunca con la versión App de `package.json`. Si no determina la versión Hub, falla cerrado y no propone updates. Expone `/update` de loopback con versión del software/Hub, descarga, progreso, hash, verificación Authenticode del mismo editor del Hub instalado antes de ejecutar, aplicación silenciosa, reinicio de servicios y health check; no crea un reemplazo paralelo al gestor del Hub.
- REQ-011: El botón del banner abre `/update?run=1` local sin WebView2. El clic inicia comprobación y descarga; la aplicación requiere step-up local, que el panel puede activar con TOTP/código de recuperación sin registrar ni persistir el código.
- REQ-012: Si el instalador termina con código Windows 3010 o 1641, el gestor informa `restart-required` en vez de tratar una instalación exitosa como fallo; distingue reinicio requerido de reinicio ya iniciado. Solo tras una confirmación explícita, step-up y aviso de 60 segundos se puede programar reinicio de Windows; el panel permite cancelarlo con step-up activo.
- REQ-013: Consultar versión, buscar, descargar, aplicar/cancelar y gestionar el reinicio deben estar disponibles mediante API local y/o la pantalla web del supervisor, navegable en Edge o panel lateral. Ningún paso del flujo puede requerir Computer Use, WebView2, ni automatización visual; se conservan confirmación explícita, step-up y las mismas reglas de seguridad.

## Criterios de Aceptación

1. Con canal estable y una release estable compatible superior, la aplicacion muestra el banner sin bloquear su inicio; beta, draft, asset incorrecto, version igual o inferior no lo muestran.
2. El docente puede posponer el aviso y seguir usando la aplicacion; solo una confirmacion explicita permite iniciar la instalacion.
3. La descarga se verifica contra SHA-256 y firma Authenticode antes de ejecutarse; un fallo no altera la instalacion ni los datos locales.
4. La actualizacion funciona con el dashboard no visible y sin token de sincronizacion, mantiene los datos, y valida servicios despues de instalar.
5. Cada fallo inyectado durante detencion, promocion, arranque o salud termina en rollback verificable o en estado degradado accionable, sin declarar exito ni dejar procesos parcialmente activos silenciosamente.
6. El Hub en ejecucion no reemplaza sus propios archivos; delega en el instalador descargado tras confirmacion y reporta el resultado.
7. La release estable solo se publica despues de generar el instalador para el SHA candidato, pasar CI/QA y el gate de promocion versionado.
8. Si un manifiesto o entrada de registro apunta a un ejecutable antiguo sin confianza y existe un Hub descargado cuyo hash coincide con un registro oficial local, el App Host omite el archivo antiguo y puede abrir el Hub verificado; si no existe candidato confiable, falla de forma visible y no ejecuta ninguno.
9. El banner no se muestra cuando la versión Hub remota es igual o inferior a la instalada, aunque los números de versión App y Hub sean distintos; el modo GUI detecta una versión App anterior aunque Burn no informe un bundle relacionado.
10. `/api/update/status.currentVersion` y `hubVersion` coinciden con `config/hub-version.json`; `appVersion` coincide con `config/app-version.json` y la compilación valida que front/back comparten versión de producto.
11. El botón del banner abre el flujo local sin WebView2; las operaciones pasan por el gestor único del Hub, mantienen hash/firma/step-up, muestran progreso de descarga e instalación y exponen un estado de reinicio verificable.
12. El flujo completo de actualización y reinicio puede completarse desde endpoints de loopback y desde `/update` en navegador Edge/panel lateral, sin intervención de Computer Use ni dependencia de la ventana nativa.

## Matriz de Trazabilidad

| ID Requisito | Descripcion del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Seleccion de version estable compatible y aviso al iniciar app | `apps/frontend/tests/updateAvailabilityBanner.test.tsx` | Implementado |
| REQ-002 | Acciones del banner, posponer y consentimiento para instalar | `apps/frontend/tests/updateAvailabilityBanner.test.tsx` | Implementado |
| REQ-003 | AppHost descarga el bundle estable confirmado, delega al nuevo Hub y omite rutas locales inexistentes/no confiables | `scripts/tests/installer-hub-architecture.contract.test.mjs`; `scripts/tests/app-host-shutdown.contract.test.mjs` | En validación CI |
| REQ-004 | Validacion de release, hash, firma y bloqueo de activos invalidos | `scripts/tests/installer-hub-architecture.contract.test.mjs` | Implementado |
| REQ-005 | Preflight local sin dependencia de sincronizacion remota | `scripts/tests/update-manager.test.mjs` | Pendiente de ampliar |
| REQ-006 | Fail-closed, rollback, reinicio y salud post-update | `scripts/tests/update-manager.test.mjs`; `scripts/tests/installer-upgrade-e2e-contract.test.mjs` | Implementado en código; rollback real de Windows pendiente |
| REQ-007, REQ-010..REQ-013 | Restricción loopback, versiones app/Hub, fallo cerrado, API/UI navegador, compatibilidad Edge/panel lateral, step-up y reinicio requerido | `scripts/tests/update-api.test.mjs`; `scripts/tests/update-manager.test.mjs`; `scripts/tests/installer-hub-architecture.contract.test.mjs` | Implementado; smoke Windows pendiente |
| REQ-008 | Casos de regresion y transiciones de actualizacion | `scripts/tests/update-manager.test.mjs` | En validación. El gestor intenta rollback automático tras fallos post-instalación; falta acreditar el recorrido real en Windows |

## Decisiones y limites

- Alcance inicial: instalacion `docente-local` en Windows y canal `stable`.
- La instalación usa el modo silencioso del instalador después de una acción explícita desde el banner y la autorización step-up local; nunca se fuerza una actualización ni se reinicia Windows sin confirmación.
- La aplicacion informa; el Hub ejecuta el instalador. No se introduce un segundo mecanismo independiente de reemplazo de archivos.
- El Hub debe verificar la firma del instalador descargado con una identidad de editor configurada/versionada; una suma SHA-256 por si sola detecta corrupcion, pero no autentica el origen.
- La sustitución de PowerShell/WSH por un launcher nativo para abrir el Hub se especifica en SPEC-094; esta spec conserva el contrato de confirmación, firma, hash y delegación al Burn.

### Evidencia local de F09

- En Tezkatli se restauró una instantánea v2 sintética en SQLite temporal. Se verificaron la relación entre alumno y materia, el adjunto y las claves foráneas. Una copia alterada se rechazó y conservó el estado previo. La prueba fue `sincronizacion.snapshot.test.ts`.
- Desactivar la sincronización deja `backupOk` en falso. El contrato está en `update-api.test.mjs`. Sigue pendiente producir y comprobar un respaldo restaurable como parte de la actualización de Windows.
- La verificación posterior conserva las expectativas de los servicios activos antes del reemplazo. Si el portal local se detiene y no vuelve a estar saludable, la actualización registra un fallo aunque la API docente responda. El caso falló antes del cambio y pasó en `update-api.test.mjs`.
- REQ-012. Los códigos 3010 y 1641 conservan el estado de reinicio pendiente o iniciado, respectivamente. El gestor difiere el arranque de servicios y la comprobación de salud mientras Windows tiene un reinicio pendiente. Ambos escenarios se verifican en `update-manager.test.mjs`.
- En Tezkatli, `backup-update-sqlite.mjs` creó una copia coherente de una base ficticia con WAL activo y verificó su integridad. Al abrir una restauración independiente, conservó la nota confirmada de la copia aunque la base de origen se hubiera modificado después. La herramienta requiere un directorio privado existente. La copia de SQLite aún debe vincularse con el respaldo de configuración y adjuntos y con el instalador candidato.
- El supervisor de una instalación docente crea la copia de SQLite antes de detener los servicios, incluso con sincronización desactivada. Si falla la copia o su comprobación de integridad, se detiene el preflight. La copia de SQLite se informa por separado del respaldo completo. El contrato está en `update-api.test.mjs`.
- REQ-008. Si el proceso del instalador termina sin código de salida, el supervisor informa fallo. La prueba en `update-api.test.mjs` reproduce una terminación por señal que antes se interpretaba como código 0.
- F09. `update-manager.mjs` invoca la reversión si falla el inicio, la salud o el cierre del intento. El helper conserva bundles firmados y sus hashes, recupera el bundle anterior, el ProductCode MSI, SQLite, `.env` y el manifiesto, y luego se reinician servicios y se vuelve a comprobar salud. `update-manager.test.mjs` cubre el éxito y fallo explícito del callback; sigue pendiente probar el ciclo completo en Windows con dos bundles firmados.

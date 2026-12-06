# Preparación de sesión local de EvaluaPro

Evita abrir una página de acceso que no tiene un servicio detrás. Distingue el navegador de los servicios web/API y verifica la instancia antes de continuar.

## Flujo

1. Usa solo el checkout autorizado y el runtime del manifiesto activo; la carpeta de organización de chats no es una instalación.
2. Lee el runbook y determina el flavor y puertos efectivos de la instalación. Para docente-local, los valores documentados por defecto son API `http://127.0.0.1:4000/api` y UI `http://localhost:4173`; verifica la configuración vigente antes de asumirlos.
3. Antes de abrir o recargar el navegador, realiza solo comprobaciones GET:
   - API `GET /salud/live` debe responder HTTP 200.
   - UI `/` debe responder HTTP 200.
   - Confirma que los puertos pertenecen a los procesos de EvaluaPro esperados; no inicies un segundo stack si ya hay un listener.
4. Si aparece `ERR_CONNECTION_REFUSED`, informa que el destino no aceptó la conexión; eso por sí solo no prueba que el navegador se haya crasheado. No vuelvas a abrir ni recargar la pestaña hasta que el servicio responda.
5. Si un servicio no está activo y la petición del usuario autoriza usar EvaluaPro, sigue el procedimiento documentado del runtime instalado. En Windows, busca primero el acceso directo `EvaluaPro - Prod` y confirma que no haya instancia activa. Si ese acceso no existe, inspecciona `installation.manifest.json`, `scripts/launcher-broker.ps1` y el acceso directo instalado; no deduzcas el flavor por el nombre de `EvaluaPro.exe`. El broker instalado puede exponer `open-dashboard` con `Mode prod` y el puerto de control documentado `4519`; úsalo solo si la instalación confirma esos parámetros y los puertos no tienen listeners. No uses el launcher de desarrollo para reemplazar producción.
6. Tras el arranque, comprueba el endpoint del broker documentado por esa instalación (en el broker actual, `GET /api/status` en el puerto `4519`), `GET /api/salud/live` de API y `GET /` de UI. Conserva el código HTTP real de cada respuesta, incluidos 401/404; no los presentes como conexión rechazada. Confirma también PID, ruta de proceso y puerto. Solo API y UI en HTTP 200 dejan el runtime listo para la tarea.
7. Si el launcher normal no levanta servicios, inspecciona primero el estado más reciente del broker/dashboard y los locks documentados. Contrasta el PID del lock con el proceso real, su ruta/línea de comandos y el listener correspondiente. No mates procesos desconocidos ni borres locks si el PID existe, el owner es incierto o el puerto responde. Si el PID no existe y el puerto está cerrado, conserva una copia de los metadatos y usa el mecanismo de recuperación previsto por la instalación; cualquier retirada manual de locks debe limitarse a los archivos de lock exactos y contar con autorización del usuario para recuperar el runtime. No borres datos, bases, logs, backups o archivos de instalación.
8. Si el dashboard/broker funciona y ofrece diagnóstico, úsalo antes de reparar. La reparación no destructiva del Hub está autorizada solo cuando el usuario pidió reparar/recuperar el runtime y el procedimiento vigente la identifica como segura. Instalación, actualización, migración, desinstalación o eliminación de datos requieren autorización específica; no forman parte del arranque normal. Si la reparación falla o propone tocar datos, detente y comunica el paso exacto.
9. Solo después de verificar ambos servicios, inspecciona las pestañas del navegador lateral y reutiliza una que ya muestre EvaluaPro. No crees otra pestaña si una ya cargó la aplicación o si la apertura está `queued`; ese estado no confirma una pestaña nueva ni una carga terminada. Si solo existe una pestaña con error y ambos health checks dan 200, recarga esa pestaña una vez y observa el resultado.
10. Si el control del navegador termina inesperadamente, distingue el fallo del controlador de un cierre de Edge: reinicializa el control una vez, vuelve a inventariar pestañas y enlaza la pestaña existente más reciente. No repitas aperturas a ciegas. Si la política del navegador bloquea la URL, no pruebes otra superficie, esquema, host ni mecanismo indirecto para llegar al mismo sitio; deja autenticación/interacción al usuario y reporta el bloqueo. Si API/UI responden 200 pero no puedes observar una pestaña funcional tras una recuperación permitida, detente y reporta el bloqueo sin afirmar que el navegador se crasheó.
11. Si hace falta autenticación, deja que la persona la complete en la UI; nunca pidas ni escribas su contraseña en el chat, comandos o logs.
12. Para consultar o calificar exámenes, continúa con `evaluapro-exam-query` y `evaluapro-exam-grading`. Usa la API documentada; no accedas directamente a SQLite/Prisma ni conviertas una respuesta no disponible en un resultado.

## Sesión de la GUI frente a sesión API

- Una sesión visible en la GUI y una llamada directa a la API son contextos distintos. Un `401` de `Invoke-WebRequest`, `curl` u otro cliente sin `Authorization: Bearer` solo demuestra que esa solicitud no estaba autenticada; no demuestra que la GUI haya perdido la sesión.
- No extraigas tokens de `localStorage`, cookies, perfiles del navegador ni memoria del proceso para reutilizar la sesión. Usa únicamente el cliente/API documentado y un mecanismo local de autenticación aprobado; nunca pidas al usuario pegar secretos en el chat.
- Si la GUI muestra al docente autenticado pero no existe un mecanismo aprobado para autenticar el cliente API, reporta ambas evidencias por separado. Deja el paso API pendiente o permite que el docente lo complete en la GUI; no declares que la sesión falló ni intentes una ruta alterna.
- Si Codex rechaza la URL por política del navegador, es un límite del controlador/plataforma, no un defecto corregible desde EvaluaPro. No cambies host, esquema, superficie ni transporte para evadirlo. Conserva la GUI para uso del docente y detén la automatización visual.

## Diagnóstico de OAuth Google Desktop

Diagnostica cada tramo por separado; no trates todos los fallos como “Google rechazó el login”:

1. **Inicio:** confirma que EvaluaPro abrió el navegador y que Google mostró la selección/consentimiento de cuenta. Si no aparece, inspecciona el lanzamiento del navegador y el listener local; un callback vacío o ausente no comprueba credenciales.
2. **Callback:** `Autorización completada` solo prueba que Google devolvió el callback esperado. Todavía debe completarse el canje del código, verificarse la identidad en backend y establecerse la sesión en EvaluaPro.
3. **Sesión:** confirma el resultado en la ventana principal de EvaluaPro (identidad docente y sesión activa). Si el callback tuvo éxito pero la UI conserva un aviso viejo, vuelve a observar el estado de la app antes de atribuirlo a OAuth.

Para errores de Classroom, distingue este cliente de OAuth del cliente usado para iniciar sesión en EvaluaPro. Classroom usa su propio cliente Desktop con PKCE: `GOOGLE_CLASSROOM_CLIENT_SECRET` es opcional y el doctor (`npm run classroom:doctor -- --env=<ruta-del-runtime>`) debe pasar aunque no exista. No crees, rotes ni solicites ese secreto como solución automática a `client_secret_missing`; ese texto es un error devuelto por Google, no prueba que falte una credencial obligatoria. Verifica el Client ID Desktop que usa el runtime y registra el código/status saneado del proveedor. El login docente puede usar `GOOGLE_DESKTOP_CLIENT_SECRET` para otro cliente; no lo confundas ni lo reutilices para Classroom. Google documenta que el secreto es opcional en el canje y renovación de clientes Desktop: <https://developers.google.com/identity/protocols/oauth2/native-app>.

Un Client ID de Desktop y las pruebas locales no demuestran que el canje remoto funcione; confirma el tramo exacto del error con evidencia sanitizada. Nunca imprimas, copies al chat, guardes en `.env` versionado ni incluyas secretos o tokens en diagnósticos.

Los logs útiles identifican etapa, hora, puerto de callback, HTTP status, código estable de error y descripción saneada. No vuelques la respuesta completa del token endpoint: puede contener `access_token`, `refresh_token`, `id_token`, código OAuth, datos de perfil o secretos. Conserva solo campos allowlisted/redactados; quita query strings sensibles, cabeceras de autorización y valores de `state`/`code`. El objetivo de diagnóstico no autoriza revelar credenciales.

## Diagnóstico mínimo

Reporta el estado por capa, con hora local y evidencia breve:

- API: código HTTP o conexión rechazada/no disponible.
- UI: código HTTP o conexión rechazada/no disponible.
- Runtime: proceso/puerto comprobados y acción documentada usada, si la hubo.
- Launcher: resultado de apertura/recuperación y diagnóstico redacted; indica cualquier lock stale y cómo se verificó.
- Navegador: página cargada o error observado, separado del estado de API/UI.

No muestres variables de entorno, credenciales, tokens, cookies, URLs con secretos ni salida de logs sin sanitizar. No afirmes que la aplicación está lista hasta observar HTTP 200 en API y UI.

Para acceso API, ejecuta node scripts/api/sesion-local.mjs status --permissions=<scopes exactos según CRUD_CATALOG>; reutiliza la sesión confirmada. Solo si faltan sesión/scopes necesarios y el alcance lo permite, usa authorize con esos scopes. La aprobación en Cuenta → Acceso de clientes API locales es del titular; no la automatices. Si OAuth no termina o el estado sigue desconectado, no uses el callback como prueba y deja la consulta pendiente.

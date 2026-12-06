# Estado de releases

## Verificación operativa más reciente: 2026-12-06

- GitHub `main` sigue en `c1cb4c4fa3ef0eb2a1a6aa38a7094bd08d9edc86`; la última release pública verificada es `hub-v1.2.32`. La rama de trabajo prepara el candidato `1.2.34` sobre esa base para que el MSI pueda actualizar la instalación `1.2.33` y entregar la corrección de seguridad aprobada en SPEC-179.
- La promoción automática y el selector fail-closed están implementados localmente, pero todavía no se han empujado, ejecutado en Actions ni validado contra GitHub. No existe evidencia Classroom real ligada al SHA candidato ni un artefacto Windows firmado verificado; por tanto el estado sigue siendo **No-Go** y no se publicó nada.
- En esta verificación, los puertos locales API `4000`, UI `4173` y broker `4519` no tenían listener. La captura previa mostraba la UI como `1.2.33`, pero ahora no pude comprobar versión ni sesión en runtime. La E2E real local queda pendiente de instalar el artefacto exacto del candidato después de que exista.
- Gates locales del worktree: contratos Installer/Release 265 pasaron, 18 pruebas marcadas como skip y 0 fallos; `ci:policy:audit` terminó en verde, incluyendo pipeline, release/versionado, seguridad, SDD, trazabilidad, handoff y auditoría SDD. También pasaron pipeline contract (94), enforcement TDD (8), trazabilidad (7), handoff (11), `lint`, `typecheck`, `docs:check`, `sdd:audit` y `version:check`. El primer lint falló porque el `node_modules` enlazado no incluía dos plugins; se repitió con junctions temporales a las dependencias ya instaladas y después se retiraron. No se modificaron manifests de dependencias.
- La evidencia Classroom debe limitarse a lectura y al periodo de Mercadotecnia autorizado. No se usarán mocks para satisfacer el gate ni se cambiarán calificaciones o datos de Ingeniería de Software.

## Revalidación vigente: 2026-12-05

- Se ejecutó la pasada local ampliada sobre `dd00afaa050f0abbadbc2f3a4b5e24d5043c6ff6` más los cambios del worktree: `lint`, `typecheck`, `test:frontend:ci` (112 archivos/968 pruebas), `test:coverage:ci` (backend 77/77 lotes y 434 casos, portal 11/11 archivos y 32 casos, frontend 79.16% de líneas), `perf:check` (4 presupuestos) y `perf:check:business` (6 presupuestos) terminaron en exit 0. También pasaron SDD, enforcement TDD, docs, contrato de pipeline y trazabilidad. El snapshot de cobertura requirió excluir solo mediante configuración Git efímera el checkout redundante `.tmp/release-src-b0c5/`; ese checkout no se borró ni modificó.
- `test:backend:ci` y `test:portal:ci` no se repitieron tras cobertura: ambos consumen la misma selección de pruebas; el runner backend reutiliza `buildCoveragePlan()` y portal cobertura ejecuta `vitest run --coverage`. Esto verifica todos los casos con instrumentación, pero la ejecución backend sin cobertura no se declara como gate independiente pasado.
- Los primeros intentos de cobertura y rendimiento bajo sandbox terminaron antes de medir por `EACCES` en loopback. Las pasadas completas se ejecutaron localmente con loopback habilitado; los reportes de rendimiento se generaron en `reports/perf/` y se verificaron sin leer la configuración instalada.
- **No-Go se mantiene:** estos resultados provienen de un árbol de trabajo sucio y no sustituyen CI/instalador del SHA final. Classroom sigue desconectado y el token carece de `classroom:conectar`; no se han generado artefactos QA limpios ni rollback readiness para el candidato exacto. No se publicó ni se incrementó versión.

- GitHub publica `hub-v1.2.32` desde `915e7dd8ded072f3bdb4eaa3b0f0ede84018cbc7`. `main` está en `dd00afaa050f0abbadbc2f3a4b5e24d5043c6ff6` y declara `1.2.33`.
- La instalación docente local reporta `1.2.33` en app, Hub y `GET /api/version`; API, UI y broker responden HTTP 200. Su manifiesto marca `sourceDirty=true` y build commit `b0c5f6489da4a2590065bc795f0d600eee8c534c`, por lo que no acredita un payload limpio e idéntico a `main`. `npm run version:check` confirma las proyecciones del checkout en `1.2.33`.
- En `dd00afaa`, CI Checks (`47556379508`) y CodeQL (`47556379509`) terminaron en `success`. En CI Checks, los jobs Core Frontend y Core Backend/Portal se omitieron por selección de cambios; no hay ejecución `CI Installer Windows` para ese SHA.
- La evidencia de `reports/qa/latest/manifest.json` pertenece a `92fa108c28e0e3fb62e71bae0c8d9d93d9f0f9bd`, no al candidato `dd00afaa`. No existe `docs/release/evidencias/1.2.33`, `reports/release/stable-gate/1.2.33` ni `dist/installer/EvaluaPro-release-manifest.json` en este checkout.
- El cliente API local autentica con 10 permisos; le falta `classroom:conectar`. El estado Classroom es `conectado=false`, `identidadCoincidente=false`. La solicitud de ampliación expiró; no se creó otra y no se leyeron cursos ni calificaciones.
- `signing:doctor --profile=all` en el entorno instalado confirma JWT de sesión y HMAC OMR; señala que licencias no tienen clave independiente y que Authenticode no está configurado en esa instalación. El cambio de producción que bloquea nuevas licencias HS256 con clave compartida está en una rama local y aún no forma parte del runtime instalado.
- Se retiró el único respaldo anterior de acceso directo (2.8 KB, 30 de noviembre) y se conservó intacto el respaldo completo más reciente (820 MB, 2 de diciembre).
- **Decisión: No-Go para `1.2.33`.** Faltan QA y artefacto de instalador ligados al SHA exacto, E2E real Classroom y procedencia limpia de la instalación. No se publicó otra release ni se incrementó versión.

Siguiente paso: resolver en la UI local el alcance `classroom:conectar` que falta, ejecutar E2E Classroom de solo lectura y generar QA, manifiesto del instalador firmado y rollback readiness para el SHA final. Reinstalar el candidato limpio cuando exista y publicar solo si todos los gates quedan verdes.

## Revalidación del candidato 1.2.33: 2026-12-04

- GitHub sigue publicando `hub-v1.2.32` desde el commit `915e7dd8ded072f3bdb4eaa3b0f0ede84018cbc7` ([release vigente](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/latest)). GitHub reporta `main` en `cfd89bae2331d0472632369df64fd9dd63d3baf9`; el checkout local valida versiones alineadas en `1.2.33` con `npm run version:check`.
- El instalador candidato de `1.2.33` del run `47458082956` terminó el build, pero no publicó la release. En el artefacto, el manifest decía `signed=false` aunque el EXE contiene Authenticode: el generador solo aceptaba `Status=Valid`, mientras el verificador del runner permite la firma criptográficamente íntegra con raíz autofirmada no confiable.
- La corrección está en la PR #354, rama `codex/fix-installer-runtime-payload-20261204`, SHA `abe050365c6180fca42e659a28c722c08d99fa22`, ya reconciliada con `main` `cfd89bae2331d0472632369df64fd9dd63d3baf9`. El firmador pasa el CER exacto al regenerador del manifest y el verificador acepta únicamente `Valid` o una cadena de un solo elemento cuyo único estado sea `UntrustedRoot` y cuyo thumbprint coincida con el certificado fijado. No instala confianza. El TDD produjo rojo antes del arreglo; el test focal pasó 2/2 y la simulación con el EXE/CER reales produjo `signed=true`.
- `npm run version:check` confirma `1.2.33`. `npm run test:installer-hub:contract` pasó localmente 218/231 (13 skips, 0 fallas) al ejecutarse con acceso del host; los dos errores del intento sandbox no se reprodujeron. También pasaron `docs:check`, `sdd:audit`, trazabilidad 7/7 y handoff 11/11. En CI de la PR, `CI Checks` 47466620370, CodeQL 47466620465 y Authenticode trust 47466620520 están verdes; `CI Installer Windows` 47466620447 sigue en ejecución al registrar esta evidencia.
- La instalación real está en `1.2.32`, la última release pública: `config/app-version.json`, `config/hub-version.json` y `logs/installation.manifest.json` declaran `1.2.32`, `docente-local` e `installed=true`. API `/api/version`, UI y broker responden HTTP 200; la API reporta `1.2.32` y el bundle JavaScript servido contiene la misma versión. La procedencia de build aún reporta `commit=local`; no se instaló el candidato `1.2.33` ni se reinició el runtime.
- El preflight local está autenticado en API `1.2.32`; tiene los 10 scopes autorizados y satisface los cuatro permisos de lectura requeridos. El estado Classroom sigue `conectado=false`, con última sincronización `2026-11-09T23:27:37.354Z`. No se consultaron cursos/actividades ni se importaron evidencias porque falta vínculo activo.
- El EXE usa un certificado autofirmado que Windows no confía en el perfil actual. No se importó confianza ni se ejecutó el instalador. La publicación estable queda **No-Go** hasta que termine CI para este SHA, se produzca el artefacto corregido y pueda completarse el flujo local autorizado sin eludir la confianza de firma; la E2E Classroom real sigue bloqueada por `conectado=false`.

## Estado vigente verificado: 2026-12-04

- GitHub Releases publica `hub-v1.2.32` desde `main` SHA `915e7dd8ded072f3bdb4eaa3b0f0ede84018cbc7` (2026-12-04 17:01 UTC). Incluye el instalador `docente-local`, checksum SHA-256, manifiesto y certificado público de firma.
- Para ese SHA, `CI Checks` run `47376372305`, `Security CodeQL` run `47376372405` y `CI Installer Windows` run `47381869258` finalizaron `success`.
- La instalación física en `C:\Users\evega\AppData\Local\EvaluaPro` refleja `app.version=1.2.32`, `installed=true`, `flavor=docente-local`; los manifiestos instalados de backend y frontend también declaran `1.2.32`. `signing:doctor --profile=local` pasó para JWT de sesión y HMAC OMR, sin imprimir secretos.
- En la comprobación actual no aparecieron procesos EvaluaPro/Installer Hub ni listeners en `4000`, `4173`, `4519` o `4713`. El GET local desde el conector de Node devolvió `EACCES`, no un HTTP status; no se inició ni reinició el runtime.
- Las correcciones de staging/cierre del AppHost y el diagnóstico unificado de firmas aún son cambios locales no incluidos en `hub-v1.2.32`. No se incrementó la versión: falta integrarlos sobre el `main` actual y completar la validación de release para ese cambio.

## Evidencia previa a publicación: 2026-12-04

- La validación de candidato `1.2.32` sobre `8e6950f109f392e8c74cf6ab06497156200f7bb9` pasó `CI Checks` run `47273742348`, `Security CodeQL` run `47273742287` y `CI Installer Windows` run `47277079072`; el build, firma, E2E del bundle y smoke de PDF en Edge pasaron, pero la publicación quedó `skipped`. Esa evidencia corresponde a ese SHA, no al `main` actual.
- PR #350 quedó integrado por squash en `main` como `ea54dc0f1d1657cf6077bf04ae32e70d7f7e97d2`. Para su SHA de cabeza `ca0cce6a0f1b00cf366941684770466dca61c3d2`, `CI Checks` run `47293941435`, `Security CodeQL` run `47293941439` y `CI Installer Windows` run `47293941447` finalizaron en `success`; el job de publicación de release se omitió por ser un PR. Tras la integración, `CI Checks` run `47297933669` y `Security CodeQL` run `47297933563` también finalizaron en `success` para el SHA squash de `main`; el workflow Installer Windows no se disparó en el evento push. El árbol del SHA del PR y el de `main` es idéntico. Incluye `dompurify` 3.5.1 en el lockfile raíz y la corrección del preflight Poppler del gate OMR, sin cambio de versión de producto.
- El manifiesto `docs/release/evidencias/1.2.32/manifest.json` y el artefacto Windows existentes corresponden al candidato `8e6950f1…`, no a `main` `ea54dc0f…`. No hay evidencia Classroom real ni gate estable para el SHA actual, así que no se atribuye al nuevo `main` el instalador probado desde el PR. `npm run release:check:evidence -- --version=1.2.32` solo valida la estructura de la evidencia existente.
- La instalación activa sigue en `1.2.31`: el preflight GET local respondió listo, la sesión API está autenticada y `classroom:pull` está presente; falta `classroom:conectar` en esa credencial. La UI muestra el inicio de sesión y Classroom informa `conectado=false` e `identidadCoincidente=false`. No se inició OAuth, no se ampliaron permisos, no se consultaron cursos/actividades/notas ni se importaron datos.
- La release estable pública verificada sigue en [`hub-v1.2.29`](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v1.2.29). El candidato `1.2.32` aún no se instaló sobre el runtime productivo ni se publicó.
- **Decisión: No-Go.** La promoción requiere artefacto y gate estable ligados al `main` actual, junto con E2E real de Classroom para ese SHA. La instalación informa `conectado=false` e `identidadCoincidente=false`; no volver a pedir los scopes ya concedidos.

## Historial: revalidación runtime 2026-12-03

- Una comprobación posterior de GET encontró API `4000`, UI `4173` y broker `4519` sin listeners; tampoco había procesos `node`, `EvaluaPro` o `InstallerHub`. Las solicitudes GET fallaron por conexión no disponible. La instalación en disco conserva `1.2.31`, flavor `docente-local` y Node embebido `24.18.0`; no se inició ni modificó.
- El log del dashboard registra varios intentos de inicio que terminaron con `ENOSPC` al escribir un `WriteStream`, seguidos por salida del proceso de servicio con código 1. La implementación instalada de `start-docente-native.mjs` no manejaba el error del stream de log, por lo que un fallo de persistencia podía terminar el supervisor. El volumen C: ahora tiene 129.79 GiB libres; no se determinó qué agotó el espacio en el momento histórico del error.
- El checkout limita cada log a 10 MiB con dos respaldos, recorta al tramo reciente los logs heredados sobredimensionados, divide escrituras grandes y conserva completos los caracteres UTF-8 cuando el corte lo permite; ante un error desactiva solo la persistencia del archivo y mantiene stdout/stderr. La regresión focal pasó 7/7; `test:installer-hub:lifecycle`, 31/31; y `test:installer-hub:contract`, 207 aprobadas, 13 omitidas y 0 fallidas. ESLint focal, `npm run lint`, `ci:policy:audit`, `sdd:audit`, `test:tdd:enforcement:ci` y `docs:check` pasaron. Este cambio aún no está instalado ni cubierto por CI: `1.2.32` sigue basado en `92fa108c28e0e3fb62e71bae0c8d9d93d9f0f9bd`; falta validar el nuevo SHA.
- El último estado de Classroom autenticado disponible indicaba `classroom:conectar` ausente. En esta revalidación el runtime no respondió, así que no se pudo repetir el preflight ni comprobar una conexión real; no se inició OAuth ni se volvió a solicitar consentimiento.
- La release pública estable sigue en `hub-v1.2.29`. El gate de `1.2.32` continúa **No-Go** por falta de evidencia Classroom real para el SHA candidato y por la nueva corrección aún no probada en CI. No actualizar ni publicar hasta obtener esa evidencia y pasar el gate estable para el SHA final.

## Revalidación local: 2026-12-03

- La candidata `1.2.32` corresponde al SHA `92fa108c28e0e3fb62e71bae0c8d9d93d9f0f9bd`, confirmado como `main` remoto. Los workflows `CI Checks` (47149869642), `Security CodeQL` (47149869633) y `CI Installer Windows` (47150466156) concluyeron `success` sobre ese SHA. El instalador de CI produjo el artefacto `15749809548` (`sha256:f2ab9ac8670840230885b2b0c4e1dbc023c563b2315d329de36a0320ebdb84a5`). En ese run pasaron la E2E completa del bundle y la E2E visual de PDF; se omitieron la publicación de release, la E2E sobre el asset descargado y la verificación de publicación pública, por tratarse de una compilación candidata sin promoción estable.
- En el checkout de ese SHA, `npm run test:coverage:ci` terminó con exit 0; `omrJobsWorkflow` pasó 17/17 en 1,689 s. Cobertura global: statements 75.54%, branches 71.15%, functions 76.59%, lines 79.16%. `npm run qa:full` también terminó con exit 0 en el clon limpio `.tmp/release-qa-clone2-20261203`; su manifiesto reportó el SHA exacto, `clean=true`, `dirtyCount=0`, `status=ok`, 39 artefactos presentes y 0 faltantes. Los reportes que QA regeneró en el checkout principal y los temporales `.tmp/`/`spa.traineddata` se preservan y no se presentan como evidencia limpia de release.
- La instalación activa `C:\Users\evega\AppData\Local\EvaluaPro` permanece en `1.2.31` (manifiesto, configuración app/Hub y API alineados). Los GET de API `/api/salud/live`, UI `/` y broker `/api/status` respondieron HTTP 200; el runtime ya estaba activo y no se reinició. El preflight API actual reportó `authenticated=true`, permiso `classroom:pull` presente y versión API `1.2.31`.
- Revalidación por el cliente oficial de API desde la instalación activa: sesión autenticada, `classroom:pull` presente y `classroom:conectar` ausente. El GET `/evaluaciones/v2/classroom/estado` responde `conectado=false`, `identidadCoincidente=false` y sin sujeto Google persistido; no se consultaron cursos ni se inició OAuth. `npm run classroom:doctor -- --env=C:\Users\evega\AppData\Local\EvaluaPro\.env` terminó en 0: DPAPI está disponible y `GOOGLE_CLASSROOM_CLIENT_SECRET` no configurado es válido porque es opcional para Desktop. No se volvió a pedir consentimiento.
- Revisión OAuth local sin conexión externa: el lockfile resuelve `google-auth-library` `11.3.4`. Al capturar el transporte de esa dependencia, el intercambio de código PKCE incluyó `code_verifier` y omitió `client_secret`; la renovación también omitió `client_secret`. Esto confirma el contrato de serialización usado por el candidato, pero no acredita un canje real ni una conexión Classroom activa.
- Comparación del código ejecutado: el bundle backend instalado (`1.2.31`, fechado el `2026-11-30`) todavía incluye la rama heredada que añade `clientSecret` y selecciona `ClientSecretPost` cuando la variable efectiva existe. El commit candidato `42f296be` elimina esa rama y fuerza autenticación de cliente Desktop pública, incluso si queda un secreto heredado en el entorno. El `.env` instalado no define ese secreto; no inspeccioné el entorno del proceso ni atribuyo el HTTP 400 a un valor concreto. La falla se corrige al ejecutar el candidato, no al rotar o añadir secretos.
- El estado actual de Classroom sigue `conectado=false` e `identidadCoincidente=false`. No se consultaron cursos, alumnos ni calificaciones, ni se ejecutó importación o escritura. En `docente-native-api.log`, los últimos eventos OAuth sanitizados son del `2026-12-02T06:08:53Z`: el callback fue aceptado y el canje/cierre falló con HTTP 400; no hay un evento OAuth posterior que pruebe que el retorno revisado llegó al runtime. El listener loopback tampoco estaba activo al comprobarlo; esto no permite determinar si se cerró antes o después del retorno. El resultado de Google para ese intento es desconocido. Historial anterior identifica `client_secret_missing`; la candidata `1.2.32` omite el secreto heredado y aún no está instalada localmente. No se abrirá otro flujo ni se volverá a pedir consentimiento, y no se inspeccionará ni reutilizará el código de autorización del navegador.
- La release estable pública sigue siendo [`hub-v1.2.29`](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v1.2.29). `docs/release/evidencias/1.2.32/manifest.json` continúa apuntando al SHA anterior `4daf93fb8690781d4c80d9231bf27aa36bdb14b6`; no hay `classroom-e2e-real.json` válido para el SHA candidato actual. Aunque existe `rollback_readiness.json`, el stable gate no se ha ejecutado y la evidencia Classroom requerida no existe para esta candidata.
- **Decisión: No-Go.** No publicar ni instalar la candidata sobre el runtime productivo hasta tener evidencia Classroom real de solo lectura ligada al SHA candidato y completar el gate estable oficial. Después se deben regenerar las evidencias versionadas, promover mediante el flujo oficial, verificar firma/checksum del asset publicado y actualizar la instalación local a una release aprobada, validando que Hub/API/UI quedan en la misma versión y que los datos se conservan.

## Revalidación local: 2026-12-02 22:59 (America/Mexico_City)

- La candidata sigue en `1.2.32`; `npm run version:check` confirma alineación. El worktree `codex/stabilize-local-release-20261202` parte de `2090504a34b8d612f617ce46b21cf8b233758964` y aún conserva cambios locales sin commit. El resumen de cobertura disponible corresponde al checkpoint anterior, con huella `sha256:0fa4552dfddff670a81d4028bac6343dd0602aef6ce36092d85d05a9e2e1af65` y 77/77 lotes; no representa el árbol posterior a la corrección del launcher OAuth ni sustituye CI sobre el SHA final.
- Revalidación más reciente: frontend CI 112/112 archivos y 968/968 pruebas; portal CI 11/11 archivos y 32/32; política de release/versionado 79/79; contrato Installer Hub 207 aprobadas, 0 fallidas y 13 omitidas por opt-in/plataforma. OAuth/runtime focal 19/19, TDD enforcement 8/8, trazabilidad 7/7, handoff 11/11, WCAG 103/103, lint, typecheck, SDD, docs, pipeline (92/92), `version:check` y `perf:check` (4 presupuestos) pasaron en ejecuciones locales recientes. El build AppHost pasó con advertencia NU1900 porque NuGet.org no estuvo disponible para su índice de vulnerabilidades.
- `npm run test:backend:ci` se volvió a ejecutar con loopback habilitado, pero el operador interrumpió esa repetición antes de su cierre (exit 1) al no ver actividad en la lista de procesos; la salida seguía mostrando pruebas aprobadas y no llegó a un resumen final. Por tanto, esta repetición es incompleta, no un fallo funcional. El último backend CI completo y la cobertura completa fueron verdes en el checkpoint anterior; la suite `omrJobsWorkflow` tuvo 17/17 en cobertura y backend CI. No se repetirá cobertura global de 70 minutos por este cambio pequeño sin nueva discrepancia.
- La suite de cobertura no estaba detenida: sus casos extensos sí progresaban, aunque Vitest solo emitía salida al terminar cada test; el guard PDF terminó 42/42 en 622 s y `omrJobsWorkflow` en 1776 s. El runner mantiene ambas suites exclusivas, con su reporter por caso, límites existentes y todos los tests.
- Los cambios de AppHost, OAuth y gobernanza siguen sin commit. `npm ci --prefix apps/frontend` continúa pendiente por el conflicto de peers ESLint 10/plugins ESLint 9 observado previamente; `npm ci --dry-run --ignore-scripts --no-audit --no-fund --prefer-offline` en la raíz pasó. `npm audit --omit=dev --audit-level=critical --no-fund` no pudo consultar el registro por DNS `ENOTFOUND registry.npmjs.org`; no equivale a un audit limpio.
- La release pública observada continúa en [`hub-v1.2.29`](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v1.2.29). La evidencia `docs/release/evidencias/1.2.32/manifest.json` sigue enlazada a un SHA anterior; los reportes QA existentes se preservan, pero necesitan regenerarse para el candidato limpio y exacto. Los checks CI previos en `2090504a` no validan este árbol local modificado.
- La instalación local observada es `1.2.31`, flavor `docente-local`, con manifiesto `installed=true`; a las 22:59 del 02-12 fallaron con `HttpRequestException` los GET a API `/api/salud/live`, API `/api/version`, UI `/` y broker `/api/status`. No se actualizó ni se modificaron datos instalados. `JWT_SECRETO` fue visto como configurado en el `.env` instalado sin registrar su valor; el cliente OAuth Desktop puede operar sin `GOOGLE_CLASSROOM_CLIENT_SECRET`, pero no se ha probado una sesión Classroom real en la candidata.
- Classroom E2E real sigue sin evidencia: la última lectura del cliente API local indicó `authenticated=false`/permisos vacíos y el diagnóstico previo registró 401. Las pruebas mock y sintéticas no cuentan como conexión real. La rotación del secreto OAuth más antiguo fue autorizada por el usuario, pero no se ejecutó; no se debe forzar consentimiento ni modificar calificaciones.
- **Decisión actual: No-Go.** El progreso local está avanzado, pero faltan commit/PR, CI/CodeQL/Installer E2E sobre el SHA final, QA y evidencia versionada frescos, Classroom live de solo lectura, la publicación con checksum/firma y la actualización/verificación de la instalación local a `1.2.32`. La runtime local sigue sin responder. No se publica ni se declara actualizada la instalación hasta cerrar esos gates.

## Revalidación local: 2026-12-01

- La candidata permanece en `1.2.32`; esta corrección no eleva versión. El worktree parte de `main` en `660717abab2fe2d350e79d89f511fe2c4a71d4f9`. El último instalador CI observado corresponde a un SHA anterior, así que no valida esta revisión.
- La instalación es `1.2.31`; en esta comprobación GET, API `4000`, UI `4173` y broker `4519` no respondieron. No inicié ni reparé el runtime. El release público observado sigue en `hub-v1.2.29`.
- El bundle instalado y la configuración fuente vinculan Classroom al cliente público `g285…`; en Google Cloud Console, solo lectura, aparece como tipo Desktop y con dos secretos habilitados. `.env` instalado no tiene secreto Classroom. La guía de Google indica que Desktop es cliente público, admite `client_secret` opcional y no admite autorización incremental: https://developers.google.com/identity/protocols/oauth2/native-app. No leí, creé ni deshabilité secretos.
- El error observado `client_secret_missing` no queda explicado solo por la ausencia de secreto: el cliente es Desktop y el secreto es opcional. Su causa exacta aún requiere una conexión OAuth en vivo; no ejecuté consentimiento ni lecturas de Classroom.
- El parche elimina `include_granted_scopes` y conserva `prompt=consent` solo cuando falta un refresh token activo reutilizable del mismo sujeto. TDD: rojo con 2 fallas esperadas; verde con 23/23 pruebas focales. `test:classroom:audit:ci` pasó backend 36/36 y frontend 37/37; backend lint, typecheck y `version:check` pasaron.
- La promoción estable sigue No-Go: requiere QA/coverage fresca y gates para el SHA corregido, instalador firmado para ese mismo candidato y evidencia Classroom real. No publiqué ni actualicé la instalación.

## Revalidación local: 2026-12-01; estado remoto consultado durante esta sesión

- La candidata del producto permanece en `1.2.32`; no se elevó la versión por estas correcciones. La PR #337 está abierta contra `main`; el remoto apunta a `80c4f7481ebb0e2de67ce3e1263cdddeae331e3d` y `main` a `514b6f63f0b0f3e45fd13c9b5ed3551ef596e06d`. El checkout contiene correcciones locales aún no subidas para dos gates.
- Para `80c4f748`, Core Security/Compliance, Core Frontend, Core Backend/Portal, Core Contract/Docs/Gov, CodeQL, Antivirus Gate y Extended Funcionales pasaron. Core Perf/Arquitectura falló en tres pruebas de `module-contract-check.test.mjs`: los fixtures temporales heredaban `GITHUB_BASE_REF=main` y trataban de leer refs Git desde directorios sin `.git`. Los presupuestos de rendimiento estándar y negocio pasaron. La regresión se reprodujo en local (3 fallos) y pasó en 31/31 al aislar `baseRef` solo para fixtures; `qa:module-contracts:check` y `qa:clean-architecture:strict` también pasaron con `GITHUB_BASE_REF=main`.
- `Installer Windows Build` falló en el E2E después de capturar la pantalla de ejecución: `Get-WindowTextSnapshot` lanzó `ElementNotAvailableException` al enumerar UI Automation sobre una referencia WPF obsoleta. El log no demuestra que el upgrade del producto haya fallado; la E2E abortó antes de confirmar el estado terminal. El runner ahora reacquire el HWND y reintenta esa excepción hasta tres veces, propagando el fallo si persiste. `test:installer-hub:contract` pasó localmente (203 pruebas aprobadas, 12 skips) y `test:installer-hub:lifecycle` pasó 31/31. En esta última también se corrigió un falso positivo que rechazaba un `spa.traineddata` local no versionado; se verificó su estado en el índice Git y el archivo se conservó. Falta ejecutar el nuevo SHA en CI Windows. El artefacto firmado de `main` del run 46581340768 corresponde al SHA anterior `514b6f63`, por lo que no demuestra la instalación de esta candidata.
- Las cuatro auditorías npm de la rama corregida y el gate `npm audit --omit=dev --audit-level=critical` pasaron con cero vulnerabilidades; el Core Security/Compliance remoto también pasó en `80c4f748`. GitHub notificó cuatro moderadas en la rama predeterminada, estado separado mientras la PR no se integra.
- La instalación efectiva está en `C:\Users\evega\AppData\Local\EvaluaPro`, flavor `docente-local`. Los manifiestos `config/app-version.json` y `config/hub-version.json`, y `GET /api/version`, reportan `1.2.31`. Broker `4519`, API `/api/salud/live` y `/api/version`, y UI `4173` respondieron HTTP 200; sus listeners pertenecen al Node embebido de esa instalación. La API anuncia `build.commit=local` y `build.id` vacío, así que aún no hay identidad de build verificable entre UI/API. No se inició ni reparó el runtime.
- El preflight autenticado con `classroom:pull` respondió API `1.2.31`, permiso satisfecho, `conectado=false` e `identidadCoincidente=false`; la última sincronización registrada sigue en `2026-11-09T23:27:37.354Z`. No se leyeron cursos/notas ni se hizo importación/escritura. La advertencia OAuth de Google queda pendiente de decisión del usuario. El gate oficial de promoción exige evidencia Classroom real ligada a la candidata, por lo que los mocks no la sustituyen.
- La cobertura reportada para `821a0e3a` corresponde a un árbol previo, no al SHA de esta candidata. El manifiesto QA existente también es anterior (`e5efba7f`, generado el 2026-11-06). Hace falta producir QA/coverage fresca y el instalador firmado en la rama/candidata que finalmente se promueva.
- **Decisión de release: No-Go.** Los dos fallos están corregidos localmente, pero su nuevo SHA aún debe pasar en CI, incluida la E2E Windows. También faltan QA/coverage fresca e instalador firmado para la candidata exacta y evidencia Classroom real de acuerdo con el gate estable. Después deben ejecutarse la promoción oficial, verificar checksum/firma/assets públicos y actualizar/validar la instalación local a `1.2.32` con versiones y build identity alineadas.

## Historial de verificaciones anteriores

Las notas siguientes se conservan como bitácora. Se registraron antes de la última revalidación y pueden describir estados ya superados; para el estado actual prevalece la sección anterior.

## Corte verificado: 2026-11-30

- La última release estable pública reportada por GitHub es
  [`hub-v1.2.29`](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v1.2.29),
  publicada el 2026-11-23 desde el SHA `79dcd7052de889439895e33ea6256ae0687303dd`.
- Incluye el instalador firmado `EvaluaPro-InstallerHub-docente-local-v1.2.29.exe`,
  checksum SHA-256 y manifiesto.
- La rama `main` consultada apunta a `6b838fdba199b094596c6093a0125d38369b3c1d`.
- El checkout declara `1.2.32` como candidata para un conjunto significativo de
  estabilidad, identidad de build, versión única app/Hub y compatibilidad OMR.
  Aún no está promovida ni publicada. La instalación actual declara `1.2.31`
  alineado en `package.json` raíz, backend, `app-version.json` y `hub-version.json`;
  `logs/installation.manifest.json` confirma perfil `docente-local`, aunque falta
  el manifiesto en la raíz. Los GET de preflight no conectan con API `4000` (`/api/salud/live`), UI
  `4173` (`/`) ni dashboard `4519`; no hay listeners activos en esos puertos. El `.env` instalado sí contiene
  un `JWT_SECRETO` no vacío (se verificó su presencia sin leer ni mostrar el valor);
  esto confirma configuración en disco, pero los endpoints están fuera de línea y
  no permite afirmar autenticación live. Las pruebas del loader de runtime pasan
  11/11. La importación de la configuración instalada confirma `production`,
  `docente-local`, `jwtConfigured=true` y que no se usa el fallback de desarrollo.
  Un intento único de abrir el AppHost terminó sin levantar API/UI: el log redacted
  registra que el guard encontró una ventana superior de otra instancia (PID 33656)
  y cerró la duplicada; el lock del dashboard conserva PID 2088, que no aparece activo,
  y el puerto 4519 está cerrado. Otro inicio del launcher `prod` solo registró la
  inicialización del UpdateManager y tampoco dejó servicios escuchando. Logs históricos
  registran GET `/perfil` con HTTP 401: eso indica que esa petición no tuvo una sesión
  aceptada en ese momento, no que falte la clave JWT de firma. No se borraron locks ni
  se reinició el stack; recuperar la instancia requiere resolver el owner/estado de la
  ventana mediante el AppHost, separado de la configuración JWT.
  El cierre local de cobertura
  más reciente reutilizó los 76 blobs de lotes que ya habían pasado, regeneró
  el blob de plantillas tras corregir una aserción probabilística (9/9 pruebas
  con cobertura, 79.61 s) y fusionó los 77 blobs con exit 0; no repitió el runner
  backend integral desde cero. Portal coverage pasó 11/11 archivos y 32/32
  pruebas; frontend coverage mínimo pasó con 79.14% de líneas. La suite PDF
  visual pasó 42/42 en ejecución normal y 42/42 con cobertura verbose+blob
  (608.67 s). La ejecución completa de `test:backend:ci` terminó con
  `BACKEND_CI_EXIT=0`. Los gates locales
  de rendimiento pasan: `perf:check` verifica 4 presupuestos y
  `perf:check:business` verifica 6. El perfil business cubre rutas autenticadas
  del mismo producto Docente. Los collectors aíslan la configuración de prueba y
  usan bases efímeras; no leen ni copian secretos de producción. La sesión
  Classroom respondió 401. Aún falta CI completamente verde para un único SHA
  candidato, artefacto firmado, evidencia QA fresca y E2E aislada de instalación,
  actualización, preservación de datos y rollback. La primera ejecución de CI para
  `d059caf9c06b118026ef4a4ba170d889345fa210` falló en `docs-check`: `routes-check`
  no reconocía el validador multipart explícito de los nuevos endpoints XLSX. El
  gate señaló `rutasAnaliticas.ts`; se agregó validación nombrada del archivo y
  pruebas focales. En `1bbbb9a201e8fd732c28bd67ae3426bf7b6c4d44`, los gates Core y el
  build del instalador Windows pasaron, pero `Extended Funcionales` falló porque su
  E2E esperaba siempre el enlace de respaldo aunque el popup se hubiera abierto; además,
  CodeQL reportó sanitización XML incompleta en `servicioPlantillaCalificaciones.ts:66`.
  La E2E ahora fuerza el popup bloqueado y pasó 1/1 local en Edge; el lector XLSX ahora
  rechaza markup inválido en nodos y ancestros; las regresiones TDD y controles válidos
  pasan 10/10.
  También se detectó que el selector backend no tenía perfil para el lector XLSX
  y, ante su cambio, iniciaba los 77 lotes. Se añadió un perfil focal compartido
  para la suite de plantilla; el test del selector falló primero con `related` y
  pasó después en 23/23 contratos del runner. Con `BACKEND_TEST_CHANGED_FROM=HEAD`,
  `test:backend:ci` ejecutó la selección focal (10/10). El intento anterior de
  suite completa local se detuvo en sus primeros lotes por `EACCES` de loopback
  en pruebas CORS/Multer y timeout de 60 s en `arranqueApiDocenteLocal`; no cuenta
  como gate backend completo. Estos cambios aún requieren commit y CI exacto del
  nuevo SHA. No se ha publicado ni promovido la candidata.
  La cobertura diferencial ahora combina diff confirmado, índice, worktree y
  fuentes nuevas; si Git falla o algún archivo no tiene perfil, cae al plan completo
  en vez de declarar `skip` o usar dependencias amplias. Las regresiones fueron rojas
  por excepción/falso `skip` y quedaron verdes; contratos de ambos runners 26/26, backend focal 10/10
  y cobertura XLSX focal exit 0. Esto valida la selección focal, no reemplaza la
  corrida completa de cobertura.
  La huella generada del evaluador OMR fue regenerada y su verificador pasó; no
  cambió el comportamiento de calificación. Por ello esta candidata sigue No-Go.
  Las correcciones de esta candidata conservarán `1.2.32`; no se elevará otra
  versión para cada arreglo. En la consulta previa a GitHub no se encontraron
  tags/releases `1.2.31` o `1.2.32`; verificar el estado remoto de nuevo antes de
  promover.
- El CI de `09ac612d8747b37ea8df48032d32e059f0bcab46` detectó que el fixture del
  recorrido integral importaba reactivos sintéticos e intentaba pasarlos a
  revisión sin registrar la verificación semántica exigida por SPEC-152; el API
  respondió 409 correctamente. Se corrigió solo el fixture para leer la versión
  vigente, registrar una verificación ligada a `contentHash` y revisar las cinco
  opciones antes de revisar/publicar. La prueba de contrato backend pasó 1/1 y el
  E2E integral pasó 1/1 local en Edge con datos aislados. Falta ejecutar CI sobre
  el SHA del arreglo; la candidata permanece No-Go y conserva `1.2.32`.
- El preflight Classroom disponible respondió 401; por tanto no existe evidencia
  de E2E real para esta candidata. Los tests y mocks no satisfacen ese requisito.
- En CI para `1d4c65a1d9ab0b7e6fc839a54d874c93f80fd0c0`, el gate backend falló en
  `omrJobsWorkflow.test.ts`: la prueba de copias compartidas esperaba que dos
  exámenes siempre tuvieran variantes incompatibles. La política `shared` conserva
  el orden de opciones de reactivos comunes, pero la selección/orden/cantidad de
  preguntas puede variar y dos mapas pueden coincidir. Se actualizó SPEC-128 y los
  avisos UI para reflejar el contrato aprobado por SPEC-068/156. El test ahora
  invalida explícitamente la evidencia firmada del destino para verificar el
  rechazo seguro sin depender de una colisión aleatoria. Prueba backend focal
  1/1, pruebas UI 37/37 y WCAG 103/103 pasan localmente; falta CI del nuevo SHA.
  Esta corrección conserva `1.2.32`; no se publicó ni promovió una release.

## Qué cuenta como release completa

La existencia de una versión en `main`, un tag, un borrador o un EXE local no basta
para declarar una promoción estable. Verifica:

1. Los workflows requeridos terminan satisfactoriamente para el mismo SHA completo
   candidato.
2. La release pública contiene el instalador `docente-local`, su checksum,
   manifiesto y firma verificable.
3. Se descarga el instalador publicado, se comprueba el checksum y se ejecuta la
   E2E completa de instalación y actualización en un entorno aislado.
4. La E2E confirma arranque, funciones docentes, actualización a la versión nueva
   y conservación de los datos de prueba.
5. La evidencia de Classroom acredita el E2E real de solo lectura y corresponde
   a la misma versión y SHA. Los mocks no cuentan como conexión con Google.
6. El resultado, SHA, asset y resumen reproducible quedan registrados en
   `docs/release/evidencias/<versión>/`.

Si una gate externa requiere recuperar la sesión, consentimiento de Google o
secreto que no esté disponible, la publicación se mantiene No-Go hasta obtener
esa evidencia por la ruta autorizada.

## Referencias de fuente de verdad

- [Versionado](VERSIONADO.md) define la fuente canónica y el ciclo SemVer.
- [Política de tags y releases](TAGGING_POLICY.md) define formato y promoción.
- [Release gate estable](RELEASE_GATE_STABLE.md) define criterios de promoción.
- [Changelog](../CHANGELOG.md) describe el contenido del código.
- [Releases de GitHub](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases)
  muestra lo realmente publicado.
- `docs/release/evidencias/` conserva resultados históricos.

Las evidencias históricas no prueban el estado de una release posterior. Revisa
la release y los assets públicos antes de iniciar una instalación.

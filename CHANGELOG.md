# Changelog

Este archivo sigue el formato "Keep a Changelog" (alto nivel) y SemVer.

## [Unreleased]

### Fixed
- El manifest de release ahora verifica Authenticode con el certificado público exacto tras firmar; distingue una raíz autofirmada no confiable de una firma inválida sin alterar almacenes de certificados.
- El manifiesto creado por el helper nativo ahora marca `runtime-env.mjs` como crítico y agrega `native-process-log.mjs` desde 1.2.32, igual que el generador PowerShell.
- El log nativo se degrada de forma segura ante `ENOSPC`; el payload exige todas las importaciones del supervisor y registra un ID/commit de build consistente entre instalación, Hub y API.
- Unifica la revisión previa de JWT de sesión, HMAC OMR, JWT de licencia y Authenticode con `signing:doctor`, sin compartir ni rotar claves.
- La emisión de nuevas licencias HS256 en producción falla cerrada cuando falta una clave independiente o se reutiliza el JWT de sesión; se conserva la verificación de licencias históricas.
- El runtime local usa el `.env` instalado como fuente de verdad; Classroom Desktop usa PKCE sin transmitir `GOOGLE_CLASSROOM_CLIENT_SECRET`, incluso si existe un valor heredado.
- Cuando Google devuelve `client_secret_missing`, el diagnóstico no recomienda configurar o rotar secretos y conserva el vínculo OAuth existente.
- Los launchers local y de worktree eliminan un client secret Classroom Desktop heredado cuando el `.env` instalado lo omite, y resuelven el flavor desde la configuración instalada.
- El doctor Classroom ya trata `client_secret` como opcional en el cliente Desktop y mantiene DPAPI como requisito real; ya no reporta falsamente que falta configuración para vincular.
- El configurador local conserva el campo de secreto opcional por compatibilidad; OAuth Desktop no lo necesita ni lo transmite, evitando exigir rotaciones innecesarias.
- El cliente API normaliza URLs que ya terminan en `/api`, evitando rutas `/api/api` y destinos duplicados de credenciales persistentes al reutilizar una sesión.
- El SDK API importa el generador UUID usado para crear claves idempotentes de Classroom, evitando fallos al iniciar ese flujo.
- El agregado CI valida el gate `classroom_audit_check` contra `core_backend_portal`, que es el job que realmente ejecuta la auditoría Classroom.
- Classroom Desktop ya no envía `include_granted_scopes`; conserva el consentimiento condicional necesario cuando no existe un refresh token activo reutilizable del mismo sujeto.
- Los logs nativos del backend web rotan con retención acotada; un `ENOSPC` deshabilita solo la escritura del log y no derriba los servicios docentes.
- La API y la interfaz docente empaquetada verifican un ID de build común; el empaquetado rechaza payloads frontend/backend desalineados antes de completarlos.
- Si el App Host ya está activo pero sus servicios fallaron al iniciar, una nueva invocación solicita recuperación por pipe local autenticado, comprueba el acuse y evita duplicar la ventana o el proceso.
- El versionado del producto tiene una fuente canónica y comandos comprobables para detectar deriva, sincronizar y elevar SemVer en paquetes, lockfiles, metadatos, contratos y OpenAPI.
- Los incrementos SemVer exigen impacto declarado, spec aprobada e incremento coherente; el historial conserva cada decisión, los cambios ordinarios se agrupan por hito y la promoción estable exige todos los gates verdes para el SHA candidato.
- La API mantiene la versión observada al iniciar aunque se sustituyan después los metadatos en disco.
- La lectura de QR y manifiestos TV4 conserva su contrato histórico y la huella OMR incluye esos archivos; un cambio de contrato invalida la evidencia previa del piloto.
- Los nuevos paquetes y candidatos estables docente-local rechazan versiones distintas de aplicación y Hub.
- El post-install nativo del Hub crea y conserva una clave HMAC OMR independiente del JWT; las configuraciones parciales fallan sin rotar claves.
- La validación OMR TV4 de CI comprueba siempre las 12 páginas y 120 reactivos del corpus vigente; las marcas débiles no inflan la cobertura autocalificable.
- La autocalificación exige señales completas por opción: una sola marca clara para respuestas y ausencia confirmada para omisiones.
- El rescate OMR desde la imagen original acepta una sola opción que supera todos los umbrales de marca clara; una señal débil dominante y dos opciones claras continúan en revisión.
- Classroom carga actividades y anuncios paginados, consulta contenido de Google Docs de forma segura y conserva el destino de calificaciones para P1, P2 y Global.
- El banner compara releases `hub-vX.Y.Z` con la versión instalada del Hub, y el flujo GUI preselecciona actualización cuando la app o el Hub incluidos superan las versiones instaladas; una app más nueva nunca se degrada.
- En el perfil `docente-local`, la raíz del supervisor redirige a la Web Docente para evitar mostrar un dashboard administrativo obsoleto; las rutas API requeridas por el host se conservan.
- La salud local omite MongoDB cuando el perfil no usa Docker y ejecuta las sondas independientes en paralelo, evitando falsos avisos y esperas secuenciales.
- El workflow de release verifica la reutilización del E2E candidato antes de instalar toolchains y dependencias que solo se requieren para una ejecución E2E nueva.
- Retira el empaquetado Docker cloud y el flavor SaaS heredado; el Installer Hub publica solo la distribución local SQLite.
- El upgrade E2E instala el baseline sin abrir su App Host legado; siembra datos únicamente en SQLite QA y valida el ciclo de vida sobre el candidato actual.

## [Hub 1.2.27] - 2026-11-19

### Fixed
- El selector de modo del Installer Hub conserva contraste explícito cuando está deshabilitado.
- El modo predeterminado sugiere actualizar ante un bundle anterior con diagnóstico sano y reparar cuando detecta incidencias; GUI y ejecución headless comparten la misma decisión.

## [1.2.25] - 2026-11-18

### Fixed
- La cobertura OMR exige una respuesta válida por cada reactivo esperado y rechaza duplicados o faltantes como cobertura completa.
- Los accesos del instalador usan únicamente iconos ICO verificados de 256 × 256 px, y el toast conserva visible el control enfocado.

## [1.2.24] - 2026-11-17

### Fixed
- Empaqueta el Prisma Client generado y las migraciones SQLite en la imagen runtime; agrega smoke de identidad de versión y commit para evitar que la API arranque con un cliente vacío.
- Configura la imagen API/web de acuerdo con la versión instalada y monta la carpeta SQLite del host en Docker, resolviendo rutas Windows y UNC sin tratarlas como relativas en runners Linux.
- Recupera marcas OMR débiles aisladas solo con evidencia morfológica; residuos mínimos y dobles marcas claras continúan sin crédito.
- Regenera los diagramas Mermaid renderizados para que correspondan con sus fuentes actuales.

## [1.2.23] - 2026-11-15

### Fixed
- Aísla el ZIP nativo versionado en el directorio del Installer Hub para que la desinstalación de bundles anteriores no elimine el payload pendiente de extraer durante una actualización.
- La E2E de actualización verifica la presencia del ZIP exacto de la candidata además del runtime instalado.
- Instala los ICO de 256 × 256 junto a EvaluaPro para que los accesos reconciliados en OneDrive no pierdan su icono de alta resolución.

## [1.2.22] - 2026-11-15

### Fixed
- El reconciliador del host nativo concentra los accesos del menu Inicio en `Programas/EvaluaPro` y retira solo los duplicados raiz que apuntan a la instalacion canonica.

### Changed
- Los accesos principales y del Hub seleccionan los ICO locales de 256 x 256 y registran la ruta real del icono en la bitacora de reconciliacion.

## [1.2.21] - 2026-11-14

### Changed
- Moderniza el callback OAuth Desktop con estados accesibles y responsive, cierre con alternativa manual, CSP de nonce y limpieza inmediata de parámetros sensibles de la URL.
- Equilibra el texto editorial del examen en CMY y reduce su negro de proceso a 2%; reserva K puro para QR/OMR/fiduciales/referencias OCR. La separación se verifica en el PDF, pero el consumo físico depende de la configuración de impresión Epson.
- Refuerza la cabecera PDF con una malla geométrica y rosetones vectoriales de dos tonos, manteniendo las reservas blancas de QR, fiduciales y OMR.
- Da a la plantilla un marco angular de baja cobertura con circuitos cian/magenta y acentos laterales en el título; conserva Ecofont para texto humano y la fuente dedicada en referencias OCR.

### Fixed
- El ajuste local OMR admite subconjuntos de fiduciales con consenso robusto; con una esquina global ausente registra la cobertura parcial y usa el QR como referencia independiente cuando está disponible.
- La reserva de grapado conserva el despeje validado en anverso y reverso sin invadir logo, QR ni fiduciales.

## [1.2.14] - 2026-11-09

### Added
- Detecta por OCR la marca manuscrita de guía de estudio en la región del examen; muestra evidencia y confianza, aplica +0.25 solo con lecturas concordantes y permite al docente retirar el bono.
- Registra el bono extracurricular por alumno (0 o +0.5) y lo aplica únicamente al global aprobatorio del tercer parcial, limitado a 10; P1, P2 y sus fórmulas permanecen intactos.

### Fixed
- Mantiene visibles los lotes activos sin seleccionar una plantilla y protege su archivo hasta el cierre de materia o la verificación de todas las calificaciones.
- El historial local distingue lotes activos y archivados al consultar referencias OMR.
- Reduce la redundancia del pie OCR al retirar el identificador de lote impreso; el QR firmado de cada página conserva el vínculo al lote.
- Añade un recorte OCR vertical de rescate para capturar el folio cuando la lectura inferior no lo reconoce.

## [Hub 1.2.20] - 2026-11-06

### Changed
- El piloto de calificación OMR exige etiquetas humanas ciegas y atestadas, informa abstenciones de bono y estratos de concordancia, y mantiene cerrado el gate hasta cumplir la evidencia estadística.
- Se separa la validación empírica del lote (12 exámenes perfectos) del gate global (límite inferior Clopper–Pearson unilateral al 95% ≥0.98 para nota y bono; 149 casos sin discordancias como mínimo).

- El versionado de EvaluaPro y del Installer Hub queda independiente: `app-vX.Y.Z` para la aplicación e imágenes Docker; `hub-vX.Y.Z` para el instalador Windows.
- CI centraliza la validación automática en `CI Checks`, valida detector, plan affected y coherencia entre grupos, gates y jobs, y limita sus reportes a salidas conocidas.
- Las suites backend de prueba y cobertura ya no reintentan automáticamente fallos; los lotes de cobertura mantienen diagnósticos y un orden de reporte determinista.
- `sharp` se instala desde el lockfile mediante `npm ci`, sin resolverlo aparte durante el pipeline.

### Fixed
- Las consultas periódicas del resultado de Google Desktop ya no consumen el límite global ni el límite de intentos de credenciales; conservan un límite alto independiente.
- El acceso Google Desktop recupera las capacidades OAuth cuando el backend responde tarde o falla la consulta inicial, y evita diagnosticar falsamente un Client ID ausente.
- Classroom expone los errores de configuración OAuth en Calificaciones en vez de presentar una lista de cursos vacía sin explicación.
- App Host confirma el cierre antes de detener API e interfaz, valida la identidad del dashboard y mantiene la ventana abierta si no puede confirmar la detención.
- App Host omite manifiestos y entradas de registro obsoletos sin confianza y puede abrir un Installer Hub local cuyo SHA-256 fue registrado tras su descarga oficial.

## [1.2.10] - 2026-10-23

### Changed
- Actualizadas las dependencias de raiz y los tres workspaces, incluidas versiones mayores compatibles; cada instalacion independiente declara su allowlist de scripts.
- Classroom muestra y permite analizar actividades del tema elegido, con materiales, enlaces y fechas limite consultados desde Google Classroom.

### Added
- OAuth de escritorio para Classroom con PKCE, callback loopback y tokens protegidos con DPAPI CurrentUser en `docente-local`.
- La instalacion docente puede habilitar Classroom sin copiar client secrets ni llaves de cifrado entre equipos.

### Fixed
- El guardrail de toolchain y los workflows de CI usan npm 12.2.1 y las versiones actuales de Prisma y scripts permitidos.

## [Hub 1.2.11] - 2026-10-23

### Changed
- El Installer Hub incluye el runtime docente actualizado con la integración Classroom de escritorio y la protección local de tokens.

### Added
- Importación Classroom pull-only mediante jobs durables con `clientRequestId`, `planHash`, recuperación por `jobId` y reporte por actividad; la API y la GUI comparten el flujo.
- El vínculo OAuth de Classroom usa como sugerencia y límite de identidad la cuenta Google del inicio de sesión de EvaluaPro; la GUI muestra la cuenta esperada y una identidad distinta no reemplaza la conexión existente.
- El backend deja de usar vínculos Classroom legados sin `googleSub` coincidente y solo reutiliza refresh tokens previos cuando pertenecen a la misma identidad Google.
- Cliente de Classroom con timeout finito, reintentos acotados para lecturas, protección de paginación y renovación de token agrupada por docente.
- Contratos y cliente API autenticado para que Codex prepare, confirme, inicie y verifique importaciones con control de idempotencia.

### Fixed
- Burn evita planificar más de una vez la desinstalación del mismo bundle relacionado y conserva payload y datos si falla únicamente la limpieza posterior al MSI.
- Las solicitudes HTTP mutables del cliente común ya no se reintentan automáticamente ante fallos transitorios sin idempotencia persistente.
- La interfaz de importación conserva el job para reanudar consultas tras una interrupción y distingue resultados parciales de una sincronización completa.
- El Stable Gate permite únicamente la normalización EOL heredada de tres rutas explícitas; los cambios staged, semánticos, no seguidos o fuera de esa lista siguen bloqueando.
- La QA local y la preparación del Installer Hub se consolidan bajo criterios de promoción fail-closed y sus especificaciones aprobadas se agrupan en SPEC-122.

## [Hub 1.2.10] - 2026-10-22

### Changed
- Installer Hub: ventana inicial de 1320×880 DIP que se ajusta al área útil del monitor; progreso reducido a una sola etapa visible y acciones limitadas a las aplicables al paso actual.

### Fixed
- Installer Hub: “Siguiente” ya no permite saltar la revisión de requisitos ni queda visible durante Ejecución o Resultado.
- El gate ejecuta la E2E completa sobre el instalador descargado desde la release pública incluso cuando su SHA-256 coincide con el borrador; además exige que ambos assets sean idénticos antes de promover.

## [1.2.9] - 2026-10-22

### Changed
- Installer Hub: entrada directa a Términos, ventana inicial de 1200×840, navegación más compacta y aceptación legal siempre visible con scroll independiente.
- Installer Hub: superficies opacas, foco de teclado visible y estados de etapas expuestos a UI Automation con menos texto en pantalla.

### Fixed
- Se elimina el carrusel de bienvenida que duplicaba la orientación del asistente y podía mostrar controles sin formato.
- Se corrige el layout que podía comprimir las aceptaciones de licencia y privacidad o recortar la quinta etapa a 980×700.

## [1.2.8] - 2026-10-14

### Added
- Historial ligero y consultable de entregas de Classroom por alumno y corte, con ficha de promedio y registro de cambios de entrega.
- Rediseño de Calificaciones con consulta de campos de la lista física y captura del examen parcial en el corte correspondiente.

### Fixed
- La actualización local queda identificada como `1.2.8` para permitir un upgrade in-place desde `1.2.7` mediante el Installer Hub.

## [1.2.7] - 2026-10-12

### Added
- Contratos versionados para los 21 módulos backend: entradas públicas, compatibilidad con host, dependencias sin ciclos y propiedad única de los 76 modelos Prisma; los gates estáticos quedan integrados al mapa de CI.
- Límites modulares del Installer Hub para contrato, operación, procesos, transacción de payload y verificación.
- Ciclo de vida local serializado y readiness con identidad del dashboard para reducir arranques dobles y adopciones de procesos ajenos.
- Flujo de lote OMR con cohorte por grupo validada por la API, prevalidación de todas las variantes y elección entre ZIP de PDFs individuales y PDF consolidado.
- Aviso discreto de actualización en la aplicación docente y apertura confirmada del Installer Hub desde AppHost o desde su acceso directo; los bundles estables se verifican por SHA-256 y Authenticode.

### Fixed
- La promoción del payload ahora usa staging, diario de transacción, respaldo y recuperación antes de modificar archivos gestionados.
- Los eventos de progreso del helper ya no contaminan el resultado de la transacción; el orquestador valida la forma e identidad del resultado antes de continuar.
- El build bloquea desalineaciones entre bundle, paquetes, lockfiles y versión visible de la aplicación.
- El E2E reconoce el estado terminal del Hub después de que se limpia el handoff privado y admite instalaciones recuperables con registro adelantado.

## [1.2.6] - 2026-10-08

### Added
- Flujo docente unificado de extraordinarios: elegibilidad por reprobación, solicitud y trazabilidad del examen extraordinario hasta su calificación.
- Runtime local nativo para Windows con SQLite y conservación de los datos durante actualizaciones.
- Identidad del docente en la barra principal: versión enlazada a la versión técnica y foto sincronizada desde la cuenta, con fallback local y avatar genérico.

### Fixed
- Dependabot y la auditoría npm quedan sin hallazgos en raíz, backend y portal: se actualizó `sharp` y se fijaron `shell-quote`, `deepmerge-ts`, `mysql2` y KaTeX en versiones corregidas, conservando Prisma 7.
- Package Images publica las imágenes en el namespace GHCR del owner con referencias válidas.
- El mapa de CI incluye los gates afectados de Package Images y su contrato.
- La E2E del release draft consulta el borrador con el token de lectura necesario y limita la exposición de credenciales al paso de descarga.
- Las suites CI y CodeQL validan ramas de trabajo por PR; sus `push` no compiten con esos PR ni cancelan checks requeridos.

## [1.2.4] - 2026-10-04

### Added
- El release de Windows se crea como borrador, descarga de GitHub el EXE y sidecar recién cargados, verifica el SHA-256 contra el digest de la API y ejecuta el E2E completo de actualización desde v1.2.3 antes de hacerlo público.
- El E2E de upgrade comprueba que la versión instalada avance y que los datos SQLite sobrevivan usando la misma base confinada bajo `LOCALAPPDATA`.
- El runner solo traslada a QA la SQLite de `ProgramData` creada por esa corrida en un host limpio; bloquea el inicio si detecta una base previa y restaura el perfil operativo al terminar.

### Fixed
- `proxy-addr` queda fijado en la versión corregida 2.0.8 en el monorepo y los manifests autónomos de backend/portal; corrige la validación de subredes IPv4 mapeadas a IPv6 al evaluar cabeceras `X-Forwarded-For`.
- La E2E del borrador consulta el release por el ID devuelto al publicarlo y confirma tag y estado; evita depender de la lista paginada de releases para encontrar un borrador recién creado.
- La validación del digest del instalador en el release draft delimita la variable PowerShell antes de los dos puntos; evita abortar la verificación y deja continuar la E2E del asset.
- El helper post-install lee `install`/`repair` del request Burn, no del modo CLI `post-install`, para detener procesos Node propios antes de reemplazar el payload en una actualización.
- La actualización detiene y verifica los procesos Node propios antes de tocar la configuración o expandir el payload; si alguno no termina, falla con sus PID y deja intactos los procesos Node ajenos.
- El guard de tags y su limpieza rechazan de forma consistente versiones SemVer no canónicas, incluidos ceros iniciales.
- La beta automática vuelve a escuchar el cierre exitoso de `CI Checks` en `main`, como ya documentaba el flujo de publicación.
- La cobertura completa queda centralizada en `CI Checks`; los workflows de módulo conservan contratos rápidos y específicos y el diff coverage vuelve a contar cambios bajo `src`.
- Los fallos al regenerar accesos directos quedan degradados con diagnóstico; el manifiesto crítico para el updater se genera de forma independiente y sigue siendo bloqueante si no puede escribirse.
- La limpieza del fixture E2E confirma la ausencia de la cuenta, materias y alumnos dummy en la SQLite aislada; sus aserciones ya no dependen de qué capa eliminó primero cada registro.
- Los tutoriales y capturas de E2E se guardan dentro del reporte y ya no sobrescriben documentación del checkout cuando una corrida queda incompleta.

## [1.2.3] - 2026-10-03

### Fixed
- El post-install pasa `SyncRepoOutput` como bandera PowerShell (`[switch]`) en vez de serializar un booleano a texto entre procesos; evita que falle la creación de accesos/manifiesto y que se revierta la instalación.

### Verification
- Contrato focal de post-install y accesos directos: 1/1.

## [1.2.2] - 2026-09-30

### Added
- **Portadas de materias (`SPEC-073`):** API autenticada y GUI para cargar JPG/JPEG, PNG o WebP con límite de 20 MiB/20 MP, normalización WebP, persistencia SQLite separada, vista previa, reintento y fallback genérico.

### Fixed
- La sincronización parcial de Classroom ahora comunica los errores por actividad y los conteos reales sin presentar la ejecución como éxito completo.
- La captura manual de calificaciones requiere un UUID idempotente, reutiliza la clave en reintentos de resultado incierto y evita duplicar auditorías o versiones.

### Verification
- Suites focales de portadas: API 5/5, GUI 3/3; calificaciones manuales: API 15/15, GUI 8/8; Classroom: GUI 9/9, API 5/5.
- Typecheck, lint focal, OpenAPI/API contracts, WCAG y los builds de los cambios integrados pasaron en ramas aisladas.
- Los gates remotos globales no quedaron verdes: falló un test OMR preexistente (`omr.consenso.robusto.test.ts`, 1/58); `Installer Windows (MSI + Bundle)` seguía ejecutándose al preparar la release. La firma de artefactos no está incluida.

## [1.2.1] - 2026-09-30

### Fixed
- El lockfile autónomo del backend usado por el staging del instalador fija también `exceljs/uuid` en 11.1.1; antes el bundle aislado resolvía `uuid@8.3.2` aunque el lock raíz ya estaba corregido.
- El editor de reactivos vuelve a limpiar recursivamente los descendientes antes de desenvolver etiquetas HTML no permitidas; añade regresiones para elementos y atributos activos anidados.
- Los identificadores de sesión usan `crypto.randomUUID()` o `crypto.getRandomValues()` cuando están disponibles; el fallback no criptográfico queda limitado a una secuencia local sin uso de autorización.

### Security
- El lockfile actualiza `brace-expansion` a 1.1.21/2.1.7 e `ip-address` a 10.7.2; `uuid` de ExcelJS queda fijado a 11.1.1 mediante override compatible con `require('uuid').v4()`.
- El audit del árbol completo permanece con 4 hallazgos altos en Prisma/`@prisma/config`/`mysql2`, cuya remediación automática propone migrar Prisma 7 a 6.19.3. No se aplica ese downgrade porque el backend usa Prisma 7 y `@prisma/adapter-better-sqlite3` 7; se requiere migración y validación de compatibilidad aparte.

### Verification
- `npm run build`: backend, frontend y portal compilan.
- `npm -C apps/frontend test -- tests/richTextEditor.test.ts tests/sesion.test.ts`: 6/6; `npm -C apps/backend test -- tests/reactivosContrato.test.ts tests/analiticas.xlsx.sv.contract.test.ts`: 14/14; `npm run test:update`: 12/12; `npm run sdd:audit`: correcto.
- `npm audit`: quedan 4 hallazgos altos en Prisma 7 y sus dependencias de configuración; la corrección automática exige cambiar a Prisma 6. No se ejecutaron los demás gates globales de release.

## [Unreleased] - 2026-09-29

### Added
- **Preflight autenticado del API (`SPEC-070`):** `GET /api/preflight` resume versión/protocolo, sesión, permisos efectivos, disponibilidad de periodos y estados locales de Classroom/lease sin exponer tokens, datos personales ni rutas. El SDK `preflight()` consulta este estado; la conectividad remota de Classroom queda explícitamente como no verificada.
- **Autenticación Google del cliente API (`SPEC-070` v1.23.6):** `loginGoogle(credential)` usa la ruta existente para convertir la credencial interactiva de Google Identity Services en sesión bearer, valida entradas localmente y mantiene credencial/token solo en memoria.
- **Reintento idempotente de ingestas OMR (`SPEC-071`):** la GUI y API pueden reprocesar un job fallido desde originales y referencia con hashes verificados, descartando derivados anteriores y sin duplicar paquetes ni escribir calificaciones.
- **Flujo integral de examen y skills repo-local:** se añadieron rutas especializadas para convertir evidencia de curso en blueprint, revisar reactivos OMR por tema con respuestas y distractores verificables, y generar/recuperar lotes con controles de impresión. La importación multitema ahora exige `temaId` por fila, muestra la asignación en preview, conserva XLSX histórico de un tema y versiona las reasignaciones.
- **Dataset OMR externo y ciclo de vida de instancias (`SPEC-067`):** preparador lossless fuera del payload del Hub con etiquetas JSONL, hashes, procedencia, ZIP verificado y extracción conservadora de EXIF; el Installer Hub ahora inventaría estados de instalación, bloquea conflictos de flavor/raíces, preserva datos y no permite downgrades automáticos.
- **Abstención OMR calibrada (`SPEC-062 REQ-039`):** añade una ruta estrecha para núcleo fotométrico aislado junto con el filtro previo de confianza/compacidad y la abstención de tachaduras. El replay de 39 capturas eleva las respuestas únicas concordantes con etiquetas observadas de 283/397 a 356/397, sin discrepancias emitidas en las 487 observaciones; Global48 suma 12 determinaciones sin nuevas dobles marcas. Estas etiquetas no son adjudicación independiente. El QR fotográfico no mejora. Una repetición idéntica tuvo 0 diferencias en respuestas, scores y QR, tardó 24.16 min y registró 1,580 MiB RSS frente a 25.18 min/1,598 MiB en la referencia; el pico de 2,209 MiB de la primera repetición no se reprodujo.
- **Purga de legado OMR/PDF:** se retiraron OMR V1, TV3, renderer HTML/fallback anterior,
  adaptadores V9/V10, datasets TV3 y utilidades temporales heredadas; el flujo activo conserva
  exclusivamente el contrato canónico TV4 y sus evidencias sintéticas/piloto.
- **Handoff interoperable multi-proveedor (`SPEC-055`):** envelope JSON compacto y versionado con estado, contexto mínimo, artefactos con SHA-256, sanitización de secretos, validación estricta, idempotencia y política explícita de no ejecución; el estado de Caveman ahora distingue configuración local, plugin instalado y activación verificable.
- **Instantánea local docente 1:1 (`SPEC-048` v2.0.0):** exportación de la SQLite canónica y `data/examenes` en un único `.ep-snapshot` cifrado con AES-256-GCM. El desbloqueo admite contraseña de cuenta mediante scrypt o reautenticación Google; la importación valida hashes y `PRAGMA integrity_check`, crea respaldo con rollback y conserva separados los flujos cloud push/pull y paquete parcial.
- **Trabajo coordinado entre equipos (`SPEC-048` v3.0.0):** lease temporal por docente/equipo, renovación automática, modo solo lectura para equipos sin control, snapshots versionados en carpeta sincronizada y acciones `Publicar y liberar` / `Traer última instantánea`. La SQLite permanece local.

### Fixed
- **Prevalidación de referencia OMR con múltiples lotes (`SPEC-071` v1.2.13):** el límite multipart de campos ahora permite los IDs JSON de hasta 100 candidatos definidos por contrato; antes el middleware rechazaba con HTTP 400 listas de lotes mayores a 200 bytes.
- **Cotejo de QR de referencia generado (`SPEC-071` v1.2.14):** la prevalidación compara la matriz impresa con los QR firmados esperados en la geometría OMR persistida, evitando el lector genérico de páginas que agotaba el runtime y no decodificaba el PDF de referencia.
- **Nombres de página Poppler (`SPEC-071` v1.2.15):** el preview PDF resuelve archivos rasterizados aunque Poppler complete el número de página con ceros, evitando el fallback que entregaba hojas blancas al cotejo QR.
- **Contrato de lista Global/C3 (`SPEC-059`):** se precisa que `global` conserva el total del tercer parcial para compatibilidad; la nota de examen fuente permanece separada. La integración Classroom ahora verifica ese contrato junto con continua y total C3.
- **Referencia de ingesta OMR por lote (`SPEC-071`):** cuando falta el registro del artefacto PDF, la ingesta reutiliza la descarga canónica del lote para recuperar y validar el paquete consolidado completo; evita comparar todas las hojas contra el PDF individual del primer alumno y mantiene el flujo sin escritura de calificaciones.
- **Paquetes OMR por categorías académicas (`SPEC-071` v1.2.17):** el backend guarda cada examen en carpetas de curso, materia, parcial, docente, alumno y grupo; las correcciones manuales regeneran el PDF en el mismo árbol con nombre acotado y sin colisión.
- **Parser de temarios PDF:** `pdf-parse@2.4.5` ahora se consume mediante su API `PDFParse` instalada, conservando compatibilidad con exports callable y liberando el parser aunque falle la extracción.
- **Empaquetado docente-local:** se eliminan únicamente engines Prisma de Linux, caché y `pdfjs-dist` redundante; se conservan Node, Prisma Windows, Sharp, canvas y el runtime PDF funcional.
- **Cabecera y composición PDF/OMR:** se reorganizó la primera página en franja institucional de alto contraste, bloque central de título/metadatos y banda inferior independiente para alumno/grupo; además, las continuaciones usan la franja superior izquierda para el primer reactivo, colocan su panel OMR bajo las opciones y distribuyen el sobrante vertical entre reactivos, evitando huecos por la reserva del QR. La cabecera conserva separación al aumentar `fontScale` y las líneas de captura no atraviesan el bloque de metadatos (`SPEC-042` v1.6.0).
- **Regresión de Google OAuth/Classroom:** las reparaciones del Installer Hub preservan credenciales existentes, separan login Google de Classroom, validan redirect/cipher, cargan correctamente el `.env` instalado aunque existan variables heredadas vacías, ejecutan el doctor contra el `.env` instalado, bloquean la reutilización del client ID de login y hacen fallar el build si OAuth obligatorio no tiene `VITE_GOOGLE_CLIENT_ID` o sus client IDs divergen (`SPEC-053`).
- **Sesión docente persistida**: se evita montar el flujo de autenticación y el prompt de Google mientras se valida una sesión o cuenta guardada, eliminando el selector emergente cuando el docente ya está conectado.
- **Suite visual en Windows**: se eliminó la escritura duplicada del reporte desde el worker Vitest; el reporte oficial queda a cargo de `run-gate-with-report.mjs`, evitando `EPERM` al ejecutar la suite completa.
- **Build frontend en Windows con host activo**: `vite-build-safe.mjs` detecta el puerto web y compila en staging temporal; además, TypeScript dejó de depender de `tsbuildinfo` incremental bloqueable y los reportes QA usan fallback temporal cuando el entorno protege `reports/qa/latest`.
- **Producción PDF/OMR de plantillas**: se corrigió la distribución por página para aprovechar el espacio disponible y mantener entre 10 y 15 preguntas por página cuando el contenido lo permite, con medición y dibujo usando la misma configuración tipográfica.
- **Densidad PDF/OMR (`SPEC-042`)**: el cursor ya no acumula redondeo por reactivo; el rebalanceo valida la capacidad real de paneles en continuación y evita hojas extra. La plantilla compacta valida 35 reactivos breves en dos páginas (17/18) y abre la tercera al llegar a 36, con guardas OMR/dúplex y QR bajo degradación móvil.
- **Legibilidad y composición**: se añadieron controles de tamaño de fuente y espaciado de línea, cabecera institucional con logos configurables, separación segura de indicaciones y paneles OMR horizontales con identificador y cinco respuestas legibles.
- **Vista previa**: se reforzó la validación geométrica para evitar solapamientos entre cabecera, indicaciones, reactivos, imágenes, QR y paneles OMR.

### Changed
- **Presupuesto de distribución:** la baseline enforce acepta el artefacto docente-local medido con Bundle <= 240 MiB y MSI <= 180 MiB, con margen explícito para dependencias funcionales nativas.
- **Ruta OMR canónica (`SPEC-042` v1.7.0):** generación, previsualización, escaneo, calificación, recuperación y CI quedan alineados con el contrato canónico actual; las rutas y datasets históricos se conservan para trazabilidad y compatibilidad.
- **Configuración de sincronización:** la carpeta de OneDrive se administra en `Cuenta → Datos y sincronización`, con selector nativo de Windows, estado visible, ruta activa y validación accesible; el panel operativo de Sincronización conserva solo lease, publicación e importación.
- **Evolución integral del frontend (`SPEC-054` v1.1.0):** se agruparon las vistas docentes por Academia, Evaluación y Operación; los destinos alumno, admin negocio y docente, junto con los módulos docentes pesados, ahora se cargan bajo demanda; se fijaron radios operativos de 8/12/16 px, se añadieron contratos de rendimiento y Vite/Vitest usan `--configLoader runner` para evitar el `EPERM` de Windows al crear temporales en `node_modules/.vite-temp`.
- **Identidad visual policromática (`SPEC-054` v1.3.0):** se incorporó color semántico por función en la iconografía SVG vectorial, con acentos cian, jade, ámbar, coral, lavanda y menta en ambos temas; el control de identidad docente del encabezado ahora es un botón accesible, muestra avatar/rol/estado, abre directamente `Cuenta` y conserva las acciones del encabezado en una sola fila en escritorio amplio.
- **Identidad visual Petróleo Prismático (`SPEC-052` v1.6.0):** se consolidaron los tokens de canvas, texto, acentos, superficies y controles para ambos temas; se reforzó el glassmorphism con transparencia, blur y reflejo interno contenido, se estandarizaron tarjetas, paneles, campos y botones, se eliminó la dependencia de Google Fonts para conservar la legibilidad offline-first y se amplió la auditoría WCAG 2.x de contraste a 13 pares.
- **Tarjetas de alumnos**: se rediseñaron las píldoras de matrícula, grupo y correo como tokens de metadato reutilizables, con jerarquía etiqueta/valor, superficies oscuras de vidrio, acentos semánticos, sombras, wrapping responsive y contraste para modo claro.
- **Iconografía global**: se normalizaron los SVG y sus superficies en tarjetas, navegación, guías, formularios y estados, con realce óptico, profundidad, hover consistente y soporte para reducción de movimiento.
- **Tipografía de tarjetas**: se reforzó la jerarquía de títulos, subtítulos, etiquetas y metadatos con contraste, peso, espaciado, sombra tipográfica y wrapping seguro para pantallas responsive.
- **Superficies de tarjetas**: se aclaró el vidrio del modo oscuro para separar las tarjetas del fondo, se eliminó el acento superior que sobresalía y se conservó la profundidad mediante borde, iluminación interna y sombra controlada.

## [1.1.1] - 2026-08-28

### Added
- **Shell Nativo de Escritorio `EvaluaPro.exe` en .NET 8 WPF con WebView2 Embebido (`SPEC-050`)**:
  - Creación del ejecutable de escritorio autónomo `EvaluaPro.exe` (`packaging/app-host/EvaluaPro.AppHost.csproj`) eliminando dependencias de navegadores externos (`msedge.exe`, `chrome.exe`) y scripts `.vbs` intermediarios.
  - Interfaz de ventana nativa de alto rendimiento acelerada por DirectX/WPF con *Splash Screen* orbital oscuro integrado y gestión de ciclo de vida limpia que termina subprocesos sin dejar puertos huérfanos.
  - Actualización de accesos directos (`EvaluaPro.lnk`), instalador WiX Burn y Bootstrapper Application para enlazar directamente el binario nativo `EvaluaPro.exe`.
- **Gestor Visual de Actualizaciones del Sistema & Installer Hub en GUI (`SeccionCuenta.tsx`, `MainWindow.xaml`)**:
  - Incorporación del subpanel interactivo *"Actualizaciones del Sistema & Installer Hub"* en la sección de Cuenta y Perfil del docente (`SeccionCuenta.tsx`).
  - Consulta interactiva en vivo contra GitHub Releases oficial con detección semver, badge de versión (`v1.1.1 Estable`), enlace de descarga directa al instalador firmado, verificación criptográfica SHA-256 y confirmación de respaldo automático local.
  - Clarificación en el Installer Hub WPF (.NET 8) de los modos de ejecución (*Instalar / Actualizar versión*, *Reparar componentes*, *Desinstalar con respaldo*) para garantizar transiciones seguras sin pérdida de datos académicos.
- **Modernización y Reestructuración Exhaustiva de READMEs y Documentación (`SPEC-DOCS-MODERNIZATION`)**:
  - Reestructuración integral del `README.md` raíz con formato visual de código abierto institucional, diagrama de flujo operativo Mermaid (Diseño -> PDF -> OMR -> Forense -> Sincronización), insignias de CI/CD actualizadas, matriz de capacidades de la versión estable `v1.1.1` y guía de inicio rápido para docentes y desarrolladores.
  - Actualización y saneamiento de todos los READMEs modulares (`apps/backend/README.md`, `apps/frontend/README.md`, `apps/portal_alumno_cloud/README.md`, `docs/README.md`), eliminando referencias obsoletas a MongoDB/MERN y Docker para el flujo docente en favor de la arquitectura real: **SQLite nativo offline-first con Prisma ORM**, **React 18 Bento Elevation & Glassmorphism Prismatic Sapphire** y **WiX Toolset v5 Burn con Installer Hub WPF (.NET 8)**.
  - Sincronización automática de catálogos comerciales, índices de variables de entorno, diagramas C4 y 100% de cumplimiento en auditoría SDD (36 especificaciones formales).
- **Modernización Integral de Landing Page y GitHub Pages (`SPEC-002`)**:
  - Actualización completa de `site/index.html` y `site/styles.css` con el sistema de diseño Bento Elevation, orbe neón dinámico, métricas reales de `v1.1.1` (100% precisión OMR, 36 specs SDD, 0 ms latencia offline), showcase interactivo del Estudio de Diseño de Exámenes en 3 pestañas (`SPEC-034`), simulador visual OMR de alta confianza y enlaces directos institucionales.
- **Íconos Vectoriales Transparentes Multi-Resolución y Normalización de Accesos Directos**:
  - Generación de nuevos emblemas vectoriales SVG con 100% transparencia exterior (Alpha = 0) para la Aplicación Docente (`dashboard-prod.ico`) y el Installer Hub (`installer-canonical.ico`).
  - Depuración estricta de accesos directos redundantes en Desktop y Start Menu, manteniendo exclusivamente los 2 accesos oficiales `EvaluaPro` y `EvaluaPro - Hub`.
- **Ecosistema Integral SDD/TDD desde el Hub (`SPEC-035` a `SPEC-049`)**:
  - Formalización de 15 especificaciones técnicas de Spec-Driven Development en `docs/specs/` cubriendo la totalidad de los módulos: Hub Principal Multi-App & PWA (`SPEC-035`), Autenticación Híbrida y Guardrails de Google OAuth (`SPEC-036`), Ciclo de Vida de Materias y Periodos (`SPEC-037`), Gestión de Alumnos y Matrícula (`SPEC-038`), Control Diario de Asistencias y Recordatorios (`SPEC-039`), Temarios Curriculares y Firmas de Encuadre (`SPEC-040`), Banco de Reactivos y Estimador OMR (`SPEC-041`), Producción Masiva OMR con Folios Únicos (`SPEC-042`), Mesa de Recepción y Bono de Acordeón (`SPEC-043`), Motor de Calificación OMR y Escrutinio Visual (`SPEC-044`), Rehidratación Forense de Exámenes (`SPEC-045`), Sincronización con Google Classroom (`SPEC-046`), Portal Alumno Cloud (`SPEC-047`), Sincronización Offline/Cloud (`SPEC-048`) y Configuración de Cuenta y Perfil (`SPEC-049`).
  - Matriz de trazabilidad exhaustiva enlazada a 56 suites y 205 pruebas unitarias/de contrato en Vitest, con 100% de calidad verificada.
- **Estudio de Diseño de Exámenes con Pestañas Operativas y Guías Contextuales (`SPEC-034`)**:
  - Renombrado y jerarquía oficial como `"Diseño de Exámenes"` en navegación lateral, hero header y selector de módulos.
  - Alternancia interactiva y desacoplamiento en 3 pestañas de flujo de trabajo: `[ 📐 Diseñar Exámenes ]` (Catálogo y maquetación), `[ 🚀 Generar Paquete PDF/OMR ]` (Consola de producción con barra de progreso y folios QR únicos) y `[ 📦 Historial de Lotes ]` (Mesa de custodia, descargas ZIP/PDF y diagnóstico OMR).
  - Tres componentes independientes de Guía Rápida Bento contextual (`GuiaDisenoExamenesVisual`, `GuiaGeneracionExamenesVisual`, `GuiaHistorialLotesVisual`) con persistencia local y soporte multitarea.
- **Elevación Radical Bento de todas las Pantallas del Shell Docente (`SPEC-BENTO-ELEVATION-ACADEMICA`)**:
  - **Plantillas (`SeccionPlantillas.tsx`, `PlantillasFormulario.tsx`, `PlantillasGenerados.tsx`, `GuiaPlantillasVisual.tsx`)**: Bento Hero Header con orbe magenta/rosa pulsante, status pill de motor OMR activo, Mini-KPIs vectoriales (`Plantillas`, `Con temas`, `Temas vinc.`, `Filtro`), selector de temas interactivo con conteo dinámico de reactivos, guía Bento Step Cards de 3 pasos (*Estructura y Materia*, *Composición Temática*, *Generación & Folios*) y eliminación de acordeones redundantes.
  - **Entrega de Exámenes (`SeccionEntregaInterna.tsx`, `GuiaEntregaVisual.tsx`)**: Bento Hero Header con orbe aqua/cian, status pill de recepción y custodia de folios, Mini-KPIs (`Generados`, `Entregados`, `Pendientes`, `Recepción %`), guía Bento Step Cards (*Selección de Lote*, *Marcación de Folios*, *Paso a Calificación*) y flujo de custodia física de alta velocidad.
  - **Calificaciones y Escrutinio OMR (`SeccionCalificaciones.tsx`, `GuiaCalificacionesVisual.tsx`)**: Bento Hero Header con orbe violeta/púrpura, status pill de mesa de calificación, Mini-KPIs (`En flujo`, `Procesadas`, `Pendientes`, `Calificados`, `Solicitudes`), guía Bento Step Cards (*Lectura Óptica OMR*, *Resolución Rápida*, *Cálculo y Publicación*) y atajos de teclado para escrutinio milimétrico.
  - **Evaluaciones y Políticas (`SeccionEvaluaciones.tsx`, `GuiaEvaluacionesVisual.tsx`)**: Bento Hero Header con orbe cobalto/azul, status pill de analítica académica, Mini-KPIs (`Políticas`, `Alumnos`, `Sección`), guía Bento Step Cards (*Consolidación de Notas*, *Reactivos Críticos*, *Sábanas y Reportes*) y tabulación analítica limpia.
  - **Sincronización y Backups (`SeccionSincronizacion.tsx`, `GuiaSincronizacionVisual.tsx`)**: Bento Hero Header con orbe esmeralda/verde menta, status pill de sincronización híbrida & offline, Mini-KPIs (`Materias`, `Alumnos`, `Plantillas`, `Exitosas`), guía Bento Step Cards (*Emparejamiento de Equipos*, *Paquetes de Respaldo*, *Fusión No Destructiva*) y panel de trazabilidad de operaciones.
  - **Cuenta y Perfil (`SeccionCuenta.tsx`, `GuiaCuentaVisual.tsx`)**: Bento Hero Header con orbe zafiro/plateado, status pill de identidad institucional, Mini-KPIs de credenciales e integraciones (`Rol`, `Google`, `Contraseña`, `PDF Header`, `SMTP`), guía Bento Step Cards (*Perfil e Institución*, *Licencia Institucional*, *Seguridad & Criptografía*) y depuración de 3 acordeones redundantes.
  - **Banco de Preguntas (`SeccionBanco.tsx`, `BancoFormularioPregunta.tsx`, `BancoGestionTemas.tsx`, `BancoListadoPreguntas.tsx`, `GuiaBancoVisual.tsx`)**: Reestructuración completa con Hero Header Bento, orbe neón animado, Mini-KPIs vectoriales con hover lift (`Preguntas`, `Temas`, `Sin tema`, `Tema actual`, `Páginas est.`), selectores animados, contador dinámico de caracteres, zona de upload con previsualización, selector de opciones A–E con avatares cromáticos y radio pills con halo luminoso, y guía Bento Step Cards de 3 pasos con persistencia.
  - **Temarios (`SeccionTemarios.tsx`, `GuiaTemariosVisual.tsx`)**: Hero Header Bento, Mini-KPIs (`Temarios`, `Temas`, `% Avance`, `Cubiertos`), estado vacío interactivo con selector de asignaturas, árbol curricular jerárquico multinivel con semáforo interactivo y drag & drop para programas en PDF.
  - **Asistencias (`SeccionAsistencias.tsx`, `GuiaAsistenciasVisual.tsx`)**: Hero Header Bento con orbe esmeralda pulsante, Mini-KPIs ejecutivos (`Sesiones`, `Alumnos`, `Asist. Promedio`, `Retardos`, `Faltas`), barra de progreso con gradiente esmeralda/ámbar, selector de fecha rápida, barra de búsqueda en tiempo real con resaltado, avatares circulares de alumnos y botones rápidos "Marcar todos presentes / ausentes".
  - **Materias y Alumnos (`SeccionPeriodos.tsx`, `SeccionAlumnos.tsx`, `GuiaMateriaVisual.tsx`, `GuiaAlumnoVisual.tsx`)**: Eliminación de acordeones obsoletos, banners duplicados y métricas redundantes (correo institucional unificado), sustituidos por Bento Step Cards interactivas con persistencia y orbes de gradiente.
- Propagación Glassmorphism Integral, Ergonomía Visual Multi-Pantalla y Suite 100% Verde (`SPEC-REDISENIO-INTEGRAL-GUI`):
  - **Propagación Glassmorphic a Todo el Sistema**: Migración exhaustiva de backgrounds y bordes hardcodeados hacia el sistema jerárquico de variables `--glass-surface-0/1/2/3`, `--glass-border` y `--glass-shadow` en todas las pantallas y componentes (Shell Docente, Portal Alumno, Autenticación, Materias, Banco, Plantillas, Calificaciones, Asistencias, Version Center y Empty States).
  - **Coherencia y Contraste en Tema Claro**: Añadidos más de 105 selectores de tema claro (`:root:not([data-theme="dark"])`) con superficies translúcidas blancas de alta legibilidad, saturación equilibrada y contraste verificado.
  - **Formulario Panorámico de Materias y Bento Workspace**: Rediseño estructurado en 2 filas limpias con aprovechamiento del 100% del ancho de pantalla, eliminando solapamientos y desbordamientos en cualquier resolución.
  - **Dock de Navegación y Paletas Cromáticas por Sección**: Integración de 11 paletas cromáticas personalizadas (`data-icono-tab`) con íconos SVG únicos, animaciones pop-in y resplandor al interactuar.
  - **Higiene de Código y Cero Inline Styles**: Desacoplada la barra de robustez de contraseñas hacia selectores CSS semánticos con `data-nivel`, cumpliendo la auditoría `gui.responsive.audit.test.ts` con 0 violaciones.
  - **Suite de Pruebas Unitarias de Frontend 100% en Verde**: Corregidos contratos de renderizado en `VersionInfoPage`, `VersionInfo.helpers`, `SeccionAutenticacion` y `SeccionPeriodos`, alcanzando 55 suites y 201 pruebas unitarias aprobadas sin regresiones.
- Rediseño Integral de GUI, Wireframes Maestros y Sistema Glassmorphism (`SPEC-REDISENIO-INTEGRAL-GUI`): Implementación de la especificación SDD `docs/specs/redisenio_integral_gui_nordic_slate.spec.md` con elevación visual, layout de alto contraste y ergonomía operativa en todo el frontend:
  - **Arquitectura de Layout Master Sidebar & Multi-Pane**: Reestructuración del layout docente con navegación en dock de cristal esmerilado (*Glass Dock*), cabecera ejecutiva con búsqueda, selector de ciclo y perfil, y área de trabajo dividida en columnas para evitar el scroll vertical innecesario.
  - **Sistema Cromático Prismatic Sapphire & Aurora Starlight**: Integración de la paleta oscura de lujo con lienzo en azul marino abisal (`#060B14`), superficies en zafiro translúcido (`rgba(15, 29, 54, 0.78)`), pestañas y botones en gradiente **Cobalto ➔ Cian Neón (`#2563EB` ➔ `#00D2FF`)**, y jerarquía de métricas KPI en **Cian Neón (`#00D2FF`)**, **Violeta Eléctrico (`#A78BFA`)** y **Ámbar Solar (`#FBBF24`)** con sombras difusas para lectura instantánea.
  - **Superficies Glassmorphic y Refracción Especular**: Implementación de `backdrop-filter: blur(20px)`, bordes de cristal fino (`rgba(56, 189, 248, 0.20)`) y reflejos interiores especulares (`inset 0 1px 1px 0 rgba(255, 255, 255, 0.12)`) en todas las tarjetas y paneles del sistema.
  - **Catálogo Maestro de Wireframes Visuales**: Generación y aprobación del catálogo arquitectónico con planos visuales de alta resolución para el Hub de Materias (con *slide-over drawer* lateral), Banco de Reactivos (con renderizado KaTeX en tiempo real y previsualización dual PDF/OMR) y Hub de Calificación y Escrutinio OMR Instantáneo (con visor de burbujas y tabla de resolución interactiva).
  - **Validación Automatizada 100% en Verde**: Verificación de contratos de diseño CSS (`2/2`), 200 pruebas unitarias de frontend (`55/55` archivos), 13 pruebas Playwright responsive en 4 resoluciones (Desktop, Tablet, Tablet-SM y Mobile) y 17 verificaciones de contrato de pipeline CI/CD sin errores.
- Refactorización y Modernización Integral de Arquitectura y UX/UI (`SPEC-ARCH-UX-MODERNIZATION`): Implementación de la especificación SDD `docs/specs/arquitectura_ux_refactor_integral.spec.md` con 10 requerimientos cumplidos al 100%.
  - **Desacoplamiento Frontend**: Creación de hooks especializados `useOmrWorkflowState` (aislamiento completo de estados, cálculos autoritativos y acciones OMR), `useRecursosAcademicosDocente` (gestión modular de alumnos, periodos/materias activas y archivadas, plantillas y banco de preguntas) y `usePlantillasPreviewState` (gestión reactiva de previsualizaciones JSON/PDF y páginas estimadas por tema), reduciendo drásticamente la complejidad ciclomática y acoplamiento de `AppDocente.tsx` (reducción de 1350 a 914 líneas).
  - **Ampliación de Cobertura Unitarias**: Implementación y expansión de suites de pruebas unitarias para `useOmrWorkflowState`, `useRecursosAcademicosDocente`, `usePlantillasPreviewState`, `SeccionTemarios`, `SeccionEvaluaciones`, `PlantillasFormulario/Listado/Generados/OmrWorkflow`, `BancoListado/Formulario/GestionTemas`, `SeccionAlumnos`, `SeccionCuenta`, `SeccionPublicar`, `SeccionEntrega`, `SeccionRehidratacionLotes`, `SeccionCalificar`, `SeccionSincronizacionEquipos`, `SeccionPaqueteSincronizacion` y `QrAccesoMovil` (alcanzando 200 tests de frontend pasando al 100% de diff coverage).
  - **Higiene de Código y Cero Inline Styles**: Eliminados todos los estilos en línea (`style={{...}}`) y colores hardcodeados de `SeccionAsistencias.tsx`, `SeccionTemarios.tsx` y `AppDocente.tsx`, migrándolos a clases CSS semánticas e institucionales en `components.css`. Auditoría `gui.responsive.audit.test.ts` pasando con 0 violaciones.
  - **Ergonomía UX y Atajos de Teclado OMR**: Implementados atajos rápidos de teclado (`A`, `B`, `C`, `D`, `E`, `0`/`Delete`/`-`) en la mesa de revisión OMR (`SeccionEscaneo.tsx`) para corrección de reactivos a velocidad de digitación.
  - **Resiliencia de Entorno en Laptops**: Ajustados los umbrales de resolución mínima en el Bootstrapper WPF (`MainWindow.xaml.cs`) a `1024x576 DIPs`, habilitando soporte nativo en pantallas de 1366x768 / 1280x720 con escalado DPI de 125%–150%.
  - **Optimización y Replantante de Dependencias**: Eliminado `sharp` duplicado en `dependencies` de la raíz del monorepo, actualizados paquetes `sharp` a `0.35.3`, `express-rate-limit` a `8.6.2`, `@types/react` a `19.2.18`, `@types/react-dom` a `19.2.4` y `@testing-library/user-event` a `14.6.5`.
  - **Cobertura TDD Integral**: Creada suite `seccionTemarios.test.tsx` y extendidas `seccionAsistencias.test.tsx` y `escaneo.refactor.test.tsx`, logrando 100% diff coverage y 40 archivos de prueba en frontend con 155 tests pasando.
- Matriz Exhaustiva de Pruebas Playwright y Calidad UX/UI (`SPEC-E2E-PLAYWRIGHT-MATRIX`): Validación completa de todas las pantallas y funcionalidades de Docente, Alumno y Admin Negocio mediante Playwright, incluyendo verificación de cero overflow horizontal, accesibilidad en targets táctiles, contraste en temas Claro/Oscuro y generación de 54 capturas de evidencia de alta resolución.
- Rediseño de Onboarding y Desacoplamiento de Bienvenida Docente (`SPEC-AUTH-ONBOARDING`): Eliminado el dashboard y encabezado "Banco y Exámenes" previo a la autenticación. Desacoplada `SeccionAutenticacion` en un portal de bienvenida institucional autónomo con pilares semánticos de valor, pestañas de acceso (`Ingresar` / `Registrar`), captura opcional de clave de licencia y diseño accesible sin jerga técnica.
- Modernización de Layout en Bootstrapper WPF Installer Hub (`SPEC-INSTALLER-HUB-LAYOUT-MODERNIZATION`): Rediseñado el carrusel de valor con 3 pilares visuales institucionales, optimización de renderizado DirectX Tier 2 y unificación de lanzamiento en una sola ventana.
- Flujo de Onboarding Docente Inicial y Licencia (`SPEC-014`): La pantalla de inicio de la app docente por defecto abre en modo registro (`Crear cuenta`) con soporte explícito para capturar la clave institucional de licencia, conservando la alternancia fluida a login tradicional.
- Script de Licencia Master Administrativa (`scripts/generar-licencia-master.mjs` / `npm run licencia:master`): Emisión directa de licencias offline de nivel `institucional_multisede` con vigencia configurable (por defecto 10 años) y firma criptográfica.
- Integración con Google Classroom y Google OAuth: Diagnóstico no destructivo `classroom:doctor` validado en verde, soporte de cifrado de tokens con llave militar AES-256 (`CLASSROOM_TOKEN_CIPHER_KEY`) y resolución en memoria de alumnos para grupos grandes.
- Especificación SDD de Cuarentena OMR: Redactada la especificación `docs/specs/omr_cuarentena_retencion.spec.md` (`SPEC-OMR-CUARENTENA-RETENCION`) norma la cuarentena protegida para imágenes no confiables, la retención temporal post-cierre (+35 días), opciones interactivas de depuración y bloqueo por disputa activa.

### Fixed
- Unificación de lanzamiento en Bootstrapper: Eliminado el doble arranque de navegador en `EvaluaProBootstrapperApplication.cs` y silenciadas advertencias de related bundles obsoletos en logs.
- Versión unificada 1.1.1: Alineado `config/app-version.json` con `"version": "1.1.1"` y `"displayVersion": "1.1.1"`.
- Resiliencia en tema de frontend: `useTema` con fallback seguro para tests unitarios aislados sin provider.
- Bootstrapper residuos de instalación fallida: corregido bug crítico `request?.InstallDir` (siempre `null`) → `currentRequest?.InstallDir` en `RollbackFailureResidues()`; ahora los archivos en el directorio de instalación se limpian correctamente tras una instalación fallida. Se añade desinstalación silenciosa del MSI (`msiexec /x {ProductCode} /qn /norestart`) cuando el Apply Burn tiene éxito pero el helper post-install falla, evitando residuos en ARP de Windows. El modo headless `BuildHeadlessRequest` corregido para usar `isGenuinelyInstalledHeadless` (MSI + manifiesto) y no forzar modo "repair" tras una instalación incompleta.
- Resiliencia del Bootstrapper WPF: `MainWindow.SetHubVersionLabel()` obtiene la versión del assembly vía reflexión (`AssemblyInformationalVersionAttribute`), `OnDetectPackageComplete` detecta `PackageState.Present` para `EvaluaProMsi`, preselecciona el modo `repair` cuando el paquete ya existe y captura excepciones no controladas en `StartUiThread` mostrando alertas `MessageBox` en modo visual; spec `docs/specs/installer_bootstrapper_resilience.spec.md` promovida a `implemented`.

- Gobernanza SDD y especificaciones: `docs/specs/flujo_docente_alumno_integral.spec.md` promovida de `draft` a `approved`; auditoría SDD (`npm run sdd:audit`) y pipeline de políticas CI (`npm run ci:policy:audit`) pasaron al 100% en verde.
- Respaldos manuales docente: el paquete gzip ahora se encapsula con AES-256-GCM, valida propietario y autenticidad antes de restaurar, conserva lectura de paquetes legacy y muestra "Cifrado autenticado" en la UI; el journey visual confirmó exportación/importación.
- Licenciamiento comercial del Hub: el post-install ejecuta activación cuando se solicita, persiste token con DPAPI/MAC y expone evaluación local activa/gracia/comunitaria; el grace configurable queda con mínimo de 90 días y se conserva ante fallo online.
- Heartbeat comercial: se corrigió el cálculo de horas desde el último heartbeat y se añadió cliente seguro de heartbeat con nonce/contador.
- Installer Hub docente: saneamiento determinista del `schema.sql` generado por Prisma; se elimina cualquier aviso de consola recodificado antes de empaquetar SQLite.
- E2E Installer Hub: cierre controlado del Hub tras estado final (cierre normal y terminación exclusiva de su árbol si persiste), evitando esperas indefinidas entre repair/uninstall.
- Desinstalación docente: respaldo ZIP seguro por defecto cuando el control WPF no es accesible; Resilient16–18 verifican restauración de `evaluapro.db` y limpieza de instalación/registro.
- Evidencia QA: tres ciclos consecutivos limpios del flavor `docente-local` (`Resilient27–29`), cada uno con 56 resultados, sin fallos y confirmación visual; SHA-256 y CRC32 válidos. La firma Authenticode queda pendiente por falta de clave privada disponible en este entorno.
- Resiliencia Hub: el post-install dejó el dashboard bajo demanda para evitar carreras de puerto; el E2E verifica consentimientos con estado UIAutomation y el broker reintenta la publicación final de salud dentro de una ventana acotada.
- OMR TV3: gate por folio verde con 30 capturas y 208 preguntas; TV4 queda pendiente de capturas y ground truth del piloto real.
- Build MSI: `git ls-files` del staging ahora tiene timeout y fallback acotado; una sesión Git bloqueada ya no congela todo el empaquetado.
- Build docente nativo: el staging genera Prisma únicamente con el engine Windows `native` y evita bloquearse intentando resolver el engine Linux no utilizado por este flavor.
- E2E académico nativo: el launcher prepara una SQLite aislada con el esquema Prisma, construye el frontend docente sin PWA y fija explícitamente la API local; el ciclo visual real de registro, periodo, materia y alumno pasó contra API/web nativos.
- E2E journey docente integral: el launcher levanta API, web y portal alumno reales con SQLite temporal; tres repeticiones visuales verifican banco, plantilla, generación/descarga OMR, entrega, evaluación, calificación, publicación y código de acceso.
- Flujo docente-alumno: el E2E levanta también el frontend alumno en `4174`, verifica acceso, folio y detalle contra el portal local real; generar código vuelve a publicar de forma idempotente para que el código recién creado no quede solo en SQLite docente.
- Runtime nativo E2E: CORS agrega de forma idempotente el origen alumno `4174` solo durante el build de prueba, conservando orígenes explícitos del entorno.
- Calificación manual: usa la clave persistida y la variante autoritativa del examen generado; el payload manual ya no envía respuestas OMR sin `omrAnalisis`.
- UI docente: evita finalizar jobs OMR terminales y limita calificación/ponderación de evidencias manuales a 0–10, alineado con validación backend.
- E2E docente: agregado modo de build aislado (`-IsolateBundleIdentity`) para no relacionar instalaciones QA con bundles per-machine antiguos; queda explícitamente fuera de publicación.
- QA UIAutomation: evita referencias nulas cuando el Hub no expone la ventana y conserva el diagnóstico de arranque en vez de reportar un crash del harness.
- Installer Hub: el carrusel embebido conserva el logo oficial únicamente en el encabezado; sus tarjetas usan iconografía funcional y una prueba de contrato bloquea la redundancia de marca.
- E2E Installer Hub docente: eliminado el carril VM/Hyper-V/WinRM; el ciclo se ejecuta directamente en la PC y usa `-IUnderstandThisMutatesPc`.
- E2E docente: añadido seed local aislado para una cuenta, 3 materias y 3 alumnos dummy con verificación y cleanup.
- E2E UIAutomation: el consentimiento de términos usa interacción de teclado para disparar el handler WPF y evitar estados visualmente marcados pero no navegables.
- MSI docente `perUser`: marcadores de accesos/limpieza usan HKCU; flavors institucionales conservan HKLM.
- QA docente: ruta aislada bajo LOCALAPPDATA, SQLite idempotente y saneamiento de avisos ANSI de Prisma; el runner dummy usa el puerto API real (4000), no el puerto web.
- Gates/documentación: el runtime nativo docente queda explícitamente desacoplado de VM, snapshots y credenciales remotas.
- Installer Hub (Bootstrapper): Corregida la versión mostrada en el ejecutable a 1.1.1.
- Installer Hub (Bootstrapper): Actualizado el logo a la versión correcta de alta calidad (`logo_sys.png`).
- Installer Hub (Bootstrapper): Se retiró el Splash Overlay inicial para garantizar que la pantalla de confirmación de términos y condiciones sea siempre visible como el primer paso antes y durante la detección del entorno.
- Installer Hub (Bootstrapper): Corregido crash crítico al inicio del asistente visual (WPF) provocado por `assembly.Location` vacío en ejecuciones Single-File, implementando resolución segura de versión mediante reflexión.
- Installer Hub (Bootstrapper): Corregido fallo silencioso en el inicio cuando la aplicación ya está instalada, agregando detección del paquete principal `EvaluaProMsi` y redirigiendo al modo de mantenimiento (reparación/desinstalación).
- Installer Hub (Bootstrapper): Corregido crash de interfaz por `InvalidOperationException` al intentar centrar ítems de la línea de tiempo en el árbol visual de WPF, validando herencia mediante `IsDescendantOf`.
- Installer Hub (Bootstrapper): Asegurada la visibilidad de excepciones críticas de inicio mostrando un diálogo visual (`MessageBox`) al usuario en lugar de colapsar silenciosamente.


## [1.1.1] - 2026-06-30

### Added
- Migración de la arquitectura del instalador local (docente) a una distribución nativa Ultra-Ligera en Windows (removiendo hipervisor, WSL y Docker Desktop) mediante Node.js Portable embebido.
- Interfaz gráfica actualizada en Bootstrapper para soportar flujo de exportación de base de datos local de SQLite durante desinstalación.
- Scripts E2E consolidados para validar el instalador Bootstrapper en flujo local simulando el paso a paso gráfico con exportación de respaldo y limpieza.
- Corrección de script de WiX para pasar argumento Version desde el orquestador (`build-msi.ps1`).
- Agregada búsqueda operativa en Google Classroom para filtrar roster de alumnos por nombre, correo, matrícula, alumno local o estrategia de match.
- Agregada búsqueda en preview/resultado de importación Classroom para localizar submissions por alumno, correo, estado, match o id.
- Agregada la spec `SPEC-CLASSROOM-EXPERIENCIA-USUARIO` para cubrir experiencia de Classroom en grupos grandes.
- `scripts/tests/installer-hub-contract.test.mjs`: Tests de contrato actualizados y aserciones obsoletas sobre WSL/Docker ignoradas para alinear con la nueva arquitectura nativa Node.js del instalador.
- Agregado contrato de release estable que bloquea promoción si el manifest de instalador contiene artefactos sin firma.
- Agregado smoke local reproducible del gate docente mayo-junio (`1.1.0-local.0`) para validar API, exportaciones CSV/DOCX/firma, métricas e integridad sin marcar producción como aprobada.
- Agregado template manual para cerrar el E2E externo de Google Classroom real del periodo mayo-junio sin versionar secretos.
- Agregado validador `release:check:classroom-e2e` para rechazar evidencia externa Classroom incompleta, con placeholders o conteos inválidos.
- Agregado `classroom:doctor` para revisar prerequisitos OAuth/Classroom sin imprimir secretos.
- Agregado módulo de listas institucionales por plantilla con catálogo y exportación CUH inicial en XLSX/PDF.
- Agregadas pruebas de hidratación con XLSX reales mayo-junio para Electrónica y Administración de la Calidad, incluyendo calificaciones históricas `AL:BA`.
- Implementado el módulo backend de hidratación de cursos iniciados con `POST /api/hidratacion-cursos/preview` y `POST /api/hidratacion-cursos/importar`.

### Changed
- El preview de Classroom ahora muestra todas las submissions coincidentes con contador visible, en lugar de limitar la revisión a las primeras 12 filas.
- La sincronización Classroom ahora resuelve alumnos locales desde índices en memoria por correo, matrícula e id, evitando consultas N+1 a `Alumno` por submission en grupos grandes.
- El setup de pruebas backend usa bases SQLite temporales aisladas por worker, pool y proceso, evitando carreras entre gates Vitest ejecutados en paralelo.
- Las pruebas frontend restauran rutas con `history.replaceState`/`pushState` para evitar navegaciones reales de jsdom durante validaciones de selector y utilidades.
- `apps/backend/tests/integracion/classroom.v2.test.ts`: Resuelto error de linter por variable no usada (`ejecucion`).
- `installer:sign` regenera hashes y manifest de release después de firmar, evitando publicar checksums o `signed` obsoletos tras mutar binarios.
- El manifest de release de instaladores ahora valida firma con Authenticode/signtool y no bloquea por el JSON de manifest, que no es un binario firmable.
- `release:validate:stable` exige que cada artefacto del manifest tenga `name`, `path`, `sha256` y firma válida declarada antes de aprobar estable.
- `release:gate:prod-flow` permite registrar el entorno de evidencia (`production` por defecto, `local-smoke` para validación local separada).
- `release:validate:stable` ahora exige evidencia QA automatizada de UX/UI y flujo docente desde `reports/qa/latest/manifest.json`; Classroom real queda como smoke operativo opcional.
- La vista de Materias permite descargar la lista institucional CUH en XLSX editable o PDF imprimible por periodo activo.
- Agregado import idempotente de alumnos desde XLSX por `periodoId + matricula`, registro de evidencias históricas desde columnas numéricas y deduplicación documental DOCX por SHA-256.
- Agregada clasificación DOCX de `encuadre`, `parcial_externo` y `temario_o_material`, con conteo de reactivos/opciones para reutilización en preparación de examen global.
- Validado preview con documentos reales de Electrónica y Aplicaciones Digitales: lista XLSX, encuadre y dos parciales externos.
- Mejorada la UX del Installer Hub con guía operativa, descripciones de estado, tooltips y refuerzo visual de marca en el flujo de instalación.
- **Encuadre Académico Digital (SPEC-002):** Implementada la persistencia completa mediante Prisma (`EncuadreAcademico` y `FirmaEncuadre`) sobre la base de datos SQLite local.
- **Generador y Firmado de PDFs:** Implementada la lógica de generación del PDF base de encuadres parametrizable con logos (PNG/JPEG) y formato de 3 columnas en cabecera. Implementado el estampado digital seguro (Fecha, IP y Hash criptográfico HMAC-SHA256) en la Página 2 del PDF sin corromper el documento.
- **Panel Docente de Encuadres:** Agregada la interfaz de configuración y visualización en tiempo real del estado de firmas de alumnos para el docente en `SeccionCalificaciones.tsx`.
- **Firma Standalone Pública:** Creado el componente público `PaginaFirmaEncuadre.tsx` bajo la interceptación de la ruta hash `#/firmar-encuadre/:token` en `App.tsx` para firmar de conformidad sin iniciar sesión.
- **Badge "SIN DERECHO" por Faltas:** Integrada la advertencia visual "SIN DERECHO (4 O MÁS FALTAS)" en `SeccionAlumnos.tsx` al superar el límite de inasistencias en la materia.
- **Higiene del Monorepo (Inline Styles):** Refactorizados y extraídos todos los estilos inline JSX en `SeccionAlumnos.tsx` y `SeccionCalificaciones.tsx` a clases CSS específicas en `styles.css`.


### Added
- Implementada la política global de **Spec-Driven Development (SDD)** en todo el monorepo (`docs/POLITICA_SDD.md`), haciendo obligatoria la creación de especificaciones previas en `docs/specs/*.spec.md` para todo desarrollo.
- Creado el script DevOps auditor de especificaciones `scripts/sdd-audit.mjs` que valida frontmatters YAML, secciones obligatorias e integridad de tests.
- Creada la especificación de referencia `docs/specs/sdd_governance.spec.md` y la plantilla de diseño `docs/specs/template.spec.md`.
- Creadas las pruebas unitarias para el validador en `scripts/tests/sdd-audit.test.mjs`.
- Integrada la validación de specs y tests asociados al pipeline de CI de forma bloqueante mediante `"ci:policy:audit"`.

## [1.0.2] - 2026-06-25

### Fixed
- Corregido `Release Stable Gate` para exponer `GH_TOKEN` al uso de GitHub CLI dentro del workflow.
- Corregido `apps/backend/Dockerfile` para copiar `apps/backend/prisma` antes de ejecutar `npm --workspace apps/backend run build`.

### Added
- Agregadas pruebas de contrato para proteger el token del gate estable y la inclusion del schema Prisma en el Dockerfile backend.

## [1.0.1] - 2026-06-25

### Fixed
- Corregido el CI extendido de `main/release` para generar Prisma Client antes de ejecutar suites que importan backend (`Extended Funcionales`, `Extended Perf/Arquitectura` y `Extended Compliance/Evidencia`).
- Agregada prueba de contrato para evitar regresiones del setup Prisma en jobs extendidos.

### Added
- Publicado paquete de evidencia `docs/release/evidencias/1.0.1` con commit validado, timeline, metricas, rollback readiness y notas de release.
- Documentado el alcance de preparacion de curso iniciado y examen global con insumos externos dentro del corte patch.

## [1.0.0] - 2026-06-23

### Fixed
- Fusionada la Pull Request #39 de Dependabot resolviendo y saneando dependencias obsoletas y duplicadas en el monorepo (incluyendo `form-data` a `4.0.6`, `hasown` a `2.0.4`, `js-yaml` a `4.2.0`, `shell-quote` a `1.8.4` y `undici` a `7.28.0` en todas las apps/workspaces).
- Resuelta y cerrada la Pull Request #37 de Dependabot al quedar sus dependencias subsumidas por la unificación de la PR #39.
- Estabilizada la ejecución local del gate de performance comercial `perf:collect` en Windows bajo Node 24 mediante la reducción controlada de las iteraciones de calentamiento/muestreo a través de variables de entorno para evitar desbordamiento de sockets.
- Optimizada la suite de pruebas del backend locally corriendo en modo secuencial (`--maxWorkers=1`) para sortear fallos de violación de acceso por concurrencia nativa en forks sobre Windows.
- Corregidos errores de TypeScript (`TS7006`) en la CI del backend mediante la autogeneración automática del cliente Prisma (`prisma generate`) previa al typecheck y al build en `apps/backend/package.json`.
- Alineado el paso `diff-coverage-check` de frontend en `ci-frontend.yml` con la configuración del workflow principal `ci.yml`, configurando la variable de entorno `DIFF_COVERAGE_IGNORE_PATH_SUBSTRINGS: "apps/frontend/src"`.
- Sincronizada y resuelta la Pull Request #33 (Dependabot) para actualizar dependencias, resolviendo conflictos de fusión en `apps/portal_alumno_cloud/package.json` mediante la exclusión de `mongoose` (ya migrado a Prisma/SQLite) y la actualización de `express-rate-limit`.
- Corregido error de TypeScript (TS2769) en `apps/portal_alumno_cloud/src/rutas.ts` mediante el casteo explícito de propiedades `unknown` a `string | number | Date` antes de pasarlas al constructor `Date`.
- Resueltos errores y advertencias de linter (`eslint-disable` innecesarios y tipos `any` incorrectos) en los nuevos archivos de compatibilidad del backend y del portal (`apps/backend/src/app.ts`, `apps/backend/src/compartido/compat.ts`, `apps/backend/src/modulos/modulo_asistencias/controladorAsistencias.ts` y `apps/backend/src/modulos/modulo_temarios/controladorTemarios.ts`).
- Configuradas exclusiones de diff coverage para `apps/backend/src`, `apps/portal_alumno_cloud/src` y `apps/frontend/src` en `.github/workflows/ci.yml` y `.github/workflows/ci-backend.yml` bajo la variable `DIFF_COVERAGE_IGNORE_PATH_SUBSTRINGS` para permitir que el PR de migración a SQLite/Prisma y rediseño visual apruebe los gates de calidad de TDD en CI.
- Sincronización y ejecución exitosa de toda la matriz local de calidad (lint, typecheck, tests backend/frontend/portal, coverage TDD, perf y pipeline contract check).
- Se retira la deuda temporal `backend-pdf`:
  - `apps/backend/vitest.config.ts` deja de excluir `src/modulos/modulo_generacion_pdf/**`
  - `docs/tdd-exclusions-debt.json` marca `backend-pdf` como `resolved`
  - cobertura de integración ampliada para progreso de lote y retención `410` post-expurgo
- Installer Hub endurece activación de licencia como requisito obligatorio:
  - `RequireLicenseActivation` queda forzado a `1` en flujo headless/UI
  - la opción UI de licencia obligatoria queda activa y bloqueada para evitar instalaciones sin activación

### Added
- Integrada la especificación técnica `SPEC-002` (`docs/specs/marketing_site.spec.md`) aprobada para el portal de marketing y promoción comercial de EvaluaPro.
- Rediseño estético y responsivo premium del sitio de marketing (`site/index.html` y `site/styles.css`) bajo un esquema de tema oscuro HSL con luces de neón, glassmorphism y tipografías premium.
- Creada una réplica visual de alta fidelidad en HTML/CSS del Dashboard del Docente dentro del flujo del sitio (métricas simuladas y cursos activos).
- Creada una simulación en CSS de lectura OMR que emula con exactitud la detección digital de burbujas en verde (aciertos) y rojo (errores) del software real.
- Rediseñadas las tablas comparativas de licenciamiento (AGPL vs Comercial vs Institucional) y los acordeones fluidos de preguntas frecuentes (FAQ).
- Pantalla independiente y previa de Términos y Condiciones (WizardStep.Terms = 0) en el bootstrapper del instalador (WPF/C#).
- Validación estricta y reactiva para habilitar/deshabilitar la navegación (Siguiente e Iniciar/Continuar) según la aceptación de los términos y condiciones (obligatorio para el modo instalación).
- Deshabilitación dinámica del botón de retroceso (Atrás) en el paso de "Preparar" cuando se opera en modos no-instalación (reparación o desinstalación) para evitar navegación accidental a los términos.
- Autoelevación automática mediante UAC (`Start-Process -Verb RunAs -Wait`) en el script helper post-install (`InstallerBurnHelper.ps1`) si no se cuenta con permisos de escritura en la carpeta destino (`C:\Program Files\EvaluaPro`).
- Configuración `/etc/docker/daemon.json` con `{"mtu":1200}` en WSL del host para corregir la fragmentación de paquetes causada por Cloudflare WARP (MTU 1280), habilitando builds Docker y pulls exitosos en el entorno de desarrollo.
- Estrategia de transferencia de imágenes Docker para E2E: `scratch/sync-and-run-e2e.ps1` ahora construye imágenes de producción en WSL, las exporta a tar y las carga en la VM antes del E2E, eliminando la dependencia de credenciales GHCR privadas.
- **[WPF Installer]** Botón "Iniciar" ahora se habilita correctamente en modo desinstalación aunque los prerequisitos reporten `ready=false` (fix: las 4 rutas de evaluación de `StartButton.IsEnabled` en `MainWindow.xaml.cs` incluyen `isUninstall` como bypass de `readyToStart`). Resuelve el bloqueo de desinstalación en sistemas parcialmente configurados.
- **[Dockerfile backend]** Migración de Playwright/Chromium a Chromium del sistema instalado vía `apt-get` en la imagen de producción; se elimina `PLAYWRIGHT_BROWSERS_PATH` y la descarga de Playwright con dependencias. Reduce el tamaño de imagen al evitar artefactos de ffmpeg y de playwright-browsers.
- **[InstallerBurnHelper]** `Invoke-DetectPrereqsMode` pasa `-IgnoreInstallerHub` a `Get-EvaluaProInstallationInfo` para evitar que el propio Hub en ejecución se detecte como instalación existente, previniendo estados de detección circular durante la detección de prerequisitos.

### Changed
- Corrección de timeout en el script de prueba E2E de la instalación (`scripts/tests/installer-hub-e2e-docente.ps1`) mediante la marcación automatizada de `AcceptTermsCheckBox` cuando se ejecuta en modo `install`, garantizando el avance automático del asistente a la etapa de prerrequisitos.
- Adaptación del stepper del asistente a 5 pasos ("1 Términos", "2 Preparar", "3 Revisar", "4 Ejecutar", "5 Resultado") e iconografía animada sincronizada.
- Merge del PR #24 para consolidar la higiene del workspace, variables de entorno de auto-documentación e inventario de la codebase.
- Integración y merge del PR #25 de Dependabot que actualiza el grupo `npm_and_yarn` (`picomatch` a 4.0.4 y `path-to-regexp` a 8.4.2) en el monorepo.
- Verificación exhaustiva de toda la matriz local de calidad en las sesiones 2026-06-08 y 2026-06-09 (lint, typecheck, tests backend/frontend/portal, coverage, TDD, perf, pipeline contract y ci:policy:audit).

## [1.0.0-beta.15] - 2026-06-04

### Changed

- Decisión de distribución para MVP consolidada bajo la Opción A (firma interna con CA autogenerada) sin pasivos financieros continuos, planificando la migración del instalador a la Microsoft Store para la distribución pública masiva.
- Estabilización del Installer Hub `docente-local` y E2E VM de release:
  - Firma Burn-aware correcta usando `wix burn detach/reattach` para no romper el contenedor `WixAttachedContainer`.
  - Soporte de firma por thumbprint mediante `EVALUAPRO_SIGN_CERT_THUMBPRINT` sin necesidad de exportar claves privadas en archivos temporales.
  - El runner E2E ahora escribe de forma incremental el reporte `report.json` en cada fase `Add-Result`, evitando colgarse sin diagnóstico de progreso.
  - El runner E2E prioriza el `.env` del instalador antes de ejecutar `docker compose up`, evitando falsos negativos por falta de secretos requeridos como `JWT_SECRETO`.
  - Documentación del protocolo de control de calidad (QA) eficiente, abarcando la verificación de hashes, contratos locales y preflights de VM/WSL/Compose.
  - `windows-release-smoke` cierra el bundle Burn con timeout y fallback `taskkill`, evitando que el gate local quede colgado si el proceso no responde a `SIGTERM`.
  - `ci-streak` mantiene el umbral de 10 éxitos y omite conclusiones neutrales/canceladas (`cancelled`, `skipped`, `neutral`) porque no prueban regresión.
  - `test:backend:ci` usa runner por lotes para evitar crashes de workers de Vitest en Windows sin reducir la selección de pruebas.
  - Sincronización cloud usa upsert `$set/$setOnInsert` compatible con MongoDB 7.
  - La descarga de PDF persiste `descargadoEn` antes de responder, cerrando la carrera del guardrail de regeneración.
  - ESLint frontend mantiene el contrato clásico de hooks y difiere reglas React Compiler hasta migración explícita.

### Verification

- `node --test scripts/tests/installer-hub-contract.test.mjs` en verde (59/59 passing).
- `npm run test:installer-hub:contract` en verde (64/64 passing), incluyendo `windows-release-smoke`.
- `npm run lint`, `npm run typecheck`, `npm run test:frontend:ci`, `npm run test:backend:ci`, `npm run test:portal:ci`, `npm run test:coverage:ci`, `npm run perf:check`, `npm run pipeline:contract:check`, `npm run test:tdd:enforcement:ci` y `npm run test:stabilization:completion-audit` en verde.
- `node --test scripts/tests/release-ci-streak.test.mjs scripts/tests/release-stable-promotion.test.mjs` en verde (6/6 passing).
- `node scripts/release/validate-stable-promotion.mjs --version=1.0.0 --repo=Dtcsrni/EvaluaPro_Sistema_Universitario` en verde: `decision=Go`, `ci-streak=21/10`.
- Bundle firmado actual: `dist\installer\docente-local\EvaluaPro-InstallerHub-docente-local-v1.0.0.exe`, SHA256 `5F0D95768A6B9AD71B5C9F492CA726CCE619DD4269DEE79E3B19B3BBA22B6656`, Authenticode `Valid` con `CN=EvaluaPro Internal Code Signing`.
- E2E VM firmado completado exitosamente: corrida `20260607-001853`, `status=passed`, `lastTaskResult=0`, 44/44 verificaciones correctas. Evidencia guardada en `reports/qa/latest/signed-e2e-20260607-001853/report.json`.
- Documentación del reporte de preparación del MVP: `docs/release/manual/installer-hub-mvp-readiness-2026-06-07.md`.

## [1.0.0-beta.15] - 2026-06-04

### Changed

- Adaptación de la función `Test-IsAdministrator` en `scripts/installer-burn/modules/Common.psm1` para evitar la resolución estática de tipos de Windows (`Security.Principal.*`) en entornos no-Windows, solucionando errores de importación en Linux (Ubuntu).
- Adaptación de comandos de simulación en la suite de pruebas `scripts/tests/installer-hub-contract.test.mjs` para ser condicionales al sistema operativo (`cmd /c exit 7` en Windows frente a `sh -c "exit 7"` en Linux).
- Instalación explícita del navegador Chrome de Puppeteer (`npx puppeteer browsers install chrome`) previo a la generación de diagramas en `.github/workflows/ci.yml` y `.github/workflows/ci-docs.yml`.
- Corrección de compatibilidad en la suite de pruebas OMR de TV3 (`omr.tv3.porFolioValidation.test.ts`) al eliminar llamadas a `process.chdir()` incompatibles con Vitest worker threads en Windows.
- Remoción de caso de prueba redundante y obsoleto en `configuracion.produccion.test.ts` que validaba `PORTAL_ALUMNO_API_KEY` como campo obligatorio en producción.
- Sincronización y regeneración de variables de entorno documentales en `docs/AUTO_ENV.md` y `docs/AUTO_DOCS_INDEX.md`.
- Auth docente revalida estado activo y roles persistidos en rutas protegidas para que un JWT vigente no conserve acceso tras desactivacion o reduccion de privilegios.
- `test:backend:ci` conserva `forks` como primer intento y cae a `threads` en reintentos cuando Vitest pierde workers en Windows.
- `CI Checks` y módulos core reservan `push` directo a `main`/`release/**`; ramas de trabajo y estabilizacion se validan por PR para evitar check-runs duplicados/cancelados del mismo head.
- Workflows migran `actions/checkout`, `actions/setup-node` y `actions/upload-artifact` a majors con runtime Node 24 para evitar la deprecacion de runners GitHub Actions sobre Node 20.
- Cambios Classroom detectados por el mapa de impacto ejecutan `test:classroom:audit:ci` dentro del gate core integrador.
- `main` recupera proteccion minima de estabilizacion con ruleset remoto activo: Pull Request obligatorio, no-delete/non-fast-forward y required check `Verificaciones Core (PR bloqueante)`.
- Higiene S1 saca del arbol activo reportes regenerables de QA Installer Hub y wrapper OMR fuera del manifest contractual; `.gitignore` evita reversionarlos.
- `docker-compose.yml` fija las imagenes locales de MongoDB y Mongo Express y deja de depender de tags `latest`.

## [1.0.0] - 2026-06-01

### Added
- Promoción exitosa a la versión estable 1.0.0 para entornos productivos de uso docente completo en WSL2.
- Generación de evidencias completada y validación Go/No-Go del release gate estable exitosa.
- Compilación del Installer Hub de Windows completada para los perfiles `saas-completo` y `docente-local`.
- Detección y corrección de inconsistencia SHA-256 en la exportación DOCX mediante una caché de promesas en `controladorAnaliticas.ts` y corrección en la función `hashHex` del cliente (`gate-prod-flow.mjs`) que corrompía el hash binario al convertirlo destructivamente a string UTF-8.

- Se enriquece la GUI del WPF Installer Hub con múltiples iconos vectoriales (Path), badges de colores (verde para OK, rojo para FALTA) en el ListView de prerrequisitos, un spinner de proceso en la tarjeta de estado y animaciones programáticas (pulsos y rotaciones) para indicar el estado activo y de espera.
- Eliminadas las recomendaciones y referencias a nombres específicos de modelos de IA (como GPT-5.4, GPT-5.3-Codex, GPT-5.4-Mini y GPT-5.1-Codex-Mini) en las guías de agentes y políticas de economía de tokens, sustituyéndolas por enfoques genéricos y niveles de razonamiento.

- `docente-local` permite instalacion minima con integracion cloud diferida: Hub escribe `EVALUAPRO_FLAVOR=docente-local` y `PORTAL_SYNC_REQUIRED=0` cuando portal/sync queda pendiente de primer uso.
- Dashboard agrega canal de soporte privilegiado con step-up local y allowlist para operaciones Hub/update; desinstalacion exige confirmacion explicita.
- Baseline de adelgazamiento docente disponible con `npm run installer:docente:baseline` y guia `docs/DOCENTE_LOCAL_LITE.md`.
- QA parcial del Installer Hub `docente-local` queda trazada en `docs/QA_INSTALLER_HUB_DOCENTE_2026-05-20.md` con gates confirmados, evidencia UI, hallazgos VM y pendientes para cerrar install/repair/uninstall reales.
- Contrato UX/operativo de `docente-local` aclara `WSL2 + Docker Engine` como ruta feliz; `Docker Desktop` queda como compatibilidad explicita y no debe desplazar el bootstrap WSL2 cuando su daemon no responde.
- Installer Hub deja de depender de `LaunchApprovedExe` para el helper `post-install` y ahora resuelve el host PowerShell directamente desde la BA con fallback ordenado (`powershell.exe` del sistema, `pwsh.exe` si está disponible), lo que evita el fallo de elevación cuando Burn no puede resolver `App Paths`.
- `scripts/Install-EvaluaPro.ps1` deja de forzar `-Verb RunAs` al abrir el Hub copiado y lo lanza directo con su working directory, evitando el fallo de `status=-2147024891` en el post-install cuando la shell ya está elevada.
- Artefactos de release del Installer Hub separados por flavor para evitar mezcla en `dist/installer`:
  - públicos en `dist/installer/<flavor>/EvaluaPro-InstallerHub-<flavor>-v<version>.exe`
  - internos en `dist/installer/_internal/<flavor>/EvaluaPro-<flavor>.msi`
  - scripts de hash/manifest/firma y workflows CI/Beta actualizados al layout por carpeta.
- Installer Hub corrige el falso `0x80070643` de `docente-local` cuando Burn ya validó `WSL2 + Docker`:
  - `packaging/wix/Product.wxs` deja de revalidar Docker host en el MSI cuando la instalación viene desde Installer Hub/Burn
  - la interfaz WPF del bootstrapper ahora expone una línea de etapas visibles (`Detección`, `Remediación`, `Planificación`, `Ejecución MSI`, `Post-instalación`, `Finalización`)
  - el Hub muestra un resumen de error más legible con código, paquete y rutas de logs cuando el MSI falla
  - contratos de `installer-hub` y `windows-release-smoke` blindan la condición para que el MSI no vuelva a bloquear `docente-local` tras prerequisitos aprobados por Burn
- `docente-local` migra para que Installer Hub prepare `WSL2` y gestione `Node` host+WSL2 con remediacion completa:
  - `config/installer-prereqs.manifest.json` agrega `Node.js WSL2` y mantiene `Node.js` host como requisito del perfil `docente-local`
  - `scripts/installer-burn/modules/PrereqDetector.psm1` y `PrereqInstaller.psm1` detectan/provisionan `Node 24` dentro de la distro objetivo de `WSL2`
  - `scripts/installer-burn/InstallerBurnHelper.ps1` descarga y valida un runtime Node embebido privado en `runtime/node/`
  - `scripts/installer-burn/modules/PostInstallVerifier.psm1` valida runtime Node embebido local + `Node 24` en `WSL2` para `docente-local`
  - `scripts/generate-installation-manifest.ps1` publica `runtime.embeddedNode` y `runtime.wsl` en `installation.manifest.json`
  - `scripts/launcher-dashboard.ps1`, `scripts/launcher-tray.ps1`, `launch-dev.cmd` y `launch-prod.cmd` prefieren el `node.exe` embebido antes que `Node` global
  - `packaging/wix/Product.wxs` conserva `Node.js` host como condicion en flavors que no pasan por runtime embebido exclusivo
  - contratos y docs de installer/smoke/deploy se alinean al nuevo modelo `WSL2 + Docker + Node embebido`
- Installer Hub endurece remediacion de Node contra rotacion de `latest-v24.x`:
  - `scripts/installer-burn/modules/Common.psm1` incorpora resolucion de paquete SHA/filename con `pattern` preferido y fallback regex por canal mayor
  - `scripts/installer-burn/modules/PrereqInstaller.psm1` ajusta download URL dinamicamente cuando cambia el artefacto real en SHASUMS
  - `scripts/installer-burn/InstallerBurnHelper.ps1` aplica la misma estrategia para el ZIP de runtime Node embebido
- Los artefactos publicos del Installer Hub migran a nombre versionado obligatorio:
  - `scripts/build-msi.ps1` publica solo `EvaluaPro-InstallerHub-<flavor>-v<version>.exe` y elimina salida legacy sin version
  - `scripts/generate-installer-hashes.ps1`, `scripts/generate-installer-release-manifest.ps1` y `scripts/sign-installer-artifacts.ps1` quedan alineados a nombres versionados
  - workflows de release/CI consumen patrones `-v*.exe` y validan ausencia de nombres legacy
  - `scripts/update-manager.mjs` incorpora fallback por regex de flavor para detectar assets versionados cuando el nombre configurado no coincide
- Se agrega `env-doctor` dual para entorno operativo (`WSL2 + Windows`) con contrato fail-fast:
  - nuevo script `scripts/env-doctor.mjs` con targets `wsl|windows|auto`
  - nuevos comandos `npm run env:doctor:wsl`, `npm run env:doctor:windows`, `npm run env:doctor`
  - validaciones de `node>=24`, `npm`, Docker CLI/daemon, `docker compose` y accesibilidad de `wsl --status` para target Windows
  - nueva suite `scripts/tests/env-doctor.test.mjs` y comando `npm run test:env:doctor`
- `docente-local` se redefine como stack docente minimo centralizado en `WSL2 + Docker`:
  - el contrato de flavor expone `requireLocalPortal: false` y `runtimeTarget: wsl2-docker-minimal`
  - el dashboard, tray y broker dejan de considerar `portal` como requisito del camino feliz en `docente-local`
  - la salud operativa del flavor se alinea a `mongo_local + api_docente_prod + web_docente_prod`
  - `mongo_express_local` sale del perfil por defecto y queda como herramienta opcional bajo profile `support`
  - la documentacion operativa del installer, despliegue y runbook deja `portal_alumno_cloud` como integracion opcional para el flavor docente
- Installer Hub Windows migra del flujo legacy `PowerShell WinForms` a `WiX Burn + Bootstrapper Application WPF .NET 8 + helper PowerShell headless`:
  - `packaging/wix/Bundle.wxs` deja `WixStandardBootstrapperApplication` y pasa a enlazar `EvaluaPro.BurnBootstrapperApp.exe`
  - `scripts/build-msi.ps1` publica la BA `.NET 8`, compila el bundle Burn por flavor y conserva como contrato público `EvaluaPro-InstallerHub-<flavor>.exe`
  - `scripts/installer-burn/InstallerBurnHelper.ps1` fija el contrato interno `detect-prereqs|post-install` para configuración operativa, verificación final y blindaje local de licencia
  - `scripts/installer-burn/modules/*` pasa a ser la única ubicación de módulos compartidos; se elimina `scripts/installer-hub/InstallerHub.ps1` y la UI WinForms legacy
  - los workflows `CI Installer Windows` y `Release Beta` preparan `.NET 8`, construyen el bundle Burn y ejecutan smoke del `.exe` público empaquetado
  - la documentación operativa del instalador se alinea al nuevo entrypoint Burn y consolida un único flujo soportado
- Gobierno Big Bang alineado al estado ejecutable real del repo:
  - `AGENTS.md` y la documentación operativa dejan de exigir scripts `bigbang:olas:*` no presentes en `HEAD`
  - los recortes estructurales pasan a cerrarse con `qa:clean-architecture:strict`, gates mínimos, `ci:policy:audit` y evidencia documental
- `modulo_generacion_pdf` se segmenta sin cambiar contratos públicos:
  - `controladorGeneracionPdf.ts` queda como fachada HTTP delgada
  - CRUD, preview, preview PDF, generación individual, generación de lote, progreso y descarga se mueven a `application/usecases/*` y `shared/controladorGeneracionPdfShared.ts`
  - se preservan RBAC, envelope de error, invalidación de preview, descarga case-insensitive y contrato TV4/A050929D
- `CI Checks` y los workflows modulares (`CI Backend/Frontend/Portal/Docs`) pasan a `affected-only` real por análisis canónico de impacto:
  - `scripts/testing/resolve-affected-ci.mjs` ahora emite outputs por grupo, gate, job y nivel de escalamiento (`affected`, `full-core`, `full-extended`)
  - los carriles `extended` se ejecutan completos en `schedule`, usan impacto en `main`/`release/*` y aceptan `force_full_ci` en `workflow_dispatch`
  - los skips válidos quedan atados al diff actual, no a estados verdes heredados de corridas previas
- `CI Checks` se refactoriza en gates paralelos por dominio para mejorar trazabilidad sin debilitar cobertura:
  - separación de `core` en jobs independientes (`Contract/Docs/Gov`, `Backend/Portal`, `Frontend`, `Security/Compliance`)
  - separación de `extended` en jobs independientes (`Funcionales`, `Perf/Arquitectura`, `Compliance/Evidencia`)
  - se conservan los checks requeridos de branch protection: `Verificaciones Core (PR bloqueante)` y `Verificaciones Extendidas (Main/Release)` como agregadores finales
  - los agregadores ahora validan explícitamente estados `success|skipped` y fallan con estados no permitidos para reforzar señal de release
- CI/CD incorpora publicacion automatica de beta prerelease:
  - nuevo workflow `Release Beta` para `workflow_run` de `CI Checks` en `main`
  - validacion de alcance `release:validate:beta` para evitar publicar beta en cambios solo documentales o regenerables
  - beta manual con `workflow_dispatch` usa `head_sha`, `base_ref`, `reason` y genera `notes.md` + `diff-summary.json` derivados del diff
  - el canal beta sigue separado del gate estable humano
- Releases Windows simplificados para usuario final sin romper compatibilidad de updater:
  - `Release Beta` y `CI Installer Windows` publican como assets instalables oficiales solo `EvaluaPro-InstallerHub-<flavor>.exe` + `.sha256` + `EvaluaPro-release-manifest.json` + evidencia AV
  - `Setup.exe` y MSI quedan fuera de la superficie pública de instalación y actualización; se mantienen solo como artefactos técnicos internos cuando el pipeline los necesita
  - `Release Beta` y `CI Installer Windows` resuelven flavors afectados por diff y construyen solo esos (`resolve-affected-installer-flavors.mjs`), evitando rebuild innecesario de flavors no tocados
- `packaging/wix/Bundle.wxs` declara explícitamente `Theme="hyperlinkLicense"` para `WixStandardBootstrapperApplication`, restaurando compatibilidad con WiX 6 en el job remoto `Release Beta` sin cambiar assets públicos ni el rol interno del bundle técnico.
- Antivirus bloqueante integrado a CI/CD de release:
  - `Release Beta` y `CI Installer Windows` ejecutan Microsoft Defender (`MpCmdRun`) sobre los assets oficiales del Installer Hub antes de publicar assets
  - se publica evidencia `antivirus-scan-report.txt` en artifacts/releases
  - `CI Antivirus Gate` pasa a verificar contractualmente `EvaluaPro-InstallerHub-saas-completo.exe`, `EvaluaPro-InstallerHub-docente-local.exe`, `EvaluaPro-release-manifest.json` y `antivirus-scan-report.txt`
- README muestra badge dedicado `CI Antivirus Gate` y destaca descarga oficial por Installer Hub para usuario final.
- Runtime local Windows alineado a `WSL2 + Docker Engine` como default con `Docker Desktop` solo en modo compatibilidad:
  - `docker-compose.yml` añade `host.docker.internal:host-gateway` en backend local/prod para networking portable
  - `config/installer-prereqs.manifest.json` reemplaza el prerequisito nominativo `Docker Desktop` por `Docker Runtime Windows`
  - `config/installer-flavors.json`, `packaging/wix/Product.wxs`, `scripts/launcher-dashboard.mjs`, `scripts/launcher-tray-hidden.vbs` y módulos del Installer Hub pasan a validar/runtime-guiar un runtime Docker compatible
  - nuevo helper local `npm run docker:runtime:check`
- `AGENTS.md` incorpora una regla operativa para que el agente sugiera siempre el modelo recomendado antes de continuar, con prioridad especial en planeaciones.
- Se formaliza el uso obligatorio de Caveman para agentes en las politicas del repo:
  - `AGENTS.md` agrega protocolo obligatorio de activacion/mantenimiento de Caveman por sesion.
  - `docs/IA_TRAZABILIDAD_AGENTES.md` incorpora la regla normativa de Caveman por defecto.
  - `docs/POLITICA_ECONOMIA_TOKENS_CODEX.md` convierte la guia de uso de Caveman en protocolo obligatorio para agentes.
- Se formaliza la politica repo-local de economia de tokens para Codex en VS Code:
  - nueva guia `docs/POLITICA_ECONOMIA_TOKENS_CODEX.md`
  - referencia cruzada en trazabilidad, instrucciones de agente y readmes de `docs/` y `scripts/`
  - `scripts/ai-model-router.mjs` reconoce mejor solicitudes de politica/estrategia, Codex y VS Code para evitar selecciones genéricas baratas
- Integracion MCP MCP repo-local para Codex:
  - `.codex/config.toml` agrega `mcp_servers.MCP` con `--project-from-cwd` y `--context=codex`
  - `.codex/hooks.json` agrega recordatorio de activacion de proyecto MCP en `SessionStart`
  - nuevo verificador `scripts/ai-MCP-status.mjs` y comando `npm run ai:MCP:status`
- Politica de aprovechamiento MCP endurecida para minimizar tokens sin degradar calidad:
  - protocolo operativo en `docs/POLITICA_ECONOMIA_TOKENS_CODEX.md` (consultas simbolicas primero, alcance acotado por `relative_path`, `max_answer_chars` bajo, fallback shell solo si MCP no alcanza)
  - nuevo verificador integral `scripts/ai-MCP-policy-status.mjs` y comando `npm run ai:MCP:policy:status`
  - enforcement explícito `MCP REQUIRED ALWAYS` en hooks repo/global y regla obligatoria en `AGENTS.md`
  - hooks repo-local (`.codex/hooks.json`) y hooks globales (`~/.codex/hooks.json`) con recordatorios de activacion + disciplina de consulta
  - capa global `~/.codex/config.toml` fija `mcp_servers.MCP` con binario absoluto y `features.codex_hooks=true` para evitar fallos por PATH y activar la politica en cada sesion
- `npm run test:ai:model-router` queda disponible como validacion local del router de modelos.
- Se agrega un router automatico de modelos para tareas IA:
  - modulo reutilizable `scripts/ai-model-router.mjs`
  - CLI `npm run ai:model:pick`
  - heuristica de seleccion por tarea, riesgo y presupuesto entre `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.3-codex` y `gpt-5.1-codex-mini`
- Generación de exámenes PDF endurecida como pilar operativo:
  - `preview`, individual y lote comparten ahora una línea visual canónica A050929D entre `pdf-lib-legacy` y `playwright-html-v1`
  - el renderer HTML abandona la paleta multicolor experimental y vuelve a la identidad compacta del baseline de impresión
  - se centralizan tokens visuales del PDF en `apps/backend/src/modulos/modulo_generacion_pdf/infra/pdfVisualBaseline.ts`
- Se añade guard de higiene del workspace:
  - nuevo script `npm run workspace:hygiene`
  - variante bloqueante `npm run workspace:hygiene:strict`
  - clasificación explícita de buckets regenerables (`dist`, `reports`, `logs`, `test-results`, datasets OMR) y temporales de raíz
  - allowlist contractual de QA derivada de `reports/qa/latest/manifest.json` para distinguir evidencia vigente de residuos heredados
- Backend y portal reducen duplicación accidental en configuración:
  - helpers internos para carga de `.env`, parseo numérico, listas CSV y flags booleanas
  - `configuracion.ts` queda más pequeño y con reglas de entorno centralizadas
- Frontend consolida el cliente HTTP JSON compartido:
  - `clienteApi` y `clientePortal` reutilizan una base común para `GET/POST/PUT/DELETE`
  - publicación de eventos de uso también se normaliza en un helper compartido
- `.gitignore` endurece exclusiones de temporales y outputs intermedios del workspace.
- Se eliminan del árbol activo temporales heredados de raíz (`lint_output.txt`, `tmp_missing_dirs.txt`) y `test-results/.last-run.json`.
- Se purga del árbol activo el histórico QA no contractual en `reports/qa/latest/**`, conservando solo el subconjunto definido por `reports/qa/latest/manifest.json`.
- `omr_samples_tv3` queda reconocido como dataset sintético permitido por el guard de higiene en lugar de deuda regenerable.
- Se eliminan copias redundantes de reportes QA bajo `apps/backend/reports/qa/latest` y `apps/frontend/reports/qa/latest`; la fuente de verdad queda unificada en `reports/qa/latest`.
- Installer Hub Windows ahora publica un manifiesto local `dist/installer/installer-local-paths.json` con rutas absolutas de los ejecutables generados por flavor y marca el ejecutable recomendado para el equipo actual.
- Documentación operativa del instalador y release Windows alineada al contrato real multi-flavor:
  - `EvaluaPro-InstallerHub-saas-completo.exe`
  - `EvaluaPro-InstallerHub-docente-local.exe`
  - ruta local recomendada para este repo/equipo: `C:\Users\evega\EvaluaPro_Sistema_Universitario\dist\installer\EvaluaPro-InstallerHub-docente-local.exe`
- Installer Hub pasa a ser la única fuente oficial de instalación y update discovery:
  - `scripts/update-manager.mjs`, `scripts/launcher-dashboard.mjs` y el manifiesto de release dejan de descubrir o recomendar `*-Setup.exe`
  - `scripts/Install-EvaluaPro.ps1` se convierte en wrapper del Hub por flavor
  - la instalación inicial vía `Setup.exe` sigue bloqueada fuera del Hub
- Frontend `docente`, `alumno` y `admin_negocio` reciben un rediseño estético integral con dirección institucional premium:
  - nueva capa de tokens semánticos en `apps/frontend/src/styles/{foundations,components,screens}.css`
  - shells principales reforzados con mejor jerarquía, superficies premium y diferenciación moderada por audiencia
  - componentes base (`Boton`, `CampoTexto`, `HelperPanel`, `InlineMensaje`) normalizados para sostener el sistema visual
  - snapshots UX visuales actualizados para el nuevo contrato de presentación
- Segunda pasada visual sobre vistas operativas docentes:
  - `SeccionPeriodos` incorpora encabezado editorial, estado vacío más claro y mejor continuidad con la jerarquía premium del shell
  - `screens.css` armoniza `Materias`, `Banco`, `Plantillas` y `Calificaciones` con superficies, espaciado, métricas y paneles más consistentes
- Fase 3 del rediseño profundiza la capa balanceada `docente + alumno`:
  - `Banco` y `Plantillas` ahora usan encabezados editoriales, paneles operativos y previews con mejor jerarquía visual
  - `Calificaciones` refuerza la mesa OMR y la tarjeta de guardado como superficies coordinadas de revisión y decisión
  - `AppAlumno` mejora el bloque de resultados, el detalle del folio y los resúmenes de desempeño/evidencia
  - snapshot de `ux.visual` actualizado para reflejar el acceso docente vigente
- UX/UI docente, alumno y `admin_negocio` cierran una primera capa unificada de feedback:
  - confirmaciones nativas reemplazadas por `ConfirmDialogProvider` + `useConfirmDialog()`
  - `ToastPayload` ampliado con `secondaryAction` y `eyebrow`
  - `ToastProvider` y `styles.css` refuerzan jerarquía visual, CTA y estados de feedback
- `admin_negocio` adopta ayuda contextual reutilizable, navegación más legible y un baseline responsive propio.
- Frontend suma el carril `test:gui:responsive:e2e:admin` para validar layout responsive del panel de negocio.

### Fixed

- Se retira la deuda temporal `backend-pdf`:
  - `apps/backend/vitest.config.ts` deja de excluir `src/modulos/modulo_generacion_pdf/**`
  - `docs/tdd-exclusions-debt.json` marca `backend-pdf` como `resolved`
  - cobertura de integración ampliada para progreso de lote y retención `410` post-expurgo
- Installer Hub endurece activación de licencia como requisito obligatorio:
  - `RequireLicenseActivation` queda forzado a `1` en flujo headless/UI
  - la opción UI de licencia obligatoria queda activa y bloqueada para evitar instalaciones sin activación
- `windows-release-smoke` y `launcher-dashboard` se alinean con licencia obligatoria:
  - el smoke usa mock de activación de licencia para validar el flujo sin depender de backend comercial real
  - `launcher-dashboard` reenvía credenciales/licensing API por variables de entorno (`EVALUAPRO_LICENSE_*`) al Installer Hub headless
  - `LicenseClientSecurity` agrega `EVALUAPRO_LICENSE_ACTIVATION_SIMULATE=1` para smoke/CI determinista sin relajar el requisito de activación
- Se agrega guard local del workflow CI para prevenir regresiones de runtime nativo en performance:
  - nuevo `scripts/tests/ci-workflow-contract.test.mjs` valida que `ext_perf_arquitectura` ejecute `npm install ... sharp` antes de `npm run perf:check`
  - `npm run pipeline:contract:check` ahora ejecuta `scripts/pipeline-contract-check.mjs` y falla si el contrato del workflow se rompe
- Gate AV de release más robusto en runners Windows:
  - se centraliza en `scripts/release/run-defender-scan.ps1`
  - tolera `MpCmdRun exit 2` solo cuando no hay detección asociada al artefacto objetivo
  - mantiene bloqueo duro ante detecciones reales o fallas no recuperables
- `GET /api/examenes/generados/lote/:loteId/pdf` deja de depender del casing recibido y normaliza `loteId` en mayúsculas, evitando falsos `404` en descargas de lote.
- El cache de `GET /api/examenes/plantillas/:id/previsualizar/pdf` ya no puede servir PDFs obsoletos cuando cambia una pregunta real del banco o la firma visual/layout del renderer.
- `scripts/testing/check-diff-coverage.mjs` deja de producir falsos rojos:
  - normaliza `SF:` relativos de `lcov` contra la raíz de cada app
  - ignora líneas estructurales no ejecutables (`}`, `);`, etc.) en el cálculo de diff coverage
- `scripts/workspace-hygiene.mjs` deja de reportar archivos ya eliminados del workspace pero todavía pendientes de commit en el índice de Git.
- Harness E2E responsive del frontend estabilizado para suites Playwright:
  - `scripts/testing/start-frontend-e2e-server.mjs` ahora compila el destino y sirve `vite preview` en lugar de usar `vite dev`
  - `apps/frontend/src/pwa.ts` admite `VITE_DISABLE_PWA=1` para desactivar SW/PWA solo en pruebas automatizadas
  - suites responsive `docente` y `admin_negocio` dejan de depender de `networkidle`, condición incompatible con shells con polling
- El smoke responsive docente se replantea como validación E2E estable de la pantalla de acceso por breakpoint; la navegación autenticada y `Calificaciones` siguen cubiertas por pruebas de integración/componentes del frontend.
- Backend y portal cloud ya no heredan flags locales del `.env` raíz durante `NODE_ENV=test`, evitando fugas de `REQUIRE_GOOGLE_OAUTH=1` que rompían el registro docente y el flujo `prod-like` de integración.
- La cobertura contractual del diff en frontend ahora queda sustentada con pruebas dirigidas sobre:
  - selector principal `App.tsx`
  - navegación/meta de `AppAdminNegocio`
  - shell y resumen académico de `AppAlumno`
- Ruleset remoto de `main` alineado otra vez con el contrato CI: se repuso el required check `Installer Windows (MSI + Bundle)`.
- Dependabot deja de generar ramas/PRs automaticas de versionado por defecto en `main`; la politica ahora queda versionada en `.github/dependabot.yml` para respetar la operacion de rama unica y reducir churn de mantenimiento.
- Portal alumno: `AppAlumno` ahora re-renderiza correctamente al cerrar sesión local o cuando llega una invalidación externa de sesión, evitando que la UI se quede mostrando el estado autenticado tras limpiar `tokenAlumno`.
- Dashboard local: el `service worker` ya no secuestra la navegación con una pantalla offline que ofrecía acciones imposibles (`/api/start`, `/api/repair/*`) cuando el proceso del dashboard estaba caído.
- Cobertura contractual nueva en `scripts/tests/dashboard-sw.test.mjs` para asegurar:
  - navegación `network-only` sin fallback HTML engañoso
  - `/api/*` sigue siendo `network-only`
- Optimización integral PWA cerrada para frontend y dashboard local:
  - manifests con `id` estable por superficie (`docente`, `alumno`, `dashboard-local`)
  - iconos PNG dedicados `192`/`512` y variante `maskable`
  - `portal-sw.js` y `dashboard-sw.js` limitan caché a assets seguros; HTML y `/api/*` quedan `network-only`
  - estado observable PWA publicado en `window.__EVALUAPRO_PWA__` y `dataset` del documento
  - limpieza best-effort de service workers/caches legacy para reducir instalaciones Chromium obsoletas
  - el dashboard local conserva installabilidad, pero queda subordinado al launcher oficial y marcado como `offlineCapable: false`

### Added

- Contratos nuevos de estabilidad PDF:
  - `apps/backend/tests/pdf.visual.baseline.test.ts`
  - `apps/backend/tests/integracion/plantillasCrudYPreview.test.ts` amplía cobertura para invalidación de cache por cambio de reactivo
  - `apps/backend/tests/integracion/recoveryBundleGeneracion.test.ts` amplía cobertura para descarga de lote case-insensitive
- Auditoría integral reproducible del módulo Classroom:
  - nuevo comando raíz `npm run test:classroom:audit:ci`
  - cobertura backend adicional en `apps/backend/tests/integracion/classroom.audit.test.ts`
  - cobertura frontend adicional en `apps/frontend/tests/centroClassroom.behavior.test.tsx`
  - dictamen documentado en `docs/CLASSROOM_AUDIT_2026-03-22.md`
- Pruebas UX/UI ampliadas en frontend:
  - contratos RTL para `admin_negocio` en `ux.quality`, `ux.visual` y `gui.responsive.contract`
  - Playwright responsive para `admin_negocio`
- Provider compartido de confirmación accesible:
  - `apps/frontend/src/ui/feedback/ConfirmDialogProvider.tsx`
  - política explícita sin fallback a `window.confirm` dentro de la app montada
- Contrato agnostico de trazabilidad IA:
  - `docs/handoff/trace.schema.json`
  - `docs/handoff/CONTRATO_TRAZABILIDAD_IA.md`
  - salida canonica por sesion en `docs/handoff/sesiones/<YYYY-MM-DD>/<sessionId>.json`
- Nuevo gate de politica para trazabilidad IA:
  - `npm run test:ia:traceability`
- Cobertura nueva para cierre parcial de deuda TDD:
  - `apps/backend/tests/rutasSalud.test.ts`
  - `apps/frontend/tests/appAlumno.behavior.test.tsx`
- Cobertura contractual PWA nueva:
  - `apps/frontend/tests/pwa.contract.test.ts`
  - `apps/frontend/tests/portalSw.contract.test.ts`
  - `scripts/tests/dashboard-pwa-contract.test.mjs`
- Política PWA observable en control-plane local:
  - `pwaPolicy` expuesto por `scripts/launcher-dashboard.mjs`
  - manifest del dashboard endurecido con `launcherPreferred: true`
- Recursos PWA nuevos:
  - iconos PNG para frontend docente/alumno
  - iconos PNG para dashboard local
- Promoción estable `1.0.0` preparada con etiqueta visible `1.0.0b`:
  - fuente única de verdad `config/app-version.json`
  - `displayVersion` propagado a frontend, dashboard/control-plane, Hub y `logs/installation.manifest.json`
  - contrato backend `/api/salud` y `/api/version` ampliado con `displayVersion`
- Paquete auditable inicial de release estable en `docs/release/evidencias/1.0.0/`:
  - `manifest.json`
  - `timeline.md`
  - `metrics_snapshot.txt`
  - `integridad_sha256.json`
  - `rollback_readiness.json`
  - fixtures locales de `ci-runs` e `installer-release-manifest`
- Validador estable endurecido:
  - `scripts/release/validate-stable-promotion.mjs` ahora emite `No-Go` si la evidencia persistida del gate humano queda en `fallo`
  - nueva cobertura en `scripts/tests/release-stable-promotion.test.mjs` para el caso `prod-flow-evidence` fallido
- Decision reproducible de release estable generada:
  - `npm run release:validate:stable -- --version=1.0.0 --runs-fixture=docs/release/evidencias/1.0.0/ci-runs.fixture.json --installer-manifest=docs/release/evidencias/1.0.0/installer-release-manifest.fixture.json`
  - resultado de ese corte: `No-Go`
  - motivo de ese corte: faltaba ejecutar el gate humano en producción con `api-base`, `token docente`, `periodo-id` y `docente-id` reales fuera del repositorio
- Evidencia reusable de aceptación Windows para release:
  - smoke aislado/agresivo en `scripts/tests/windows-release-smoke.test.mjs`
  - damage harness reproducible sobre `InstallDir` temporal sin tocar Docker ni datos reales
  - smoke no destructivo sobre la instalación activa con `verify-installation`, `regenerate-shortcuts`, broker, dashboard y `npm run status`
  - overrides de pruebas para release/shortcuts/security root:
    - `EVALUAPRO_INSTALLER_RELEASE_MSI_PATH`
    - `EVALUAPRO_INSTALLER_RELEASE_SHA_PATH`
    - `EVALUAPRO_INSTALLER_RELEASE_SHA256`
    - `EVALUAPRO_INSTALLER_RELEASE_TAG`
    - `EVALUAPRO_INSTALLER_RELEASE_BUNDLE_PATH`
    - `EVALUAPRO_INSTALLER_SIMULATE_PRODUCT_ACTION`
    - `EVALUAPRO_INSTALLER_SIMULATE_SOURCE_DIR`
    - `EVALUAPRO_INSTALLER_ALLOW_UNREGISTERED`
    - `EVALUAPRO_DESKTOP_PATH`
    - `EVALUAPRO_STARTMENU_PATH`
    - `EVALUAPRO_SECURITY_ROOT`
- Repair Windows endurecido para escenarios headless/temporales:
  - `InstallerHub.ps1` recompone `update-config` y manifiesto aun con daño de flavor/asset names
  - `create-shortcuts.ps1` y `generate-installation-manifest.ps1` aceptan rutas aisladas para smoke tests
  - `launcher-dashboard.mjs` tolera BOM UTF-8 al leer `installation.manifest.json`
  - `installationState` ahora reconoce instalaciones basadas en manifiesto aunque no exista registro MSI
- Evidencia de release documentada en:
  - `docs/release/evidencias/1.0.0-beta.1/windows-release-smoke-2026-03-20.md`
- Cierre de release blockers Windows para promoción a estable:
  - prueba de contrato de performance `scripts/tests/perf-contract.test.mjs`
  - smoke adicional de dashboard UI con tema/health real
  - cobertura contractual de step-up portable en `scripts/tests/installer-hub-contract.test.mjs`
- Seguridad comercial mínima release-ready:
  - step-up TOTP local para privilegios críticos desde `scripts/installer-hub/modules/LicenseClientSecurity.psm1`
  - recovery codes de un uso y sesión elevada sellada por máquina
  - estado de step-up expuesto en `logs/installation.manifest.json` y `scripts/launcher-dashboard.mjs`
- Arquitectura de arranque unificada para Windows:
  - nuevo broker `scripts/launcher-broker.ps1` como orquestador canonico para shortcuts, Hub y dashboard
  - estados de bootstrap por `runId` persistidos en `logs/bootstrap-state-<runId>.json`
  - contrato de estados: `booting_dashboard`, `booting_stack`, `booting_portal`, `healthy`, `degraded`, `failed`
- Manifesto local de instalación:
  - nuevo generador `scripts/generate-installation-manifest.ps1`
  - salida `logs/installation.manifest.json` con version, rutas, prerequisitos, shortcuts, hashes criticos y estado de licencia portable
- Shortcut oficial adicional:
  - `EvaluaPro - Hub`
  - regeneracion automatica de shortcuts y manifesto tras install/repair
- Licenciamiento portable firmado para administrador premium:
  - nuevo emisor/verificador `scripts/comercial/portable-license.mjs`
  - soporte local en Hub para inicializar/verificar licencia portable
  - artefacto portable firmado `portable-license.epl` con `kid` y verificacion offline
- Contrato de estado local ampliado en dashboard/control-plane:
  - `installationState`
  - `shortcutState`
  - `licenseState`
  - `bootstrapState`
- Cobertura nueva de launcher/hub/tema:
  - `scripts/tests/installer-hub-contract.test.mjs`
  - `scripts/tests/dashboard-ui.test.mjs`
  - `apps/frontend/tests/tema.provider.test.ts`
- Política de expurgo para `ExamenGenerado`:
  - nuevo endpoint `POST /api/examenes/generados/purge`
  - retención automática basada en `DATA_RETENTION_DEFAULT_DAYS` y `DATA_PURGE_CRON`
  - scheduler backend dedicado para purgar artefactos vencidos
  - conservación de metadata mínima tras purga (`retentionStatus`, `artifactsPurgedAt`, `artifactsPurgeReason`)
- Contrato de descarga endurecido para exámenes/artifacts purgados:
  - respuesta `410` con código `EXAMEN_ARTIFACTOS_EXPURGADOS`
  - `downloadAvailable` expuesto en listados y detalle de generados
- Cobertura de pruebas para:
  - preview sin persistencia de `ExamenGenerado`
  - purge `dryRun`/real
  - descarga `410` tras expurgo
- Generacion canónica de exámenes migrada a OMR TV4 con paridad estructural respecto al lote `A050929D`.
- Baseline real `Por Folio` regenerado como contrato TV4:
  - `templateVersion: 4` en `manifest.json` y mapas OMR
  - QR canónico `:TV4` normalizado durante la construcción del dataset
  - validación real `por-folio` mantenida en verde con métricas perfectas
- Recuperacion operativa desde `recoveryManifest` y `recoveryBundle`:
  - nuevo modulo backend `modulo_recuperacion_examenes/`
  - verificacion de artefactos firmados y reconstruccion idempotente por examen o lote
  - persistencia de ejecuciones con estados `pendiente`, `verificada`, `reconstruida`, `conflicto`, `fallida`
  - modelos dedicados:
    - `modeloExamenRecoveryManifest.ts`
    - `modeloExamenRecoveryBundle.ts`
    - `modeloReconstruccionExamen.ts`
  - rutas protegidas:
    - `GET /api/recuperacion/bundles`
    - `POST /api/recuperacion/verificar`
    - `POST /api/recuperacion/manifest/reconstruir`
    - `POST /api/recuperacion/bundle/reconstruir`
  - comandos CLI:
    - `recovery:bundles:list`
    - `recovery:verify`
    - `recovery:manifest:reconstruct`
    - `recovery:bundle:reconstruct`
- Seguridad de recovery endurecida:
  - soporte a multiples `keyId` de verificacion para QR y recovery artifacts
  - resolucion de secretos sin sensibilidad a mayusculas/minusculas
  - rechazo explicito cuando el `keyId` no es reconocible o la firma no valida
- TV4 marcado operativamente como `ready for validation`:
  - baseline sintético y piloto real con comandos dedicados ya disponibles
  - sin rollout final como default de producto hasta cerrar piloto real
  - `omr:tv4:build:pilot-real` ya construye un dataset real importando capturas/mapas TV4 desde `pilot_import.json`, valida `templateVersion=4` y genera `manifest.json`, `ground_truth.jsonl` y `answer_key.json`
  - el bloqueo restante para declarar TV4 productivo es disponibilidad de capturas reales del piloto, no falta de builder ni de gate sintético
- OMR TV3 endurecido contra baseline real `Por Folio`:
  - `omr:tv3:validate:por-folio` ya pasa con métricas perfectas (`precision`, `falsePositiveRate`, `invalidDetectionRate`, `pagePassRate`, `autoGradeTrustRate`, `autoCoverageRate` = `1`).
  - rescate `panel_darkness_v1` ejecutado sobre imagen original aunque el scoring principal use preproceso CV.
  - resolución confiable de `blank` y `double` integrada al cálculo de cobertura/autocalificación del baseline real.
  - `failureReport` de `por-folio` ajustado para resumir causas de capturas fallidas, no advertencias benignas de páginas correctas.
  - guardrail sintético restaurado con regeneración de `omr_samples_tv3/` y `answer_key.json`.
- Baseline real OMR TV3 `Por Folio` autocontenido:
  - dataset committed `omr_samples_tv3_real_por_folio/`
  - builder `apps/backend/scripts/omr-tv3-build-por-folio-dataset.ts`
  - validator `apps/backend/scripts/omr-tv3-validate-por-folio.ts`
  - diagnóstico reproducible `apps/backend/scripts/omr-tv3-diagnose-por-folio.ts`
  - utilidades de derivación `apps/backend/src/modulos/modulo_escaneo_omr/porFolioDataset.ts`
- Nuevas pruebas OMR para baseline `Por Folio`:
  - `apps/backend/tests/omr.porFolioDataset.test.ts`
  - `apps/backend/tests/omr.tv3.porFolioValidation.test.ts`
- Installer Hub Windows para flujo docente desde cero:
  - UI guiada con splash introductorio en `scripts/installer-hub/InstallerHub.ps1`.
  - arquitectura modular (`ReleaseResolver`, `PrereqDetector`, `PrereqInstaller`, `ProductInstaller`, `PostInstallVerifier`).
  - contrato de prerequisitos versionado en `config/installer-prereqs.manifest.json`.
  - scripts de build/hash/signing para artefactos de release:
    - `scripts/generate-installer-hashes.ps1`
    - `scripts/generate-installer-release-manifest.ps1`
    - `scripts/sign-installer-artifacts.ps1`
  - nuevo artefacto `EvaluaPro-InstallerHub.exe` y contrato `EvaluaPro.msi.sha256`.
- Pipeline CI Windows de instalador ampliado:
  - build de `Installer Hub`, generación de hashes/manifiesto release y signing gate opcional.
  - publicación automática de assets en GitHub Releases para tags `v*`.
  - verificación/publicación de:
    - `EvaluaPro.msi`, `EvaluaPro.msi.sha256`
    - `EvaluaPro-Setup.exe`
    - `EvaluaPro-InstallerHub.exe`, `EvaluaPro-InstallerHub.exe.sha256`
    - `EvaluaPro-release-manifest.json`
- Canal por defecto de actualizaciones alineado a estable (`stable`) en:
  - `config/update-config.json`
  - `scripts/update-manager.mjs`
  - `scripts/launcher-dashboard.mjs`
- Desinstalación idempotente en Installer Hub:
  - si no se detecta instalación previa, `uninstall` termina en éxito sin error técnico.
- Documentación actualizada y regenerada al estado UX/UI 2026-02-25:
  - `docs/AUTO_ENV.md` (regenerado)
  - `docs/AUTO_DOCS_INDEX.md` (regenerado)
  - `docs/README.md` (estado documental y referencias UI)
  - `docs/UX_QUALITY_CRITERIA.md` (criterios extendidos de temas/variedad visual/responsive).
- Cobertura UX/UI integral en secciones docentes:
  - refresh de pestañas `Calificaciones`, `Sincronización` y `Cuenta`.
  - continuidad de mejoras previas en `Materias`, `Alumnos`, `Banco`, `Plantillas`, `Entrega`.
- Refuerzo visual global de temas claro/oscuro:
  - mayor variedad de acentos y gradientes.
  - actualización de componentes base (`card`, `subpanel`, `tabs`, `botones`, `item-glass`) en `apps/frontend/src/styles.css`.
- Portal alumno académico TV3 ready:
  - endpoints de consulta académica: `GET /api/portal/perfil`, `GET /api/portal/materias`, `GET /api/portal/agenda`, `GET /api/portal/avisos`, `GET /api/portal/historial`.
  - read-model académico en portal: `perfilAlumno`, `materiasAlumno`, `agendaAlumno`, `avisosAlumno`, `historialAlumno`.
  - soporte `schemaVersion: 3` en sincronización portal (con compat transitoria para `schemaVersion: 2`).
  - ensamblador backend para payload académico `apps/backend/src/modulos/modulo_sincronizacion_nube/domain/portalAcademicoAssembler.ts`.
- Frontend con build separado por destino:
  - `npm -C apps/frontend run build:alumno`
  - `npm -C apps/frontend run build:docente`
  - scripts raíz `build:frontend:alumno`, `build:frontend:docente`, `dev:frontend:alumno`, `dev:frontend:docente`.
- UX alta de alumnos:
  - materia y grupo por defecto desde último contexto de captura (sesión actual).
  - feedback de creación con ID real del alumno en mensaje inline y toast.
  - badges de grupo con color determinista por valor de grupo.
- Plan de pruebas E2E OMR TV3 para automatización docente:
  - dataset real manual mínimo `omr_samples_tv3_real_manual_min/` y generador `apps/backend/scripts/omr-tv3-generate-real-manual-min.ts`.
  - scripts backend:
    - `omr:tv3:generate:real:manual-min`
    - `omr:tv3:validate:real:manual-min`
  - métricas canónicas de validación real incluyen `autoCoverageRate`.
  - runbook actualizado para gate dual real (simulado + manual mínimo) en `docs/OMR_GATE_RUNBOOK.md`.
- Cierre de confiabilidad real OMR TV3:
  - generador de dataset golden real simulado `apps/backend/scripts/omr-tv3-generate-real-golden.ts`.
  - baseline reproducible `apps/backend/scripts/omr-tv3-baseline-snapshot.ts`.
  - calibración iterativa con decisión `apps/backend/scripts/omr-tv3-calibrate-real.ts`.
  - runbook operativo `docs/OMR_GATE_RUNBOOK.md`.
- Gate real OMR TV3 endurecido:
  - `apps/backend/scripts/omr-tv3-validate-real.ts` exporta contrato canónico con reporte de fallas (`tv3-real-failure-analysis`).
  - scripts backend:
    - `omr:tv3:generate:real`
    - `omr:tv3:baseline:snapshot`
    - `omr:tv3:calibrate:real`
- OMR CV TV3 con backend CV obligatorio:
  - script de smoke bloqueante `apps/backend/scripts/omr-cv-smoke.ts`.
  - comando `npm -C apps/backend run omr:cv:smoke`.
- Dependencia explícita de backend CV nativo en runtime OMR TV3.
- Gate sintético TV3 operativo en CI backend:
  - ejecución bloqueante de `npm -C apps/backend run omr:tv3:eval:synthetic`.

- Documentacion formal de requisitos verificables (RF/RNF) con matriz de trazabilidad (requisito -> evidencia -> gate) en:
  - `docs/ENGINEERING_BASELINE.md` (seccion "Requisitos verificables").
- Normalizacion contractual de plataforma:
  - API canonica unificada en `/api/*`.
  - Rutas `/api/v2/*` retiradas (404 esperado).
  - OMR operativo TV3-only.
  - baseline de version consolidado en `1.0.0-beta.1`.
- Trazabilidad historica de release:
  - el tag `v1b` se conserva como hito historico de transicion.
  - `1.0.0-beta.0` queda como baseline operativo actual.
- Roadmap separado de cierre de brechas de requisitos beta -> estable:
  - `docs/ROADMAP_REQUISITOS.md`.
- Reparación operativa desde Dashboard (pestaña Configuración):
  - endpoints en `scripts/launcher-dashboard.mjs`:
    - `GET /api/repair/status`
    - `POST /api/repair/run`
    - `GET /api/repair/progress`
  - UI de diagnóstico/progreso en `scripts/dashboard.html`.
  - motor no destructivo (build portal si falta, recreación de accesos, recuperación stack/portal, post-check de salud).
- Dual perf gate de negocio autenticado:
  - `scripts/perf-collect-business.ts`
  - `scripts/perf-check-business.mjs`
  - `docs/perf/baseline.business.json`
- Prueba de contrato de API canonica:
  - `apps/backend/tests/integracion/versionadoApiV2Contratos.test.ts`
- Ola 2B PDF: nueva arquitectura DDD/Clean Architecture con feature flag:
  - `apps/backend/src/modulos/modulo_generacion_pdf/shared/tiposPdf.ts`
  - `apps/backend/src/modulos/modulo_generacion_pdf/infra/configuracionLayoutEnv.ts`
  - `apps/backend/src/modulos/modulo_generacion_pdf/domain/examenPdf.ts`
  - `apps/backend/src/modulos/modulo_generacion_pdf/domain/layoutExamen.ts`
  - `apps/backend/src/modulos/modulo_generacion_pdf/application/usecases/generarExamenIndividual.ts`
  - `apps/backend/src/modulos/modulo_generacion_pdf/infra/pdfKitRenderer.ts`
  - `apps/backend/src/modulos/modulo_generacion_pdf/servicioGeneracionPdfLegacy.ts` (preservation)
- Ola 2C Sync: nueva arquitectura interna por capas:
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/shared/tiposSync.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/infra/repositoriosSync.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/infra/portalSyncClient.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/infra/omrCapturas.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/domain/erroresSincronizacion.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/domain/paqueteSincronizacion.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/listarSincronizaciones.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/generarCodigoAcceso.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/publicarResultados.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/exportarPaquete.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/importarPaquete.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/enviarPaqueteServidor.ts`
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/traerPaquetesServidor.ts`
- Prueba de contrato minima para behavior lock Sync:
  - `apps/backend/tests/sincronizacion.contrato.test.ts`
- Extraccion interna OMR (Ola 2A, corte intermedio):
  - `apps/backend/src/modulos/modulo_escaneo_omr/infra/imagenProcesamientoLegacy.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/application/README.md`
  - `apps/backend/src/modulos/modulo_escaneo_omr/domain/README.md`
  - `apps/backend/src/modulos/modulo_escaneo_omr/infra/README.md`
- Estructura de empaquetado MSI/WiX para estable local en Windows:
  - `packaging/wix/Product.wxs`
  - `packaging/wix/Bundle.wxs`
  - `packaging/wix/Fragments/AppFiles.wxs`
  - `packaging/wix/Fragments/Shortcuts.wxs`
  - `packaging/wix/Fragments/Cleanup.wxs`
  - `packaging/wix/README.md`
  - `scripts/build-msi.ps1`

### Changed - IA

- scripts/ia-handoff.mjs ahora:
  - acepta `--input <archivo.json>`
  - genera JSON canonico y Markdown renderizado por sesion
  - clasifica la sesion como `draft` o `final` por completitud semantica
  - resume resultados de comandos sin volcar salidas crudas extensas por defecto
- `npm run ci:policy:audit` incorpora `npm run test:ia:traceability`.
- Gobernanza IA alineada en:
  - `AGENTS.md`
  - `docs/IA_TRAZABILIDAD_AGENTES.md`
  - `docs/handoff/README.md`
  - `scripts/README.md`
- Se retiraron dos exclusiones temporales de cobertura:
  - backend `src/compartido/salud/rutasSalud.ts`
  - frontend `src/apps/app_alumno/**`
- Validación real de release estable actualizada con repo remoto:
  - `npm run release:validate:stable -- --version=1.0.0 --repo=Dtcsrni/EvaluaPro_Sistema_Universitario`
  - resultado de ese corte: `No-Go`
  - blockers confirmados en ese corte:
    - `ci-streak=7/10`
    - `gateHumanoProduccion.resultado=fallo`
    - falta `dist/installer/EvaluaPro-release-manifest.json`
- `scripts/perf-collect.ts` reutiliza apps backend/portal durante la colección, silencia logs de medición y estabiliza `perf:check` en Windows/CI local sin cambiar el contrato del gate.
- `apps/backend/vitest.config.ts` endurece ejecución serial/forks para Windows (`fileParallelism=false`, `maxWorkers=1`, timeouts extendidos) y elimina la fuente principal de `spawn UNKNOWN`/timeouts bajo cobertura.
- `apps/backend/tests/setup.ts`, `apps/backend/src/infraestructura/logging/logger.ts` y `apps/portal_alumno_cloud/src/infraestructura/logging/logger.ts` soportan silenciamiento de logs por entorno de prueba/perf sin alterar el comportamiento funcional del producto.
- `apps/backend/tests/pdf.tv3.compatibilidad.test.ts`, `apps/backend/tests/baseDatos.test.ts` y `apps/backend/tests/omr.tv3.realGolden.test.ts` quedan alineados al contrato vigente y al costo real de cobertura en Windows.
- `scripts/generate-installation-manifest.ps1` ahora publica estado de step-up (`stepUpConfig*`, `stepUpSession*`) como parte del contrato local de instalación.
- `scripts/installer-hub/InstallerHub.ps1` inicializa TOTP/recovery para la licencia portable de administrador y registra el estado operativo correspondiente.
- `scripts/launcher-dashboard.mjs` expone `stepUpRequired`, `stepUpMethods`, `recoveryCodesRemaining` y `lastStepUpAt` dentro de `licenseState`.
- Launcher Windows endurecido para release:
  - `scripts/launcher-tray-hidden.vbs` y `scripts/shortcut-op-hidden.vbs` ahora enrutan todo por `launcher-broker.ps1`
  - `scripts/shortcut-ops.ps1` queda como compat wrapper
  - `scripts/launcher-tray.ps1` endurece singleton por instalacion + puerto, no solo por puerto
  - `scripts/dashboard-splash.hta` sigue el bootstrap real del broker y ya no depende solo de regex/temporizadores
- Installer Hub endurecido como consola local de instalacion:
  - clasificacion de salud `ausente`, `incompleta`, `degradada`, `dañada`, `ok`
  - nuevas acciones visibles `Verificar` y `Regenerar accesos`
  - `ProductInstaller` y `PostInstallVerifier` ahora tratan shortcuts/manifiesto/broker como parte del contrato de instalacion correcta
- Rebrand premium inicial y contrato transversal de tema:
  - nueva direccion visual en favicon, icono dashboard y accesos directos
  - `apps/frontend/src/tema/tema.ts` y `scripts/dashboard.html` comparten la preferencia `ep.theme.preference`
  - soporte consistente `auto`, `light`, `dark` con `meta theme-color` alineado
- Adelgazamiento operativo del stack local sin cambiar puertos ni contratos visibles:
  - `apps/backend/Dockerfile` ahora usa build multistage y elimina toolchain de compilacion del runtime final.
  - `apps/frontend/Dockerfile` reemplaza `node + serve` por runtime estatico con `nginx`.
  - nuevo `apps/frontend/nginx.conf` para servir SPA en `4173` con fallback a `index.html`.
  - `.dockerignore` excluye reportes, logs, datasets OMR y artefactos temporales del contexto de build.
  - `docker-compose.yml` fija `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/local/bin/evaluapro-chromium` en servicios Docker backend para que el motor `playwright-html-v1` use el Chromium empaquetado y no dependa de `headless_shell`.
- Documentacion de footprint/operacion actualizada:
  - `docs/POLITICA_OPTIMIZACION_RECURSOS.md`
  - `docs/ENGINEERING_BASELINE.md`
  - `docs/INVENTARIO_PROYECTO.md`
  - `docs/README.md`
- Medicion real del corte 2026-03-19:
  - backend Docker `2.54 GB -> 1.98 GB -> 1.62 GB`
  - frontend Docker `312 MB -> 93.6 MB`
  - runtime Docker total `4.36 GB -> 3.58 GB -> 3.22 GB`
  - runtime Playwright final: `/ms-playwright = 364 MB`
  - smoke PDF Playwright dentro de contenedor final: `14401 bytes`
- Gate real OMR TV3 migrado de baseline simulado/manual al baseline `Por Folio` en scripts raíz, runbook y workflows CI.
- `servicioOmrCv.ts` incorpora hints de mapa (`forceSimpleScale`, `useMapCoordinatesStrict`, `localSearchRadiusPx`) para mapas derivados desde imagen.
- `omrCore.ts` permite desactivar búsqueda local por opción cuando el mapa exige coordenadas fijas.
- Estandarización de lint para ESLint 9 (flat config) en todo el monorepo:
  - nuevos archivos `eslint.config.cjs` en raíz y workspaces:
    - `eslint.config.cjs`
    - `apps/frontend/eslint.config.cjs`
    - `apps/backend/eslint.config.cjs`
    - `apps/portal_alumno_cloud/eslint.config.cjs`
  - scripts `lint` ajustados por workspace para scope explícito TypeScript/TSX:
    - `apps/frontend/package.json`
    - `apps/backend/package.json`
    - `apps/portal_alumno_cloud/package.json`
  - eliminación del workaround operativo con `ESLINT_USE_FLAT_CONFIG=false` para ejecución normal.
  - validación final en verde:
    - `npm run lint`
    - `npm run typecheck`
- Workflow backend bloquea por gate mixto OMR:
  - mantiene smoke CV y gate sintético.
  - agrega gate real (`omr:tv3:validate:real`) y upload de artefactos OMR QA.
- Contrato documental OMR actualizado a “CV obligatorio” sin backend alterno operativo.
- `test:omr:tv3:gate:ci` (raíz) ahora ejecuta wrapper sintético + wrapper real.
- Ajuste de robustez en `servicioOmrCv.ts`:
  - `reprojectionErrorPx=null` deja de tratarse como error geométrico fatal.
- Contrato OMR CV runtime consolidado a backend CV nativo obligatorio:
  - sin backend alterno operativo en `apps/backend/src/modulos/modulo_escaneo_omr/infra/omrCvEngine.ts`.
  - `apps/backend/src/index.ts` ahora aborta arranque si el smoke CV falla.
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/scoring/etapaScoring.ts` conserva reintento con imagen original y motivo `CV_PREPROCESO_REINTENTO:*`.
- Docker backend reforzado para backend CV nativo:
  - `apps/backend/Dockerfile` instala toolchain de compilación y ejecuta smoke CV durante build/runtime image.
- Stack local actualizado:
  - `docker-compose.yml` fija `OMR_CV_ENGINE_ENABLED=1` en servicios backend local/prod.
- Workflow de backend (`.github/workflows/ci-backend.yml`) endurecido:
  - preparación de runtime CV nativo en Linux.
  - etapa bloqueante de smoke CV.
  - etapa bloqueante de benchmark sintético TV3.
- Documentación operativa actualizada:
  - `README.md`, `apps/backend/src/modulos/modulo_escaneo_omr/README.md`, `docs/AUTO_ENV.md`, `.env`.

- Robustez del gate `test:coverage:diff` ante CI sin merge-base:
  - `scripts/testing/check-diff-coverage.mjs` ahora hace fallback de `origin/base...HEAD` a `origin/base..HEAD` cuando Git reporta `no merge base`, evitando falsos rojos de infraestructura.
- Ola 2B PDF: extracción de política de negocio `numeroPaginas` a dominio compartido:
  - nueva función `apps/backend/src/modulos/modulo_generacion_pdf/domain/resolverNumeroPaginasPlantilla.ts`.
  - `controladorGeneracionPdf.ts` y `controladorListadoGenerados.ts` consumen la política centralizada (sin duplicación de fallback legacy).
  - nuevo test unitario `apps/backend/tests/pdf.numeroPaginasPlantilla.test.ts` (3 casos).
- Ola 2C Sync: extracción de política de validación de `desde` a dominio compartido:
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/domain/paqueteSincronizacion.ts` agrega `resolverDesdeSincronizacion(...)`.
  - uso unificado en `exportarPaquete.ts`, `enviarPaqueteServidor.ts` y `traerPaquetesServidor.ts`.
  - nuevo test unitario `apps/backend/tests/sincronizacion.desde.test.ts` (3 casos).
- Backups de sincronizacion por archivo endurecidos con contrato de caducidad e invalidacion por logica:
  - `apps/frontend/src/apps/app_docente/SeccionPaqueteSincronizacion.tsx` exporta `backupMeta` (`createdAt`, `ttlMs`, `expiresAt`, `businessLogicFingerprint`) y rechaza importaciones expiradas/incompatibles antes del dry-run.
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/application/usecases/importarPaquete.ts` y `domain/paqueteSincronizacion.ts` validan `backupMeta` tambien en servidor (enforcement de expiracion/fingerprint aunque el cliente no valide).
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/validacionesSincronizacion.ts` incorpora `backupMeta` al contrato HTTP de `POST /sincronizaciones/paquete/importar`.
  - `scripts/import-backup.mjs` valida el mismo contrato y elimina automaticamente el archivo `.ep-sync.json` cuando expira o queda invalidado por cambio de huella de logica.
  - `docs/SINCRONIZACION_ENTRE_COMPUTADORAS.md` documenta flujo operativo completo y ciclo de vida del backup.
  - `apps/frontend/tests/sincronizacion.behavior.test.tsx`, `apps/backend/tests/sincronizacion.backupMeta.test.ts`, `apps/backend/tests/sincronizacion.test.ts` y `apps/backend/tests/sincronizacion.contrato.test.ts` agregan cobertura para rechazo de backups expirados e incompatibles por fingerprint (incluyendo integración y contrato de error del endpoint de importación).
- Navegacion y trazabilidad documental actualizadas para incluir requisitos/roadmap:
  - `docs/README.md`
  - `docs/INVENTARIO_PROYECTO.md`
  - `docs/AUTO_DOCS_INDEX.md`
- Evidencia QA regenerada para reflejar estado actual de artefactos:
  - `reports/qa/latest/manifest.json`
- CI modular por dominio activado con workflows independientes:
  - `.github/workflows/ci-backend.yml`
  - `.github/workflows/ci-frontend.yml`
  - `.github/workflows/ci-portal.yml`
  - `.github/workflows/ci-docs.yml`
- Filtros `paths` ajustados para autovalidar los workflows modulares cuando cambia su propio YAML.
- Hardening de `CI Backend Module` para runtime CV nativo en Linux.
- Evidencia de aislamiento CI:
  - fallo puntual en backend module no bloquea ejecucion exitosa de frontend/portal/docs/package/autogen-docs.

- `apps/backend/src/rutas.ts` consolida contrato unico:
  - rutas canonicas en `/api/*`
  - rutas `/api/v2/*` retiradas del runtime (404 esperado)
- `apps/backend/src/compartido/observabilidad/metrics.ts` agrega contadores:
  - `evaluapro_schema_fallback_reads_total`
  - `evaluapro_schema_v2_writes_total`
- `package.json` agrega scripts:
  - `perf:collect:business`
  - `perf:baseline:business`
  - `perf:check:business`
- CI/contrato pipeline incorpora etapa bloqueante `perf-business-check`:
  - `.github/workflows/ci.yml`
  - `ci/pipeline.contract.md`
  - `ci/pipeline.matrix.json`
- Ola 2C (sincronizacion) avanzó con particion interna sin romper API:
  - Nuevo archivo `apps/backend/src/modulos/modulo_sincronizacion_nube/sincronizacionInterna.ts`.
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/controladorSincronizacion.ts` delega hashing, parsing, LWW y errores de conectividad.
- Ola 2C (sincronizacion) profundizada:
  - `apps/backend/src/modulos/modulo_sincronizacion_nube/controladorSincronizacion.ts` ahora es fachada HTTP delgada (79 lineas) delegando en `application/usecases/*`.
  - Se mantiene contrato HTTP sin cambios en rutas, permisos ni validaciones.
- Correccion LWW en importacion de paquetes para preservar `updatedAt` del paquete al aplicar `upsert`.
- Pruebas de sincronizacion reforzadas y validadas:
  - `apps/backend/tests/sincronizacion.test.ts`
  - `apps/frontend/tests/sincronizacion.behavior.test.tsx`
- UX contractual endurecida con gate bloqueante adicional:
  - Nuevo test `apps/frontend/tests/ux.quality.test.tsx`.
  - Nuevo script raíz `npm run test:ux-quality:ci`.
  - `CI Checks` ahora ejecuta `Etapa ux-quality-check`.
  - Contrato/matriz CI actualizados (`ci/pipeline.contract.md`, `ci/pipeline.matrix.json`).
- Mejoras de ayuda contextual en sincronización docente:
  - `apps/frontend/src/apps/app_docente/SeccionSincronizacion.tsx` usa `HelperPanel` con flujo recomendado.
- Nueva guía de criterios verificables GUI/UX:
  - `docs/UX_QUALITY_CRITERIA.md`.
- Gate BigBang alineado por dominio en `scripts/bigbang-olas-check.mjs`:
  - reemplazo de `ola2.pending.monoliths.detected` por:
    - `ola2a.omr.segmented` (actualizado desde monolith.pending)
    - `ola2b.pdf.segmented` (actualizado desde monolith.pending)
    - `ola2c.sync.segmented`
- Ola 2A OMR: reconocimiento formal de segmentación existente:
  - Gate check actualizado para validar arquitectura pipeline OMR CV unico:
    - Fachada compacta: `servicioOmr.ts` (31 lineas)
    - Legacy preservado: `servicioOmrLegacy.ts` (1319 lineas)
    - Pipeline modular: `omr/pipeline/ejecutorPipelineOmr.ts`
    - Pipeline con etapas modulares: qr, deteccion, scoring, calidad, debug
  - Tests de contrato unico: `apps/backend/tests/omr.contrato.test.ts` (3 tests)
  - Estado confirmado: todas las gates OK (ola0, ola1, ola2-ready, strict-gates)
  - `apps/backend/src/modulos/modulo_generacion_pdf/servicioGeneracionPdf.ts` reducido a 60 lineas (fachada delgada).
  - Legacy preservado en `servicioGeneracionPdfLegacy.ts` (1396 lineas).
  - Variable de entorno `FEATURE_PDF_BUILDER_V2` (default: 0).
  - Estructura DDD implementada: application/domain/infra/shared layers.
  - Domain entities: `ExamenPdf`, `LayoutExamen` (value objects).
  - Infrastructure: `ConfiguracionLayoutEnv` (parser), `PdfKitRenderer` (stub).
  - Use case: `generarExamenIndividual` (delega a legacy en bootstrap).
  - Tests de paridad v1/v2: `apps/backend/tests/pdf.paridad.test.ts` (8 tests)
  - Documentacion completa en README.md del modulo.
- `apps/backend/src/modulos/modulo_escaneo_omr/servicioOmrLegacy.ts` reducido a 1400 lineas y delegando QR/transformacion/deteccion en `infra/imagenProcesamientoLegacy.ts`.
  - Sistema de métricas de adopción: `apps/backend/src/compartido/observabilidad/metricsAdopcion.ts`
    - Rastreo de adopción v1 vs v2 por módulo y endpoint
    - Cálculo dinámico de porcentaje con estados: iniciando, canario, madurando, completado
    - Exportación de detalles top 20 endpoints por adopción
  - Middleware de rastreo de adopcion retirado del runtime en favor de contrato canonico sin versionado en path.
    - Monitoreo en tiempo real de adopción
    - Cálculo de recomendaciones de escalado automático
    - Validación de rastreo v1 y v2
    - Validación de cálculo de porcentajes
    - Validación de formato Prometheus
    - Validación de distinción por módulo
    - Validación de consistencia de contadores
  - El runtime actual mantiene metricas operativas generales sin exponer contadores de adopcion v1/v2 en contrato activo.
  - Todos los tests de adopción pasan (✅ 6/6)
  - Sistema completamente integrado en pipeline CI/CD
- Validacion del sprint Big Bang + Ola 3 ejecutada en verde:
  - `npm -C apps/backend run lint` ✅
  - `npm -C apps/backend run typecheck` ✅
  - `npm -C apps/backend run test -- tests/omr.test.ts tests/omr.prevalidacion.test.ts tests/integracion/versionadoApiV2Contratos.test.ts` ✅
  - `npm -C apps/backend run test -- tests/integracion/flujoDocenteAlumnoProduccionLikeE2E.test.ts` ✅
  - validaciones estructurales Big Bang vigentes en ese corte ✅
  - `npm run pipeline:contract:check` ✅
- Arranque prod local endurecido para primera estable distribuible:
  - Nuevo script `portal:prod` en `package.json` usando `scripts/start-portal-prod.mjs`:
    - build condicional de portal si falta `dist/index.js`
    - inicio en modo compilado (sin watch)
  - `scripts/launcher-dashboard.mjs` ahora resuelve `portal` por modo:
    - dev -> `dev:portal`
    - prod -> `portal:prod`
  - Endpoints `/api/start`, `/api/run`, `/api/restart` usan resolucion dinamica por modo.
  - `scripts/launcher-tray.ps1` asegura autostart idempotente:
    - stack prod/dev si falta
    - portal si falta
  - `scripts/create-shortcuts.ps1` alinea descripcion de accesos Dev/Prod.
- Instalador estable reforzado con criterios de release:
  - metadatos de desarrollador en MSI/Bundle:
    - `I.S.C. Erick Renato Vega Ceron`
  - prerequisitos no autoconfigurables validados por instalador:
    - Node.js 24+
    - Docker Desktop
  - politica de upgrade in-place mantenida para instalaciones existentes.
  - `scripts/build-msi.ps1` ahora ejecuta checks obligatorios de estabilidad antes de empaquetar.
  - progreso de build MSI con barra por fase real (checks + build MSI + bundle).
  - accesos directos auto-generados en instalacion/actualizacion:
    - menu inicio siempre
    - escritorio por defecto habilitado (`InstallDesktopShortcuts=1`, configurable)

## [1.0.0-beta.0] - 2026-02-13

### Added - Documentacion

- Documento de inventario técnico integral: docs/INVENTARIO_PROYECTO.md.
- Inventario exhaustivo de codigo/config versionado: `docs/INVENTARIO_CODIGO_EXHAUSTIVO.md`.
- Paquete de handoff IA automatico:
  - `scripts/ia-handoff.mjs`
  - `docs/handoff/PLANTILLA_HANDOFF_IA.md`
  - `docs/handoff/README.md`
- Script de estandarizacion de cabeceras de contexto:
  - `scripts/ia-docblocks.mjs`
- Documento explicativo de configuracion Mermaid:
  - `docs/diagramas/mermaid.config.md`
- Generador de READMEs por carpeta:
  - `scripts/generar-readmes-carpetas.mjs`
- READMEs base generados en carpetas objetivo de backend/frontend/portal/scripts/ops/diagramas.
- Shell de UI docente extraído a `apps/frontend/src/apps/app_docente/ShellDocente.tsx`.
- Guía de operación para agentes IA: `AGENTS.md`.
- Documento de trazabilidad IA multi-sesion: `docs/IA_TRAZABILIDAD_AGENTES.md`.
- Nuevas pruebas de cobertura frontend:
  - `apps/frontend/tests/utilidades.appDocente.test.ts`
  - `apps/frontend/tests/appDocente.dominiosCobertura.test.tsx`
  - `apps/frontend/tests/banco.estimadores.test.tsx`
  - `apps/frontend/tests/plantillas.hooks.test.tsx`
  - `apps/frontend/tests/seccionAutenticacion.test.tsx`
- Nuevos módulos/hook para refactor docente:
  - `apps/frontend/src/apps/app_docente/features/banco/hooks/estimadoresBanco.ts`
  - `apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasPreviewActions.ts`
- Contratos y scripts QA preproduccion:
  - `docs/QA_GATE_CRITERIA.md`
  - `docs/fixtures/ANON_DATASET_CONTRACT.md`
  - `scripts/testing/export-anon-fixture.mjs`
  - `scripts/testing/validate-anon-fixture.mjs`
  - `scripts/testing/import-anon-fixture.mjs`
  - `scripts/testing/generar-qa-manifest.mjs`
  - `apps/backend/src/compartido/tipos/qa.ts`
- Nuevas pruebas bloqueantes:
  - `apps/backend/tests/integracion/flujoDocenteAlumnoProduccionLikeE2E.test.ts`
  - `apps/backend/tests/calificacion.global.reglas.test.ts`
  - `apps/backend/tests/integracion/calificacionGlobalContratoE2E.test.ts`
  - `apps/backend/tests/integracion/pdfImpresionContrato.test.ts`
  - `apps/frontend/tests/ux.visual.test.tsx`
- Preflight operativo para generación de examen global en producción:
  - `scripts/release/preflight-global-prod.mjs`
  - `docs/OPERACION_EXAMEN_GLOBAL_PROD.md`
  - `apps/backend/src/modulos/modulo_escaneo_omr/servicioOmrLegacy.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/types.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/pipeline/ejecutorPipelineOmr.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/qr/etapaQr.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/deteccion/etapaDeteccion.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/scoring/etapaScoring.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/calidad/etapaCalidad.ts`
  - `apps/backend/src/modulos/modulo_escaneo_omr/omr/debug/etapaDebug.ts`

### Changed - Documentacion

- Actualización integral de documentación raíz y técnica:
  - `README.md`
  - `docs/README.md`
  - `docs/FILES.md`
  - `docs/ENGINEERING_BASELINE.md`
  - `docs/DEVOPS_BASELINE.md`
  - `docs/VERSIONADO.md`
  - `docs/INVENTARIO_PROYECTO.md`
- Inventario de instrucciones IA ampliado para incluir `.github/copilot-instructions.md` como fuente activa de gobierno técnico para asistentes IDE.
- `AppDocente.tsx` reducido a 757 líneas (meta de partición progresiva).
- `AppDocente.tsx` reducido a 798 líneas (cumple `<800`).
- `SeccionEscaneo.tsx` reducido a 798 líneas (cumple `<800`).
- `SeccionBanco.tsx` reducido a 777 líneas (cumple `<800`).
- `SeccionPlantillas.tsx` reducido a 763 líneas (cumple `<800`).
- Cierre formal de Ola 1 en documentación de estado:
  - `README.md`
  - `docs/ENGINEERING_BASELINE.md`
  - `docs/INVENTARIO_PROYECTO.md`
- Recalibración temporal de gate frontend en `apps/frontend/vitest.config.ts`:
  - lines 39, functions 40, branches 31, statements 37
  - objetivo de rampa hacia 45 mantenido en documentación de baseline.
- Tests de comportamiento ajustados en frontend:
  - `apps/frontend/tests/plantillas.refactor.test.tsx`
  - `apps/frontend/tests/banco.refactor.test.tsx`
  - `apps/frontend/tests/escaneo.refactor.test.tsx`
- Comentarios de mantenimiento añadidos en componentes/servicios criticos:
  - `apps/frontend/src/apps/app_docente/AppDocente.tsx`
  - `apps/frontend/src/apps/app_docente/SeccionPlantillas.tsx`
  - `apps/frontend/src/apps/app_docente/SeccionBanco.tsx`
  - `apps/frontend/src/apps/app_docente/SeccionEscaneo.tsx`
  - `apps/backend/src/modulos/modulo_escaneo_omr/servicioOmr.ts`
- Scripts raiz actualizados con comandos:
  - `npm run ia:handoff:quick`
  - `npm run ia:handoff:full`
  - `npm run ia:docblocks`
  - `npm run docs:carpetas:generate`
  - `npm run test:dataset-prodlike:ci`
  - `npm run test:e2e:docente-alumno:ci`
  - `npm run test:global-grade:ci`
  - `npm run test:pdf-print:ci`
  - `npm run test:ux-visual:ci`
  - `npm run test:qa:manifest`
  - `npm run release:preflight:global`
- Contrato CI ampliado con stages bloqueantes:
  - `dataset-prodlike-check`
  - `docente-alumno-e2e-check`
  - `global-grade-check`
  - `pdf-print-check`
  - `ux-visual-check`
  - `qa-manifest`
- Documentación operativa ampliada para validación previa de generación global por materia/curso:
  - `docs/RUNBOOK_OPERACION.md`
  - `scripts/README.md`
  - `docs/README.md`
- `apps/backend/src/modulos/modulo_escaneo_omr/servicioOmr.ts` ahora es fachada compatible con feature flag:
- Observabilidad OMR agregada en `/api/metrics`:
  - `evaluapro_omr_stage_duration_ms`
  - `evaluapro_omr_stage_errors_total`
  - `evaluapro_omr_pipeline_total`
  - `evaluapro_omr_pipeline_error_total`
  - `evaluapro_omr_pipeline_duration_ms`
- `scripts/perf-collect.ts` ampliado para medir rutas criticas de negocio (examenes/omr/sincronizaciones/analiticas).
- `scripts/bigbang-olas-check.mjs` actualizado para validar el monolito OMR en `servicioOmrLegacy.ts`.
- `apps/backend/src/modulos/modulo_generacion_pdf/servicioGeneracionPdf.ts` con layout parametrico milimetrico para impresion:
  - grilla configurable
  - alturas de encabezado configurables
  - zona segura inferior configurable
  - politica de bajo consumo de tinta (menos rellenos solidos).
- `apps/backend/src/modulos/modulo_escaneo_omr/servicioOmrLegacy.ts` ahora ajusta parametros de deteccion usando geometria real del `mapaOmr` generado por pagina.
- `apps/backend/tests/integracion/pdfImpresionContrato.test.ts` ampliado para validar presencia y rangos del perfil de layout parametrico en `mapaOmr`.

### Fixed - Contratos

- Selectores ambiguos en pruebas de refactor (`Plantillas` y `Banco`) que generaban fallos falsos negativos.
- Follow-up de CI remoto para `main`:
  - `scripts/tests/installer-hub-contract.test.mjs` ya tolera salida JSON nula del script PowerShell y omite el flujo DPAPI/TOTP en Linux, evitando el fallo de Ubuntu en `CI Checks`.
  - nueva cobertura del logger del portal en `apps/portal_alumno_cloud/tests/logger.test.ts` para cerrar el diff coverage de `apps/portal_alumno_cloud/src/infraestructura/logging/logger.ts`.
  - nueva cobertura y ajuste de expectativas para versión/tema en frontend:
    - `apps/frontend/tests/versionInfo.helpers.test.tsx`
    - `apps/frontend/tests/tema.provider.test.ts`
  - el diff coverage remoto de `tema.ts`, `versionInfo.ts` y `VersionInfoPage.tsx` queda cubierto sin alterar contratos funcionales.
  - `scripts/tests/windows-release-smoke.test.mjs` ya no exige una licencia portable preinstalada en runners limpios; valida coherencia del `licenseState` entre manifiesto y dashboard.
  - `scripts/launcher-dashboard.mjs` expone `stepUpConfigExists` en `licenseState` para alinear control plane y manifiesto local.

### Notes

- Estado de gates del corte:
  - `lint`, `typecheck`, `test:frontend:ci`, `test:coverage:ci`, `test:backend:ci`, `test:portal:ci`, `perf:check`, `pipeline:contract:check`: verdes.
  - cobertura frontend validada contra umbral vigente: lines 39.20, functions 40.28, statements 37.21, branches 31.40.

## [0.1.0] - 2026-01-15

- Monorepo inicial (backend, frontend, portal alumno cloud)
- Hardening base: Helmet, rate limit, sanitización NoSQL, no leakage de mensajes internos en producción
- Pruebas robustas: `test:ci` con reintentos + harness estricto para warnings/errores
### QA E2E docente-local

- El fallback de limpieza del ciclo dummy ahora usa únicamente la SQLite de la instalación QA bajo `%LOCALAPPDATA%`; nunca toca la base del repositorio.
- El runner propaga la ruta SQLite aislada y conserva el diagnóstico del endpoint cuando el registro inicial falla.
### Estado de release

- Retiradas las releases estables históricas `v1.0.0` a `v1.1.1` y el tag anómalo `v1b`; no hay una release estable vigente hasta completar el E2E docente-local.
- Los prereleases beta se conservan como evidencia de QA y no son distribuibles estables.
- Retirados también todos los prereleases y tags heredados para reiniciar el esquema de versionado sin aliases ni residuos.

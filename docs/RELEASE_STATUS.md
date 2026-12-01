# Estado de releases

## Estado vigente revalidado: 2026-11-30

- GitHub reporta `hub-v1.2.29` como última release estable pública. La versión fuente de este checkout es `1.2.32`; la release candidata sigue sin promover.
- La PR #336 sigue abierta y en borrador; su HEAD actual es `6329bdc9aa536b4aa468afffe0db1089af22b3b6`. CI de ese SHA sigue en ejecución. El fallo previo de `installer-contract-check` ocurrió en PowerShell/.NET de Ubuntu antes de validar el snapshot; se excluyó solo ese caso en Linux y permanece activo en la suite Windows. La evidencia de cobertura integral previa sigue siendo 77 lotes locales, no una corrida nueva para el SHA actual.
- La instalación docente local está internamente alineada en `1.2.31`: manifiesto, `config/app-version.json`, `config/hub-version.json` y API `/api/version`. Desde el host, API `/api/salud/live`, UI `/` y broker `/api/status` respondieron HTTP 200. Las solicitudes sin elevación del sandbox no alcanzaban el loopback local; no representan indisponibilidad del runtime. El acceso directo enfocó la instancia AppHost existente y no dejó una segunda instancia.
- El preflight autenticado con el cliente API devolvió `1.2.31`, sesión válida y los 10 scopes ya aprobados. El aviso `JWT_SECRETO` ausente corresponde al entorno aislado de pruebas de rendimiento, que limpia secretos heredados y usa configuración temporal; no describe la autenticación del runtime docente.
- La última revisión de la pantalla encontró 18 credenciales `EvaluaPro API CLI`; se revocaron las 17 anteriores y quedó una con los 10 scopes aprobados, vencimiento 2026-12-30. El preflight actual confirma que la credencial conservada sigue autenticando; no se volvió a abrir ni modificar la gestión de credenciales.
- El preflight actual `GET /evaluaciones/v2/classroom/estado` confirma que Classroom está desconectado y no hay `googleUserId` configurado. No se consultaron cursos, actividades ni notas, y no se ejecutaron importaciones ni escrituras. Hace falta completar la vinculación Google autorizada antes de validar una sesión Classroom real.
- En local pasaron `npm run test:perf:contract` (3/3), `npm run perf:check` (4 presupuestos) y `npm run perf:check:business` (6 presupuestos). `business-auth` mide rutas protegidas de la misma API Docente y usa SQLite efímera; no es otro producto, por lo que se conserva el gate.
- La corrida de cobertura completa local cumplió los umbrales configurados: backend 74.15% statements, 64.94% branches, 80.30% functions y 76.78% lines; portal 67.43%, 56.37%, 79.04% y 69.98%; frontend 75.53%, 71.14%, 76.59% y 79.15%, respectivamente.
- **Decisión de release: No-Go.** Faltan gates verdes para el SHA actual, integrar la PR y ejecutar gates sobre el SHA resultante de `main`; validar Classroom en modo lectura cuando esté vinculada la cuenta Google; y completar el workflow de instalador firmado, descarga pública, instalación/actualización aislada, preservación de datos y rollback. No instalaré artefactos de PR ni publicaré mientras falte evidencia obligatoria.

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

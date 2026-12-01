# Estado de releases

## Revalidación local: 2026-12-01; estado remoto más reciente disponible: 2026-12-01 UTC

- GitHub confirma `main` en `514b6f63f0b0f3e45fd13c9b5ed3551ef596e06d` y la PR #336 integrada. El último registro remoto previo identifica `hub-v1.2.29` (publicada el 2026-11-23) como estable; no pude consultar `releases/latest` en este turno porque el acceso REST/remote falló por red y `gh` no tiene sesión. El árbol del candidato `49208df8e0ad3190551c167d13af0c37f64204e6` coincide con el merge commit. El código fuente mantiene la candidata significativa `1.2.32`.
- `CI Checks` terminó en verde para el SHA de `main` (`[run 46564505968](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46564505968)`), y `Security CodeQL` y `CI Antivirus Gate` también pasaron. En `CI Checks`, los pasos de cobertura de backend, portal y frontend fueron **omitidos**; por tanto ese run no acredita cobertura completa.
- `CI Installer Windows` terminó en verde para el SHA final de `main` (`514b6f63f0b0f3e45fd13c9b5ed3551ef596e06d`, [run 46581340768](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46581340768)). Build MSI/bundle, manifiesto/hash, antivirus, gate de firma, E2E completa y prueba visual PDF con Edge pasaron. La evidencia detallada está en [ci-installer-candidate-46581340768.md](release/evidencias/1.2.32/ci-installer-candidate-46581340768.md). No se publicó una release estable ni se verificó un asset público.
- La instalación local `docente-local` conserva `1.2.31` en `package.json`, manifiesto y paquetes de backend, frontend y portal. Hoy no hay proceso EvaluaPro ni listeners en `4000`, `4173` o `4519`; los GET de salud devuelven `HttpRequestException`. Se lanzó el acceso directo normal (PID inicial 14572), pero el proceso terminó sin levantar servicios. No se ejecutó updater ni reparación. La candidata `1.2.32` aún no está instalada.
- La limpieza del 2026-11-30 revocó 17 credenciales antiguas y conservó una con los 10 scopes aprobados; vence el 2026-12-30. La última verificación autenticada fue previa a este corte. El SDK `EvaluaproClient` espera `baseUrl` como origen (`http://127.0.0.1:4000`); pasar la ruta `/api` duplica el prefijo y genera `/api/api/...`. El preflight actual no pudo continuar porque el runtime local está detenido.
- La última lectura autenticada de Classroom registró `conectado=false`, sin identidad Google configurada. Este corte no pudo revalidar ese estado porque el runtime está detenido. No se leyeron cursos, actividades ni notas, ni hubo importaciones o escrituras. La evidencia real de Classroom de solo lectura sigue bloqueando el gate estable.
- Dependabot terminó con `security_update_not_possible` en los runs [46564547868](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46564547868) y [46564548629](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46564548629), para `glob`/`minimatch`. El lock incluye `glob@10.5.0` y `minimatch@9.0.9` en dependencias transitivas de producción; también hay `minimatch@10.2.6` en herramientas de desarrollo y `glob@7.2.3` por ExcelJS, que no está en el rango afectado de glob. Los avisos oficiales actuales marcan `glob@13.0.7` o `14.0.2` y `minimatch@11.0.1` como corregidos ([glob](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249)). No se encontraron imports directos en `apps/` o `scripts/`; eso limita la evidencia de alcanzabilidad, pero no elimina el hallazgo del lock. Hace falta revisar compatibilidad de dependencias padre y obtener aprobación antes de cambiar dependencias de producción. No se aplicaron overrides ni migraciones.
- La cobertura local completa terminó en verde el 2026-11-30 para el árbol `821a0e3a32a3b7dcc7ed7543d01c81c51117e217`, idéntico al de `main` (`514b6f63…`): backend 77/77 lotes sin fallos y merge de reportes con exit 0; portal 11/11 archivos y 32/32 pruebas; frontend superó el mínimo con 79.14% de líneas. `omrJobsWorkflow` pasó 17/17 pruebas; el lote aislado tardó 28 min 51 s. El runner emite heartbeats y conserva logs durante lotes largos. El CI de `main` omitió los tres pasos de cobertura, así que su run no la acredita.
- El manifiesto QA de `reports/qa/latest/manifest.json` sigue ligado al commit `e5efba7f55ca3b746e18658c9d4df90320ee5934` y a una generación del 2026-11-06. No acredita el SHA final y debe regenerarse por el gate estable; la cobertura local ya no es un pendiente.
- El parche de control SPEC-163 vuelve opcional el smoke docente productivo sin relajar Classroom ni QA. Sus pruebas focales (86/86), contrato de pipeline (77/77), `sdd:audit`, deuda de exclusiones TDD, `test:release:policy` (76/76), `docs:check`, `lint`, `typecheck`, `version:check` y `git diff --check` pasan en local. El gate TDD no comprueba el orden rojo-verde; el rojo de la regresión se observó al implementarla. El cambio conserva `1.2.32` y no modifica el payload del instalador.
- **Decisión de release: No-Go.** El build firmado del instalador y su E2E para `main` ya pasaron; faltan QA fresca para el candidato, Classroom real ligado al SHA, decisión aprobada sobre dependencias transitivas afectadas, promoción pública con hash/rollback verificados y actualización/validación local de todas las partes a `1.2.32`. El runtime local también requiere recuperación documentada antes del siguiente preflight. No instalar un artefacto de PR o sin firma.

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

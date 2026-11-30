# Estado de releases

## Corte verificado: 2026-11-30

- La última release estable pública reportada por GitHub es
  [`hub-v1.2.29`](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v1.2.29),
  publicada el 2026-11-23 desde el SHA `79dcd7052de889439895e33ea6256ae0687303dd`.
- Incluye el instalador firmado `EvaluaPro-InstallerHub-docente-local-v1.2.29.exe`,
  checksum SHA-256 y manifiesto.
- La rama `main` consultada apunta a `6b838fdba199b094596c6093a0125d38369b3c1d`.
- El checkout declara `1.2.32` como candidata para un conjunto significativo de
  estabilidad, identidad de build, versión única app/Hub y compatibilidad OMR.
  Aún no está promovida ni publicada. La lectura actual del `package.json`
  instalado confirma `1.2.31` y el ejecutable existe, pero falta `manifest.json`;
  no hay procesos ni listeners de API/UI/broker. El cierre local de cobertura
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
  Classroom respondió 401. Aún faltan CI/Installer Windows para el SHA candidato,
  artefacto firmado, evidencia QA fresca y E2E aislada de instalación,
  actualización, preservación de datos y rollback. La primera ejecución de CI para
  `d059caf9c06b118026ef4a4ba170d889345fa210` falló en `docs-check`: `routes-check`
  no reconocía el validador multipart explícito de los nuevos endpoints XLSX. El
  gate señaló `rutasAnaliticas.ts`; se agregó validación nombrada del archivo y
  pruebas focales, y queda pendiente repetir CI en el SHA con la corrección.
  La huella generada del evaluador OMR fue regenerada y su verificador pasó; no
  cambió el comportamiento de calificación. Por ello esta candidata sigue No-Go.
  Las correcciones de esta candidata conservarán `1.2.32`; no se elevará otra
  versión para cada arreglo. En la consulta previa a GitHub no se encontraron
  tags/releases `1.2.31` o `1.2.32`; verificar el estado remoto de nuevo antes de
  promover.
- El preflight Classroom disponible respondió 401; por tanto no existe evidencia
  de E2E real para esta candidata. Los tests y mocks no satisfacen ese requisito.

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

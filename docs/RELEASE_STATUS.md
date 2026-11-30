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
  Aún no está promovida, publicada ni verificada como instalación. La cobertura
  local integral pasó: 77/77 lotes backend con merge exitoso, portal 11/11 archivos
  y 32/32 pruebas, más la cobertura mínima frontend. Los dos gates locales de
  rendimiento pasan: `perf:check` verifica 4 presupuestos y
  `perf:check:business` verifica 6. El aviso previo de `JWT_SECRETO` provenía
  del proceso de benchmark iniciado fuera del launcher; el secreto sí está
  presente en la configuración de la instalación activa. Los collectors ahora
  fuerzan configuración de prueba y bases efímeras, sin leer ni copiar secretos
  de producción. La sesión Classroom respondió 401; y aún faltan CI/Installer
  Windows, artefacto firmado y E2E de instalación/actualización para este SHA.
  La verificación backend vía workspace también detectó un bloqueo anterior a
  Vitest: `pretest:omr:fingerprint:check` encuentra desalineada la huella generada
  del evaluador. No se regeneró en este cambio porque ese ajuste pertenecería al
  alcance OMR, no al aislamiento de los collectors.
  Por ello esta candidata sigue No-Go. Las correcciones de su alcance conservarán
  `1.2.32`; no se elevará otra versión para cada arreglo. En la consulta previa a
  GitHub no se encontraron tags/releases `1.2.31` o `1.2.32`; verificar el estado
  remoto de nuevo antes de promover.
- La sesión Classroom disponible respondió 401 durante el preflight de lectura;
  por tanto no existe evidencia de E2E real para esta candidata. Los tests y mocks
  no satisfacen ese requisito.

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

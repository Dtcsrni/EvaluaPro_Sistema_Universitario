# Installer Hub (Windows)

Esta guía cubre el Installer Hub que se distribuye para el perfil `docente-local` en Windows. Consulta [GitHub Releases](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/latest) para identificar la descarga pública actual; el valor de `main` o una release en borrador no equivale a un instalador publicado.
Bootstrapper oficial de Windows para instalacion, reparacion y desinstalacion de Xadiva Pro.
La superficie pública es `WiX Burn + Bootstrapper Application WPF .NET 8 + helper .NET nativo headless`.
El contrato visual y UX del Hub vive en `DESIGN.md`.

La [guía de firma privada](FIRMA_PRIVADA.md) describe la verificación Ed25519, el registro del editor, las claves de confianza y su renovación. Ningún instalador registra automáticamente una raíz en Windows.

## Objetivo

- Ejecutar instalacion, reparacion o desinstalacion desde una GUI guiada.
- Verificar y preparar los prerequisitos de Windows para `docente-local`.
- Para `docente-local`, preparar el runtime Node embebido local para dashboard,
  tray y accesos directos.
- Encadenar el `MSI` por medio de `Burn` con elevacion, cache, repair/uninstall y logging nativos.
- Ejecutar configuracion operativa, activacion de licencia y validacion final con helper controlado bajo contrato JSON.
- Dejar trazabilidad en logs por sesion para soporte tecnico.
- Para `docente-local`, centralizar la plataforma local nativa: `SQLite + API + Web docente`.
- `docente-local` se instala en Windows con Node.js embebido y SQLite local.

## Flujo funcional

1. Elevacion UAC administrada por `WiX Burn`.
2. Apertura de la BA `WPF .NET 8` y seleccion guiada.
3. Deteccion de modo:
   - `install`
   - `repair`
   - `uninstall`

4. Analisis de requisitos de equipo desde helper Burn (`detect-prereqs`) con estado visual de:
   - SO/arquitectura/disco/red
   - runtime Node embebido local en Windows
   - persistencia SQLite local

5. Planificacion y ejecucion del chain MSI por Burn.
6. Configuración operativa en el helper .NET nativo post-install (`post-install`), distribuido en el mismo ejecutable firmado de la BA. No depende de PowerShell, Windows Script Host ni `ExecutionPolicy`.

7. Verificacion post-instalacion.
8. Blindaje local de licencia:
   - almacenamiento cifrado de token con DPAPI (`LocalMachine`)
   - baseline de integridad local (hash SHA-256 + MAC)
   - activacion opcional contra `/api/comercial-publico/licencias/activar`

9. Pantalla de cierre con acciones (ver logs, reintentar, cerrar).

## Estructura y componentes

- Bundle publico:
  - `packaging/wix/Bundle.wxs`

- Bootstrapper Application:
  - `packaging/wix/BurnBootstrapperApp/EvaluaPro.BurnBootstrapperApp.csproj`
  - `packaging/wix/BurnBootstrapperApp/EvaluaProBootstrapperApplication.cs`
  - `packaging/wix/BurnBootstrapperApp/MainWindow.xaml`

- Helper headless:
  - `packaging/wix/BurnBootstrapperApp/NativeInstallerHelper.cs`
  - Se ejecuta como modo interno del bootstrapper firmado con el contrato JSON existente.

- Inventario de runtime y excepciones: `docs/installer/windows-runtime-inventory.md`.
- `scripts/installer-burn/` permanece como código fuente de tooling/flavors heredados; no se distribuye como runtime del payload público `docente-local`.

La superficie de instalación es el bundle Burn con BA WPF. El build local y el
bundle descargable son artefactos distintos; solo el bundle adjunto a una
release pública se puede recomendar a usuarios finales. Esta guía no habilita
otros perfiles.

## Contratos de release

Asset público considerado para la distribución actual:

- `docente-local/EvaluaPro-InstallerHub-docente-local-v<version>.exe`
- `docente-local/EvaluaPro-InstallerHub-docente-local-v<version>.exe.sha256`
- `EvaluaPro-release-manifest.json`

Artefactos internos de build:

- `dist/installer/_internal/<flavor>/EvaluaPro-<flavor>.msi`
- `dist/installer/_internal/<flavor>/EvaluaPro-<flavor>.msi.sha256`
- `dist/installer/_internal/<flavor>/*.wixpdb`
- `dist/installer/_internal/burn-bootstrapper-app/` como publish temporal de la BA durante el build.

Manifest de prerequisitos versionado:

- `config/installer-prereqs.manifest.json`

Manifest de release generado:

- `dist/installer/EvaluaPro-release-manifest.json`
- campos minimos: `version`, `channel`, `assetName`, `sha256AssetName`, `publishedAt`
- campos extendidos piloto: `build.version`, `build.commit`, `artifacts[]` (`name`, `sha256`, `signed`), `deployment.target`

## Build local

```powershell
npm run installer:release:prepare
```

Este comando prepara el flavor `docente-local` en un solo flujo: primero revisa la configuración Authenticode con `signing:doctor`, luego construye y firma localmente. Si falta el certificado, detiene el flujo antes del build. La firma regenera hashes y manifiesto al terminar. Rechaza un TSA externo y conserva la validación del certificado. No crea ni instala confianza automáticamente.

`npm run installer:hub:build`:

- publica la BA `WPF .NET 8`,
- compila `MSI + Bundle Burn` por flavor,
- genera el entrypoint publico `EvaluaPro-InstallerHub-<flavor>-v<version>.exe`.
- Este build es solo para Windows. En WSL/Linux el script falla al inicio con un mensaje explicito y no intenta ejecutar WiX.

Tras `npm run installer:hub:build`, el repo deja un manifiesto local con rutas absolutas en:

- `dist/installer/_internal/installer-local-paths.json`

En este repo/equipo, el ejecutable recomendado para instalacion docente local queda en:

- `dist/installer/docente-local/EvaluaPro-InstallerHub-docente-local-v<version>.exe`

## Configuracion operativa y primer uso

- El Hub no expone configuracion avanzada en la UI. Para `docente-local`, resuelve la configuracion tecnica con defaults internos y valores existentes cuando aplique, sin mostrar campos de Mongo/puertos/CORS al usuario final.
- Si falta configuracion critica de la plataforma local, el flujo falla en `configuracion_operativa` (fail-fast) y no permite dejar instalacion incompleta.
- En `docente-local`, portal/sync, OAuth/Classroom, correo y activacion comercial no exigida se difieren al primer uso. La plataforma local debe poder quedar lista sin URL ni credenciales de portal.
- Defaults estandar recomendados (si no hay config previa):
  - `DATABASE_URL=file:C:/ProgramData/EvaluaPro/data/evaluapro.db`
  - `BACKEND_DATABASE_URL=file:C:/ProgramData/EvaluaPro/data/evaluapro.db`
  - `NODE_ENV=production`
  - `PUERTO_API=4000`
  - `PUERTO_PORTAL=4518`
  - `CORS_ORIGENES=http://localhost:4173,http://127.0.0.1:4173`
  - `EVALUAPRO_FLAVOR=docente-local`
  - `PORTAL_SYNC_REQUIRED=0` mientras la integracion cloud quede diferida.
  - `PORTAL_ALUMNO_URL`, `PORTAL_ALUMNO_API_KEY` y `PORTAL_API_KEY`: se completan al activar portal/sync; si se activa durante instalacion, el Hub conserva/genera la clave compartida.
  - `update.channel=stable`, `requireSha256=true`.

- Variables cubiertas por instalador:
  - backend/portal: `DATABASE_URL`, `BACKEND_DATABASE_URL`, `JWT_SECRETO`, `CORS_ORIGENES`, `PORTAL_ALUMNO_URL`, `PORTAL_ALUMNO_API_KEY`, `PORTAL_API_KEY`
  - entorno/plataforma local: `NODE_ENV`, `PUERTO_API`, `PUERTO_PORTAL`
  - recuperacion segura: `PASSWORD_RESET_ENABLED`, `PASSWORD_RESET_TOKEN_MINUTES`, `PASSWORD_RESET_URL_BASE`
  - OAuth/Google: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_CLASSROOM_CLIENT_ID`, `GOOGLE_CLASSROOM_CLIENT_SECRET` (opcional para el cliente Desktop de Classroom), `GOOGLE_CLASSROOM_REDIRECT_URI`, `REQUIRE_GOOGLE_OAUTH`
  - correo: `CORREO_MODULO_ACTIVO`, `NOTIFICACIONES_WEBHOOK_URL`, `NOTIFICACIONES_WEBHOOK_TOKEN`
  - licencia: `ApiComercialBaseUrl`, `TenantId`, `CodigoActivacion`, `RequireLicenseActivation`, `LICENCIA_ACCOUNT_EMAIL`
  - actualizaciones automaticas: `channel`, `owner`, `repo`, `assetName`, `sha256AssetName`, `requireSha256`, `feedUrl` en `config/update-config.json`

- Runtime operativo reflejado en `logs/installation.manifest.json`:
  - `installation.runtimeTarget`
  - `installation.requireDockerRuntime`
  - `runtime.embeddedNode.present|path|version`
  - `runtime.wsl.distro|nodeVersion|dockerReady` solo cuando el flavor requiere Docker

Baseline no destructivo para comparar footprint/instalacion por corte:

- `npm run installer:docente:baseline`
- Presupuesto vigente del flavor `docente-local`: Bundle <= 240 MiB y payload
  MSI <= 180 MiB. El margen cubre el runtime nativo de Windows y las
  dependencias funcionales de PDF/OMR; si el artefacto excede estos valores,
  debe auditarse antes de retirar cualquier componente.
- Debe complementarse con E2E VM para tiempos reales, prompts UAC, RAM idle y ciclo `install|repair|update smoke|uninstall`; el runner captura `/api/update/status` como evidencia `manifest/update-status.json`.

Activacion segura opcional al instalar (GUI o headless):

- `-ApiComercialBaseUrl`
- `-TenantId`
- `-CodigoActivacion`

Si se proporcionan `TenantId` y `CodigoActivacion`, el Hub activa licencia y guarda token cifrado con DPAPI.
Para cliente instalable macOS (cuando aplique), la estrategia equivalente es almacenamiento en Keychain del sistema.
Utilitario cross-platform de referencia: `scripts/comercial/secure-license-store.mjs` (DPAPI/Keychain).

## Pipeline CI Windows

Workflow: `.github/workflows/ci-installer-windows.yml`

Etapas principales:

1. `npm ci`
2. instalacion de `.NET SDK 8` y WiX CLI
3. gates de contrato (`test:wix:policy`, `test:installer-hub:contract`)
4. publish BA + build MSI + bundle Burn
5. smoke del ejecutable publico empaquetado
6. generacion de hashes y release manifest
7. signing gate opcional
8. publicacion de artefactos y release assets

Regla de publicacion:

- tags `v*` publican release assets.
- tags con `alpha`, `beta` o `rc` se marcan como `prerelease`.
- tags sin esos sufijos se marcan como release estable (`latest`).

## Exit codes (estandarizados)

- `0`: exito.
- `10`: prerequisitos no cumplidos tras intento.
- `20`: descarga o verificacion fallida.
- `30`: instalacion MSI fallida.
- `35`: configuracion operativa fallida.
- `40`: validacion post-instalacion fallida.
- `50`: blindaje local de licencia/integridad fallido.

## Manejo de fallos y casos limite

- Para `docente-local`, `Node.js` host en Windows queda como prerequisito obligatorio con remediacion automatica:
  - Windows valida y prepara `Node 24` host junto con un runtime Node embebido privado del producto;
  - la remediacion se enfoca en dejar API y Web docente activos sobre SQLite local; el portal alumno local no forma parte del criterio de listo.
- Sin internet: bloqueo temprano y opcion de reintento.
- Asset o API no disponible: reintentos controlados y mensaje accionable.
- Hash invalido: aborta y purga artefacto descargado.
- MSI con codigo no-cero: mapeo a mensaje entendible + log tecnico.
- Uninstall sin instalacion previa: salida idempotente en exito.
- Limpieza total: requiere confirmacion explicita.
- Desinstalacion estandar: retira binarios y accesos; preserva datos operativos, licencia local y logs salvo flujo confirmado de limpieza total.

## Flujos Docker reservados para perfiles futuros\n\nEstos flags no forman parte del instalador distribuido de `docente-local`. Se documentan como contratos internos del repositorio; no deben anunciarse ni habilitarse hasta aprobar y publicar un perfil futuro.\n\n## Flags de bootstrap runtime Docker

- `EVALUAPRO_INSTALLER_AUTO_BOOTSTRAP_WSL=1`:
  - habilita bootstrap semiautomatico;
  - ejecuta solo pasos host marcados como `autoRunnable`;
  - siempre conserva guia local para pasos manuales restantes.

- `EVALUAPRO_INSTALLER_WSL_DISTRO=<distro>`:
  - fija distro objetivo para bootstrap cuando no hay distro de usuario detectada.

- Solo para pruebas/contrato:
  - `EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE`
  - `EVALUAPRO_INSTALLER_SIMULATE_WSL_BOOTSTRAP`
  - `EVALUAPRO_INSTALLER_SIMULATE_WSL_NODE_BOOTSTRAP`
  - `EVALUAPRO_INSTALLER_SIMULATE_WSL_NODE_MAJOR`
  - `EVALUAPRO_INSTALLER_SIMULATE_AUTO_BOOTSTRAP`
  - `EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE_AFTER_BOOTSTRAP`
  - `EVALUAPRO_INSTALLER_SIMULATE_DOCKER_RUNTIME_MODE_AFTER_AUTO`

## Operacion recomendada para soporte

1. Revisar logs de sesion Installer Hub.
2. Verificar versiones y hashes de los assets descargados.
3. Correlacionar codigo de salida con el modulo fallido.
4. Ejecutar reparacion antes de desinstalacion en incidentes no destructivos.
5. Para operaciones de alto nivel desde Dashboard, exigir sesion local step-up activa y usar solo la allowlist `hub-install|hub-repair|hub-update-apply|hub-uninstall`; desinstalacion requiere confirmacion explicita.

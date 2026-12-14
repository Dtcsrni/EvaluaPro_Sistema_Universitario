---
id: SPEC-176
titulo: Actualización sin bloqueos del AppHost
version: 1.0.0
fecha: 2026-12-04
autor: Codex
modulo: modulo_installer_windows
estado: approved
---

# SPEC-176: Actualización sin bloqueos del AppHost

## Contexto

La actualización estable 1.2.32 se instaló después de recuperación manual. La evidencia local mostró que el instalador se descargaba dentro de `LOCALAPPDATA\EvaluaPro` y que el AppHost seguía ejecutándose mientras Burn desinstalaba el bundle previo y el helper sustituía el payload. Esto puede bloquear la carpeta `logs` o el ejecutable anterior. Además, un fallo borrando los respaldos después de confirmar el commit se reportaba como fallo de instalación, aunque el payload nuevo ya estuviera validado.

La solución debe mantener la descarga fuera de la raíz instalada, cerrar solo el AppHost de esa misma instalación antes de aplicar MSI/Burn, y tratar la limpieza de un payload ya comprometido como una operación recuperable que nunca active rollback del payload vigente.

## Requisitos Funcionales

- **REQ-001:** El AppHost descarga y registra el Installer Hub bajo `%LOCALAPPDATA%\EvaluaProInstaller\installer-hub\updates\<version>`, fuera de la raíz instalada; el resolver de Hub confiable busca esa misma ubicación.
- **REQ-002:** Después de planificar y antes de `Apply`, el Installer Hub solicita cierre ordenado por la canalización local autenticada del AppHost cuya imagen coincide exactamente con la raíz objetivo. Si una versión antigua no ofrece ese canal, solicita el cierre normal de esa ventana verificada. Espera su salida con límite y no aplica cambios si no puede verificarla.
- **REQ-003:** El helper nativo comparte el mismo mecanismo de cierre y vuelve a verificar el AppHost de esa raíz antes de reemplazar o retirar payload. No mata procesos por nombre ni afecta otra instalación.
- **REQ-004:** Una vez escrito el estado de transacción `committed`, un error al limpiar el respaldo no revierte ni convierte la instalación aplicada en fallo. Se conserva el diario hasta que una ejecución posterior pueda limpiar el respaldo; el diario se elimina al final para evitar transacciones parciales sin diario.
- **REQ-005:** La generación del manifiesto cierra cada stream usado para calcular SHA-256.

## Criterios de Aceptación

- **AC-001 (REQ-001):** El contrato prueba la ubicación externa tanto para descarga como para resolución de Hub confiable y rechaza regresión a `EvaluaPro\updates`.
- **AC-002 (REQ-002):** La prueba verifica que el cierre por canalización, la validación de identidad y la espera acotada ocurren antes de `IEngine.Apply`; el cierre normal es el fallback para versiones anteriores y un fallo finaliza la operación sin aplicar.
- **AC-003 (REQ-003):** La prueba verifica la identidad por ruta/tiempo de inicio, que el nombre de canalización coincide con AppHost y la ausencia de terminación forzada del proceso AppHost.
- **AC-004 (REQ-004):** La prueba verifica que `committed` desactiva rollback antes de limpieza, que se preserva el diario cuando falla la limpieza y que la limpieza de respaldo precede al borrado del diario.
- **AC-005 (REQ-005):** La prueba verifica disposición explícita del stream de hash.
- **AC-006:** Pasan la prueba de contrato local focal, el build Release del helper WiX, los contratos AppHost/Installer Hub relacionados y las auditorías SDD/TDD aplicables. El E2E de instalación solo se ejecuta en raíz QA aislada, nunca sobre datos reales.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | La descarga y la resolución usan staging externo versionado | `scripts/tests/installer-update-staging.contract.test.mjs` | Contrato focal aprobado local (1/1); compilación Release aprobada, E2E pendiente |
| REQ-002 | El AppHost de destino se cierra antes de Burn Apply | `scripts/tests/installer-update-staging.contract.test.mjs` | Contrato focal aprobado local (1/1); compilación Release aprobada, E2E pendiente |
| REQ-003 | El helper valida proceso propio y cierra sin terminar procesos ajenos | `scripts/tests/installer-update-staging.contract.test.mjs` | Contrato focal aprobado local (1/1); compilación Release aprobada, E2E pendiente |
| REQ-004 | El commit sobrevive a limpieza diferida con diario recuperable | `scripts/tests/installer-update-staging.contract.test.mjs` | Contrato focal aprobado local (1/1); compilación Release aprobada, E2E pendiente |
| REQ-005 | El hash del manifiesto no retiene handles de archivo | `scripts/tests/installer-update-staging.contract.test.mjs` | Contrato focal aprobado local (1/1); compilación Release aprobada, E2E pendiente |

## Verificación local del 12 de diciembre de 2026

En la base local 2e1d3c6a se compiló EvaluaPro.BurnBootstrapperApp 1.2.34 con SDK 10.0.401 en Release para win-x64. SHA-256 del ejecutable sin firma 7D51E79C3CD05DB32F284964740A9B1C78242ABA744BE24236C31D2C7A21E11B. Pasaron los 49 contratos de staging, cierre de AppHost y ciclo del Hub. El ejecutable por sí solo no incluye el paquete de actualización.

Los manifiestos de los candidatos 47639511613 y 47716922753 indican 8d839698 y c9130eb. Ambos difieren del módulo InstallerHubTransaction.psm1 local y carecen de 67edf4e6. La instalación activa 1.2.33 no se modificó. La actualización y la reversión reales quedan sin validar.

## Verificación local del 13 de diciembre de 2026

En la instalación docente activa se ejecutó el helper nativo Release del commit 0047019d contra el paquete 1.2.34. Se mantuvo abierto el archivo package.json sin permiso de eliminación. El helper cerró el AppHost, promovió cinco componentes y alcanzó la versión backend 1.2.34. El bloqueo provocó IOException antes del commit. El helper devolvió 1, restauró 1.2.33 y retiró el diario. Coincidieron los hashes de los archivos críticos comprobados y se recuperó la configuración original. Tras abrir el acceso directo, la API informó host listo y SQLite disponible. Este caso prueba el rollback real del payload, no una reversión del registro de Windows Installer ni una falla de limpieza posterior al commit.

A continuación se aplicó el bundle firmado desde la ruta externa de actualizaciones. Burn detectó 1.2.33.0 y terminó con código 0 sin reinicio. Se detectaron dos defectos en 1.2.34. La retirada del bundle anterior eliminó la configuración antes de que el helper iniciara su transacción y el ZIP no incluía el verificador de firma. Se restauró el archivo de configuración desde el respaldo cifrado antes de iniciar la aplicación. Las 83 tablas conservaron sus recuentos y los 38 archivos de datos sus hashes.

El parche 1.2.35 protege la configuración mediante DPAPI del usuario antes de Apply, la recupera en OnApplyComplete y valida las entradas obligatorias del ZIP real. La prueba `pwsh -NoProfile -File scripts/tests/installer-upgrade-environment.ps1` requiere la compilación Release del helper y cubre instalación nueva, restauración, conservación y conflicto concurrente.

### Resultado del parche 1.2.35

Se repitió el bloqueo de package.json en la instalación activa 1.2.34 con el helper Release a085a3a6. Se observó 1.2.35 en el backend tras sustituir cinco componentes. El fallo de acceso produjo rollback automático, sin diario pendiente. Se verificó el manifiesto anterior, los hashes de todos los archivos declarados presentes y el arranque de 1.2.34 con SQLite disponible.

Después se aplicó el instalador de 1.2.35 firmado localmente (SHA-256 `05ad53d42b630f2fdb7fea5cde49a3116ad1dde72281dba747a840f041a42602`). Burn terminó con código 0 sin reinicio. El registro de Windows indicó 1.2.35.0 para MSI y Hub. La configuración se conservó sin intervención, los 19 archivos críticos coincidieron con el manifiesto y el verificador instalado aceptó el EXE. El ZIP instalado coincidió con el de compilación. Se comprobaron los recuentos de las 83 tablas, integridad rápida de SQLite, claves foráneas y SHA-256 de los 38 archivos de datos. El panel informó versión 1.2.35 en estado idle y la API confirmó host listo y SQLite disponible.

La aplicación se actualizó desde staging local, sin publicar ni descargar una versión del repositorio. No se indujo un fallo de limpieza posterior al commit. Los resultados no certifican distribución pública.

### Registro MSI y permisos de reversión en Windows

El MSI instalado 1.2.35 tenía RemoveExistingProducts en 1401, antes de InstallInitialize (1500). La compilación corregida lo programa en 1501 y comprueba la tabla InstallExecuteSequence del MSI con scripts/installer/Assert-MsiRollbackSequence.ps1. La prueba de contrato se encuentra en scripts/tests/installer-update-staging.contract.test.mjs.

En una copia local de Product.wxs exclusiva para QA se añadió InstallExecute en 6500 y una acción de error tipo 19 en 6550, después de RegisterProduct (6100) y antes de InstallFinalize (6600). Esta copia utilizó versión de ensayo 1.2.36.0 y el mismo UpgradeCode. El error no forma parte del producto distribuible.

En la primera ejecución no elevada se observó la retirada del registro anterior y el registro provisional del candidato. Tras el error intencionado, Windows Installer informó 1401 con acceso denegado (5) al reconstruir la clave de desinstalación de 1.2.35 en HKLM. El MSI quedó anunciado (1), sin instalación completa. La reparación elevada del Hub firmado original terminó en 0 y restituyó ProductCode y PackageCode, estado instalado (5), MainFeature local (3), SHA-256 de la caché MSI y los 19 archivos críticos. Cambiaron la ruta de caché de Windows y la fecha de generación del manifiesto. Esta reparación asistida no equivale a rollback automático.

El Hub corregido comprueba antes del cierre del AppHost si puede recrear el registro de los productos que Burn detectó como MajorUpgrade. Solo consulta permisos en el registro. Si faltan, detiene la operación antes de Apply. Para repetir el ensayo se requiere respaldo vigente, revisión de los códigos de producto, autorización del usuario y verificación posterior de estados MSI, anuncios, caché, configuración, datos y disponibilidad.

### Repetición elevada en Windows local del 13 de diciembre de 2026

La reparación dejó el MSI instalado pero sin su asociación de UpgradeCode en HKCU. El primer ensayo elevado mantuvo ambos registros simultáneamente. Ese caso no acredita la reversión. Tras respaldar y restituir el valor correspondiente al ProductCode original y verificar RelatedProducts, Burn detectó MajorUpgrade. El Hub ahora interrumpe la instalación antes del cierre si existe el payload con un Hub anterior, falta el MSI candidato y no se detecta ningún MSI para actualizar. Reparación y desinstalación siguen disponibles.

En el segundo ensayo se observó en HKLM la secuencia 1.2.35 → ninguno → 1.2.36 de QA → ninguno → 1.2.35. El error SPEC176_QA_EXPECTED_ROLLBACK produjo 1603 y salida 30 del Hub. El rollback de EvaluaProMsi devolvió 0. Las capturas de registro, estados y hashes inicial y final tuvieron el mismo SHA-256 (CC7E0E6B2650B4F2A66D8F5638635B913EC36C2501F0D2D98F6FFFF7C1D158BA). Se comprobó el producto original instalado, MainFeature local, ambos candidatos ausentes, RelatedProducts, 19 archivos críticos, configuración, integridad SQLite, conteos de 83 tablas, 38 archivos de datos y disponibilidad local.

Burn intentó además restaurar el Hub 1.2.35 ya registrado. Ese ejecutable detectó 1.2.36 todavía presente y rechazó el descenso de versión con salida 30 (0x8007001e en Burn). Se conserva la protección contra descensos. La comprobación acredita la reversión del registro MSI. La restauración secundaria del Hub sigue con incidencia. El nuevo bloqueo por asociación ausente se compiló después del ensayo.

### Corrección de la restauración secundaria de Burn

En actualización local con instalación previa, un solo MSI relacionado y un único Hub anterior por usuario, OnPlanRestoreRelatedBundle cambia ForcePresent a None para ese Hub. Se mantiene el rollback de la desinstalación si llega a ejecutarse. No se altera el bloqueo de versiones anteriores ni la reparación.

La repetición elevada del 13 de diciembre con el helper Release corregido y el mismo MSI de fallo controlado confirmó en i207 execute Uninstall, rollback Install y restore None. Tras la retirada de 1.2.35 y el registro provisional de 1.2.36, el rollback MSI devolvió 0, sin relanzar el Hub anterior ni registrar 0x8007001e. La salida global 30 corresponde al fallo inducido. Las capturas antes y después coincidieron, al igual que los conteos de 83 tablas y los hashes de 38 archivos. Este ensayo cubre el fallo antes del commit MSI.

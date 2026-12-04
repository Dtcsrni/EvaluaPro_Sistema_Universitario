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
| REQ-001 | La descarga y la resolución usan staging externo versionado | `scripts/tests/installer-update-staging.contract.test.mjs` | En implementación |
| REQ-002 | El AppHost de destino se cierra antes de Burn Apply | `scripts/tests/installer-update-staging.contract.test.mjs` | En implementación |
| REQ-003 | El helper valida proceso propio y cierra sin terminar procesos ajenos | `scripts/tests/installer-update-staging.contract.test.mjs` | En implementación |
| REQ-004 | El commit sobrevive a limpieza diferida con diario recuperable | `scripts/tests/installer-update-staging.contract.test.mjs` | En implementación |
| REQ-005 | El hash del manifiesto no retiene handles de archivo | `scripts/tests/installer-update-staging.contract.test.mjs` | En implementación |

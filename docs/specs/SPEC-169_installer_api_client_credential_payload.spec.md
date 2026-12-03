---
id: SPEC-169
titulo: Empaquetado íntegro del cliente API Windows
version: 1.1.0
fecha: 2026-12-02
autor: Codex
modulo: installer_api_client_runtime
estado: approved
---

## Contexto

La instalación docente local 1.2.31 contiene `sesion-local.mjs`, `evaluapro-client.mjs` y `credential-store.windows.mjs`, pero omite `scripts/api/credential-manager.ps1`, dependencia cargada por ruta relativa. La credencial API delegada existe en Windows Credential Manager y el preflight del checkout puede autenticarse con ella; el cliente instalado falla antes de consultar la API. El empaquetado debe validar el conjunto de archivos, no solo asumir que el staging conservó todos los archivos rastreados.

La corrección pertenece a la candidata no publicada 1.2.32. No eleva la versión por separado ni cambia credenciales; el incremento y la promoción siguen sujetos a SPEC-161 y a los gates estables.

## Requisitos Funcionales

- **REQ-001:** El payload `docente-local` de 1.2.32 incluye el cliente API local y todas sus dependencias runtime: `scripts/api/evaluapro-client.mjs`, `scripts/api/credential-store.windows.mjs`, `scripts/api/credential-manager.ps1`, `scripts/api/sesion-local.mjs`, `scripts/api/sesion-local-auth.mjs` y `scripts/api/sesion-local-permissions.mjs`.
- **REQ-002:** La creación del archivo de payload falla antes de publicar un instalador si falta cualquiera de esos archivos en el staging.
- **REQ-003:** El Installer Hub rechaza un payload 1.2.32 incompleto antes de iniciar la transacción de instalación. Las versiones anteriores mantienen su contrato de compatibilidad.
- **REQ-004:** Las pruebas de contrato verifican que la lista requerida del builder y la del instalador incluyan el mismo conjunto de archivos y que la dependencia de `credential-manager.ps1` permanezca relativa al cliente.
- **REQ-005:** La recuperación de sesión continúa usando Windows Credential Manager y la API local; el paquete no imprime, copia ni registra tokens o secretos.
- **REQ-006:** El filtro del ZIP conserva `scripts/api/credential-manager.ps1` aunque excluya otros scripts de instalación PowerShell.
- **REQ-007:** `EvaluaproClient` canonicaliza de forma idempotente tanto el origen como una URL que ya termina en `/api`; las dos formas producen las mismas rutas API y la misma identidad de credencial persistente en Windows Credential Manager.

## Criterios de Aceptación

1. Una prueba focal falla si cualquiera de los seis archivos runtime se elimina de las listas obligatorias del builder o del instalador, o si el helper PowerShell queda excluido del ZIP.
2. `scripts/build-msi.ps1` bloquea el empaquetado cuando falta un archivo requerido del staging.
3. El validador del Installer Hub bloquea payload 1.2.32 incompleto antes de mutar la instalación y conserva la compatibilidad de payloads anteriores.
4. El preflight del cliente API instalado en el artefacto candidato puede leer la credencial delegada existente y consultar salud/sesión sin imprimir el secreto; la verificación posterior usa solo GET.
5. No hay incremento SemVer adicional para corregir una candidata aún no publicada; 1.2.32 solo se promueve cuando sus gates y evidencias aplicables estén completos.
6. Los valores `http://host`, `http://host/api` y `http://host/api/` se normalizan a una única base terminada en `/api/`, consultan `/api/<ruta>` y calculan el mismo destino de Windows Credential Manager.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-004, REQ-006 | El ZIP contiene el conjunto completo del cliente API Windows, conserva el helper runtime y bloquea omisiones | `scripts/tests/installer-api-client-payload.test.mjs` | Rojo reproducido y verde focal; falta artefacto 1.2.32 construido |
| REQ-003 | Payload incompleto se rechaza antes de la transacción y versiones anteriores conservan compatibilidad | `scripts/tests/installer-api-client-payload.test.mjs`; `scripts/tests/installer-hub-contract.test.mjs` | Contrato local: 204 pasaron, 13 omitidas, 0 fallidas; falta CI del SHA corregido |
| REQ-005 | El contrato del cliente mantiene lectura desde Credential Manager sin exponer el valor | `scripts/tests/evaluapro-client.test.mjs`; `scripts/tests/api-session-permissions.test.mjs` | Preflight desde checkout validado; el runtime instalado sigue sin helper hasta instalar un candidato nuevo |
| REQ-007 | Base URL idempotente y clave de credencial estable con o sin `/api` de entrada | `scripts/tests/evaluapro-client.test.mjs` | Rojo reproducido; falta CI del SHA corregido |

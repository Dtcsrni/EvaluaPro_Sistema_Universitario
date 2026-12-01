---
id: SPEC-167
titulo: Recuperar lecturas UI Automation transitorias en E2E del instalador
version: 1.0.0
fecha: 2026-12-01
autor: Codex
modulo: installer_hub_e2e
estado: approved
---

## Contexto

El E2E Windows del Installer Hub captura correctamente la pantalla de ejecución, pero puede terminar antes de evaluar el resultado cuando `AutomationElement.FindAll` recibe una referencia WPF obsoleta y lanza `ElementNotAvailableException` durante una transición de pantalla. Esa excepción no demuestra por sí sola que la instalación haya fallado; el runner debe volver a obtener el elemento raíz de la misma ventana y repetir una cantidad acotada de veces.

La consulta seguirá siendo estricta: los estados terminales, mensajes de error, capturas y verificaciones de persistencia mantienen sus criterios actuales. Si UI Automation continúa indisponible después de los reintentos, la prueba debe fallar con diagnóstico explícito.

## Requisitos Funcionales

- **REQ-001:** Cada snapshot UIA obtiene una referencia fresca de la ventana mediante su HWND antes de enumerar descendientes.
- **REQ-002:** Solo `ElementNotAvailableException` se reintenta, con un máximo fijo de tres intentos y una pausa breve entre ellos.
- **REQ-003:** La excepción persistente se propaga como fallo; no se sustituye por snapshot vacío, falso éxito, omisión de aserciones ni extensión del timeout de la operación.
- **REQ-004:** Las condiciones de estado terminal y las validaciones de instalación/upgrade permanecen intactas.

## Criterios de Aceptación

1. El test de contrato detecta que el snapshot reacquire por HWND, limita el retry y restringe la captura a la excepción UIA transitoria.
2. El test de contrato pasa en Windows y otros hosts sin ejecutar una instalación ni modificar datos.
3. `test:installer-hub:contract` conserva todas sus aserciones y pasa localmente.
4. Un fallo UIA persistente sigue siendo visible como fallo del runner; no cambia el resultado esperado del E2E.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | El snapshot toma ventana fresca y reintenta la excepción transitoria con límite | `scripts/tests/installer-upgrade-e2e-contract.test.mjs` | Rojo reproducido y Verde local; CI en Linux y Windows pendiente |
| REQ-003, REQ-004 | El retry no convierte indisponibilidad persistente en éxito ni relaja el flujo | `scripts/tests/installer-upgrade-e2e-contract.test.mjs`; `scripts/tests/installer-hub-e2e-docente.ps1` | Contrato local en verde; E2E Windows completo pendiente |

---
id: SPEC-173
titulo: Instalacion de Chromium sin transaccion APT redundante en CI
version: 1.0.1
fecha: 2026-12-04
autor: Codex
modulo: ci_funcional_y_release_estable
estado: approved
---

## Contexto

El job `Extended Funcionales` de `CI Checks` instala `poppler-utils` con APT y
despues ejecuta `playwright install --with-deps chromium`, que vuelve a iniciar
una transaccion APT para dependencias Linux. En la ejecucion revisada, esa segunda
transaccion se quedo esperando el mirror de Ubuntu hasta agotar el limite de 60
minutos; los tests posteriores nunca comenzaron. La imagen `ubuntu-24.04` publica
Chromium preinstalado; Playwright debe descargar solo la version de navegador
bloqueada por el proyecto. Los gates funcionales verifican la ejecucion real de
ese navegador y detectaran cualquier biblioteca faltante.

La misma secuencia existe en `release-stable-gate.yml`, donde duplicaria el
bootstrap de sistema despues de instalar Poppler. Se conserva la instalacion de
Poppler, el navegador fijado por Playwright y todos los gates funcionales.

## Requisitos Funcionales

- **REQ-001:** `CI Checks / Extended Funcionales` debe instalar Poppler antes de
  los gates que renderizan PDF, incluido `gate_omr_tv_extended_gate`, y descargar
  el Chromium compatible con la version bloqueada de Playwright sin volver a
  ejecutar APT desde Playwright.
- **REQ-002:** `release-stable-gate.yml` debe aplicar la misma estrategia y
  conservar la comprobacion de checkout limpio y la matriz/E2E visual existente.
- **REQ-003:** El contrato de workflow debe impedir que cualquiera de esos jobs
  reintroduzca `playwright install --with-deps chromium`.
- **REQ-004:** No se cambian version de producto, dependencias, cobertura,
  criterios de QA ni comportamiento de la aplicacion.

## Criterios de Aceptación

1. Ambos workflows contienen `npx playwright install chromium` y no contienen la
   variante `--with-deps`.
2. Poppler se prepara antes de las pruebas que renderizan PDF, incluido el gate
   OMR sintetico TV4 cuando se ejecuta de forma aislada.
3. `scripts/tests/ci-workflow-contract.test.mjs` verifica las dos rutas y pasa.
4. La nueva ejecucion CI del SHA actualizado instala el browser, inicia las
   pruebas visuales/funcionales y termina dentro del timeout sin la segunda
   transaccion APT.
5. No se incrementa la version del producto por este cambio de infraestructura.

## Matriz de Trazabilidad

| ID Requisito | Descripcion del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003 | El job extendido instala solo el browser y evita `--with-deps` | `scripts/tests/ci-workflow-contract.test.mjs` | Local 54/54 verde; Chromium CI verde en run 47259058055; gate global bloqueado despues por fixture responsive |
| REQ-002, REQ-003 | El gate estable mantiene orden Poppler, Playwright y GUI sin APT duplicado | `scripts/tests/ci-workflow-contract.test.mjs` | Local 54/54 verde; gate estable no ejecutado |
| REQ-004 | Sin cambio de version ni dependencias | Revision del diff y contrato | Confirmado localmente; sin cambio de producto |

## Investigacion de ejecucion 2026-12-04

- En CI Checks run `47291922322`, `gate_omr_tv_extended_gate` ejecuto la
  generacion sintetica de la plantilla TV4 sin que el paso Poppler corriera.
  El rasterizador registro Poppler `ENOENT`, paso a Chromium y Playwright agoto
  los 10 s de arranque. El fallo ocurrio al preparar la captura; la evaluacion
  OMR no comenzo.
- Causa: la condicion de `Preparar runtime PDF (poppler)` cubria QA, UX, PDF y
  `full-extended`, pero omitía `gate_omr_tv_extended_gate`.
- Correccion aplicada: incluir ese gate en la condicion y protegerla con
  `ci-workflow-contract.test.mjs`. El contrato focal paso 1/1. El replay local
  de la plantilla TV4 genero y evaluo 12 capturas/120 preguntas con Poppler,
  `automaticGradeDiscordances=0` y `ok=true`. La nueva corrida CI para el SHA
  corregido sigue pendiente. No se aumentaron timeouts ni se tocaron el lector,
  sus umbrales o la version de producto.

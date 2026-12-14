---
id: SPEC-158
titulo: Ejecución local segura de pruebas por lotes
version: 1.7.0
fecha: 2026-12-08
autor: Codex
modulo: testing
estado: approved
---

## Contexto

Las pruebas locales deben anticipar fallos de CI y aprovechar concurrencia sin solapar lotes que requieren aislamiento por recursos compartidos.

## Requisitos Funcionales

- REQ-001: El runner backend ejecuta lotes ordinarios en paralelo con el límite configurado y ejecuta lotes exclusivos individualmente tras drenar los workers.
- REQ-002: Un fallo impide despachar nuevos lotes y se devuelve sin reintentos que oculten el resultado.
- REQ-003: La concurrencia solo se incrementa con evidencia de estabilidad y recursos; no se reducen casos ni umbrales.
- REQ-004: La selección local por base Git incluye cambios confirmados, preparados, sin preparar y archivos nuevos; si no puede resolverlos ejecuta la suite completa, nunca declara una selección vacía por error.
- REQ-005: Cambios al renderizador PDF seleccionan, además de seguridad, las regresiones de plantilla canónica, correspondencia OMR y geometría visual.
- REQ-006: Los lotes largos de cobertura emiten pulsos de progreso con tiempo transcurrido y tamaño del log, sin volcar salida arbitraria de tests o datos potencialmente sensibles.
- REQ-007: El lote exclusivo `omrJobsWorkflow.test.ts` usa el reporter verbose de Vitest para emitir el resultado de cada caso al concluirlo y conserva el reporter blob requerido para merge de cobertura.
- REQ-008: El lote exclusivo `pdf.layout.visual.guard.test.ts` usa el reporter verbose tanto en la ejecución backend como en cobertura, para que casos de geometría de larga duración muestren actividad; conserva todos sus tests, su aislamiento, el número de workers y el artefacto blob de cobertura.
- REQ-009: El runner de cobertura conserva stdout/stderr completos en su log, pero retransmite a consola únicamente un contador genérico por cada resultado individual de Vitest verbose (aprobado o fallido) y su duración. Nunca retransmite títulos de pruebas ni texto arbitrario del proceso.
- REQ-010: El servicio `servicioPlantillaCalificaciones.ts` tiene un perfil backend focal que selecciona su prueba XLSX directa en los runners de pruebas y cobertura. La cobertura diferencial combina cambios confirmados, staged, worktree y archivos nuevos sin seguimiento. Un cambio en ese servicio no debe lanzar los 77 lotes completos si el perfil cubre todos sus consumidores directos; fuentes sin perfil o errores de Git fuerzan la suite completa.
- REQ-011: Cada ejecución completa de cobertura guarda sus reporter blobs en un directorio exclusivo del run y fusiona únicamente esos blobs. Los artefactos anteriores se conservan, pero no pueden contaminar la fusión aunque provengan de otra versión de Vitest.
- REQ-012: Cada proceso Vitest del runner backend recibe un `fsModuleCachePath` exclusivo por ejecución, lote y namespace de runner bajo `apps/backend/.vitest-cache/`, fuera del junction compartido `node_modules`. Ejecuciones simultáneas del mismo tipo de runner tampoco comparten archivos de caché.
- REQ-013: Las configuraciones Vitest de frontend, backend y portal asignan `fsModuleCachePath` en una carpeta local, exclusiva e ignorada por workspace, fuera de `node_modules`; workspaces y worktrees simultáneos no escriben en el junction compartido ni en una caché común de la raíz.
- REQ-014: Cada resumen del runner backend registra el SHA `HEAD` y una huella SHA-256 del árbol de trabajo al inicio de la corrida, incluyendo cambios staged, unstaged y archivos nuevos no ignorados. Guarda solo identidad, estado limpio/sucio, cantidad de rutas y hashes; nunca contenido. Si no puede obtener la identidad, declara `unavailable` explícitamente y el resultado no puede presentarse como evidencia ligada a una candidata.
- REQ-015: Los cambios al runner o a su helper de identidad seleccionan las pruebas focales de infraestructura, sin activar por sí solos toda la suite backend ni el gate OMR extendido.
- REQ-016: Cada E2E docente crea un sandbox marcado, exclusivo por ejecución, bajo TEMP autorizado; las bases SQLite y sus sidecars/esquemas solo pueden crearse en ese sandbox y los archivos previos se rechazan sin borrarlos.
- REQ-017: El arranque E2E no lee el `.env` del checkout ni hereda credenciales sensibles o puertos predeterminados del runtime. Usa un JWT aleatorio de prueba y bases efímeras en el sandbox. API, UI docente, portal y UI alumno usan puertos distintos de los puertos locales reservados.
- REQ-018: Antes de cualquier prueba de interfaz con posibles escrituras, Playwright confirma que la API responde con modo E2E y el mismo `E2E_RUN_ID`; una API ajena, no E2E o con identidad distinta bloquea el recorrido.
- REQ-019: Los builds E2E desactivan consultas opcionales de actualización a servicios externos, y el fixture Playwright bloquea y reporta cualquier solicitud HTTP(S) no local que no esté simulada por la propia prueba.

## Criterios de Aceptación

1. Ningún lote exclusivo se solapa con otro lote.
2. Un fallo ordinario o exclusivo detiene los despachos posteriores y conserva su código.
3. Las pruebas del plan completo permanecen seleccionadas.
4. Los cambios locales y fallos de consulta Git se reflejan en la selección sin omisiones silenciosas.
5. El perfil focal PDF incluye pruebas de seguridad, plantilla, paridad y geometría.
6. Un lote en ejecución informa periódicamente que sigue activo; el pulso no contiene el contenido del log.
7. `omrJobsWorkflow.test.ts` se conserva íntegro, corre de forma exclusiva con su límite vigente y muestra progreso por caso, sin imprimir salidas arbitrarias ni quitar pruebas.
8. `pdf.layout.visual.guard.test.ts` conserva sus 42 casos y el lote exclusivo con un worker; los dos runners mantienen progreso por caso y el runner de cobertura conserva su blob.
9. El parser de progreso funciona con líneas fragmentadas entre chunks, reconoce resultados con códigos ANSI y no expone contenido de líneas; la salida íntegra continúa disponible en el log para el diagnóstico de fallos.
10. Al cambiar el lector de plantillas XLSX, el gate backend normal ejecuta la suite focal de plantilla y cobertura incluye el servicio modificado; el plan no cae a toda la suite. La cobertura recoge cambios staged, sin stage y nuevos; otros archivos del cambio se agregan a la selección. Una fuente sin perfil o un error al consultar Git fuerza la cobertura completa, nunca un falso `skip` ni el modo de dependencias amplio.
11. Un test del plan comprueba que todos los `--outputFile.blob` y `--merge-reports` apuntan al directorio único de la ejecución, distinto de la carpeta compartida histórica; el merge excluye archivos preexistentes sin borrarlos.
12. Un test del plan comprueba que cada lote recibe un `--fsModuleCachePath` distinto bajo `apps/backend/.vitest-cache/evaluapro/<namespace>/<run-id>/<lote>`; ejecuciones simultáneas del mismo runner generan rutas diferentes, el runner normal conserva el argumento y ningún runner escribe en `node_modules`.
13. Una prueba de contrato confirma que las tres configuraciones de workspace derivan la caché filesystem del directorio de su propio `vitest.config.ts` y que frontend, backend y portal tienen rutas distintas.
14. Pruebas con un repositorio Git temporal verifican que el resumen identifica `HEAD`, que cambios tracked/untracked cambian la huella, que la huella se repite para el mismo árbol y que no contiene rutas ni contenido del diff.
15. El resolver de pruebas afectadas selecciona el grupo focal de runner/cobertura y sus contratos cuando cambian esos archivos; el grupo no incluye `test:backend:ci` ni el gate OMR extendido.
16. El `fsModuleCachePath` de cada workspace está fuera de `node_modules`, sus rutas son distintas y `.gitignore` excluye las carpetas locales; los runners pueden crear la caché sin atravesar un junction compartido.
17. Pruebas de sandbox demuestran aislamiento por ejecución, rechazo de raíces externas, preservación de DB preexistente, rechazo de puertos del runtime y fallo ante identidad incorrecta; `salud.test.ts` comprueba que el endpoint de identidad da 404 fuera de E2E.
18. Una prueba de componente verifica que el build con `VITE_DISABLE_UPDATE_CHECK=1` no consulta releases; el fixture GUI bloquea cualquier origen HTTP(S) que no sea loopback y hace fallar una prueba que termina en verde si hubo intento de salida.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-003 | Aislamiento y propagación de fallos del runner | `scripts/tests/backend-test-batches.test.mjs` | 12 pruebas focales aprobadas; suite completa pendiente |
| REQ-004 | Selección con cambios locales y errores Git | `scripts/tests/backend-test-batches.test.mjs` | 14 pruebas del runner aprobadas; validación integral pendiente |
| REQ-005 | Impacto del renderizador PDF en contratos de la plantilla vigente | `scripts/tests/backend-test-batches.test.mjs` | Runners de pruebas y cobertura: 17 pruebas aprobadas; perfil PDF: 70 pruebas aprobadas en 149 s |
| REQ-006 | Progreso seguro en lotes largos de cobertura | `scripts/tests/backend-test-batches.test.mjs` | 15 pruebas del runner aprobadas; cobertura archivada: 77/77 lotes y merge con exit code 0 (68 min 31 s) |
| REQ-007 | Progreso por caso de la suite OMR jobs y conservación de artifact blob | `scripts/tests/backend-coverage-batches.test.mjs` | Rojo: 3/4; verde focal: 4/4 y smoke Vitest verbose+blob 1/1. Gate global `npm run test:coverage:ci`: exit 0; backend, portal y frontend completados. `omrJobsWorkflow`: exit 0, 17 casos reportados en 1,816 s. |
| REQ-008 | Progreso por caso de la suite PDF visual de larga duración en CI backend y cobertura | `scripts/tests/backend-test-batches.test.mjs`; `scripts/tests/backend-coverage-batches.test.mjs` | Rojo: 19/21; verde focal: 21/21. Suite PDF visual: 42/42 normal y 42/42 con cobertura verbose+blob (611.15 s), blob confirmado; `npm run test:backend:ci` completo pasó con exit 0 tras el cambio |
| REQ-009 | Progreso por caso filtrado; el log íntegro no aparece en consola | `scripts/tests/backend-coverage-batches.test.mjs` | TDD rojo por export ausente; verde 6/6. Prueba fragmentación, ANSI, sanitización, duración y flush; solo expone número/estado/tiempo |
| REQ-010 | Perfil XLSX y selección de cambios locales segura para test y cobertura | `scripts/tests/backend-test-batches.test.mjs`; `scripts/tests/backend-coverage-batches.test.mjs` | TDD: Git no resuelto e inválido fallaron primero con excepción/falso `skip`; después runner contratos 26/26, backend focal 10/10 y cobertura focal exit 0 |
| REQ-011 | Aislamiento de reporter blobs y merge de cobertura entre ejecuciones/versiones de Vitest | `scripts/tests/backend-coverage-batches.test.mjs` | TDD rojo: el plan usaba la carpeta compartida y la regresión falló. Verde: runner focal 10/10; 77/77 lotes escribieron blobs en directorio único del run y el merge oficial pasó (backend: 74.20% statements, 65.15% branches, 80.23% functions, 76.84% líneas). El blob histórico Vitest 5.1.2 quedó intacto y excluido. CI Checks, CodeQL e Installer Windows pasaron para `467bcbba`. |
| REQ-012 | Caché backend aislada por ejecución, lote y namespace fuera de `node_modules` | `scripts/tests/backend-coverage-batches.test.mjs`; `scripts/tests/backend-test-batches.test.mjs` | TDD rojo: 2 contratos fallaron al exigir que el runner saliera de `node_modules`; verde focal 48/48. Después del cambio, cobertura CI local: 77/77 lotes, merge exit 0 y cero fallos sobre snapshot `sha256:0fa4552dfddff670a81d4028bac6343dd0602aef6ce36092d85d05a9e2e1af65`; backend CI: 77 lotes exit 0. |
| REQ-013 | Caché filesystem aislada por workspace fuera de `node_modules` | `scripts/tests/vitest-cache-isolation.test.mjs` | TDD rojo por la ruta bajo el junction `node_modules`; verde 2/2 tras usar `.vitest-cache` local ignorada por Git. Frontend CI 112/112 archivos y 968/968; portal CI 11/11 archivos y 32/32 fuera del sandbox. |
| REQ-014 | Procedencia reproducible de cada resumen de cobertura backend | `scripts/tests/source-tree-identity.test.mjs`; `scripts/tests/backend-test-batches.test.mjs` | TDD rojo por helper ausente; verde 2/2 con repo Git temporal. Captura SHA, staged/unstaged/untracked, huella repetible y estado no disponible sin persistir rutas ni contenido. El runner enlaza la huella en sus cuatro rutas de resumen y falla cerrado si no puede capturarla. |
| REQ-015 | Selección modular del contrato del runner de cobertura | `scripts/tests/affected-ci-resolver.test.mjs` | TDD rojo por grupo ausente y escalación causada por el glob amplio de `ci_tooling`; verde 14/14 tras añadir `excludePaths` y seleccionar solo contratos focales. |
| REQ-016, REQ-017, REQ-018 | Sandbox aislado, bases no destructivas, credenciales de prueba, puertos separados e identidad API antes del E2E | `scripts/tests/e2e-sandbox.test.mjs`; `apps/backend/tests/salud.test.ts` | TDD rojo: el contrato detectó la eliminación best-effort de DB/sidecars configurados y la ausencia del handshake de identidad; verde local: sandbox 8/8, salud 8/8 y recorrido Playwright docente 1/1 en run efímero. |
| REQ-019 | Sin egress de Internet en E2E: desactivar el updater, no montar Google OAuth sin Client ID y bloquear solicitudes HTTP(S) no locales | `apps/frontend/tests/updateAvailabilityBanner.test.tsx`; `apps/frontend/tests/app.selector.test.tsx`; `tests/gui-responsive/visual-fixtures.ts`; `scripts/tests/native-startup.contract.test.mjs` | TDD rojo: el updater ignoró el flag E2E y el app shell montó Google OAuth sin Client ID. Verde: frontend focal 22/22, launcher 7/7, typecheck/lint/WCAG/documentación/TDD aprobados; journey integral Playwright 1/1 (2.2 min) en sandbox `843059c5-0a2a-451d-a9fa-f73a773bcf11`, solicitudes externas observadas 0 y puertos QA liberados (0 listeners). |

### Cierre de cobertura global (2026-12-01)

- `npm run test:coverage:ci`: exit 0 en ejecución local con loopback habilitado; completó cobertura backend, portal y frontend.
- Los 77 lotes backend y su merge se ejecutaron sobre el directorio de blobs único de esta corrida. El reporte backend fue: 74.20% statements, 65.15% branches, 80.23% functions y 76.84% líneas. Frontend: 75.54% statements, 71.15% branches, 76.59% functions y 79.16% líneas.
- Una primera ejecución restringida falló con `EACCES` en puertos loopback usados por pruebas locales HTTP; al repetirla con loopback permitido, los casos que habían fallado pasaron. No se cambió código para ocultar ese límite de entorno.
- Los flujos CI Checks, Security CodeQL y CI Installer Windows concluyeron en verde para el SHA `467bcbba40dfdad53c839995156bfb72a0cac068`; queda pendiente promover el PR y completar los gates de release que requieran estado actualizado o validación externa.

### Verificación de cachés Vitest por lote (2026-12-02)

- La causa reproducida era el uso concurrente de la caché filesystem predeterminada de Vitest: varios procesos podían borrar/reescribir la misma entrada y fallar con `EPERM`.
- Cada lote usa una ruta exclusiva bajo `apps/backend/.vitest-cache/evaluapro/<namespace>/<run-id>/<lote>`. El ID se genera por ejecución; así se aíslan lotes, runners y corridas simultáneas del mismo runner sin escribir dentro del junction compartido `node_modules`.
- TDD: la nueva regresión falló antes del cambio y las pruebas de contrato quedaron verdes: `node --test scripts/tests/backend-coverage-batches.test.mjs scripts/tests/backend-test-batches.test.mjs` — 29/29.
- Smoke concurrente local posterior al cambio, con tres IDs y rutas generados por el plan: 16/16 casos aprobados en cada proceso, todos con exit 0. La primera ejecución sin permisos de escritura en `node_modules` falló con `EPERM mkdir`; repetida con permisos locales, pasó. No se alteró ningún límite ni se retiraron pruebas.
- `npm run test:coverage:ci`: exit 0; concluyeron cobertura backend, portal y frontend. Cobertura reportada por paquete: backend 74.18% statements / 65.11% branches / 80.28% functions / 76.80% lines; portal 67.43% / 56.37% / 79.04% / 69.98%; frontend 75.54% / 71.14% / 76.59% / 79.15%.
- `omrJobsWorkflow.test.ts` pasó en 1,812 s (17 casos); las suites exclusivas PDF visual y preview también pasaron. Esta cobertura completa se ejecutó antes de incorporar el ID automático por ejecución; el último cambio de rutas necesita smoke local focal y validación CI en el SHA que lo incluya.

### Revalidación integral posterior al aislamiento de caché (2026-12-03)

- `npm run test:coverage:ci`: exit 0; 77/77 lotes backend, merge exit 0, cero fallos, 70.5 min. `run-summary.json` enlaza HEAD base `2090504a34b8d612f617ce46b21cf8b233758964` y snapshot local `sha256:0fa4552dfddff670a81d4028bac6343dd0602aef6ce36092d85d05a9e2e1af65` con 61 rutas cambiadas.
- `omrJobsWorkflow.test.ts`: 17/17, exit 0 en 1776 s con cobertura; el reporter por caso confirmó avance y la suite no se detuvo. `pdf.layout.visual.guard.test.ts`: 42/42, exit 0 en 622 s con cobertura. No se aumentaron límites ni se omitieron pruebas.
- `npm run test:backend:ci`: exit 0, 77 lotes; el mismo flujo OMR pasó 17/17 en 392.87 s sin cobertura. `plantillasCrudYPreview.test.ts` pasó 9/9.
- Frontend CI: 112/112 archivos y 968/968 pruebas. Portal CI: 11/11 archivos y 32/32 pruebas. WCAG 103/103, lint, typecheck, TDD enforcement, SDD, docs, contrato de pipeline (92/92), versión y performance (4 presupuestos) también pasaron.
- Esta evidencia es local y corresponde al snapshot indicado; no sustituye CI/CodeQL/Installer E2E sobre un SHA candidato limpio y publicado.

## Uso local

Para seleccionar el perfil backend conocido desde PowerShell, establecer
`$env:BACKEND_TEST_CHANGED_FROM='origin/main'` y ejecutar `npm run test:backend:ci`.
El selector incluye cambios confirmados y locales. Si no existe un perfil focal
completo, ejecuta la suite completa; se debe informar ese alcance. Los lotes
ordinarios permiten `BACKEND_TEST_BATCH_CONCURRENCY` entre 1 y 4; los exclusivos
se ejecutan aisladamente. El perfil focal no sustituye la validación completa de
integración y entrega.

---
id: SPEC-172
titulo: Persistencia de logs nativos resiliente y acotada
version: 1.0.4
fecha: 2026-12-04
autor: Codex
modulo: runtime_docente_local
estado: approved
---

## Contexto

El runtime instalado registró que `start-docente-native.mjs` terminaba al
escribir sus logs con `ENOSPC` (dispositivo sin espacio disponible). La apertura
de un `WriteStream` sin listener de error convierte una falla de persistencia
diagnóstica en la caída del supervisor y de los servicios docentes. Los logs
nativos también se anexan sin retención y pueden crecer con ejecuciones largas.

El cambio mantiene el archivo de log como evidencia auxiliar: si falla el disco,
el flujo de stdout/stderr hacia el supervisor continúa y los servicios no se
detienen solo por perder persistencia. Los errores se reportan una vez y sin
datos sensibles. La retención rotativa acota los archivos por proceso.

## Requisitos Funcionales

- **REQ-001:** La salida stdout/stderr de cada proceso hijo continúa
  transmitiéndose al supervisor y registrándose en el archivo nativo mientras
  ese archivo esté disponible.
- **REQ-002:** Un error síncrono o asíncrono al abrir, escribir, rotar o cerrar
  un log deshabilita solo su persistencia; no provoca una excepción no atendida
  ni detiene el proceso hijo. El supervisor conserva el diagnóstico del hijo y
  su política existente si el hijo termina por una causa propia.
- **REQ-003:** La persistencia limita cada archivo de log a 10 MiB y conserva
  como máximo dos respaldos rotados, además del archivo activo. En el arranque,
  reduce los logs heredados sobredimensionados al tramo más reciente. Un bloque
  de salida mayor se divide entre archivos, priorizando límites de línea y
  caracteres UTF-8 completos cuando el tamaño configurado lo permite.
- **REQ-004:** Los errores de persistencia se informan una sola vez por proceso,
  usando solo un código de error sanitizado; las llamadas posteriores a
  `write()` y `close()` son seguras e idempotentes.
- **REQ-005:** `close()` espera y vacía todas las escrituras aceptadas antes de
  iniciar el cierre. Una vez iniciado, rechaza silenciosamente nuevas escrituras
  y las llamadas repetidas a `close()` esperan la misma finalización.
- **REQ-006:** El payload `docente-local` incluye cada importación local estática
  necesaria por `start-docente-native.mjs` y, desde 1.2.34, por `launcher-dashboard.mjs` junto con su HTML. El extractor, la verificación
  posinstalación, ambos productores del manifiesto instalado (helper C# y
  generador PowerShell) y la E2E comprueban que dichos archivos existen como
  archivos críticos. `scripts/native-process-log.mjs` se registra desde 1.2.32.
- **REQ-007:** Los payloads `docente-local` desde 1.2.33 conservan identidad de
  compilación coordinada (`version`, `id` y `commit`) en `config/build-info.json`.
  El manifiesto instalado valida y expone esos valores, y el supervisor transmite
  el commit a `/api/version`. En compilaciones locales, el commit fuente y el
  estado `dirty` quedan explícitos; no se presenta `local` como SHA verificable.
- **REQ-008:** La verificación de un payload legado exige solo archivos que
  formaban parte de esa versión. `scripts/native-process-log.mjs` es obligatorio
  desde 1.2.32; `config/build-info.json` sigue siendo obligatorio desde 1.2.33.
  El instalador y la E2E de actualización conservan compatibilidad con el MSI
  oficial 1.2.3 y mantienen los requisitos completos para el candidato actual.

## Criterios de Aceptación

1. Una prueba simula `ENOSPC` en una escritura; no hay error no atendido, el
   callback de degradación recibe `ENOSPC` una sola vez y las llamadas
   posteriores no vuelven a escribir al disco.
2. Pruebas con archivos temporales confirman que cada archivo respeta el límite
   configurado, incluso si una sola escritura o un log heredado lo supera, y
   que se conservan el archivo activo y como máximo dos respaldos.
3. Si el espacio se agota mientras se acota un log heredado, el original se
   conserva, se elimina el temporal incompleto y la persistencia se desactiva
   sin lanzar una excepción.
4. El launcher usa el escritor seguro y conserva la transmisión stdout/stderr
   independientemente del resultado de la persistencia.
5. La política no modifica API, datos académicos, credenciales, scopes ni ciclo
   de vida de los procesos hijos por errores de logging.
6. Si `close()` se invoca inmediatamente después de `write()`, el contenido
   aceptado queda persistido antes de resolver; una escritura posterior al inicio
   del cierre no se agrega y los cierres repetidos no terminan antes del drenado.
7. El contrato local verifica que payload, verificación posinstalación,
   generador PowerShell y helper C# declaran las importaciones locales del
   supervisor como críticas, respetando el umbral 1.2.32 de
   `native-process-log.mjs`; la E2E confirma el manifiesto instalado real.
8. El extractor y la verificación posinstalación rechazan un payload 1.2.33+
   sin `build-info.json`, con versión/id incoherentes o sin un commit fuente
   identificable; la E2E coteja versión e ID con la compilación desplegada.
9. La validación acepta el baseline 1.2.3 sin `native-process-log.mjs`, y
   rechaza el mismo payload incompleto cuando su versión es 1.2.32 o posterior.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-004, REQ-005 | Falla ENOSPC en escritura/recorte, degradación única, forwarding stdout/stderr, vaciado de cola y cierre idempotente | `scripts/tests/native-process-log.test.mjs` | Local 9/9 verde; CI pendiente |
| REQ-003 | Rotación, retención, logs heredados, bloque mayor al límite y corte UTF-8 seguro | `scripts/tests/native-process-log.test.mjs` | Local 9/9 verde; CI pendiente |
| REQ-006 | Cierre de importaciones locales del supervisor en staging, extracción, verificación y ambos productores del manifiesto instalado | `scripts/tests/installer-hub-contract.test.mjs`, `scripts/tests/installer-hub-e2e-docente.ps1` | Contrato local 217/217 verde; la E2E CI previa reprodujo la omisión en C#, ya corregida; repetir E2E Windows pendiente |
| REQ-007 | Proveniencia de compilación coherente entre payload, manifiesto y API de versión | `scripts/tests/installer-hub-contract.test.mjs`, `apps/backend/tests/salud.test.ts`, `scripts/tests/installer-hub-e2e-docente.ps1` | Contrato local 1/1, salud 7/7 y parse PowerShell 6/6; Windows E2E real pendiente |
| REQ-008 | Compatibilidad con baseline 1.2.3 y requisitos versionados de archivos nuevos | `scripts/tests/installer-hub-contract.test.mjs`, `scripts/tests/installer-hub-e2e-docente.ps1` | Regresión local verde; CI Windows pendiente |

En 1.2.37, REQ-006 exige que la copia SQLite forme parte del inventario verificado. La prueba de manifiesto rechaza que falte el módulo nuevo en 1.2.37 y acepta 1.2.36 con su inventario original.

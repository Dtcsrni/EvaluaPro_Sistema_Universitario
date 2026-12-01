---
id: SPEC-164
titulo: Remediación reproducible de vulnerabilidades npm críticas y altas
version: 1.1.0
fecha: 2026-12-01
autor: Codex
modulo: plataforma
estado: approved
---

# SPEC-164: Remediación reproducible de vulnerabilidades npm críticas y altas

## Contexto

El gate `security:check` del PR #337 instaló desde lockfiles y reportó 19 vulnerabilidades (15 moderadas, 3 altas y 1 crítica). El inventario autenticado de `npm audit` identifica `cross-spawn` como la crítica (`GHSA-ghv9-86vm-4v8m`): cuatro lockfiles fijan `7.0.6` y el lock raíz también conserva `6.0.6`. Aunque `node_modules` local resolvía `7.1.2`/`6.0.10`, `npm ci` reproducía los valores vulnerables.

El mismo inventario encontró `archiver@8.0.0` en producción; su cadena `readdir-glob` usa `minimatch` vulnerable. La remediación conserva la API Archiver 8 y limita `minimatch@11.0.1` a `readdir-glob@3`, sin modificar la resolución `readdir-glob@1` usada por ExcelJS y su Archiver 5. `@prisma/config@7.10.1` fija `effect@3.20.0`, vulnerable hasta `3.22.0`; se mantiene Prisma 7 y se fija `effect@3.22.1` solo para `@prisma/config`, con pruebas de generación y typecheck. El pin antiguo de `gcp-metadata@8.1.4` bajo Google Auth se elimina para que use su rango soportado `^9.2.1` y la versión corregida. Las demás dependencias transitivas se actualizarán dentro de los rangos declarados. No se usarán `npm audit fix --force`, exclusiones del escaneo ni cambios de umbral.

`npm audit fix` sin `--force` puede resolver el árbol sin `legacy-peer-deps`; la instalación autónoma del frontend requiere `--legacy-peer-deps` por el peer conflict existente entre `eslint@10.16.0` y `eslint-plugin-jsx-a11y@6.10.2`. Se mantiene ese contrato y no se fuerza una actualización mayor. La suite también requiere `@testing-library/dom`, declarada como dependencia de desarrollo para que no dependa de `node_modules` residual.

## Requisitos Funcionales

- **REQ-001:** Ningún lockfile fija `cross-spawn` en `<6.0.7` o `>=7.0.0 <7.1.0`.
- **REQ-002:** `archiver` conserva la API 8 usada por el exportador OMR, con `minimatch@11.0.1` limitado a `readdir-glob@3`; ExcelJS mantiene `readdir-glob@1` y minimatch 5.
- **REQ-003:** Ningún lockfile instala `effect` `<=3.22.0`; los proyectos que usan Prisma 7 aplican `3.22.1` solo a la dependencia transitiva de `@prisma/config`.
- **REQ-004:** Las vulnerabilidades transitivas corregibles sin cambio mayor se resuelven en todos los lockfiles; no se fuerza ni oculta una resolución incompatible.
- **REQ-005:** Pruebas locales detectan rangos vulnerables en dependencias raíz y anidadas de los cuatro lockfiles, e impiden regresiones de `cross-spawn`, `archiver`, `effect` y sus transitivas.
- **REQ-006:** Se conserva el análisis completo `npm audit`; no se reduce umbral, alcance ni severidad.
- **REQ-007:** Prisma, cliente y adaptador permanecen en la misma versión mayor y la generación del cliente, typecheck y pruebas focales siguen pasando.
- **REQ-008:** `@testing-library/dom` queda declarada directamente como dependencia de desarrollo y se resuelve en el lock del frontend, para que la suite funcione tras una instalación reproducible.

## Criterios de Aceptación

1. El test focal falló antes de la corrección por los rangos críticos de `cross-spawn` y luego detectó los rangos vulnerables de `effect`/`minimatch`.
2. Después de la corrección, los cuatro lockfiles quedan fuera de rangos vulnerables y pasan la prueba.
3. `npm ci` reproduce las resoluciones corregidas en un directorio temporal limpio y `npm audit --omit=dev --audit-level=critical` queda en verde.
4. `npm audit --json` no reporta vulnerabilidades corregibles; cualquier dependencia que solo admita una remediación mayor queda documentada y no se fuerza.
5. Las pruebas de exportación OMR, Prisma generate y los gates locales relevantes pasan.
6. No se cambia la versión del producto antes de que todos los gates aplicables pasen; el bump de release se decide después de la validación.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003, REQ-005 | Rangos vulnerables no aparecen en las cuatro instalaciones reproducibles y el override de minimatch queda confinado a `readdir-glob@3` | `scripts/tests/dependency-toolchain-policy.test.mjs`; `npm ci` limpio | Validado local |
| REQ-002, REQ-007 | ZIP OMR conserva API Archiver 8 y hash de artefacto | `apps/backend/tests/omrDatasetExport.test.ts`; typecheck | Validado local |
| REQ-003, REQ-007 | Effect se fija para Prisma config; Prisma 7 genera cliente y pasa typecheck | typecheck de backend y portal | Validado local |
| REQ-004, REQ-006 | Auditoría completa y umbral intacto | `npm audit --json` en raíz y tres proyectos | Validado local: 0 vulnerabilidades |
| REQ-008 | Peer de Testing Library declarado y resuelto desde lock | `scripts/tests/dependency-toolchain-policy.test.mjs`; `npm run test:frontend:ci` | Validado local |

## Evidencia y límites

- `npm ci --no-audit --no-fund` pasó en un árbol temporal limpio con los cuatro manifests/lock raíz y los tres manifests de workspace (exit 0). En el checkout actual, `npm ci` no pudo reemplazar el binario nativo de Rolldown por `EPERM`; la instalación normal posterior reparó `node_modules`.
- La instalación limpia emite la advertencia existente de que `puppeteer@25.19.0` tiene su `postinstall` bloqueado por la política `allowScripts`; npm ci termina correctamente. No se amplió esa política.
- En el sandbox, pruebas que levantan servidores HTTP locales fallan con `EACCES`; los perfiles backend focal y portal se repitieron con loopback habilitado y pasaron.
- La huella de `evaluatorCodeFingerprint.ts` incorpora manifests y locks de raíz/backend; se regeneró con el script oficial tras la actualización. No cambió código de lectura o calificación OMR.
- Las pruebas y auditorías locales no sustituyen CI del SHA del PR; no hubo bump de producto ni publicación.

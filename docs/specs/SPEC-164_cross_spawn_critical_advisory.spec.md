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

El mismo inventario encontró `archiver@8.0.0` en producción; su cadena `readdir-glob` usa `minimatch` vulnerable. La primera remediación conservó la API Archiver 8 y limitó `minimatch@11.0.1` a `readdir-glob@3`, sin modificar `readdir-glob@1` usado por ExcelJS y su Archiver 5. La auditoría del 2026-12-01 detectó después nuevos advisories que afectan a `minimatch` hasta `11.0.7` (`GHSA-cf2h-pxjq-68xw`, `GHSA-c859-jr93-m5j4` y `GHSA-hqmv-qgp3-jx75`). El override de Archiver se actualizará a `11.0.10`, sin cambiar Archiver ni el subárbol de ExcelJS. `@prisma/config@7.10.1` fija `effect@3.20.0`, vulnerable hasta `3.22.0`; se mantiene Prisma 7 y se fija `effect@3.22.1` solo para `@prisma/config`, con pruebas de generación y typecheck. El pin antiguo de `gcp-metadata@8.1.4` bajo Google Auth se elimina para que use su rango soportado `^9.2.1` y la versión corregida. Las demás dependencias transitivas se actualizarán dentro de los rangos declarados. No se usarán `npm audit fix --force`, exclusiones del escaneo ni cambios de umbral.

`npm audit fix` sin `--force` puede resolver el árbol sin `legacy-peer-deps`; la instalación autónoma del frontend requiere `--legacy-peer-deps` por el peer conflict existente entre `eslint@10.16.0` y `eslint-plugin-jsx-a11y@6.10.2`. Se mantiene ese contrato y no se fuerza una actualización mayor. La suite también requiere `@testing-library/dom`, declarada como dependencia de desarrollo para que no dependa de `node_modules` residual.

## Requisitos Funcionales

- **REQ-001:** Ningún lockfile fija `cross-spawn` en `<6.0.7` o `>=7.0.0 <7.1.0`.
- **REQ-002:** `archiver` conserva la API 8 usada por el exportador OMR, con `minimatch@11.0.10` limitado a `readdir-glob@3`; ExcelJS mantiene `readdir-glob@1` y minimatch 5.
- **REQ-003:** Ningún lockfile instala `effect` `<=3.22.0`; los proyectos que usan Prisma 7 aplican `3.22.1` solo a la dependencia transitiva de `@prisma/config`.
- **REQ-004:** Las vulnerabilidades transitivas corregibles sin cambio mayor se resuelven en todos los lockfiles; no se fuerza ni oculta una resolución incompatible.
- **REQ-005:** Pruebas locales detectan rangos vulnerables en dependencias raíz y anidadas de los cuatro lockfiles, e impiden regresiones de `cross-spawn`, `archiver`, `effect` y sus transitivas.
- **REQ-006:** Se conserva el análisis completo `npm audit`; no se reduce umbral, alcance ni severidad.
- **REQ-007:** Prisma, cliente y adaptador permanecen en la misma versión mayor y la generación del cliente, typecheck y pruebas focales siguen pasando.
- **REQ-008:** `@testing-library/dom` queda declarada directamente como dependencia de desarrollo y se resuelve en el lock del frontend, para que la suite funcione tras una instalación reproducible.
- **REQ-009:** Todos los lockfiles se mantienen fuera de los rangos afectados de `minimatch`; el override de `readdir-glob@3` fija `11.0.10`, no cambia la resolución de `readdir-glob@1`, y la huella OMR generada refleja los manifests/lockfiles actuales.

## Criterios de Aceptación

1. El test focal falló antes de la corrección por los rangos críticos de `cross-spawn` y luego detectó los rangos vulnerables de `effect`/`minimatch`.
2. Después de la corrección, los cuatro lockfiles quedan fuera de rangos vulnerables, el override de Archiver queda en `11.0.10`, la huella OMR se regenera y pasa la prueba de frontera vulnerable/corregida.
3. `npm ci` reproduce las resoluciones corregidas en un directorio temporal limpio y `npm audit --omit=dev --audit-level=critical` queda en verde.
4. `npm audit --json` no reporta vulnerabilidades corregibles; cualquier dependencia que solo admita una remediación mayor queda documentada y no se fuerza.
5. Las pruebas de exportación OMR, Prisma generate y los gates locales relevantes pasan.
6. No se cambia la versión del producto antes de que todos los gates aplicables pasen; el bump de release se decide después de la validación.
7. La exportación ZIP conserva su API y pruebas; la huella OMR generada concuerda con manifests y lockfiles corregidos.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003, REQ-005 | Rangos vulnerables no aparecen en las cuatro instalaciones reproducibles y el override de minimatch queda confinado a `readdir-glob@3` | `scripts/tests/dependency-toolchain-policy.test.mjs`; `npm ci` limpio | Validado local |
| REQ-002, REQ-007 | ZIP OMR conserva API Archiver 8 y hash de artefacto | `apps/backend/tests/omrDatasetExport.test.ts`; typecheck | Validado local |
| REQ-003, REQ-007 | Effect se fija para Prisma config; Prisma 7 genera cliente y pasa typecheck | typecheck de backend y portal | Validado local |
| REQ-004, REQ-006 | Auditoría completa y umbral intacto | `npm audit --json` en raíz y tres proyectos | Validado local: 0 vulnerabilidades |
| REQ-008 | Peer de Testing Library declarado y resuelto desde lock | `scripts/tests/dependency-toolchain-policy.test.mjs`; `npm run test:frontend:ci` | Validado local |
| REQ-009 | `11.0.7` se rechaza y `11.0.8+` queda fuera de los advisories; Archiver conserva su API y la huella OMR cubre los lockfiles actualizados | `scripts/tests/dependency-toolchain-policy.test.mjs`; `apps/backend/tests/omrDatasetExport.test.ts`; `apps/backend/tests/omr.pilot-gate-default.test.ts` | Validado local: política 9/9, OMR 24/24, npm audit en 0 para 4 proyectos; CI Checks, CodeQL e Installer Windows en verde en SHA `467bcbba40dfdad53c839995156bfb72a0cac068`; promoción/release pendientes |

## Evidencia y límites

- `npm ci --no-audit --no-fund` pasó en un árbol temporal limpio con los cuatro manifests/lock raíz y los tres manifests de workspace (exit 0). En el checkout actual, `npm ci` no pudo reemplazar el binario nativo de Rolldown por `EPERM`; la instalación normal posterior reparó `node_modules`.
- La instalación limpia emite la advertencia existente de que `puppeteer@25.19.0` tiene su `postinstall` bloqueado por la política `allowScripts`; npm ci termina correctamente. No se amplió esa política.
- En el sandbox, pruebas que levantan servidores HTTP locales fallan con `EACCES`; los perfiles backend focal y portal se repitieron con loopback habilitado y pasaron.
- La huella de `evaluatorCodeFingerprint.ts` incorpora manifests y locks de raíz/backend; se regeneró con el script oficial tras la actualización. No cambió código de lectura o calificación OMR.
- Las pruebas y auditorías locales no sustituyen CI del SHA del PR; no hubo bump de producto ni publicación.

### Revalidación de `minimatch` (2026-12-01)

- `npm audit --json` en raíz, backend, frontend y portal-alumno-cloud terminó con exit 0 y `total: 0` en cada proyecto.
- El inventario anterior identificó `minimatch@11.0.1` bajo `archiver@8.0.0` → `readdir-glob@3.0.0`; dos lockfiles fijaban esa copia. Ahora ambos la fijan en `11.0.10`. El árbol de ExcelJS permanece en `readdir-glob@1.1.3` → `minimatch@5.1.9`.
- TDD: la prueba de política falló con ambas copias `11.0.1` y pasó 9/9 después de corregir manifests y locks; el test OMR de exportación y gate pasó 24/24.
- Se regeneró `evaluatorCodeFingerprint.ts` después del cambio de manifests/locks; `node apps/backend/scripts/omr-evaluator-code-hash.mjs --check` pasó. Versión del producto continúa `1.2.32`.
- El CI Checks, Security CodeQL y CI Installer Windows concluyeron en verde para `467bcbba40dfdad53c839995156bfb72a0cac068`; el gate global local de cobertura también terminó con exit 0.
- Esta verificación no demuestra que la candidata esté instalada o publicada; release y sincronización de la instalación local siguen pendientes de los gates de promoción.

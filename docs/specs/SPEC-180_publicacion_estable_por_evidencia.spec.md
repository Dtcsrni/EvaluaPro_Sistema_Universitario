---
id: SPEC-180
titulo: Build candidato y promocion estable por eventos verificables
version: 1.0.0
fecha: 2026-12-06
autor: Codex
modulo: release
estado: approved
---

# SPEC-180: Build candidato y promocion estable por eventos verificables

## Contexto

El build firmado de `main` y la promocion estable requieren hoy dos despachos
manuales de GitHub Actions. El cliente GitHub disponible no expone
`workflow_dispatch`, lo que deja la instalacion local sin ruta automatizable para
crear el candidato y publicar despues de Go. La version local `1.2.33` ya tiene
el mismo SemVer que el candidato actual, y el instalador MSI no aplica una
actualizacion de la misma version; la siguiente candidata debe superar ese
numero para poder actualizarla con el flujo existente.

## Requisitos Funcionales

- **REQ-001:** Un push con cambios aplicables a Installer Windows en `main`
  crea un candidato firmado y una ejecucion E2E completa ligada al SHA de ese
  push. La ejecucion solo genera artefactos inmutables; no crea tag ni publica
  release.
- **REQ-002:** La promocion estable puede activarse por push a `main` de la
  evidencia `classroom-e2e-real.json` versionada, conservando
  `workflow_dispatch` como ruta manual de respaldo.
- **REQ-003:** En la ruta por evidencia, el gate obtiene el SHA candidato desde
  el `commit` del manifiesto versionado y resuelve una ejecucion exitosa de
  `CI Installer Windows` en `main` para ese SHA. Rechaza ausencia, ambiguedad,
  fallo, expiracion o falta del artefacto `installer-windows`.
- **REQ-004:** La promocion conserva todas las validaciones actuales: SHA,
  version, evidencia real Classroom, QA fresca, firma, manifiesto y rollback.
  Un push solo publica si el gate termina en Go.
- **REQ-005:** Tras Go, el pipeline de publicación reutiliza el `run_id`
  inmutable ya validado; no recompila ni vuelve a ejecutar la E2E del candidato.
- **REQ-006:** El workflow por push nunca publica por sí mismo desde el build
  candidato. La etiqueta estable se crea únicamente después de Go y de la
  verificación pública de sus artefactos.
- **REQ-007:** La versión canónica aumenta solo por cambios significativos y
  queda sincronizada en manifiestos, paquetes, contratos y lockfiles mediante
  `version:set`.
- **REQ-008:** `version:set` y `version:sync` regeneran la huella OMR con el
  generador oficial después de alinear las versiones; `version:check` falla si
  la huella generada está obsoleta.

## Criterios de Aceptación

- **AC-001:** El contrato demuestra que un push de `main` ejecuta build firmado
  completo para cambios aplicables y no ejecuta los jobs de publicación.
- **AC-002:** Un push de evidencia solo selecciona un run `push` exitoso del
  workflow `CI Installer Windows`, con `head_sha` exacto, rama `main` y artefacto
  `installer-windows` vigente.
- **AC-003:** Evidencia ausente, mal formada, de otro SHA o con varios candidatos
  aceptables produce fallo cerrado antes de QA o publicación.
- **AC-004:** La ruta manual sigue aceptando SHA y `run_id` explícitos.
- **AC-005:** La publicación posterior a Go despacha Installer Windows con el
  `candidate_run_id` validado, conserva firma y digest y no inicia un build
  nuevo.
- **AC-006:** Cualquier fallo de QA, Classroom, firma, manifiesto o rollback
  evita crear o hacer pública la release estable.
- **AC-007:** Las pruebas locales de workflow, release y versionado validan los
  eventos, las condiciones de no publicación y la reutilización del run.
- **AC-008:** Una prueba de CLI demuestra que `set` y `sync` ejecutan el
  generador OMR, y `version:check` invoca la comprobación de huella antes de
  validar las versiones del producto.

## Matriz de Trazabilidad

| Requisito | Prueba | Estado |
| --- | --- | --- |
| REQ-001, REQ-006 | `scripts/tests/installer-hub-contract.test.mjs`; `scripts/tests/ci-workflow-contract.test.mjs`; `scripts/tests/release-stable-evidence-candidate.test.mjs` | local: 265 pasaron, 18 omitidas intencionales, 0 fallos |
| REQ-002–REQ-005 | `scripts/tests/release-stable-promotion.test.mjs`; `scripts/tests/installer-upgrade-e2e-contract.test.mjs`; `scripts/tests/release-stable-evidence-candidate.test.mjs` | local: grupo de workflows 265/265 y `ci:policy:audit` verde; CI y Classroom real pendientes |
| REQ-007 | `npm run test:version:policy` | local: `version:check` y `ci:policy:audit` pasaron con 1.2.34 |
| REQ-008 | `scripts/tests/version-management.test.mjs`; `npm run version:check` | Local: prueba CLI 1/1, version policy 10/10, huella OMR 9/9; `version:check` terminó correctamente con huella vigente. |
| Go/No-Go y artefacto Windows firmado | `CI Installer Windows` + `Release Stable Gate` en main | pendiente |

## Riesgos y límites

- El build automático consume minutos de Windows al cambiar módulos aplicables;
  el detector existente limita ejecuciones a cambios relevantes.
- La promoción requiere una E2E real y de solo lectura con Classroom ligada al
  SHA candidato. Fixtures y mocks no cumplen este requisito.
- La release solo se hace pública después de Go; el flujo de candidato en `main`
  no publica ni crea tags.

### Corrección de huella OMR derivada de la versión (2026-12-06)

- CI del PR reprodujo dos fallos antes de ejecutar sus suites: la huella
  embebida conservaba `b0f518b2…`, mientras los fuentes y manifests actuales
  producían `cd0ec0ee…`. El origen fue el cambio de versión a 1.2.34, que altera
  entradas cubiertas por la huella.
- Se regeneró `evaluatorCodeFingerprint.ts` con el generador oficial; la
  política OMR pasó 9/9.
- Se añadió una regresión de CLI: falló primero porque `version:set` no
  ejecutaba el generador; después pasó cuando `set` y `sync` lo ejecutan y
  `version:check` exige una huella vigente.
- La suite backend completa y los gates remotos deben volver a ejecutarse sobre
  el SHA corregido. Esta corrección no cambia el algoritmo de lectura OMR ni
  eleva la versión del producto.

### Evidencia del equipo Tezkatli

La promoción estable compara el SHA-256 del EXE descargado del build candidato con el manifiesto firmado y con `tezkatli-rollback.json`. El informe identifica el equipo, la versión y el commit. Registra la verificación de firma, la restauración del respaldo, el fallo de salud posterior al reemplazo y la recuperación del registro MSI y de los servicios anteriores con datos ficticios. La evidencia se prepara después del ensayo local. El gate mantiene las validaciones de QA, Classroom y firma vigentes.

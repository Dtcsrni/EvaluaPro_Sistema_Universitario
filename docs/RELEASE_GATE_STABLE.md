# Gate de Promocion a Estable

## Objetivo
Definir una regla estricta y auditable para promover una version `beta` a `estable`.

## Regla Go/No-Go
Se promueve a estable solo si se cumplen todos:

1. La ejecución `CI Checks` debe terminar en verde para el SHA completo candidato de `main`.
2. La ejecución `CI Installer Windows` que produjo el artefacto debe terminar en verde para ese mismo SHA candidato.
3. Gating de calidad beta completo en verde (`lint`, `typecheck`, `tests`, `coverage`, `perf`, `security`, `docs`, `routes`, `pipeline contract`). El workflow estable ejecuta `npm run test:coverage:ci` dentro del checkout del SHA candidato antes de la QA final.
4. Evidencia QA automatizada completa en `reports/qa/latest/manifest.json`.
5. `clean-architecture-check` en verde y evidencia `reports/qa/latest/clean-architecture.json` presente.
6. Evidencia versionada en `docs/release/evidencias/<version>/`.
7. Checklist de rollback readiness validado (`rollback_readiness.json`).

Si falla cualquier punto: **No-Go**.

Automatizacion bloqueante:
- `.github/workflows/ci-installer-windows.yml` genera, ante un push aplicable a `main`, un candidato firmado y su E2E completa ligados al SHA del push. Ese evento conserva el artefacto inmutable y no crea tags ni publica releases.
- Un push a `main` que añade `docs/release/evidencias/<version>/classroom-e2e-real.json` activa `.github/workflows/release-stable-gate.yml`. El gate toma el SHA de `manifest.json`, exige un único `CI Installer Windows` exitoso de tipo `push` en `main` para ese SHA y un único artefacto vigente `installer-windows`; cualquier ausencia o ambigüedad produce No-Go.
- Después de Go, el gate solicita la publicación reutilizando el `run_id` y el artefacto ya validados. El flujo no recompila el candidato. `workflow_dispatch` permanece disponible como alternativa con SHA y `run_id` explícitos.
- script orquestador: `npm run release:validate:stable -- --version=<version>`.

## QA automatizada obligatoria
El flujo humano productivo general puede ejecutarse como smoke operativo opcional. La evidencia E2E real de Google Classroom es obligatoria, como se detalla más abajo.

Artefactos obligatorios:

1. `reports/qa/latest/dataset-prodlike.json`
2. `reports/qa/latest/e2e-docente-alumno.json`
3. `reports/qa/latest/global-grade.json`
4. `reports/qa/latest/evaluaciones-policy.json`
5. `reports/qa/latest/evaluaciones-e2e.json`
6. `reports/qa/latest/pdf-print.json`
7. `reports/qa/latest/ux-visual.json`
8. `reports/qa/latest/clean-architecture.json`

El manifiesto `reports/qa/latest/manifest.json` debe declarar `resumen.estado=ok`, `resumen.faltantes=0` y todos los artefactos anteriores presentes. Cuando un artefacto incluya propiedad `ok`, debe ser `true`. Cada reporte debe registrar un SHA Git válido igual a `manifest.commit`; el workflow transfiere reportes desde los jobs productores de la misma ejecución. Una fecha reciente o el SHA escrito por el generador del manifiesto no prueban la procedencia del reporte.

## Evidencia versionada requerida

La promoción estable requiere un paquete con `manifest.json`, `timeline.md`,
`rollback_readiness.json` y el archivo de evidencia Windows apuntado por
`manifest.evidenciaWindows.path`. El manifest debe identificar versión visible,
versión de producto y SHA candidato. El smoke humano docente general es opcional;
por eso, la evidencia mínima no debe declarar `gateHumanoProduccion` ni necesita
artefactos de exportación CSV/DOCX.

## Smoke docente productivo opcional

Cuando se ejecute el smoke operativo humano en una ventana controlada, el comando es:
Comando:

```bash
npm run release:gate:prod-flow -- --version=1.0.0 --periodo-id=<periodoId> --manual=docs/release/manual/prod-flow.json
```

Variables opcionales:

- `RELEASE_GATE_API_BASE` (ej. `https://api.midominio.com/api`)
- `RELEASE_GATE_DOCENTE_TOKEN`
- `RELEASE_GATE_DOCENTE_ID`
- `RELEASE_GATE_DOCENTE_HASH_SALT`
- `RELEASE_GATE_CI_GREEN`

El script opcional genera:

- `docs/release/evidencias/<version>/manifest.json`
- `docs/release/evidencias/<version>/timeline.md`
- `docs/release/evidencias/<version>/metrics_snapshot.txt`
- `docs/release/evidencias/<version>/integridad_sha256.json`
- requiere `docs/release/evidencias/<version>/rollback_readiness.json`
- valida referencia a evidencia Windows de install/repair/launcher/Hub

Si el manifest declara `gateHumanoProduccion`, el contrato valida ese bloque y
requiere sus métricas e integridad CSV/DOCX. Omitir el smoke no exime de QA fresca,
evidencia real obligatoria de Classroom, firma/manifiesto del instalador ni rollback.

El gate estable genera ademas:
- `reports/release/stable-gate/<version>/decision.json` con decision `Go/No-Go`.

## Evidencia Classroom obligatoria

La E2E real de Google Classroom es obligatoria para promover una versión estable y
debe estar ligada a la misma versión candidata; las pruebas con mocks o fixtures no
la sustituyen. El gate valida explícitamente
`docs/release/evidencias/<version>/classroom-e2e-real.json` junto con el manifiesto
versionado; no reutiliza el archivo manual histórico como evidencia de una release
nueva. Validar el archivo con `npm run release:check:classroom-e2e --
--candidate-sha=<sha> --manual=docs/release/evidencias/<version>/classroom-e2e-real.json`.

Checklist base de rollback:

`docs/release/manual/rollback-readiness.template.json`

## Criterio de seguridad operativa
Todo smoke humano opcional debe ejecutarse en ventana controlada y con plan de rollback preparado.
No usar datos de estudiantes reales fuera de politica institucional vigente.

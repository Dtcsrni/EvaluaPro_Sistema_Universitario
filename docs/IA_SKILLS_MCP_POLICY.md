# Politica de Skills y MCP para EvaluaPro

Guia operativa para seleccionar skills, plugins y MCP en sesiones de agentes sobre EvaluaPro.

## Objetivo
- Priorizar herramientas que aporten evidencia o accion directa sobre el repo.
- Reducir ruido de conectores no necesarios.
- Mantener trazabilidad para que otro agente retome sin reinterpretar prioridades.

## Matriz obligatoria
Usar por defecto en sesiones tecnicas:

- `Caveman`: salida breve y operativa salvo excepcion explicita del usuario.
- `GitHub`: repos remotos, PRs, issues, ramas, commits, diffs, CI y checks.
- `Codex Security`: cambios o revisiones de auth, PII, cumplimiento, secretos, CI/CD, release, instaladores y superficies expuestas.
- `Browser`: verificacion local de frontend, portal, dashboard, UI responsive, screenshots y flujos localhost.
- `Superpowers`: debugging sistematico, TDD, planes multiarchivo, revision y verificacion antes de cierre.

## Matriz condicional
Usar solo cuando el alcance lo pida:

- `Google Drive`, `Google Docs`, `Google Sheets`, `Google Slides`: referencias externas explicitas, documentos compartidos o entregables conectados.
- `Documents`, `Spreadsheets`, `Presentations`: artefactos locales `.docx`, `.xlsx`, `.pptx` o entregables equivalentes.
- `Cloudflare`: portal cloud, Workers, Pages, D1/KV/R2, deploy o configuracion Cloudflare.
- `OpenAI Docs`: uso de OpenAI API, Codex, modelos, tools o documentacion oficial actualizada.
- `Gmail` y `Google Calendar`: solo con peticion explicita; no enviar, borrar ni modificar sin confirmacion clara.

## Excluidos por defecto
- `Figma`: no usar por defecto. Si el usuario lo pide explicitamente, usarlo solo para diseño UI, tokens, componentes o archivos Figma.
- `Canva`: no usar por defecto. Si el usuario lo pide explicitamente, usarlo solo para material comercial, social, presentaciones o traduccion de diseños Canva.

## Alternativa UI gratuita
- `Excalidraw` queda como alternativa gratuita principal para bocetos, diagramas de flujo y wireframes rapidos.
- La fuente implementable de UI sigue siendo repo-local:
  - `docs/DESIGN.md`
  - `docs/UX_QUALITY_CRITERIA.md`
  - componentes reales en codigo
  - matriz GUI y Playwright
  - screenshots/evidencia generada por gates
- Para componentes UI no crear una dependencia externa nueva: documentar el boceto con Excalidraw y bajar la decision a componentes versionados + pruebas visuales.

## Reglas por tipo de tarea
- Debugging: reproducir con comando real; usar Superpowers systematic debugging cuando el fallo no sea trivial.
- PR/CI/remoto: GitHub primero; usar `gh-fix-ci` si el bloqueo vive en GitHub Actions.
- Seguridad/compliance: Codex Security primero; no exponer secretos ni PII; validar diff o ruta afectada.
- Frontend/UI: Browser + Playwright; Excalidraw solo para boceto; aceptar cambios con docs UX y evidencia visual.
- Docs/handoff: actualizar `docs/INVENTARIO_PROYECTO.md`, `docs/ENGINEERING_BASELINE.md`, `CHANGELOG.md` y handoff si el alcance lo exige.
- Release/Installer Hub: leer `docs/INSTALLER_HUB.md`, `docs/DESIGN.md`, `scripts/tests/installer-hub-e2e-docente.ps1` y contrato Hub antes de tocar scripts o docs.

## Verificacion
- Estado repo/global:
  - `npm run ai:skills-mcp:status -- --json`
- Caveman:
  - `npm run ai:caveman:status -- --json`

## Skills repo-local para generación de exámenes

`AGENTS.md` enruta el trabajo de exámenes a estas skills versionadas bajo `.agents/skills/`:

- `evaluapro-local-session-readiness`: verifica API/UI y recupera la sesión local antes de abrir el navegador.
- `evaluapro-exam-workflow`: coordina etapas y gates de punta a punta.
- `evaluapro-exam-query`: consulta lotes, folios, estados y artefactos con evidencia de EvaluaPro y sin escrituras.
- `evaluapro-exam-grading`: revisa lectura OMR y calificación según examen, variante y clave; persiste solo mediante el flujo autorizado.
- `evaluapro-topic-blueprint`: deriva temas y ponderación desde evidencia del curso.
- `evaluapro-reactivo-review`: crea/revisa reactivos automáticos con clave, distractores, procedencia y tema único.
- `evaluapro-exam-batch-qa`: congela blueprint, genera/recupera lote y comprueba PDF, descarga y límites de impresión.

La skill de flujo completo selecciona solo las etapas necesarias; no carga todas por defecto. Cada una respeta EvaluaPro como fuente de verdad y no autoriza mutaciones externas adicionales.

## Enrutamiento Xadiva Pro por evidencia

Además del flujo de exámenes, usa solo la skill necesaria: Classroom borradores (`classroom-activity-adaptation`), notas de Classroom (`evaluapro-classroom-grade-audit`), padrón/lista (`evaluapro-lista-academica`), lotes sintéticos (`xadiva-omr-e2e`) e instalador/promoción (`xadiva-release-validation`). El flujo de preparación no habilita escrituras ni amplía su alcance. Evita cargar skills paralelas para la misma intención.

Para editar skills, aplica `xadiva-skill-evals`, la [especificación](specs/skills-xadiva-validacion.spec.md) y el [catálogo de escenarios](evals/xadiva-skill-evals.json). El contrato local (`node --test scripts/tests/xadiva-skills.contract.test.mjs`) no mide activación ni tokens. Las dependencias fijadas en `skills-lock.json` no forman parte de una reescritura de instrucciones propias.

## Checklist retomable
- `[x]` Caveman integrado en repo.
- `[x]` Politica skills/MCP versionada.
- `[x]` Excalidraw definido como alternativa gratuita por defecto para bocetos.
- `[x]` Figma/Canva excluidos por defecto.
- `[ ]` En cada sesion futura, ejecutar el verificador si se cambia configuracion Codex o plugins globales.

### Flujo principal en solicitudes vecinas

| Si el resultado solicitado es… | Seleccionar |
| --- | --- |
| Cambio de software de varias etapas, de la spec al handoff | `xadiva-change-lifecycle` |
| Respaldo comprobado, ensayo de recuperación o migración de datos | `xadiva-backup-restore` |
| Primer fallo de un recorrido docente completo o gates E2E aislados | `xadiva-local-e2e` |
| Plantilla nueva, ajuste exacto de caras o perfil Epson | `xadiva-template-design` |
| Publicación de notas verificada en el Portal Alumno | `xadiva-portal-publication` |

Estos flujos entregan evidencia a release, pero no autorizan promover un candidato. No se añade una skill por módulo: diagnóstico de sesión, calificación, E2E OMR, lista y comprobación de lotes ya tienen responsables propios; las demás se enrutan por su resultado verificable.

Para asignación, presupuesto, reintentos y traspaso entre agentes usa `xadiva-agent-operations`; para errores del entorno Windows/Codex usa `xadiva-windows-operations`. No conviertas un fallo de consola en fallo del producto ni aumentes modelo para suplir permisos o capacidad ausente.

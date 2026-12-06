# Politica de Skills y MCP para EvaluaPro

Aplica la [política de ingeniería asistida por IA](POLITICA_INGENIERIA_IA_DORA.md) para aceptar cambios con evidencia y medir el costo total, sin reducir los gates vigentes.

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

## Catálogo de skills de Xadiva Pro

Elige **una skill primaria** por resultado esperado. Abre etapas especializadas y referencias solo cuando correspondan; no cargues toda la tabla. Usa la copia versionada en el checkout de trabajo frente a homónimas del perfil. Si la selección automática no está confirmada, solicita la skill explícitamente mediante el mecanismo permitido o sigue el runbook aplicable; si la lectura está bloqueada, no afirmes que la skill se cargó ni intentes evadir la restricción.

| Resultado solicitado | Skill |
| --- | --- |
| Coordinar un cambio desde la especificación hasta construcción y entrega | [`xadiva-change-lifecycle`](../.agents/skills/xadiva-change-lifecycle/SKILL.md) |
| Asignar trabajo a agentes, modelo/esfuerzo, presupuesto o traspaso | [`xadiva-agent-operations`](../.agents/skills/xadiva-agent-operations/SKILL.md) |
| Diagnosticar Windows o el ejecutor Codex: procesos, permisos y puertos | [`xadiva-windows-operations`](../.agents/skills/xadiva-windows-operations/SKILL.md) |
| Comprobar sesión docente, API/UI, localhost u OAuth | [`evaluapro-local-session-readiness`](../.agents/skills/evaluapro-local-session-readiness/SKILL.md) |
| Crear respaldo, restaurar en QA o ensayar migración de datos | [`xadiva-backup-restore`](../.agents/skills/xadiva-backup-restore/SKILL.md) |
| Organizar E2E docentes transversales o dividir gates sin perder cobertura | [`xadiva-local-e2e`](../.agents/skills/xadiva-local-e2e/SKILL.md) |
| Validar el instalador y el orden instalación local → publicación | [`xadiva-release-validation`](../.agents/skills/xadiva-release-validation/SKILL.md) |
| Auditar selección, calidad y coste de las skills | [`xadiva-skill-evals`](../.agents/skills/xadiva-skill-evals/SKILL.md) |
| Preparar un examen de principio a fin | [`evaluapro-exam-workflow`](../.agents/skills/evaluapro-exam-workflow/SKILL.md) |
| Derivar temario y ponderación desde las fuentes del curso | [`evaluapro-topic-blueprint`](../.agents/skills/evaluapro-topic-blueprint/SKILL.md) |
| Crear, revisar o importar reactivos del banco y verificar la clave | [`evaluapro-reactivo-review`](../.agents/skills/evaluapro-reactivo-review/SKILL.md) |
| Rediseñar plantilla, paginación o perfil de impresión | [`xadiva-template-design`](../.agents/skills/xadiva-template-design/SKILL.md) |
| Generar, recuperar o comprobar un lote PDF/ZIP | [`evaluapro-exam-batch-qa`](../.agents/skills/evaluapro-exam-batch-qa/SKILL.md) |
| Consultar exámenes o lotes sin leer/calificar hojas | [`evaluapro-exam-query`](../.agents/skills/evaluapro-exam-query/SKILL.md) |
| Revisar o calificar hojas reales con evidencia verificada | [`evaluapro-exam-grading`](../.agents/skills/evaluapro-exam-grading/SKILL.md) |
| Probar QR/OMR/OCR en lotes sintéticos de punta a punta | [`xadiva-omr-e2e`](../.agents/skills/xadiva-omr-e2e/SKILL.md) |
| Redactar o adaptar consignas de Google Classroom | [`classroom-activity-adaptation`](../.agents/skills/classroom-activity-adaptation/SKILL.md) |
| Confrontar o previsualizar importación de evidencias Classroom | [`evaluapro-classroom-grade-audit`](../.agents/skills/evaluapro-classroom-grade-audit/SKILL.md) |
| Conciliar o exportar listas, componentes y asistencia | [`evaluapro-lista-academica`](../.agents/skills/evaluapro-lista-academica/SKILL.md) |
| Verificar o publicar resultados en Portal Alumno con autorización | [`xadiva-portal-publication`](../.agents/skills/xadiva-portal-publication/SKILL.md) |

La preparación, vista previa, pruebas aisladas y documentación **no** autorizan escrituras en datos docentes, impresión, sincronización, instalación ni publicación. No confundas la evidencia sintética con activación del gate OMR real. Conserva las reglas de autorización de `AGENTS.md` y los contratos vigentes.

Para cambios al catálogo o a sus manifiestos consulta la [especificación](specs/skills-xadiva-validacion.spec.md) y la [matriz de escenarios](evals/xadiva-skill-evals.json). `node --test scripts/tests/xadiva-skills.contract.test.mjs` comprueba estructura y enlaces, no invocación real ni ahorro de tokens. Las dependencias fijadas en `skills-lock.json` permanecen fuera de este catálogo.

## Checklist retomable

- `[x]` Caveman integrado en repo.
- `[x]` Política skills/MCP versionada.
- `[x]` Excalidraw definido como alternativa gratuita para bocetos.
- `[x]` Figma y Canva excluidos por defecto.
- `[ ]` Verificar el perfil cuando cambie la configuración de Codex o plugins globales.

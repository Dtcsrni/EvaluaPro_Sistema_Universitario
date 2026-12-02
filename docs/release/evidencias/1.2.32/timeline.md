# Timeline Gate Estable

Session ID: `codex-release-evidence-20261201`.

- 2026-12-01: el SHA candidato exacto de `main` es `4daf93fb8690781d4c80d9231bf27aa36bdb14b6` (`1.2.32`), merge de PR #338.
- 2026-12-01: `CI Checks` run `46770789022` y `Security CodeQL` run `46770788710` terminaron en `success` para ese SHA; los gates funcionales, OMR, backend/portal, cobertura, seguridad y performance también pasaron.
- 2026-12-01: `CI Installer Windows` run `46771714621` terminó en `success` para el mismo SHA. La E2E completa del bundle y la E2E visual de PDF en Edge pasaron; los artefactos y digests constan en `ci-installer-candidate-46771714621.md`.
- 2026-12-01: la release pública más reciente sigue en `hub-v1.2.29`; el run `46771714621` generó artefactos de Actions y no publicó una release estable.
- 2026-12-01: no se pudo verificar la versión de la instalación local: las consultas GET a API `4000` y UI `4173` desde este sandbox fueron bloqueadas por permisos de socket. No se instaló ni actualizó software desde este entorno.
- 2026-12-01: la E2E real de Classroom sigue pendiente. El archivo manual conserva placeholders y `resultado: pendiente`; no se completó OAuth ni se ejecutaron importaciones o escrituras de notas.
- 2026-12-01: rollback readiness aprobada explícitamente por el responsable de producto el `2026-12-01T20:36:32Z`. La aprobación no sustituye QA fresca ni E2E real de Classroom.

Resultado: **No-Go pendiente**. CI y el instalador están verdes para el SHA exacto `4daf93f…`; faltan la E2E real de Classroom y la verificación de la instalación local. La promoción estable y la actualización local no se ejecutaron.


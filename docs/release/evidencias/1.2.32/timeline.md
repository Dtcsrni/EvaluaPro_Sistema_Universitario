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

## Revalidación del candidato actual: 2026-12-04

- La punta actual de `main` es `8e6950f109f392e8c74cf6ab06497156200f7bb9`, versión `1.2.32`; contiene el merge del PR #348 de resiliencia de logs nativos. La rama local auditada es ancestro directo de esta punta.
- `CI Checks` run `47273742348` y `Security CodeQL` run `47273742287` terminaron en `success` para el SHA candidato.
- `CI Installer Windows` run `47277079072` terminó en `success` para el mismo SHA. El build MSI/bundle, firma, E2E completa del bundle y smoke visual del PDF en Edge pasaron.
- Artefactos del run `47277079072`: `installer-windows` ID `15814224967`, 276864699 bytes, ZIP SHA-256 `38887878767b095a569f72db4aee84f53c7f0903364285c8cedc153add2ce625`; `installer-windows-internal` ID `15815575613`, ZIP SHA-256 `9b3e4b971444c41a1cb93a3f3c6cf551d537a9c15f4196fb192d2b97863d0c12`; `installer-hub-e2e-47277079072` ID `15815306366`, ZIP SHA-256 `83631cb14a04aa4a3f46f2a8eaeae45c2d54b57381068e1b62b19034771c0b37`.
- El mismo workflow omitió publicar la release porque el job de publicación quedó `skipped`. La release pública observada continúa en `hub-v1.2.29`.
- En la instalación activa, API/UI/Hub siguen alineados en `1.2.31`; el preflight API local responde listo y autenticado, con permisos de lectura Classroom presentes. El estado de Classroom devuelve `conectado=false` e `identidadCoincidente=false`. No se consultaron cursos, actividades ni calificaciones y no se importaron datos.
- No existe `docs/release/evidencias/1.2.32/classroom-e2e-real.json` para este SHA. Las pruebas simuladas y el E2E del instalador no sustituyen ese requisito.

Resultado actual: **No-Go**. El candidato y la E2E Windows están verificados; la evidencia Classroom real del SHA actual sigue pendiente, así que no se publicó ni se instaló `1.2.32` sobre la instalación activa.


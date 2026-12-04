# Evidencia del candidato Windows 1.2.32

## Identidad del candidato

- Workflow: [CI Installer Windows, run 47277079072](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/47277079072).
- SHA completo de `main`: `8e6950f109f392e8c74cf6ab06497156200f7bb9`.
- `CI Checks`: [run 47273742348](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/47273742348), `success` para el mismo SHA.
- `Security CodeQL`: [run 47273742287](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/47273742287), `success` para el mismo SHA.
- Resultado de CI Installer Windows: `success` para el mismo SHA y la rama `main`.

## Comprobaciones Windows

Pasaron la compilación MSI/bundle docente-local, el fixture Burn, el gate de footprint, el smoke GUI del bundle, el manifiesto/hash, antivirus, el gate de firma, la E2E completa del bundle candidato y la E2E visual de vista/descarga PDF en Edge. El job que habría publicado la release quedó `skipped`; este resultado acredita el artefacto de Actions, no una release pública.

## Artefactos de GitHub Actions

Los digests son SHA-256 de los ZIP de artefactos de Actions, no del EXE individual.

| Artefacto | ID | Bytes | SHA-256 ZIP | Expira (UTC) |
| --- | ---: | ---: | --- | --- |
| `installer-windows` | `15814224967` | `276864699` | `38887878767b095a569f72db4aee84f53c7f0903364285c8cedc153add2ce625` | 2027-03-04 05:52:42 |
| `installer-windows-internal` | `15815575613` | `278223244` | `9b3e4b971444c41a1cb93a3f3c6cf551d537a9c15f4196fb192d2b97863d0c12` | 2027-03-04 05:52:42 |
| `installer-hub-e2e-47277079072` | `15815306366` | `280501575` | `83631cb14a04aa4a3f46f2a8eaeae45c2d54b57381068e1b62b19034771c0b37` | 2026-12-18 06:18:16 |

## Límites

La release pública más reciente verificada es `hub-v1.2.29`. La E2E real de Classroom para este SHA sigue pendiente y el archivo requerido no existe. La E2E del instalador no acredita conexión con Google Classroom; por tanto, el candidato permanece No-Go y la promoción estable no se ejecutó.

# Evidencia del candidato Windows 1.2.32

## Identidad

- Versión candidata: `1.2.32`.
- Rama y SHA de origen: `main` / `514b6f63f0b0f3e45fd13c9b5ed3551ef596e06d`.
- Workflow: [CI Installer Windows, run 46581340768](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46581340768).
- Resultado del run: `success`.

## Comprobaciones del instalador

Las etapas terminaron en `success`: verificación del SHA, build MSI y bundle docente-local, fixture Burn relacionado, gate de tamaño, smoke GUI del bundle, manifiesto y hashes, antivirus, gate de firma, E2E completa del bundle, E2E visual del PDF con Edge, verificación de artefactos y publicación de artefactos de Actions.

## Artefactos de Actions

Los digests siguientes identifican los archivos ZIP de artefactos de GitHub Actions, no el ejecutable individual.

| Artefacto | ID | Tamaño | SHA-256 del ZIP |
| --- | ---: | ---: | --- |
| `installer-windows` | `15456556159` | 277122228 bytes | `235f105ea827aed6792c6c232a6826414cc1f6d9d32f3233de6640f77491ea3f` |
| `installer-windows-internal` | `15456990525` | 278529233 bytes | `f5a655b74e6ec7f9d73b53f812230225e51d7ac53d91f0a5e87fecdc42b4cd11` |
| `installer-hub-e2e-46581340768` | `15456725856` | 280941363 bytes | `a8d661517c35cd2b9cfe6a92ced475314f70c8c9970da4af50d1dfc22a74fc04` |

## Alcance pendiente

Este run construyó y verificó el candidato; no publicó una release estable ni ejecutó la E2E posterior contra un asset público. Tampoco sustituye el gate estable, la evidencia real obligatoria de Google Classroom, la verificación pública de hashes/rollback ni la instalación local de `1.2.32`.

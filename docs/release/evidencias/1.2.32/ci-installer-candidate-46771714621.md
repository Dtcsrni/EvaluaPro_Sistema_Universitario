# Evidencia del candidato Windows 1.2.32

## Identidad del candidato

- Workflow: [CI Installer Windows, run 46771714621](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46771714621).
- SHA completo de `main`: `4daf93fb8690781d4c80d9231bf27aa36bdb14b6`.
- `CI Checks`: [run 46770789022](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46770789022), `success` para el mismo SHA.
- `Security CodeQL`: [run 46770788710](https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/actions/runs/46770788710), `success` para el mismo SHA.
- Resultado de CI Installer Windows: `success` para el mismo SHA y la rama `main`.

## Comprobaciones Windows

Pasaron la compilación MSI/bundle docente-local, el fixture Burn, el gate de footprint, el smoke del bundle, el manifest/hash, antivirus, el gate de firma, la E2E completa del bundle y la E2E visual de vista/descarga PDF en Edge. Este resultado acredita la ejecución del gate de firma; no acredita confianza del certificado en la instalación local.

## Artefactos de GitHub Actions

Los digests son SHA-256 de los ZIP de artefactos de Actions, no del EXE individual.

| Artefacto | ID | Bytes | SHA-256 ZIP | Expira (UTC) |
| --- | ---: | ---: | --- | --- |
| `installer-windows` | `15554002231` | `276806963` | `85eea486ccabce374b2b1935e7863d381192ed91fe6ea41a339166ac2a9104c9` | 2027-03-01 23:38:40 |
| `installer-windows-internal` | `15554306942` | `278211093` | `351db3e3fab4948af1e3ff1f5c1c24cbdda494dd9db65d00ce855d0f376f38fd` | 2027-03-01 23:38:40 |
| `installer-hub-e2e-46771714621` | `15555425266` | `280601323` | `247d088b8cc8c34db22f239af91ce8565718dabc88b35c54e4cc628a99310953` | 2026-12-16 00:09:27 |

## Límites

El dispatch se ejecutó con `release_tag` vacío. Publicó artefactos del workflow, no una release estable. La última release pública verificada es `hub-v1.2.29`. La E2E real de Classroom permanece pendiente; esta prueba del instalador no la sustituye. La versión de EvaluaPro instalada localmente tampoco se verificó desde este sandbox.


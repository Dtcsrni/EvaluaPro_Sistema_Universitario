---
name: xadiva-release-validation
description: "Verifica candidato Windows, respaldo, actualización, rollback, instalación local y promoción del mismo artefacto de Xadiva Pro. Usar para release o bloqueo del instalador."
---

# xadiva-release-validation

Lee el runbook, `docs/INSTALLER_HUB.md`, SPEC-160 y SPEC-163 y el workflow vigente. Un solo integrador y candidato. Antes de tocar instalación real verifica restauración aislada del respaldo consistente de SQLite, materias activas, configuración y adjuntos. Copia o checksum sin restauración no basta.
1. En QA limpia prueba instalación nueva, actualización desde la última estable soportada, recuperación de fallo/reinicio y rollback. Comprueba firma, SHA-256 del EXE, commit/build y coherencia exacta entre Hub, backend, frontend y health. No confundas digest del ZIP con el del EXE.
2. Selecciona gates por cambios sin quitar obligatorios; divide pruebas largas por fronteras reales y registra progreso/log compacto por módulo. Conserva evidencia y primer fallo, no tapes flakes con reintentos.
3. Prueba local los cinco flujos críticos: banco, lote, examen contestado, Classroom de lectura y lista oficial. Escrituras de validación solo sintéticas. Respeta cualquier gate OMR cerrado.
4. Solo con respaldo restaurado y alcance de instalación, valida el candidato en el equipo local. Solo después de comprobarlo se promueve ese mismo EXE según alcance de publicación; verifica descarga. No retires releases antiguas que soporten CI o rollback hasta probar reemplazo y recuperación. Reporta build, pasos aprobados y bloqueos, no un porcentaje inventado.

Para crear/restaurar el respaldo deriva a `xadiva-backup-restore`; para corregir o dividir los E2E transversales, a `xadiva-local-e2e`. Release consume sus evidencias, no sustituye esos flujos.

---
name: xadiva-windows-operations
description: "Diagnostica en Windows bloqueos de Xadiva Pro o Codex: consola, archivos, servicios, puertos y eventos. Prioriza lectura y separa QA, instalación docente y límites de herramientas."
---

# Operación segura en Windows

1. **Identifica la capa antes de reparar:** equipo, instancia, perfil, ruta/volumen, build, usuario operativo sin revelar credenciales, consola disponible y privilegios autorizados. Usa manifiesto y `docs/RUNBOOK_OPERACION.md`. Si el comando ni siquiera se inició, no es evidencia de que falló el script, el archivo o Xadiva.
2. **Delimita sólo con lecturas.** Confirma alcance y hora; mira listener ↔ PID ↔ ejecutable/servicio esperado y salud documentada. Diferencia consola no disponible, acceso denegado, conexión rechazada, HTTP y problemas de API/UI del producto. No deduzcas el dueño solo por el puerto o nombre. Consulta [diagnóstico de lectura](references/diagnostico.md) para elegir pocas sondas.
3. **Protege el equipo.** QA, producción docente y Codex usan recursos distintos; no montes otra instancia sobre su DB/ACL/puertos. No detengas ni reinicies procesos, cambies ACL/puertos, retires locks ni eleves privilegios para sortear un fallo. Una reparación requiere alcance explícito, destino verificado, impacto y reversión; antes de alterar datos usa `xadiva-backup-restore`.
4. **No eludas un límite de herramienta.** Si una política impide una lectura, conserva el error y la operación exacta. No cambies de intérprete, privilegios ni canal para ejecutar lo denegado. La selección explícita de una skill por el mecanismo admitido se puede comprobar por separado; no demuestra que funcionen la lectura automática ni la consola.
5. **Deriva y verifica.** Sesión/servicios del producto: `evaluapro-local-session-readiness`; instalación: `xadiva-release-validation`; selección de skills: `xadiva-skill-evals`. Entrega diagnóstico, dos evidencias corroboradas si existen, hora/build y siguiente paso no destructivo; nunca informes una causa aún no verificada.

---
name: evaluapro-local-session-readiness
description: "Diagnostica la sesión/runtime local de Xadiva Pro cuando API, UI, OAuth o localhost fallan, sin confundir producción y desarrollo."
---

# evaluapro-local-session-readiness

1. Identifica el checkout autorizado y el runtime instalado por manifiesto, procesos, puertos efectivos y runbook `docs/RUNBOOK_OPERACION.md`. Una carpeta de chats o un árbol antiguo no es el runtime.
2. Verifica por GET API live y ready, UI y, si aplica, broker/Hub y build. Distingue rechazo de conexión, 401/403, 404, 5xx y controlador de navegador. Si existen listeners, no levantes otro stack. Un login de navegador no autentica el cliente API.
3. Arranque normal una sola vez si el alcance lo permite. Si no arranca, conserva diagnósticos; reparación, manipulación de locks, cambio de versión o migración no forman parte del arranque. No sustituyas producción con un entorno dev.
4. Para bloqueos de OAuth/runtime usa [recuperación](references/recuperacion.md). No leas tokens/cookies, no cambies scopes para forzar acceso ni uses otra superficie para evadir un bloqueo.
5. Reporta hora, instancia/build, estado API/UI/broker y primer bloqueo. Reutiliza pestaña funcional y verifica el resultado, no lo infieras desde una apertura en cola.

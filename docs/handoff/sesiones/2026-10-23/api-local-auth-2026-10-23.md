# Handoff IA - Sesión

- traceSchemaVersion: 1.0.0
- sessionId: api-local-auth-2026-10-23
- status: final
- generatedAt: 2026-10-23T16:49:25Z
- validationProfile: quick

## Solicitud y objetivo

Implementar consentimiento API local, permisos mínimos, renovación segura y revocación sin extraer tokens del navegador.

## Cambios

- Puente de autorización con código de cinco minutos, PKCE y aprobación explícita en **Cuenta → Acceso de clientes API locales**.
- Credencial renovable hasheada en servidor; el mismo verifier permite recuperar la misma credencial durante 60 segundos si se pierde la respuesta.
- JWT de acceso de 15 minutos, almacenado solo en memoria; credencial local en Windows Credential Manager.
- CLI `scripts/api/sesion-local.mjs`: `authorize`, `status`, `revoke`.
- Scopes intersectados con RBAC vigente y revocación de autoservicio limitada a la propia credencial.
- Migración SQLite, empaquetado de runtime, OpenAPI, catálogo y documentación.

## Validación

- Cliente API + migración SQLite: **45/45** pruebas.
- Backend de autenticación delegado: **7/7** pruebas.
- UI Cuenta: **20/20** pruebas.
- TypeScript directo backend: pasó. Lint backend y frontend: pasó. WCAG: **20/20** contrastes.
- Contrato API: pasó, 260 rutas/297 operaciones y 80/80 modelos con ciclo de vida.
- Contrato nativo de migración: **6/6**; aserción de payload Installer Hub: **1/1**.
- `npm run typecheck` backend falló antes de TypeScript porque Prisma generate recibió `EPERM` al eliminar `node_modules/.prisma/client/default.js`; la ejecución directa de `tsc` pasó.
- `npm run sdd:audit` falla por `SPEC-100_barajeo-y-diversidad-de-examenes.spec.md` sin YAML frontmatter; `SPEC-103` es válida.
- El lote amplio de contrato Installer Hub conserva fallos no relacionados; se aislaron y pasaron las aserciones específicas de runtime/migración.

## Decisiones y límites

- No se leyeron cookies, `localStorage`, perfiles ni memoria del navegador.
- No se probó escritura real en Windows Credential Manager, una autorización con sesión docente real, el runtime ni el despliegue.
- No se ejecutó la migración sobre la base activa.
- `git status` no estuvo disponible por error de worktree/fsmonitor.

## Siguiente paso

Construir/reiniciar EvaluaPro con estos cambios y hacer una autorización local real desde CLI y UI; validar Credential Manager y revocación antes de aplicar la migración mediante el ciclo de despliegue autorizado.

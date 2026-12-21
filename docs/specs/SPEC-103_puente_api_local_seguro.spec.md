---
id: SPEC-103
titulo: Autorizacion local segura para clientes API
version: 1.3.0
fecha: 2026-11-04
autor: Codex / EvaluaPro Team
modulo: modulo_autenticacion
estado: approved
---

## Contexto
El flujo docente requiere automatizaciones por API, pero el cliente actual no conserva sesiones entre procesos y las cuentas Google dependen de la GUI para obtener una credencial inicial. No se permite leer `localStorage`, cookies, perfiles ni memoria del navegador. Se habilita una delegación explícita, limitada y revocable desde una sesión docente activa; tras autorizarla una vez, las operaciones cotidianas se realizan por API.

## Requisitos Funcionales
- **REQ-001:** El CLI puede crear una solicitud breve de autorización local con código de verificación aleatorio, vencimiento máximo de cinco minutos, PKCE y un conjunto de permisos allowlist. No acepta redirect/callback externo ni guarda secretos en URL, argumentos o logs.
- **REQ-002:** La UI autenticada muestra cliente, permisos y caducidad y exige aprobación explícita. La aprobación liga el grant al docente actual; denegación, caducidad y reuso de código se rechazan.
- **REQ-003:** El intercambio emite una credencial renovable por solicitud y la registra solo como hash. Ante respuesta de red incierta, el mismo verifier PKCE puede recuperar la misma credencial durante 60 segundos; no se crea otra. Se emiten JWT de acceso de corta duración, limitados a permisos concedidos y rutas allowlist; las solicitudes de API no adquieren roles adicionales del docente.
- **REQ-004:** El cliente Node puede completar el puente, almacenar la credencial renovable en Windows Credential Manager bajo el usuario actual, renovar JWT en memoria y reutilizarlo entre peticiones. En Windows, al usar `fetch` nativo y sin un Bearer explícito, recupera por defecto la credencial local en el primer endpoint protegido; un transporte personalizado puede activar la misma conducta con `autoRecoverApiSession: true`. No persiste ni muestra JWT, contraseña, cookie o credencial Google.
- **REQ-005:** El docente puede revocar la credencial; revocación, vencimiento, usuario inactivo, scope insuficiente y token inválido impiden el acceso API. La UI conserva el login web vigente.
- **REQ-006:** Crear, aprobar, intercambiar, renovar y revocar aplican validación estricta, límite de intentos, idempotencia donde corresponda, auditoría sin secretos y recuperación segura de respuestas inciertas.
- **REQ-007:** `omr:analizar` habilita solamente las rutas y métodos OMR explícitamente declarados en `rutasEscaneoOmr.ts` y el catálogo API: análisis/prevalidación, creación y consulta de jobs/ingestas, consulta/descarga de páginas y artefactos, resolución de páginas/hojas, reintento y finalización. Todo endpoint OMR no enumerado y todo método HTTP diferente permanece denegado. La previsualización `POST /omr/ingestas/{jobId}/calificacion-preview` y la escritura `POST /omr/ingestas/{jobId}/calificar` requieren conjuntamente `omr:analizar` y `calificaciones:calificar`; calificar exige además `confirmarEscritura: true` y conserva las guardas de identidad, idempotencia y auditoría de SPEC-117.
- **REQ-008:** La UI usa su sesión docente autenticada para las llamadas API de mismo origen. El cliente local usa solo el grant API explícito de esta spec, con renovación y revocación; no lee ni reutiliza cookies, tokens, perfil ni memoria del navegador. Ambos contextos se someten a permisos RBAC del docente y a las guardas de cada endpoint.

## Criterios de Aceptación
- La aprobación UI produce una sola credencial API y no cambia ni extrae la sesión web.
- Un código, verifier o refresh secret inválido, vencido o revocado no emite sesión; un intercambio repetido con el mismo verifier dentro de 60 segundos recupera la misma credencial.
- Una sesión delegada solo accede a rutas permitidas por sus scopes y al subconjunto de permisos del docente. `omr:analizar` puede completar el ciclo OMR permitido; preview y calificación requieren además `calificaciones:calificar`, y la escritura requiere `confirmarEscritura: true` y las guardas de SPEC-117.
- La UI y el cliente API local autenticados pueden invocar sus rutas permitidas sin compartir ni extraer credenciales entre contextos.
- Dos renovaciones concurrentes comparten una solicitud en el cliente; la credencial estable permanece válida hasta revocación o vencimiento.
- La bóveda local usa Windows Credential Manager del usuario actual; el cliente API nativo reutiliza la sesión guardada por defecto; el token no aparece en stdout, stderr, argumentos, archivo plano ni telemetría.
- Las pruebas verifican autorización, caducidad, scope, revocación, rotación, almacenamiento local y flujo de UI.

## Matriz de Trazabilidad
| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Crear challenge limitado, PKCE y expiración | `apps/backend/tests/autenticacionServicios.test.ts` | Verificado en servicio |
| REQ-002 | Revisar, aprobar y denegar con consentimiento explícito | `apps/backend/tests/autenticacionServicios.test.ts`; `apps/frontend/tests/gestionApiLocal.test.tsx` | Verificado en servicio/UI |
| REQ-003 | Aplicar scopes por ruta y volver a intersectar con RBAC | `apps/backend/tests/autenticacionApiDelegado.test.ts` | Verificado en middleware |
| REQ-004 | Puente CLI, renovación, almacenamiento local y recuperación por defecto | `scripts/tests/evaluapro-client.test.mjs` | Fake store verificado; Credential Manager nativo pendiente de prueba local |
| REQ-005 | Revocar, expirar y negar usuario inactivo | `apps/backend/tests/autenticacionApiDelegado.test.ts`; `apps/backend/tests/autenticacionServicios.test.ts` | Rutas/scopes verificados; integración DB pendiente |
| REQ-006 | Validación, límites y UI de consentimiento | `apps/frontend/tests/gestionApiLocal.test.tsx`; contrato API | UI/contrato verificados; pruebas de límites en integración pendientes |
| REQ-007 | Alcance delegado exacto para preview y calificación OMR confirmada | `apps/backend/tests/autenticacionApiDelegado.test.ts`; `apps/backend/tests/integracion/omrJobsWorkflow.test.ts`; `scripts/tests/evaluapro-client.test.mjs`; `scripts/tests/omr-delegated-openapi.test.mjs` | En validación |
| REQ-008 | Sesión UI separada del grant API local | `apps/frontend/tests/plantillasOmrWorkflow.test.tsx`; `scripts/tests/evaluapro-client.test.mjs` | En validación |

---
id: SPEC-175
titulo: Autorización API local consolidada y renovable
version: 1.0.0
fecha: 2026-12-04
autor: Codex / EvaluaPro
modulo: modulo_autenticacion, cliente_api
estado: approved
---

# SPEC-175: Autorización API local consolidada y renovable

## Contexto

Cada aprobación API crea hoy una fila nueva aunque el mismo cliente solicite
permisos adicionales. Además, el cliente debe conocer su lista de scopes por
separado del backend. Esto acumula credenciales con nombres y permisos parciales
y puede requerir aprobaciones repetidas. La API cliente tiene un almacén local
protegido por Windows Credential Manager y usa PKCE para enlazar aprobación e
intercambio.

## Objetivo

Mantener una credencial activa por docente y cliente, pedir una sola vez el
catálogo vigente de permisos delegables cuando el cliente no especifique una
lista reducida, y renovar su vigencia mientras siga en uso. La aprobación humana
sigue siendo obligatoria para cualquier permiso nuevo.

## Requisitos Funcionales

- **REQ-001:** El catálogo de permisos API delegables se publica por una ruta
  local de solo lectura, sin datos de cuenta ni credenciales. Incluye
  `classroom:conectar` para el flujo OAuth de la aplicación instalada y conserva
  los demás permisos que actualmente son delegables; nunca incluye permisos
  `cuenta:*` ni rutas para autoaprobar solicitudes.
- **REQ-002:** `EvaluaproClient.solicitarAutorizacionApi()` usa el nombre estable
  `EvaluaPro API CLI` y, si no recibe una lista explícita, consulta el catálogo
  vigente y solicita todos esos scopes en una sola solicitud. Si recibe una
  lista explícita, conserva esa selección reducida. `sesion-local.mjs authorize`
  usa el catálogo completo cuando no se indica `--purpose` ni `--permissions`;
  ambos flags mantienen el perfil reducido solicitado. PKCE, vencimiento de la
  solicitud y aprobación docente se mantienen.
- **REQ-003:** Tras aprobación, reautorizar el mismo `docenteId` y nombre de
  cliente reutiliza la credencial activa más reciente, reemplaza su refresh
  token y permisos por los consentidos en esa solicitud y revoca las credenciales
  activas duplicadas del mismo nombre dentro de una transacción. Nunca modifica
  credenciales de otro docente o de otro cliente. Si la operación falla, el
  refresh token anterior continúa válido.
- **REQ-004:** Inspeccionar una solicitud indica si existen credenciales activas
  con ese nombre y cuántas se reemplazarán, para que la pantalla de aprobación
  explique el efecto antes de confirmar.
- **REQ-005:** Un refresh válido actualiza `lastUsedAt` y extiende `expiresAt`
  por el TTL configurado desde el momento de uso. Una credencial vencida o
  revocada sigue rechazándose; la extensión no evita la revocación manual ni
  renueva una credencial inactiva que ya venció.
- **REQ-006:** La API local expone en el catálogo solo scopes disponibles para
  delegación. El token no obtiene scopes por sí mismo: toda ampliación sigue
  requiriendo una solicitud PKCE vigente y aprobación autenticada del docente.

- **REQ-007:** Al renovar o usar credenciales históricas, limitar los permisos almacenados al catálogo delegable actual. Rechazar listas malformadas o sin permisos vigentes sin error 500 ni ampliación de privilegios. Las autorizaciones nuevas conservan la validación estricta.

## Criterios de Aceptación

- **AC-001 (REQ-001):** GET del catálogo funciona sin Bearer, devuelve el scope
  `classroom:conectar` y no devuelve ningún scope `cuenta:*` ni secretos.
- **AC-002 (REQ-002):** El SDK sin `permisos` solicita exactamente el catálogo
  retornado por el servidor; un arreglo explícito no cambia ni se amplía.
- **AC-003 (REQ-003):** Dos aprobaciones consecutivas del mismo cliente
  conservan el mismo ID, dejan un solo registro activo, invalidan el refresh
  anterior y emiten el nuevo con los scopes aprobados. Las filas de otro cliente
  y docente permanecen intactas. Una falla de persistencia no invalida la
  credencial anterior.
- **AC-004 (REQ-004):** La inspección marca cero credenciales al inicio y
  reporta las duplicadas cuando existen, sin revelar refresh tokens; la UI
  explica que la credencial más reciente se actualizará y las demás se revocarán.
- **AC-005 (REQ-005):** Un refresh exitoso mueve la expiración al futuro por el
  TTL configurado; una credencial vencida o revocada devuelve 401 sin modificar
  su vigencia.
- **AC-006 (REQ-006):** La prueba comprueba que no existe autoaprobación ni scope
  de administración de cuenta en el catálogo.

- **AC-007 (REQ-007):** Una credencial mixta conserva solo permisos admitidos. Si ninguno sigue vigente, la renovación devuelve 403 sin prolongar la vigencia.

## Matriz de Trazabilidad

| Requisito | Pruebas locales | Validación externa |
|---|---|---|
| REQ-001, REQ-006 | `apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts` | Ninguna |
| REQ-002 | `scripts/tests/evaluapro-client.test.mjs`; `scripts/tests/api-session-permissions.test.mjs` | Ninguna |
| REQ-003 | `apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts` | Reautorización local docente, si está disponible |
| REQ-004 | `apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts`; `apps/frontend/tests/gestionApiLocal.test.tsx` | Ninguna |
| REQ-005 | `apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts` | Ninguna |
| REQ-007 | `apps/backend/tests/integracion/autenticacionApiBootstrap.test.ts` | Renovación con permisos retirados y datos inválidos |

## Límites

La expiración es deslizante por actividad y conserva el TTL existente; no se
introduce una credencial permanente. Un scope añadido en futuras versiones
requiere consentimiento explícito, pero no vuelve a solicitar scopes ya
concedidos. La E2E real de Classroom de este cambio es de solo lectura y se
ejecuta sobre la instalación local; las pruebas sintéticas no la sustituyen.

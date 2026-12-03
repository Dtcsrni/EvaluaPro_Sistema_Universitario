---
id: SPEC-053
titulo: Guardrails de configuracion y runtime para Google OAuth y Classroom
version: 1.5.0
fecha: 2026-12-02
autor: EvaluaPro Team
modulo: autenticacion, integraciones_classroom, instalador_burn
estado: approved
---

## Contexto

La correccion `434b8a14` resolvio el diagnostico de `origin_mismatch` en la interfaz de inicio de sesion con Google. Una regresion posterior demostro que la configuracion efectiva del runtime instalado podia divergir del `.env` fuente: el instalador reescribia variables OAuth ausentes como vacias y no verificaba la llave de cifrado de Classroom.

## Objetivo

Impedir que una instalacion o reparacion degrade silenciosamente Google OAuth o Google Classroom, manteniendo la separacion entre el client ID de login, la configuracion Classroom y el client ID de build del frontend.

## Requisitos Funcionales

- **REQ-001:** Una reparacion conserva valores OAuth existentes cuando la solicitud no los proporciona.
- **REQ-002:** En flavors que usan Google Identity Services, `REQUIRE_GOOGLE_OAUTH=1` exige un `GOOGLE_OAUTH_CLIENT_ID` no vacío; `docente-local` puede usar su Client ID Desktop versionado según SPEC-126. No se debe inferir configuración de Classroom del login.
- **REQ-003:** En `docente-local`, Classroom usa el Client ID OAuth Desktop público incluido en el producto, PKCE y callback loopback; no requiere client secret, redirect fijo ni llave de cifrado para tokens nuevos.
- **REQ-004:** Los tokens nuevos se protegen con DPAPI `CurrentUser`. `CLASSROOM_TOKEN_CIPHER_KEY` solo se valida y consume al migrar tokens heredados AES; cualquier redirect fijo legado se ignora.
- **REQ-005:** El verificador post-instalacion debe validar valores y formato, no solo la existencia de nombres.
- **REQ-006:** El doctor de runtime debe ejecutarse contra el `.env` instalado antes de declarar exitosa una instalacion o reparacion.
- **REQ-007:** Los contratos de preservacion, fail-fast y matriz de capacidades deben ejecutarse en CI y no permanecer omitidos con `test.skip`.
- **REQ-008:** `GOOGLE_CLASSROOM_CLIENT_ID` nunca debe derivarse de `GOOGLE_OAUTH_CLIENT_ID`; si Classroom esta deshabilitado, sus rutas no deben crear clientes OAuth aunque existan credenciales residuales.
- **REQ-009:** Cuando Google OAuth GIS es obligatorio, `VITE_GOOGLE_CLIENT_ID` debe coincidir con `GOOGLE_OAUTH_CLIENT_ID` para evitar audiencias distintas. Este requisito no aplica al login Desktop de `docente-local`.
- **REQ-010:** El launcher instalado debe cargar los valores no vacios del `.env` aunque el proceso padre herede variables vacias.
- **REQ-011:** En producción `docente-local`, el `.env` instalado prevalece para los parámetros operativos Classroom (`CLASSROOM_ENABLED` y la llave heredada usada solo para migración) incluso si el supervisor de escritorio persistente hereda valores no vacíos obsoletos. El Client ID Desktop es configuración pública versionada del producto; la carga no debe borrar ni reautorizar la sesión OAuth persistida.
- **REQ-012:** La vinculación Classroom solicita consentimiento OAuth explícito solo cuando no existe un refresh token persistido y activo para la misma identidad Google; conserva `access_type=offline`, los scopes de solo lectura y el fallback seguro al token persistido. Sin refresh token nuevo ni uno persistido reutilizable, no se activa ni guarda el vínculo.
- **REQ-013:** El configurador local de Classroom trata `GOOGLE_CLASSROOM_CLIENT_SECRET` como opcional para OAuth Desktop. Si el argumento se omite, preserva un valor existente y no agrega la variable a una configuración nueva; solo una solicitud explícita con valor vacío puede borrarlo. Nunca imprime el valor.
- **REQ-014:** En producción `docente-local`, si `GOOGLE_CLASSROOM_CLIENT_SECRET` está configurado en el `.env` instalado, ese valor prevalece sobre cualquier valor heredado por el supervisor para el proceso API. El valor sigue siendo opcional, se mantiene separado de `GOOGLE_DESKTOP_CLIENT_SECRET` y nunca se imprime ni se registra.
- **REQ-015:** En producción `docente-local`, si `GOOGLE_CLASSROOM_CLIENT_SECRET` no está definido o está vacío en el `.env` instalado, los launchers nativo y de worktree que usan la base instalada eliminan cualquier valor heredado antes de iniciar la API. Otros flavors conservan su precedencia propia.

> Actualización de arquitectura: para el login docente de `docente-local`, el requisito histórico de configurar `GOOGLE_OAUTH_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` queda supersedido por [SPEC-126](SPEC-126_google_desktop_login_docente_local.spec.md), que usa OAuth Desktop + PKCE y conserva GIS web solo como compatibilidad.

## Criterios de Aceptación

1. Repair sin campos OAuth mantiene los fingerprints de los valores existentes y no imprime secretos.
2. La instalación `docente-local` inicia Classroom sin copiar secretos OAuth al `.env`; si DPAPI no está disponible, el doctor detiene la declaración de Classroom listo y devuelve un diagnóstico accionable.
3. Configuracion opcional ausente queda explicitamente deshabilitada y la UI conserva el fallback local sin emitir un 503 por configuracion.
4. Un build GIS con Google requerido falla si no contiene `VITE_GOOGLE_CLIENT_ID`; `docente-local` valida el Client ID Desktop versionado.
5. Un smoke instalado verifica capacidades backend y visibilidad del flujo Google en la UI.
6. La evidencia distingue pruebas con mocks de validacion externa real de Google.
7. Una configuracion con client ID de login solamente no habilita ni inicializa Classroom.
8. Un build con client IDs frontend/backend distintos falla de forma determinista.
9. Tras editar el `.env` mientras el supervisor sigue abierto, un nuevo runtime API toma el último bloque de configuración Classroom instalado y conserva la sesión OAuth persistida sin solicitar consentimiento de nuevo.
10. Al conectar por primera vez o recuperar una integración sin refresh token reutilizable, el URL OAuth incluye `prompt=consent`; al reconectar una integración activa con token de la misma identidad no fuerza consentimiento ni agrega scopes.
11. El callback solo persiste la integración después de validar el `googleSub` y obtener un refresh token nuevo o recuperar el ya persistido para esa misma identidad.
12. Configurar Classroom Desktop sin proporcionar client secret finaliza correctamente, no exige ni agrega esa variable cuando no existía, conserva un valor previo cuando se omite y permite limpiar solo cuando se entrega explícitamente vacío.
13. En producción local, un valor OAuth Classroom heredado distinto queda sustituido por el valor instalado; sin valor instalado, el secreto continúa siendo opcional. Ninguna salida de diagnóstico contiene el valor.
14. Si el secreto está ausente o vacío en el `.env` instalado, ambos launchers inician sin `GOOGLE_CLASSROOM_CLIENT_SECRET` heredado; si está presente, cargan el valor instalado. El comportamiento no afecta otros flavors.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | El instalador conserva la configuración OAuth y los contratos de integración | `scripts/tests/installer-hub-contract.test.mjs` | Completado |
| REQ-002 a REQ-005 | Bootstrap, persistencia y recuperación de configuración del instalador | `scripts/tests/installer-hub-contract.test.mjs` | Completado |
| REQ-006 | Diagnóstico del estado Classroom instalado | `scripts/tests/classroom-doctor.test.mjs` | Verificado localmente |
| REQ-007 | Los gates de release bloquean contratos incompletos | `scripts/tests/release-stable-promotion.test.mjs` | Completado |
| REQ-008 | Configuración Classroom y OAuth se mantienen separadas del login | `apps/backend/tests/servicioClassroomGoogle.test.ts` | Completado |
| REQ-009 | El build detecta desalineación de client IDs frontend/backend | `apps/frontend/tests/vite.config.test.ts` | Completado |
| REQ-010 | El runtime instalado carga variables operativas no vacías | `scripts/tests/runtime-env.test.mjs` | Completado |
| REQ-011 | La configuración instalada prevalece sin borrar el vínculo OAuth | `scripts/tests/runtime-env.test.mjs` | Completado |
| REQ-012 | Consentimiento condicional, identidad y fallback al refresh token persistido | `apps/backend/tests/servicioClassroomGoogle.test.ts` | Verificado localmente |
| REQ-013 | El configurador no exige ni sobrescribe un client secret opcional | `scripts/tests/classroom-doctor.test.mjs` | Verificado localmente |
| REQ-014 | El secreto opcional Classroom del `.env` instalado prevalece sobre el heredado | `scripts/tests/runtime-env.test.mjs` | Verificado localmente |
| REQ-015 | Se limpia el secreto opcional heredado cuando falta en instalación local y se preserva en otros flavors | `scripts/tests/runtime-env.test.mjs`, `scripts/tests/native-startup.contract.test.mjs` | Verde local 19/19; CI del SHA candidato pendiente |

## Riesgos y limites

La validacion local no prueba por si sola la autorizacion contra Google Cloud. El smoke externo real requiere credenciales, redirect URI registrada y evidencia manual reproducible sin exponer secretos.

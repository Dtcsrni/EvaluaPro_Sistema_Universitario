---
id: SPEC-160
titulo: Versión única para el paquete docente local
version: 1.0.0
fecha: 2026-11-30
autor: Codex
modulo: modulo_instalador_windows
estado: approved
---

## Contexto

El empaquetado y la promoción aceptaban app y Hub con versiones distintas, aunque la instalación docente debe distribuirse como una unidad coherente.

## Requisitos Funcionales

- REQ-001: El build docente local rechaza versiones de aplicación y Hub distintas antes de empaquetar.
- REQ-002: La validación de una nueva release estable rechaza manifiestos con app y Hub diferentes y mantiene la verificación del SHA candidato.
- REQ-003: Las instalaciones históricas se pueden identificar para actualizar; esta validación gobierna nuevos candidatos.
- REQ-004: La API conserva en memoria la versión declarada al iniciar y la entrega en `/api/version`; un reemplazo posterior de archivos no cambia silenciosamente la identidad del proceso en ejecución.
- REQ-005: Cada empaquetado docente local crea un identificador de build único y lo incorpora tanto al frontend como al código compilado del backend. La API expone el identificador incorporado al proceso; las compilaciones sin sello lo informan como desconocido, nunca como coincidencia.
- REQ-006: El empaquetado rechaza identificadores inválidos o sellos ausentes y verifica la correspondencia entre los dos componentes antes de armar el payload.
- REQ-007: La interfaz docente empaquetada consulta `/api/version` al iniciar y periódicamente; solo habilita el área docente si el identificador del backend coincide. Si falta, no responde o difiere, ofrece reintento y acceso a actualización, sin declarar coincidencia. Las compilaciones de desarrollo sin sello conservan su flujo actual.
- REQ-008: `package.json` raíz es la única fuente editable para la versión del producto. Un comando verificable valida paquetes, lockfiles, metadatos app/Hub, contrato del host y OpenAPI; un comando de sincronización replica sin elevar versión y un comando de incremento exige SemVer válido y una versión estrictamente posterior, actualizando esos destinos en una sola operación.

## Criterios de Aceptación

1. Un candidato con versiones diferentes falla antes de empaquetar o promoverse.
2. Un candidato alineado conserva las validaciones de SemVer, commit y flavor.
3. Cambiar los metadatos en disco después de iniciar no hace que el proceso existente anuncie otra versión.
4. El mismo empaquetado entrega un identificador válido idéntico en ambos componentes; un sello ausente, inválido o discrepante impide el empaquetado.
5. La interfaz sellada bloquea el área docente mientras no pueda confirmar el build, muestra la causa y puede recuperar el acceso al restablecer la coincidencia.
6. El comando de verificación detecta cualquier destino ausente, inválido o desalineado; sincronizar conserva la versión canónica; incrementar rechaza versiones iguales/anteriores y deja todos los destinos alineados.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | El empaquetado exige igualdad | `scripts/tests/installer-hub-architecture.contract.test.mjs` | Contrato focal aprobado; build Windows pendiente |
| REQ-002, REQ-003 | Validación de manifiesto candidato | `scripts/tests/installer-release-manifest.test.mjs` | Pruebas focales aprobadas |
| REQ-002 | Gate independiente de promoción estable | `scripts/tests/release-stable-promotion.test.mjs` | 31 pruebas aprobadas |
| REQ-004 | Versión inmutable para la vida del proceso | `apps/backend/tests/rutasSalud.test.ts` | 9 pruebas locales aprobadas; no identifica por sí sola un binario anterior iniciado con metadatos nuevos |
| REQ-005, REQ-006 | Sello, rechazo de desalineación y orden del empaquetado | `scripts/tests/build-identity.test.mjs` | Pruebas locales 3/3; build MSI Windows pendiente |
| REQ-007 | Guardia de interfaz y recuperación ante discrepancia | `apps/frontend/tests/runtimeBuildGuard.test.tsx` | Prueba focal aprobada; auditoría visual interactiva pendiente |
| REQ-008 | Verificación, sincronización e incremento uniforme SemVer | `scripts/tests/version-management.test.mjs` | 5/5 pruebas locales; versión canónica 1.2.32 alineada. La clasificación/intención del incremento se amplía en SPEC-161. |

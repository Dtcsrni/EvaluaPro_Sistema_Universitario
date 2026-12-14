---
id: SPEC-147
titulo: Instantáneas locales cifradas en streaming
version: 1.0.0
fecha: 2026-10-23
autor: Codex
modulo: modulo_sincronizacion_nube
estado: approved
---

## Contexto

La exportación actual serializa la base SQLite completa y sus artefactos en memoria y limita el archivo a 45 MiB. Una instalación docente con una base mayor no puede crear la copia de seguridad requerida para un traslado local. El flujo v2 debe procesar el contenido incrementalmente, mantenerlo cifrado y autenticado, conservar compatibilidad de lectura con v1 y evitar que navegador y backend dupliquen el archivo en memoria.

## Requisitos Funcionales

- **REQ-001:** Exportar una copia SQLite coherente y los artefactos asociados en un contenedor v2 comprimido y cifrado AES-256-GCM, escribiendo por streaming con máximo 2 GiB y hasta 500 artefactos.
- **REQ-002:** Importar v2 mediante archivo temporal y streaming, verificar autenticidad, propietario, rutas, tamaños, hashes e integridad SQLite antes de ofrecer o aplicar el reemplazo.
- **REQ-003:** Mantener lectura de instantáneas v1 existentes dentro del límite legado de 65 MiB.
- **REQ-004:** Recibir y enviar los bytes del contenedor sin construir una copia concatenada del archivo completo en backend o frontend; limpiar temporales en éxito, error y desconexión.
- **REQ-005:** Rechazar archivos truncados, alterados, sobredimensionados y manifiestos inválidos sin modificar la instalación.
- **REQ-006:** La exportación e importación deben resolver artefactos mediante el mismo resolvedor compartido por el almacenamiento docente, respetando `EVALUAPRO_ARCHIVOS_DIR` y, en su ausencia, `<process.cwd()>/data/examenes`, con independencia de la ruta SQLite.

## Criterios de Aceptación

- CA-001: Una exportación de prueba superior a 65 MiB se escribe como v2 sin usar un Buffer del tamaño completo y puede validarse en modo dry-run.
- CA-002: El round-trip preserva SQLite y artefactos, y los checksums por archivo coinciden.
- CA-003: Alteración o truncamiento del contenedor se rechaza antes de cualquier reemplazo.
- CA-004: Los contenedores v1 continúan usando el lector legado acotado a 65 MiB.
- CA-005: El endpoint HTTP y el navegador envían el contenedor como stream/blob sin concatenarlo en un `Uint8Array` del tamaño total.
- CA-006: En una base aislada, una instantánea v2 restaura el periodo, los alumnos relacionados y sus artefactos con hashes íntegros; un contenedor alterado se rechaza antes de reemplazar datos y la copia previa permanece recuperable.
- CA-007: Una CLI de importación rechaza respaldos inválidos o vencidos sin borrar ni alterar el archivo de entrada.
- CA-008: Sin override, una instantánea incluye los PDF del directorio predeterminado del runtime; con override, almacenamiento e instantánea resuelven el mismo directorio configurado.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002, REQ-005 | Exportación/importación v2, autenticidad e integridad | `apps/backend/tests/sincronizacion.snapshot.test.ts` | Parcial: round-trip aislado, rechazo de corrupción y artefacto de 66 MiB aprobados en este checkout; el límite máximo de 2 GiB y el uso pico de memoria no se midieron |
| REQ-003 | Compatibilidad de contenedores legados | `apps/backend/tests/sincronizacion.snapshot.test.ts` | Validado en suite focal local |
| REQ-004 | Recepción streaming, envío sin copiar el archivo completo y limpieza de temporales | `apps/backend/tests/sincronizacion.upload.middleware.test.ts`; `apps/frontend/tests/seccionInstantaneaLocal.test.tsx`; `apps/frontend/tests/clienteApi.test.tsx` | Validado focal (5 casos): middleware escribe por chunks y limpia al terminar, al cerrar la respuesta y si se interrumpe la solicitud; UI/API preservan el cuerpo `Blob` y su encuadre sin leer el `File` en un `ArrayBuffer` ni convertir el `Blob` a otro buffer. Las interrupciones se simulan en la unidad del middleware; no se midió E2E HTTP ni memoria del navegador |
| CA-001 | Exportar y validar un archivo >65 MiB en modo streaming | `apps/backend/tests/sincronizacion.snapshot.test.ts` (opt-in `EVALUAPRO_BACKUP_STREAMING_LARGE=1`) | Validado local: 66 MiB, 1/1 aprobada |
| CA-006 | Restauración aislada de relaciones académicas y artefactos; rechazo de corrupción sin mutación | `apps/backend/tests/sincronizacion.snapshot.test.ts` | Validado en suite focal local |
| CA-007 | CLI conserva el archivo de respaldo rechazado | `apps/backend/tests/sincronizacion.backupMeta.test.ts` | Validado en suite focal local |
| REQ-006, CA-008 | El fallback de exportación/importación coincide con el almacenamiento de PDF cuando no hay override | `apps/backend/tests/sincronizacion.snapshot.test.ts` | Validado local: default RED/GREEN y override; suite 11 aprobadas, 1 omitida; typecheck y lint focales aprobados |

La instantánea local conserva SQLite y artefactos del directorio académico configurado. No incluye `.env`, secretos, runtime, logs ni configuración del sistema operativo; estos requieren un procedimiento de respaldo de configuración separado y protegido.

---
id: SPEC-CI-CD-INTEGRITY
titulo: Integridad y seguridad de ciclos CI/CD
version: 1.2.8
fecha: 2026-11-30
autor: Codex / Agente IA
modulo: devops
estado: approved
---

# Integridad y seguridad de ciclos CI/CD

## Contexto
Los workflows de CI/CD deben limitar el token a la función del job y evitar que una nueva ejecución interrumpa publicaciones con efectos externos. El empaquetado de imágenes debe impedir que una tag de release publique una versión distinta a la declarada por el código.

## Requisitos Funcionales
- **REQ-001:** Los workflows de validación sin mutaciones remotas declaran explícitamente `permissions: contents: read`.
- **REQ-002:** Los workflows que publican artefactos o promueven releases no cancelan una publicación en curso por una ejecución concurrente del mismo grupo.
- **REQ-003:** El workflow de imágenes falla antes de publicar cuando la versión de una tag `v*` no coincide con `package.json`.
- **REQ-004:** El build de instalador, que ejecuta código de la PR, solo recibe permisos de lectura; la publicación de release se ejecuta en un job separado con permiso de escritura y depende del éxito del build/E2E.
- **REQ-005:** El guard de tags acepta únicamente SemVer canónico sin ceros iniciales para versión ni identificador numérico de alpha/beta/rc; su limpieza protege tags válidas y solo elimina una tag inválida cuando el nombre de repositorio también es válido.
- **REQ-006:** El workflow beta automático se dispara cuando termina `CI Checks` para `main`, pero solo evalúa/publica cuando ese workflow concluyó exitosamente y el SHA corresponde a `main`.
- **REQ-007:** `CI Checks` selecciona en PR pruebas focales por módulo: backend usa perfiles explícitos fuente→tests y ejecuta `Vitest --changed` solo cuando no existe un perfil confiable; frontend/portal usan `--changed`. Cambios de dependencias/configuración sin una selección segura y una base Git no resoluble caen a la suite completa del módulo. La cobertura instrumentada completa se ejecuta solo mediante dispatch completo explícito.
- **REQ-008:** La E2E completa de instalación/repair/upgrade/dashboard/uninstall se ejecuta una vez en el asset de borrador verificado. Tras publicar, un gate ligero valida que EXE, sidecar y manifiesto mantienen los mismos IDs, tamaños y digests SHA-256 del borrador, que las URL públicas son canónicas y responden HTTP 2xx, y que el release/tag están publicados. Si el gate falla, el workflow vuelve el release a borrador. No repite instalación ni descarga archivos binarios pesados.
- **REQ-009:** El Dockerfile del backend copia `apps/backend/prisma.config.mjs` dentro de la etapa `builder` antes de ejecutar `npm --workspace apps/backend run build`, que invoca `prisma generate --config prisma.config.mjs`.
- **REQ-010:** La cobertura porcentual de diff se informa solo como diagnóstico salvo que una invocación declare explícitamente un umbral; ningún umbral global arbitrario bloquea PR. Las suites completas permanecen en schedule/dispatch completo; los reportes integrales de cobertura quedan solo en dispatch completo explícito.
- **REQ-011:** En PR, los gates funcionales extendidos se activan por grupo de rutas que corresponda al comportamiento modificado; cambios de CI/política ejecutan contratos de CI sin escalar automáticamente a toda la suite. OMR, calificación, PDF, privacidad, rendimiento y arquitectura deben tener grupos independientes. Los cambios de runtime compartido conservan la escalación `full-core`; schedule y `force_full_ci` conservan la validación integral.
- **REQ-012:** Las pruebas de configuración de producción deben generar secretos JWT válidos para su propia política; al usar valores aleatorios, repetir el sorteo si contienen alguna secuencia que el validador clasifica como insegura.
- **REQ-013:** El contrato PowerShell que valida un snapshot JSON en memoria del Installer Hub se ejecuta en Windows, su sistema destino; Linux omite únicamente ese caso cuando el runtime PowerShell/.NET del runner no puede cargar `System.ObjectModel`, y la suite Windows conserva el caso y todos sus asserts.

## Criterios de Aceptación
- **AC-001 (REQ-001):** Las pruebas de contrato enumeran workflows read-only y fallan si pierden `contents: read` o habilitan permisos de escritura.
- **AC-002 (REQ-002):** Las pruebas de contrato verifican que package, release-beta, stable-gate y tag guard no cancelan una publicación activa; el instalador cancela CI de ramas pero serializa tags.
- **AC-003 (REQ-003):** La prueba de contrato confirma la comparación tag/versión antes del primer `docker push`.
- **AC-004 (REQ-004):** La prueba de contrato comprueba que únicamente el job de publicación tiene `contents: write`, descarga el artefacto del job de build y depende de su éxito.
- **AC-005 (REQ-005):** La prueba de contrato ejecuta la expresión del guard contra versiones válidas y casos con ceros iniciales/sufijos no admitidos; confirma que cleanup rechaza una tag válida o repositorio inválido y permite limpiar tags de formato inválido.
- **AC-006 (REQ-006):** La prueba de contrato confirma el trigger `workflow_run` de `CI Checks` completado sobre `main` y la defensa adicional por conclusión exitosa y rama `main`.
- **AC-007 (REQ-007):** Las pruebas confirman selección backend desde perfiles fuente→tests, `--changed` para módulos sin mapa, fallback seguro a suite completa y cobertura instrumentada solo en dispatch completo explícito.
- **AC-008 (REQ-008):** Las pruebas de contrato confirman que la E2E Windows completa depende de la verificación del borrador y corre una sola vez; el gate público usa un runner Linux corto, valida estado/tag, identidad/tamaño/digest de EXE, sidecar y manifiesto contra los outputs verificados del borrador, comprueba las URL canónicas con HTTP 2xx, no instala dependencias ni descarga el EXE/baseline, y vuelve el release a borrador ante fallo.
- **AC-009 (REQ-009):** La prueba de contrato falla si el Dockerfile backend omite la copia del archivo de configuración Prisma o si esa copia aparece después del build.
- **AC-010 (REQ-010):** Los contratos comprueban que la cobertura del diff corre sin umbral por defecto y que el workflow de PR no define un gate porcentual; los umbrales solo se aplican cuando se pasan explícitamente.
- **AC-011 (REQ-011):** Pruebas del mapa affected verifican que CI/release y backend no relacionado no activan gates funcionales globales, que cada grupo especializado ejecuta sus gates y que runtime compartido/schedule retienen escalación completa.
- **AC-012 (REQ-012):** `scripts/tests/security-env-check.test.mjs` pasa incluso cuando un secreto hexadecimal aleatorio contiene `1234`; el proceso de selección vuelve a sortear antes de invocar el validador.
- **AC-013 (REQ-013):** `scripts/tests/ci-workflow-contract.test.mjs` verifica que el caso exacto se omite solo fuera de Windows y que `.github/workflows/ci-installer-windows.yml` ejecuta `npm run test:installer-hub:contract` en `windows-latest`; en Windows los asserts del snapshot permanecen activos.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Permisos mínimos de los workflows de validación | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-002 | Publicaciones serializadas sin cancelación | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-003 | Tag Docker alineada con versión declarada | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-004 | Separar build de instalador y publicación privilegiada | `scripts/tests/installer-hub-contract.test.mjs` | Implementado |
| REQ-005 | Rechazar tags no canónicas de forma consistente | `scripts/tests/installer-hub-contract.test.mjs` | Implementado |
| REQ-006 | Activar publicación beta automática después de CI verde en main | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-007 | Ejecutar pruebas afectadas por módulo y dejar cobertura global para corridas completas | `scripts/tests/ci-workflow-contract.test.mjs`; `scripts/tests/backend-test-batches.test.mjs` | Implementado |
| REQ-008 | E2E única en draft y verificación pública ligera de identidad/digest/disponibilidad con rollback | `scripts/tests/ci-workflow-contract.test.mjs`; `scripts/tests/installer-upgrade-e2e-contract.test.mjs` | Aprobado |
| REQ-009 | Copiar configuración Prisma antes del build Docker backend | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-010 | Cobertura diagnóstica sin umbral universal; umbral únicamente explícito | `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-011 | Ejecutar gates extendidos solo para módulos afectados y mantener full-core en runtime compartido | `scripts/tests/affected-ci-resolver.test.mjs`; `scripts/tests/ci-workflow-contract.test.mjs` | Implementado |
| REQ-012 | Evitar falsos fallos aleatorios al generar JWT de prueba de producción | `scripts/tests/security-env-check.test.mjs` | Validado en CI Checks run `39675447515` |
| REQ-013 | Validar el snapshot PowerShell en memoria en Windows y omitir solo ese caso en Linux | `scripts/tests/installer-hub-contract.test.mjs`; `scripts/tests/ci-workflow-contract.test.mjs` | Implementado; tests focales locales aprobados; CI del SHA actualizado pendiente |

---
id: SPEC-162
titulo: Aislamiento de entorno para gates de rendimiento locales
version: 1.0.0
fecha: 2026-11-30
autor: Codex
modulo: devops
estado: approved
---

## Contexto

La instalación docente activa carga `JWT_SECRETO` desde su configuración local mediante el launcher productivo. Los procesos `perf:collect` y `perf:collect:business` son procesos nuevos del checkout y no deben leer ni copiar esa configuración. Hoy `perf:collect` importa el backend antes de declarar un entorno de prueba, por lo que la configuración productiva por defecto detiene el gate si el shell no exporta el secreto. El benchmark de negocio también fija un JWT sintético en código.

El gate mide aplicaciones locales con Supertest y datos efímeros. Debe declarar ese entorno antes de importar la aplicación, aislar bases de datos, y conservar intacta la exigencia de `JWT_SECRETO` en producción.

## Requisitos Funcionales

- REQ-001: Los collectors de rendimiento fuerzan `NODE_ENV=test` y el flavor de prueba antes de cargar módulos de backend o portal.
- REQ-002: Los collectors eliminan del proceso de prueba credenciales JWT/OMR/Classroom/portal y URLs de bases de datos heredadas; conservan variables de medición y rutas de reporte.
- REQ-003: `perf:collect` usa rutas de base de datos efímeras; no se conecta a la base de datos de la instalación ni al `.env` productivo.
- REQ-004: `perf:collect:business` mantiene su SQLite temporal, usa solo la configuración de prueba disponible en el código y no inyecta un JWT estático. Crea el esquema con `prisma migrate diff --from-empty` y lo aplica una sola vez a la DB recién creada; no ejecuta `db push` ni `--accept-data-loss`.
- REQ-005: La configuración productiva continúa fallando de forma explícita si `JWT_SECRETO` no está definido; no se debilita el control ni se copia el secreto local.
- REQ-006: El comando focal `test:perf:contract` ejecuta las pruebas de aislamiento, contrato del collector y perfil business.

## Criterios de Aceptación

1. Una prueba con `NODE_ENV=production` y marcadores sintéticos de JWT/DB heredados confirma que el helper cambia a `test`, elimina esos valores y conserva `PERF_ITERATIONS`.
2. `scripts/tests/perf-contract.test.mjs` completa `perf:collect` aunque el proceso padre tenga entorno productivo simulado y no reporta dependencia de JWT productivo.
3. El collector business inicializa la configuración de prueba antes de importar la app, mantiene SQLite en carpeta temporal, genera DDL desde schema vacío y no contiene asignaciones de JWT estático ni comandos de migración destructivos.
4. `npm run perf:check` verifica los 4 budgets sin usar el `.env` instalado.
5. `npm run perf:check:business` verifica los 6 budgets de rutas autenticadas Docente con DB temporal y sin JWT productivo.
6. La regla productiva de `configuracion.ts` permanece sin cambios.
7. No se incrementa la versión del producto por este ajuste de tooling; la corrección se agrupa en la candidata vigente.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Aislar modo productivo heredado, credenciales y URLs de DB; conservar configuración del benchmark | `scripts/tests/perf-test-env.test.ts` | Completado local: 1/1 |
| REQ-001, REQ-003, REQ-005 | Ejecutar collector de endpoints no autenticados con entorno productivo simulado sin cargar secretos ni DB instalada | `scripts/tests/perf-contract.test.mjs` | Completado local: 1/1 |
| REQ-002, REQ-004 | Verificar orden de aislamiento, SQLite temporal y ausencia de JWT fijo en benchmark business | `scripts/tests/perf-business-config.contract.test.mjs` | Completado local: 1/1 |

---
id: SPEC-155
titulo: Paralelismo acotado para pruebas CI del frontend
version: 1.0.0
fecha: 2026-11-29
autor: Codex
modulo: frontend_ci
estado: approved
---

## Contexto

El comando CI del frontend podía iniciar workers para los 111 archivos de prueba
en paralelo. Bajo carga, una prueba de interfaz expiró al esperar un control que
sí aparece cuando el archivo se ejecuta aislado. Acotar workers reduce presión
de CPU/memoria y hace más estables los tiempos de espera.

## Requisitos Funcionales

- **REQ-001:** `test:frontend:ci` limita Vitest a cuatro workers manteniendo el
  pool de procesos y las mismas pruebas.
- **REQ-002:** El límite no omite, marca como opcionales ni reduce el tiempo de
  espera de ninguna prueba.

## Criterios de Aceptación

- `npm run test:frontend:ci` ejecuta todos los archivos y casos, incluyendo
  `appDocente.test.tsx`, con el límite documentado.
- El resultado reporta cero pruebas fallidas y conserva la ejecución en procesos
  separados.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Runner frontend completo con workers limitados | `npm run test:frontend:ci`; `apps/frontend/tests/appDocente.test.tsx` | 111 archivos y 963 tests aprobados con `--maxWorkers=4` |

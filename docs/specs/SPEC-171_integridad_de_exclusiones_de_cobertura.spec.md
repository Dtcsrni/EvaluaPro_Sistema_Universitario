---
id: SPEC-171
titulo: Integridad de exclusiones de cobertura y deuda TDD
version: 1.0.0
fecha: 2026-12-02
autor: Codex
modulo: testing_tdd
estado: approved
---

## Contexto

El gate de deuda de cobertura solo comprueba que cada entrada existente apunte
a un archivo y contenga un patrón. Acepta cualquier estado distinto de
`temporary`, permite rutas fuera del repositorio y no compara las exclusiones
registradas con las activas en Vitest. Además, el frontend excluye
`src/index.css`, que no existe. Esto permite que una exclusión nueva o una
entrada inválida pase inadvertida y hace que el nombre del gate TDD prometa más
de lo que valida.

El gate debe validar el registro de excepciones, su correspondencia exacta con
las configuraciones Vitest y las rutas bajo el repositorio. Las exclusiones
estructurales generales de `dist`, `node_modules`, pruebas y declaraciones de
tipos se documentan como base del runner; las exclusiones de código específicas
de módulo requieren una justificación, owner y prueba de contrato. El gate no
afirma comprobar retrospectivamente el orden Rojo-Verde.

## Requisitos Funcionales

- **REQ-001:** Las entradas de deuda admiten solo los estados `temporary` y
  `resolved`; las temporales requieren una fecha ISO válida y no vencida, y las
  resueltas requieren motivo de resolución.
- **REQ-002:** El verificador rechaza IDs duplicados, campos incompletos,
  patrones ausentes, fechas inválidas y rutas que escapen del repositorio.
- **REQ-003:** Toda exclusión de código activa en una configuración Vitest debe
  tener un registro exacto por archivo de configuración y patrón, con owner,
  justificación y una prueba existente. También se rechazan registros activos
  obsoletos o duplicados.
- **REQ-004:** Las exclusiones generales del runner permanecen identificadas y
  exentas del registro por módulo; una nueva exclusión de código no se trata
  como exclusión base.
- **REQ-005:** El gate TDD ejecuta primero sus pruebas de contrato y luego
  valida el registro real; CI Checks lo corre en cada evento y la política deja
  claro que no prueba por sí solo el orden Rojo-Verde.

## Criterios de Aceptación

1. Pruebas locales reproducen y rechazan estado desconocido, exclusión activa
   sin registro, registro obsoleto y ruta fuera del repositorio.
2. Un fixture válido con exclusión registrada y exclusiones base pasa; una deuda
   `resolved` con fecha antigua sigue siendo válida.
3. El frontend deja de excluir `src/index.css` porque el archivo no existe.
4. El registro actual documenta las exclusiones activas `src/main.tsx` y
   `**/generado/**` con sus pruebas de contrato existentes.
5. `npm run test:coverage:exclusions:debt`, `npm run test:tdd:enforcement:ci`,
   `npm run pipeline:contract:check` y `npm run sdd:audit` pasan localmente.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-002 | Estados permitidos, fecha ISO, duplicados y confinamiento de rutas | `scripts/tests/coverage-exclusions-debt.test.mjs` | Verde local; CI del SHA nuevo pendiente |
| REQ-003, REQ-004 | Correspondencia de exclusiones activas, stale entries y exclusiones base | `scripts/tests/coverage-exclusions-debt.test.mjs` | Verde local; CI del SHA nuevo pendiente |
| REQ-005 | CI y el gate local ejecutan el contrato sin instalar dependencias ni usar suites grandes | `scripts/tests/ci-workflow-contract.test.mjs`; `scripts/tests/coverage-exclusions-debt.test.mjs` | Verde local; CI del SHA nuevo pendiente |

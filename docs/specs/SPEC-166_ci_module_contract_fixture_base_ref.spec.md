---
id: SPEC-166
titulo: Aislar fixtures de contratos modulares del ref base de CI
version: 1.0.0
fecha: 2026-12-01
autor: Codex
modulo: devops
estado: approved
---

## Contexto

En GitHub Actions para pull requests se define `GITHUB_BASE_REF=main`. Las pruebas de `module-contract-check.test.mjs` crean repositorios fixture en directorios temporales; el helper de prueba hereda accidentalmente esa variable y solicita leer `origin/main` o `main` desde una carpeta que no es un checkout Git. Tres pruebas de arquitectura fallan aunque la validación del contrato real ya se ejecutó desde la raíz del repositorio.

La comparación de append-only del registro real contra la rama base es un control obligatorio y debe seguir activa en CI. Solo las pruebas unitarias que consumen fixtures aislados deben omitir esa comparación ambiental.

## Requisitos Funcionales

- **REQ-001:** Las pruebas con fixtures temporales no heredan `GITHUB_BASE_REF`; sus resultados deben ser deterministas dentro y fuera de CI.
- **REQ-002:** La comprobación del registro real conserva la comparación append-only con el ref base cuando `GITHUB_BASE_REF` está definido.
- **REQ-003:** Una regresión reproduce el entorno de PR (`GITHUB_BASE_REF=main`) y comprueba tanto el aislamiento de fixtures como la ejecución del contrato real contra la base.
- **REQ-004:** No se omiten módulos, pruebas, reglas de arquitectura, validaciones de append-only ni gates para corregir el fallo.

## Criterios de Aceptación

1. Antes del arreglo, ejecutar `scripts/tests/module-contract-check.test.mjs` con `GITHUB_BASE_REF=main` reproduce el fallo `registry.base` en los fixtures temporales.
2. Después del arreglo, el mismo comando pasa sin errores de `registry.base` para fixtures.
3. En el checkout CI, `GITHUB_BASE_REF=main npm run qa:module-contracts:check` sigue ejecutando y pasa la comparación append-only del registro real.
4. `npm run test:module-contracts` y `npm run qa:clean-architecture:strict` pasan sin reducir cobertura funcional del contrato.

## Matriz de Trazabilidad

| ID Requisito | Descripción del Caso | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001, REQ-003 | Fixture aislado cuando `GITHUB_BASE_REF=main` viene heredado de Actions | `scripts/tests/module-contract-check.test.mjs` | Rojo reproducido y Verde local: 31/31 con variable heredada |
| REQ-002 | La raíz del checkout aún compara el manifiesto con la rama base | `scripts/tests/module-contract-check.test.mjs`; `scripts/module-contract-check.mjs` | Verde local: 21 módulos, 41 dependencias, 82 modelos; CI del nuevo SHA pendiente |
| REQ-004 | Los mismos contratos y gates estrictos permanecen obligatorios | `scripts/tests/module-contract-check.test.mjs`; `scripts/clean-architecture-check.mjs` | Verde local en modo estricto; CI del nuevo SHA pendiente |

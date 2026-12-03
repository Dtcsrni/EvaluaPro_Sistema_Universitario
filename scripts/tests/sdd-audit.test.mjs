/**
 * sdd-audit.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { validateSpecContent } from '../sdd-audit.mjs';

test('políticas SDD y TDD incluyen impacto y regresiones al modificar lo existente', () => {
  const sdd = fs.readFileSync('docs/POLITICA_SDD.md', 'utf8');
  const tdd = fs.readFileSync('docs/POLITICA_TDD.md', 'utf8');
  assert.match(sdd, /consumidores y contratos afectados/);
  assert.match(sdd, /datos históricos/);
  assert.match(tdd, /localizar sus llamadas directas, rutas/);
  assert.match(tdd, /regresiones/);
  assert.match(tdd, /validaciones reales pendientes/);
});

test('modo estricto exige una prueba y encabezados reales', () => {
  const content = `---\nid: SPEC-157\ntitulo: Prueba\nversion: 1.0.0\nfecha: 2026-11-30\nautor: Test\nmodulo: test\nestado: approved\n---\n## Contexto\nTexto que cita ## Requisitos Funcionales\n## Criterios de Aceptación\n## Matriz de Trazabilidad\n| REQ-001 | Caso | pendiente | Pendiente |`;
  const result = validateSpecContent('test.spec.md', content, { strict: true });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes('Requisitos Funcionales')));
  assert.ok(result.errors.some((error) => error.includes('al menos un archivo de prueba')));
});

test('modo estricto rechaza rutas fuera del repositorio aunque existan', () => {
  const content = `---\nid: SPEC-157\ntitulo: Prueba\nversion: 1.0.0\nfecha: 2026-11-30\nautor: Test\nmodulo: test\nestado: approved\n---\n## Contexto\n## Requisitos Funcionales\n## Criterios de Aceptación\n## Matriz de Trazabilidad\n| REQ-001 | Caso | ../externo.test.js | Pendiente |`;
  assert.ok(validateSpecContent('test.spec.md', content, { strict: true }).errors.some((error) => error.includes('fuera del repositorio')));
});

test('modo estricto identifica pruebas en matrices históricas de dos columnas', () => {
  const content = `---\nid: SPEC-157\ntitulo: Prueba\nversion: 1.0.0\nfecha: 2026-11-30\nautor: Test\nmodulo: test\nestado: approved\n---\n## Contexto y evidencia\n## Requisitos Funcionales\n## Criterios de Aceptación\n## Matriz de Trazabilidad\n| REQ-001 | \`scripts/tests/sdd-audit.test.mjs\` |`;
  assert.equal(validateSpecContent('test.spec.md', content, { strict: true }).ok, true);
});

test('el modo estricto es el predeterminado y el permisivo requiere opt-in', () => {
  const content = `---\nid: SPEC-170\ntitulo: Prueba\nversion: 1.0.0\nfecha: 2026-12-02\nautor: Test\nmodulo: test\nestado: approved\n---\n## Contexto\n\n## Requisitos Funcionales\n\n## Criterios de Aceptación\n\n## Matriz de Trazabilidad\n| REQ-001 | Caso | Pendiente | Pendiente |`;
  const strictByDefault = validateSpecContent('test.spec.md', content);
  const legacyExplicit = validateSpecContent('test.spec.md', content, { strict: false });

  assert.equal(strictByDefault.ok, false);
  assert.ok(strictByDefault.errors.some((error) => error.includes('al menos un archivo de prueba')));
  assert.equal(legacyExplicit.ok, true);
});

test('validateSpecContent - spec válida con frontmatter y secciones correctas', () => {
  const content = `---
id: SPEC-101
titulo: Spec de Prueba
version: 1.0.0
fecha: 2026-06-23
autor: Test Runner
modulo: devops
estado: draft
---

# SPEC-101: Spec de Prueba

## Contexto
Detalle del contexto.

## Requisitos Funcionales
- REQ-001: Hacer algo.

## Criterios de Aceptación
- AC-001: Probar algo.

## Matriz de Trazabilidad

| ID | Desc | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Caso | scripts/tests/sdd-audit.test.mjs | Completado |
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.errors.length, 0);
  assert.strictEqual(result.metadata.id, 'SPEC-101');
  assert.strictEqual(result.metadata.estado, 'draft');
  assert.deepStrictEqual(result.testPaths, ['scripts/tests/sdd-audit.test.mjs']);
});

test('validateSpecContent - falla cuando falta YAML frontmatter', () => {
  const content = `
# SPEC-101: Spec de Prueba

## Contexto
Detalle.
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('YAML Frontmatter ausente')));
});

test('validateSpecContent - falla cuando faltan campos requeridos en frontmatter', () => {
  const content = `---
id: SPEC-101
version: 1.0.0
estado: draft
---

# SPEC-101: Spec de Prueba
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('titulo')));
  assert.ok(result.errors.some((err) => err.includes('fecha')));
  assert.ok(result.errors.some((err) => err.includes('autor')));
  assert.ok(result.errors.some((err) => err.includes('modulo')));
});

test('validateSpecContent - falla cuando el estado es inválido', () => {
  const content = `---
id: SPEC-101
titulo: Spec
version: 1.0.0
fecha: 2026-06-23
autor: Test Runner
modulo: devops
estado: invalid-status
---
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('Estado inválido')));
});

test('validateSpecContent - falla cuando faltan secciones obligatorias', () => {
  const content = `---
id: SPEC-101
titulo: Spec de Prueba
version: 1.0.0
fecha: 2026-06-23
autor: Test Runner
modulo: devops
estado: draft
---

# SPEC-101: Spec de Prueba

## Contexto
Detalle del contexto.
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('Requisitos Funcionales')));
  assert.ok(result.errors.some((err) => err.includes('Criterios de Aceptación')));
  assert.ok(result.errors.some((err) => err.includes('Matriz de Trazabilidad')));
});

test('validateSpecContent - falla cuando un archivo de test en la matriz no existe', () => {
  const content = `---
id: SPEC-101
titulo: Spec de Prueba
version: 1.0.0
fecha: 2026-06-23
autor: Test Runner
modulo: devops
estado: draft
---

# SPEC-101: Spec de Prueba

## Contexto
Detalle.

## Requisitos Funcionales
- REQ-001

## Criterios de Aceptación
- AC-001

## Matriz de Trazabilidad

| ID | Desc | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Caso | apps/backend/tests/nonexistent.test.ts | Completado |
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('no existe: "apps/backend/tests/nonexistent.test.ts"')));
});

test('validateSpecContent - resuelve varios tests declarados con coma o punto y coma', () => {
  const first = 'scripts/tests/sdd-audit.test.mjs';
  const second = 'scripts/tests/release-stable-promotion.test.mjs';
  const content = `---
id: SPEC-102
titulo: Spec con varias pruebas
version: 1.0.0
fecha: 2026-09-25
autor: Test Runner
modulo: devops
estado: approved
---

## Contexto
Detalle.

## Requisitos Funcionales
- REQ-001

## Criterios de Aceptación
- AC-001

## Matriz de Trazabilidad

| ID | Desc | Archivo de Test Vinculado | Estado |
| --- | --- | --- | --- |
| REQ-001 | Coma | \`${first}\`, \`${second}\` | Completado |
| REQ-002 | Punto y coma | \`${first}\`; \`${second}\` | Completado |
`;

  const result = validateSpecContent('test.spec.md', content);
  assert.equal(result.ok, true);
  assert.deepStrictEqual(result.testPaths, [first, second]);
});

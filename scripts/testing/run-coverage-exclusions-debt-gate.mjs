#!/usr/bin/env node
/**
 * run-coverage-exclusions-debt-gate
 *
 * Responsabilidad: ejecutar secuencialmente el contrato del verificador y el registro real.
 * Límites: solo usa Node.js; no instala dependencias ni ejecuta suites funcionales.
 */
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const steps = [
  ['Pruebas del contrato de exclusiones', 'scripts/tests/coverage-exclusions-debt.test.mjs'],
  ['Validación del registro vigente', 'scripts/testing/check-coverage-exclusions-debt.mjs']
];

for (const [label, relativePath] of steps) {
  console.log(`[tdd-gate] ${label}`);
  const result = spawnSync(process.execPath, [path.join(rootDir, relativePath)], {
    cwd: rootDir,
    stdio: 'inherit'
  });

  if (result.error) {
    console.error(`[tdd-gate] No se pudo ejecutar ${relativePath}: ${result.error.message}`);
    process.exitCode = 1;
    break;
  }
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    break;
  }
}

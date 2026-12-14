/**
 * vitest.config
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
// Configuracion Vitest del backend.
import { defaultTestExcludes } from '../../scripts/testing/run-backend-test-batches.mjs';
import { configDefaults, defineConfig } from 'vitest/config';
import { baseVitestConfig } from '../../vitest.base';
import { getVitestFsModuleCachePath } from '../../scripts/testing/vitest-cache-path.mjs';

export default defineConfig({
  test: {
    ...baseVitestConfig,
    fsModuleCachePath: getVitestFsModuleCachePath(import.meta.url),
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Los runners de CI y cobertura ya seleccionan sus propios módulos.
    ...(process.env.npm_lifecycle_event === 'test'
      ? { exclude: [...configDefaults.exclude, ...defaultTestExcludes()] }
      : {}),
    setupFiles: ['tests/setup.ts'],
    pool: 'forks',
    forks: {
      execArgv: ['--max-old-space-size=2048']
    },
    fileParallelism: false,
    maxWorkers: 1,
    minWorkers: 1,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    coverage: {
      ...baseVitestConfig.coverage,
      thresholds: {
        lines: 55,
        functions: 55,
        branches: 54,
        statements: 55
      }
    }
  }
});

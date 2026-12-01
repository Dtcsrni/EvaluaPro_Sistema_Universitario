import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('perf business carga explícitamente la configuración Prisma del backend', () => {
  const collector = fs.readFileSync(path.join(root, 'scripts', 'perf-collect-business.ts'), 'utf8');
  const prismaConfig = fs.readFileSync(path.join(root, 'apps', 'backend', 'prisma.config.mjs'), 'utf8');

  assert.match(collector, /prisma\.config\.mjs/);
  assert.match(collector, /'migrate',[\s\S]*'diff',[\s\S]*'--from-empty',[\s\S]*'--to-schema'/);
  assert.match(collector, /new DatabaseSync\(dbPath\)/);
  assert.match(collector, /database\.exec\(schemaSql\)/);
  assert.doesNotMatch(collector, /db push|--accept-data-loss/);
  assert.match(collector, /mkdtemp\(path\.join\(os\.tmpdir\(\), 'evaluapro-perf-business-'\)\)/);
  assert.match(collector, /fs\.rm\(dataDir, \{ recursive: true, force: true \}\)/);
  assert.doesNotMatch(collector, /fs\.unlink\(dbPath\)/);
  assert.match(collector, /prepararEntornoPerfAislado\(process\.env\)/);
  assert.ok(collector.indexOf('prepararEntornoPerfAislado(process.env)') < collector.indexOf("await import('../apps/backend/src/app')"));
  assert.doesNotMatch(collector, /process\.env\.JWT_SECRETO\s*=/);
  assert.doesNotMatch(collector, /perf_business_jwt_secret_2026/);
  assert.match(prismaConfig, /datasource:\s*\{\s*url:\s*process\.env\.DATABASE_URL/);
});

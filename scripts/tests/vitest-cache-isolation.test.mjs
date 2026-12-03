import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const workspaceNames = ['backend', 'frontend', 'portal_alumno_cloud'];

test('cada workspace Vitest conserva su caché filesystem dentro de su paquete', async () => {
  const helper = await import('../testing/vitest-cache-path.mjs');
  const cachePaths = [];
  const gitignore = await readFile(path.join(root, '.gitignore'), 'utf8');

  assert.match(gitignore, /^apps\/\*\*\/\.vitest-cache\/$/mu,
    'las cachés locales Vitest deben excluirse del control de versiones');

  for (const workspaceName of workspaceNames) {
    const workspaceRoot = path.join(root, 'apps', workspaceName);
    const configPath = path.join(workspaceRoot, 'vitest.config.ts');
    const config = await readFile(configPath, 'utf8');

    assert.match(config, /fsModuleCachePath\s*:/, `${workspaceName} debe aislar la caché Vitest`);
    assert.match(
      config,
      /getVitestFsModuleCachePath\(import\.meta\.url\)/,
      `${workspaceName} debe derivar la ruta desde su propia configuración`
    );

    const cachePath = helper.getVitestFsModuleCachePath(pathToFileURL(configPath).href);
    assert.equal(cachePath, path.join(workspaceRoot, '.vitest-cache'));
    assert.equal(cachePath.startsWith(path.join(workspaceRoot, 'node_modules') + path.sep), false,
      'la caché debe quedar fuera del junction compartido node_modules');
    assert.ok(cachePath.startsWith(`${workspaceRoot}${path.sep}`));
    cachePaths.push(cachePath);
  }

  assert.equal(new Set(cachePaths).size, workspaceNames.length, 'cada workspace requiere una caché distinta');
});

test('el mapa de pruebas afectadas ejecuta el contrato al tocar Vitest o su helper', async () => {
  const map = JSON.parse(await readFile(path.join(root, 'ci/affected-test-map.json'), 'utf8'));
  const tooling = map.groups.ci_tooling;

  assert.ok(tooling.paths.includes('apps/**/vitest.config.ts'));
  assert.ok(tooling.paths.includes('vitest.base.ts'));
  assert.ok(tooling.paths.includes('scripts/tests/vitest-cache-isolation.test.mjs'));
  assert.ok(tooling.commands.includes('npm run test:vitest:cache-isolation'));
});

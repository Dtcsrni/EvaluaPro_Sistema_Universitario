import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizarIntervalosRefrescoDashboard } from '../dashboard-refresh-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('usa una cadencia limitada y corrige configuraciones antiguas del dashboard', () => {
  assert.deepEqual(normalizarIntervalosRefrescoDashboard({
    refreshForegroundMs: 3000,
    refreshBackgroundMs: 20000
  }), {
    refreshForegroundMs: 30000,
    refreshBackgroundMs: 60000
  });
});

test('acepta intervalos más lentos dentro de límites y corrige entradas inválidas', () => {
  assert.deepEqual(normalizarIntervalosRefrescoDashboard({
    refreshForegroundMs: 45000,
    refreshBackgroundMs: 180000
  }), {
    refreshForegroundMs: 45000,
    refreshBackgroundMs: 180000
  });
  assert.deepEqual(normalizarIntervalosRefrescoDashboard({
    refreshForegroundMs: 1000,
    refreshBackgroundMs: 20
  }), {
    refreshForegroundMs: 30000,
    refreshBackgroundMs: 60000
  });
});

test('launcher aplica la política compartida al cargar y guardar configuración', () => {
  const launcher = fs.readFileSync(path.join(root, 'scripts', 'launcher-dashboard.mjs'), 'utf8');
  assert.match(launcher, /normalizarIntervalosRefrescoDashboard\(source\)/);
  assert.match(launcher, /\.\/dashboard-refresh-policy\.mjs/);
});

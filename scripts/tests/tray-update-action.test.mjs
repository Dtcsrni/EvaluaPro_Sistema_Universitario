/**
 * tray-update-action.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('tray incluye acción de buscar actualizaciones', () => {
  const trayPath = path.join(process.cwd(), 'scripts', 'launcher-tray.ps1');
  const content = fs.readFileSync(trayPath, 'utf8');
  assert.match(content, /Buscar actualizaciones/);
  assert.match(content, /\/api\/update\/check/);
});

test('EnsureOnly conserva la bandeja existente sin abrir el panel por segunda vez', () => {
  const content = fs.readFileSync(path.join(process.cwd(), 'scripts', 'launcher-tray.ps1'), 'utf8');
  assert.match(content, /\[switch\]\$EnsureOnly/);
  assert.match(content, /if \(-not \$createdNew\) \{\s*if \(\$EnsureOnly\) \{\s*Log\([^\n]+\)\s*return\s*\}/);
  assert.match(content, /NotifyIcon visible PID=\$PID/);
});

/**
 * classroom-doctor.test
 *
 * Responsabilidad: Contrato del doctor no sensible de Classroom.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { evaluateClassroomConfig, isDpapiCurrentUserSupported, loadEnvForDoctor } from '../classroom-doctor.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const oauthSetupScript = path.join(repositoryRoot, 'scripts', 'configurar-oauth-classroom.ps1');

function encontrarPowerShell() {
  const candidatos = process.platform === 'win32' ? ['powershell.exe', 'pwsh.exe'] : ['pwsh'];
  for (const candidato of candidatos) {
    const resultado = spawnSync(candidato, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', 'exit 0'], {
      encoding: 'utf8',
      timeout: 10_000,
      windowsHide: true
    });
    if (!resultado.error && resultado.status === 0) return candidato;
  }
  return undefined;
}

function ejecutarConfiguracionOauth(shell, envPath, secreto) {
  const args = [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
    '-File', oauthSetupScript,
    '-GoogleOauthClientId', 'test-login-client-id',
    '-GoogleClassroomClientId', 'test-classroom-desktop-client-id',
    '-EnvPath', envPath
  ];
  if (secreto !== undefined) args.push('-GoogleClassroomClientSecret', secreto);
  return spawnSync(shell, args, { cwd: repositoryRoot, encoding: 'utf8', timeout: 15_000, windowsHide: true });
}

function validEnv() {
  return {
    CLASSROOM_ENABLED: '1',
    GOOGLE_CLASSROOM_CLIENT_SECRET: 'test-only-client-secret'
  };
}

test('classroom doctor pasa con OAuth Desktop si hay un secreto opcional configurado', () => {
  const result = evaluateClassroomConfig(validEnv());
  assert.equal(result.ok, true);
  assert.equal(result.checks.every((check) => check.ok), true);
});

test('classroom doctor no bloquea OAuth Desktop cuando el secreto opcional no está configurado', () => {
  const env = { CLASSROOM_ENABLED: '1' };
  const result = evaluateClassroomConfig(env);
  const secretCheck = result.checks.find((check) => check.id === 'GOOGLE_CLASSROOM_CLIENT_SECRET');

  assert.equal(result.ok, true);
  assert.deepEqual(secretCheck, {
    id: 'GOOGLE_CLASSROOM_CLIENT_SECRET',
    ok: true,
    detail: 'opcional-desktop-no-configurado'
  });
});

test('el configurador Desktop permite omitir el secreto y conserva el valor solo si ya existía', () => {
  const source = fs.readFileSync(oauthSetupScript, 'utf8');
  assert.match(source, /\[AllowEmptyString\(\)\]\s*\[string\]\$GoogleClassroomClientSecret\s*=\s*''/);
  assert.match(source, /\$PSBoundParameters\.ContainsKey\('GoogleClassroomClientSecret'\)/);

  const shell = encontrarPowerShell();
  if (!shell) return;

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-classroom-config-'));
  try {
    const secretPath = path.join(tempRoot, 'existing-secret.env');
    const existingSecret = 'fixture-only-classroom-secret';
    fs.writeFileSync(secretPath, `GOOGLE_CLASSROOM_CLIENT_SECRET=${existingSecret}\n`, 'utf8');
    const preserveResult = ejecutarConfiguracionOauth(shell, secretPath);
    assert.equal(preserveResult.status, 0, `${preserveResult.stderr}\n${preserveResult.stdout}`);
    const preservedEnv = fs.readFileSync(secretPath, 'utf8').replace(/^\uFEFF/, '');
    assert.match(preservedEnv, new RegExp(`^GOOGLE_CLASSROOM_CLIENT_SECRET=${existingSecret}$`, 'm'));
    assert.equal(`${preserveResult.stdout}\n${preserveResult.stderr}`.includes(existingSecret), false);

    const cleanPath = path.join(tempRoot, 'no-secret.env');
    fs.writeFileSync(cleanPath, 'CLASSROOM_ENABLED=1\n', 'utf8');
    const cleanResult = ejecutarConfiguracionOauth(shell, cleanPath);
    assert.equal(cleanResult.status, 0, `${cleanResult.stderr}\n${cleanResult.stdout}`);
    const cleanEnv = fs.readFileSync(cleanPath, 'utf8').replace(/^\uFEFF/, '');
    assert.doesNotMatch(cleanEnv, /^GOOGLE_CLASSROOM_CLIENT_SECRET=/m);

    const clearResult = ejecutarConfiguracionOauth(shell, secretPath, '');
    assert.equal(clearResult.status, 0, `${clearResult.stderr}\n${clearResult.stdout}`);
    const clearedEnv = fs.readFileSync(secretPath, 'utf8').replace(/^\uFEFF/, '');
    assert.match(clearedEnv, /^GOOGLE_CLASSROOM_CLIENT_SECRET=$/m);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('classroom doctor falla si DPAPI CurrentUser no está disponible', () => {
  const result = evaluateClassroomConfig({ CLASSROOM_ENABLED: '1' }, { dpapiSupported: false });
  assert.equal(result.ok, false);
  assert.equal(result.checks.some((check) => check.id === 'DPAPI_CURRENT_USER' && check.ok === false), true);
  assert.equal(result.checks.some((check) => check.id === 'GOOGLE_CLASSROOM_CLIENT_SECRET' && check.ok), true);
});

test('classroom doctor resuelve DPAPI desde el paquete backend instalado', () => {
  assert.equal(isDpapiCurrentUserSupported(), process.platform === 'win32');
});

test('classroom doctor no expone valores sensibles en detalles', () => {
  const env = { ...validEnv(), GOOGLE_CLASSROOM_CLIENT_SECRET: 'client-secret', CLASSROOM_TOKEN_CIPHER_KEY: crypto.randomBytes(32).toString('base64') };
  const result = evaluateClassroomConfig(env);
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes(env.GOOGLE_CLASSROOM_CLIENT_SECRET), false);
  assert.equal(serialized.includes(env.CLASSROOM_TOKEN_CIPHER_KEY), false);
  assert.equal(serialized.includes(env.GOOGLE_CLASSROOM_CLIENT_SECRET), false);
});

test('classroom doctor rechaza llave heredada invalida si se conserva para migración', () => {
  const env = { ...validEnv(), CLASSROOM_TOKEN_CIPHER_KEY: Buffer.from('short').toString('base64') };
  const result = evaluateClassroomConfig(env);
  assert.equal(result.ok, false);
  assert.equal(result.checks.some((check) => check.id === 'CLASSROOM_TOKEN_CIPHER_KEY_FORMAT' && check.ok === false), true);
});

test('classroom doctor con ruta explicita no hereda secretos del proceso padre', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-classroom-doctor-'));
  const envPath = path.join(tempRoot, '.env');
  const previousSecret = process.env.GOOGLE_CLASSROOM_CLIENT_SECRET;
  process.env.GOOGLE_CLASSROOM_CLIENT_SECRET = 'ambient-secret-must-not-be-used';
  try {
    fs.writeFileSync(envPath, 'GOOGLE_CLASSROOM_CLIENT_ID=file-client\n', 'utf8');
    const loaded = loadEnvForDoctor(envPath);
    assert.equal(loaded.env.GOOGLE_CLASSROOM_CLIENT_ID, 'file-client');
    assert.equal(loaded.env.GOOGLE_CLASSROOM_CLIENT_SECRET, undefined);
  } finally {
    if (previousSecret === undefined) delete process.env.GOOGLE_CLASSROOM_CLIENT_SECRET;
    else process.env.GOOGLE_CLASSROOM_CLIENT_SECRET = previousSecret;
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

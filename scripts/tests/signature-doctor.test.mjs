import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluateSignatureReadiness, loadSignatureEnvironment } from '../signing/signature-doctor.mjs';

const sessionSecret = 'session-secret-DO-NOT-PRINT-00000000000000000000000000000000';
const omrSecret = 'omr-secret-DO-NOT-PRINT-00000000000000000000000000000000';
const licenseSecret = 'license-secret-DO-NOT-PRINT-00000000000000000000000000000000';

test('un perfil local acepta JWT y keyring OMR sin mostrar secretos', () => {
  const report = evaluateSignatureReadiness({
    NODE_ENV: 'production',
    JWT_SECRETO: sessionSecret,
    OMR_QR_HMAC_KEY_ID: 'qr-h1-v2',
    OMR_QR_HMAC_SECRETS_JSON: JSON.stringify({ 'QR-H1-V2': omrSecret })
  }, { profile: 'local' });

  assert.equal(report.ok, true);
  assert.equal(report.profile, 'local');
  assert.equal(report.checks.find((check) => check.id === 'session.jwt').status, 'ok');
  assert.equal(report.checks.find((check) => check.id === 'omr.qr-hmac').status, 'ok');
  assert.equal(report.checks.find((check) => check.id === 'license.jwt').status, 'not-applicable');
  const serialized = JSON.stringify(report);
  for (const secret of [sessionSecret, omrSecret, licenseSecret]) assert.equal(serialized.includes(secret), false);
});

test('el perfil local de producción falla si OMR depende del JWT de sesión', () => {
  const report = evaluateSignatureReadiness({ NODE_ENV: 'production', JWT_SECRETO: sessionSecret }, { profile: 'local' });
  assert.equal(report.ok, false);
  assert.equal(report.checks.find((check) => check.id === 'omr.qr-hmac').status, 'fail');
  assert.doesNotMatch(JSON.stringify(report), /DO-NOT-PRINT|session-secret/);
});

test('el keyring OMR malformado o contradictorio falla sin revelar secretos', () => {
  const malformed = evaluateSignatureReadiness({
    NODE_ENV: 'production', JWT_SECRETO: sessionSecret,
    OMR_QR_HMAC_KEY_ID: 'qr-v2', OMR_QR_HMAC_SECRETS_JSON: '{malformed'
  }, { profile: 'local' });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.checks.find((check) => check.id === 'omr.qr-hmac').status, 'fail');

  const contradictory = evaluateSignatureReadiness({
    NODE_ENV: 'production', JWT_SECRETO: sessionSecret,
    OMR_QR_HMAC_KEY_ID: 'qr-v2', OMR_QR_HMAC_SECRET: omrSecret,
    OMR_QR_HMAC_SECRETS_JSON: JSON.stringify({ 'QR-V2': 'another-secret' })
  }, { profile: 'local' });
  assert.equal(contradictory.ok, false);
  assert.doesNotMatch(JSON.stringify({ malformed, contradictory }), /DO-NOT-PRINT|another-secret/);
});

test('licencias RS256 requieren llave privada y llave pública para el keyId activo', () => {
  const incomplete = evaluateSignatureReadiness({
    NODE_ENV: 'production',
    LICENCIA_JWT_KID_ACTIVO: 'lic-v2',
    LICENCIA_JWT_LLAVE_PRIVADA_PEM: 'PRIVATE-KEY-SECRET'
  }, { profile: 'license' });
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.checks.find((check) => check.id === 'license.jwt').status, 'fail');
  assert.doesNotMatch(JSON.stringify(incomplete), /PRIVATE-KEY-SECRET/);

  const ready = evaluateSignatureReadiness({
    NODE_ENV: 'production',
    LICENCIA_JWT_KID_ACTIVO: 'lic-v2',
    LICENCIA_JWT_LLAVE_PRIVADA_PEM: 'PRIVATE-KEY-SECRET',
    LICENCIA_JWT_LLAVES_PUBLICAS_JSON: JSON.stringify({ 'lic-v2': 'PUBLIC-KEY' })
  }, { profile: 'license' });
  assert.equal(ready.ok, true);
  assert.match(ready.checks.find((check) => check.id === 'license.jwt').message, /RS256/);
});

test('licencias HS256 no reutilizan JWT de sesión en perfil de producción', () => {
  const report = evaluateSignatureReadiness({
    NODE_ENV: 'production',
    JWT_SECRETO: sessionSecret,
    LICENCIA_JWT_SECRETO: sessionSecret,
    LICENCIA_JWT_PERMITIR_LEGACY_HS256: 'true'
  }, { profile: 'license' });
  assert.equal(report.ok, false);
  assert.equal(report.checks.find((check) => check.id === 'license.jwt').status, 'fail');
  assert.doesNotMatch(JSON.stringify(report), /session-secret|DO-NOT-PRINT/);

  const independent = evaluateSignatureReadiness({
    NODE_ENV: 'production',
    JWT_SECRETO: sessionSecret,
    LICENCIA_JWT_SECRETO: licenseSecret,
    LICENCIA_JWT_PERMITIR_LEGACY_HS256: 'true'
  }, { profile: 'license' });
  assert.equal(independent.ok, true);
  assert.equal(independent.checks.find((check) => check.id === 'license.jwt').status, 'warn');
});

test('release Authenticode requiere certificado, firma local y ausencia de TSA', () => {
  const blocked = evaluateSignatureReadiness({
    EVALUAPRO_SIGN_CERT_BASE64: 'PFX-SECRET',
    EVALUAPRO_SIGN_CERT_PASSWORD: 'PASSWORD-SECRET',
    EVALUAPRO_SIGN_TIMESTAMP_URL: 'https://tsa.invalid'
  }, { profile: 'release' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.checks.find((check) => check.id === 'installer.authenticode').status, 'fail');
  assert.doesNotMatch(JSON.stringify(blocked), /PFX-SECRET|PASSWORD-SECRET/);

  const ready = evaluateSignatureReadiness({
    EVALUAPRO_SIGN_CERT_BASE64: 'PFX-SECRET',
    EVALUAPRO_SIGN_CERT_PASSWORD: 'PASSWORD-SECRET',
    EVALUAPRO_SIGN_LOCAL_ONLY: '1'
  }, { profile: 'release' });
  assert.equal(ready.ok, true);
  assert.equal(ready.checks.find((check) => check.id === 'installer.authenticode').status, 'ok');
  assert.match(ready.checks.find((check) => check.id === 'installer.authenticode').detail, /preparación/);
});

test('un .env explícito es fuente autoritativa y su lectura no lo modifica', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-signing-doctor-'));
  const envPath = path.join(dir, '.env');
  const content = `NODE_ENV=production\nJWT_SECRETO=${sessionSecret}\nOMR_QR_HMAC_KEY_ID=qr-v1\nOMR_QR_HMAC_SECRET=${omrSecret}\n`;
  try {
    fs.writeFileSync(envPath, content, 'utf8');
    const loaded = loadSignatureEnvironment({ envFile: envPath, env: { JWT_SECRETO: 'PARENT-SECRET' } });
    assert.equal(loaded.env.JWT_SECRETO, sessionSecret);
    assert.equal(loaded.source, '.env explícito');
    assert.equal(fs.readFileSync(envPath, 'utf8'), content);
    const report = evaluateSignatureReadiness(loaded.env, { profile: 'local' });
    assert.doesNotMatch(JSON.stringify(report), /DO-NOT-PRINT|PARENT-SECRET/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('perfiles desconocidos se rechazan sin interpolar argumentos en el error', () => {
  const error = assert.throws(() => evaluateSignatureReadiness({}, { profile: 'release-secret-value' }), /Perfil inválido/);
  assert.doesNotMatch(String(error), /release-secret-value/);
});

test('la salida real del CLI tampoco incluye valores del archivo de entorno', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-signing-cli-'));
  const envPath = path.join(dir, '.env');
  const scriptPath = path.resolve('scripts/signing/signature-doctor.mjs');
  try {
    fs.writeFileSync(envPath, `NODE_ENV=production\nJWT_SECRETO=${sessionSecret}\nOMR_QR_HMAC_KEY_ID=qr-v1\nOMR_QR_HMAC_SECRET=${omrSecret}\n`, 'utf8');
    const result = spawnSync(process.execPath, [scriptPath, '--profile=local', `--env-file=${envPath}`], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /session\.jwt/);
    assert.match(result.stdout, /omr\.qr-hmac/);
    assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /DO-NOT-PRINT|session-secret|omr-secret/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

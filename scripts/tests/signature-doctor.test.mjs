import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { evaluateSignatureReadiness, loadSignatureEnvironment } from '../signing/signature-doctor.mjs';

const sessionSecret = 'session-secret-DO-NOT-PRINT-00000000000000000000000000000000';
const omrSecret = 'omr-secret-DO-NOT-PRINT-00000000000000000000000000000000';
const licenseSecret = 'license-secret-DO-NOT-PRINT-00000000000000000000000000000000';
const allDomainIds = ['session.jwt', 'omr.qr-hmac', 'license.jwt', 'installer.authenticode'];

function allDomainEnv() {
  return {
    NODE_ENV: 'production',
    JWT_SECRETO: sessionSecret,
    OMR_QR_HMAC_KEY_ID: 'qr-h1-v2',
    OMR_QR_HMAC_SECRET: omrSecret,
    LICENCIA_JWT_KID_ACTIVO: 'license-v1',
    LICENCIA_JWT_LLAVE_PRIVADA_PEM: 'private-key-DO-NOT-PRINT',
    LICENCIA_JWT_LLAVE_PUBLICA_PEM: 'public-key-DO-NOT-PRINT',
    EVALUAPRO_SIGN_CERT_THUMBPRINT: 'thumbprint-DO-NOT-PRINT',
    EVALUAPRO_SIGN_LOCAL_ONLY: '1'
  };
}

test('el perfil all valida los cuatro dominios con un solo informe y no revela secretos', () => {
  const report = evaluateSignatureReadiness(allDomainEnv(), { profile: 'all' });

  assert.equal(report.ok, true);
  assert.deepEqual(report.checks.map((check) => check.id), allDomainIds);
  assert.deepEqual(report.checks.map((check) => check.status), ['ok', 'ok', 'ok', 'ok']);
  const serialized = JSON.stringify(report);
  for (const secret of [sessionSecret, omrSecret, licenseSecret, 'private-key-DO-NOT-PRINT', 'thumbprint-DO-NOT-PRINT']) {
    assert.equal(serialized.includes(secret), false);
  }
});

test('el perfil all falla si falta la configuración principal de cualquiera de los cuatro dominios', () => {
  const requiredVariables = [
    ['session.jwt', 'JWT_SECRETO'],
    ['omr.qr-hmac', 'OMR_QR_HMAC_SECRET'],
    ['license.jwt', 'LICENCIA_JWT_LLAVE_PRIVADA_PEM'],
    ['installer.authenticode', 'EVALUAPRO_SIGN_CERT_THUMBPRINT']
  ];

  for (const [domainId, variable] of requiredVariables) {
    const env = allDomainEnv();
    delete env[variable];
    const report = evaluateSignatureReadiness(env, { profile: 'all' });

    assert.equal(report.ok, false, `${domainId} debe ser requerido en all`);
    assert.equal(report.checks.find((check) => check.id === domainId).status, 'fail');
  }
});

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

test('el CLI all inspecciona los cuatro dominios sin revelar valores del archivo de entorno', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-signing-cli-'));
  const envPath = path.join(dir, '.env');
  const scriptPath = path.resolve('scripts/signing/signature-doctor.mjs');
  try {
    const envText = `${Object.entries(allDomainEnv()).map(([name, value]) => `${name}=${value}`).join('\n')}\n`;
    fs.writeFileSync(envPath, envText, 'utf8');
    const result = spawnSync(process.execPath, [scriptPath, '--profile=all', `--env-file=${envPath}`], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
    assert.deepEqual(report.checks.map((check) => check.id), allDomainIds);
    assert.deepEqual(report.checks.map((check) => check.status), ['ok', 'ok', 'ok', 'ok']);
    assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /DO-NOT-PRINT|session-secret|omr-secret/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

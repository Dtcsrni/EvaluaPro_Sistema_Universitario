#!/usr/bin/env node
/** Read-only preflight for EvaluaPro's four independent signature domains. */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PROFILES = new Set(['local', 'license', 'release', 'all']);
const DOMAIN_IDS = ['session.jwt', 'omr.qr-hmac', 'license.jwt', 'installer.authenticode'];

function parseArgs(argv) {
  const parsed = { profile: 'local', envFile: '' };
  for (const raw of argv) {
    if (raw.startsWith('--profile=')) parsed.profile = raw.slice('--profile='.length).trim().toLowerCase();
    else if (raw.startsWith('--env-file=')) parsed.envFile = raw.slice('--env-file='.length).trim();
  }
  return parsed;
}

export function parseSignatureEnvText(text) {
  const values = Object.create(null);
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

export function loadSignatureEnvironment({ envFile = '', env = process.env, cwd = process.cwd(), readFile = fs.readFileSync } = {}) {
  if (envFile) {
    const resolvedPath = path.resolve(cwd, envFile);
    let text;
    try {
      text = readFile(resolvedPath, 'utf8');
    } catch {
      throw new Error('No se pudo leer el archivo de entorno solicitado.');
    }
    return { env: parseSignatureEnvText(text), source: '.env explícito' };
  }
  return { env: { ...env }, source: 'entorno del proceso' };
}

function envValue(env, name) {
  return String(env?.[name] ?? '').trim();
}

function parseKeyRing(raw, variableName) {
  if (!raw) return { values: Object.create(null), error: '' };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { values: Object.create(null), error: `${variableName} no contiene JSON válido.` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { values: Object.create(null), error: `${variableName} debe ser un objeto de keyId a secreto.` };
  }
  const values = Object.create(null);
  const normalizedIds = new Map();
  for (const [rawId, rawSecret] of Object.entries(parsed)) {
    const id = String(rawId).trim();
    const secret = typeof rawSecret === 'string' ? rawSecret.trim() : '';
    const normalizedId = id.toLowerCase();
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id) || !secret) {
      return { values: Object.create(null), error: `${variableName} contiene un keyId o secreto inválido.` };
    }
    if (normalizedIds.has(normalizedId) && normalizedIds.get(normalizedId) !== secret) {
      return { values: Object.create(null), error: `${variableName} contiene keyId duplicados contradictorios.` };
    }
    normalizedIds.set(normalizedId, secret);
    values[normalizedId] = secret;
  }
  return { values, error: '' };
}

function parseLicensePublicKeys(env) {
  const keys = Object.create(null);
  const activeKid = envValue(env, 'LICENCIA_JWT_KID_ACTIVO');
  const activePem = envValue(env, 'LICENCIA_JWT_LLAVE_PUBLICA_PEM').replace(/\\n/g, '\n');
  if (activeKid && activePem) keys[activeKid] = activePem;
  const raw = envValue(env, 'LICENCIA_JWT_LLAVES_PUBLICAS_JSON');
  if (!raw) return { keys, error: '' };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { keys, error: 'LICENCIA_JWT_LLAVES_PUBLICAS_JSON no contiene JSON válido.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { keys, error: 'LICENCIA_JWT_LLAVES_PUBLICAS_JSON debe ser un objeto de kid a llave pública.' };
  }
  for (const [kid, key] of Object.entries(parsed)) {
    if (String(kid).trim() && typeof key === 'string' && key.trim()) keys[String(kid).trim()] = key.trim().replace(/\\n/g, '\n');
  }
  return { keys, error: '' };
}

function inspectSessionJwt(env) {
  const secret = envValue(env, 'JWT_SECRETO');
  const production = envValue(env, 'NODE_ENV').toLowerCase() === 'production';
  if (!secret) return { ready: false, message: 'Falta JWT_SECRETO para firmar sesiones.', detail: 'Define JWT_SECRETO en el entorno docente.' };
  if (production && /cambia-este-secreto|admin|1234|test/i.test(secret)) {
    return { ready: false, message: 'JWT_SECRETO usa un valor rechazado en producción.', detail: 'Configura un secreto aleatorio propio para el runtime.' };
  }
  return { ready: true, message: 'JWT de sesión configurado.', detail: 'Verificar firma y vencimiento en el runtime correspondiente.' };
}

function inspectOmrSigning(env) {
  const production = envValue(env, 'NODE_ENV').toLowerCase() === 'production';
  const jwtSecret = envValue(env, 'JWT_SECRETO');
  const keyId = envValue(env, 'OMR_QR_HMAC_KEY_ID') || 'qr-h1-v1';
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(keyId)) {
    return { ready: false, message: 'OMR_QR_HMAC_KEY_ID tiene formato inválido.', detail: 'Usa entre 1 y 20 caracteres alfanuméricos, guion o guion bajo.' };
  }
  const ring = parseKeyRing(envValue(env, 'OMR_QR_HMAC_SECRETS_JSON'), 'OMR_QR_HMAC_SECRETS_JSON');
  if (ring.error) return { ready: false, message: 'El keyring OMR es inválido.', detail: ring.error };
  const scalar = envValue(env, 'OMR_QR_HMAC_SECRET');
  const activeFromRing = ring.values[keyId.toLowerCase()] ?? '';
  if (activeFromRing && scalar && activeFromRing !== scalar) {
    return { ready: false, message: 'La clave OMR activa tiene valores contradictorios.', detail: 'Alinea OMR_QR_HMAC_SECRET con la entrada activa del keyring.' };
  }
  const activeSecret = activeFromRing || scalar;
  if (activeSecret && production && activeSecret === jwtSecret) {
    return { ready: false, message: 'La clave OMR de producción comparte el secreto JWT.', detail: 'Configura una clave OMR independiente del JWT de sesión.' };
  }
  if (activeSecret) return { ready: true, message: 'Firma HMAC OMR configurada.', detail: 'La clave activa existe; no se muestra ni compara fuera del proceso.' };
  if (!production && jwtSecret) {
    return { ready: true, warning: true, message: 'OMR usa el fallback de desarrollo al JWT.', detail: 'Producción requiere una clave OMR independiente.' };
  }
  return { ready: false, message: 'Falta la clave activa de firma OMR.', detail: 'Configura OMR_QR_HMAC_SECRET o la entrada activa de OMR_QR_HMAC_SECRETS_JSON.' };
}

function inspectLicenseSigning(env) {
  const production = envValue(env, 'NODE_ENV').toLowerCase() === 'production';
  const kid = envValue(env, 'LICENCIA_JWT_KID_ACTIVO');
  const privateKey = envValue(env, 'LICENCIA_JWT_LLAVE_PRIVADA_PEM');
  const publicKeys = parseLicensePublicKeys(env);
  if (publicKeys.error) return { ready: false, message: 'El keyring público de licencias es inválido.', detail: publicKeys.error };
  if ((kid || privateKey) && !(kid && privateKey)) {
    return { ready: false, message: 'La configuración RS256 de licencias está incompleta.', detail: 'Configura conjuntamente LICENCIA_JWT_KID_ACTIVO y LICENCIA_JWT_LLAVE_PRIVADA_PEM.' };
  }
  if (kid && privateKey) {
    if (!publicKeys.keys[kid]) return { ready: false, message: 'Falta la llave pública del keyId activo de licencias.', detail: 'Configura LICENCIA_JWT_LLAVE_PUBLICA_PEM o LICENCIA_JWT_LLAVES_PUBLICAS_JSON.' };
    return { ready: true, message: 'Emisión y verificación de licencias RS256 configuradas.', detail: 'La validez de una licencia requiere verificar su token en el servicio.' };
  }
  const licenseSecret = envValue(env, 'LICENCIA_JWT_SECRETO');
  const sessionSecret = envValue(env, 'JWT_SECRETO');
  if (!licenseSecret && !sessionSecret) return { ready: false, message: 'No hay clave configurada para JWT de licencia.', detail: 'Configura RS256 o LICENCIA_JWT_SECRETO.' };
  if (production && (!licenseSecret || licenseSecret === sessionSecret)) {
    return { ready: false, message: 'JWT de licencia no usa una clave HS256 independiente.', detail: 'Configura RS256 o LICENCIA_JWT_SECRETO distinto de JWT_SECRETO.' };
  }
  if (!licenseSecret || licenseSecret === sessionSecret) {
    return { ready: true, warning: true, message: 'Licencias usan HS256 compartido o fallback de desarrollo.', detail: 'Para producción usa RS256 o una clave de licencia independiente.' };
  }
  return { ready: true, warning: true, message: 'Licencias usan HS256 legado.', detail: 'La configuración está presente; RS256 es el perfil asimétrico disponible.' };
}

function inspectAuthenticode(env) {
  const pfx = envValue(env, 'EVALUAPRO_SIGN_CERT_BASE64');
  const password = envValue(env, 'EVALUAPRO_SIGN_CERT_PASSWORD');
  const thumbprint = envValue(env, 'EVALUAPRO_SIGN_CERT_THUMBPRINT');
  const hasCertificateSource = Boolean(thumbprint || (pfx && password));
  const localOnly = /^(1|true|yes|si)$/i.test(envValue(env, 'EVALUAPRO_SIGN_LOCAL_ONLY'));
  const timestampUrl = envValue(env, 'EVALUAPRO_SIGN_TIMESTAMP_URL');
  if (!hasCertificateSource) return { ready: false, message: 'Falta certificado Authenticode para release.', detail: 'Configura el PFX con contraseña o el thumbprint del certificado instalado.' };
  if ((pfx && !password) || (!pfx && password)) return { ready: false, message: 'La configuración Authenticode está incompleta.', detail: 'El PFX requiere su contraseña; el thumbprint puede usarse desde el almacén Windows.' };
  if (!localOnly || timestampUrl) return { ready: false, message: 'Release exige firma local sin TSA remoto.', detail: 'Activa EVALUAPRO_SIGN_LOCAL_ONLY y deja vacío EVALUAPRO_SIGN_TIMESTAMP_URL.' };
  return { ready: true, message: 'Certificado Authenticode configurado para firma local.', detail: 'Esto es preparación; el firmador debe validar el certificado y cada artefacto.' };
}

export function evaluateSignatureReadiness(env, { profile = 'local' } = {}) {
  const normalizedProfile = String(profile).trim().toLowerCase();
  if (!PROFILES.has(normalizedProfile)) throw new Error('Perfil inválido.');
  const inspection = {
    'session.jwt': inspectSessionJwt(env),
    'omr.qr-hmac': inspectOmrSigning(env),
    'license.jwt': inspectLicenseSigning(env),
    'installer.authenticode': inspectAuthenticode(env)
  };
  const requiredByProfile = {
    local: new Set(['session.jwt', 'omr.qr-hmac']),
    license: new Set(['license.jwt']),
    release: new Set(['installer.authenticode']),
    all: new Set(DOMAIN_IDS)
  }[normalizedProfile];
  const checks = DOMAIN_IDS.map((id) => {
    if (!requiredByProfile.has(id)) return { id, status: 'not-applicable', message: 'No aplica en este perfil.', detail: '' };
    const result = inspection[id];
    return {
      id,
      status: !result.ready ? 'fail' : result.warning ? 'warn' : 'ok',
      message: result.message,
      detail: result.detail
    };
  });
  return {
    ok: checks.every((check) => check.status !== 'fail'),
    profile: normalizedProfile,
    checks
  };
}

function printReport(report, source) {
  process.stdout.write(`[signing:doctor] perfil=${report.profile} fuente=${source}\n`);
  for (const check of report.checks) {
    const prefix = check.status === 'ok' ? 'OK' : check.status === 'warn' ? 'WARN' : check.status === 'fail' ? 'FAIL' : 'N/A';
    process.stdout.write(`[${prefix}] ${check.id}: ${check.message}${check.detail ? ` ${check.detail}` : ''}\n`);
  }
  process.stdout.write(`${JSON.stringify(report)}\n`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!PROFILES.has(args.profile)) throw new Error('Perfil inválido.');
  const loaded = loadSignatureEnvironment({ envFile: args.envFile });
  const report = evaluateSignatureReadiness(loaded.env, { profile: args.profile });
  printReport(report, loaded.source);
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

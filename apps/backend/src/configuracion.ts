/**
 * Configuracion centralizada del backend.
 */
import {
  cargarDotenvRaizSiAplica,
  esBanderaActiva,
  parsearListaCsv,
  parsearNumeroSeguro
} from './compartido/configuracion/env.js';

// Produccion es el comportamiento seguro por defecto. Los entornos de
// desarrollo y pruebas deben declararse explicitamente con NODE_ENV.
const entorno = process.env.NODE_ENV ?? 'production';
cargarDotenvRaizSiAplica(entorno);

const puerto = Number(process.env.PUERTO_API ?? process.env.PORT ?? 4000);
const limiteJsonEntorno = String(process.env.LIMITE_JSON ?? '').trim();
const limiteJson =
  !limiteJsonEntorno || limiteJsonEntorno === 'undefined' || limiteJsonEntorno === 'null'
    ? '10mb'
    : limiteJsonEntorno;
const corsOrigenes = parsearListaCsv(process.env.CORS_ORIGENES ?? 'http://localhost:5173').map((origen) => {
  if (origen === '*') {
    throw new Error('CORS_ORIGENES debe contener orígenes HTTP(S) exactos; no se permite el comodín ni rutas');
  }
  let url: URL;
  try {
    url = new URL(origen);
  } catch {
    throw new Error('CORS_ORIGENES debe contener orígenes HTTP(S) válidos');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('CORS_ORIGENES debe contener orígenes HTTP(S) válidos');
  }
  if (url.origin !== origen) {
    throw new Error('CORS_ORIGENES debe contener orígenes HTTP(S) exactos; no se permite el comodín ni rutas');
  }
  return origen;
});
// En producción, el secreto JWT debe ser proporcionado por entorno.
// En desarrollo/test se permite un valor por defecto para facilitar el setup.
const jwtSecreto = process.env.JWT_SECRETO ?? '';
if (entorno === 'production' && !jwtSecreto) {
  throw new Error('JWT_SECRETO es requerido en producción');
}
const jwtSecretoEfectivo = jwtSecreto || 'cambia-este-secreto';
// La clave OMR es estable e independiente del JWT en producción. Si falta,
// la app puede iniciar, pero el flujo OMR falla cerrado hasta reparar config.
const omrQrHmacSecret = String(process.env.OMR_QR_HMAC_SECRET ?? '').trim() ||
  (entorno === 'production' ? '' : jwtSecretoEfectivo);
const omrQrHmacKeyId = String(process.env.OMR_QR_HMAC_KEY_ID ?? 'qr-h1-v1').trim() || 'qr-h1-v1';
if (!/^[A-Za-z0-9_-]{1,20}$/.test(omrQrHmacKeyId)) {
  throw new Error('OMR_QR_HMAC_KEY_ID debe contener entre 1 y 20 caracteres alfanuméricos, guion o guion bajo.');
}
const omrRecoveryKeyId =
  String(process.env.OMR_QR_RECOVERY_KEY_ID ?? 'recovery-h1-v1').trim() || 'recovery-h1-v1';
const omrRecoverySecret =
  String(process.env.OMR_QR_RECOVERY_SECRET ?? process.env.OMR_QR_HMAC_SECRET ?? '').trim() ||
  (entorno === 'production' ? omrQrHmacSecret : jwtSecretoEfectivo);
function parsearMapaSecretos(raw: string, fallbackKeyId: string, fallbackSecret: string, variableName: string) {
  const mapa: Record<string, string> = {};
  if (raw.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`${variableName} debe ser un objeto JSON válido de keyId a secreto.`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`${variableName} debe ser un objeto JSON válido de keyId a secreto.`);
    }
    const idsNormalizados = new Map<string, string>();
    for (const [keyId, secret] of Object.entries(parsed)) {
      const normalizedKeyId = String(keyId ?? '').trim();
      const normalizedSecret = typeof secret === 'string' ? secret.trim() : '';
      const idCanonico = normalizedKeyId.toLowerCase();
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(normalizedKeyId) || !normalizedSecret) {
        throw new Error(`${variableName} contiene una entrada vacía o un keyId inválido.`);
      }
      const secretPreexistente = idsNormalizados.get(idCanonico);
      if (secretPreexistente !== undefined && secretPreexistente !== normalizedSecret) {
        throw new Error(`${variableName} contiene keyId duplicados con valores contradictorios.`);
      }
      idsNormalizados.set(idCanonico, normalizedSecret);
      mapa[normalizedKeyId] = normalizedSecret;
    }
  }
  const fallbackKeyExistente = Object.keys(mapa).find((keyId) => keyId.toLowerCase() === fallbackKeyId.toLowerCase());
  if (fallbackKeyExistente && fallbackSecret && mapa[fallbackKeyExistente] !== fallbackSecret) {
    throw new Error(`${variableName} contradice el secreto configurado para el keyId activo.`);
  }
  if (!fallbackKeyExistente && fallbackSecret) {
    mapa[fallbackKeyId] = fallbackSecret;
  }
  return mapa;
}
const omrQrHmacSecrets = parsearMapaSecretos(
  String(process.env.OMR_QR_HMAC_SECRETS_JSON ?? '').trim(),
  omrQrHmacKeyId,
  omrQrHmacSecret,
  'OMR_QR_HMAC_SECRETS_JSON'
);
const omrRecoverySecrets = parsearMapaSecretos(
  String(process.env.OMR_QR_RECOVERY_SECRETS_JSON ?? '').trim(),
  omrRecoveryKeyId,
  omrRecoverySecret,
  'OMR_QR_RECOVERY_SECRETS_JSON'
);
const jwtExpiraHoras = Number(process.env.JWT_EXPIRA_HORAS ?? 8);
const refreshTokenDias = Number(process.env.REFRESH_TOKEN_DIAS ?? 30);
const passwordResetTokenMinutes = parsearNumeroSeguro(process.env.PASSWORD_RESET_TOKEN_MINUTES, 30, { min: 5, max: 180 });
const passwordResetUrlBase = String(process.env.PASSWORD_RESET_URL_BASE ?? '').trim();
const googleOauthClientId = process.env.GOOGLE_OAUTH_CLIENT_ID ?? '';
// Cliente OAuth público Desktop para login docente; no requiere origen JavaScript.
const googleDesktopClientId = '1088901330711-al2jgfs5njms9oq7vgkv9r408vbs8g00.apps.googleusercontent.com';
const googleDesktopClientSecret = process.env.GOOGLE_DESKTOP_CLIENT_SECRET ?? '';
// Identificador público del cliente OAuth instalado de EvaluaPro docente-local.
// No es un secreto y no debe sustituirse por el cliente web ni por el OAuth de login.
const googleClassroomClientId = '1088901330711-g285eauro5dmickq5p6t6doduch84h0k.apps.googleusercontent.com';
const googleClassroomClientSecret = process.env.GOOGLE_CLASSROOM_CLIENT_SECRET ?? '';
const classroomRequestTimeoutMs = Math.floor(parsearNumeroSeguro(
  process.env.CLASSROOM_REQUEST_TIMEOUT_MS,
  15_000,
  { min: 1_000, max: 60_000 }
));
const classroomMaxPages = Math.floor(parsearNumeroSeguro(
  process.env.CLASSROOM_MAX_PAGES,
  100,
  { min: 1, max: 1_000 }
));
const classroomTokenCipherKey = process.env.CLASSROOM_TOKEN_CIPHER_KEY ?? '';
const classroomEnabledRaw = String(process.env.CLASSROOM_ENABLED ?? '').trim();
const classroomEnabled = classroomEnabledRaw
  ? esBanderaActiva(classroomEnabledRaw)
  : Boolean(String(googleClassroomClientId).trim());
const requireGoogleOAuth = esBanderaActiva(process.env.REQUIRE_GOOGLE_OAUTH);
const codigoAccesoHoras = Number(process.env.CODIGO_ACCESO_HORAS ?? 12);
const portalAlumnoUrl = process.env.PORTAL_ALUMNO_URL ?? '';
const portalApiKey = process.env.PORTAL_ALUMNO_API_KEY ?? '';
const flavorId = String(process.env.EVALUAPRO_FLAVOR ?? '').trim().toLowerCase();
const portalSyncRequired = (() => {
  const raw = String(process.env.PORTAL_SYNC_REQUIRED ?? '').trim();
  if (raw) return esBanderaActiva(raw);
  return entorno === 'production' && flavorId !== 'docente-local';
})();
const corsOrigenesRaw = String(process.env.CORS_ORIGENES ?? '').trim();
if (portalSyncRequired && !portalAlumnoUrl) {
  throw new Error('PORTAL_ALUMNO_URL es requerido en producción');
}
if (entorno === 'production' && !corsOrigenesRaw) {
  throw new Error('CORS_ORIGENES es requerido en producción');
}

// Rate limit: configurable por entorno para tuning y para pruebas deterministas.
// Defaults conservan el comportamiento anterior.
const rateLimitWindowMs = parsearNumeroSeguro(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000, {
  min: 1_000,
  max: 24 * 60 * 60 * 1000
});
// La instalación docente local puede atender varios paneles y automatizaciones
// del mismo equipo; los perfiles de red conservan el valor general previo.
// Los límites más estrictos de credenciales y refresh permanecen separados.
const rateLimitDefault = flavorId === 'docente-local' ? 10_000 : 5_000;
const rateLimitLimit = parsearNumeroSeguro(process.env.RATE_LIMIT_LIMIT, rateLimitDefault, { min: 1, max: 10_000 });
const rateLimitCredencialesLimit = parsearNumeroSeguro(
  process.env.RATE_LIMIT_CREDENCIALES_LIMIT,
  entorno === 'production' ? 40 : 120,
  { min: 1, max: 10_000 }
);
const rateLimitRefrescoLimit = parsearNumeroSeguro(
  process.env.RATE_LIMIT_REFRESCO_LIMIT,
  entorno === 'production' ? 240 : 600,
  { min: 1, max: 10_000 }
);

// OMR: limite del tamaño de la imagen en base64 (en caracteres) para evitar payloads abusivos.
// Nota: base64 suele inflar ~33%, por eso se controla por longitud de string.
const omrImagenBase64MaxChars = parsearNumeroSeguro(process.env.OMR_IMAGEN_BASE64_MAX_CHARS, 2_000_000, {
  min: 1_000,
  max: 50_000_000
});

const complianceModeRaw = String(process.env.COMPLIANCE_MODE ?? 'private').trim().toLowerCase();
const complianceMode: 'private' | 'public-hidalgo' = complianceModeRaw === 'public-hidalgo' ? 'public-hidalgo' : 'private';
const dataRetentionDefaultDays = parsearNumeroSeguro(process.env.DATA_RETENTION_DEFAULT_DAYS, 365, {
  min: 1,
  max: 3650
});
const dataPurgeCron = String(process.env.DATA_PURGE_CRON ?? '0 3 * * *').trim();
const auditLogImmutable = esBanderaActiva(process.env.AUDIT_LOG_IMMUTABLE ?? 'true');
const dpoContactEmail = String(process.env.DPO_CONTACT_EMAIL ?? 'armsystechno@gmail.com').trim();
const legalNoticeVersion = String(process.env.LEGAL_NOTICE_VERSION ?? '2026.02').trim();
const superadminGoogleEmails = [
  'armsystechno@gmail.com',
  'erick.vega@cuh.mx'
];
const mercadoPagoAccessToken = String(process.env.MERCADOPAGO_ACCESS_TOKEN ?? '').trim();
const mercadoPagoWebhookSecret = String(process.env.MERCADOPAGO_WEBHOOK_SECRET ?? '').trim();
const mercadoPagoWebhookMaxEdadSegundos = parsearNumeroSeguro(process.env.MERCADOPAGO_WEBHOOK_MAX_EDAD_SEGUNDOS, 300, { min: 30, max: 3600 });
const mercadoPagoWebhookFirmaEstrica = esBanderaActiva(process.env.MERCADOPAGO_WEBHOOK_FIRMA_ESTRICTA ?? 'true');
const cobranzaMontoToleranciaPct = parsearNumeroSeguro(process.env.COBRANZA_MONTO_TOLERANCIA_PCT, 0.03, { min: 0, max: 0.2 });
const cobranzaMontoToleranciaAbs = parsearNumeroSeguro(process.env.COBRANZA_MONTO_TOLERANCIA_ABS, 1, { min: 0, max: 1000 });
const licenciaJwtSecreto = String(process.env.LICENCIA_JWT_SECRETO ?? jwtSecretoEfectivo).trim();
const licenciaJwtKidActivo = String(process.env.LICENCIA_JWT_KID_ACTIVO ?? '').trim();
const licenciaJwtLlavePrivadaPem = String(process.env.LICENCIA_JWT_LLAVE_PRIVADA_PEM ?? '').trim().replace(/\\n/g, '\n');
const licenciaJwtLlavePublicaPem = String(process.env.LICENCIA_JWT_LLAVE_PUBLICA_PEM ?? '').trim().replace(/\\n/g, '\n');
const licenciaJwtPermitirLegacyHs256 = esBanderaActiva(process.env.LICENCIA_JWT_PERMITIR_LEGACY_HS256 ?? 'true');
const licenciaJwtLlavesPublicas: Record<string, string> = (() => {
  const base: Record<string, string> = {};
  if (licenciaJwtKidActivo && licenciaJwtLlavePublicaPem) {
    base[licenciaJwtKidActivo] = licenciaJwtLlavePublicaPem;
  }
  const raw = String(process.env.LICENCIA_JWT_LLAVES_PUBLICAS_JSON ?? '').trim();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [kid, key] of Object.entries(parsed || {})) {
      if (!kid || !key) continue;
      base[String(kid).trim()] = String(key).replace(/\\n/g, '\n').trim();
    }
  } catch {
    // Mantener fallback seguro sin romper arranque.
  }
  return base;
})();
const licenciaJwtAlgoritmo = licenciaJwtKidActivo && licenciaJwtLlavePrivadaPem ? 'RS256' : 'HS256';
const licenciaHeartbeatHoras = parsearNumeroSeguro(process.env.LICENCIA_HEARTBEAT_HORAS, 12, { min: 1, max: 168 });
// El producto comercial debe tolerar interrupciones prolongadas de conectividad;
// el minimo contractual es 90 dias y puede ampliarse por configuracion.
const licenciaGraciaOfflineDias = parsearNumeroSeguro(process.env.LICENCIA_GRACIA_OFFLINE_DIAS, 90, { min: 90, max: 3650 });
const respaldoCifradoSecreto = String(process.env.EVALUAPRO_BACKUP_CIFRADO_SECRETO ?? jwtSecretoEfectivo).trim();
const sincronizacionNubeDirectorio = String(process.env.EVALUAPRO_SYNC_CLOUD_DIR ?? '').trim();
const sincronizacionLeaseTtlMs = parsearNumeroSeguro(process.env.EVALUAPRO_SYNC_LEASE_TTL_MS, 90_000, {
  min: 30_000,
  max: 900_000
});
const cobranzaAutomaticaIntervalMin = parsearNumeroSeguro(process.env.COBRANZA_AUTOMATICA_INTERVAL_MIN, 30, { min: 5, max: 1440 });
const cobranzaDiasSuspensionParcial = parsearNumeroSeguro(process.env.COBRANZA_DIAS_SUSPENSION_PARCIAL, 3, { min: 1, max: 60 });
const cobranzaDiasSuspensionTotal = parsearNumeroSeguro(process.env.COBRANZA_DIAS_SUSPENSION_TOTAL, 10, { min: 2, max: 120 });
const notificacionesWebhookUrl = String(process.env.NOTIFICACIONES_WEBHOOK_URL ?? '').trim();
const notificacionesWebhookToken = String(process.env.NOTIFICACIONES_WEBHOOK_TOKEN ?? '').trim();
const correoModuloActivo = (() => {
  const raw = String(process.env.CORREO_MODULO_ACTIVO ?? '').trim().toLowerCase();
  if (!raw) return Boolean(notificacionesWebhookUrl);
  return esBanderaActiva(raw);
})();
const passwordResetEnabled = (() => {
  const raw = String(process.env.PASSWORD_RESET_ENABLED ?? '').trim().toLowerCase();
  if (raw) return esBanderaActiva(raw);
  if (entorno === 'production') return Boolean(correoModuloActivo && passwordResetUrlBase);
  return true;
})();
if (correoModuloActivo && (!notificacionesWebhookUrl || !notificacionesWebhookToken)) {
  throw new Error('CORREO_MODULO_ACTIVO=1 requiere NOTIFICACIONES_WEBHOOK_URL y NOTIFICACIONES_WEBHOOK_TOKEN');
}

export const configuracion = {
  puerto,
  entorno,
  limiteJson,
  corsOrigenes,
  jwtSecreto: jwtSecretoEfectivo,
  omrQrHmacSecret,
  omrQrHmacKeyId,
  omrQrHmacSecrets,
  omrRecoveryKeyId,
  omrRecoverySecret,
  omrRecoverySecrets,
  jwtExpiraHoras,
  refreshTokenDias,
  passwordResetTokenMinutes,
  passwordResetUrlBase,
  passwordResetEnabled,
  googleOauthClientId,
  googleDesktopClientId,
  googleDesktopClientSecret,
  googleClassroomClientId,
  googleClassroomClientSecret,
  classroomRequestTimeoutMs,
  classroomMaxPages,
  classroomTokenCipherKey,
  classroomEnabled,
  requireGoogleOAuth,
  codigoAccesoHoras,
  flavorId,
  portalAlumnoUrl,
  portalApiKey,
  portalSyncRequired,
  rateLimitWindowMs,
  rateLimitLimit,
  rateLimitCredencialesLimit,
  rateLimitRefrescoLimit,
  omrImagenBase64MaxChars,
  complianceMode,
  dataRetentionDefaultDays,
  dataPurgeCron,
  auditLogImmutable,
  dpoContactEmail,
  legalNoticeVersion,
  superadminGoogleEmails,
  mercadoPagoAccessToken,
  mercadoPagoWebhookSecret,
  mercadoPagoWebhookMaxEdadSegundos,
  mercadoPagoWebhookFirmaEstrica,
  cobranzaMontoToleranciaPct,
  cobranzaMontoToleranciaAbs,
  licenciaJwtSecreto,
  licenciaJwtAlgoritmo,
  licenciaJwtKidActivo,
  licenciaJwtLlavePrivadaPem,
  licenciaJwtLlavesPublicas,
  licenciaJwtPermitirLegacyHs256,
  licenciaHeartbeatHoras,
  licenciaGraciaOfflineDias,
  respaldoCifradoSecreto,
  sincronizacionNubeDirectorio,
  sincronizacionLeaseTtlMs,
  cobranzaAutomaticaIntervalMin,
  cobranzaDiasSuspensionParcial,
  cobranzaDiasSuspensionTotal,
  notificacionesWebhookUrl,
  notificacionesWebhookToken,
  correoModuloActivo
};

const ENVIRONMENT_VALUES_TO_CLEAR = [
  'JWT_SECRETO',
  'LICENCIA_JWT_SECRETO',
  'OMR_QR_HMAC_SECRET',
  'OMR_QR_HMAC_SECRETS_JSON',
  'OMR_QR_RECOVERY_SECRET',
  'OMR_QR_RECOVERY_SECRETS_JSON',
  'CLASSROOM_TOKEN_CIPHER_KEY',
  'PORTAL_API_KEY',
  'PORTAL_ALUMNO_API_KEY',
  'DATABASE_URL',
  'BACKEND_DATABASE_URL',
  'PORTAL_DATABASE_URL'
] as const;

/**
 * Aísla collectors Supertest de variables productivas heredadas.
 * Ejecutar antes de importar backend o portal para que configuración use test.
 */
export function prepararEntornoPerfAislado(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  for (const key of ENVIRONMENT_VALUES_TO_CLEAR) delete env[key];
  env.NODE_ENV = 'test';
  env.EVALUAPRO_FLAVOR = 'docente-local-test';
  env.EVALUAPRO_LOG_SILENT = '1';
  return env;
}

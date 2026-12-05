/**
 * configuracion.produccion.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const backup = { ...process.env };

function restaurarEnv() {
  for (const key of Object.keys(process.env)) {
    delete process.env[key];
  }
  Object.assign(process.env, backup);
}

describe('configuracion (produccion)', () => {
  afterEach(() => {
    restaurarEnv();
    vi.resetModules();
  });

  it('falla si production no recibe JWT_SECRETO tras cargar el entorno local', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.JWT_SECRETO;

    await expect(import('../src/configuracion.js')).rejects.toThrow('JWT_SECRETO es requerido en producción');
  });

  it('falla cerrado si el keyring HMAC productivo está mal formado', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-test-jwt-secret';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    process.env.OMR_QR_HMAC_SECRETS_JSON = '{invalid';

    await expect(import('../src/configuracion.js')).rejects.toThrow('OMR_QR_HMAC_SECRETS_JSON debe ser un objeto JSON válido');
  });

  it('no reutiliza JWT como clave OMR implícita en producción', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-test-jwt-secret';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    for (const key of [
      'OMR_QR_HMAC_KEY_ID',
      'OMR_QR_HMAC_SECRET',
      'OMR_QR_HMAC_SECRETS_JSON',
      'OMR_QR_RECOVERY_KEY_ID',
      'OMR_QR_RECOVERY_SECRET',
      'OMR_QR_RECOVERY_SECRETS_JSON'
    ]) delete process.env[key];

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.omrQrHmacSecret).toBe('');
    expect(configuracion.omrQrHmacSecrets).toEqual({});
    expect(configuracion.omrRecoverySecret).toBe('');
    expect(configuracion.omrRecoverySecrets).toEqual({});
  });

  it('no emite licencias HS256 en producción cuando la clave coincide con el JWT de sesión', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-session-key-do-not-reuse';
    process.env.LICENCIA_JWT_SECRETO = process.env.JWT_SECRETO;
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.LICENCIA_JWT_KID_ACTIVO;
    delete process.env.LICENCIA_JWT_LLAVE_PRIVADA_PEM;

    vi.resetModules();
    const { emitirTokenLicencia } = await import('../src/modulos/modulo_comercial_core/servicioComercialCore.js');
    let error: unknown;
    try {
      emitirTokenLicencia({ licenciaId: 'lic_test', tenantId: 'tenant_test', tipo: 'onprem', canalRelease: 'stable' });
    } catch (caught) {
      error = caught;
    }

    expect(error).toMatchObject({ codigo: 'LICENCIA_CRIPTO_CONFIG_INVALIDA' });
    expect(String(error)).not.toContain('production-session-key-do-not-reuse');
  });

  it('no emite licencias HS256 en producción cuando falta la clave de licencia independiente', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-session-key-do-not-reuse';
    delete process.env.LICENCIA_JWT_SECRETO;
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.LICENCIA_JWT_KID_ACTIVO;
    delete process.env.LICENCIA_JWT_LLAVE_PRIVADA_PEM;

    vi.resetModules();
    const { emitirTokenLicencia } = await import('../src/modulos/modulo_comercial_core/servicioComercialCore.js');
    let error: unknown;
    try {
      emitirTokenLicencia({ licenciaId: 'lic_test', tenantId: 'tenant_test', tipo: 'onprem', canalRelease: 'stable' });
    } catch (caught) {
      error = caught;
    }

    expect(error).toMatchObject({ codigo: 'LICENCIA_CRIPTO_CONFIG_INVALIDA' });
    expect(String(error)).not.toContain('production-session-key-do-not-reuse');
  });

  it('emite y verifica licencias HS256 con una clave independiente en producción', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-session-key-do-not-reuse';
    process.env.LICENCIA_JWT_SECRETO = 'independent-license-key-for-production';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.LICENCIA_JWT_KID_ACTIVO;
    delete process.env.LICENCIA_JWT_LLAVE_PRIVADA_PEM;

    vi.resetModules();
    const { emitirTokenLicencia, verificarTokenLicencia } = await import('../src/modulos/modulo_comercial_core/servicioComercialCore.js');
    const token = emitirTokenLicencia({ licenciaId: 'lic_test', tenantId: 'tenant_test', tipo: 'onprem', canalRelease: 'stable' });

    expect(verificarTokenLicencia(token)).toMatchObject({ licenciaId: 'lic_test', tenantId: 'tenant_test' });
  });

  it('mantiene la verificación de licencias HS256 históricas en producción', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'legacy-session-key-for-verification';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.LICENCIA_JWT_SECRETO;
    delete process.env.LICENCIA_JWT_KID_ACTIVO;
    delete process.env.LICENCIA_JWT_LLAVE_PRIVADA_PEM;

    vi.resetModules();
    const jwt = await import('jsonwebtoken');
    const { verificarTokenLicencia } = await import('../src/modulos/modulo_comercial_core/servicioComercialCore.js');
    const token = jwt.default.sign({ licenciaId: 'lic_legacy', tenantId: 'tenant_legacy', tipo: 'onprem', canalRelease: 'stable' }, process.env.JWT_SECRETO!, {
      algorithm: 'HS256',
      issuer: 'evaluapro.licencias',
      audience: 'evaluapro.instalador',
      expiresIn: '90d'
    });

    expect(verificarTokenLicencia(token)).toMatchObject({ licenciaId: 'lic_legacy', tenantId: 'tenant_legacy' });
  });

  it('mantiene independientes los keyId QR y recuperación y rechaza colisiones por mayúsculas', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-test-jwt-secret';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    process.env.OMR_QR_RECOVERY_KEY_ID = 'recovery-custom';
    delete process.env.OMR_QR_HMAC_KEY_ID;
    delete process.env.OMR_QR_HMAC_SECRET;
    delete process.env.OMR_QR_HMAC_SECRETS_JSON;
    vi.resetModules();

    const { configuracion } = await import('../src/configuracion.js');
    expect(configuracion.omrQrHmacKeyId).toBe('qr-h1-v1');
    expect(configuracion.omrRecoveryKeyId).toBe('recovery-custom');

    vi.resetModules();
    process.env.OMR_QR_HMAC_KEY_ID = 'qr-h1-v2';
    process.env.OMR_QR_HMAC_SECRET = 'active-omr-secret';
    process.env.OMR_QR_HMAC_SECRETS_JSON = JSON.stringify({ 'QR-H1-V2': 'different-secret' });
    await expect(import('../src/configuracion.js')).rejects.toThrow('contradice el secreto configurado para el keyId activo');
  });

  it('rechaza un keyId activo que el QR truncaría y no podría resolver', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'production-test-jwt-secret';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    process.env.OMR_QR_HMAC_KEY_ID = 'qr-key-id-that-is-too-long';

    await expect(import('../src/configuracion.js')).rejects.toThrow('OMR_QR_HMAC_KEY_ID debe contener entre 1 y 20 caracteres');
  });

  it('falla si faltan variables criticas del portal cloud en production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRETO = 'secret';
    process.env.CORS_ORIGENES = 'https://docente.example.com';
    delete process.env.PORTAL_ALUMNO_URL;
    delete process.env.PORTAL_ALUMNO_API_KEY;

    await expect(import('../src/configuracion.js')).rejects.toThrow('PORTAL_ALUMNO_URL es requerido en producción');
  });

  it('usa production cuando NODE_ENV no se declara', async () => {
    delete process.env.NODE_ENV;
    process.env.JWT_SECRETO = 'secret';
    process.env.CORS_ORIGENES = 'https://docente.example.com';
    process.env.PORTAL_ALUMNO_URL = 'https://portal.example.com';

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.entorno).toBe('production');
  });


  it('permite diferir portal cloud en flavor docente-local', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.JWT_SECRETO = 'secret';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.PORTAL_ALUMNO_URL;
    delete process.env.PORTAL_ALUMNO_API_KEY;

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.flavorId).toBe('docente-local');
    expect(configuracion.portalSyncRequired).toBe(false);
    expect(configuracion.portalAlumnoUrl).toBe('');
    expect(configuracion.portalApiKey).toBe('');
  });

  it('permite exigir sync cloud explicitamente en docente-local', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EVALUAPRO_FLAVOR = 'docente-local';
    process.env.PORTAL_SYNC_REQUIRED = '1';
    process.env.JWT_SECRETO = 'secret';
    process.env.CORS_ORIGENES = 'http://localhost:4173';
    delete process.env.PORTAL_ALUMNO_URL;
    delete process.env.PORTAL_ALUMNO_API_KEY;

    await expect(import('../src/configuracion.js')).rejects.toThrow('PORTAL_ALUMNO_URL es requerido en producción');
  });

  it('falla si falta CORS_ORIGENES en production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRETO = 'secret';
    process.env.PORTAL_ALUMNO_URL = 'https://portal.example.com';
    process.env.PORTAL_ALUMNO_API_KEY = 'portal-key';
    process.env.CORS_ORIGENES = '';

    await expect(import('../src/configuracion.js')).rejects.toThrow('CORS_ORIGENES es requerido en producción');
  });

  it('rechaza el comodín y las rutas en CORS_ORIGENES', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRETO = 'secret';
    process.env.PORTAL_ALUMNO_URL = 'https://portal.example.com';
    process.env.PORTAL_ALUMNO_API_KEY = 'portal-key';
    process.env.CORS_ORIGENES = '*';

    await expect(import('../src/configuracion.js')).rejects.toThrow(/orígenes HTTP\(S\) exactos/);
  });

  it('acepta una lista de orígenes HTTP(S) exactos y rechaza otros esquemas', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRETO = 'secret';
    process.env.PORTAL_ALUMNO_URL = 'https://portal.example.com';
    process.env.CORS_ORIGENES = 'http://localhost:4173,https://docente.example.com';

    const { configuracion } = await import('../src/configuracion.js');
    expect(configuracion.corsOrigenes).toEqual(['http://localhost:4173', 'https://docente.example.com']);

    vi.resetModules();
    process.env.CORS_ORIGENES = 'file://docente.example.com';
    await expect(import('../src/configuracion.js')).rejects.toThrow(/orígenes HTTP\(S\) válidos/);
  });

  it('expone campos del portal y flavor sin exigir PORTAL_ALUMNO_API_KEY en prod', async () => {
    // PORTAL_ALUMNO_API_KEY NO es obligatorio en producción — es opcional.
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRETO = 'secret';
    process.env.CORS_ORIGENES = 'https://docente.example.com';
    process.env.EVALUAPRO_FLAVOR = 'cloud';
    process.env.PORTAL_ALUMNO_URL = 'https://portal.example.com';
    delete process.env.PORTAL_ALUMNO_API_KEY;

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.flavorId).toBe('cloud');
    expect(configuracion.portalAlumnoUrl).toBe('https://portal.example.com');
    expect(configuracion.portalApiKey).toBe('');
    expect(configuracion.portalSyncRequired).toBe(true);
  });

  it('expone requireGoogleOAuth, codigoAccesoHoras, portalApiKey y portalSyncRequired en test', async () => {
    process.env.NODE_ENV = 'test';
    process.env.REQUIRE_GOOGLE_OAUTH = '1';
    process.env.CODIGO_ACCESO_HORAS = '24';
    process.env.EVALUAPRO_FLAVOR = 'cloud';
    process.env.PORTAL_ALUMNO_URL = 'https://portal.test.com';
    process.env.PORTAL_ALUMNO_API_KEY = 'test-api-key';
    process.env.PORTAL_SYNC_REQUIRED = '1';

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.requireGoogleOAuth).toBe(true);
    expect(configuracion.codigoAccesoHoras).toBe(24);
    expect(configuracion.flavorId).toBe('cloud');
    expect(configuracion.portalAlumnoUrl).toBe('https://portal.test.com');
    expect(configuracion.portalApiKey).toBe('test-api-key');
    expect(configuracion.portalSyncRequired).toBe(true);
  });

  it('habilita Classroom con el cliente Desktop incluido y respeta una desactivación explícita', async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.GOOGLE_CLASSROOM_CLIENT_ID;
    delete process.env.GOOGLE_CLASSROOM_CLIENT_SECRET;
    delete process.env.GOOGLE_CLASSROOM_REDIRECT_URI;
    delete process.env.CLASSROOM_TOKEN_CIPHER_KEY;

    const enabled = await import('../src/configuracion.js');
    expect(enabled.configuracion.classroomEnabled).toBe(true);
    expect(enabled.configuracion.googleClassroomClientId).toMatch(/\.apps\.googleusercontent\.com$/);

    vi.resetModules();
    process.env.CLASSROOM_ENABLED = '0';
    const disabled = await import('../src/configuracion.js');
    expect(disabled.configuracion.classroomEnabled).toBe(false);
  });

  it('no deriva Classroom del login y usa su cliente Desktop propio', async () => {
    process.env.NODE_ENV = 'test';
    process.env.GOOGLE_OAUTH_CLIENT_ID = 'login-client';
    delete process.env.GOOGLE_CLASSROOM_CLIENT_ID;
    delete process.env.GOOGLE_CLASSROOM_CLIENT_SECRET;
    delete process.env.GOOGLE_CLASSROOM_REDIRECT_URI;
    delete process.env.CLASSROOM_TOKEN_CIPHER_KEY;
    delete process.env.CLASSROOM_ENABLED;

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.googleOauthClientId).toBe('login-client');
    expect(configuracion.googleClassroomClientId).not.toBe('login-client');
    expect(configuracion.googleClassroomClientId).toMatch(/\.apps\.googleusercontent\.com$/);
    expect(configuracion.classroomEnabled).toBe(true);
  });
});

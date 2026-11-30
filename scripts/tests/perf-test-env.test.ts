import assert from 'node:assert/strict';
import test from 'node:test';
import { prepararEntornoPerfAislado } from '../perf-test-env';

test('perf runtime ignores production credentials and databases inherited by caller', () => {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    EVALUAPRO_FLAVOR: 'docente-local',
    JWT_SECRETO: 'marker-jwt-do-not-use',
    LICENCIA_JWT_SECRETO: 'marker-license-do-not-use',
    OMR_QR_HMAC_SECRET: 'marker-omr-do-not-use',
    CLASSROOM_TOKEN_CIPHER_KEY: 'marker-classroom-do-not-use',
    PORTAL_ALUMNO_API_KEY: 'marker-portal-do-not-use',
    DATABASE_URL: 'file:production.db',
    BACKEND_DATABASE_URL: 'file:backend-production.db',
    PORTAL_DATABASE_URL: 'file:portal-production.db',
    PERF_ITERATIONS: '17',
    PERF_REPORT_PATH: 'reports/perf/test.json'
  };

  const result = prepararEntornoPerfAislado(env);

  assert.equal(result, env);
  assert.equal(env.NODE_ENV, 'test');
  assert.equal(env.EVALUAPRO_FLAVOR, 'docente-local-test');
  assert.equal(env.EVALUAPRO_LOG_SILENT, '1');
  assert.equal(env.PERF_ITERATIONS, '17');
  assert.equal(env.PERF_REPORT_PATH, 'reports/perf/test.json');

  for (const key of [
    'JWT_SECRETO',
    'LICENCIA_JWT_SECRETO',
    'OMR_QR_HMAC_SECRET',
    'CLASSROOM_TOKEN_CIPHER_KEY',
    'PORTAL_ALUMNO_API_KEY',
    'DATABASE_URL',
    'BACKEND_DATABASE_URL',
    'PORTAL_DATABASE_URL'
  ]) {
    assert.equal(Object.hasOwn(env, key), false, `${key} must not be inherited`);
  }
});

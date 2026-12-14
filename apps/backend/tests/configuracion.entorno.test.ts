/**
 * configuracion.entorno.test
 *
 * Garantiza que la configuración de test no cargue el `.env` raíz y que el
 * comportamiento de desarrollo conserve el bootstrap esperado.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const dotenvConfigMock = vi.hoisted(() => vi.fn());

vi.mock('dotenv', () => ({
  default: {
    config: dotenvConfigMock
  }
}));

const backup = { ...process.env };

function restaurarEnv() {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, backup);
}

describe('configuracion (entorno)', () => {
  afterEach(() => {
    restaurarEnv();
    dotenvConfigMock.mockReset();
    vi.resetModules();
  });

  it('no carga dotenv cuando NODE_ENV es test', async () => {
    process.env.NODE_ENV = 'test';
    process.env.PORTAL_ALUMNO_URL = 'http://localhost:8080';
    process.env.PORTAL_ALUMNO_API_KEY = 'portal-key';

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.entorno).toBe('test');
    expect(dotenvConfigMock).not.toHaveBeenCalled();
  });

  it('aplica límites seguros a timeout y paginación configurables de Classroom', async () => {
    process.env.NODE_ENV = 'test';
    process.env.CLASSROOM_REQUEST_TIMEOUT_MS = '90000';
    process.env.CLASSROOM_MAX_PAGES = '0';

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.classroomRequestTimeoutMs).toBe(60_000);
    expect(configuracion.classroomMaxPages).toBe(1);
    expect(dotenvConfigMock).not.toHaveBeenCalled();
  });

  it('usa la cuota máxima solo en docente-local y conserva cuota segura en otros perfiles', async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.RATE_LIMIT_LIMIT;
    delete process.env.RATE_LIMIT_CREDENCIALES_LIMIT;
    delete process.env.RATE_LIMIT_REFRESCO_LIMIT;
    process.env.EVALUAPRO_FLAVOR = 'docente-local';

    const { configuracion: local } = await import('../src/configuracion.js');

    expect(local.rateLimitLimit).toBe(10_000);
    expect(local.rateLimitCredencialesLimit).toBe(120);
    expect(local.rateLimitRefrescoLimit).toBe(600);

    vi.resetModules();
    process.env.EVALUAPRO_FLAVOR = 'portal-cloud';
    const { configuracion: cloud } = await import('../src/configuracion.js');
    expect(cloud.rateLimitLimit).toBe(5_000);
  });

  it('carga dotenv en desarrollo', async () => {
    process.env.NODE_ENV = 'development';

    const { configuracion } = await import('../src/configuracion.js');

    expect(configuracion.entorno).toBe('development');
    expect(dotenvConfigMock).toHaveBeenCalledTimes(1);
  });
});

/**
 * salud.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
// Pruebas del endpoint de salud.
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { crearApp } from '../src/app.js';

describe('salud', () => {
  it('responde con estado ok y metadata de DB', async () => {
    const app = crearApp();
    const respuesta = await request(app).get('/api/salud').expect(200);

    expect(respuesta.body.estado).toBe('ok');
    expect(respuesta.body.db).toEqual(
      expect.objectContaining({
        estado: expect.any(Number)
      })
    );
  });

  it('expone liveness y readiness', async () => {
    const app = crearApp();
    const live = await request(app).get('/api/salud/live').expect(200);
    expect(live.body).toEqual(
      expect.objectContaining({
        estado: 'ok',
        servicio: 'api-docente'
      })
    );

    const ready = await request(app).get('/api/salud/ready');
    expect([200, 503]).toContain(ready.status);
    expect(ready.body).toEqual(
      expect.objectContaining({
        dependencies: expect.objectContaining({
          sqlite: expect.objectContaining({
            status: expect.any(String),
            ready: expect.any(Boolean),
            state: expect.any(Number)
          })
        }),
        dependencias: expect.objectContaining({
          db: expect.objectContaining({
            estado: expect.any(Number),
            lista: expect.any(Boolean)
          })
        })
      })
    );
  });

  it('oculta la identidad E2E fuera de un proceso de prueba aislado y la expone solo con su runId', async () => {
    const app = crearApp();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('EVALUAPRO_E2E_BUILD', '0');
    vi.stubEnv('E2E_RUN_ID', '');
    try {
      const blocked = await request(app).get('/api/salud/e2e-identity').expect(404);
      expect(blocked.body.error.codigo).toBe('NO_ENCONTRADO');
    } finally {
      vi.unstubAllEnvs();
    }

    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('EVALUAPRO_E2E_BUILD', '1');
    vi.stubEnv('E2E_RUN_ID', 'run-salud-test-01');
    try {
      const identity = await request(app).get('/api/salud/e2e-identity').expect(200);
      expect(identity.headers['cache-control']).toBe('no-store');
      expect(identity.body).toEqual({ e2e: true, runId: 'run-salud-test-01' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('expone métricas en formato texto', async () => {
    const app = crearApp();
    const res = await request(app).get('/api/salud/metrics').expect(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(String(res.text)).toContain('evaluapro_http_requests_total');
    expect(String(res.text)).toContain('evaluapro_db_ready_state');
  });

  it('expone alias de métricas en /api/metrics', async () => {
    const app = crearApp();
    const res = await request(app).get('/api/metrics').expect(200);
    expect(String(res.headers['content-type'] || '')).toContain('text/plain');
    expect(String(res.text)).toContain('evaluapro_http_requests_total');
    expect(String(res.text)).toContain('evaluapro_omr_stage_duration_ms');
    expect(String(res.text)).toContain('evaluapro_omr_pipeline_total');
  });

  it('expone version en /api/version', async () => {
    const app = crearApp();
    const res = await request(app).get('/api/version').expect(200);
    expect(res.body).toEqual(
      expect.objectContaining({
        name: expect.any(String),
        version: expect.any(String),
        displayVersion: expect.any(String),
        omr: expect.objectContaining({
          contractId: 'omr-canonical-1.0.0',
          templateVersion: 4,
          displayLabel: 'OMR · 1.1.0-dev.1',
          oldVersionsOperational: false
        }),
        build: expect.objectContaining({
          id: null,
          commit: expect.any(String),
          generatedAt: expect.any(String)
        })
      })
    );
  });

  it('expone el commit de build instalado antes que el SHA del proceso', async () => {
    const commit = 'a'.repeat(40);
    vi.stubEnv('EVALUAPRO_BUILD_COMMIT', commit);
    try {
      const app = crearApp();
      const res = await request(app).get('/api/version').expect(200);
      expect(res.body.build.commit).toBe(commit);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('expone version-info con repositorio y tecnologías', async () => {
    const app = crearApp();
    const res = await request(app).get('/api/salud/version-info').expect(200);
    expect(res.body).toEqual(
      expect.objectContaining({
        app: expect.objectContaining({
          name: expect.any(String),
          version: expect.any(String),
          displayVersion: expect.any(String)
        }),
        repositoryUrl: expect.any(String),
        technologies: expect.any(Array),
        omr: expect.objectContaining({
          contractId: 'omr-canonical-1.0.0',
          templateVersion: 4,
          displayLabel: 'OMR · 1.1.0-dev.1',
          oldVersionsOperational: false
        })
      })
    );
    expect(String(res.body.repositoryUrl)).toContain('github.com');
    expect(Array.isArray(res.body.technologies)).toBe(true);
    if (res.body.technologies.length > 0) {
      expect(res.body.technologies[0]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          label: expect.any(String),
          logoUrl: expect.any(String)
        })
      );
    }
  });
});


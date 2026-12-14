/**
 * dashboard-ui.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = path.resolve(process.cwd());
const dashboardHtml = fs.readFileSync(path.join(root, 'scripts', 'dashboard.html'), 'utf8');
const dashboardManifest = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'dashboard.webmanifest'), 'utf8'));

function createServiceWorkerMock() {
  const registration = {
    waiting: null,
    installing: null,
    update: () => Promise.resolve(),
    addEventListener() {}
  };
  return {
    controller: null,
    register: () => Promise.resolve(registration),
    addEventListener() {},
    getRegistrations: () => Promise.resolve([])
  };
}

function createJsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    text: async () => JSON.stringify(payload)
  };
}

function createFetchMock(routes) {
  return async (input) => {
    const url = typeof input === 'string' ? input : String(input?.url || '');
    const parsed = new URL(url, 'http://127.0.0.1:4519/');
    const handler = routes[parsed.pathname];
    if (!handler) {
      return createJsonResponse({}, 200);
    }
    const payload = typeof handler === 'function' ? await handler(parsed) : handler;
    return createJsonResponse(payload, 200);
  };
}

async function renderDashboard(routes) {
  const virtualConsole = new VirtualConsole();
  const jsdomErrors = [];
  virtualConsole.on('jsdomError', (error) => {
    jsdomErrors.push(error);
  });

  const dom = new JSDOM(dashboardHtml, {
    runScripts: 'dangerously',
    resources: 'usable',
    url: 'http://127.0.0.1:4519/',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.fetch = createFetchMock(routes);
      window.navigator.serviceWorker = createServiceWorkerMock();
      window.matchMedia = window.matchMedia || (() => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {}
      }));
    }
  });

  await new Promise((resolve) => setTimeout(resolve, 120));
  if (jsdomErrors.length > 0) {
    throw jsdomErrors[0];
  }
  return dom;
}

async function renderDashboardWithSetup(routes, setup) {
  const virtualConsole = new VirtualConsole();
  const jsdomErrors = [];
  virtualConsole.on('jsdomError', (error) => {
    jsdomErrors.push(error);
  });

  const dom = new JSDOM(dashboardHtml, {
    runScripts: 'dangerously',
    resources: 'usable',
    url: 'http://127.0.0.1:4519/',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.fetch = createFetchMock(routes);
      window.navigator.serviceWorker = createServiceWorkerMock();
      window.matchMedia = window.matchMedia || (() => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {}
      }));
      if (typeof setup === 'function') setup(window);
    }
  });

  await new Promise((resolve) => setTimeout(resolve, 160));
  if (jsdomErrors.length > 0) {
    throw jsdomErrors[0];
  }
  return dom;
}

function text(dom, id) {
  return dom.window.document.getElementById(id)?.textContent?.trim() || '';
}

function envState(dom, env) {
  return dom.window.document.querySelector(`[data-env="${env}"] [data-state]`)?.textContent?.trim() || '';
}

function createRoutes({ status, health }) {
  return {
    '/api/status': status,
    '/api/health': health,
    '/manifest.webmanifest': dashboardManifest,
    '/api/install': {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0b' },
      dashboard: {
        mode: 'prod',
        modeConfig: 'prod',
        port: 4519,
        pid: 1234,
        startedAt: Date.now(),
        noOpen: true,
        verbose: false,
        fullLogs: false
      },
      paths: {
        root: 'V:\\Software\\Generador_Examenes_Universitarios_MERN\\sistema-evaluacion-universitaria',
        logFile: 'V:\\Software\\Generador_Examenes_Universitarios_MERN\\sistema-evaluacion-universitaria\\logs\\dashboard.log'
      },
      logs: {
        persistMode: 'important',
        enabled: true,
        flushMs: 1400,
        maxBytes: 2000000,
        keepFiles: 3
      },
      runtime: {
        nodeVersion: 'v24.12.0',
        platform: 'win32',
        arch: 'x64'
      }
    },
    '/api/update/status': {
      state: 'idle',
      channel: 'stable',
      currentVersion: '1.0.0',
      availableVersion: '',
      download: { bytesTotal: 0, bytesReceived: 0, percent: 0 }
    },
    '/api/logs': { entries: [] },
    '/api/events': { entries: [] },
    '/api/config': {
      autoRestart: false,
      showFullLogs: false,
      autoScroll: true,
      pauseUpdates: false,
      refreshForegroundMs: 3000,
      refreshBackgroundMs: 20000
    },
    '/api/repair/status': { needsRepair: false, issues: [], lastRun: null },
    '/api/repair/progress': {
      runId: '',
      state: 'idle',
      currentStep: '',
      percent: 0,
      steps: [],
      manualActions: [],
      issues: [],
      lastRun: null
    },
    '/api/mongo-express': { url: 'http://127.0.0.1:8081/', reachable: false, status: 0 }
  };
}

test('dashboard UI muestra PROD detectado con salud real y tareas separadas', async () => {
  const dom = await renderDashboard(createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0b' },
      root: 'V:\\Software\\Generador_Examenes_Universitarios_MERN\\sistema-evaluacion-universitaria',
      mode: 'prod',
      modeConfig: 'prod',
      port: 4519,
      node: 'v24.12.0',
      npm: '11.4.1',
      docker: '29.2.1',
      dockerDisplay: '29.2.1',
      stackDisplay: 'Stack Docker ya esta activo.',
      compose: {
        checkedAt: Date.now(),
        dev: { mongo_local: false, api_docente_local: false },
        prod: { mongo_local: true, api_docente_prod: true, web_docente_prod: true },
        error: ''
      },
      https: { mode: 'http-fallback', display: 'HTTP (fallback)' },
      dockerState: {
        state: 'ready',
        ready: true,
        version: '29.2.1',
        lastError: '',
        stack: { state: 'skipped', running: true, lastError: '' }
      },
      managedTasks: [],
      running: [],
      logSize: 0,
      rawSize: 0,
      config: {
        autoRestart: false,
        showFullLogs: false,
        autoScroll: true,
        pauseUpdates: false,
        refreshForegroundMs: 3000,
        refreshBackgroundMs: 20000
      }
    },
    health: {
      checkedAt: Date.now(),
      services: {
        mongoLocal: { ok: true, ms: 1 },
        apiDocente: { ok: true, status: 200, ms: 2 },
        apiPortal: { ok: false, error: 'Error', ms: 1 },
        webDocenteDev: { ok: false, error: 'Error', ms: 1 },
        webDocenteProd: { ok: true, status: 200, ms: 3 }
      }
    }
  }));

  assert.equal(text(dom, 'mode'), 'PROD');
  assert.equal(text(dom, 'running-count'), '1');
  assert.equal(text(dom, 'running'), '-');
  assert.equal(text(dom, 'running-chip'), 'Tareas: 0');
  assert.equal(text(dom, 'stack-real'), 'Arriba (2/2 OK)');
  assert.equal(text(dom, 'health-ok'), '2');
  assert.equal(text(dom, 'health-down'), '0');
  assert.equal(envState(dom, 'prod'), 'Detectado');
  assert.equal(text(dom, 'alert-title'), 'Sin alertas activas');
  assert.ok(text(dom, 'alert-message').includes('Servicios monitoreados'));
  assert.equal(dom.window.document.querySelectorAll('#version-chip').length, 1);
  assert.equal(text(dom, 'version-chip'), 'v1.0.0b');

  dom.window.close();
});

test('dashboard normaliza la cadencia antigua y elimina la rafaga post-accion', async () => {
  const statusCalls = { total: 0 };
  const intervalos = [];
  const routes = createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.2.34' }, mode: 'none', modeConfig: 'none', port: 4519,
      managedTasks: [], running: [], config: { refreshForegroundMs: 3000, refreshBackgroundMs: 20000 }
    },
    health: { services: {} }
  });
  routes['/api/status'] = async () => {
    statusCalls.total += 1;
    return {
      app: { name: 'evaluapro', version: '1.2.34' }, mode: 'none', modeConfig: 'none', port: 4519,
      managedTasks: [], running: [], config: { refreshForegroundMs: 3000, refreshBackgroundMs: 20000 }
    };
  };
  const dom = await renderDashboardWithSetup(routes, (window) => {
    window.document.hasFocus = () => true;
    const intervaloOriginal = window.setInterval.bind(window);
    window.setInterval = (callback, delay, ...args) => {
      intervalos.push(Number(delay));
      return intervaloOriginal(callback, delay, ...args);
    };
  });
  try {
    const foreground = dom.window.document.getElementById('refresh-foreground-ms');
    const background = dom.window.document.getElementById('refresh-background-ms');
    assert.equal(foreground.value, '30000');
    assert.equal(background.value, '60000');
    assert.equal(text(dom, 'refresh-foreground-current'), '30s');
    assert.equal(text(dom, 'refresh-background-current'), '60s');
    assert.equal(statusCalls.total, 1, 'el arranque hace una sola lectura inicial de estado');
    assert.ok(intervalos.includes(30000), `el sondeo visible usa el mínimo de 30 segundos; intervalos=${JSON.stringify(intervalos)}`);
    assert.ok(intervalos.includes(60000), 'los sondeos auxiliares y la salud esperan al menos un minuto cuando están ociosos');
    assert.equal(intervalos.includes(12000), true, 'el timer de progreso del actualizador solo consulta cada 12 s si una operación está activa');
    assert.equal(intervalos.includes(3000), false, 'no conserva la cadencia anterior de 3 segundos');

    const pulso = dashboardHtml.match(/function programarPulsoRefresco\(\)\s*\{([^}]*)\}/)?.[1] || '';
    assert.match(pulso, /refrescarTrasAccion\(\);/);
    assert.doesNotMatch(pulso, /setTimeout\(/, 'una acción no programa solicitudes repetidas');
    assert.match(dashboardHtml, /const HEALTH_CHECK_MS = 60 \* 1000;/);
    assert.match(dashboardHtml, /await refrescarSalud\(false\);/, 'el ciclo periódico reutiliza salud y no la fuerza en cada sondeo');
    assert.doesNotMatch(dashboardHtml.match(/async function ejecutarAccionHub\([\s\S]*?\n    }/)?.[0] || '', /refrescarSalud\(true\)/, 'la acción no duplica la lectura de salud posterior al estado');
    assert.match(dashboardHtml, /state\.statusRequestInFlight = true;/);
    assert.match(dashboardHtml, /state\.lifecycleStatusRequestInFlight = true;/);
    assert.match(dashboardHtml, /state\.continuityStatusRequestInFlight = true;/);
    assert.match(dashboardHtml, /state\.updateStatusRequestInFlight = true;/);
    assert.match(dashboardHtml, /const intervaloMinimo = operacionActiva \? UPDATE_ACTIVO_POLL_MS : ESTADO_AUXILIAR_POLL_MS;/);
  } finally {
    dom.window.close();
  }
});

test('dashboard UI publica estado observable PWA endurecido', async () => {
  const dom = await renderDashboard(createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0b' },
      running: [],
      mode: 'prod',
      modeConfig: 'prod',
      installationState: { state: 'ok', issues: [] },
      shortcutState: { state: 'ok', missing: [] },
      pwaPolicy: {
        installable: true,
        launcherPreferred: true,
        offlineCapable: false,
        manifestId: '/pwa/evaluapro/dashboard-local',
        startUrl: '/#tab=main&source=pwa'
      }
    },
    health: { services: {} }
  }));

  try {
    assert.ok(dom.window.__EVALUAPRO_PWA__);
    assert.equal(dom.window.__EVALUAPRO_PWA__.manifestId, '/pwa/evaluapro/dashboard-local');
    assert.equal(dom.window.document.documentElement.dataset.pwaMode, 'browser');
    assert.equal(dom.window.document.documentElement.dataset.pwaLegacy, '0');
  } finally {
    dom.window.close();
  }
});

test('dashboard UI eleva alerta principal cuando falla la salud real', async () => {
  const dom = await renderDashboard(createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0b' },
      root: 'V:\\Software\\Generador_Examenes_Universitarios_MERN\\sistema-evaluacion-universitaria',
      mode: 'prod',
      modeConfig: 'prod',
      port: 4519,
      node: 'v24.12.0',
      npm: '11.4.1',
      docker: '29.2.1',
      dockerDisplay: '29.2.1',
      stackDisplay: 'Stack Docker ya esta activo.',
      compose: {
        checkedAt: Date.now(),
        dev: { mongo_local: false, api_docente_local: false },
        prod: { mongo_local: true, api_docente_prod: true, web_docente_prod: true },
        error: ''
      },
      https: { mode: 'http-fallback', display: 'HTTP (fallback)' },
      dockerState: {
        state: 'ready',
        ready: true,
        version: '29.2.1',
        lastError: '',
        stack: { state: 'skipped', running: true, lastError: '' }
      },
      managedTasks: [],
      running: [],
      logSize: 0,
      rawSize: 0,
      config: {
        autoRestart: false,
        showFullLogs: false,
        autoScroll: true,
        pauseUpdates: false,
        refreshForegroundMs: 3000,
        refreshBackgroundMs: 20000
      }
    },
    health: {
      checkedAt: Date.now(),
      services: {
        mongoLocal: { ok: true, ms: 1 },
        apiDocente: { ok: false, error: 'timeout', ms: 1200 },
        apiPortal: { ok: false, error: 'Error', ms: 1 },
        webDocenteDev: { ok: false, error: 'Error', ms: 1 },
        webDocenteProd: { ok: true, status: 200, ms: 3 }
      }
    }
  }));

  assert.equal(text(dom, 'stack-real'), 'Parcial (1/2 OK)');
  assert.equal(text(dom, 'health-ok'), '1');
  assert.equal(text(dom, 'health-down'), '1');
  assert.equal(text(dom, 'alert-title'), 'Error detectado');
  assert.ok(text(dom, 'alert-message').includes('API docente'));

  dom.window.close();
});

test('dashboard UI sincroniza tema con preferencia auto/light/dark compartida', async () => {
  const dom = await renderDashboardWithSetup(createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0b' },
      root: 'C:\\EvaluaPro',
      mode: 'prod',
      modeConfig: 'prod',
      port: 4519,
      node: 'v24.12.0',
      npm: '11.4.1',
      docker: '29.2.1',
      dockerDisplay: '29.2.1',
      stackDisplay: 'Stack Docker listo.',
      compose: { checkedAt: Date.now(), dev: {}, prod: {}, error: '' },
      https: { mode: 'http-fallback', display: 'HTTP' },
      dockerState: { state: 'ready', ready: true, version: '29.2.1', lastError: '', stack: { state: 'skipped', running: true, lastError: '' } },
      managedTasks: [],
      running: [],
      logSize: 0,
      rawSize: 0,
      config: {
        autoRestart: false,
        showFullLogs: false,
        autoScroll: true,
        pauseUpdates: false,
        refreshForegroundMs: 3000,
        refreshBackgroundMs: 20000
      }
    },
    health: {
      checkedAt: Date.now(),
      services: {
        mongoLocal: { ok: true, ms: 1 },
        apiDocente: { ok: true, status: 200, ms: 2 },
        apiPortal: { ok: true, status: 200, ms: 2 },
        webDocenteDev: { ok: false, error: 'Error', ms: 1 },
        webDocenteProd: { ok: true, status: 200, ms: 3 }
      }
    }
  }), (window) => {
    window.localStorage.setItem('ep.theme.preference', 'auto');
    window.matchMedia = () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {}
    });
  });

  const btn = dom.window.document.getElementById('theme-toggle');
  assert.ok(btn?.textContent?.includes('Auto'));
  btn?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(dom.window.localStorage.getItem('ep.theme.preference'), 'light');
  btn?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(dom.window.localStorage.getItem('ep.theme.preference'), 'dark');
  dom.window.close();
});

test('dashboard UI recupera el foco en la pestana activa tras recarga', async () => {
  const routes = createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0b' },
      root: 'V:\\Software\\Generador_Examenes_Universitarios_MERN\\sistema-evaluacion-universitaria',
      mode: 'prod',
      modeConfig: 'prod',
      port: 4519,
      node: 'v24.12.0',
      npm: '11.4.1',
      docker: '29.2.1',
      dockerDisplay: '29.2.1',
      stackDisplay: 'Stack Docker ya esta activo.',
      compose: {
        checkedAt: Date.now(),
        dev: { mongo_local: false, api_docente_local: false },
        prod: { mongo_local: true, api_docente_prod: true, web_docente_prod: true },
        error: ''
      },
      https: { mode: 'http-fallback', display: 'HTTP (fallback)' },
      dockerState: {
        state: 'ready',
        ready: true,
        version: '29.2.1',
        lastError: '',
        stack: { state: 'skipped', running: true, lastError: '' }
      },
      managedTasks: [],
      running: [],
      logSize: 0,
      rawSize: 0,
      config: {
        autoRestart: false,
        showFullLogs: false,
        autoScroll: true,
        pauseUpdates: false,
        refreshForegroundMs: 3000,
        refreshBackgroundMs: 20000
      }
    },
    health: {
      checkedAt: Date.now(),
      services: {
        mongoLocal: { ok: true, ms: 1 },
        apiDocente: { ok: true, status: 200, ms: 2 },
        apiPortal: { ok: false, error: 'Error', ms: 1 },
        webDocenteDev: { ok: false, error: 'Error', ms: 1 },
        webDocenteProd: { ok: true, status: 200, ms: 3 }
      }
    }
  });

  const dom = await renderDashboardWithSetup(routes, (window) => {
    window.sessionStorage.setItem('seuDashboardReloadFocusGuard', String(Date.now()));
  });

  try {
    assert.equal(dom.window.document.activeElement?.id, 'tab-main');
  } finally {
    dom.window.close();
  }
});

test('dashboard UI muestra Actualizar y abre el flujo de update al detectar una versión', async () => {
  let checkCalls = 0;
  let downloadCalls = 0;
  let applyCalls = 0;
  const routes = createRoutes({
    status: {
      app: { name: 'evaluapro', version: '1.0.0', displayVersion: '1.0.0' },
      running: [],
      mode: 'prod',
      modeConfig: 'prod',
      installationState: { state: 'ok', issues: [] },
      shortcutState: { state: 'ok', missing: [] },
      pwaPolicy: { installable: false, launcherPreferred: true, offlineCapable: false },
      config: { autoRestart: false, showFullLogs: false, autoScroll: true, pauseUpdates: false, refreshForegroundMs: 3000, refreshBackgroundMs: 20000 }
    },
    health: { services: {} }
  });
  routes['/api/update/status'] = {
    state: 'available',
    channel: 'stable',
    currentVersion: '1.0.0',
    availableVersion: '1.1.0',
    download: { bytesTotal: 0, bytesReceived: 0, percent: 0 }
  };
  routes['/api/update/download'] = () => {
    downloadCalls += 1;
    return routes['/api/update/status'];
  };
  routes['/api/update/check'] = () => {
    checkCalls += 1;
    return routes['/api/update/status'];
  };
  routes['/api/update/apply'] = () => {
    applyCalls += 1;
    return routes['/api/update/status'];
  };

  const dom = await renderDashboard(routes);
  try {
    const toastAction = dom.window.document.querySelector('[data-id="update-available-1.1.0"] [data-toast-action]');
    assert.equal(toastAction?.textContent, 'Actualizar');
    toastAction?.click();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(checkCalls, 1);
    assert.equal(downloadCalls, 1);
    assert.equal(applyCalls, 0);
    assert.equal(dom.window.document.getElementById('tab-status')?.classList.contains('active'), true);
    assert.equal(dom.window.document.getElementById('panel-status')?.hidden, false);
    assert.equal(dom.window.document.getElementById('update-download-btn')?.textContent?.trim(), 'Actualizar');
  } finally {
    dom.window.close();
  }
});

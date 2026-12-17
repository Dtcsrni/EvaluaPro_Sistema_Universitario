/**
 * update-manager.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { compareSemver, createUpdateManager, selectLatestRelease } from '../update-manager.mjs';

function releaseManifest(version, flavorId = 'docente-local', assetName = `EvaluaPro-InstallerHub-${flavorId}-v${version}.exe`) {
  return {
    version, hubVersion: version, appVersion: version, build: { version },
    flavors: [{ flavorId, assetName, sha256AssetName: `${assetName}.sha256` }]
  };
}

function release(tag, assets, version = tag.replace(/^(?:hub-)?v/i, '')) {
  const installer = assets.find((asset) => /^EvaluaPro-InstallerHub-docente-local.*\.exe$/i.test(asset.name || ''));
  const manifest = releaseManifest(version, 'docente-local', installer?.name || `EvaluaPro-InstallerHub-docente-local-v${version}.exe`);
  return {
    tag_name: tag, prerelease: /-/.test(version), assets: [...assets,
      { name: 'EvaluaPro-release-manifest.json', browser_download_url: 'https://example/manifest.json' }],
    __manifest: manifest
  };
}

test('compareSemver respeta precedence con prerelease', () => {
  assert.equal(compareSemver('1.0.0', '1.0.0-beta.1') > 0, true);
  assert.equal(compareSemver('1.2.0', '1.10.0') < 0, true);
  assert.equal(compareSemver('2.0.0-alpha.2', '2.0.0-alpha.10') < 0, true);
});

test('selectLatestRelease acepta tags hub-v y omite tags app-v', () => {
  const pick = selectLatestRelease([
    {
      tag_name: 'app-v1.2.11',
      prerelease: false,
      assets: [{ name: 'EvaluaPro-InstallerHub-docente-local-v1.2.11.exe', browser_download_url: 'https://example/app.exe' }]
    },
    release('hub-v1.2.10', [
        { name: 'EvaluaPro-InstallerHub-docente-local-v1.2.10.exe', browser_download_url: 'https://example/hub.exe' },
        { name: 'EvaluaPro-InstallerHub-docente-local-v1.2.10.exe.sha256', browser_download_url: 'https://example/hub.exe.sha256' }
      ])
  ], '1.2.8', { channel: 'stable', includePrerelease: false, flavorId: 'docente-local' });

  assert.equal(pick.found, true);
  assert.equal(pick.candidate.version, '1.2.10');
  assert.equal(pick.candidate.installerUrl, 'https://example/hub.exe');
});

test('selectLatestRelease detecta error por asset faltante', () => {
  const pick = selectLatestRelease([release('v1.1.0', [{ name: 'otro.exe', browser_download_url: 'http://example/otro.exe' }])], '1.0.0', { assetName: 'EvaluaPro-InstallerHub-docente-local.exe', flavorId: 'docente-local' });

  assert.equal(pick.found, false);
  assert.match(String(pick.error || ''), /no incluye asset requerido/i);
});

test('selectLatestRelease reporta local-ahead-of-official y nunca propone downgrade', () => {
  const pick = selectLatestRelease([release('v1.1.1', [{ name: 'EvaluaPro-InstallerHub-docente-local.exe', browser_download_url: 'http://example/installer.exe' }])], '1.1.6', { channel: 'stable', includePrerelease: false });

  assert.equal(pick.found, false);
  assert.equal(pick.assessment, 'local-ahead-of-official');
});

test('selectLatestRelease conserva app y Hub independientes y bloquea downgrade de app aunque el Hub avance', () => {
  const candidate = release('hub-v1.4.0', [{
    name: 'EvaluaPro-InstallerHub-docente-local-v1.4.0.exe', browser_download_url: 'https://example/hub.exe'
  }]);
  candidate.__manifest.appVersion = '1.2.0';
  const pick = selectLatestRelease([candidate], '1.3.0', {
    currentAppVersion: '1.3.0', currentHubVersion: '1.3.0', flavorId: 'docente-local'
  });
  assert.equal(pick.found, false);
  assert.equal(pick.assessment, 'local-ahead-of-official');
});

test('selectLatestRelease presenta appVersion y hubVersion del manifiesto por separado', () => {
  const candidate = release('hub-v2.0.0', [{
    name: 'EvaluaPro-InstallerHub-docente-local-v2.0.0.exe', browser_download_url: 'https://example/hub.exe'
  }]);
  candidate.__manifest.appVersion = '1.5.0';
  const pick = selectLatestRelease([candidate], '1.4.0', {
    currentAppVersion: '1.4.0', currentHubVersion: '1.9.0', flavorId: 'docente-local'
  });
  assert.equal(pick.found, true);
  assert.equal(pick.candidate.appVersion, '1.5.0');
  assert.equal(pick.candidate.version, '1.5.0');
  assert.equal(pick.candidate.hubVersion, '2.0.0');
});

test('check falla cerrado si no puede determinar la versión local del Hub', async () => {
  let fetched = false;
  const manager = createUpdateManager({
    getCurrentVersion: () => 'desconocida',
    fetchImpl: async () => { fetched = true; throw new Error('No debe consultar releases'); }
  });
  const status = await manager.check();
  assert.equal(status.state, 'error');
  assert.equal(status.releaseAssessment, 'local-version-unknown');
  assert.equal(fetched, false);
});

test('selectLatestRelease resuelve asset versionado por flavor cuando falta nombre legacy', () => {
  const pick = selectLatestRelease([release('v1.1.0', [
      { name: 'EvaluaPro-InstallerHub-docente-local-v1.1.0.exe', browser_download_url: 'http://example/versioned.exe' },
      { name: 'EvaluaPro-InstallerHub-docente-local-v1.1.0.exe.sha256', browser_download_url: 'http://example/versioned.exe.sha256' }
    ])], '1.0.0', { assetName: 'EvaluaPro-InstallerHub-docente-local.exe', flavorId: 'docente-local' });

  assert.equal(pick.found, true);
  assert.equal(String(pick.candidate?.installerUrl || '').includes('versioned.exe'), true);
  assert.equal(String(pick.candidate?.shaUrl || '').includes('versioned.exe.sha256'), true);
});

test('selectLatestRelease en canal beta solo acepta tags beta', () => {
  const releases = [
    release('v1.2.0-rc.1', [
      { name: 'EvaluaPro-InstallerHub-docente-local.exe', browser_download_url: 'http://example/rc.exe' }
    ]),
    release('v1.1.0-beta.3', [
      { name: 'EvaluaPro-InstallerHub-docente-local.exe', browser_download_url: 'http://example/beta.exe' }
    ]),
    release('v1.0.1', [
      { name: 'EvaluaPro-InstallerHub-docente-local.exe', browser_download_url: 'http://example/stable.exe' }
    ])
  ];

  const pickBeta = selectLatestRelease(releases, '1.0.0', {
    channel: 'beta',
    includePrerelease: true,
    assetName: 'EvaluaPro-InstallerHub-docente-local.exe'
  });
  assert.equal(pickBeta.found, true);
  assert.equal(pickBeta.candidate.version, '1.1.0-beta.3');

  const pickStable = selectLatestRelease(releases, '1.0.0', {
    channel: 'stable',
    includePrerelease: false,
    assetName: 'EvaluaPro-InstallerHub-docente-local.exe'
  });
  assert.equal(pickStable.found, true);
  assert.equal(pickStable.candidate.version, '1.0.1');
});

test('check carga diff-summary.json cuando existe en assets de release', async () => {
  const manager = createUpdateManager({
    owner: 'demo',
    repo: 'repo',
    flavorId: 'docente-local',
    channel: 'beta',
    includePrerelease: true,
    fetchImpl: async (url) => {
      const u = String(url || '');
      if (u.includes('/releases')) {
        return new Response(JSON.stringify([{
          tag_name: 'v1.1.0-beta.1',
          prerelease: true,
          html_url: 'http://example/release',
          body: 'notes',
          assets: [
            { name: 'EvaluaPro-InstallerHub-docente-local.exe', browser_download_url: 'http://example/installer.exe' },
            { name: 'EvaluaPro-InstallerHub-docente-local.exe.sha256', browser_download_url: 'http://example/installer.exe.sha256' },
            { name: 'diff-summary.json', browser_download_url: 'http://example/diff-summary.json' },
            { name: 'EvaluaPro-release-manifest.json', browser_download_url: 'http://example/manifest.json' }
          ]
        }]), { status: 200 });
      }
      if (u.includes('manifest.json')) {
        return new Response(JSON.stringify({
          version: '1.1.0-beta.1',
          hubVersion: '1.1.0-beta.1',
          appVersion: '1.1.0-beta.1',
          build: { version: '1.1.0-beta.1' },
          flavors: [{
            flavorId: 'docente-local',
            assetName: 'EvaluaPro-InstallerHub-docente-local.exe',
            sha256AssetName: 'EvaluaPro-InstallerHub-docente-local.exe.sha256'
          }]
        }), { status: 200 });
      }
      if (u.includes('diff-summary.json')) {
        return new Response(JSON.stringify({
          schemaVersion: 1,
          counts: { releaseRelevantFiles: 3 }
        }), { status: 200 });
      }
      return new Response('not-found', { status: 404 });
    }
  });

  const status = await manager.check();
  assert.equal(status.state, 'available');
  assert.equal(status.diffSummary?.schemaVersion, 1);
  assert.equal(status.diffSummary?.counts?.releaseRelevantFiles, 3);
});

test('check acepta /releases/latest y no ofrece una actualización solo por aumentar el tag del Hub', async () => {
  const hubVersion = '2.0.0';
  const manifest = {
    version: hubVersion, hubVersion, appVersion: '1.0.0', build: { version: hubVersion },
    flavors: [{ flavorId: 'docente-local', assetName: `EvaluaPro-InstallerHub-docente-local-v${hubVersion}.exe`, sha256AssetName: `EvaluaPro-InstallerHub-docente-local-v${hubVersion}.exe.sha256` }]
  };
  const manager = createUpdateManager({
    owner: 'demo', repo: 'repo', flavorId: 'docente-local',
    getCurrentVersion: () => hubVersion, getCurrentAppVersion: () => '1.0.0',
    feedUrl: 'https://example/releases/latest',
    fetchImpl: async (url) => String(url).includes('manifest')
      ? new Response(JSON.stringify(manifest), { status: 200 })
      : new Response(JSON.stringify({
        tag_name: `hub-v${hubVersion}`, prerelease: false, html_url: 'https://example/release',
        assets: [
          { name: `EvaluaPro-InstallerHub-docente-local-v${hubVersion}.exe`, browser_download_url: 'https://example/hub.exe' },
          { name: `EvaluaPro-InstallerHub-docente-local-v${hubVersion}.exe.sha256`, browser_download_url: 'https://example/hub.sha256' },
          { name: 'EvaluaPro-release-manifest.json', browser_download_url: 'https://example/manifest.json' }
        ]
      }), { status: 200 })
  });
  const status = await manager.check();
  assert.equal(status.state, 'idle');
  assert.equal(status.releaseAssessment, 'current');
});

test('check falla cerrado si el manifiesto falta o contradice el tag', async (t) => {
  for (const manifest of [null, { version: '1.0.0', hubVersion: '1.0.0', appVersion: '1.0.0', build: { version: '1.0.0' }, flavors: [] }]) {
    await t.test(manifest ? 'tag contradictorio' : 'manifiesto ausente', async () => {
      const manager = createUpdateManager({
        owner: 'demo', repo: 'repo', flavorId: 'docente-local', getCurrentVersion: () => '1.0.0',
        feedUrl: 'https://example/releases',
        fetchImpl: async (url) => String(url).includes('manifest')
          ? new Response(JSON.stringify(manifest), { status: 200 })
          : new Response(JSON.stringify([{
            tag_name: 'hub-v1.2.0', prerelease: false,
            assets: [{ name: 'EvaluaPro-release-manifest.json', browser_download_url: 'https://example/manifest.json' }]
          }]), { status: 200 })
      });
      const status = await manager.check();
      assert.equal(status.state, 'error');
      assert.equal(status.releaseAssessment, 'release-invalid');
    });
  }
});

test('download soporta reintentos y valida sha256', async () => {
  let calls = 0;
  const bytes = Buffer.from('installer-bytes', 'utf8');
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');

  const manager = createUpdateManager({
    fetchImpl: async (url) => {
      calls += 1;
      if (String(url).includes('.sha256')) {
        return new Response(`${sha}  EvaluaPro-InstallerHub-docente-local.exe`, { status: 200 });
      }
      if (String(url).includes('/installer')) {
        if (calls < 3) throw new Error('network down');
        return new Response(bytes, { status: 200, headers: { 'content-length': String(bytes.length) } });
      }
      return new Response('not-found', { status: 404 });
    },
    downloadRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-')),
    downloadRetries: 3,
    retryDelayMs: 1,
    requireSha256: true,
    flavorId: 'docente-local',
    assetName: 'EvaluaPro-InstallerHub-docente-local.exe',
    sha256AssetName: 'EvaluaPro-InstallerHub-docente-local.exe.sha256'
  });

  manager.setAvailableForTest({
    version: '1.3.0',
    assetUrl: 'http://test/installer',
    shaUrl: 'http://test/installer.sha256'
  });

  const status = await manager.download();
  assert.equal(status.state, 'ready');
  assert.equal(status.download.sha256Ok, true);
  assert.equal(fs.existsSync(status.download.filePath), true);
});

test('rechaza una firma incorrecta antes de detener servicios o aplicar el paquete', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xadiva-update-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const calls = [];
  const manager = createUpdateManager({
    flavorId: 'docente-local', downloadRoot: dir,
    fetchImpl: async () => new Response(Buffer.from('X')),
    verifyDownload: async () => { calls.push('verify'); throw new Error('Firma rechazada'); },
    preflightSync: async () => { calls.push('preflight'); return { ok: true }; },
    stopTasks: async () => { calls.push('stop'); return { ok: true }; },
    runInstaller: async () => { calls.push('install'); return { ok: true }; }
  });
  manager.setAvailableForTest({ version: '1.9.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const result = await manager.apply();
  assert.equal(result.state, 'error');
  assert.match(result.lastError, /Firma rechazada/);
  assert.deepEqual(calls, ['verify']);
});

test('apply ejecuta preflight -> stop -> install -> start -> health', async () => {
  const calls = [];
  const manager = createUpdateManager({
    flavorId: 'docente-local',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-')),
    preflightSync: async () => {
      calls.push('preflight');
      return { ok: true, backupOk: true, pushOk: true, pullOk: true, details: [] };
    },
    stopTasks: async () => {
      calls.push('stop');
      return { ok: true, runningBefore: ['dev'] };
    },
    runInstaller: async () => {
      calls.push('install');
      return { ok: true };
    },
    startTasks: async () => {
      calls.push('start');
      return { ok: true };
    },
    healthCheck: async (runningBefore) => {
      assert.deepEqual(runningBefore, ['dev']);
      calls.push('health');
      return { ok: true };
    }
  });

  manager.setAvailableForTest({ version: '1.9.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();

  assert.equal(status.state, 'idle');
  assert.deepEqual(calls, ['preflight', 'stop', 'install', 'start', 'health']);
});

test('SPEC-091 REQ-006: un fallo de salud revierte la instalación y valida la versión previa', async (t) => {
  const downloadRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-health-'));
  t.after(() => fs.rmSync(downloadRoot, { recursive: true, force: true }));
  let installed = false;
  let healthChecks = 0;
  const calls = [];
  const manager = createUpdateManager({
    getCurrentVersion: () => '1.0.0',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot,
    preflightSync: async () => ({ ok: true, backupOk: true }),
    stopTasks: async () => ({ ok: true, runningBefore: ['prod'] }),
    runInstaller: async () => {
      installed = true;
      calls.push('install');
      return { ok: true };
    },
    startTasks: async () => { calls.push('start'); return { ok: true }; },
    healthCheck: async () => {
      healthChecks += 1;
      calls.push(`health-${healthChecks}`);
      if (healthChecks === 1) {
        assert.equal(installed, true);
        return { ok: false, error: 'API docente no saludable.' };
      }
      installed = false;
      return { ok: true };
    },
    rollbackInstallation: async (context) => {
      calls.push('rollback');
      assert.equal(context.previousVersion, '1.0.0');
      assert.equal(context.failedVersion, '1.1.0');
      assert.deepEqual(context.runningBefore, ['prod']);
      installed = false;
      return { ok: true, version: '1.0.0' };
    }
  });
  manager.setAvailableForTest({ version: '1.1.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();
  assert.equal(status.state, 'error');
  assert.match(status.lastError, /API docente no saludable/);
  assert.equal(status.currentVersion, '1.0.0');
  assert.equal(status.recovery.phase, 'rolled-back');
  assert.equal(status.releaseAssessment, 'rolled-back');
  assert.deepEqual(calls, ['install', 'start', 'health-1', 'rollback', 'start', 'health-2']);
});

test('SPEC-091 REQ-006: informa explícitamente si falla la reversión automática', async (t) => {
  const downloadRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-rollback-fail-'));
  t.after(() => fs.rmSync(downloadRoot, { recursive: true, force: true }));
  const manager = createUpdateManager({
    getCurrentVersion: () => '1.0.0',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot,
    preflightSync: async () => ({ ok: true, backupOk: true }),
    runInstaller: async () => ({ ok: true }),
    healthCheck: async () => ({ ok: false, error: 'API docente no saludable.' }),
    rollbackInstallation: async () => ({ ok: false, error: 'Bundle anterior no disponible.' })
  });
  manager.setAvailableForTest({ version: '1.1.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();
  assert.equal(status.state, 'error');
  assert.equal(status.recovery.phase, 'rollback-failed');
  assert.match(status.lastError, /Bundle anterior no disponible/);
});

test('apply conserva el éxito del instalador cuando Windows solicita reinicio', async () => {
  const manager = createUpdateManager({
    getCurrentVersion: () => '1.0.0',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-')),
    preflightSync: async () => ({ ok: true }),
    stopTasks: async () => ({ ok: true, runningBefore: ['prod'] }),
    runInstaller: async () => ({ ok: true, restartRequired: true }),
    startTasks: async () => { assert.fail('El reinicio de Windows aún está pendiente'); },
    healthCheck: async () => { assert.fail('La salud se comprueba después del reinicio'); }
  });
  manager.setAvailableForTest({ version: '1.1.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();
  assert.equal(status.state, 'restart-required');
  assert.equal(status.lastError, '');
  assert.equal(status.restartRequired, true);
  assert.equal(status.currentVersion, '1.1.0');
});

test('apply informa cuando el instalador ya inició el reinicio de Windows', async () => {
  const manager = createUpdateManager({
    getCurrentVersion: () => '1.0.0',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-')),
    preflightSync: async () => ({ ok: true }),
    stopTasks: async () => ({ ok: true, runningBefore: ['prod'] }),
    runInstaller: async () => ({ ok: true, restartInitiated: true }),
    startTasks: async () => { assert.fail('El reinicio de Windows aún está pendiente'); },
    healthCheck: async () => { assert.fail('La salud se comprueba después del reinicio'); }
  });
  manager.setAvailableForTest({ version: '1.1.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();
  assert.equal(status.state, 'restart-required');
  assert.equal(status.lastError, '');
  assert.equal(status.restartRequired, false);
  assert.equal(status.restartInitiated, true);
});

test('apply bloquea instalación si falla preflight', async () => {
  let installed = false;
  const manager = createUpdateManager({
    flavorId: 'docente-local',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-')),
    preflightSync: async () => ({ ok: false, error: 'Falló push', backupOk: true, pushOk: false, pullOk: false, details: ['push:502'] }),
    runInstaller: async () => {
      installed = true;
      return { ok: true };
    }
  });

  manager.setAvailableForTest({ version: '1.8.0', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();

  assert.equal(status.state, 'error');
  assert.equal(installed, false);
  assert.match(String(status.lastError || ''), /push/i);
});

test('apply bloquea un instalador menor que la versión local antes de detener procesos', async () => {
  const calls = [];
  const manager = createUpdateManager({
    getCurrentVersion: () => '1.1.6',
    fetchImpl: async () => new Response(Buffer.from('X'), { status: 200 }),
    downloadRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'ep-update-')),
    stopTasks: async () => { calls.push('stop'); return { ok: true }; },
    runInstaller: async () => { calls.push('install'); return { ok: true }; }
  });

  manager.setAvailableForTest({ version: '1.1.1', assetUrl: 'data:application/octet-stream;base64,WA==' });
  await manager.download();
  const status = await manager.apply();

  assert.equal(status.state, 'error');
  assert.equal(status.releaseAssessment, 'local-ahead-of-official');
  assert.deepEqual(calls, []);
});

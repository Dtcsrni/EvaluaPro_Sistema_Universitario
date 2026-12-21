/**
 * update-manager
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { hashInstaller } from './release-integrity.mjs';

export function createDefaultUpdateState(currentVersion = '0.0.0') {
  return {
    state: 'idle',
    restartRequired: false,
    restartInitiated: false,
    flavorId: '',
    channel: 'stable',
    currentVersion: String(currentVersion || '0.0.0'),
    availableVersion: '',
    availableHubVersion: '',
    releaseAssessment: 'unknown',
    releaseUrl: '',
    notes: '',
    diffSummary: null,
    download: {
      bytesTotal: 0,
      bytesReceived: 0,
      percent: 0,
      filePath: '',
      sha256Ok: null
    },
    preflight: {
      backupOk: false,
      pushOk: false,
      pullOk: false,
      details: []
    },
    lastError: '',
    updatedAt: new Date().toISOString(),
    _assetUrl: '',
    _shaUrl: '',
    _diffSummaryUrl: ''
  };
}

function parseSemver(input) {
  const raw = String(input || '').trim().replace(/^(?:hub-)?v/i, '').split('+')[0];
  const m = raw.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.') : []
  };
}

function compareIdentifiers(a, b) {
  const na = /^\d+$/.test(a);
  const nb = /^\d+$/.test(b);
  if (na && nb) return Number(a) - Number(b);
  if (na) return -1;
  if (nb) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1;
  if (bPre.length === 0) return -1;
  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i += 1) {
    const ai = aPre[i];
    const bi = bPre[i];
    if (typeof ai === 'undefined') return -1;
    if (typeof bi === 'undefined') return 1;
    const cmp = compareIdentifiers(ai, bi);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

function hasBetaTag(version) {
  const parsed = parseSemver(version);
  if (!parsed || !Array.isArray(parsed.prerelease) || parsed.prerelease.length === 0) return false;
  return parsed.prerelease.some((part) => /beta/i.test(String(part || '')));
}

function shouldIncludeReleaseByChannel(channel, entry) {
  const normalized = String(channel || 'stable').trim().toLowerCase();
  const isPrerelease = Boolean(entry?.release?.prerelease);
  if (normalized === 'stable') {
    return !isPrerelease;
  }
  if (normalized === 'beta') {
    return hasBetaTag(entry?.version);
  }
  return true;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readStreamToFile(body, targetPath, onProgress = () => {}) {
  if (!body || typeof body.getReader !== 'function') {
    const buffer = Buffer.from(await new Response(body).arrayBuffer());
    fs.writeFileSync(targetPath, buffer);
    onProgress(buffer.length, buffer.length);
    return;
  }
  const file = fs.createWriteStream(targetPath);
  const reader = body.getReader();
  let received = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const chunk = Buffer.from(part.value);
      received += chunk.length;
      file.write(chunk);
      onProgress(received, chunk.length);
    }
  } finally {
    await new Promise((resolve, reject) => {
      file.on('error', reject);
      file.end(() => resolve());
    });
  }
}

function parseShaFromText(text) {
  const m = String(text || '').trim().match(/^[a-f0-9]{64}/i);
  return m ? m[0].toLowerCase() : '';
}

async function fetchReleaseManifest(fetchImpl, assetUrl) {
  if (!assetUrl) return null;
  const res = await fetchImpl(assetUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'EvaluaPro-Updater' }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchReleaseDiffSummary(fetchImpl, assetUrl) {
  if (!assetUrl) return null;
  const res = await fetchImpl(assetUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'EvaluaPro-Updater' }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const payload = await res.json();
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  return payload;
}

export function selectLatestRelease(releases, currentVersion, options = {}) {
  const includePrerelease = options.includePrerelease !== false;
  const channel = String(options.channel || '').trim().toLowerCase();
  const flavorId = String(options.flavorId || '').trim();
  const assetName = String(options.assetName || 'EvaluaPro-InstallerHub-docente-local.exe');
  const sha256AssetName = String(options.sha256AssetName || `${assetName}.sha256`);
  const currentAppVersion = String(options.currentAppVersion || currentVersion || '0.0.0');
  const currentHubVersion = String(options.currentHubVersion || currentVersion || '0.0.0');

  const list = Array.isArray(releases) ? releases : [];
  const candidates = list
    .map((release) => {
      const tagName = String(release?.tag_name || '').trim();
      const hubVersion = tagName.replace(/^(?:hub-)?v/i, '');
      const parsed = parseSemver(hubVersion);
      return { release, version: hubVersion, hubVersion, parsed };
    })
    .filter((entry) => entry.parsed)
    .filter((entry) => includePrerelease || !Boolean(entry.release?.prerelease))
    .filter((entry) => (channel ? shouldIncludeReleaseByChannel(channel, entry) : true))
    .sort((a, b) => compareSemver(b.version, a.version));

  if (candidates.length === 0) {
    return { found: false, error: '', assessment: 'no-compatible-release', candidate: null };
  }

  const top = candidates[0];
  const assets = Array.isArray(top.release?.assets) ? top.release.assets : [];
  const manifestAsset = assets.find((item) => String(item?.name || '') === 'EvaluaPro-release-manifest.json') || null;
  const manifest = top.release?.__manifest;
  const appVersion = String(manifest?.appVersion || '');
  const manifestHubVersion = String(manifest?.hubVersion || '');
  if (!manifestAsset || !manifest || !parseSemver(appVersion)
      || !parseSemver(manifestHubVersion)
      || compareSemver(manifestHubVersion, top.hubVersion) !== 0
      || String(manifest.version || '') !== manifestHubVersion
      || String(manifest.build?.version || '') !== manifestHubVersion
      || !Array.isArray(manifest.flavors)) {
    return { found: false, error: `Release ${top.hubVersion} tiene manifiesto ausente o incoherente.`, assessment: 'release-invalid', candidate: top };
  }
  const appComparison = compareSemver(appVersion, currentAppVersion);
  const hubComparison = compareSemver(top.hubVersion, currentHubVersion);
  if (appComparison < 0 || hubComparison < 0) {
    return { found: false, error: '', assessment: 'local-ahead-of-official', candidate: top };
  }
  if (appComparison === 0 && hubComparison === 0) {
    return { found: false, error: '', assessment: 'current', candidate: top };
  }
  let manifestFlavor = null;
  if (Array.isArray(top.release?.__manifestFlavors) && flavorId) {
    manifestFlavor = top.release.__manifestFlavors.find((item) => String(item?.flavorId || '') === flavorId) || null;
  }
  if (!manifestFlavor && flavorId) {
    manifestFlavor = manifest.flavors.find((item) => String(item?.flavorId || '') === flavorId) || null;
  }
  if (flavorId && !manifestFlavor) {
    return { found: false, error: `Release ${top.hubVersion} no incluye flavor ${flavorId} en el manifiesto.`, assessment: 'release-invalid', candidate: top };
  }
  if (flavorId && (!String(manifestFlavor?.assetName || '').trim()
      || !String(manifestFlavor?.sha256AssetName || '').trim())) {
    return { found: false, error: `Release ${top.hubVersion} tiene assets incompletos para ${flavorId}.`, assessment: 'release-invalid', candidate: top };
  }
  const effectiveAssetName = String(manifestFlavor?.assetName || assetName);
  const effectiveShaName = String(manifestFlavor?.sha256AssetName || sha256AssetName);
  const installer = assets.find((item) => String(item?.name || '') === effectiveAssetName) || null;
  const installerName = effectiveAssetName;
  if (!installer) {
    return {
      found: false,
      error: `Release ${top.version} no incluye asset requerido ${effectiveAssetName}.`,
      assessment: 'release-invalid',
      candidate: top
    };
  }

  const effectiveShaNameResolved = installerName ? `${installerName}.sha256` : effectiveShaName;
  const shaAsset = assets.find((item) => String(item?.name || '') === effectiveShaName) || assets.find((item) => String(item?.name || '') === effectiveShaNameResolved) || null;
  const diffSummaryAsset = assets.find((item) => String(item?.name || '') === 'diff-summary.json') || null;
  return {
    found: true,
    error: '',
    assessment: 'update-available',
    candidate: {
      version: appVersion,
      appVersion,
      hubVersion: top.hubVersion,
      releaseUrl: String(top.release?.html_url || ''),
      notes: String(top.release?.body || ''),
      installerUrl: String(installer?.browser_download_url || ''),
      shaUrl: shaAsset ? String(shaAsset?.browser_download_url || '') : '',
      prerelease: Boolean(top.release?.prerelease),
      flavorId: manifestFlavor ? String(manifestFlavor.flavorId || flavorId) : flavorId,
      manifestUrl: manifestAsset ? String(manifestAsset?.browser_download_url || '') : '',
      diffSummaryUrl: diffSummaryAsset ? String(diffSummaryAsset?.browser_download_url || '') : ''
    }
  };
}

export function createUpdateManager(opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch;
  const logger = typeof opts.logger === 'function' ? opts.logger : (() => {});
  const getCurrentVersion = typeof opts.getCurrentVersion === 'function' ? opts.getCurrentVersion : (() => '0.0.0');
  const getNowIso = typeof opts.getNowIso === 'function' ? opts.getNowIso : (() => new Date().toISOString());
  const statePath = String(opts.statePath || '');
  const config = {
    owner: String(opts.owner || ''),
    repo: String(opts.repo || ''),
    flavorId: String(opts.flavorId || ''),
    channel: String(opts.channel || 'stable'),
    assetName: String(opts.assetName || 'EvaluaPro-InstallerHub-docente-local.exe'),
    sha256AssetName: String(opts.sha256AssetName || `${String(opts.assetName || 'EvaluaPro-InstallerHub-docente-local.exe')}.sha256`),
    requireSha256: Boolean(opts.requireSha256),
    feedUrl: String(opts.feedUrl || ''),
    checkRetries: Number(opts.checkRetries || 2),
    downloadRetries: Number(opts.downloadRetries || 2),
    retryDelayMs: Number(opts.retryDelayMs || 300),
    downloadRoot: String(opts.downloadRoot || path.resolve(process.cwd(), 'logs', 'updates'))
  };
  const getCurrentAppVersion = typeof opts.getCurrentAppVersion === 'function' ? opts.getCurrentAppVersion : getCurrentVersion;

  let activeDownloadController = null;
  let state = createDefaultUpdateState(getCurrentVersion());
  state.channel = config.channel;
  state.flavorId = config.flavorId;

  function persistState() {
    if (!statePath) return;
    try {
      fs.mkdirSync(path.dirname(statePath), { recursive: true });
      fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
    } catch {
      // ignore
    }
  }

  function setState(patch) {
    state = {
      ...state,
      ...patch,
      updatedAt: getNowIso()
    };
    persistState();
    if (typeof opts.onStateChange === 'function') {
      try { opts.onStateChange(getStatus()); } catch {}
    }
  }

  function getStatus() {
    return JSON.parse(JSON.stringify(state));
  }

  async function fetchWithRetry(url, init, retries = 1) {
    let attempt = 0;
    let lastError = null;
    while (attempt <= retries) {
      attempt += 1;
      try {
        const res = await fetchImpl(url, init);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res;
      } catch (error) {
        lastError = error;
        if (attempt > retries + 1) break;
        if (attempt <= retries) await delay(config.retryDelayMs);
      }
    }
    throw lastError || new Error('FETCH_FAILED');
  }

  function resolveReleasesUrl() {
    if (config.feedUrl) return config.feedUrl;
    if (!config.owner || !config.repo) {
      throw new Error('No se configuro owner/repo para releases.');
    }
    return `https://api.github.com/repos/${config.owner}/${config.repo}/releases`;
  }

  async function check() {
    const currentVersion = getCurrentVersion();
    const currentAppVersion = getCurrentAppVersion();
    if (!parseSemver(currentVersion) || !parseSemver(currentAppVersion)) {
      setState({
        state: 'error',
        currentVersion: String(currentVersion || 'desconocida'),
        releaseAssessment: 'local-version-unknown',
        lastError: 'No se pudo determinar una versión confiable de la app o del Installer Hub; se bloquea la propuesta de actualización.'
      });
      return getStatus();
    }
    setState({
      state: 'checking',
      currentVersion,
      availableVersion: '',
      availableHubVersion: '',
      releaseAssessment: 'unknown',
      lastError: '',
      _assetUrl: '',
      _shaUrl: '',
      _diffSummaryUrl: ''
    });

    try {
      const releasesUrl = resolveReleasesUrl();
      const response = await fetchWithRetry(releasesUrl, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'EvaluaPro-Updater' }
      }, config.checkRetries);
      const payload = await response.json();
      const releases = Array.isArray(payload) ? payload : (payload && typeof payload === 'object' ? [payload] : []);
      const enriched = [];
      for (const release of releases) {
        const assets = Array.isArray(release?.assets) ? release.assets : [];
        const manifestAsset = assets.find((item) => String(item?.name || '') === 'EvaluaPro-release-manifest.json');
        if (opts.officialAsset) {
          if (release.draft || release.prerelease || !/^hub-v[0-9]+\.[0-9]+\.[0-9]+$/.test(release.tag_name)) continue;
          const version = release.tag_name.slice(5);
          delete release.__manifest;
          delete release.__manifestFlavors;
          release.assets = assets.filter(asset => {
            try { return asset.browser_download_url === opts.officialAsset(version, asset.name); }
            catch { return false; }
          });
          if (!release.assets.includes(manifestAsset)) {
            enriched.push(release);
            continue;
          }
        }
        if (manifestAsset) {
          try {
            const manifest = await fetchReleaseManifest(fetchImpl, String(manifestAsset.browser_download_url || ''));
            if (manifest && typeof manifest === 'object' && !Array.isArray(manifest)) {
              release.__manifest = manifest;
            }
            if (Array.isArray(manifest?.flavors)) {
              release.__manifestFlavors = manifest.flavors;
            }
          } catch {}
        }
        enriched.push(release);
      }
      const pick = selectLatestRelease(enriched, currentVersion, {
        flavorId: config.flavorId,
        channel: config.channel,
        includePrerelease: config.channel !== 'stable',
        currentAppVersion,
        currentHubVersion: currentVersion,
        assetName: config.assetName,
        sha256AssetName: config.sha256AssetName
      });

      if (!pick.found && pick.error) {
        setState({ state: 'error', releaseAssessment: pick.assessment || 'release-invalid', lastError: pick.error });
        return getStatus();
      }

      if (!pick.found) {
        setState({
          state: 'idle',
          availableVersion: '',
          availableHubVersion: '',
          releaseUrl: '',
          notes: '',
          diffSummary: null,
          releaseAssessment: pick.assessment || 'no-compatible-release',
          lastError: ''
        });
        return getStatus();
      }

      const candidate = pick.candidate;
      let diffSummary = null;
      if (candidate.diffSummaryUrl) {
        try {
          diffSummary = await fetchReleaseDiffSummary(fetchImpl, candidate.diffSummaryUrl);
        } catch {
          diffSummary = null;
        }
      }
      setState({
        state: 'available',
        flavorId: String(candidate.flavorId || config.flavorId || ''),
        availableVersion: String(candidate.version || ''),
        availableHubVersion: String(candidate.hubVersion || ''),
        releaseUrl: String(candidate.releaseUrl || ''),
        notes: String(candidate.notes || ''),
        diffSummary,
        releaseAssessment: 'update-available',
        lastError: '',
        download: { ...state.download, percent: 0, bytesReceived: 0, bytesTotal: 0, filePath: '', sha256Ok: null },
        _assetUrl: String(candidate.installerUrl || ''),
        _shaUrl: String(candidate.shaUrl || ''),
        _diffSummaryUrl: String(candidate.diffSummaryUrl || '')
      });
      return getStatus();
    } catch (error) {
      setState({ state: 'error', releaseAssessment: 'release-invalid', lastError: String(error?.message || error || 'No se pudo consultar releases.') });
      return getStatus();
    }
  }

  function cancel() {
    if (activeDownloadController) {
      try { activeDownloadController.abort(); } catch {}
      activeDownloadController = null;
      setState({ state: 'idle', lastError: 'Descarga cancelada por usuario.' });
      return true;
    }
    return false;
  }

  async function download() {
    if (!state._assetUrl) {
      await check();
      if (!state._assetUrl) return getStatus();
    }

    const version = String(state.availableVersion || 'unknown');
    const targetDir = path.join(config.downloadRoot, `${version}-${state.availableHubVersion || version}`);
    const targetFile = path.join(targetDir, config.assetName);
    fs.mkdirSync(targetDir, { recursive: true });

    const controller = new AbortController();
    activeDownloadController = controller;

    setState({
      state: 'downloading',
      lastError: '',
      download: { ...state.download, bytesTotal: 0, bytesReceived: 0, percent: 0, filePath: targetFile, sha256Ok: null }
    });

    try {
      const response = await fetchWithRetry(state._assetUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'EvaluaPro-Updater' }
      }, config.downloadRetries);

      const contentLength = Number(response.headers.get('content-length') || 0);
      await readStreamToFile(response.body, targetFile, (received) => {
        const pct = contentLength > 0 ? Math.min(100, Math.round((received / contentLength) * 100)) : 0;
        setState({
          download: {
            ...state.download,
            bytesTotal: contentLength,
            bytesReceived: received,
            percent: pct,
            filePath: targetFile,
            sha256Ok: state.download.sha256Ok
          }
        });
      });

      let shaOk = null;
      if (state._shaUrl) {
        const shaRes = await fetchWithRetry(state._shaUrl, {
          headers: { 'User-Agent': 'EvaluaPro-Updater' }
        }, Math.max(0, config.downloadRetries - 1));
        const text = await shaRes.text();
        const expectedSha = parseShaFromText(text);
        if (!expectedSha) throw new Error('Archivo SHA-256 invalido.');
        const actualSha = await hashInstaller(targetFile);
        shaOk = expectedSha === actualSha;
        if (!shaOk) throw new Error('SHA-256 no coincide con el instalador descargado.');
      } else if (config.requireSha256) {
        throw new Error('No se encontro archivo SHA-256 y es requerido por configuración.');
      }

      activeDownloadController = null;
      setState({
        state: 'ready',
        lastError: '',
        download: {
          ...state.download,
          bytesTotal: contentLength || state.download.bytesReceived,
          percent: 100,
          filePath: targetFile,
          sha256Ok: shaOk
        }
      });
      return getStatus();
    } catch (error) {
      activeDownloadController = null;
      setState({ state: 'error', lastError: String(error?.message || error || 'No se pudo descargar el instalador.') });
      return getStatus();
    }
  }

  async function apply() {
    if (!state.download?.filePath || !fs.existsSync(state.download.filePath)) {
      setState({ state: 'error', lastError: 'No hay instalador descargado para aplicar.' });
      return getStatus();
    }

    const currentVersion = String(getCurrentVersion() || state.currentVersion || '0.0.0');
    const availableHubVersion = String(state.availableHubVersion || state.availableVersion || '');
    const availableAppVersion = String(state.availableVersion || '');
    const hubComparison = compareSemver(availableHubVersion, currentVersion);
    const appComparison = compareSemver(availableAppVersion, getCurrentAppVersion());
    if (hubComparison < 0 || appComparison < 0 || (hubComparison === 0 && appComparison === 0)) {
      setState({
        state: 'error',
        currentVersion,
        releaseAssessment: hubComparison === 0 && appComparison === 0 ? 'current' : 'local-ahead-of-official',
        lastError: hubComparison === 0 && appComparison === 0
          ? 'El instalador descargado corresponde a la versión actual; no se ejecutará.'
          : 'La versión oficial es menor que la instalación local; se bloquea el downgrade.'
      });
      return getStatus();
    }

    setState({ state: 'applying', lastError: '' });
    const runPreflight = typeof opts.preflightSync === 'function' ? opts.preflightSync : async () => ({ ok: true, details: [] });
    const stopTasks = typeof opts.stopTasks === 'function' ? opts.stopTasks : async () => ({ ok: true, runningBefore: [] });
    const runInstaller = typeof opts.runInstaller === 'function' ? opts.runInstaller : async () => ({ ok: false, error: 'runInstaller no configurado.' });
    const startTasks = typeof opts.startTasks === 'function' ? opts.startTasks : async () => ({ ok: true });
    const healthCheck = typeof opts.healthCheck === 'function' ? opts.healthCheck : async () => ({ ok: true });

    let installerApplied = false;
    let runningBefore = [];
    try {
      const checkedPath = state.download.filePath;
      const checkedHash = opts.verifyDownload ? await opts.verifyDownload(availableHubVersion, checkedPath) : null;
      const pre = await runPreflight();
      const preflight = {
        backupOk: Boolean(pre?.backupOk),
        pushOk: Boolean(pre?.pushOk),
        pullOk: Boolean(pre?.pullOk),
        details: Array.isArray(pre?.details) ? pre.details : []
      };
      if (!pre?.ok) {
        setState({ state: 'error', preflight, lastError: String(pre?.error || 'Preflight de sincronización falló.') });
        return getStatus();
      }

      if (checkedHash && (state.download.filePath !== checkedPath || await hashInstaller(checkedPath) !== checkedHash)) {
        throw new Error('El instalador cambio durante la verificacion');
      }
      const stop = await stopTasks();
      runningBefore = Array.isArray(stop?.runningBefore) ? stop.runningBefore : [];
      if (!stop?.ok) throw new Error(String(stop?.error || 'No se pudo detener el stack antes de actualizar.'));

      const install = await runInstaller(checkedPath, {
        checkedHash,
        version: state.availableVersion,
        appVersion: state.availableVersion,
        hubVersion: state.availableHubVersion || state.availableVersion
      });
      if (!install?.ok) throw new Error(String(install?.error || 'Instalador devolvió error.'));

      installerApplied = true;
      const windowsRestartPending = Boolean(install.restartRequired || install.restartInitiated);
      if (!windowsRestartPending) {
        const start = await startTasks(runningBefore);
        const health = await healthCheck(runningBefore);
        const postInstallIssues = [
          !start?.ok ? String(start?.error || 'No se pudo reiniciar el stack después de actualizar.') : '',
          !health?.ok ? String(health?.error || 'La validación de salud post-update falló.') : ''
        ].filter(Boolean);
        if (postInstallIssues.length) throw new Error(postInstallIssues.join(' '));
      }
      const nextVersion = String(state.availableHubVersion || state.availableVersion || getCurrentVersion());
      if (!windowsRestartPending && typeof opts.finalizeInstallation === 'function') {
        await opts.finalizeInstallation({ version: nextVersion, previousVersion: currentVersion });
      }
      setState({
        state: windowsRestartPending ? 'restart-required' : 'idle',
        restartRequired: Boolean(install.restartRequired),
        restartInitiated: Boolean(install.restartInitiated),
        currentVersion: nextVersion,
        releaseAssessment: 'current',
        availableVersion: '',
        availableHubVersion: '',
        releaseUrl: '',
        notes: '',
        diffSummary: null,
        preflight,
        lastError: '',
        _assetUrl: '',
        _shaUrl: '',
        _diffSummaryUrl: '',
        download: {
          bytesTotal: 0,
          bytesReceived: 0,
          percent: 0,
          filePath: '',
          sha256Ok: null
        }
      });
      return getStatus();
    } catch (error) {
      const reason = String(error?.message || error || 'No se pudo aplicar actualización.');
      if (installerApplied && typeof opts.rollbackInstallation === 'function') {
        setState({ state: 'rolling-back', lastError: reason });
        try {
          const rollback = await opts.rollbackInstallation({
            reason,
            previousVersion: currentVersion,
            failedVersion: availableHubVersion,
            runningBefore,
            preflight: state.preflight || null
          });
          if (!rollback?.ok) {
            throw new Error(String(rollback?.error || 'La reversión del instalador no se completó.'));
          }

          const start = await startTasks(runningBefore);
          if (!start?.ok) throw new Error(String(start?.error || 'No se pudo reiniciar el stack restaurado.'));
          const health = await healthCheck(runningBefore);
          if (!health?.ok) throw new Error(String(health?.error || 'La instalación restaurada no superó la comprobación de salud.'));

          setState({
            state: 'error',
            currentVersion: String(rollback.version || currentVersion),
            releaseAssessment: 'rolled-back',
            availableVersion: '',
            availableHubVersion: '',
            releaseUrl: '',
            notes: '',
            diffSummary: null,
            lastError: `Actualización revertida automáticamente tras el fallo: ${reason}`,
            recovery: { phase: 'rolled-back', version: String(rollback.version || currentVersion) }
          });
          return getStatus();
        } catch (rollbackError) {
          const recoveryError = String(rollbackError?.message || rollbackError || 'Error de reversión desconocido.');
          setState({
            state: 'error',
            releaseAssessment: 'rollback-failed',
            lastError: `Falló la actualización: ${reason} La reversión automática no se completó: ${recoveryError}`,
            recovery: { phase: 'rollback-failed' }
          });
          return getStatus();
        }
      }
      const lastError = installerApplied
        ? `El instalador terminó, pero la instalación requiere recuperación. ${reason} Verifica el estado del instalador y el respaldo previo antes de volver a aplicar la actualización.`
        : reason;
      setState({ state: 'error', lastError });
      return getStatus();
    }
  }

  function setAvailableForTest(params) {
    setState({
      state: 'available',
      releaseAssessment: 'update-available',
      availableVersion: String(params?.version || ''),
      availableHubVersion: String(params?.hubVersion || params?.version || ''),
      _assetUrl: String(params?.assetUrl || ''),
      _shaUrl: String(params?.shaUrl || ''),
      _diffSummaryUrl: String(params?.diffSummaryUrl || ''),
      diffSummary: params?.diffSummary || null
    });
  }

  logger('UpdateManager inicializado');
  persistState();

  return {
    check,
    download,
    apply,
    cancel,
    getStatus,
    setAvailableForTest
  };
}

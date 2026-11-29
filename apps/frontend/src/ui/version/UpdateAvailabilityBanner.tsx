import { useEffect, useState } from 'react';
import { Icono } from '../iconos';
import { compararVersiones, obtenerVersionTecnicaApp, obtenerVersionTecnicaHub } from './versionInfo';

const OWNER = 'Dtcsrni';
const REPOSITORY = 'EvaluaPro_Sistema_Universitario';
const ASSET_PREFIX = 'EvaluaPro-InstallerHub-docente-local-v';
const POSTPONED_VERSION_KEY = 'evaluapro:update-postponed-version';

type LatestRelease = {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  html_url?: string;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
};

type ReleaseManifest = {
  version?: string;
  hubVersion?: string;
  appVersion?: string;
  build?: { version?: string };
  flavors?: Array<{ flavorId?: string; assetName?: string; sha256AssetName?: string }>;
};

export function UpdateAvailabilityBanner() {
  const [release, setRelease] = useState<{ appVersion: string; hubVersion: string; url: string } | null>(null);
  const [postponed, setPostponed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);

    void (async () => {
      try {
        const response = await fetch(
          `https://api.github.com/repos/${OWNER}/${REPOSITORY}/releases/latest`,
          { headers: { Accept: 'application/vnd.github+json' }, signal: controller.signal }
        );
        if (!response.ok) return;
        const candidate = await response.json() as LatestRelease;
        const hubVersion = String(candidate.tag_name || '').replace(/^(?:hub-)?v/i, '').trim();
        const assets = Array.isArray(candidate.assets) ? candidate.assets : [];
        const assetName = `${ASSET_PREFIX}${hubVersion}.exe`;
        const manifestAsset = assets.find((asset) => asset.name === 'EvaluaPro-release-manifest.json');
        const releaseUrl = String(candidate.html_url || '');

        if (!manifestAsset?.browser_download_url) return;
        const manifestResponse = await fetch(manifestAsset.browser_download_url, {
          headers: { Accept: 'application/json' }, signal: controller.signal
        });
        if (!manifestResponse.ok) return;
        const manifest = await manifestResponse.json() as ReleaseManifest;
        const appVersion = String(manifest.appVersion || '').trim();
        const manifestHubVersion = String(manifest.hubVersion || '').trim();
        const flavor = manifest.flavors?.find((entry) => entry.flavorId === 'docente-local');
        const installerAsset = assets.find((asset) => asset.name === assetName);
        const checksumAsset = assets.find((asset) => asset.name === `${assetName}.sha256`);
        const appComparison = compararVersiones(appVersion, obtenerVersionTecnicaApp());
        const hubComparison = compararVersiones(hubVersion, obtenerVersionTecnicaHub());

        if (
          candidate.draft === true || candidate.prerelease === true
          || !installerAsset?.browser_download_url || !checksumAsset?.browser_download_url
          || !/^\d+\.\d+\.\d+$/.test(hubVersion)
          || !/^\d+\.\d+\.\d+$/.test(appVersion)
          || manifestHubVersion !== hubVersion
          || manifest.version !== hubVersion || manifest.build?.version !== hubVersion
          || flavor?.assetName !== assetName || flavor?.sha256AssetName !== `${assetName}.sha256`
          || appComparison < 0 || hubComparison < 0 || (appComparison === 0 && hubComparison === 0)
          || !releaseUrl.startsWith(`https://github.com/${OWNER}/${REPOSITORY}/releases/tag/`)
        ) return;

        const postponedKey = `${appVersion}+${hubVersion}`;
        setRelease({ appVersion, hubVersion, url: releaseUrl });
        try {
          setPostponed(window.sessionStorage.getItem(POSTPONED_VERSION_KEY) === postponedKey);
        } catch {
          setPostponed(false);
        }
      } catch {
        // Una consulta opcional nunca debe retrasar ni bloquear el inicio docente.
      } finally {
        window.clearTimeout(timeout);
      }
    })();

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  if (!release || postponed) return null;

  const openHub = () => {
    const mode = String(import.meta.env.VITE_EVALUAPRO_MODE || 'prod').trim().toLowerCase();
    const supervisorPort = mode === 'dev' ? 4520 : 4519;
    const url = `http://127.0.0.1:${supervisorPort}/update?run=1`;
    const tab = window.open(url, '_blank', 'noopener,noreferrer');
    if (!tab) window.location.assign(url);
  };

  return (
    <div className="mensaje update-availability-banner" role="status" aria-live="polite">
      <span className="mensaje__icono" aria-hidden="true"><Icono nombre="info" /></span>
      <span className="mensaje__contenido">
        Hay una actualización coordinada de EvaluaPro disponible: <strong>App v{release.appVersion} · Hub v{release.hubVersion}</strong>.
      </span>
      <button type="button" className="btn btn-secundario" onClick={openHub}>
        Actualizar EvaluaPro
      </button>
      <a href={release.url} target="_blank" rel="noopener noreferrer">
        Ver novedades
      </a>
      <button
        type="button"
        className="btn btn-secundario"
        aria-label={`Posponer la actualización App v${release.appVersion}, Hub v${release.hubVersion}`}
        onClick={() => {
          try { window.sessionStorage.setItem(POSTPONED_VERSION_KEY, `${release.appVersion}+${release.hubVersion}`); } catch {
            // El posponer en memoria sigue funcionando si el storage esta bloqueado.
          }
          setPostponed(true);
        }}
      >
        Posponer
      </button>
    </div>
  );
}

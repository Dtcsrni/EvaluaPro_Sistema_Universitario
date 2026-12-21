import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpdateAvailabilityBanner } from '../src/ui/version/UpdateAvailabilityBanner';
import { obtenerVersionTecnicaApp, obtenerVersionTecnicaHub } from '../src/ui/version/versionInfo';

const installer = 'EvaluaPro-InstallerHub-docente-local-v9.9.9.exe';
const stableRelease = {
  tag_name: 'hub-v9.9.9',
  draft: false,
  prerelease: false,
  html_url: 'https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v9.9.9',
  assets: [
    { name: installer, browser_download_url: 'https://example/hub.exe' },
    { name: `${installer}.sha256`, browser_download_url: 'https://example/hub.exe.sha256' },
    { name: 'EvaluaPro-release-manifest.json', browser_download_url: 'https://example/manifest.json' }
  ]
};

function mockRelease(release: typeof stableRelease & Record<string, unknown>) {
  const version = String(release.tag_name).replace(/^(?:hub-)?v/i, '');
  const manifest = {
    version,
    hubVersion: version,
    appVersion: String(release.appVersion || version),
    build: { version },
    flavors: [{ flavorId: 'docente-local', assetName: installer, sha256AssetName: `${installer}.sha256` }]
  };
  vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve({
    ok: true,
    json: async () => String(url).includes('manifest.json') ? manifest : release
  })));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  delete (window as Window & { chrome?: unknown }).chrome;
  window.sessionStorage.clear();
});

describe('UpdateAvailabilityBanner', () => {
  it('no consulta releases externas cuando el build E2E desactiva la red de actualización', () => {
    vi.stubEnv('VITE_DISABLE_UPDATE_CHECK', '1');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<UpdateAvailabilityBanner />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('muestra las versiones del manifiesto y abre la pantalla local del Hub', async () => {
    mockRelease(stableRelease);
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);

    render(<UpdateAvailabilityBanner />);

    const button = await screen.findByRole('button', { name: 'Actualizar Xadiva Pro' });
    expect(screen.getByRole('status')).toHaveTextContent('App v9.9.9 · Hub v9.9.9');
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:4519/update?run=1', '_blank', 'noopener,noreferrer');
  });

  it('abre el panel local del supervisor cuando la app corre en navegador', async () => {
    mockRelease(stableRelease);
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    render(<UpdateAvailabilityBanner />);
    fireEvent.click(await screen.findByRole('button', { name: 'Actualizar Xadiva Pro' }));
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:4519/update?run=1', '_blank', 'noopener,noreferrer');
  });

  it('reconoce el tag hub-v usado por releases estables', async () => {
    mockRelease(stableRelease);
    render(<UpdateAvailabilityBanner />);
    expect(await screen.findByRole('button', { name: 'Actualizar Xadiva Pro' })).toBeInTheDocument();
  });

  it('oculta la actualización cuando app y Hub ya coinciden con el manifiesto', async () => {
    const currentHub = obtenerVersionTecnicaHub();
    const currentApp = obtenerVersionTecnicaApp();
    const asset = `EvaluaPro-InstallerHub-docente-local-v${currentHub}.exe`;
    mockRelease({
      ...stableRelease,
      tag_name: `hub-v${currentHub}`,
      appVersion: currentApp,
      html_url: `https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v${currentHub}`,
      assets: [
        { name: asset, browser_download_url: 'https://example/hub.exe' },
        { name: `${asset}.sha256`, browser_download_url: 'https://example/hub.exe.sha256' },
        { name: 'EvaluaPro-release-manifest.json', browser_download_url: 'https://example/manifest.json' }
      ]
    } as typeof stableRelease & Record<string, unknown>);

    render(<UpdateAvailabilityBanner />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('permite corregir el Hub aunque la app ya coincida con el manifiesto', async () => {
    mockRelease({ ...stableRelease, appVersion: obtenerVersionTecnicaApp() } as typeof stableRelease & Record<string, unknown>);
    render(<UpdateAvailabilityBanner />);
    expect(await screen.findByRole('button', { name: 'Actualizar Xadiva Pro' })).toBeInTheDocument();
  });

  it('reconoce el tag hub-v usado por la release estable del Installer Hub', async () => {
    mockRelease({
      ...stableRelease,
      tag_name: 'hub-v9.9.9',
      html_url: 'https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/tag/hub-v9.9.9'
    });

    render(<UpdateAvailabilityBanner />);
    expect(await screen.findByRole('button', { name: 'Actualizar Xadiva Pro' })).toBeInTheDocument();
    expect(screen.getByText(/Hub v9\.9\.9/)).toBeInTheDocument();
  });

  it.each([
    ['beta', { ...stableRelease, prerelease: true }],
    ['tag no semver estable', { ...stableRelease, tag_name: 'hub-v9.9.9-beta.1' }],
    ['versión anterior', { ...stableRelease, tag_name: 'hub-v1.0.0' }],
    ['sin instalador', { ...stableRelease, assets: [{ name: `${installer}.sha256` }] }],
    ['asset heredado sin versión', { ...stableRelease, assets: [{ name: 'EvaluaPro-InstallerHub-docente-local.exe' }, { name: 'EvaluaPro-InstallerHub-docente-local.exe.sha256' }] }],
    ['URL externa', { ...stableRelease, html_url: 'https://example.invalid/release' }]
  ])('oculta candidatos no publicables (%s)', async (_label, candidate) => {
    mockRelease(candidate as typeof stableRelease & Record<string, unknown>);
    render(<UpdateAvailabilityBanner />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('oculta manifiestos con versiones incoherentes', async () => {
    mockRelease(stableRelease);
    vi.mocked(fetch).mockImplementation((url) => Promise.resolve({
      ok: true,
      json: async () => String(url).includes('manifest.json')
        ? { version: '1.0.0', hubVersion: '1.0.0', appVersion: '9.9.9', build: { version: '1.0.0' }, flavors: [] }
        : stableRelease
    } as Response));
    render(<UpdateAvailabilityBanner />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('pospone el aviso para esta sesión', async () => {
    mockRelease(stableRelease);
    render(<UpdateAvailabilityBanner />);
    fireEvent.click(await screen.findByRole('button', { name: /Posponer la actualización App v9\.9\.9, Hub v9\.9\.9/ }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('no bloquea ni muestra errores cuando GitHub no está disponible', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<UpdateAvailabilityBanner />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

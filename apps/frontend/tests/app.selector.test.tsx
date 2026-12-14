/**
 * app.selector.test
 *
 * Cubre el selector de shell principal por destino y el wrapping opcional
 * de Google OAuth para evitar regresiones de cobertura difusa en App.tsx.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  buildId: '',
  googleProvider: vi.fn(({ clientId, children }: { clientId: string; children: React.ReactNode }) => (
    <div data-testid="google-provider" data-client-id={clientId}>
      {children}
    </div>
  ))
}));

vi.mock('../src/ui/version/versionInfo', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/ui/version/versionInfo')>(),
  obtenerBuildIdCompilado: () => mocks.buildId
}));

vi.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: mocks.googleProvider
}));

vi.mock('../src/apps/app_alumno/AppAlumno', () => ({
  AppAlumno: () => <div>App Alumno Mock</div>
}));

vi.mock('../src/apps/app_admin_negocio/AppAdminNegocio', () => ({
  AppAdminNegocio: () => <div>App Admin Negocio Mock</div>
}));

vi.mock('../src/apps/app_docente/AppDocente', () => ({
  AppDocente: ({ googleClientId, onGoogleClientIdChange }: { googleClientId?: string; onGoogleClientIdChange?: (clientId: string) => void }) => (
    <div data-testid="app-docente-mock" data-google-client-id={googleClientId}>
      <button type="button" onClick={() => onGoogleClientIdChange?.('runtime-google-client-id')}>mock-client-id-backend</button>
      App Docente Mock
    </div>
  )
}));

vi.mock('../src/ui/version/VersionInfoPage', () => ({
  VersionInfoPage: () => <div>Version Info Mock</div>
}));

vi.mock('../src/ui/ux/tooltip/TooltipLayer', () => ({
  TooltipLayer: () => <div data-testid="tooltip-layer">Tooltip Layer Mock</div>
}));

import App from '../src/App';

describe('App selector', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    window.history.replaceState({}, '', '/');
    document.title = '';
    document.head.innerHTML = '';
    mocks.googleProvider.mockClear();
    mocks.buildId = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('renderiza alumno sin Google OAuth y marca el destino en el shell', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'alumno');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'google-client-id');

    render(<App />);

    expect(await screen.findByText('App Alumno Mock')).toBeInTheDocument();
    expect(screen.queryByTestId('google-provider')).not.toBeInTheDocument();
    expect(document.querySelector('main[data-app-destino="alumno"]')).toHaveClass('page', 'page--alumno');
    expect(screen.getByTestId('tooltip-layer')).toBeInTheDocument();
    expect(document.title).toBe('Portal Alumno - Xadiva Pro');
  });

  it('bloquea el shell docente empaquetado si la API pertenece a otro build', async () => {
    mocks.buildId = '123e4567-e89b-42d3-a456-426614174000';
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(url).endsWith('/version')
        ? { build: { id: '223e4567-e89b-42d3-a456-426614174000' } }
        : { capacidadesIntegraciones: {} }
    })));
    render(<App />);
    expect(await screen.findByText(/versiones de Xadiva Pro no coinciden/i)).toBeInTheDocument();
    expect(screen.queryByTestId('app-docente-mock')).not.toBeInTheDocument();
  });

  it('envuelve admin negocio con Google OAuth cuando hay client id configurado', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'admin_negocio');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'google-client-id');

    render(<App />);

    expect(await screen.findByText('App Admin Negocio Mock')).toBeInTheDocument();
    expect(screen.getByTestId('google-provider')).toHaveAttribute('data-client-id', 'google-client-id');
    expect(document.querySelector('main[data-app-destino="admin_negocio"]')).toHaveClass('page--admin_negocio');
    expect(document.title).toBe('Panel de Negocio - Xadiva Pro');
  });

  it('comparte el Client ID que carga AppDocente sin consultar capacidades desde App', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('App Docente Mock')).toBeInTheDocument();
    expect(document.title).toBe('Plataforma Docente - Xadiva Pro');
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'mock-client-id-backend' }));
    const provider = await screen.findByTestId('google-provider');
    await waitFor(() => expect(provider).toHaveAttribute('data-client-id', 'runtime-google-client-id'));
    expect(screen.getByTestId('app-docente-mock')).toHaveAttribute('data-google-client-id', 'runtime-google-client-id');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no ejecuta sondeos de capacidades desde App', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const fetchMock = vi.fn();
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    expect(await screen.findByText('App Docente Mock')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setIntervalSpy.mock.calls.some(([, intervaloMs]) => intervaloMs === 15_000)).toBe(false);
  });

  it('comprueba cambios del frontend cada cinco minutos', async () => {
    vi.stubEnv('PROD', 'true');
    vi.stubEnv('VITE_APP_DESTINO', 'alumno');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin servidor de prueba')));
    const setIntervalSpy = vi.spyOn(window, 'setInterval');

    render(<App />);

    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 5 * 60_000);
  });

  it('no consulta capacidades desde App cuando el Client ID ya viene en el bundle docente', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'google-client-id');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    expect(await screen.findByText('App Docente Mock')).toBeInTheDocument();
    expect(screen.getByTestId('google-provider')).toHaveAttribute('data-client-id', 'google-client-id');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no monta Google OAuth cuando el backend no tiene un Client ID configurado', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('App Docente Mock')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('google-provider')).not.toBeInTheDocument();
  });

  it('recupera el acceso con Google si falla la consulta inicial y el backend vuelve', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('App Docente Mock')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('google-provider')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'mock-client-id-backend' }));

    await waitFor(() => {
      expect(screen.getByTestId('google-provider')).toHaveAttribute('data-client-id', 'runtime-google-client-id');
      expect(screen.getByTestId('app-docente-mock')).toHaveAttribute('data-google-client-id', 'runtime-google-client-id');
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('muestra version info sin tooltip cuando la ruta hash apunta a esa vista', async () => {
    vi.stubEnv('VITE_APP_DESTINO', 'docente');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'google-client-id');
    window.history.replaceState({}, '', '/#/version-info');

    render(<App />);

    expect(await screen.findByText('Version Info Mock')).toBeInTheDocument();
    expect(screen.queryByTestId('tooltip-layer')).not.toBeInTheDocument();
    expect(screen.getByTestId('google-provider')).toBeInTheDocument();
    expect(document.querySelector('main[data-app-destino="docente"]')).toHaveClass('page--docente');
  });
});

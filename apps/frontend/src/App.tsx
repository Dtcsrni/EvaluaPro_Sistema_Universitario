/**
 * Selector de app docente o alumno segun variable de entorno.
 */
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { TemaProvider } from './tema/TemaProvider';
import { TooltipLayer } from './ui/ux/tooltip/TooltipLayer';
import { RuntimeEnvironmentRibbon } from './ui/version/RuntimeEnvironmentRibbon';
import { obtenerBuildIdCompilado, obtenerModoApp } from './ui/version/versionInfo';
import { RuntimeBuildGuard } from './ui/version/RuntimeBuildGuard';

const apiBaseUrl = String(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

const destinoCompilado = import.meta.env.VITE_APP_DESTINO || 'docente';
const AppAlumno = import.meta.env.DEV || destinoCompilado === 'alumno'
  ? lazy(() => import('./apps/app_alumno/AppAlumno').then(({ AppAlumno: modulo }) => ({ default: modulo })))
  : null;
const AppAdminNegocio = import.meta.env.DEV || destinoCompilado === 'admin_negocio'
  ? lazy(() => import('./apps/app_admin_negocio/AppAdminNegocio').then(({ AppAdminNegocio: modulo }) => ({ default: modulo })))
  : null;
const AppDocente = import.meta.env.DEV || destinoCompilado === 'docente'
  ? lazy(() => import('./apps/app_docente/AppDocente').then(({ AppDocente: modulo }) => ({ default: modulo })))
  : null;
const VersionInfoPage = lazy(() => import('./ui/version/VersionInfoPage').then(({ VersionInfoPage: modulo }) => ({ default: modulo })));
const PaginaFirmaEncuadre = lazy(() => import('./ui/encuadre/PaginaFirmaEncuadre').then(({ PaginaFirmaEncuadre: modulo }) => ({ default: modulo })));

function normalizarRutaAsset(valor: string): string {
  const limpio = String(valor || '').trim();
  if (!limpio) return '';
  try {
    return new URL(limpio, window.location.origin).pathname;
  } catch {
    return limpio.split('?')[0] || '';
  }
}

function obtenerAssetPrincipalActual(): string {
  if (typeof document === 'undefined') return '';
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
  return normalizarRutaAsset(script?.getAttribute('src') || '');
}

function extraerAssetPrincipalDesdeHtml(html: string): string {
  const fuente = String(html || '');
  const match = fuente.match(/<script[^>]+type=["']module["'][^>]+src=["']([^"']*\/assets\/index-[^"']+\.js)["']/i);
  return normalizarRutaAsset(match?.[1] || '');
}

function extraerVersionPwaDesdeManifest(json: unknown): string {
  if (!json || typeof json !== 'object') return '';
  const meta = (json as { x_evaluapro?: { version?: string } }).x_evaluapro;
  return String(meta?.version || '').trim();
}

function establecerFavicon(href: string) {
  if (typeof document === 'undefined') return;
  const head = document.head;
  if (!head) return;

  const existentes = Array.from(head.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'));
  const link = existentes[0] || document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/svg+xml';
  link.href = href;
  if (!existentes[0]) head.appendChild(link);
}

function protegerBuildDocente(contenido: ReactNode, destino: string, esVersionInfo: boolean, esFirmaEncuadre: boolean) {
  const buildId = obtenerBuildIdCompilado();
  return destino === 'docente' && buildId && !esVersionInfo && !esFirmaEncuadre
    ? <RuntimeBuildGuard buildId={buildId}>{contenido}</RuntimeBuildGuard>
    : contenido;
}

function App() {
  const destino = import.meta.env.VITE_APP_DESTINO || 'docente';
  const googleClientIdCompilado = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const [googleClientId, setGoogleClientId] = useState(googleClientIdCompilado);
  const cargarClientIdGoogle = useCallback(async (): Promise<boolean> => {
    try {
      const respuesta = await fetch(`${apiBaseUrl}/autenticacion/capacidades-integraciones`, {
        credentials: 'include',
        cache: 'no-store'
      });
      if (!respuesta.ok) return false;
      let payload: { capacidadesIntegraciones?: { oauthGoogleBackend?: boolean; googleOauthClientId?: string } };
      try {
        payload = await respuesta.json() as typeof payload;
      } catch {
        return false;
      }
      const capacidades = payload?.capacidadesIntegraciones;
      const clientId = String(capacidades?.googleOauthClientId || '').trim();
      if (!clientId) return false;
      setGoogleClientId(clientId);
      return true;
    } catch {
      return false;
    }
  }, []);
  const esVersionInfo = typeof window !== 'undefined' && String(window.location.hash || '').startsWith('#/version-info');
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  const esFirmaEncuadre = hash.startsWith('#/firmar-encuadre/');
  const tokenFirma = esFirmaEncuadre ? hash.replace('#/firmar-encuadre/', '') : '';

  useEffect(() => {
    if (destino !== 'docente') return;
    const reintento = window.setInterval(() => void cargarClientIdGoogle(), 15_000);
    window.addEventListener('online', cargarClientIdGoogle);
    void cargarClientIdGoogle();
    return () => {
      window.clearInterval(reintento);
      window.removeEventListener('online', cargarClientIdGoogle);
    };
  }, [destino, cargarClientIdGoogle]);

  useEffect(() => {
    const esAlumno = destino === 'alumno';
    const esAdminNegocio = destino === 'admin_negocio';
    document.title = esAlumno
      ? 'Portal Alumno - EvaluaPro'
      : esAdminNegocio
        ? 'Panel de Negocio - EvaluaPro'
        : 'Plataforma Docente - EvaluaPro';
    establecerFavicon(esAlumno ? '/favicon-alumno.svg' : '/favicon-docente.svg');
  }, [destino]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    let activo = true;
    let assetActual = obtenerAssetPrincipalActual();
    let versionManifestInicial: string | null = null;

    const verificarCambios = async () => {
      if (!activo) return;
      try {
        const [respuestaHtml, respuestaManifest] = await Promise.all([
          fetch('/index.html', { cache: 'no-store', credentials: 'same-origin' }),
          fetch(String(document.querySelector<HTMLLinkElement>('link#app-manifest')?.href || '/manifest-docente.webmanifest'), {
            cache: 'no-store',
            credentials: 'same-origin'
          })
        ]);
        if (!respuestaHtml.ok) return;
        const html = await respuestaHtml.text();
        const assetPublicado = extraerAssetPrincipalDesdeHtml(html);
        if (!assetPublicado) return;
        if (!assetActual) {
          assetActual = assetPublicado;
        } else if (assetPublicado !== assetActual) {
          window.location.reload();
          return;
        }

        if (respuestaManifest.ok) {
          const manifest = await respuestaManifest.json().catch(() => null);
          const versionManifest = extraerVersionPwaDesdeManifest(manifest);
          if (versionManifest) {
            if (versionManifestInicial === null) {
              versionManifestInicial = versionManifest;
            } else if (versionManifest !== versionManifestInicial) {
              window.location.reload();
            }
          }
        }
      } catch {
        // silencioso: siguiente ciclo vuelve a intentar
      }
    };

    const intervalo = window.setInterval(() => {
      void verificarCambios();
    }, 30_000);

    void verificarCambios();

    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const onPwaState = () => {
      const estado = window.__EVALUAPRO_PWA__;
      if (!estado?.legacyDetected) return;
      if (String(sessionStorage.getItem('ep.pwa.legacy.warned') || '') === '1') return;
      sessionStorage.setItem('ep.pwa.legacy.warned', '1');
      if (estado.installed) {
        try {
          window.location.reload();
        } catch {
          // no-op
        }
      }
    };
    window.addEventListener('evaluapro:pwa-state', onPwaState as EventListener);
    return () => {
      window.removeEventListener('evaluapro:pwa-state', onPwaState as EventListener);
    };
  }, []);

  const contenidoDestino = destino === 'alumno'
    ? (AppAlumno ? <AppAlumno /> : null)
    : destino === 'admin_negocio'
      ? (AppAdminNegocio ? <AppAdminNegocio /> : null)
      : (AppDocente ? <AppDocente googleClientId={googleClientId} onReintentarGoogle={cargarClientIdGoogle} /> : null);
  const contenido = esVersionInfo
    ? <VersionInfoPage />
    : esFirmaEncuadre
      ? <PaginaFirmaEncuadre token={tokenFirma} />
      : contenidoDestino;
  const contenidoProtegido = destino === 'docente'
    ? <GoogleOAuthProvider clientId={googleClientId}>{contenido}</GoogleOAuthProvider>
    : (googleClientId && destino !== 'alumno'
      ? <GoogleOAuthProvider clientId={googleClientId}>{contenido}</GoogleOAuthProvider>
      : contenido);
  const contenidoVerificado = protegerBuildDocente(contenidoProtegido, destino, esVersionInfo, esFirmaEncuadre);

  return (
    <TemaProvider>
      <div className="app-runtime-frame" data-runtime-profile={obtenerModoApp()}>
        <RuntimeEnvironmentRibbon />
        <main className={`page page--${destino}`} data-app-destino={destino}>
          <Suspense fallback={<div className="panel app-loading" role="status" aria-live="polite">Cargando EvaluaPro…</div>}>
            {contenidoVerificado}
          </Suspense>
        </main>
      </div>
      {!esVersionInfo ? <TooltipLayer /> : null}
    </TemaProvider>
  );
}

export default App;

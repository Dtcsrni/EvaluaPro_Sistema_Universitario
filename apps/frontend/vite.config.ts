/**
 * vite.config
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
// Configuracion Vite para el servidor de desarrollo y build.
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type MetaApp = {
  appVersion: string;
  displayVersion: string;
  hubVersion: string;
  appName: string;
  developerName: string;
};

type OmrVersionPolicy = {
  active?: {
    templateVersion?: number;
    contractId?: string;
    layoutVersion?: string;
    displayLabel?: string;
  };
};

function leerVersionHub(envDir: string): string {
  try {
    const hubVersionRaw = fs.readFileSync(path.join(envDir, 'config', 'hub-version.json'), 'utf8');
    return String(JSON.parse(hubVersionRaw)?.version || '0.0.0');
  } catch {
    // La version de Hub ausente no bloquea el build de desarrollo.
    return '0.0.0';
  }
}

function leerBuildMarker(): string {
  const buildId = String(process.env.EVALUAPRO_BUILD_ID || '').trim().toLowerCase();
  if (!buildId) return '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(buildId)) {
    throw new Error('EVALUAPRO_BUILD_ID debe ser un UUID v4 válido.');
  }
  return `EP_BUILD_ID:${buildId}`;
}

function leerMetaApp(envDir: string): MetaApp {
  const fallback: MetaApp = { appVersion: '0.0.0', displayVersion: '0.0.0', hubVersion: '0.0.0', appName: 'evaluapro', developerName: '' };
  try {
    const pkgRaw = fs.readFileSync(path.join(envDir, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw);
    let displayVersion = String(pkg?.version || fallback.displayVersion);
    try {
      const versionMetaRaw = fs.readFileSync(path.join(envDir, 'config', 'app-version.json'), 'utf8');
      const versionMeta = JSON.parse(versionMetaRaw);
      displayVersion = String(versionMeta?.displayVersion || displayVersion);
    } catch {
      // fallback to package version
    }
    const hubVersion = leerVersionHub(envDir);
    return {
      appVersion: String(pkg?.version || fallback.appVersion),
      displayVersion,
      hubVersion,
      appName: String(pkg?.name || fallback.appName),
      developerName: typeof pkg?.author === 'string' ? String(pkg.author) : String(pkg?.author?.name || '')
    };
  } catch {
    return fallback;
  }
}

function resolverHttps(env: Record<string, string>) {
  const flagHttps = String(env.VITE_HTTPS || '').trim();
  const usarHttps = /^(1|true|si|yes)$/i.test(flagHttps);
  if (!usarHttps) return false;

  const certPath = String(env.VITE_HTTPS_CERT_PATH || '').trim();
  const keyPath = String(env.VITE_HTTPS_KEY_PATH || '').trim();
  const certReady = Boolean(certPath && keyPath && fs.existsSync(certPath) && fs.existsSync(keyPath));
  if (!certReady) return false;

  return {
    cert: fs.readFileSync(certPath),
    key: fs.readFileSync(keyPath)
  };
}

function leerPoliticaOmr(envDir: string) {
  const policyPath = path.join(envDir, 'config', 'omr-version-policy.json');
  const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8')) as OmrVersionPolicy;
  const version = Number(policy.active?.templateVersion);
  const contractId = String(policy.active?.contractId || '').trim();
  const displayLabel = String(policy.active?.displayLabel || '').trim();
  const layoutVersion = String(policy.active?.layoutVersion || '').trim();
  if (version !== 4 || contractId !== 'omr-canonical-1.0.0' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(layoutVersion) || displayLabel !== `OMR · ${layoutVersion}`) {
    throw new Error('La política OMR no declara exactamente el contrato canónico activo esperado.');
  }
  return { version, contractId, displayLabel };
}

function resolverDirectorioEnv(): string {
  if (process.env.EVALUAPRO_E2E_BUILD !== '1') return path.resolve(__dirname, '..', '..');
  const configured = String(process.env.E2E_ENV_DIR || '').trim();
  if (!configured || !path.isAbsolute(configured)) {
    throw new Error('El build E2E requiere E2E_ENV_DIR aislado.');
  }
  return path.resolve(configured);
}

function pluginPublicoWindowsSeguro(): Plugin {
  const publicDir = path.resolve(__dirname, 'public');
  return {
    name: 'evaluapro-public-assets-windows-safe',
    apply: 'build',
    generateBundle() {
      if (!fs.existsSync(publicDir)) return;

      const recorrer = (directorio: string): string[] => fs.readdirSync(directorio, { withFileTypes: true }).flatMap((entrada) => {
        const absoluto = path.join(directorio, entrada.name);
        if (entrada.isDirectory()) return recorrer(absoluto);
        return entrada.isFile() ? [absoluto] : [];
      });

      for (const origen of recorrer(publicDir)) {
        const fileName = path.relative(publicDir, origen).split(path.sep).join('/');
        this.emitFile({ type: 'asset', fileName, source: fs.readFileSync(origen) });
      }
    }
  };
}

export function validarGoogleBuild(env: Record<string, string>) {
  const requireGoogleOAuth = /^(1|true|si|yes|on)$/i.test(String(env.REQUIRE_GOOGLE_OAUTH || '').trim());
  const clientId = String(env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const backendClientId = String(env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  if (requireGoogleOAuth && !clientId) {
    throw new Error('REQUIRE_GOOGLE_OAUTH esta activo, pero falta VITE_GOOGLE_CLIENT_ID para el build frontend.');
  }
  if (requireGoogleOAuth && backendClientId && clientId !== backendClientId) {
    throw new Error('VITE_GOOGLE_CLIENT_ID debe coincidir con GOOGLE_OAUTH_CLIENT_ID cuando Google OAuth es obligatorio.');
  }
  return { requireGoogleOAuth, configured: Boolean(clientId) };
}

export default defineConfig(({ mode }) => {
  const sourceRoot = path.resolve(__dirname, '..', '..');
  const envDir = resolverDirectorioEnv();
  const env = loadEnv(mode, envDir, '');
  const modoRuntime = String(env.VITE_EVALUAPRO_MODE || env.EVALUAPRO_MODE || (mode === 'development' ? 'dev' : mode === 'test' ? 'test' : 'prod')).trim().toLowerCase();
  const esDesarrollo = modoRuntime === 'dev';
  const esPruebas = modoRuntime === 'test';
  validarGoogleBuild(env);
  const { appVersion, displayVersion, hubVersion, appName, developerName } = leerMetaApp(sourceRoot);
  const buildMarker = leerBuildMarker();
  const omrPolicy = leerPoliticaOmr(sourceRoot);
  const developerNameResolved = String(env.EVALUAPRO_DEVELOPER_NAME || developerName || 'Equipo EvaluaPro');
  const developerRoleResolved = String(env.EVALUAPRO_DEVELOPER_ROLE || 'Desarrollo');
  const httpsConfig = resolverHttps(env);

  const plugins = [react(), ...(process.platform === 'win32' ? [pluginPublicoWindowsSeguro()] : [])];

  return {
    plugins,
    // En monorepos, centralizamos variables en el `.env` del root.
    // Esto permite que `VITE_*` se tome del mismo archivo que usa docker compose.
    envDir,
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
      'import.meta.env.VITE_HUB_VERSION': JSON.stringify(hubVersion),
      'import.meta.env.VITE_EVALUAPRO_BUILD_MARKER': JSON.stringify(buildMarker),
      'import.meta.env.VITE_APP_DISPLAY_VERSION': JSON.stringify(displayVersion),
      'import.meta.env.VITE_EVALUAPRO_MODE': JSON.stringify(esPruebas ? 'test' : esDesarrollo ? 'dev' : 'prod'),
      'import.meta.env.VITE_APP_NAME': JSON.stringify(appName),
      'import.meta.env.VITE_DEVELOPER_NAME': JSON.stringify(developerNameResolved),
      'import.meta.env.VITE_DEVELOPER_ROLE': JSON.stringify(developerRoleResolved),
      'import.meta.env.VITE_OMR_CANONICAL_VERSION': JSON.stringify(String(omrPolicy.version)),
      'import.meta.env.VITE_OMR_CANONICAL_CONTRACT_ID': JSON.stringify(omrPolicy.contractId),
      'import.meta.env.VITE_OMR_CANONICAL_DISPLAY_LABEL': JSON.stringify(omrPolicy.displayLabel)
    },
    server: {
      host: true,
      port: esPruebas ? 4175 : esDesarrollo ? 4174 : 4173,
      strictPort: true,
      https: httpsConfig,
      proxy: {
        '/api': {
          target: String(env.VITE_API_PROXY_TARGET || `http://localhost:${esPruebas ? 4100 : esDesarrollo ? 4001 : 4000}`),
          changeOrigin: true
        }
      },
      hmr: {
        overlay: false
      }
    },
    preview: {
      host: true,
      port: esPruebas ? 4175 : esDesarrollo ? 4174 : 4173,
      strictPort: true,
      https: httpsConfig
    },
    build: {
      // vite-build-safe compila en staging cuando detecta un host activo o un bloqueo Windows.
      emptyOutDir: true,
      copyPublicDir: process.platform !== 'win32',
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('tesseract.js')) {
                return 'vendor-ocr';
              }
              if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
                return 'vendor-react';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              return 'vendor-libs';
            }
          }
        }
      }
    }
  };
});

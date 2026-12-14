const FOREGROUND_DEFAULT_MS = 30_000;
const FOREGROUND_MIN_MS = 30_000;
const FOREGROUND_MAX_MS = 60_000;
const BACKGROUND_DEFAULT_MS = 60_000;
const BACKGROUND_MIN_MS = 60_000;
const BACKGROUND_MAX_MS = 300_000;

export const DASHBOARD_REFRESH_DEFAULTS = Object.freeze({
  refreshForegroundMs: FOREGROUND_DEFAULT_MS,
  refreshBackgroundMs: BACKGROUND_DEFAULT_MS
});

function limitarMilisegundos(valor, predeterminado, minimo, maximo) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return predeterminado;
  return Math.min(maximo, Math.max(minimo, Math.round(numero)));
}

export function normalizarIntervalosRefrescoDashboard(config = {}) {
  const fuente = config && typeof config === 'object' ? config : {};
  const refreshForegroundMs = limitarMilisegundos(
    fuente.refreshForegroundMs,
    FOREGROUND_DEFAULT_MS,
    FOREGROUND_MIN_MS,
    FOREGROUND_MAX_MS
  );
  const refreshBackgroundMs = Math.max(
    refreshForegroundMs,
    limitarMilisegundos(
      fuente.refreshBackgroundMs,
      BACKGROUND_DEFAULT_MS,
      BACKGROUND_MIN_MS,
      BACKGROUND_MAX_MS
    )
  );
  return { refreshForegroundMs, refreshBackgroundMs };
}

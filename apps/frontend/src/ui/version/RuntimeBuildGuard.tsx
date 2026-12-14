import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { obtenerModoApp } from './versionInfo';

type Estado = 'checking' | 'matched' | 'mismatch' | 'unavailable';

export function RuntimeBuildGuard({ buildId, children }: { buildId: string; children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>('checking');
  const [habilitadoAlgunaVez, setHabilitadoAlgunaVez] = useState(false);
  const secuencia = useRef(0);
  const verificacionEnCurso = useRef(false);
  const ultimaVerificacionRef = useRef(0);
  const verificar = useCallback(async (forzar = false) => {
    const ahora = Date.now();
    if (document.visibilityState === 'hidden' || verificacionEnCurso.current) return;
    if (!forzar && ahora - ultimaVerificacionRef.current < 60_000) return;
    ultimaVerificacionRef.current = ahora;
    verificacionEnCurso.current = true;
    const actual = ++secuencia.current;
    try {
      const base = String(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
      const response = await fetch(`${base}/version`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error('version unavailable');
      const data = await response.json() as { build?: { id?: unknown } };
      if (actual !== secuencia.current) return;
      const remoto = typeof data?.build?.id === 'string' ? data.build.id.toLowerCase() : '';
      if (!remoto) { setEstado('unavailable'); return; }
      if (remoto !== buildId.toLowerCase()) { setEstado('mismatch'); return; }
      setHabilitadoAlgunaVez(true);
      setEstado('matched');
    } catch {
      if (actual === secuencia.current) setEstado('unavailable');
    } finally {
      verificacionEnCurso.current = false;
    }
  }, [buildId]);

  useEffect(() => {
    void verificar();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void verificar();
    }, 5 * 60_000);
    const alVolverVisible = () => {
      if (document.visibilityState === 'visible') void verificar();
    };
    const alVolverOnline = () => { void verificar(); };
    window.addEventListener('online', alVolverOnline);
    document.addEventListener('visibilitychange', alVolverVisible);
    return () => {
      secuencia.current += 1;
      window.clearInterval(timer);
      window.removeEventListener('online', alVolverOnline);
      document.removeEventListener('visibilitychange', alVolverVisible);
    };
  }, [verificar]);

  const abrirActualizacion = () => {
    const port = obtenerModoApp() === 'dev' ? 4520 : 4519;
    const url = `http://127.0.0.1:${port}/update`;
    const tab = window.open(url, '_blank', 'noopener,noreferrer');
    if (!tab) window.location.assign(url);
  };

  return <>
    {estado !== 'matched' && <section className="panel" role={estado === 'checking' ? 'status' : 'alert'}>
      <h2>{estado === 'mismatch' ? 'Las versiones de Xadiva Pro no coinciden' : estado === 'checking' ? 'Comprobando versión' : 'No se pudo verificar la versión'}</h2>
      <p>{estado === 'mismatch' ? 'Actualiza o reinicia Xadiva Pro para volver a conectar componentes de la misma instalación.' : 'Comprueba la conexión con los servicios locales y vuelve a intentarlo.'}</p>
      {estado !== 'checking' && <><button type="button" className="btn btn-secundario" onClick={() => void verificar(true)}>Reintentar</button>{' '}<button type="button" className="btn btn-secundario" onClick={abrirActualizacion}>Abrir actualización</button></>}
    </section>}
    {(habilitadoAlgunaVez || estado === 'matched') && <div hidden={estado !== 'matched'}>{children}</div>}
  </>;
}

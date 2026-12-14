import { useEffect, useState } from 'react';
import { clienteApi } from '../clienteApiDocente';
import type { EstadoLeaseUI } from '../SeccionLeaseSincronizacion';

export function useLeaseDocente(docenteIdSincronizacion: string | undefined, equipoIdSincronizacion: string, sesionComprobada: boolean) {
  const [estadoLease, setEstadoLease] = useState<EstadoLeaseUI | null>(null);
  const [errorConsultaLease, setErrorConsultaLease] = useState(false);
  useEffect(() => {
    if (!docenteIdSincronizacion || !sesionComprobada) {
      setEstadoLease(null);
      setErrorConsultaLease(false);
      return;
    }
    let activo = true;
    setEstadoLease(null);
    setErrorConsultaLease(false);
    const sincronizarEstado = async () => {
      try {
        const estado = await clienteApi.obtener<EstadoLeaseUI>('/sincronizaciones/local/lease');
        if (!activo) return;
        if (!estado.configurado) {
          setEstadoLease(estado);
          return;
        }
        try {
          const adquirido = await clienteApi.enviar<{ lease: EstadoLeaseUI['lease']; ttlMs: number }>('/sincronizaciones/local/lease/adquirir', { equipoId: equipoIdSincronizacion });
          if (activo) setEstadoLease({ ...estado, modo: 'escritura', ttlMs: adquirido.ttlMs, lease: adquirido.lease });
        } catch {
          const actualizado = await clienteApi.obtener<EstadoLeaseUI>('/sincronizaciones/local/lease');
          if (activo) setEstadoLease(actualizado);
        }
      } catch {
        if (activo) {
          setEstadoLease(null);
          setErrorConsultaLease(true);
        }
      }
    };
    void sincronizarEstado();
    return () => { activo = false; };
  }, [docenteIdSincronizacion, equipoIdSincronizacion, sesionComprobada]);

  async function reintentarConsultaLease(): Promise<boolean> {
    try {
      const estado = await clienteApi.obtener<EstadoLeaseUI>('/sincronizaciones/local/lease');
      setEstadoLease(estado);
      setErrorConsultaLease(false);
      return true;
    } catch {
      setErrorConsultaLease(true);
      return false;
    }
  }
  useEffect(() => {
    const leaseId = estadoLease?.lease?.leaseId;
    const leasePropio = estadoLease?.lease?.propio;
    if (!estadoLease?.configurado || estadoLease.modo !== 'escritura' || !leasePropio || !leaseId) return;
    const intervalo = window.setInterval(async () => {
      try {
        const respuesta = await clienteApi.enviar<{ lease: EstadoLeaseUI['lease']; ttlMs: number }>('/sincronizaciones/local/lease/renovar', { equipoId: equipoIdSincronizacion, leaseId });
        setEstadoLease((actual) => actual ? { ...actual, modo: 'escritura', ttlMs: respuesta.ttlMs, lease: respuesta.lease } : actual);
      } catch {
        try { setEstadoLease(await clienteApi.obtener<EstadoLeaseUI>('/sincronizaciones/local/lease')); } catch { /* el backend bloqueará escrituras si se pierde el lease */ }
      }
    }, Math.max(10_000, Math.floor(estadoLease.ttlMs / 3)));
    return () => window.clearInterval(intervalo);
  }, [estadoLease?.configurado, estadoLease?.modo, estadoLease?.lease?.propio, estadoLease?.lease?.leaseId, estadoLease?.ttlMs, equipoIdSincronizacion]);

  return { estadoLease, setEstadoLease, errorConsultaLease, reintentarConsultaLease };
}

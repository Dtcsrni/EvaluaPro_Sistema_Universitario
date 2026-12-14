/**
 * useEstadoSincronizacion
 *
 * Responsabilidad: Hook transversal del shell docente.
 * Limites: Mantener estado derivado predecible y efectos idempotentes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clienteApi } from '../clienteApiDocente';
import type { RegistroSincronizacion } from '../tipos';
import { mensajeDeError } from '../utilidades';
import {
  calcularTotalesPorEstado,
  filtrarHistorialSincronizacion,
  formatearFechaSincronizacion,
  normalizarEstadoSincronizacion,
  ordenarSincronizacionesRecientes
} from '../sincronizacionUtils';

export const INTERVALO_AUTOACTUALIZACION_SINCRONIZACION_MS = 60_000;

export function useEstadoSincronizacion({
  ultimaActualizacionDatos,
  limite = 12,
  autoRefreshMs = INTERVALO_AUTOACTUALIZACION_SINCRONIZACION_MS
}: {
  ultimaActualizacionDatos: number | null;
  limite?: number;
  autoRefreshMs?: number;
}) {
  const intervaloMinimoMs = Math.max(INTERVALO_AUTOACTUALIZACION_SINCRONIZACION_MS, autoRefreshMs);
  const [sincronizaciones, setSincronizaciones] = useState<RegistroSincronizacion[]>([]);
  const [cargandoEstado, setCargandoEstado] = useState(true);
  const [errorEstado, setErrorEstado] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [filtroHistorial, setFiltroHistorial] = useState('');
  const montadoRef = useRef(true);
  const solicitudEnCursoRef = useRef(false);
  const ultimaConsultaAutomaticaRef = useRef(0);

  const fechaActualizacion = useMemo(() => {
    if (!ultimaActualizacionDatos) return '-';
    return formatearFechaSincronizacion(ultimaActualizacionDatos);
  }, [ultimaActualizacionDatos]);

  const ordenadas = useMemo(() => ordenarSincronizacionesRecientes(sincronizaciones), [sincronizaciones]);
  const historialFiltrado = useMemo(() => filtrarHistorialSincronizacion(ordenadas, filtroHistorial), [filtroHistorial, ordenadas]);
  const sincronizacionReciente = ordenadas[0];
  const estadoReciente = useMemo(
    () => normalizarEstadoSincronizacion(sincronizacionReciente?.estado),
    [sincronizacionReciente?.estado]
  );
  const totalesEstado = useMemo(() => calcularTotalesPorEstado(ordenadas), [ordenadas]);

  const refrescarEstado = useCallback(() => {
    if (document.visibilityState === 'hidden' || solicitudEnCursoRef.current) return;
    solicitudEnCursoRef.current = true;
    setCargandoEstado(true);
    setErrorEstado('');

    clienteApi
      .obtener<{ sincronizaciones?: RegistroSincronizacion[] }>(`/sincronizaciones?limite=${limite}`, { retry: { intentos: 0 } })
      .then((payload) => {
        if (!montadoRef.current) return;
        const lista = Array.isArray(payload.sincronizaciones) ? payload.sincronizaciones : [];
        setSincronizaciones(lista);
      })
      .catch((error) => {
        if (!montadoRef.current) return;
        setErrorEstado(mensajeDeError(error, 'No se pudo obtener el estado de sincronización'));
      })
      .finally(() => {
        solicitudEnCursoRef.current = false;
        if (!montadoRef.current) return;
        setCargandoEstado(false);
      });
  }, [limite]);

  const refrescarEstadoSiVence = useCallback(() => {
    const ahora = Date.now();
    if (ahora - ultimaConsultaAutomaticaRef.current < intervaloMinimoMs) return;
    ultimaConsultaAutomaticaRef.current = ahora;
    refrescarEstado();
  }, [intervaloMinimoMs, refrescarEstado]);

  useEffect(() => {
    montadoRef.current = true;
    const id = window.setTimeout(() => {
      if (document.visibilityState !== 'hidden') {
        ultimaConsultaAutomaticaRef.current = Date.now();
        void refrescarEstado();
      }
    }, 0);
    const alVolverVisible = () => {
      if (document.visibilityState === 'visible') void refrescarEstadoSiVence();
    };
    document.addEventListener('visibilitychange', alVolverVisible);

    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', alVolverVisible);
      montadoRef.current = false;
    };
  }, [refrescarEstado, refrescarEstadoSiVence]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (!montadoRef.current || document.visibilityState === 'hidden') return;
      refrescarEstadoSiVence();
    }, intervaloMinimoMs);

    return () => {
      window.clearInterval(id);
    };
  }, [autoRefresh, intervaloMinimoMs, refrescarEstadoSiVence]);

  return {
    sincronizaciones,
    ordenadas,
    historialFiltrado,
    sincronizacionReciente,
    estadoReciente,
    totalesEstado,
    fechaActualizacion,
    cargandoEstado,
    errorEstado,
    autoRefresh,
    filtroHistorial,
    setAutoRefresh,
    setFiltroHistorial,
    refrescarEstado
  };
}

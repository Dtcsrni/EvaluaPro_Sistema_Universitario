/**
 * Hook para encapsular la carga, actualización y estado de recursos académicos base del docente:
 * Alumnos, Periodos/Materias (activas y archivadas), Plantillas y Banco de Preguntas.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { clienteApi } from '../clienteApiDocente';
import type { Alumno, Docente, Periodo, Plantilla, Pregunta } from '../tipos';

type ParametrosHook = {
  docente: Docente | null;
  permisosUI: {
    alumnos: { leer: boolean };
    periodos: { leer: boolean };
    plantillas: { leer: boolean };
    banco: { leer: boolean };
  };
  montadoRef: React.MutableRefObject<boolean>;
};

type RespuestaMaterias = { periodos?: Periodo[]; materias?: Periodo[] };

function extraerMaterias(respuesta: RespuestaMaterias): Periodo[] {
  const materias = respuesta.periodos ?? respuesta.materias ?? [];
  return Array.isArray(materias) ? materias : [];
}

export function useRecursosAcademicosDocente({ docente, permisosUI, montadoRef }: ParametrosHook) {
  const [alumnos, setAlumnos] = useState<Alumno[]>([]);
  const [cargandoAlumnos, setCargandoAlumnos] = useState(false);
  const [errorCargaAlumnos, setErrorCargaAlumnos] = useState(false);
  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const [periodosArchivados, setPeriodosArchivados] = useState<Periodo[]>([]);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [cargandoBanco, setCargandoBanco] = useState(false);
  const [errorCargaBanco, setErrorCargaBanco] = useState(false);
  const [cargandoDatos, setCargandoDatos] = useState(false);
  const [ultimaActualizacionDatos, setUltimaActualizacionDatos] = useState<number | null>(null);
  const [cargandoMaterias, setCargandoMaterias] = useState(permisosUI.periodos.leer);
  const [errorMaterias, setErrorMaterias] = useState(false);
  const [errorMateriasArchivadas, setErrorMateriasArchivadas] = useState(false);
  const secuenciaCargaAlumnos = useRef(0);
  const secuenciaCargaBanco = useRef(0);

  const refrescarAlumnos = useCallback(async () => {
    const secuenciaActual = ++secuenciaCargaAlumnos.current;
    if (!permisosUI.alumnos.leer) {
      setAlumnos([]);
      setCargandoAlumnos(false);
      setErrorCargaAlumnos(false);
      return;
    }

    setCargandoAlumnos(true);
    setErrorCargaAlumnos(false);
    try {
      const respuesta = await clienteApi.obtener<{ alumnos?: Alumno[] }>('/alumnos');
      if (!montadoRef.current || secuenciaActual !== secuenciaCargaAlumnos.current) return;
      if (!Array.isArray(respuesta?.alumnos)) throw new Error('La respuesta no contiene una lista de alumnos.');
      setAlumnos(respuesta.alumnos);
    } catch {
      if (montadoRef.current && secuenciaActual === secuenciaCargaAlumnos.current) setErrorCargaAlumnos(true);
    } finally {
      if (montadoRef.current && secuenciaActual === secuenciaCargaAlumnos.current) setCargandoAlumnos(false);
    }
  }, [montadoRef, permisosUI.alumnos.leer]);

  const refrescarPreguntas = useCallback(async () => {
    const secuenciaActual = ++secuenciaCargaBanco.current;
    if (!permisosUI.banco.leer) {
      setPreguntas([]);
      setCargandoBanco(false);
      setErrorCargaBanco(false);
      return;
    }

    setCargandoBanco(true);
    setErrorCargaBanco(false);
    try {
      const respuesta = await clienteApi.obtener<{ preguntas?: Pregunta[] }>('/banco-preguntas');
      if (!montadoRef.current || secuenciaActual !== secuenciaCargaBanco.current) return;
      if (!Array.isArray(respuesta?.preguntas)) throw new Error('La respuesta no contiene una lista de preguntas.');
      setPreguntas(respuesta.preguntas);
    } catch (error) {
      if (montadoRef.current && secuenciaActual === secuenciaCargaBanco.current) setErrorCargaBanco(true);
      throw error;
    } finally {
      if (montadoRef.current && secuenciaActual === secuenciaCargaBanco.current) setCargandoBanco(false);
    }
  }, [montadoRef, permisosUI.banco.leer]);

  const refrescarMaterias = useCallback(async () => {
    if (!permisosUI.periodos.leer) {
      setPeriodos([]);
      setPeriodosArchivados([]);
      setCargandoMaterias(false);
      setErrorMaterias(false);
      setErrorMateriasArchivadas(false);
      return;
    }
    setCargandoMaterias(true);
    setErrorMaterias(false);
    setErrorMateriasArchivadas(false);
    try {
      const respuesta = await clienteApi.obtener<RespuestaMaterias>('/periodos?activo=todos');
      if (!montadoRef.current) return;
      const materias = extraerMaterias(respuesta);
      setPeriodos(materias.filter((materia) => materia.activo !== false));
      setPeriodosArchivados(materias.filter((materia) => materia.activo === false));
      setUltimaActualizacionDatos(Date.now());
    } catch {
      if (!montadoRef.current) return;
      setErrorMaterias(true);
      setErrorMateriasArchivadas(true);
    } finally {
      if (montadoRef.current) setCargandoMaterias(false);
    }
  }, [montadoRef, permisosUI.periodos.leer]);

  const refrescarDatos = useCallback(async () => {
    if (!docente) return;
    if (montadoRef.current) setCargandoDatos(true);
    try {
      const tareas: Array<Promise<void>> = [];
      if (permisosUI.alumnos.leer) {
        tareas.push(refrescarAlumnos());
      } else {
        setAlumnos([]);
        setCargandoAlumnos(false);
        setErrorCargaAlumnos(false);
      }
      if (permisosUI.periodos.leer) {
        tareas.push(refrescarMaterias());
      } else {
        setPeriodos([]);
        setPeriodosArchivados([]);
        setCargandoMaterias(false);
        setErrorMaterias(false);
        setErrorMateriasArchivadas(false);
      }
      if (permisosUI.plantillas.leer) {
        tareas.push(
          clienteApi.obtener<{ plantillas: Plantilla[] }>('/examenes/plantillas').then((pl) => {
            if (montadoRef.current) setPlantillas(pl.plantillas);
          })
        );
      } else {
        setPlantillas([]);
      }
      if (permisosUI.banco.leer) {
        tareas.push(refrescarPreguntas().catch(() => undefined));
      } else {
        setPreguntas([]);
        setCargandoBanco(false);
        setErrorCargaBanco(false);
      }
      await Promise.all(tareas);
      setUltimaActualizacionDatos(Date.now());
    } finally {
      if (montadoRef.current) setCargandoDatos(false);
    }
  }, [
    docente,
    montadoRef,
    permisosUI.alumnos.leer,
    permisosUI.banco.leer,
    permisosUI.periodos.leer,
    permisosUI.plantillas.leer,
    refrescarAlumnos,
    refrescarMaterias,
    refrescarPreguntas
  ]);

  useEffect(() => {
    void refrescarDatos();
  }, [refrescarDatos]);

  return {
    alumnos,
    setAlumnos,
    cargandoAlumnos,
    errorCargaAlumnos,
    periodos,
    setPeriodos,
    periodosArchivados,
    setPeriodosArchivados,
    plantillas,
    setPlantillas,
    preguntas,
    setPreguntas,
    cargandoBanco,
    errorCargaBanco,
    refrescarPreguntas,
    cargandoDatos,
    cargandoMaterias,
    errorMaterias,
    errorMateriasArchivadas,
    ultimaActualizacionDatos,
    refrescarMaterias,
    refrescarAlumnos,
    refrescarDatos
  };
}

import { useEffect, useMemo, useState } from 'react';
import { Boton } from '../../ui/ux/componentes/Boton';
import { clienteApi } from './clienteApiDocente';
import type { ClassroomActividad, ClassroomActividadContenido, ClassroomCurso, Periodo } from './tipos';
import { mensajeDeError } from './utilidades';

export function VisorActividadesClassroom({
  periodos,
  conectado,
  puedeClassroomPull,
  classroomDisponible
}: {
  periodos: Periodo[];
  conectado: boolean;
  puedeClassroomPull: boolean;
  classroomDisponible: boolean | undefined;
}) {
  const [periodoId, setPeriodoId] = useState('');
  const [cursos, setCursos] = useState<ClassroomCurso[]>([]);
  const [courseId, setCourseId] = useState('');
  const [actividades, setActividades] = useState<ClassroomActividad[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [contenidoPorActividad, setContenidoPorActividad] = useState<Record<string, ClassroomActividadContenido>>({});
  const [cargandoCursos, setCargandoCursos] = useState(false);
  const [cargandoActividades, setCargandoActividades] = useState(false);
  const [cargandoContenidoId, setCargandoContenidoId] = useState('');
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    if (periodos.some((periodo) => periodo._id === periodoId)) return;
    setPeriodoId(periodos.length === 1 ? periodos[0]._id : '');
  }, [periodoId, periodos]);

  useEffect(() => {
    if (!classroomDisponible || !conectado || !puedeClassroomPull) {
      setCursos([]);
      setCourseId('');
      return;
    }
    let vigente = true;
    setCargandoCursos(true);
    setMensaje('');
    clienteApi.obtener<{ cursos?: ClassroomCurso[] }>('/evaluaciones/v2/classroom/cursos')
      .then((respuesta) => {
        if (vigente) setCursos(Array.isArray(respuesta.cursos) ? respuesta.cursos : []);
      })
      .catch((error) => {
        if (vigente) setMensaje(mensajeDeError(error, 'No se pudieron cargar los cursos de Classroom.'));
      })
      .finally(() => {
        if (vigente) setCargandoCursos(false);
      });
    return () => { vigente = false; };
  }, [classroomDisponible, conectado, puedeClassroomPull]);

  useEffect(() => {
    setActividades([]);
    setContenidoPorActividad({});
    setBusqueda('');
    if (!periodoId || !courseId || !conectado || !puedeClassroomPull) return;
    let vigente = true;
    setCargandoActividades(true);
    setMensaje('');
    const query = new URLSearchParams({ periodoId });
    clienteApi.obtener<{ actividades?: ClassroomActividad[] }>(
      `/evaluaciones/v2/classroom/cursos/${encodeURIComponent(courseId)}/actividades?${query}`
    )
      .then((respuesta) => {
        if (vigente) setActividades(Array.isArray(respuesta.actividades) ? respuesta.actividades : []);
      })
      .catch((error) => {
        if (vigente) setMensaje(mensajeDeError(error, 'No se pudieron cargar las actividades de Classroom.'));
      })
      .finally(() => {
        if (vigente) setCargandoActividades(false);
      });
    return () => { vigente = false; };
  }, [conectado, courseId, puedeClassroomPull, periodoId]);

  const actividadesFiltradas = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase();
    if (!termino) return actividades;
    return actividades.filter((actividad) =>
      [actividad.title, actividad.topicName].some((valor) => String(valor ?? '').toLocaleLowerCase().includes(termino))
    );
  }, [actividades, busqueda]);

  async function obtenerContenido(actividad: ClassroomActividad) {
    if (!courseId || cargandoContenidoId) return;
    setCargandoContenidoId(actividad.id);
    setMensaje('');
    try {
      const respuesta = await clienteApi.obtener<{ actividad: ClassroomActividadContenido }>(
        `/evaluaciones/v2/classroom/cursos/${encodeURIComponent(courseId)}/actividades/${encodeURIComponent(actividad.id)}/contenido`
      );
      setContenidoPorActividad((actual) => ({ ...actual, [actividad.id]: respuesta.actividad }));
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo obtener el contenido de la actividad.'));
    } finally {
      setCargandoContenidoId('');
    }
  }

  return (
    <section className="cuenta-subpanel" aria-labelledby="classroom-activity-reader-heading">
      <h3 id="classroom-activity-reader-heading">Temas y contenido de actividades</h3>
      <p className="nota">Consulta actividades y temas de Classroom. El texto de adjuntos se obtiene solo cuando lo solicitas y no se guarda en EvaluaPro.</p>
      {!puedeClassroomPull ? <p role="status">Se requiere permiso de consulta de Classroom.</p> : null}
      {conectado && puedeClassroomPull && classroomDisponible ? (
        <>
          <div className="grid grid--2">
            <label className="campo">
              <span>Materia local</span>
              <select value={periodoId} onChange={(event) => setPeriodoId(event.target.value)}>
                <option value="">Selecciona una materia</option>
                {periodos.map((periodo) => <option key={periodo._id} value={periodo._id}>{periodo.nombre}</option>)}
              </select>
            </label>
            <label className="campo">
              <span>Curso de Classroom</span>
              <select value={courseId} onChange={(event) => setCourseId(event.target.value)} disabled={cargandoCursos}>
                <option value="">Selecciona un curso</option>
                {cursos.map((curso) => (
                  <option key={curso.id} value={curso.id}>{curso.name}{curso.section ? ` · ${curso.section}` : ''}</option>
                ))}
              </select>
            </label>
          </div>
          {cargandoCursos ? <p role="status">Cargando cursos de Classroom…</p> : null}
          {periodos.length === 0 ? <p role="status">No hay materias activas disponibles.</p> : null}
          {periodoId && courseId ? (
            <>
              <label className="campo">
                <span>Buscar por actividad o tema</span>
                <input type="search" value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Título o tema" />
              </label>
              {cargandoActividades ? <p role="status">Cargando actividades…</p> : null}
              {!cargandoActividades && actividadesFiltradas.length === 0 ? <p role="status">No hay actividades que coincidan con la búsqueda.</p> : null}
              {actividadesFiltradas.map((actividad) => {
                const contenido = contenidoPorActividad[actividad.id];
                return (
                  <article className="item-glass" key={actividad.id}>
                    <h4>{actividad.title}</h4>
                    <p className="nota">Tema: {actividad.topicName || (actividad.topicId ? `No resuelto (${actividad.topicId})` : 'Sin tema de Classroom')}</p>
                    {actividad.description ? <p>{actividad.description}</p> : null}
                    {(actividad.materials ?? []).length > 0 ? (
                      <ul aria-label={`Materiales de ${actividad.title}`}>
                        {actividad.materials?.map((material, index) => <li key={`${material.archivoDriveId ?? material.titulo}-${index}`}>{material.titulo}</li>)}
                      </ul>
                    ) : null}
                    <Boton
                      type="button"
                      variante="secundario"
                      disabled={Boolean(cargandoContenidoId)}
                      cargando={cargandoContenidoId === actividad.id}
                      onClick={() => void obtenerContenido(actividad)}
                    >
                      {cargandoContenidoId === actividad.id ? 'Obteniendo contenido…' : contenido ? 'Actualizar contenido' : 'Obtener contenido'}
                    </Boton>
                    {contenido ? (
                      <section aria-label={`Contenido de ${actividad.title}`}>
                        <h5>Contenido disponible para elaborar preguntas</h5>
                        {contenido.description ? <p>{contenido.description}</p> : null}
                        {contenido.contenidos.map((adjunto, index) => (
                          <article key={`${adjunto.titulo}-${index}`}>
                            <h5>{adjunto.titulo}</h5>
                            {adjunto.error ? <p role="alert">{adjunto.error}</p> : (
                              <>
                                {adjunto.truncado ? <p role="status">Texto limitado a 50 000 caracteres.</p> : null}
                                <pre className="classroom-activity-content">{adjunto.texto || 'No se encontró texto extraíble en este archivo.'}</pre>
                              </>
                            )}
                          </article>
                        ))}
                        {contenido.adjuntosOmitidos > 0 ? <p role="status">Se omitieron {contenido.adjuntosOmitidos} adjuntos por el límite de lectura por actividad.</p> : null}
                        {contenido.contenidos.length === 0 ? <p className="nota">La actividad no tiene adjuntos de Drive compatibles para extracción.</p> : null}
                      </section>
                    ) : null}
                  </article>
                );
              })}
            </>
          ) : null}
        </>
      ) : null}
      {mensaje ? <p role="alert">{mensaje}</p> : null}
    </section>
  );
}

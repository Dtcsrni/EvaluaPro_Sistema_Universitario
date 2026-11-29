import { ErrorAplicacion } from '../../compartido/errores/errorAplicacion.js';
import { obtenerTokenAccesoClassroom, classroomGetAllConEstado } from './servicioClassroomGoogle.js';
import { enlaceClassroomPermitido, mapearMaterial } from './servicioConsultaActividadesClassroom.js';

function texto(valor: unknown, limite = 20_000): string {
  return typeof valor === 'string' ? valor.trim().slice(0, limite) : '';
}

export async function consultarAnunciosClassroom(docenteId: string, courseId: string, accessToken?: string) {
  if (!courseId.trim() || courseId.length > 128) {
    throw new ErrorAplicacion('DATOS_INVALIDOS', 'courseId inválido.', 400);
  }
  const token = accessToken || await obtenerTokenAccesoClassroom(docenteId);
  let resultado;
  try {
    resultado = await classroomGetAllConEstado<Record<string, unknown>>(
      token,
      `courses/${encodeURIComponent(courseId)}/announcements`,
      'announcements',
      { pageSize: 100, orderBy: 'updateTime desc' },
      true
    );
  } catch (error) {
    const codigo = error instanceof ErrorAplicacion ? error.codigo : 'CLASSROOM_CONSULTA_ERROR';
    return {
      cursoId: courseId,
      completa: false,
      errores: [{ codigo }],
      anuncios: []
    };
  }
  return {
    cursoId: courseId,
    completa: resultado.completa,
    ...(resultado.errorCode ? { errores: [{ codigo: resultado.errorCode }] } : { errores: [] }),
    anuncios: resultado.items.map((anuncio) => ({
      id: texto(anuncio.id),
      text: texto(anuncio.text),
      creationTime: texto(anuncio.creationTime) || null,
      updateTime: texto(anuncio.updateTime) || null,
      state: texto(anuncio.state) || 'PUBLISHED',
      alternateLink: enlaceClassroomPermitido(anuncio.alternateLink, 'actividad'),
      materials: (Array.isArray(anuncio.materials) ? anuncio.materials : [])
        .slice(0, 20)
        .map(mapearMaterial)
        .filter((material) => material !== null)
        .map((material) => ({ tipo: material.tipo, titulo: material.nombre, url: material.enlace }))
    })).filter((anuncio) => anuncio.id)
  };
}

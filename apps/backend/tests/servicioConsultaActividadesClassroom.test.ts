import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ classroomGet: vi.fn(), temas: vi.fn(), token: vi.fn() }));

vi.mock('../src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.js', () => ({
  classroomGet: mocks.classroomGet,
  listarTemasClassroomConEstado: mocks.temas,
  obtenerTokenAccesoClassroom: mocks.token
}));

import { obtenerDetalleActividadClassroom } from '../src/modulos/modulo_integraciones_classroom/servicioConsultaActividadesClassroom.js';

describe('detalle de actividad Classroom', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.token.mockResolvedValue('access-token');
    mocks.classroomGet.mockResolvedValue({
      id: 'cw-1', title: 'Integradora', description: 'Descripción completa', topicId: 'topic-1',
      materials: [{ link: { title: 'Guía', url: 'https://docs.google.com/document/d/doc_123456789/edit' } }]
    });
  });

  it('lee directamente el recurso y conserva descripción/material aunque falle la lista de temas', async () => {
    mocks.temas.mockRejectedValue(new Error('rate limit'));

    await expect(obtenerDetalleActividadClassroom('docente-1', 'course-1', 'cw-1')).resolves.toMatchObject({
      id: 'cw-1', title: 'Integradora', description: 'Descripción completa', topicId: 'topic-1',
      topicName: null, advertenciaTemas: 'CLASSROOM_CONSULTA_ERROR',
      materials: [{ tipo: 'Enlace', nombre: 'Guía', enlace: 'https://docs.google.com/document/d/doc_123456789/edit' }]
    });
    expect(mocks.classroomGet).toHaveBeenCalledTimes(1);
    expect(mocks.classroomGet).toHaveBeenCalledWith('access-token', 'courses/course-1/courseWork/cw-1');
  });

  it('rechaza IDs de actividad que no corresponden al recurso consultado', async () => {
    mocks.classroomGet.mockResolvedValueOnce({ id: 'cw-otro', title: 'No corresponde' });
    await expect(obtenerDetalleActividadClassroom('docente-1', 'course-1', 'cw-1')).rejects.toMatchObject({
      codigo: 'CLASSROOM_ACTIVIDAD_NO_ENCONTRADA', estadoHttp: 404
    });
  });
});

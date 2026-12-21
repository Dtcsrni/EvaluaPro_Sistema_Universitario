import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VisorActividadesClassroom } from '../src/apps/app_docente/VisorActividadesClassroom';

const obtenerMock = vi.hoisted(() => vi.fn());

vi.mock('../src/apps/app_docente/clienteApiDocente', () => ({
  clienteApi: { obtener: (...args: unknown[]) => obtenerMock(...args) }
}));

describe('VisorActividadesClassroom', () => {
  beforeEach(() => vi.clearAllMocks());

  it('filtra por tema y obtiene contenido bajo demanda con consultas GET', async () => {
    obtenerMock.mockImplementation(async (ruta: string) => {
      if (ruta === '/evaluaciones/v2/classroom/cursos') {
        return { cursos: [{ id: 'course-1', name: 'Legalidad', section: '23A' }] };
      }
      if (ruta.includes('/actividades?periodoId=periodo-1')) {
        return {
          actividades: [{
            id: 'work-1',
            title: 'Caso de análisis',
            topicId: 'topic-2',
            topicName: 'Segundo parcial',
            description: 'Analiza el caso con los conceptos del curso.',
            materials: [{ tipo: 'driveFile', titulo: 'Lectura de apoyo' }]
          }]
        };
      }
      if (ruta.endsWith('/actividades/work-1/contenido')) {
        return {
          actividad: {
            id: 'work-1',
            title: 'Caso de análisis',
            description: 'Analiza el caso con los conceptos del curso.',
            topicId: 'topic-2',
            topicName: 'Segundo parcial',
            materials: [],
            contenidos: [{ titulo: 'Lectura de apoyo', texto: 'Texto fuente para elaborar preguntas.' }],
            adjuntosOmitidos: 0
          }
        };
      }
      return {};
    });

    render(
      <VisorActividadesClassroom
        periodos={[{ _id: 'periodo-1', nombre: 'Legalidad y Marketing' }]}
        conectado
        puedeClassroomPull
        classroomDisponible
      />
    );

    await waitFor(() => expect(screen.getByRole('option', { name: /Legalidad · 23A/i })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Curso de Classroom'), { target: { value: 'course-1' } });
    await waitFor(() => expect(screen.getByText('Caso de análisis')).toBeInTheDocument());
    expect(screen.getByText(/Tema: Segundo parcial/)).toBeInTheDocument();
    expect(screen.getByText('Analiza el caso con los conceptos del curso.')).toBeInTheDocument();
    expect(screen.getByText('Lectura de apoyo')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Buscar por actividad o tema/i), { target: { value: 'SEGUNDO PARCIAL' } });
    expect(screen.getByText('Caso de análisis')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Obtener contenido' }));

    await waitFor(() => expect(screen.getByText('Texto fuente para elaborar preguntas.')).toBeInTheDocument());
    expect(obtenerMock).toHaveBeenCalledWith('/evaluaciones/v2/classroom/cursos');
    expect(obtenerMock).toHaveBeenCalledWith('/evaluaciones/v2/classroom/cursos/course-1/actividades?periodoId=periodo-1');
    expect(obtenerMock).toHaveBeenCalledWith('/evaluaciones/v2/classroom/cursos/course-1/actividades/work-1/contenido');
    expect(obtenerMock).toHaveBeenCalledTimes(3);
  });

  it('no consulta Classroom sin permiso de lectura', () => {
    render(
      <VisorActividadesClassroom
        periodos={[]}
        conectado
        puedeClassroomPull={false}
        classroomDisponible
      />
    );

    expect(screen.getByText(/Se requiere permiso de consulta de Classroom/i)).toBeInTheDocument();
    expect(obtenerMock).not.toHaveBeenCalled();
  });
});

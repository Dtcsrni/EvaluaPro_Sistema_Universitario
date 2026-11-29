import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CentroClassroom } from '../src/apps/app_docente/CentroClassroom';
import { clienteApi } from '../src/apps/app_docente/clienteApiDocente';

vi.mock('../src/apps/app_docente/clienteApiDocente', () => ({
  clienteApi: { obtener: vi.fn(), enviar: vi.fn(), actualizar: vi.fn(), baseApi: 'http://localhost:4000/api' }
}));

describe('CentroClassroom', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(clienteApi.enviar).mockResolvedValue({});
    vi.mocked(clienteApi.obtener).mockImplementation(async (ruta) => {
      if (ruta === '/evaluaciones/v2/classroom/estado') return { estado: { conectado: true } };
      if (ruta === '/evaluaciones/v2/classroom/cursos') return { cursos: [{ id: 'course-1', name: 'Ingeniería' }] };
      if (ruta.includes('/actividades?')) return { completa: false, actividades: [{
        id: 'cw-global', title: 'Integradora', description: 'Descripción desde Classroom',
        topicName: 'Global', maxPoints: 100, materials: []
      }] };
      if (ruta.endsWith('/anuncios')) return { completa: true, anuncios: [{
        id: 'post-1', text: 'Aviso importante', creationTime: '2026-11-29T12:00:00Z', materials: []
      }] };
      if (ruta.includes('/alumnos?')) return { alumnosLocales: [], alumnosClassroom: [] };
      if (ruta.includes('/importaciones/historial')) return { historial: [] };
      return {};
    });
  });

  it('muestra el muro, el detalle y el destino Global sin habilitar una importación parcial', async () => {
    const user = userEvent.setup();
    render(<CentroClassroom periodoId="periodo-1" puedeClassroomConectar puedeClassroomPull classroomDisponible />);

    await screen.findByRole('option', { name: 'Ingeniería' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Curso' }), 'course-1');
    expect(await screen.findByText('Aviso importante')).toBeInTheDocument();
    expect(await screen.findByText('Descripción desde Classroom')).toBeInTheDocument();
    expect(await screen.findByText(/lista parcial/i)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Integradora/ }));
    expect(screen.getByRole('combobox', { name: 'Destino de calificación' })).toHaveValue('Evaluación Continua Global');
    expect(screen.getByRole('button', { name: 'Preview importación' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ejecutar importación' })).toBeDisabled();
    expect(clienteApi.enviar).not.toHaveBeenCalledWith('/evaluaciones/v2/classroom/importaciones/preview', expect.anything());
    expect(clienteApi.enviar).not.toHaveBeenCalledWith('/evaluaciones/v2/classroom/importaciones/ejecutar', expect.anything());
  });

  it('consulta contenido solo al pedirlo, usando el recurso detalle por ID', async () => {
    vi.mocked(clienteApi.obtener).mockImplementation(async (ruta) => {
      if (ruta === '/evaluaciones/v2/classroom/estado') return { estado: { conectado: true } };
      if (ruta === '/evaluaciones/v2/classroom/cursos') return { cursos: [{ id: 'course-1', name: 'Ingeniería' }] };
      if (ruta.includes('/actividades?')) return { completa: true, actividades: [{ id: 'cw-1', title: 'Tema 1', description: 'Descripción', materials: [] }] };
      if (ruta.endsWith('/anuncios')) return { completa: true, anuncios: [] };
      if (ruta.includes('/alumnos?')) return { alumnosLocales: [], alumnosClassroom: [] };
      if (ruta.includes('/importaciones/historial')) return { historial: [] };
      if (ruta.endsWith('/actividades/cw-1/contenido')) return { actividad: {
        id: 'cw-1', title: 'Tema 1', description: 'Detalle', topicId: null, topicName: 'Sin tema',
        materials: [], contenidos: [], adjuntosOmitidos: 0
      } };
      return {};
    });
    const user = userEvent.setup();
    render(<CentroClassroom periodoId="periodo-1" puedeClassroomConectar puedeClassroomPull classroomDisponible />);
    await screen.findByRole('option', { name: 'Ingeniería' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Curso' }), 'course-1');
    expect(await screen.findByText('Tema 1')).toBeInTheDocument();
    expect(clienteApi.obtener).not.toHaveBeenCalledWith('/evaluaciones/v2/classroom/cursos/course-1/actividades/cw-1/contenido');
    await user.click(screen.getByRole('button', { name: 'Obtener contenido' }));
    expect(await screen.findByText('Detalle')).toBeInTheDocument();
    await waitFor(() => expect(clienteApi.obtener).toHaveBeenCalledWith('/evaluaciones/v2/classroom/cursos/course-1/actividades/cw-1/contenido'));
  });
});

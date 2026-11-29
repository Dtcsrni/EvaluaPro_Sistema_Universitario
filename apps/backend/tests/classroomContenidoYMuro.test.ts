import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ token: vi.fn(), anuncios: vi.fn(), fetch: vi.fn() }));

vi.mock('../src/modulos/modulo_integraciones_classroom/servicioClassroomGoogle.js', () => ({
  obtenerTokenAccesoClassroom: mocks.token,
  classroomGetAllConEstado: mocks.anuncios
}));

import { consultarAnunciosClassroom } from '../src/modulos/modulo_integraciones_classroom/servicioMuroClassroom.js';
import {
  extraerIdGoogleDoc,
  extraerTextoGoogleDoc,
  leerContenidoMaterialesGoogleDocs
} from '../src/modulos/modulo_integraciones_classroom/servicioContenidoClassroom.js';

describe('contenido de Classroom', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.token.mockResolvedValue('access-token');
    vi.stubGlobal('fetch', mocks.fetch);
  });

  it('solo acepta enlaces canónicos de Google Docs y extrae texto de párrafos y tablas', () => {
    expect(extraerIdGoogleDoc('https://docs.google.com/document/d/doc_123456789/edit')).toBe('doc_123456789');
    expect(extraerIdGoogleDoc('https://drive.google.com/open?id=doc_123456789')).toBe('doc_123456789');
    expect(extraerIdGoogleDoc('https://evil.example/document/d/doc_123456789')).toBeNull();
    expect(extraerTextoGoogleDoc({ body: { content: [
      { paragraph: { elements: [{ textRun: { content: 'Texto principal\n' } }] } },
      { table: { tableRows: [{ tableCells: [{ content: [{ paragraph: { elements: [{ textRun: { content: 'Celda' } }] } }] }] }] } }
    ] } })).toBe('Texto principal\nCelda');
  });

  it('lee documentos adjuntos con token, limita el texto y no intenta descargar otros hosts', async () => {
    mocks.fetch.mockResolvedValue({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ body: { content: [{ paragraph: { elements: [{ textRun: { content: 'Lectura' } }] } }] } }) });
    const contenido = await leerContenidoMaterialesGoogleDocs('access-token', [
      { tipo: 'Google Docs', titulo: 'Lectura', enlace: 'https://drive.google.com/open?id=doc_123456789' },
      { tipo: 'Enlace', titulo: 'Externo', enlace: 'https://example.org/file' }
    ]);

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledWith(
      'https://docs.googleapis.com/v1/documents/doc_123456789?includeTabsContent=true&fields=title%2Cbody%2Ctabs',
      expect.objectContaining({ method: 'GET' })
    );
    expect(contenido).toMatchObject({ contenidos: [
      { titulo: 'Lectura', mimeType: 'application/vnd.google-apps.document', url: 'https://drive.google.com/open?id=doc_123456789', texto: 'Lectura' },
      { titulo: 'Externo', url: 'https://example.org/file', texto: '', error: expect.stringContaining('Google Docs') }
    ], adjuntosOmitidos: 0 });
  });
});

describe('muro de Classroom', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.token.mockResolvedValue('access-token');
    mocks.anuncios.mockResolvedValue({ completa: true, items: [{ id: 'post-1', text: 'Aviso del curso', creationTime: '2026-11-29T12:00:00Z', materials: [{ link: { title: 'Guía', url: 'https://docs.google.com/document/d/doc_123456789/edit' } }], alternateLink: 'https://classroom.google.com/c/course-1/a/post-1/details' }] });
  });

  it('lista anuncios por curso con paginación y enlaces seguros', async () => {
    await expect(consultarAnunciosClassroom('docente-1', 'course-1')).resolves.toMatchObject({
      completa: true,
      anuncios: [{ id: 'post-1', text: 'Aviso del curso', materials: [{ titulo: 'Guía', url: 'https://docs.google.com/document/d/doc_123456789/edit' }] }]
    });
    expect(mocks.anuncios).toHaveBeenCalledWith('access-token', 'courses/course-1/announcements', 'announcements', { pageSize: 100, orderBy: 'updateTime desc' }, true);
  });

  it('reporta los anuncios parciales y no los presenta como completos', async () => {
    mocks.anuncios.mockResolvedValue({ completa: false, errorCode: 'CLASSROOM_API_ERROR', items: [{ id: 'post-1', text: 'Aviso' }] });
    await expect(consultarAnunciosClassroom('docente-1', 'course-1')).resolves.toMatchObject({
      completa: false,
      errores: [{ codigo: 'CLASSROOM_API_ERROR' }],
      anuncios: [{ id: 'post-1' }]
    });
  });

  it('convierte la falta de permiso del muro en capacidad parcial sin romper Classroom', async () => {
    const { ErrorAplicacion } = await import('../src/compartido/errores/errorAplicacion.js');
    mocks.anuncios.mockRejectedValue(new ErrorAplicacion('CLASSROOM_PERMISOS_INSUFICIENTES', 'Permiso no concedido.', 403));
    await expect(consultarAnunciosClassroom('docente-1', 'course-1')).resolves.toMatchObject({
      completa: false,
      errores: [{ codigo: 'CLASSROOM_PERMISOS_INSUFICIENTES' }],
      anuncios: []
    });
  });
});

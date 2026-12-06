import { describe, expect, it } from 'vitest';
import { evaluarCierreJobOmr, type EntradaEvaluarCierreJobOmr } from '../src/modulos/modulo_escaneo_omr/politicaCierreJobOmr.js';

const paginaEsperada = {
  numeroPagina: 1,
  preguntas: [{ numeroPregunta: 1 }, { numeroPregunta: 2 }]
};

function pagina(overrides: Partial<EntradaEvaluarCierreJobOmr['pages'][number]> = {}): EntradaEvaluarCierreJobOmr['pages'][number] {
  return {
    sheetSerial: 'FOL-OMR-P1',
    pageIndex: 1,
    scanStatus: 'accepted',
    autoGradable: true,
    manualReviewRequired: false,
    identityResult: { studentId: 'alumno-1' },
    responses: [
      { numeroPregunta: 1, opcion: 'A', estadoRespuesta: 'respondida', flags: [] },
      { numeroPregunta: 2, opcion: null, estadoRespuesta: 'sin_marca', flags: [] }
    ],
    ...overrides
  };
}

function entrada(overrides: Partial<EntradaEvaluarCierreJobOmr> = {}): EntradaEvaluarCierreJobOmr {
  return {
    expectedPages: [paginaEsperada],
    pages: [pagina()],
    errors: [],
    reviewResolutions: [],
    expectedStudentId: 'alumno-1',
    ...overrides
  };
}

describe('política de cierre de jobs OMR', () => {
  it('permite cerrar una página completa, identificada y elegible', () => {
    expect(evaluarCierreJobOmr(entrada())).toEqual({ canFinalize: true, reasonCodes: [] });
  });

  it('permite una cara requerida sin reactivos cuando el mapa completo contiene reactivos y la página está identificada', () => {
    const caraVacia = pagina({
      sheetSerial: 'FOL-OMR-P2',
      pageIndex: 2,
      autoGradable: false,
      responses: []
    });
    const resultado = evaluarCierreJobOmr(entrada({
      expectedPages: [paginaEsperada, { numeroPagina: 2, preguntas: [] }],
      pages: [pagina(), caraVacia]
    }));
    expect(resultado).toEqual({ canFinalize: true, reasonCodes: [] });
  });

  it('rechaza un mapa sin ningún reactivo calificable', () => {
    const resultado = evaluarCierreJobOmr(entrada({
      expectedPages: [{ numeroPagina: 1, preguntas: [] }],
      pages: [pagina({ responses: [] })]
    }));
    expect(resultado.canFinalize).toBe(false);
    expect(resultado.reasonCodes).toContain('OMR_MAPA_PREGUNTAS_INVALIDO');
  });

  it('rechaza reactivos repetidos entre páginas del mismo mapa', () => {
    const resultado = evaluarCierreJobOmr(entrada({
      expectedPages: [paginaEsperada, { numeroPagina: 2, preguntas: [{ numeroPregunta: 2 }] }],
      pages: [pagina(), pagina({ sheetSerial: 'FOL-OMR-P2', pageIndex: 2, responses: [
        { numeroPregunta: 2, opcion: 'A', estadoRespuesta: 'respondida', flags: [] }
      ] })]
    }));
    expect(resultado.canFinalize).toBe(false);
    expect(resultado.reasonCodes).toContain('OMR_MAPA_PREGUNTAS_INVALIDO');
  });

  it.each([
    ['ambigua', 'OMR_RESPUESTA_REQUIERE_REVISION'],
    ['doble_marca', 'OMR_RESPUESTA_REQUIERE_REVISION'],
    ['tachada', 'OMR_RESPUESTA_REQUIERE_REVISION']
  ])('bloquea el estado %s sin una resolución humana', (estadoRespuesta, codigo) => {
    const resultado = evaluarCierreJobOmr(entrada({
      pages: [pagina({ responses: [
        { numeroPregunta: 1, opcion: null, estadoRespuesta, flags: [] },
        { numeroPregunta: 2, opcion: 'B', estadoRespuesta: 'respondida', flags: [] }
      ] })]
    }));
    expect(resultado.canFinalize).toBe(false);
    expect(resultado.reasonCodes).toContain(codigo);
  });

  it.each([
    ['página faltante', { pages: [] }, 'OMR_PAGINA_FALTANTE'],
    ['página duplicada', { pages: [pagina(), pagina({ sheetSerial: 'FOL-OMR-P1-COPIA' })] }, 'OMR_PAGINA_DUPLICADA'],
    ['reactivo faltante', { pages: [pagina({ responses: [{ numeroPregunta: 1, opcion: 'A', estadoRespuesta: 'respondida' }] })] }, 'OMR_RESPUESTAS_INCOMPLETAS'],
    ['identidad discrepante', { pages: [pagina({ identityResult: { studentId: 'alumno-2' } })] }, 'OMR_IDENTIDAD_DISCREPANTE'],
    ['error de captura', { errors: [{ pageIndex: 2 }] }, 'OMR_ERRORES_PENDIENTES']
  ] as const)('bloquea %s con un código estable', (_caso, cambio, codigo) => {
    const resultado = evaluarCierreJobOmr(entrada(cambio));
    expect(resultado.canFinalize).toBe(false);
    expect(resultado.reasonCodes).toContain(codigo);
  });

  it('acepta una respuesta manual solo si la hoja está aceptada y el motivo quedó registrado', () => {
    const manual = pagina({
      autoGradable: true,
      manualReviewRequired: false,
      responses: [
        { numeroPregunta: 1, opcion: 'B', estadoRespuesta: 'manual_review', flags: ['doble_marca'] },
        { numeroPregunta: 2, opcion: null, estadoRespuesta: 'manual_review', flags: [] }
      ]
    });
    const resultado = evaluarCierreJobOmr(entrada({
      pages: [manual],
      reviewResolutions: [{ sheetSerial: manual.sheetSerial, resolutionReason: 'Cotejo de cada respuesta con el original.' }]
    }));
    expect(resultado).toEqual({ canFinalize: true, reasonCodes: [] });
  });
});

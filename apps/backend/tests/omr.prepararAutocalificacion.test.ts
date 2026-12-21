import { describe, expect, it } from 'vitest';
import { prepararAutocalificacionOmr, type EvidenciaPaginaAutoOmr } from '../src/modulos/modulo_escaneo_omr/infra/prepararAutocalificacionOmr.js';

const QR_PAGINA = 'EXAMEN:EXAM-01:FOL-01:P1:TV4';

function paginaBase(): EvidenciaPaginaAutoOmr {
  return {
    examId: 'EXAM-01',
    folio: 'FOL-01',
    examPage: 1,
    identityStatus: 'confirmed',
    identityResult: { studentId: 'student-01', studentName: 'Alumno ficticio' },
    scanStatus: 'accepted',
    exceptions: [],
    responses: [
      { numeroPregunta: 1, opcion: 'B', confianza: 0.96, estadoRespuesta: 'respondida', flags: [] },
      { numeroPregunta: 2, opcion: null, confianza: 0, estadoRespuesta: 'ambigua', flags: ['bajo_contraste'] }
    ],
    analysisEvidence: {
      estadoAnalisis: 'ok',
      calidadPagina: 0.95,
      confianzaPromedioPagina: 0.48,
      ratioAmbiguas: 0.5,
      templateVersionDetectada: 4,
      engineVersion: 'omr-test',
      geomQuality: 0.96,
      photoQuality: 0.95,
      decisionPolicy: 'conservadora_v2',
      qrTexto: QR_PAGINA,
      motivosRevision: []
    }
  };
}

function preparar(pages: readonly EvidenciaPaginaAutoOmr[], expectedPages = [1]) {
  return prepararAutocalificacionOmr({
    pages,
    expectedExamId: 'EXAM-01',
    expectedFolio: 'FOL-01',
    expectedPages,
    expectedQuestions: 2,
    expectedQrByPage: new Map([[1, QR_PAGINA]]),
    identityStudentId: 'student-01'
  });
}

describe('prepararAutocalificacionOmr', () => {
  it('permite puntuar cero por contraste ambiguo si QR, página e identidad son íntegros', () => {
    const resultado = preparar([paginaBase()]);

    expect(resultado.elegible).toBe(true);
    expect(resultado.causas).toEqual([]);
    expect(resultado.respuestas).toMatchObject([
      { numeroPregunta: 1, opcion: 'B', estadoRespuesta: 'respondida' },
      { numeroPregunta: 2, opcion: null, estadoRespuesta: 'ambigua', flags: ['bajo_contraste'] }
    ]);
  });

  it('no permite recuperar por confianza una letra que conserva la señal de bajo contraste', () => {
    const page = paginaBase();
    page.responses[1] = {
      numeroPregunta: 2,
      opcion: 'C',
      confianza: 0.99,
      estadoRespuesta: 'respondida',
      flags: ['bajo_contraste']
    };

    const resultado = preparar([page]);

    expect(resultado.elegible).toBe(false);
    expect(resultado.causas).toContain('OMR_POLITICA_AUTO_RECHAZA');
  });

  it('mantiene bloqueadas las páginas que ya requieren revisión global', () => {
    const page = paginaBase();
    page.scanStatus = 'needs_review';

    const resultado = preparar([page]);

    expect(resultado.elegible).toBe(false);
    expect(resultado.causas).toContain('OMR_PAGINA_REQUIERE_REVISION');
  });

  it('distingue páginas esperadas faltantes de páginas extra fuera del mapa', () => {
    const faltante = preparar([paginaBase()], [1, 2]);
    expect(faltante.causas).toContain('OMR_PAGINAS_INCOMPLETAS_O_DUPLICADAS');
    expect(faltante.causas).not.toContain('OMR_PAGINAS_FUERA_DE_MAPA');

    const extra = preparar([paginaBase(), { ...paginaBase(), examPage: 2 }], [1]);
    expect(extra.causas).toContain('OMR_PAGINAS_FUERA_DE_MAPA');
    expect(extra.elegible).toBe(false);
  });
});

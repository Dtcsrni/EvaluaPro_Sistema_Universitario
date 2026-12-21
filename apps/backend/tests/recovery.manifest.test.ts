/**
 * recovery.manifest.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { describe, expect, it } from 'vitest';
import {
  construirRecoveryBundle,
  construirAnswerKeyArtifact,
  construirRecoveryManifest,
  reconstruirClaveDesdeRecoveryManifest,
  verificarAnswerKeyArtifact,
  verificarRecoveryBundle,
  verificarRecoveryManifest
} from '../src/modulos/modulo_generacion_pdf/domain/recoveryManifest.js';
import { construirTextoQrExamenPagina } from '../src/modulos/modulo_generacion_pdf/domain/qrExamen.js';

function crearEntradaRecoveryManifest(params: { examId: string; folio: string; loteId: string }) {
  const preguntas = [{
    id: 'q1',
    enunciado: 'Reactivo de prueba',
    opciones: [
      { texto: 'Correcta', esCorrecta: true },
      { texto: 'Distractor 1', esCorrecta: false },
      { texto: 'Distractor 2', esCorrecta: false },
      { texto: 'Distractor 3', esCorrecta: false },
      { texto: 'Distractor 4', esCorrecta: false }
    ]
  }];
  const mapaVariante = {
    ordenPreguntas: ['q1'],
    ordenOpcionesPorPregunta: { q1: [2, 0, 4, 1, 3] }
  };
  const mapaOmr = {
    margenMm: 10,
    templateVersion: 4 as const,
    perfilLayout: {
      gridStepPt: 12,
      headerHeightFirst: 100,
      headerHeightOther: 80,
      bottomSafePt: 30,
      usarRellenosDecorativos: false,
      usarEtiquetaOmrSolida: true
    },
    perfil: {
      qrSize: 72,
      qrPadding: 8,
      qrMarginModulos: 2,
      marcasEsquina: 'cuadrados' as const,
      marcaCuadradoSize: 10,
      marcaCuadradoQuietZone: 4,
      burbujaRadio: 8,
      burbujaPasoY: 18,
      cajaOmrAncho: 52,
      fiducialSize: 6
    },
    paginas: [{ numeroPagina: 1, preguntas: [{ numeroPregunta: 1, idPregunta: 'q1', opciones: [] }] }]
  };
  return {
    examId: params.examId,
    docenteId: 'DOC-001',
    periodoId: 'PER-001',
    plantillaId: 'PLA-001',
    loteId: params.loteId,
    folio: params.folio,
    templateVersion: 4 as const,
    preguntas,
    mapaVariante,
    mapaOmr,
    paginas: [{ numero: 1, qrTexto: '', preguntasDel: 1, preguntasAl: 1 }],
    pdfBytes: new Uint8Array([1, 2, 3])
  } satisfies Parameters<typeof construirRecoveryManifest>[0];
}

describe('recovery manifests', () => {
  it('construye y verifica un manifiesto de recuperación por examen', () => {
    const qr = construirTextoQrExamenPagina({
      folio: 'FOLIO-R1',
      numeroPagina: 1,
      templateVersion: 4,
      examId: 'EXAM-001',
      totalPreguntas: 2,
      preguntaDesde: 1,
      preguntaHasta: 2,
      questionIdsPagina: ['q1', 'q2'],
      mapaVariante: {
        ordenPreguntas: ['q1', 'q2'],
        ordenOpcionesPorPregunta: {
          q1: [1, 0, 2, 3, 4],
          q2: [4, 3, 2, 1, 0]
        }
      },
      preguntas: [
        {
          id: 'q1',
          enunciado: 'Uno',
          opciones: [
            { texto: 'A', esCorrecta: false },
            { texto: 'B', esCorrecta: true },
            { texto: 'C', esCorrecta: false },
            { texto: 'D', esCorrecta: false },
            { texto: 'E', esCorrecta: false }
          ]
        },
        {
          id: 'q2',
          enunciado: 'Dos',
          opciones: [
            { texto: 'A', esCorrecta: false },
            { texto: 'B', esCorrecta: false },
            { texto: 'C', esCorrecta: false },
            { texto: 'D', esCorrecta: false },
            { texto: 'E', esCorrecta: true }
          ]
        }
      ]
    });

    const manifest = construirRecoveryManifest({
      examId: 'EXAM-001',
      docenteId: 'DOC-001',
      periodoId: 'PER-001',
      plantillaId: 'PLA-001',
      loteId: 'LOT-001',
      folio: 'FOLIO-R1',
      templateVersion: 4,
      preguntas: [
        {
          id: 'q1',
          enunciado: 'Uno',
          opciones: [
            { texto: 'A', esCorrecta: false },
            { texto: 'B', esCorrecta: true },
            { texto: 'C', esCorrecta: false },
            { texto: 'D', esCorrecta: false },
            { texto: 'E', esCorrecta: false }
          ]
        },
        {
          id: 'q2',
          enunciado: 'Dos',
          opciones: [
            { texto: 'A', esCorrecta: false },
            { texto: 'B', esCorrecta: false },
            { texto: 'C', esCorrecta: false },
            { texto: 'D', esCorrecta: false },
            { texto: 'E', esCorrecta: true }
          ]
        }
      ],
      mapaVariante: {
        ordenPreguntas: ['q1', 'q2'],
        ordenOpcionesPorPregunta: {
          q1: [1, 0, 2, 3, 4],
          q2: [4, 3, 2, 1, 0]
        }
      },
      paginas: [{ numero: 1, qrTexto: qr, preguntasDel: 1, preguntasAl: 2 }],
      pdfBytes: new Uint8Array([1, 2, 3]),
      mapaOmr: {
        margenMm: 10,
        templateVersion: 4,
        perfilLayout: {
          gridStepPt: 12,
          headerHeightFirst: 100,
          headerHeightOther: 80,
          bottomSafePt: 30,
          usarRellenosDecorativos: false,
          usarEtiquetaOmrSolida: true
        },
        perfil: {
          qrSize: 72,
          qrPadding: 8,
          qrMarginModulos: 2,
          marcasEsquina: 'cuadrados',
          marcaCuadradoSize: 10,
          marcaCuadradoQuietZone: 4,
          burbujaRadio: 8,
          burbujaPasoY: 18,
          cajaOmrAncho: 52,
          fiducialSize: 6
        },
        paginas: [
          {
            numeroPagina: 1,
            qr: { texto: qr, x: 10, y: 10, size: 72, padding: 8 },
            marcasPagina: {
              tipo: 'cuadrados',
              size: 10,
              quietZone: 4,
              tl: { x: 0, y: 0 },
              tr: { x: 100, y: 0 },
              bl: { x: 0, y: 100 },
              br: { x: 100, y: 100 }
            },
            preguntas: [
              {
                numeroPregunta: 1,
                idPregunta: 'q1',
                opciones: []
              },
              {
                numeroPregunta: 2,
                idPregunta: 'q2',
                opciones: []
              }
            ]
          }
        ]
      }
    });

    expect(manifest.keyId).toBeTruthy();
    expect(manifest.qrKeyId).toBeTruthy();
    expect(manifest.variantHash).toMatch(/^[A-Z0-9]{12}$/);
    expect(manifest.answerKeyHash).toMatch(/^[A-Z0-9]{12}$/);
    expect(manifest.manifestHash).toMatch(/^[A-Z0-9]{32}$/);
    expect(manifest.traceability.schema).toBe('omr-recovery-trace-v1');
    expect(manifest.traceability.mapaOmrHash).toMatch(/^[A-Z0-9]{64}$/);
    expect(manifest.traceability.sourcePdfSha256).toMatch(/^[A-Z0-9]{64}$/);
    expect(manifest.answerKeySnapshot.hash).toMatch(/^[A-Z0-9]{64}$/);
    expect(manifest.answerKeySnapshot.entries.map((entry) => entry.correctLetterVisible)).toEqual(['A', 'A']);
    expect(reconstruirClaveDesdeRecoveryManifest(manifest)?.map((entry) => entry.correcta)).toEqual(['A', 'A']);
    expect(verificarRecoveryManifest(manifest)).toBe(true);
    const artifact = construirAnswerKeyArtifact(manifest);
    expect(artifact).toMatchObject({
      schema: 'omr-answer-key-artifact-v1',
      manifestHash: manifest.manifestHash,
      answerKeySnapshotHash: manifest.answerKeySnapshot.hash,
      sourcePdfSha256: manifest.traceability.sourcePdfSha256
    });
    expect(artifact.entries).toEqual(manifest.answerKeySnapshot.entries);
    expect(artifact.questionOrder.map((entry) => entry.optionOrder)).toEqual([[1, 0, 2, 3, 4], [4, 3, 2, 1, 0]]);
    expect(verificarAnswerKeyArtifact(artifact, manifest)).toBe(true);
    expect(verificarAnswerKeyArtifact({
      ...artifact,
      entries: artifact.entries.map((entry, index) => index === 0 ? { ...entry, correctLetterVisible: 'E' } : entry)
    }, manifest)).toBe(false);

    const manifestAlterado = {
      ...manifest,
      answerKeySnapshot: {
        ...manifest.answerKeySnapshot,
        entries: manifest.answerKeySnapshot.entries.map((entry, index) => index === 0
          ? { ...entry, correctLetterVisible: 'E' }
          : entry)
      }
    };
    expect(verificarRecoveryManifest(manifestAlterado)).toBe(false);
    expect(reconstruirClaveDesdeRecoveryManifest(manifestAlterado)).toBeNull();
  });

  it('rechaza manifiestos sin clave única, orden completo o vínculo al PDF', () => {
    const input = crearEntradaRecoveryManifest({ examId: 'EXAM-INVALID', folio: 'FOLIO-INVALID', loteId: 'LOT-INVALID' });
    const pregunta = input.preguntas[0]!;
    expect(() => construirRecoveryManifest({
      ...input,
      preguntas: [{ ...pregunta, opciones: pregunta.opciones.map((option) => ({ ...option, esCorrecta: false })) }]
    })).toThrowError(expect.objectContaining({ codigo: 'RECOVERY_MANIFEST_INCOMPLETO' }));
    expect(() => construirRecoveryManifest({
      ...input,
      mapaVariante: { ...input.mapaVariante, ordenOpcionesPorPregunta: { q1: [0, 0, 2, 3, 4] } }
    })).toThrowError(expect.objectContaining({ codigo: 'RECOVERY_MANIFEST_INCOMPLETO' }));
    expect(() => construirRecoveryManifest({ ...input, pdfBytes: new Uint8Array() }))
      .toThrowError(expect.objectContaining({ codigo: 'RECOVERY_MANIFEST_INCOMPLETO' }));
  });

  it('construye y verifica un bundle de recuperación por lote', () => {
    const manifest1 = construirRecoveryManifest(crearEntradaRecoveryManifest({ examId: 'EX-1', folio: 'FOLIO-1', loteId: 'LOT-001' }));
    const manifest2 = construirRecoveryManifest(crearEntradaRecoveryManifest({ examId: 'EX-2', folio: 'FOLIO-2', loteId: 'LOT-001' }));
    const bundle = construirRecoveryBundle({
      loteId: 'LOT-001',
      docenteId: 'DOC-001',
      periodoId: 'PER-001',
      plantillaId: 'PLA-001',
      templateVersion: 4,
      manifests: [manifest1, manifest2]
    });

    expect(bundle.keyId).toBeTruthy();
    expect(bundle.totalExamenes).toBe(2);
    expect(bundle.questionBank).toHaveLength(1);
    expect(verificarRecoveryBundle(bundle)).toBe(true);
    expect(() => construirRecoveryBundle({
      loteId: 'LOT-001',
      docenteId: 'DOC-001',
      periodoId: 'PER-001',
      plantillaId: 'PLA-001',
      templateVersion: 4,
      manifests: [{ ...manifest1, questions: [] }]
    })).toThrowError(expect.objectContaining({ codigo: 'RECOVERY_BUNDLE_MANIFIESTO_INVALIDO' }));
  });
});

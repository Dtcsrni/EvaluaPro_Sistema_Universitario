/**
 * qrEscaneoOmr.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
// Pruebas de escaneo QR asociado a un examen generado (OMR).
import request from 'supertest';
import QRCode from 'qrcode';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app.js';
import { extraerResumenQrExamen } from '../../src/modulos/modulo_generacion_pdf/domain/qrExamen.js';
import { cerrarSqliteTest, conectarSqliteTest, limpiarSqliteTest } from '../utils/sqliteTestDatabase.js';
import { verificarReactivoPrueba } from '../utils/verificarReactivoPrueba.js';

function invalidarFirmaQr(textoQr: string) {
  const qr = String(textoQr);
  if (/:S:[A-Z0-9_-]{16}$/i.test(qr)) return qr.replace(/:S:[A-Z0-9_-]{16}$/i, ':S:AAAAAAAAAAAAAAAA');
  if (/:SG:H1[A-Z0-9]{24}$/i.test(qr)) return qr.replace(/:SG:H1[A-Z0-9]{24}$/i, ':SG:H1AAAAAAAAAAAAAAAAAAAAAAAA');
  return `${qr}:SG:H1AAAAAAAAAAAAAAAAAAAAAAAA`;
}

describe('escaneo OMR: QR asociado a examen', () => {
  const app = crearApp();
  const TEST_TIMEOUT_QR_MS = 300_000;
  const QR_IMAGE_WIDTH = 512;
  const preguntasPorEscenario = 5;

  beforeAll(async () => {
    await conectarSqliteTest();
  });

  beforeEach(async () => {
    await limpiarSqliteTest();
  });

  afterAll(async () => {
    await cerrarSqliteTest();
  });

  async function registrarDocente() {
    const respuesta = await request(app)
      .post('/api/autenticacion/registrar')
      .send({
        nombreCompleto: 'Docente Prueba',
        correo: 'docente@prueba.test',
        contrasena: 'Secreto123!'
      })
      .expect(201);
    return respuesta.body.token as string;
  }

  async function prepararExamenBasico(auth: { Authorization: string }) {
    const periodoResp = await request(app)
      .post('/api/periodos')
      .set(auth)
      .send({
        nombre: 'Periodo 2025',
        fechaInicio: '2025-01-01',
        fechaFin: '2025-06-01',
        grupos: ['A']
      })
      .expect(201);
    const periodoId = periodoResp.body.periodo._id as string;

    const alumnoResp = await request(app)
      .post('/api/alumnos')
      .set(auth)
      .send({
        periodoId,
        matricula: 'CUH512410168',
        nombreCompleto: 'Alumno Prueba',
        correo: 'alumno@prueba.test',
        grupo: 'A'
      })
      .expect(201);
    const alumnoId = alumnoResp.body.alumno._id as string;

    const temaResp = await request(app)
      .post('/api/banco-preguntas/temas')
      .set(auth)
      .send({ periodoId, nombre: 'Tema QR OMR' })
      .expect(201);
    const temaId = String(temaResp.body.tema._id);
    const preguntasDeAplicacionesWeb = [
      {
        enunciado: '¿Qué práctica ayuda a reutilizar una interfaz que aparece en varias pantallas?',
        opciones: ['Extraerla como componente con propiedades explícitas', 'Copiar y pegar todo su marcado', 'Guardar el marcado en una ruta temporal', 'Duplicar los estilos por cada pantalla', 'Renderizarla como imagen estática']
      },
      {
        enunciado: '¿Qué conviene hacer con los datos de un formulario antes de guardarlos?',
        opciones: ['Validar formato y reglas del dominio en el servidor', 'Confiar solo en el atributo placeholder', 'Convertir cualquier valor vacío en cero', 'Aceptar los datos y corregirlos al mostrarlos', 'Desactivar la validación para acelerar el envío']
      },
      {
        enunciado: '¿Qué mecanismo permite cambiar una vista sin recargar el documento completo?',
        opciones: ['Actualizar el estado de la interfaz y renderizar la vista afectada', 'Reiniciar el servidor después de cada clic', 'Sustituir el sitio por una captura de pantalla', 'Duplicar la página en una ventana nueva', 'Borrar el historial del navegador']
      },
      {
        enunciado: '¿Qué respuesta HTTP indica que una solicitud autenticada carece de permisos?',
        opciones: ['403 Forbidden', '200 OK', '301 Moved Permanently', '304 Not Modified', '418 I\'m a teapot']
      },
      {
        enunciado: '¿Qué atributo asocia una etiqueta accesible con su control de formulario?',
        opciones: ['for con el id del control', 'src con el nombre del control', 'href con la etiqueta', 'target con el valor', 'download con el formulario']
      }
    ];
    const lote = {
      contract: 'evaluapro.reactivos.batch',
      schemaVersion: 1,
      batchId: `qr-omr-${Date.now()}`,
      target: { periodoId, temaIds: [temaId] },
      source: {
        kind: 'manual',
        generator: 'qr-omr-integration-test',
        generatedAt: new Date().toISOString()
      },
      items: preguntasDeAplicacionesWeb.slice(0, preguntasPorEscenario).map((pregunta, indice) => ({
        externalKey: `qr-omr-${Date.now()}-${indice + 1}`,
        itemId: null,
        expectedVersion: null,
        format: 'omr.mcq5',
        stem: { format: 'richtext', value: pregunta.enunciado },
        options: pregunta.opciones.map((value, index) => ({
          key: ['A', 'B', 'C', 'D', 'E'][index]!,
          value,
          isCorrect: index === 0
        })),
        metadata: { difficultyHypothesis: 'medium' },
        provenance: { origin: 'authored', confidence: 1, notes: 'fixture QR OMR' }
      }))
    };
    const preview = await request(app)
      .post('/api/banco-preguntas/importaciones/preview')
      .set(auth)
      .send(lote)
      .expect(200);
    const confirmado = await request(app)
      .post(`/api/banco-preguntas/importaciones/${preview.body.importId}/confirmar`)
      .set(auth)
      .send({ planHash: preview.body.planHash, payload: lote })
      .expect(200);
    const preguntasIds: string[] = [];
    for (const reactivoId of confirmado.body.reactivoIds as string[]) {
      await verificarReactivoPrueba(app, auth, String(reactivoId));
      await request(app).post(`/api/banco-preguntas/reactivos/${reactivoId}/revisar`).set(auth).send({}).expect(200);
      const publicado = await request(app)
        .post(`/api/banco-preguntas/reactivos/${reactivoId}/publicar`)
        .set(auth)
        .send({})
        .expect(200);
      preguntasIds.push(String(publicado.body.legacyPreguntaId));
    }

    const plantillaResp = await request(app)
      .post('/api/examenes/plantillas')
      .set(auth)
      .send({
        periodoId,
        tipo: 'parcial',
        titulo: 'Parcial 1',
        numeroPaginas: 2,
        preguntasIds
      })
      .expect(201);
    const plantillaId = plantillaResp.body.plantilla._id as string;

    await request(app)
      .get(`/api/examenes/plantillas/${plantillaId}/previsualizar/pdf/visual`)
      .set(auth)
      .expect(200);

    const examenResp = await request(app)
      .post('/api/examenes/generados')
      .set(auth)
      .send({ plantillaId });
    if (examenResp.status !== 201) {
      throw new Error(`Generación QR OMR falló: HTTP ${examenResp.status}, detalle ${JSON.stringify(examenResp.body)}`);
    }

    const examenId = examenResp.body.examenGenerado._id as string;
    const folio = examenResp.body.examenGenerado.folio as string;
    const paginas = examenResp.body.examenGenerado.paginas as Array<{ numero: number; qrTexto: string }>;

    return { periodoId, alumnoId, examenId, folio, paginas };
  }

  it('lee el QR esperado de una imagen y lo asocia al folio/pagina', async () => {
    const token = await registrarDocente();
    const auth = { Authorization: `Bearer ${token}` };

    const { folio, paginas } = await prepararExamenBasico(auth);

    expect(Array.isArray(paginas)).toBe(true);
    expect(paginas.length).toBeGreaterThan(0);
    expect(paginas[0].numero).toBe(1);

    const qrEsperado = `EXAMEN:${folio}:P1:O1.1.0`;
    const resumenQr = extraerResumenQrExamen(String(paginas[0].qrTexto || ''));
    expect(resumenQr).not.toBeNull();
    expect(resumenQr?.folio).toBe(folio);
    expect(resumenQr?.numeroPagina).toBe(1);
    expect(resumenQr?.templateVersion).toBe(4);
    expect(resumenQr?.keyId).toBeUndefined();
    expect(resumenQr?.qrPayloadMode).toBe('manifest-bound');
    expect(resumenQr?.variantHash).toBeUndefined();
    expect(resumenQr?.answerKeyHash).toBeUndefined();
    expect(resumenQr?.pageAnswerKey).toBeUndefined();
    expect(resumenQr?.payloadSignatureMode).toBe('none');
    expect(resumenQr?.payloadSignature).toBeUndefined();

    const qrParaImagen = String(paginas[0].qrTexto || qrEsperado);
    const imagenBase64 = await QRCode.toDataURL(qrParaImagen, { margin: 1, width: QR_IMAGE_WIDTH });

    const resp = await request(app)
      .post('/api/omr/analizar')
      .set(auth)
      .send({
        folio,
        numeroPagina: 1,
        imagenBase64
      })
      .expect(200);

    const resultado = resp.body.resultado as {
      qrTexto?: string;
      advertencias: string[];
      engineVersion?: string;
      geomQuality?: number;
      photoQuality?: number;
      decisionPolicy?: string;
      motivosRevision?: string[];
    };
    expect(resultado.qrTexto).toBe(qrParaImagen);
    expect(resultado.advertencias).not.toContain('No se detecto QR en la imagen');
    expect(Array.isArray(resultado.advertencias)).toBe(true);
    expect(resultado.engineVersion).toBeDefined();
    expect(typeof resultado.geomQuality).toBe('number');
    expect(typeof resultado.photoQuality).toBe('number');
    expect(typeof resultado.decisionPolicy).toBe('string');
    expect(Array.isArray(resultado.motivosRevision)).toBe(true);
  }, TEST_TIMEOUT_QR_MS);

  it('si el QR corresponde a otro folio, lo detecta y advierte mismatch', async () => {
    const token = await registrarDocente();
    const auth = { Authorization: `Bearer ${token}` };

    const { folio } = await prepararExamenBasico(auth);

    const qrIncorrecto = 'OTROFOLIO';
    const imagenBase64 = await QRCode.toDataURL(qrIncorrecto, { margin: 1, width: QR_IMAGE_WIDTH });

    const resp = await request(app)
      .post('/api/omr/analizar')
      .set(auth)
      .send({
        folio,
        numeroPagina: 1,
        imagenBase64
      })
      .expect(200);

    const resultado = resp.body.resultado as { qrTexto?: string; advertencias: string[] };
    expect(resultado.qrTexto).toBe(qrIncorrecto);
    expect(resultado.advertencias).toContain('El QR no coincide con el examen esperado');
  }, TEST_TIMEOUT_QR_MS);

  it('rechaza un QR con firma de integridad invalida', async () => {
    const token = await registrarDocente();
    const auth = { Authorization: `Bearer ${token}` };

    const { folio, paginas } = await prepararExamenBasico(auth);
    const qrManipulado = invalidarFirmaQr(String(paginas[0]?.qrTexto ?? ''));
    const imagenBase64 = await QRCode.toDataURL(qrManipulado, { margin: 1, width: QR_IMAGE_WIDTH });

    const resp = await request(app)
      .post('/api/omr/analizar')
      .set(auth)
      .send({
        folio,
        numeroPagina: 1,
        imagenBase64
      })
      .expect(409);

    expect(resp.body.error.codigo).toBe('OMR_QR_FIRMA_INVALIDA');
  }, TEST_TIMEOUT_QR_MS);
});


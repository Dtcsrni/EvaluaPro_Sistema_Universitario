/**
 * pdf.paridad.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { PDFDocument, rgb } from 'pdf-lib';
import { PDFParse } from 'pdf-parse';
import fs from 'node:fs/promises';
import os from 'node:os';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { detectarQrRgba } from '../scripts/omr-qr-preprint-check.js';
import { generarPdfExamen } from '../src/modulos/modulo_generacion_pdf/servicioGeneracionPdf.js';
import { ejecutarProcesoPdfLimitado } from '../src/modulos/modulo_generacion_pdf/infra/procesoPdfLimitado.js';
import { rasterizarPdfParaPreview } from '../src/modulos/modulo_generacion_pdf/infra/rasterizadorPdfPreview.js';
import { mapearPreguntasBase } from '../src/modulos/modulo_generacion_pdf/shared/controladorGeneracionPdfShared.js';
import type { MapaVariante, PreguntaBase } from '../src/modulos/modulo_generacion_pdf/servicioVariantes.js';

function crearParametros(cantidadPreguntas = 12) {
  const preguntas: PreguntaBase[] = [];
  const ordenPreguntas: string[] = [];
  const ordenOpcionesPorPregunta: Record<string, number[]> = {};

  for (let i = 1; i <= cantidadPreguntas; i += 1) {
    const id = `p${i}`;
    preguntas.push({
      id,
      enunciado: `Pregunta ${i}`,
      opciones: [
        { texto: 'A', esCorrecta: i % 5 === 1 },
        { texto: 'B', esCorrecta: i % 5 === 2 },
        { texto: 'C', esCorrecta: i % 5 === 3 },
        { texto: 'D', esCorrecta: i % 5 === 4 },
        { texto: 'E', esCorrecta: i % 5 === 0 }
      ]
    });
    ordenPreguntas.push(id);
    ordenOpcionesPorPregunta[id] = [0, 1, 2, 3, 4];
  }

  const mapaVariante: MapaVariante = { ordenPreguntas, ordenOpcionesPorPregunta };
  return {
    titulo: 'TV4 Contract',
    folio: 'TV4-TEST-001',
    preguntas,
    mapaVariante,
    tipoExamen: 'parcial' as const,
    totalPaginas: 2,
    margenMm: 10,
    templateVersion: 4 as const
  };
}

describe('pdf OMR canónico', () => {
  it('detiene procesos de rasterizado al vencer su límite de tiempo', async () => {
    await expect(ejecutarProcesoPdfLimitado(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], 100))
      .rejects.toMatchObject({ code: 'ETIMEDOUT', killed: true, signal: 'SIGTERM' });
  });

  it('coalesce previews concurrentes del mismo PDF y devuelve páginas válidas', async () => {
    const documento = await PDFDocument.create();
    documento.addPage([612, 792]);
    const pdf = Buffer.from(await documento.save());
    const inicio = await fs.readdir(os.tmpdir());
    const temporalAntes = new Set(inicio.filter((nombre) => nombre.startsWith('evaluapro-pdf-preview-')));

    const [primero, segundo] = await Promise.all([
      rasterizarPdfParaPreview(pdf, { cantidadPaginas: 1, dpi: 144 }),
      rasterizarPdfParaPreview(pdf, { cantidadPaginas: 1, dpi: 144 })
    ]);

    expect(primero).toBe(segundo);
    expect(primero.paginasTotales).toBe(1);
    expect(primero.paginas).toHaveLength(1);
    expect(primero.paginas[0]?.width).toBeGreaterThan(0);
    expect(primero.paginas[0]?.height).toBeGreaterThan(0);
    const temporalDespues = await fs.readdir(os.tmpdir());
    expect(temporalDespues.filter((nombre) => nombre.startsWith('evaluapro-pdf-preview-') && !temporalAntes.has(nombre))).toEqual([]);
  });

  it('limpia prefijos del banco y mantiene todos los reactivos dentro de dos páginas', async () => {
    const etiquetas = ['HTTP', 'Express', 'API REST', 'JSON', 'MongoDB', 'Mongoose', 'CRUD', 'Node.js', 'Manejo de errores', 'Express', 'CORS', 'JSON', 'HTTP'];
    const preguntasBanco = etiquetas.map((etiqueta, indice) => ({
      id: `banco-${indice + 1}`,
      versionActual: 1,
      versiones: [{
        numeroVersion: 1,
        enunciado: `${indice + 16}. ${etiqueta}\n\nAnaliza el comportamiento descrito y selecciona la respuesta correcta.`,
        opciones: [
          { texto: 'Opción correcta', esCorrecta: true },
          { texto: 'Opción alternativa uno', esCorrecta: false },
          { texto: 'Opción alternativa dos', esCorrecta: false },
          { texto: 'Opción alternativa tres', esCorrecta: false },
          { texto: 'Opción alternativa cuatro', esCorrecta: false }
        ]
      }]
    }));
    const preguntas = mapearPreguntasBase(preguntasBanco);
    const resultado = await generarPdfExamen({
      ...crearParametros(1),
      preguntas,
      mapaVariante: {
        ordenPreguntas: preguntas.map((pregunta) => pregunta.id),
        ordenOpcionesPorPregunta: Object.fromEntries(preguntas.map((pregunta) => [pregunta.id, [0, 1, 2, 3, 4]]))
      },
      totalPaginas: 2,
      bookletConfig: { densityMode: 'compact' }
    });

    expect(resultado.paginas.length).toBeLessThanOrEqual(2);
    expect(resultado.preguntasRestantes).toBe(0);
    expect(resultado.mapaOmr.paginas.flatMap((pagina) => pagina.preguntas)).toHaveLength(preguntas.length);

    const texto = (await new PDFParse({ data: new Uint8Array(resultado.pdfBytes) }).getText()).text;
    expect(texto).not.toMatch(/17\.\s*HTTP/);
    expect(texto).not.toMatch(/18\.\s*Express/);
    expect(texto).toContain('Analiza el comportamiento descrito');
  });

  it('genera PDF carta válido y mapa OMR canónico', async () => {
    const resultado = await generarPdfExamen(crearParametros(16));

    expect(resultado.pdfBytes.byteLength).toBeGreaterThan(10_000);
    expect(resultado.mapaOmr.templateVersion).toBe(4);
    expect(resultado.mapaOmr.markerSpec?.family).toBe('solid_square_4pt_v1');
    expect(resultado.mapaOmr.markerSpec?.sizeMm).toBeCloseTo(2.3, 2);
    expect(resultado.mapaOmr.paginas[0]?.markerSpec?.family).toBe('solid_square_4pt_v1');
    expect(resultado.mapaOmr.paginas[0]?.templateVersion).toBe(4);
    expect(resultado.mapaOmr.paginas[0]?.engineHints?.forceSimpleScale).toBe(false);
    expect(resultado.mapaOmr.paginas[0]?.engineHints?.useMapCoordinatesStrict).toBe(false);
    expect(resultado.mapaOmr.blockSpec?.opcionesPorPregunta).toBe(5);
    expect(resultado.mapaOmr.engineHints?.preferredEngine).toBe('cv');
    expect(resultado.mapaOmr.impresion).toEqual({
      modo: 'duplex',
      volteo: 'borde-largo',
      paginasPorHoja: 2,
      toleranciaRegistroMm: 3
    });
    expect(Array.isArray(resultado.mapaOmr.paginas)).toBe(true);
    expect(resultado.mapaOmr.paginas.length).toBeGreaterThan(0);

    const doc = await PDFDocument.load(resultado.pdfBytes);
    const first = doc.getPage(0);
    const { width, height } = first.getSize();
    expect(width).toBeCloseTo(612, 0);
    expect(height).toBeCloseTo(792, 0);
  });

  it('mantiene el layout neutral para opciones extensas y conserva la correspondencia OMR', async () => {
    const textoLargo = 'Evaluar conjuntamente el contexto del mercado, las necesidades verificadas del público y la capacidad real de la empresa antes de seleccionar una propuesta de valor para el lanzamiento.';
    const opciones = [
      { texto: textoLargo, esCorrecta: true },
      { texto: 'Atender el grupo con más seguidores.', esCorrecta: false },
      { texto: 'Elegir el segmento más grande.', esCorrecta: false },
      { texto: 'Priorizar el costo menor.', esCorrecta: false },
      { texto: 'Usar la campaña anterior.', esCorrecta: false }
    ];
    const parametros = crearParametros(1);
    parametros.preguntas[0]!.opciones = opciones;
    parametros.mapaVariante.ordenOpcionesPorPregunta.p1 = [4, 0, 1, 2, 3];

    const correctaLarga = await generarPdfExamen(parametros);
    const textoCorrectaLarga = (await new PDFParse({ data: new Uint8Array(correctaLarga.pdfBytes) }).getText()).text;

    const conCorrectaBreve = {
      ...parametros,
      preguntas: parametros.preguntas.map((pregunta) => ({
        ...pregunta,
        opciones: pregunta.opciones.map((opcion, indice) => ({ ...opcion, esCorrecta: indice === 4 }))
      }))
    };
    const correctaBreve = await generarPdfExamen(conCorrectaBreve);
    const textoCorrectaBreve = (await new PDFParse({ data: new Uint8Array(correctaBreve.pdfBytes) }).getText()).text;

    expect(textoCorrectaLarga).toBe(textoCorrectaBreve);
    const textoNormalizado = textoCorrectaLarga.replace(/\s+/g, ' ');
    for (const fragmento of [
      textoLargo,
      'A) Usar la campaña anterior.',
      'B) Evaluar conjuntamente el contexto',
      'C) Atender el grupo con más seguidores.',
      'D) Elegir el segmento más grande.',
      'E) Priorizar el costo menor.'
    ]) {
      expect(textoNormalizado).toContain(fragmento);
    }

    const preguntaOmr = correctaLarga.mapaOmr.paginas.flatMap((pagina) => pagina.preguntas)
      .find((pregunta) => pregunta.idPregunta === 'p1');
    expect(preguntaOmr?.opciones.map((opcion) => opcion.letra)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(new Set(preguntaOmr?.opciones.map((opcion) => opcion.x)).size).toBe(5);
    expect(correctaLarga.mapaOmr.paginas.flatMap((pagina) => pagina.layoutDebug?.collisionBoxes ?? [])).toHaveLength(0);
  });

  it('mantiene consistencia del QR SemVer activo por página', async () => {
    const resultado = await generarPdfExamen(crearParametros(8));

    for (const pagina of resultado.paginas) {
      expect(pagina.qrTexto).toContain(':O1.1.0');
    }
    for (const paginaOmr of resultado.mapaOmr.paginas) {
      expect(paginaOmr.qr?.texto).toContain(':O1.1.0');
    }
  });

  it('declara frente y reverso por hoja sin insertar páginas vacías', async () => {
    const resultado = await generarPdfExamen({ ...crearParametros(30), totalPaginas: 3 });

    expect(resultado.mapaOmr.paginas.map((pagina) => pagina.duplex)).toEqual([
      { hoja: 1, lado: 'frente', indiceEnHoja: 1 },
      { hoja: 1, lado: 'reverso', indiceEnHoja: 2 }
    ]);
    expect(resultado.paginas).toHaveLength(2);
    expect(resultado.mapaOmr.paginas).toHaveLength(2);
    expect(resultado.mapaOmr.paginas.reduce((total, pagina) => total + pagina.preguntas.length, 0)).toBe(30);
    expect(resultado.preguntasRestantes).toBe(0);
    expect(resultado.mapaOmr.paginas.every((pagina) => pagina.tipoPagina !== 'reverso-vacio')).toBe(true);
  });

  it('maximiza el primer par dúplex aunque se declare una meta mayor', async () => {
    const resultado = await generarPdfExamen({
      ...crearParametros(25),
      totalPaginas: 4,
      bookletConfig: { densityMode: 'compact' }
    });

    expect(resultado.paginas).toHaveLength(2);
    expect(resultado.mapaOmr.paginas).toHaveLength(2);
    expect(resultado.preguntasRestantes).toBe(0);
    expect(resultado.mapaOmr.paginas.flatMap((pagina) => pagina.preguntas)).toHaveLength(25);
    expect(resultado.mapaOmr.paginas.every((pagina) => pagina.tipoPagina === 'examen')).toBe(true);
    expect(resultado.mapaOmr.paginas.map((pagina) => pagina.duplex)).toEqual([
      { hoja: 1, lado: 'frente', indiceEnHoja: 1 },
      { hoja: 1, lado: 'reverso', indiceEnHoja: 2 }
    ]);
  });

  it('ajusta automáticamente el cuerpo sin modificar la escala de cabecera', async () => {
    const resultado = await generarPdfExamen({
      ...crearParametros(25),
      totalPaginas: 2,
      bookletConfig: {
        densityMode: 'compact',
        autoFitPages: true,
        fontScale: 1.1,
        lineSpacing: 1.1
      }
    });

    expect(resultado.preguntasRestantes).toBe(0);
    expect(resultado.paginas.length).toBeLessThanOrEqual(2);
    expect(resultado.metricasLayout?.fontSizePregunta).toBeCloseTo(10.4 * 1.1, 4);
    expect(resultado.metricasLayout?.fontSizeIndicaciones).toBeCloseTo(8, 4);
  });

  it('mantiene la cabecera fija cuando se compacta manualmente el cuerpo', async () => {
    const resultado = await generarPdfExamen({
      ...crearParametros(2),
      bookletConfig: {
        densityMode: 'compact',
        fontScale: 0.9,
        lineSpacing: 1
      }
    });

    expect(resultado.metricasLayout?.fontSizePregunta).toBeCloseTo(10.4 * 0.9, 4);
    expect(resultado.metricasLayout?.fontSizeIndicaciones).toBeCloseTo(8, 4);
  });

  it('omite logos no disponibles sin dibujar sustitutos dentro de la cabecera', async () => {
    const resultado = await generarPdfExamen({
      ...crearParametros(4),
      encabezado: {
        institucion: 'Centro Universitario Hidalguense',
        lema: 'Sapientia est nostra fortis',
        mostrarMarcaInstitucional: true,
        logos: {
          izquierdaPath: 'C:/ruta-inexistente/logo-izquierdo.png',
          derechaPath: 'C:/ruta-inexistente/logo-derecho.png'
        }
      }
    });

    expect(resultado.metricasLayout?.logosOmitidos).toEqual(['izquierdo', 'derecho']);
    const texto = await new PDFParse({ data: new Uint8Array(resultado.pdfBytes) }).getText();
    expect(texto.text).not.toContain('INST.');
    expect(texto.text).not.toContain('PROG.');
  });

  it('protege la cabecera institucional por defecto y mantiene limpio el ROI OMR', async () => {
    const resultado = await generarPdfExamen({
      ...crearParametros(4),
      encabezado: {
        institucion: 'Centro Universitario Hidalguense',
        lema: 'Sapientia est nostra fortis',
        materia: 'Diseño y Desarrollo de Aplicaciones Web',
        docente: 'Erick Renato Vega Cerón',
        alumno: {
          nombre: 'Camila Renata Navarro García',
          primerNombre: 'Camila',
          inicialSegundoNombre: 'R',
          primerApellido: 'Navarro',
          inicialSegundoApellido: 'G',
          iniciales: 'CRNG',
          grupo: 'QA-SINTÉTICO'
        }
      }
    });

    const texto = await new PDFParse({ data: new Uint8Array(resultado.pdfBytes) }).getText();
    // El PDF puede extraer por separado las líneas envueltas y los trazos de negrita.
    const textoPlano = texto.text.replace(/\s+/g, ' ');
    expect(texto.text).toMatch(/Centro Universitario[\s\S]*Hidalguense/);
    expect(texto.text).toContain('Sapientia est nostra fortis');
    expect(texto.text).toContain('Materia: Diseño y Desarrollo de Aplicaciones Web');
    expect(texto.text).toContain('Docente: Erick Renato Vega Cerón');
    expect(texto.text).toContain('Camila_R_Navarro_G');
    expect(texto.text).toContain('Reactivos:');
    // La cabecera puede usar la zona compacta bajo el QR, donde el total se
    // muestra como "/ 4" junto a la etiqueta Reactivos; el respaldo lateral
    // conserva la forma histórica "/ 4 reactivos".
    expect(texto.text).toMatch(/\/ 4(?:\s+reactivos)?/);
    expect(texto.text).toContain('Calificación (0-5):');
    expect(textoPlano).toContain('Lee cada pregunta, compara opciones y elige una.');
    expect(textoPlano).toContain('Rellena por completo un círculo con tinta oscura, sin salir del borde.');
    expect(textoPlano).toContain('Borra la marca anterior para corregir.');
    expect(textoPlano).toContain('Revisa nombre/grupo; no marques QR.');
    const bloquesIndicaciones = resultado.mapaOmr.paginas[0]?.layoutDebug?.headerTextBlocks
      .filter((bloque) => bloque.id.startsWith('indicaciones-')) ?? [];
    expect(bloquesIndicaciones.length).toBeLessThanOrEqual(6);
    const lineasIndicaciones = bloquesIndicaciones
      .filter((bloque) => /^indicaciones-\d+$/.test(bloque.id))
      .sort((a, b) => b.y - a.y);
    for (let i = 1; i < lineasIndicaciones.length; i += 1) {
      const anterior = lineasIndicaciones[i - 1]!;
      const actual = lineasIndicaciones[i]!;
      expect(anterior.y - (actual.y + actual.height), `${anterior.id}/${actual.id} deben dejar 1.5 pt`)
        .toBeGreaterThanOrEqual(1.5);
    }
    const fondosIndicaciones = (resultado.mapaOmr.paginas[0]?.layoutDebug?.headerTextBackgroundBoxes ?? [])
      .filter((bloque) => bloque.id === 'indicaciones-etiqueta' || /^indicaciones-\d+$/.test(bloque.id));
    const fondosTextoIndicaciones = fondosIndicaciones
      .filter((bloque) => /^indicaciones-\d+$/.test(bloque.id))
      .sort((a, b) => b.y - a.y);
    for (let i = 1; i < fondosTextoIndicaciones.length; i += 1) {
      const anterior = fondosTextoIndicaciones[i - 1]!;
      const actual = fondosTextoIndicaciones[i]!;
      expect(anterior.y - (actual.y + actual.height), `${anterior.id}/${actual.id} no deben tocarse`)
        .toBeGreaterThanOrEqual(1.5);
    }
    const fondoEtiquetaIndicaciones = fondosIndicaciones.find((bloque) => bloque.id === 'indicaciones-etiqueta');
    const primerFondoIndicaciones = fondosTextoIndicaciones[0];
    expect(fondoEtiquetaIndicaciones).toBeDefined();
    expect(primerFondoIndicaciones).toBeDefined();
    expect(Number(primerFondoIndicaciones?.x) - (Number(fondoEtiquetaIndicaciones?.x) + Number(fondoEtiquetaIndicaciones?.width)))
      .toBeGreaterThanOrEqual(1.5);
    const fondosCalificacion = (resultado.mapaOmr.paginas[0]?.layoutDebug?.headerTextBackgroundBoxes ?? [])
      .filter((bloque) => ['reactivos-etiqueta', 'conteo-reactivos', 'calificacion-etiqueta'].includes(bloque.id));
    expect(fondosCalificacion).toHaveLength(3);
    const separarCajas = (a: typeof fondosCalificacion[number], b: typeof fondosCalificacion[number]) => {
      const gapX = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
      const gapY = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
      return Math.hypot(gapX, gapY);
    };
    for (let i = 0; i < fondosCalificacion.length; i += 1) {
      for (let j = i + 1; j < fondosCalificacion.length; j += 1) {
        expect(separarCajas(fondosCalificacion[i]!, fondosCalificacion[j]!))
          .toBeGreaterThanOrEqual(1.5);
      }
    }
    const fondoReactivosEtiqueta = fondosCalificacion.find((bloque) => bloque.id === 'reactivos-etiqueta');
    const fondoCalificacionEtiqueta = fondosCalificacion.find((bloque) => bloque.id === 'calificacion-etiqueta');
    expect(fondoReactivosEtiqueta).toBeDefined();
    expect(fondoCalificacionEtiqueta).toBeDefined();
    const solapeHorizontal = Math.min(
      fondoReactivosEtiqueta!.x + fondoReactivosEtiqueta!.width,
      fondoCalificacionEtiqueta!.x + fondoCalificacionEtiqueta!.width
    ) - Math.max(fondoReactivosEtiqueta!.x, fondoCalificacionEtiqueta!.x);
    if (solapeHorizontal > 0) {
      const gapVertical = Math.max(
        fondoReactivosEtiqueta!.y - (fondoCalificacionEtiqueta!.y + fondoCalificacionEtiqueta!.height),
        fondoCalificacionEtiqueta!.y - (fondoReactivosEtiqueta!.y + fondoReactivosEtiqueta!.height)
      );
      expect(gapVertical).toBeGreaterThanOrEqual(7.5);
    }
    const lineasCalificacion = resultado.mapaOmr.paginas[0]?.layoutDebug?.headerFieldBoxes ?? [];
    const lineasDeEtiquetas = lineasCalificacion.filter((linea) => ['reactivos-linea', 'calificacion-linea'].includes(linea.id));
    for (const fondo of fondosCalificacion) {
      for (const linea of lineasDeEtiquetas) {
        expect(separarCajas(fondo, linea)).toBeGreaterThanOrEqual(1.5);
      }
    }
    const lineasMeta = (resultado.mapaOmr.paginas[0]?.layoutDebug?.headerTextBlocks ?? [])
      .filter((bloque) => bloque.id === 'meta-1' || bloque.id === 'meta-docente')
      .sort((a, b) => b.y - a.y);
    expect(lineasMeta.length).toBe(2);
    expect(lineasMeta[0]!.y - (lineasMeta[1]!.y + lineasMeta[1]!.height))
      .toBeGreaterThanOrEqual(4);
    const bloquesHeader = resultado.mapaOmr.paginas[0]?.layoutDebug?.headerTextBlocks ?? [];
    const ejemploMarca = bloquesHeader.find((bloque) => bloque.id === 'ejemplos-marca');
    const etiquetaCalificacion = bloquesHeader.find((bloque) => bloque.id === 'calificacion-etiqueta');
    expect(ejemploMarca).toBeDefined();
    expect(etiquetaCalificacion).toBeDefined();
    expect(Number(etiquetaCalificacion?.x) - (Number(ejemploMarca?.x) + Number(ejemploMarca?.width)))
      .toBeGreaterThanOrEqual(1.5);
    expect(resultado.mapaOmr.paginas[0]?.layoutDebug?.headerFieldBoxes)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: 'calificacion-linea' })]));
    expect(texto.text).toContain('Correcta');
    expect(texto.text).toContain('Incorrecta');
    expect(texto.text).not.toContain('Examen =');
    expect(texto.text).not.toContain('(conteo/total)');
    expect(texto.text).not.toContain('Puntos extra');
    expect(texto.text).not.toContain('RESP.');
    expect(resultado.mapaOmr.paginas[0]?.layoutDebug?.collisionBoxes ?? []).toHaveLength(0);
  });

  it('persiste la geometría OMR ampliada y separada para impresión carta a color', async () => {
    const resultado = await generarPdfExamen(crearParametros(1));
    expect(resultado.mapaOmr.blockSpec).toMatchObject({
      opcionesPorPregunta: 5,
      orientation: 'horizontal',
      bubbleDiameterMm: 6.4,
      bubblePitchXmm: 9.17
    });
    expect(resultado.mapaOmr.perfil).toMatchObject({
      burbujaPasoX: 26,
      cajaOmrAncho: 147,
      orientacion: 'horizontal'
    });
    expect(resultado.mapaOmr.perfilLayout?.usarEtiquetaOmrSolida).toBe(false);
  });

  it('usa solo la insignia lateral como numeracion del reactivo', async () => {
    const parametros = crearParametros(2);
    parametros.preguntas[0]!.enunciado = '<strong>Reactivo 1.</strong> ¿Qué conserva la evidencia?';
    parametros.preguntas[1]!.enunciado = 'Reactivo 2: ¿Qué valida el criterio?';

    const resultado = await generarPdfExamen(parametros);
    const texto = await new PDFParse({ data: new Uint8Array(resultado.pdfBytes) }).getText();

    expect(texto.text).toContain('¿Qué conserva la evidencia?');
    expect(texto.text).toContain('¿Qué valida el criterio?');
    expect(texto.text).not.toContain('Reactivo 1');
    expect(texto.text).not.toContain('Reactivo 2');
    expect(resultado.mapaOmr.paginas[0]?.preguntas.map((pregunta) => pregunta.numeroPregunta)).toEqual([1, 2]);
    expect(resultado.mapaOmr.paginas[0]?.layoutDebug?.collisionBoxes ?? []).toHaveLength(0);
  });

  it('retira prefijos numericos y etiquetas editoriales del banco sin tocar el contenido', async () => {
    const parametros = crearParametros(3);
    parametros.preguntas[0]!.enunciado = '28. CORS ¿Qué encabezado permite el acceso?';
    parametros.preguntas[1]!.enunciado = '27. Express Si existe primero una ruta parametrizada...';
    parametros.preguntas[2]!.enunciado = '26. Manejo de errores Una consulta falla.';

    const resultado = await generarPdfExamen(parametros);
    const texto = await new PDFParse({ data: new Uint8Array(resultado.pdfBytes) }).getText();

    expect(texto.text).toContain('¿Qué encabezado permite el acceso?');
    expect(texto.text).toContain('Si existe primero una ruta parametrizada');
    expect(texto.text).toContain('Una consulta falla.');
    expect(texto.text).not.toContain('28. CORS');
    expect(texto.text).not.toContain('27. Express');
    expect(texto.text).not.toContain('26. Manejo de errores');
  });

  it('rasteriza rangos posteriores a la pagina 20 sin cambiar su indice original', async () => {
    const documento = await PDFDocument.create();
    const coordenadasMarcador: Array<{ x: number; y: number }> = [];
    for (let indice = 0; indice < 24; indice += 1) {
      const pagina = documento.addPage([612, 792]);
      const x = 20 + indice * 15;
      const y = 40;
      coordenadasMarcador.push({ x: x + 4, y: y + 4 });
      pagina.drawRectangle({ x, y, width: 8, height: 8, color: rgb(0, 0, 0) });
    }
    const pdf = Buffer.from(await documento.save());

    for (const desdePagina of [1, 21]) {
      const resultado = await rasterizarPdfParaPreview(pdf, { desdePagina, cantidadPaginas: 4, dpi: 144 });
      expect(resultado.paginasTotales).toBe(24);
      expect(resultado.paginas.map((pagina) => pagina.numero)).toEqual([
        desdePagina,
        desdePagina + 1,
        desdePagina + 2,
        desdePagina + 3
      ]);
      expect(resultado.paginas).toHaveLength(4);

      for (const paginaRaster of resultado.paginas) {
        const imagen = Buffer.from(paginaRaster.dataUrl.split(',', 2)[1] ?? '', 'base64');
        const { data, info } = await sharp(imagen).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const indiceEsperado = paginaRaster.numero - 1;
        for (let indice = desdePagina - 1; indice < desdePagina + 3; indice += 1) {
          const marcador = coordenadasMarcador[indice];
          if (!marcador) throw new Error(`Falta el marcador de la pagina ${indice + 1}.`);
          const x = Math.round(marcador.x * 2);
          const y = Math.round((792 - marcador.y) * 2);
          const offset = (y * info.width + x) * info.channels;
          const esNegro = (data[offset] ?? 255) < 20 && (data[offset + 1] ?? 255) < 20 && (data[offset + 2] ?? 255) < 20;
          expect(esNegro, `marcador de página ${indice + 1} en raster ${paginaRaster.numero}`).toBe(indice === indiceEsperado);
        }
      }
    }
  });
  it('conserva marcas y QR distinguibles al rasterizar a 150 y 300 DPI', async () => {
    const resultado = await generarPdfExamen(crearParametros(16));
    const paginasMapa = resultado.mapaOmr.paginas;
    for (const dpi of [150, 300]) {
      const raster = await rasterizarPdfParaPreview(resultado.pdfBytes, { dpi });
      expect(raster.paginasTotales).toBe(paginasMapa.length);
      expect(raster.paginas).toHaveLength(paginasMapa.length);

      for (const [indice, paginaRaster] of raster.paginas.entries()) {
        expect(paginaRaster.width).toBe(Math.round((612 * dpi) / 72));
        expect(paginaRaster.height).toBe(Math.round((792 * dpi) / 72));

        const imagen = Buffer.from(paginaRaster.dataUrl.split(',', 2)[1] ?? '', 'base64');
        const escala = dpi / 72;
        const paginaMapa = paginasMapa[indice];
        if (dpi === 300 && paginaMapa?.tipoPagina !== 'reverso-vacio') {
          const qr = paginaMapa?.qr;
          expect(qr?.texto, `payload QR ausente en pagina ${indice + 1}`).toBeTruthy();
          if (qr?.texto && qr.x !== undefined && qr.y !== undefined && qr.size !== undefined) {
            const paddingPx = Math.ceil(2 * escala);
            const left = Math.max(0, Math.floor(qr.x * escala) - paddingPx);
            const top = Math.max(0, Math.floor((792 - qr.y - qr.size) * escala) - paddingPx);
            const right = Math.min(paginaRaster.width, Math.ceil((qr.x + qr.size) * escala) + paddingPx);
            const bottom = Math.min(paginaRaster.height, Math.ceil((792 - qr.y) * escala) + paddingPx);
            const qrCrop = await sharp(imagen)
              .extract({ left, top, width: right - left, height: bottom - top })
              .ensureAlpha()
              .raw()
              .toBuffer({ resolveWithObject: true });
            expect(
              detectarQrRgba(qrCrop.data, qrCrop.info.width, qrCrop.info.height),
              `QR rasterizado no coincide exactamente en pagina ${indice + 1}`
            ).toBe(qr.texto);
          }
        }
        const pixeles = await sharp(imagen).greyscale().raw().toBuffer({ resolveWithObject: true });
        const altoPaginaPt = paginaRaster.height / escala;
        const contarTinta = (
          xPt: number,
          yPtDesdeAbajo: number,
          anchoPt: number,
          altoPt: number,
          umbral = 80
        ) => {
          const left = Math.max(0, Math.floor(xPt * escala));
          const top = Math.max(0, Math.floor((altoPaginaPt - yPtDesdeAbajo - altoPt) * escala));
          const right = Math.min(pixeles.info.width, Math.ceil((xPt + anchoPt) * escala));
          const bottom = Math.min(pixeles.info.height, Math.ceil((altoPaginaPt - yPtDesdeAbajo) * escala));
          let tinta = 0;
          for (let y = top; y < bottom; y += 1) {
            for (let x = left; x < right; x += 1) {
              if ((pixeles.data[(y * pixeles.info.width) + x] ?? 255) < umbral) tinta += 1;
            }
          }
          return tinta;
        };

        if (paginaMapa?.tipoPagina === 'reverso-vacio') {
          expect(paginaMapa.preguntas).toHaveLength(0);
          expect(paginaMapa.qr).toBeUndefined();
          expect(paginaMapa.marcasPagina).toBeUndefined();
          continue;
        }
        const marcasPagina = paginaMapa?.marcasPagina;
        expect(marcasPagina, `marcas de registro ausentes a ${dpi} DPI`).toBeTruthy();
        if (!marcasPagina) continue;
        const tamMarcaPt = Number(marcasPagina.size);
        const margenTintaPt = 4;
        const zonasMarca = (['tl', 'tr', 'bl', 'br'] as const).map((esquina) => {
          const punto = marcasPagina[esquina];
          const esDerecha = esquina.endsWith('r');
          const esSuperior = esquina.startsWith('t');
          const x = esDerecha ? punto.x - tamMarcaPt : punto.x;
          const y = esSuperior ? punto.y - tamMarcaPt : punto.y;
          return [x - margenTintaPt, y - margenTintaPt, tamMarcaPt + 8, tamMarcaPt + 8] as const;
        });
        for (const [indiceMarca, zona] of zonasMarca.entries()) {
          expect(
            contarTinta(...zona),
            `marca ${['tl', 'tr', 'bl', 'br'][indiceMarca]} sin tinta a ${dpi} DPI`
          ).toBeGreaterThan(12);
        }

        for (const pregunta of paginasMapa[indice]?.preguntas ?? []) {
          const radio = Number(pregunta.perfilOmr?.radio ?? 0);
          expect(radio, `radio OMR ausente en pregunta ${pregunta.numeroPregunta}`).toBeGreaterThan(0);
          for (const opcion of pregunta.opciones ?? []) {
            const tintaBurbuja = contarTinta(
              Number(opcion.x) - radio - 1.5,
              Number(opcion.y) - radio - 1.5,
              radio * 2 + 3,
              radio * 2 + 3
            );
            expect(
              tintaBurbuja,
              `burbuja ${opcion.letra} sin contorno distinguible en pregunta ${pregunta.numeroPregunta} a ${dpi} DPI`
            ).toBeGreaterThan(8);
          }
        }

        if (indice === 0) {
          const encabezado = paginasMapa[0]?.layoutDebug?.header;
          expect(encabezado, `cabecera ausente a ${dpi} DPI`).toBeTruthy();
          if (encabezado) {
            // La franja izquierda queda fuera de logos, QR y texto central. Se
            // mide su contraste local para impedir que el patrón geométrico
            // sea sustituido accidentalmente por un fondo plano o invisible.
            const xInicio = Math.floor((encabezado.x + 12) * escala);
            const xFin = Math.min(pixeles.info.width, Math.ceil((encabezado.x + 50) * escala));
            const yInicio = Math.max(1, Math.floor((792 - encabezado.y - encabezado.height + 10) * escala));
            const yFin = Math.min(pixeles.info.height - 1, Math.ceil((792 - encabezado.y - 10) * escala));
            let bordes = 0;
            for (let y = yInicio; y < yFin; y += 1) {
              for (let x = xInicio; x < xFin; x += 1) {
                const actual = pixeles.data[(y * pixeles.info.width) + x] ?? 255;
                const derecha = pixeles.data[(y * pixeles.info.width) + x + 1] ?? actual;
                const abajo = pixeles.data[((y + 1) * pixeles.info.width) + x] ?? actual;
                if (Math.max(Math.abs(actual - derecha), Math.abs(actual - abajo)) > 3) bordes += 1;
              }
            }
            expect(bordes, `patrón geométrico sin contraste suficiente a ${dpi} DPI`).toBeGreaterThan(100);

            const iconos = paginasMapa[0]?.layoutDebug?.headerIconBoxes ?? [];
            expect(iconos.map((icono) => icono.id)).toEqual([
              'icono-alumno',
              'icono-grupo',
              'icono-indicaciones'
            ]);
            for (const icono of iconos) {
              const tintaIcono = contarTinta(
                Number(icono.x) - 1,
                Number(icono.y) - 1,
                Number(icono.width) + 2,
                Number(icono.height) + 2,
                220
              );
              expect(
                tintaIcono,
                `icono ${icono.id} sin trazo distinguible a ${dpi} DPI`
              ).toBeGreaterThan(4);
            }
          }
        }

        if (indice === 0) {
          const qr = paginasMapa[0]?.qr;
          expect(qr).toBeTruthy();
          const tintaQr = contarTinta(Number(qr?.x ?? 0), Number(qr?.y ?? 0), Number(qr?.size ?? 0), Number(qr?.size ?? 0));
          expect(tintaQr, `QR sin módulos distinguibles a ${dpi} DPI`).toBeGreaterThan(100);
        }
      }
    }
  });
});

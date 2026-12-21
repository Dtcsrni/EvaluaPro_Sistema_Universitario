/**
 * pdfKitRenderer
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import {
  LineCapStyle,
  PDFDocument,
  StandardFonts,
  TextRenderingMode,
  cmyk,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineWidth,
  setStrokingColor,
  setTextRenderingMode,
  type PDFFont,
  type PDFImage,
  type PDFPage
} from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';
import type { ExamenPdf } from '../domain/examenPdf.js';
import {
  ALTO_CARTA,
  ANCHO_CARTA,
  MM_A_PUNTOS,
  type BlockSpecOmr,
  type EngineHintsOmr,
  type MarkerSpecOmr,
  type PaginaOmr,
  type PerfilLayoutImpresion,
  type PerfilPlantillaOmr,
  type ResultadoGeneracionPdf
} from '../shared/tiposPdf.js';
import { PERFIL_OMR_CANONICO, PERFIL_OMR_INLINE_EXAM } from '../domain/layoutExamen.js';
import { TEMPLATE_VERSION_CANONICA } from '../domain/templateCanonico.js';
import { PDF_VISUAL_BASELINE_RGB } from './pdfVisualBaseline.js';
import {
  compactarOpcionBancoParaPdf,
  normalizarEnunciadoBanco
} from '../../modulo_banco_preguntas/index.js';

type PerfilPlantillaRender = PerfilPlantillaOmr & {
  version: 4;
  qrRasterScale: number;
  burbujaStroke: number;
  burbujaOffsetX: number;
  omrHeaderGap: number;
  omrTagWidth: number;
  omrTagHeight: number;
  omrTagFontSize: number;
  omrLabelFontSize: number;
  omrBoxBorderWidth: number;
  omrPanelPadding: number;
  fiducialMargin: number;
  fiducialQuietZone: number;
};

type LogoEmbed = {
  image: PDFImage;
  width: number;
  height: number;
};

type SegmentoTexto = {
  texto: string;
  font: PDFFont;
  size: number;
  esCodigo?: boolean;
  /** Evita separar una formula entre base, operador y sub/superindice. */
  noWrap?: boolean;
  subrayado?: boolean;
  offsetY?: number;
  espacioAntes?: boolean;
  espacioDespues?: boolean;
};
type LineaSegmentos = { segmentos: SegmentoTexto[]; lineHeight: number };
type RectBox = { x: number; y: number; width: number; height: number };
type PdfColor = ReturnType<typeof rgb> | ReturnType<typeof cmyk>;
type EstiloTexto = 'regular' | 'bold' | 'italic';
type TextRunDebug = {
  tipo: 'texto' | 'codigo';
  fuente: string;
  size: number;
  lineHeight: number;
  bbox: RectBox;
};

const PERFIL_OMR_CANONICO_RENDER: PerfilPlantillaRender = {
  ...PERFIL_OMR_CANONICO,
  version: 4,
  // Escala entera alta: conserva bordes nítidos en el bitmap embebido antes
  // de que el driver Epson lo rasterice al tamaño físico del símbolo.
  qrRasterScale: 24,
  burbujaStroke: 1,
  burbujaOffsetX: 4.4,
  omrHeaderGap: 4,
  // La insignia numérica queda en la banda superior, separada verticalmente
  // de la primera burbuja. Su tamaño compacto evita que se interprete como
  // tinta vecina dentro del ROI OMR al rasterizar.
  // La etiqueta queda más alta y legible, pero sigue siendo una señal
  // auxiliar fuera de la ventana circular de respuesta. El tamaño permite
  // identificar el reactivo también después de fotografiar la hoja.
  omrTagWidth: 16,
  // La caja reducida conserva el numero en 8 pt y libera 1.2 pt visibles
  // antes de la primera burbuja, sin aumentar la altura del panel.
  omrTagHeight: 7,
  omrTagFontSize: 8,
  omrLabelFontSize: 5.6,
  omrBoxBorderWidth: 0.9,
  // Las quiet zones ya forman parte del panel; no añadir un halo blanco
  // exterior que agrande el rectángulo visible sin aportar señal OMR.
  omrPanelPadding: 0,
  fiducialMargin: 1,
  fiducialQuietZone: PERFIL_OMR_CANONICO.fiducialQuietZone ?? 0.6 * MM_A_PUNTOS,
  bubbleStrokePt: 1,
};

const FUENTE_ECOFONT_ARCHIVO = 'ecofont_vera_sans_regular.ttf';
const FUENTE_ECOFONT_FAMILIA = 'Ecofont Vera Sans';
const QR_STAPLE_CLEARANCE_MM = 11;
const SEPARACION_MINIMA_BLOQUES_TEXTO_PT = 1.5;
const PIE_PANEL_Y_INSET_PT = 0.5;
const PIE_PANEL_HEIGHT_PT = 13;
const PIE_CONTENT_CLEARANCE_PT = 2;

function mmAPuntos(mm: number) {
  return mm * MM_A_PUNTOS;
}

// Colision AABB para prevenir solapes de bloques en la plantilla final.
function rectInterseca(a: RectBox, b: RectBox): boolean {
  // Evita que una diferencia flotante subcentésima convierta dos bordes
  // diseñados para tocarse en un falso solape de impresión.
  const epsilonPt = 0.01;
  return a.x < b.x + b.width - epsilonPt
    && a.x + a.width > b.x + epsilonPt
    && a.y < b.y + b.height - epsilonPt
    && a.y + a.height > b.y + epsilonPt;
}

// Falla temprano si un bloque critico sale del area imprimible.
function assertRectDentroPagina(rect: RectBox, nombre: string) {
  if (rect.x < 0 || rect.y < 0 || rect.x + rect.width > ANCHO_CARTA || rect.y + rect.height > ALTO_CARTA) {
    throw new Error(`Layout invalido: ${nombre} fuera de la pagina`);
  }
}

// Los elementos de identidad no solo deben estar dentro de la hoja: deben
// estar contenidos en la reserva que los gobierna. La tolerancia permite
// absorber el redondeo de puntos sin ocultar un solape real.
function assertRectContenida(rect: RectBox, contenedor: RectBox, nombre: string, tolerancia = 0.01) {
  if (
    rect.x < contenedor.x - tolerancia ||
    rect.y < contenedor.y - tolerancia ||
    rect.x + rect.width > contenedor.x + contenedor.width + tolerancia ||
    rect.y + rect.height > contenedor.y + contenedor.height + tolerancia
  ) {
    throw new Error(`Layout invalido: ${nombre} fuera de su reserva`);
  }
}

function normalizarEspacios(valor: string) {
  return valor.replace(/\s+/g, ' ').trim();
}

function quitarPrefijoReactivo(texto: string, numero: number) {
  const textoNormalizado = normalizarEnunciadoBanco(texto);
  const numeroEsperado = String(numero).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prefijoEtiquetado = new RegExp(
    `^\\s*<([a-z][\\w-]*)(?:\\s[^>]*)?>\\s*Reactivo\\s+${numeroEsperado}\\s*[.:)\\-]?\\s*</\\1>\\s*[.:)\\-]?\\s*`,
    'i'
  );
  const prefijoPlano = new RegExp(`^\\s*Reactivo\\s+${numeroEsperado}\\s*[.:)\\-]?\\s*`, 'i');
  return textoNormalizado.replace(prefijoEtiquetado, '').replace(prefijoPlano, '');
}

function sanitizarTextoPdf(valor: string) {
  return String(valor ?? '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2191/g, '^')
    .replace(/\u2193/g, 'v')
    .replace(/\u21d2/g, '=>')
    .replace(/\u21d0/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00b7/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u25cf/g, 'O')
    .replace(/\u25d0/g, 'O')
    .replace(/\u2717/g, 'x')
    .replace(/\u2713/g, 'v')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2018|\u2019/g, "'");
}

// Algunos editores entregan sub/superindices como caracteres Unicode en vez
// de HTML. Convertirlos solo en bloques de texto evita que una fuente PDF sin
// esos glifos produzca cuadrados, sin alterar bloques de codigo monoespaciado.
function normalizarIndicesUnicode(texto: string) {
  const subindices: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')', 'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j',
    'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n', 'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u',
    'ᵥ': 'v', 'ₓ': 'x'
  };
  const superindices: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')', 'ⁿ': 'n', 'ⁱ': 'i'
  };
  const convertir = (valor: string, tabla: Record<string, string>, etiqueta: 'sub' | 'sup') =>
    `<${etiqueta}>${tabla[valor] ?? valor}</${etiqueta}>`;
  return String(texto ?? '')
    .replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]/g, (valor) => convertir(valor, subindices, 'sub'))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]/g, (valor) => convertir(valor, superindices, 'sup'));
}

function partirCodigoEnLineas(texto: string) {
  return String(texto ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((linea) => linea.replace(/\t/g, '  '));
}

// Detecta bloques fenced code (`...`) para render monoespaciado.
function partirBloquesCodigo(texto: string) {
  const src = String(texto ?? '');
  const bloques: Array<{ tipo: 'texto' | 'codigo'; contenido: string }> = [];
  let indice = 0;

  while (indice < src.length) {
    const inicio = src.indexOf('```', indice);
    if (inicio === -1) {
      bloques.push({ tipo: 'texto', contenido: src.slice(indice) });
      break;
    }

    if (inicio > indice) bloques.push({ tipo: 'texto', contenido: src.slice(indice, inicio) });

    const fin = src.indexOf('```', inicio + 3);
    if (fin === -1) {
      bloques.push({ tipo: 'texto', contenido: src.slice(inicio) });
      break;
    }

    const cuerpo = src.slice(inicio + 3, fin);
    const lineas = partirCodigoEnLineas(cuerpo);
    const primera = lineas[0] ?? '';
    const resto = lineas.slice(1);
    const pareceLenguaje = primera.trim().length > 0 && resto.length > 0;
    bloques.push({ tipo: 'codigo', contenido: (pareceLenguaje ? resto : lineas).join('\n') });
    indice = fin + 3;
  }

  return bloques;
}

// Tokeniza codigo inline con backticks para estilo diferenciado.
function partirInlineCodigo(texto: string) {
  const src = String(texto ?? '');
  const salida: Array<{ tipo: 'texto' | 'codigo'; contenido: string }> = [];
  let actual = '';
  let enCodigo = false;

  for (let indice = 0; indice < src.length; indice += 1) {
    const caracter = src[indice];
    if (caracter === '`') {
      salida.push({ tipo: enCodigo ? 'codigo' : 'texto', contenido: actual });
      actual = '';
      enCodigo = !enCodigo;
      continue;
    }
    actual += caracter;
  }

  salida.push({ tipo: enCodigo ? 'codigo' : 'texto', contenido: actual });
  return salida;
}

function partirInlineEstilosMarkdown(texto: string) {
  const src = String(texto ?? '');
  const salida: Array<{
    texto: string;
    estilo: EstiloTexto;
    subrayado: boolean;
    noWrap?: boolean;
    escala?: number;
    offsetY?: number;
    espacioAntes?: boolean;
    espacioDespues?: boolean;
  }> = [];
  let actual = '';
  let negrita = false;
  let cursiva = false;
  let subrayado = false;

  const estiloActual = (): EstiloTexto => {
    if (negrita) return 'bold';
    if (cursiva) return 'italic';
    return 'regular';
  };

  const pushActual = () => {
    if (!actual) return;
    salida.push({
      texto: actual,
      estilo: estiloActual(),
      subrayado,
      espacioAntes: /^\s/.test(actual),
      espacioDespues: /\s$/.test(actual)
    });
    actual = '';
  };

  let i = 0;
  while (i < src.length) {
    if (src.slice(i).match(/^<u>/i)) {
      pushActual();
      subrayado = true;
      i += 3;
      continue;
    }
    if (src.slice(i).match(/^<\/u>/i)) {
      pushActual();
      subrayado = false;
      i += 4;
      continue;
    }
    if (src[i] === '_' && src[i + 1] === '_') {
      pushActual();
      subrayado = !subrayado;
      i += 2;
      continue;
    }
    if (src[i] === '*' && src[i + 1] === '*') {
      pushActual();
      negrita = !negrita;
      i += 2;
      continue;
    }
    if (src[i] === '*') {
      pushActual();
      cursiva = !cursiva;
      i += 1;
      continue;
    }
    actual += src[i];
    i += 1;
  }
  pushActual();
  return salida;
}

export function decodificarEntidadesPdf(texto: string) {
  const entidades: Record<string, string> = {
    '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'"
  };
  return String(texto ?? '').replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos);/gi, (entidad) => entidades[entidad.toLowerCase()] ?? entidad);
}

function escaparHtmlTextoPdf(texto: string) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Conversor inline deliberadamente acotado: cubre la notación habitual de
// reactivos y la transforma en HTML tipográfico que el renderer ya sabe medir.
// No intenta ejecutar TeX ni deja que el contenido se interprete como HTML.
function convertirLatexAHtml(texto: string) {
  const fuente = decodificarEntidadesPdf(String(texto ?? ''))
    .trim()
    .replace(/^\\\(|\\\)$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/^\$|\$$/g, '')
    .trim();
  const comandos: Record<string, string> = {
    // La fuente de impresión base no contiene todos los glifos griegos;
    // usar nombres ASCII evita cuadrados vacíos y mantiene la fórmula legible
    // incluso cuando no se dispone de una fuente matemática dedicada.
    alpha: 'alpha', beta: 'beta', gamma: 'gamma', delta: 'delta', epsilon: 'epsilon', theta: 'theta',
    lambda: 'lambda', mu: 'mu', pi: 'π', sigma: 'sigma', phi: 'phi', omega: 'omega',
    Gamma: 'Gamma', Delta: 'Delta', Theta: 'Theta', Lambda: 'Lambda', Pi: 'Pi', Sigma: 'Sigma',
    Phi: 'Phi', Omega: 'Omega', pm: '+/-', times: 'x', cdot: '*', le: '<=', leq: '<=',
    ge: '>=', geq: '>=', neq: '!=', approx: '~', infty: 'infinity', to: '->',
    rightarrow: '->', leftarrow: '<-', partial: '∂', int: '∫', sum: '∑'
  };

  function grupo(indice: number): { html: string; indice: number } {
    if (fuente[indice] !== '{') return { html: '', indice };
    return fragmento(indice + 1);
  }

  function atom(indice: number): { html: string; indice: number } {
    if (fuente[indice] === '{') return grupo(indice);
    if (fuente[indice] === '\\') return comando(indice);
    return { html: escaparHtmlTextoPdf(fuente[indice] ?? ''), indice: indice + 1 };
  }

  function comando(indice: number): { html: string; indice: number } {
    const match = /^([A-Za-z]+|.)/.exec(fuente.slice(indice + 1));
    if (!match) return { html: '', indice: indice + 1 };
    const nombre = match[1] ?? '';
    let siguiente = indice + 1 + nombre.length;
    if (nombre === 'frac') {
      const numerador = grupo(siguiente);
      const denominador = grupo(numerador.indice);
      return { html: `(${numerador.html})/(${denominador.html})`, indice: denominador.indice };
    }
    if (nombre === 'sqrt') {
      if (fuente[siguiente] === '[') {
        const cierre = fuente.indexOf(']', siguiente + 1);
        siguiente = cierre === -1 ? siguiente : cierre + 1;
      }
      const radicando = grupo(siguiente);
      // Ecofont Vera Sans contiene el radical; usarlo evita la palabra
      // "sqrt" pegada al radicando y conserva la semántica matemática en
      // una hoja impresa de tamaño reducido.
      return { html: `√(${radicando.html})`, indice: radicando.indice };
    }
    if (nombre === 'text' || nombre === 'mathrm' || nombre === 'mathit') {
      const contenido = grupo(siguiente);
      return { html: contenido.html, indice: contenido.indice };
    }
    if (nombre === 'mathbf') {
      const contenido = grupo(siguiente);
      return { html: `<strong>${contenido.html}</strong>`, indice: contenido.indice };
    }
    if (nombre === 'left' || nombre === 'right' || nombre === 'displaystyle' || nombre === 'scriptstyle') {
      return { html: '', indice: siguiente };
    }
    if (nombre === ',' || nombre === ';' || nombre === ':' || nombre === '!') {
      return { html: nombre === '!' ? '' : ' ', indice: siguiente };
    }
    if (nombre === ' ' || nombre === '\\') return { html: nombre === '\\' ? '<br>' : ' ', indice: siguiente };
    if (nombre === '%' || nombre === '_' || nombre === '{' || nombre === '}') {
      return { html: escaparHtmlTextoPdf(nombre), indice: siguiente };
    }
    return { html: escaparHtmlTextoPdf(comandos[nombre] ?? nombre), indice: siguiente };
  }

  function fragmento(indiceInicial: number): { html: string; indice: number } {
    let indice = indiceInicial;
    let html = '';
    while (indice < fuente.length && fuente[indice] !== '}') {
      const caracter = fuente[indice];
      if (caracter === '^' || caracter === '_') {
        const siguiente = atom(indice + 1);
        const etiqueta = caracter === '^' ? 'sup' : 'sub';
        html += `<${etiqueta}>${siguiente.html}</${etiqueta}>`;
        indice = siguiente.indice;
        continue;
      }
      const siguiente = caracter === '\\' ? comando(indice) : atom(indice);
      html += siguiente.html;
      indice = siguiente.indice;
    }
    return { html, indice: fuente[indice] === '}' ? indice + 1 : indice };
  }

  return fragmento(0).html;
}

function reemplazarFormulasLatex(texto: string) {
  return String(texto ?? '').replace(
    /<span\b[^>]*\bdata-latex\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>[\s\S]*?<\/span>/gi,
    (_coincidencia, doble: string | undefined, simple: string | undefined) =>
      `<math>${convertirLatexAHtml(doble ?? simple ?? '')}</math>`
  );
}

function partirInlineEstilosHtml(texto: string) {
  const salida: Array<{
    texto: string;
    estilo: EstiloTexto;
    subrayado: boolean;
    noWrap: boolean;
    escala?: number;
    offsetY?: number;
    espacioAntes?: boolean;
    espacioDespues?: boolean;
  }> = [];
  const pila: Array<{ etiqueta: string; negrita: boolean; cursiva: boolean; subrayado: boolean; noWrap: boolean; escala: number; offsetY: number }> = [];
  let negrita = false;
  let cursiva = false;
  let subrayado = false;
  let noWrap = false;
  let escala = 1;
  let offsetY = 0;
  const agregar = (valor: string) => {
    const contenido = decodificarEntidadesPdf(valor);
    if (contenido) salida.push({
      texto: contenido,
      estilo: negrita ? 'bold' : cursiva ? 'italic' : 'regular',
      subrayado,
      noWrap,
      escala,
      offsetY,
      espacioAntes: /^\s/.test(contenido),
      espacioDespues: /\s$/.test(contenido)
    });
  };
  const tokens = reemplazarFormulasLatex(String(texto ?? '')).replace(/<br\s*\/?>/gi, '\n').split(/(<[^>]+>)/g);
  for (const token of tokens) {
    if (!token) continue;
    const inicio = /^<\s*([a-z0-9]+)(?:\s[^>]*)?>$/i.exec(token);
    const cierre = /^<\s*\/\s*([a-z0-9]+)\s*>$/i.exec(token);
    if (!inicio && !cierre) {
      agregar(token);
      continue;
    }
    const etiqueta = (inicio?.[1] ?? cierre?.[1] ?? '').toLowerCase();
    if (cierre) {
      const anterior = pila.pop();
      if (anterior) ({ negrita, cursiva, subrayado, noWrap, escala, offsetY } = anterior);
      continue;
    }
    pila.push({ etiqueta, negrita, cursiva, subrayado, noWrap, escala, offsetY });
    if (etiqueta === 'strong' || etiqueta === 'b') negrita = true;
    else if (etiqueta === 'em' || etiqueta === 'i') cursiva = true;
    else if (etiqueta === 'u') subrayado = true;
    else if (etiqueta === 'math') noWrap = true;
    else if (etiqueta === 'sub') { escala = 0.72; offsetY = -2.3; }
    else if (etiqueta === 'sup') { escala = 0.72; offsetY = 3.8; }
  }
  return salida;
}

function normalizarEspaciosSuaves(texto: string) {
  return String(texto ?? '')
    .replace(/\t/g, '  ')
    .replace(/[ ]{2,}/g, ' ')
    .trim();
}

function widthSeg(segmento: SegmentoTexto) {
  return segmento.font.widthOfTextAtSize(segmento.texto, segmento.size);
}

// Word-wrap por segmentos preservando estilo (texto/codigo) y cortes seguros.
function envolverSegmentos({
  segmentos,
  maxWidth,
  preservarEspaciosIniciales
}: {
  segmentos: SegmentoTexto[];
  maxWidth: number;
  preservarEspaciosIniciales?: boolean;
}) {
  const lineas: SegmentoTexto[][] = [];
  let actual: SegmentoTexto[] = [];
  let anchoActual = 0;

  const pushLinea = () => {
    lineas.push(actual);
    actual = [];
    anchoActual = 0;
  };

  let indiceSegmento = 0;
  while (indiceSegmento < segmentos.length) {
    const segmento = segmentos[indiceSegmento];
    const texto = String(segmento.texto ?? '');
    if (!texto) {
      indiceSegmento += 1;
      continue;
    }

    // Una formula se compone de varios segmentos (base, subindice y
    // superindice). Agruparlos durante el ajuste de linea evita que un
    // exponente quede aislado en el renglon siguiente.
    if (segmento.noWrap) {
      const grupo: SegmentoTexto[] = [];
      let anchoGrupo = 0;
      let finGrupo = indiceSegmento;
      while (finGrupo < segmentos.length && segmentos[finGrupo]?.noWrap) {
        const miembro = segmentos[finGrupo];
        if (miembro?.texto) {
          grupo.push(miembro);
          anchoGrupo += widthSeg(miembro);
        }
        finGrupo += 1;
      }

      const grupoEsEspacio = grupo.length > 0 && grupo.every((miembro) => /^\s+$/.test(miembro.texto));
      if (!preservarEspaciosIniciales && actual.length === 0 && grupoEsEspacio) {
        indiceSegmento = finGrupo;
        continue;
      }

      if (anchoGrupo <= maxWidth) {
        if (anchoActual > 0 && anchoActual + anchoGrupo > maxWidth) pushLinea();
        actual.push(...grupo);
        anchoActual += anchoGrupo;
        indiceSegmento = finGrupo;
        continue;
      }

      // Fallback defensivo para una formula excepcionalmente larga: se
      // permite partirla, pero solo después de intentar conservarla completa.
      for (const miembro of grupo) {
        const anchoMiembro = widthSeg(miembro);
        if (anchoMiembro <= maxWidth) {
          if (anchoActual > 0 && anchoActual + anchoMiembro > maxWidth) pushLinea();
          actual.push({ ...miembro, noWrap: false });
          anchoActual += anchoMiembro;
          continue;
        }
        for (const caracter of miembro.texto) {
          const caracterSeg = { ...miembro, texto: caracter, noWrap: false };
          const anchoCaracter = widthSeg(caracterSeg);
          if (anchoActual > 0 && anchoActual + anchoCaracter > maxWidth) pushLinea();
          actual.push(caracterSeg);
          anchoActual += anchoCaracter;
        }
      }
      indiceSegmento = finGrupo;
      continue;
    }

    const tokens = segmento.esCodigo || segmento.noWrap
      ? [texto]
      : texto.split(/(\s+)/).filter((parte) => parte.length > 0);

    for (const token of tokens) {
      const esEspacio = /^\s+$/.test(token);
      if (!preservarEspaciosIniciales && actual.length === 0 && esEspacio) continue;

      const tokenSeg = { ...segmento, texto: token };
      const ancho = widthSeg(tokenSeg);
      if (anchoActual + ancho <= maxWidth) {
        actual.push(tokenSeg);
        anchoActual += ancho;
        continue;
      }

      if (actual.length > 0) {
        pushLinea();
        if (!preservarEspaciosIniciales && esEspacio) continue;
      }

      if (ancho > maxWidth && !segmento.noWrap) {
        let chunk = '';
        for (const caracter of token) {
          const siguiente = chunk + caracter;
          const anchoSiguiente = segmento.font.widthOfTextAtSize(siguiente, segmento.size);
          if (anchoSiguiente <= maxWidth) {
            chunk = siguiente;
            continue;
          }
          if (chunk) {
            actual.push({ ...segmento, texto: chunk });
            pushLinea();
          }
          chunk = caracter;
        }
        if (chunk) {
          actual.push({ ...segmento, texto: chunk });
          anchoActual = widthSeg({ ...segmento, texto: chunk });
        }
        continue;
      }

      actual.push(tokenSeg);
      anchoActual = ancho;
    }
    indiceSegmento += 1;
  }

  if (actual.length > 0) lineas.push(actual);
  return lineas.length > 0 ? lineas : [[]];
}

// Envoltura de texto enriquecido con soporte de fenced-code e inline-code.
function envolverTextoMixto({
  texto,
  maxWidth,
  fuente,
  fuenteBold,
  fuenteItalica,
  fuenteMono,
  sizeTexto,
  sizeCodigoInline,
  sizeCodigoBloque,
  lineHeightTexto,
  lineHeightCodigo
}: {
  texto: string;
  maxWidth: number;
  fuente: PDFFont;
  fuenteBold: PDFFont;
  fuenteItalica: PDFFont;
  fuenteMono: PDFFont;
  sizeTexto: number;
  sizeCodigoInline: number;
  sizeCodigoBloque: number;
  lineHeightTexto: number;
  lineHeightCodigo: number;
}) {
  const bloques = partirBloquesCodigo(sanitizarTextoPdf(texto));
  const lineas: LineaSegmentos[] = [];

  for (const bloque of bloques) {
    if (bloque.tipo === 'codigo') {
      const lineasCodigo = partirCodigoEnLineas(bloque.contenido);
      for (const linea of lineasCodigo) {
        const seg: SegmentoTexto = { texto: String(linea ?? ''), font: fuenteMono, size: sizeCodigoBloque, esCodigo: true };
        const env = envolverSegmentos({ segmentos: [seg], maxWidth, preservarEspaciosIniciales: true });
        for (const lineaEnvuelta of env) {
          lineas.push({
            segmentos: lineaEnvuelta.length > 0 ? lineaEnvuelta : [{ ...seg, texto: '' }],
            lineHeight: lineHeightCodigo
          });
        }
      }
      continue;
    }

    const lineasTexto = normalizarIndicesUnicode(String(bloque.contenido ?? '')).replace(/\r\n?/g, '\n').split('\n');
    for (const lineaOriginal of lineasTexto) {
      const matchLista = /^(\s*(?:[-*]|\d+[.)]))\s+/.exec(lineaOriginal);
      const prefijoLista = matchLista ? `${matchLista[1].trim()} ` : '';
      const cuerpoLinea = matchLista ? lineaOriginal.slice(matchLista[0].length) : lineaOriginal;

      const inline = partirInlineCodigo(cuerpoLinea);
      const segmentos: SegmentoTexto[] = [];
      if (prefijoLista) {
        segmentos.push({ texto: prefijoLista, font: fuenteBold, size: sizeTexto, esCodigo: false });
      }

      for (const segmento of inline) {
        if (!segmento.contenido) continue;
        if (segmento.tipo === 'codigo') {
          const textoCodigo = normalizarEspaciosSuaves(String(segmento.contenido));
          if (!textoCodigo) continue;
          segmentos.push({ texto: textoCodigo, font: fuenteMono, size: sizeCodigoInline, esCodigo: true });
          continue;
        }

        const trozos = /<\/?(?:strong|b|em|i|u|sub|sup|span|br)\b/i.test(String(segmento.contenido))
          ? partirInlineEstilosHtml(String(segmento.contenido))
          : partirInlineEstilosMarkdown(String(segmento.contenido));
        for (const trozo of trozos) {
          const textoPlano = normalizarEspaciosSuaves(trozo.texto);
          if (!textoPlano) continue;
          const font = trozo.estilo === 'bold' ? fuenteBold : trozo.estilo === 'italic' ? fuenteItalica : fuente;
          segmentos.push({
            texto: textoPlano,
            font,
            size: sizeTexto * (trozo.escala ?? 1),
            esCodigo: false,
            noWrap: trozo.noWrap,
            subrayado: trozo.subrayado,
            offsetY: trozo.offsetY,
            espacioAntes: trozo.espacioAntes,
            espacioDespues: trozo.espacioDespues
          });
        }
      }

      if (segmentos.length === 0) {
        lineas.push({ segmentos: [{ texto: '', font: fuente, size: sizeTexto }], lineHeight: lineHeightTexto });
        continue;
      }

      const segmentosConEspacios: SegmentoTexto[] = [];
      for (const segmento of segmentos) {
        if (segmentosConEspacios.length > 0) {
          const previo = segmentosConEspacios[segmentosConEspacios.length - 1];
          const separacionEscrita = Boolean(previo.espacioDespues || segmento.espacioAntes);
          const sinMetadatosDeSeparacion = previo.espacioDespues === undefined && segmento.espacioAntes === undefined;
          if (
            (separacionEscrita || sinMetadatosDeSeparacion) &&
            !/\s$/.test(previo.texto) &&
            !/^\s/.test(segmento.texto)
          ) {
            segmentosConEspacios.push({ texto: ' ', font: fuente, size: sizeTexto, esCodigo: false });
          }
        }
        segmentosConEspacios.push(segmento);
      }

      const env = envolverSegmentos({ segmentos: segmentosConEspacios, maxWidth });
      for (const linea of env) {
        lineas.push({
          segmentos: linea.length > 0 ? linea : [{ texto: '', font: fuente, size: sizeTexto }],
          lineHeight: lineHeightTexto
        });
      }
    }
  }

  return lineas.length > 0
    ? lineas
    : [{ segmentos: [{ texto: '', font: fuente, size: sizeTexto }], lineHeight: lineHeightTexto }];
}

function dibujarTextoConPesoVisual(
  page: PDFPage,
  texto: string,
  opciones: { x: number; y: number; size: number; font: PDFFont; color?: PdfColor },
  reforzarPeso: boolean
) {
  if (!reforzarPeso) {
    page.drawText(texto, opciones);
    return;
  }

  // Ecofont solo dispone de una fuente regular. FillAndOutline refuerza el
  // trazo dentro del mismo operador de texto: mantiene la extracción PDF y
  // evita duplicar visualmente el contenido o alterar el ancho tipográfico.
  page.pushOperators(
    pushGraphicsState(),
    setTextRenderingMode(TextRenderingMode.FillAndOutline),
    setLineWidth(Math.max(0.2, opciones.size * 0.032)),
    setStrokingColor(opciones.color ?? rgb(0, 0, 0))
  );
  page.drawText(texto, opciones);
  page.pushOperators(popGraphicsState());
}

// Dibuja lineas mixtas respetando el espaciado calculado en la envoltura.
function dibujarLineasMixtas({
  page,
  lineas,
  x,
  y,
  colorTexto,
  reforzarPeso = false,
  registrarRuns
}: {
  page: PDFPage;
  lineas: LineaSegmentos[];
  x: number;
  y: number;
  colorTexto?: PdfColor;
  reforzarPeso?: boolean;
  registrarRuns?: (run: TextRunDebug) => void;
}) {
  let cursorY = y;
  for (const linea of lineas) {
    let cursorX = x;
    for (const segmento of linea.segmentos) {
      const texto = String(segmento.texto ?? '');
      if (!texto) continue;
      dibujarTextoConPesoVisual(page, texto, {
        x: cursorX,
        y: cursorY + (segmento.offsetY ?? 0),
        size: segmento.size,
        font: segmento.font,
        color: colorTexto
      }, reforzarPeso);
      const width = segmento.font.widthOfTextAtSize(texto, segmento.size);
      if (segmento.subrayado) {
        page.drawLine({
          start: { x: cursorX, y: cursorY - 1.2 },
          end: { x: cursorX + width, y: cursorY - 1.2 },
          color: colorTexto ?? rgb(0, 0, 0),
          thickness: Math.max(0.45, segmento.size * 0.045)
        });
      }
      if (registrarRuns) {
          registrarRuns({
            tipo: segmento.esCodigo ? 'codigo' : 'texto',
            fuente: FUENTE_ECOFONT_FAMILIA,
          size: segmento.size,
          lineHeight: linea.lineHeight,
          bbox: {
            x: cursorX,
            y: cursorY,
            width,
            height: Math.max(linea.lineHeight, segmento.size + 1)
          }
        });
      }
      cursorX += width;
    }
    cursorY -= linea.lineHeight;
  }
  return cursorY;
}

function partirEnLineas({
  texto,
  maxWidth,
  font,
  size
}: {
  texto: string;
  maxWidth: number;
  font: PDFFont;
  size: number;
}) {
  const limpio = normalizarEspacios(sanitizarTextoPdf(String(texto ?? '')));
  if (!limpio) return [''];

  const palabras = limpio.split(' ');
  const lineas: string[] = [];
  let actual = '';

  const cabe = (valor: string) => font.widthOfTextAtSize(valor, size) <= maxWidth;

  for (const palabra of palabras) {
    const candidato = actual ? `${actual} ${palabra}` : palabra;
    if (cabe(candidato)) {
      actual = candidato;
      continue;
    }

    if (actual) lineas.push(actual);
    if (!cabe(palabra)) {
      let chunk = '';
      for (const caracter of palabra) {
        const siguiente = chunk + caracter;
        if (cabe(siguiente)) {
          chunk = siguiente;
        } else {
          if (chunk) lineas.push(chunk);
          chunk = caracter;
        }
      }
      actual = chunk;
    } else {
      actual = palabra;
    }
  }

  if (actual) lineas.push(actual);
  return lineas.length > 0 ? lineas : [''];
}

function resolverPerfilRender(
  templateVersion: 4,
  perfilBase: PerfilPlantillaOmr
): PerfilPlantillaRender {
  if (templateVersion !== TEMPLATE_VERSION_CANONICA) {
    throw new Error(`Template version ${String(templateVersion)} no compatible para renderer OMR canónico`);
  }
  const esInline = perfilBase.ubicacion === 'junto-a-opcion';
  const base = esInline
    ? { ...PERFIL_OMR_CANONICO_RENDER, ...PERFIL_OMR_INLINE_EXAM }
    : PERFIL_OMR_CANONICO_RENDER;
  return {
    ...base,
    version: TEMPLATE_VERSION_CANONICA,
    qrSize: perfilBase.qrSize,
    qrPadding: perfilBase.qrPadding,
    qrMarginModulos: perfilBase.qrMarginModulos,
    marcasEsquina: perfilBase.marcasEsquina,
    marcaCuadradoSize: perfilBase.marcaCuadradoSize,
    marcaCuadradoQuietZone: perfilBase.marcaCuadradoQuietZone,
    fiducialOrientacion: perfilBase.fiducialOrientacion ?? base.fiducialOrientacion,
    // La geometría OMR no depende de un modo de densidad ni de un fallback:
    // la plantilla canónica v4 siempre imprime cinco burbujas horizontales.
    // El diámetro de 6.4 mm y el paso de 26 pt refuerzan la señal y agregan
    // separación para blur, sombra, compresión y expansión de tinta en papel.
    burbujaRadio: esInline ? PERFIL_OMR_INLINE_EXAM.burbujaRadio : (6.4 * MM_A_PUNTOS) / 2,
    burbujaPasoY: esInline ? PERFIL_OMR_INLINE_EXAM.burbujaPasoY : 0,
    burbujaPasoX: esInline ? 0 : 26,
    orientacion: esInline ? 'vertical' : 'horizontal',
    ubicacion: esInline ? 'junto-a-opcion' : 'panel-separado',
    cajaOmrAncho: 147,
    fiducialSize: perfilBase.fiducialSize,
    fiducialMargin: perfilBase.fiducialMargin ?? base.fiducialMargin,
    fiducialQuietZone: perfilBase.fiducialQuietZone ?? base.fiducialQuietZone,
    bubbleStrokePt: perfilBase.bubbleStrokePt ?? base.bubbleStrokePt,
    labelToBubbleMm: perfilBase.labelToBubbleMm ?? base.labelToBubbleMm,
    preguntasPorBloque: perfilBase.preguntasPorBloque ?? base.preguntasPorBloque,
    opcionesPorPregunta: perfilBase.opcionesPorPregunta ?? base.opcionesPorPregunta
  };
}

function agregarMarcasRegistro(page: PDFPage, margen: number, perfil: PerfilPlantillaRender) {
  const quiet = perfil.marcaCuadradoQuietZone;
  const tam = perfil.marcaCuadradoSize;
  const esquinas = [
    { x: margen, y: ALTO_CARTA - margen },
    { x: ANCHO_CARTA - margen, y: ALTO_CARTA - margen },
    { x: margen, y: margen },
    { x: ANCHO_CARTA - margen, y: margen }
  ];

  for (const esquina of esquinas) {
    // Las marcas de registro quedan completamente dentro de la hoja. Antes
    // se abrian hacia fuera y el borde del papel las recortaba al imprimir.
    if (perfil.marcasEsquina === 'cuadrados') {
      const x = esquina.x === margen ? esquina.x : esquina.x - tam;
      const y = esquina.y === ALTO_CARTA - margen ? esquina.y - tam : esquina.y;
      const xMin = Math.max(0, x - quiet);
      const yMin = Math.max(0, y - quiet);
      const xMax = Math.min(ANCHO_CARTA, x + tam + quiet);
      const yMax = Math.min(ALTO_CARTA, y + tam + quiet);
      page.drawRectangle({ x: xMin, y: yMin, width: xMax - xMin, height: yMax - yMin, color: rgb(1, 1, 1) });
      page.drawRectangle({ x, y, width: tam, height: tam, color: rgb(0, 0, 0) });
      if (perfil.fiducialOrientacion?.tipo === 'centro_vacio' && esquina.x === margen && esquina.y === ALTO_CARTA - margen) {
        page.drawCircle({
          x: x + tam / 2,
          y: y + tam / 2,
          size: perfil.fiducialOrientacion.radio,
          color: rgb(1, 1, 1)
        });
      }
      continue;
    }

    const grosor = Math.max(0.8, Math.min(1.4, tam * 0.1));
    const esIzquierda = esquina.x === margen;
    const esSuperior = esquina.y === ALTO_CARTA - margen;
    const xHorizontal = esIzquierda ? esquina.x : esquina.x - tam;
    const yHorizontal = esSuperior ? esquina.y - grosor : esquina.y;
    const xVertical = esIzquierda ? esquina.x : esquina.x - grosor;
    const yVertical = esSuperior ? esquina.y - tam : esquina.y;

    const xMin = Math.max(0, Math.min(xHorizontal, xVertical) - quiet);
    const yMin = Math.max(0, Math.min(yHorizontal, yVertical) - quiet);
    const xMax = Math.min(ANCHO_CARTA, Math.max(xHorizontal + tam, xVertical + grosor) + quiet);
    const yMax = Math.min(ALTO_CARTA, Math.max(yHorizontal + grosor, yVertical + tam) + quiet);
    page.drawRectangle({ x: xMin, y: yMin, width: xMax - xMin, height: yMax - yMin, color: rgb(1, 1, 1) });

    page.drawRectangle({
      x: xHorizontal,
      y: yHorizontal,
      width: tam,
      height: grosor,
      color: rgb(0, 0, 0)
    });
    page.drawRectangle({
      x: xVertical,
      y: yVertical,
      width: grosor,
      height: tam,
      color: rgb(0, 0, 0)
    });
  }
}

function dibujarFiducialOmr(page: PDFPage, x: number, y: number, size: number, quietZone: number) {
  if (quietZone > 0) {
    page.drawRectangle({
      x: x - size / 2 - quietZone,
      y: y - size / 2 - quietZone,
      width: size + quietZone * 2,
      height: size + quietZone * 2,
      color: rgb(1, 1, 1)
    });
  }
  page.drawRectangle({
    x: x - size / 2,
    y: y - size / 2,
    width: size,
    height: size,
    color: rgb(0, 0, 0)
  });
}

type NivelCorreccionQr = 'L' | 'M' | 'Q' | 'H';

const crearSimboloQr = (qrTexto: string, errorCorrectionLevel: NivelCorreccionQr) => (QRCode as unknown as {
    create: (texto: string, opciones: { errorCorrectionLevel: NivelCorreccionQr }) => { modules: { size: number; data: Uint8Array } };
  }).create(qrTexto, { errorCorrectionLevel });

export function resolverNivelCorreccionQr(qrTexto: string): NivelCorreccionQr {
  const simboloH = crearSimboloQr(qrTexto, 'H');
  // H es la política preferida. Si la carga futura crece y fuerza una matriz
  // densa, se baja solo la redundancia necesaria para conservar al menos
  // 49 módulos: en fotografía móvil el aumento de tamaño por módulo es más
  // valioso que mantener H en un símbolo que ya no se puede muestrear bien.
  if (simboloH.modules.size <= 49) return 'H';
  for (const errorCorrectionLevel of ['Q', 'M', 'L'] as const) {
    const simbolo = crearSimboloQr(qrTexto, errorCorrectionLevel);
    if (simbolo.modules.size <= 49) return errorCorrectionLevel;
  }
  return 'H';
}

function crearSimboloQrResiliente(qrTexto: string) {
  const errorCorrectionLevel = resolverNivelCorreccionQr(qrTexto);
  return {
    simbolo: crearSimboloQr(qrTexto, errorCorrectionLevel),
    errorCorrectionLevel
  };
}

async function agregarQr(
  pdfDoc: PDFDocument,
  page: PDFPage,
  qrTexto: string,
  margen: number,
  perfil: PerfilPlantillaRender,
  dibujar = true
) {
  // jsQR devuelve las esquinas de la matriz, no las de la imagen completa con
  // quiet zone. Persistimos ambas dimensiones para que el detector pueda
  // reconstruir la referencia fisica exacta del simbolo.
  const { simbolo: qrSymbol, errorCorrectionLevel } = crearSimboloQrResiliente(qrTexto);

  const qrSize = perfil.qrSize;
  const padding = perfil.qrPadding;
  // La clave compuesta tiene una franja propia debajo del QR; el cálculo de `y`
  // conserva la posición física del símbolo aunque la tarjeta crezca hacia abajo.
  const captionHeight = 10;
  const cardW = qrSize + padding * 2;
  const cardH = qrSize + padding * 2 + captionHeight;

  // La caja exterior completa, incluido su quiet zone, queda dentro de la
  // cabecera y alineada con el borde imprimible. Antes el calculo usaba solo
  // el bitmap y dejaba el marco del QR fuera del encabezado.
  // Desplazar la tarjeta a la izquierda de la quiet zone del fiducial superior
  // derecho permite alinear su borde superior con el margen imprimible y
  // recuperar la altura que antes se perdía manteniendo una separación vertical.
  const qrHorizontalInset = perfil.marcaCuadradoSize + perfil.marcaCuadradoQuietZone + mmAPuntos(QR_STAPLE_CLEARANCE_MM);
  const bordeDerechoReserva = ANCHO_CARTA - margen - 4;
  const bordeSuperiorReserva = ALTO_CARTA - margen;
  const cardX = bordeDerechoReserva - qrHorizontalInset - cardW;
  const cardY = bordeSuperiorReserva - cardH;
  const x = cardX + padding;
  const y = cardY + captionHeight + padding;
  const matrixModules = qrSymbol.modules.size;
  const marginModules = Math.max(0, Math.round(perfil.qrMarginModulos));
  const totalModules = matrixModules + marginModules * 2;
  const moduleSize = qrSize / Math.max(1, totalModules);

  if (!dibujar) {
    return {
      qrSize,
      x,
      y,
      padding,
      errorCorrectionLevel,
      marginModules: perfil.qrMarginModulos,
      matrixModules,
      moduleSize,
      cardX,
      cardY,
      cardW,
      cardH
    };
  }

  page.drawRectangle({
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
    color: rgb(1, 1, 1),
    borderWidth: 1,
    borderColor: rgb(0.75, 0.79, 0.84)
  });

  // Dibujar el simbolo como modulos vectoriales evita que un PNG de alta
  // resolucion sea remuestreado al tamaño fisico del PDF. Ese remuestreo
  // introduce bordes grises y modulos de ancho fraccionario: el PNG original
  // se decodifica, pero la pagina rasterizada por impresora/camara puede no.
  // Se conserva la misma geometria persistida: `x`/`y` son la esquina de la
  // imagen completa, incluida la quiet zone, y `qrSize` es su tamaño total.
  page.drawRectangle({
    x,
    y,
    width: qrSize,
    height: qrSize,
    color: rgb(1, 1, 1)
  });
  const moduleData = qrSymbol.modules.data;
  for (let row = 0; row < matrixModules; row += 1) {
    let runStart = -1;
    for (let column = 0; column <= matrixModules; column += 1) {
      const oscuro = column < matrixModules && moduleData[row * matrixModules + column] === 1;
      if (oscuro && runStart < 0) runStart = column;
      if ((!oscuro || column === matrixModules) && runStart >= 0) {
        page.drawRectangle({
          x: x + (marginModules + runStart) * moduleSize,
          // La matriz QR enumera filas desde arriba; PDF enumera `y` desde
          // abajo. Invertir solo el eje vertical conserva la orientacion del
          // simbolo y deja los patrones de busqueda en sus tres esquinas.
          y: y + (marginModules + (matrixModules - 1 - row)) * moduleSize,
          width: (column - runStart) * moduleSize,
          height: moduleSize,
          color: rgb(0, 0, 0)
        });
        runStart = -1;
      }
    }
  }

  return {
    qrSize,
    x,
    y,
    padding,
    errorCorrectionLevel,
    marginModules: perfil.qrMarginModulos,
    matrixModules: qrSymbol.modules.size,
    moduleSize,
    cardX,
    cardY,
    cardW,
    cardH
  };
}

async function intentarEmbedImagen(pdfDoc: PDFDocument, src?: string): Promise<LogoEmbed | undefined> {
  const ruta = String(src ?? '').trim();
  if (!ruta) return undefined;

  try {
    const embeberBuffer = async (buffer: Buffer, formato: string) => {
      const formatoNormalizado = formato.toLowerCase();
      if (formatoNormalizado === 'png') {
        const image = await pdfDoc.embedPng(buffer);
        return { image, width: image.width, height: image.height };
      }
      if (formatoNormalizado === 'jpg' || formatoNormalizado === 'jpeg') {
        const image = await pdfDoc.embedJpg(buffer);
        return { image, width: image.width, height: image.height };
      }

      // Formatos no nativos de pdf-lib: convertir de forma segura a PNG en memoria.
      const convertidoPng = await sharp(buffer, { animated: true }).png().toBuffer();
      const image = await pdfDoc.embedPng(convertidoPng);
      return { image, width: image.width, height: image.height };
    };

    const dataUrlMatch = /^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/i.exec(ruta);
    if (dataUrlMatch) {
      const formato = (dataUrlMatch[1] || '').toLowerCase();
      const base64 = dataUrlMatch[2] ?? '';
      const buffer = Buffer.from(base64, 'base64');
      return await embeberBuffer(buffer, formato);
    }

    const candidatos = (() => {
      if (path.isAbsolute(ruta)) return [ruta];
      const cwd = process.cwd();
      return [
        path.resolve(cwd, ruta),
        path.resolve(cwd, '..', ruta),
        path.resolve(cwd, '..', '..', ruta),
        path.resolve(cwd, '..', '..', '..', ruta)
      ];
    })();

    let encontrada: string | undefined;
    for (const candidato of candidatos) {
      try {
        await fs.access(candidato);
        encontrada = candidato;
        break;
      } catch {
        // continúa búsqueda
      }
    }

    const objetivo = encontrada ?? (path.isAbsolute(ruta) ? ruta : path.resolve(process.cwd(), ruta));
    const buffer = await fs.readFile(objetivo);
    const ext = path.extname(objetivo).toLowerCase().replace('.', '');
    return await embeberBuffer(buffer, ext || 'png');
  } catch {
    return undefined;
  }
}

function dibujarPatronPunteadoEncabezado(
  page: PDFPage,
  rect: RectBox,
  color: PdfColor,
  colorSecundario: PdfColor
) {
  // La malla facetada y los rosetones poligonales refuerzan la identidad
  // institucional sin tocar las zonas blancas de QR, captura o lectura.
  const margenX = Math.min(10, rect.width * 0.04);
  const margenY = Math.min(10, rect.height * 0.08);
  const xMin = rect.x + margenX;
  const xMax = rect.x + rect.width - margenX;
  const yMin = rect.y + margenY;
  const yMax = rect.y + rect.height - margenY;
  const ancho = Math.max(1, xMax - xMin);
  const alto = Math.max(1, yMax - yMin);
  const columnas = Math.max(5, Math.ceil(ancho / 34));
  const filas = Math.max(3, Math.ceil(alto / 30));
  const nodos: Array<Array<{ x: number; y: number }>> = [];

  for (let fila = 0; fila < filas; fila += 1) {
    const offset = fila % 2 === 0 ? 0 : 0.5;
    const inicioX = xMin + offset * (ancho / (columnas - 1));
    const finX = xMax - (fila % 2 === 0 ? 0 : ancho / (columnas - 1) * 0.5);
    const pasoX = (finX - inicioX) / (columnas - 1);
    const y = yMin + (alto * fila) / (filas - 1);
    nodos.push(Array.from({ length: columnas }, (_, columna) => ({
      x: inicioX + pasoX * columna,
      y
    })));
  }

  // Malla facetada: diagonales vecinas y diagonales largas alternadas crean
  // los cruces asimétricos visibles en el patrón original, con pocos trazos.
  for (let fila = 0; fila < filas - 1; fila += 1) {
    for (let columna = 0; columna < columnas; columna += 1) {
      const nodo = nodos[fila]![columna]!;
      const siguienteFila = nodos[fila + 1]!;
      const vecinoDiagonal = columna + ((fila + columna) % 2 === 0 ? 1 : -1);
      const vecinos = [siguienteFila[columna], siguienteFila[vecinoDiagonal]];
      const tonoMalla = (fila * 3 + columna) % 7 === 0 ? colorSecundario : color;
      for (const vecino of vecinos) {
        if (vecino) page.drawLine({ start: nodo, end: vecino, color: tonoMalla, thickness: 0.48, opacity: 0.12 });
      }
      if ((fila + columna) % 4 === 0 && siguienteFila[columna + 2]) {
        page.drawLine({ start: nodo, end: siguienteFila[columna + 2]!, color: tonoMalla, thickness: 0.42, opacity: 0.09 });
      }
    }
  }

  // Trazos extendidos enlazan varios módulos para evitar el aspecto de un
  // mosaico aislado y reproducen la red diagonal amplia de la cabecera.
  const diagonalesLargas = [
    [nodos[0]![0]!, nodos[Math.floor((filas - 1) / 2)]![Math.floor(columnas * 0.72)]!],
    [nodos[Math.floor((filas - 1) / 2)]![0]!, nodos[filas - 1]![Math.floor(columnas * 0.86)]!],
    [nodos[filas - 1]![Math.floor(columnas * 0.14)]!, nodos[Math.floor((filas - 1) / 2)]![columnas - 1]!],
    [nodos[0]![Math.floor(columnas * 0.3)]!, nodos[filas - 1]![columnas - 1]!]
  ];
  for (const [inicio, fin] of diagonalesLargas) {
    page.drawLine({ start: inicio, end: fin, color, thickness: 0.48, opacity: 0.11 });
  }

  // Rombos abiertos en todos los nodos; algunos reciben un segundo contorno
  // fino para recuperar el detalle del patrón sin añadir un emblema central.
  for (let fila = 0; fila < filas; fila += 1) {
    for (let columna = 0; columna < columnas; columna += 1) {
      const centro = nodos[fila]![columna]!;
      const destacado = (fila * 2 + columna) % 5 === 0;
      const tonoNodo = destacado ? colorSecundario : color;
      const radioX = destacado ? 8.6 : 5.4;
      const radioY = destacado ? 7.2 : 4.6;
      const vertices = [
        { x: centro.x, y: centro.y + radioY },
        { x: centro.x + radioX, y: centro.y },
        { x: centro.x, y: centro.y - radioY },
        { x: centro.x - radioX, y: centro.y }
      ];
      for (let lado = 0; lado < vertices.length; lado += 1) {
        page.drawLine({
          start: vertices[lado]!,
          end: vertices[(lado + 1) % vertices.length]!,
          color: tonoNodo,
          thickness: destacado ? 0.45 : 0.35,
          opacity: destacado ? 0.18 : 0.13
        });
      }
      if (destacado) {
        const radioInterior = 2.6;
        const interior = [
          { x: centro.x, y: centro.y + radioInterior },
          { x: centro.x + radioInterior, y: centro.y },
          { x: centro.x, y: centro.y - radioInterior },
          { x: centro.x - radioInterior, y: centro.y }
        ];
        for (let lado = 0; lado < interior.length; lado += 1) {
          page.drawLine({
            start: interior[lado]!,
            end: interior[(lado + 1) % interior.length]!,
            color: tonoNodo,
            thickness: 0.3,
            opacity: 0.14
          });
        }
      }
      page.drawCircle({ x: centro.x, y: centro.y, size: destacado ? 1.1 : 0.75, color: tonoNodo, opacity: 0.2 });

      // Rosetón de ocho pétalos sobre una parte de los nodos: las puntas
      // quedan abiertas para conservar un trazo ligero en el fondo impreso.
      if ((fila + columna * 2) % 5 === 0 && rect.width >= 250 && rect.height >= 80) {
        const radioInterior = 2.1;
        const radioMedio = 5.3;
        const radioExterior = 8.1;
        for (let petalo = 0; petalo < 8; petalo += 1) {
          const angulo = (Math.PI * 2 * petalo) / 8;
          const anguloMedio = angulo + Math.PI / 8;
          const interior = { x: centro.x + Math.cos(angulo) * radioInterior, y: centro.y + Math.sin(angulo) * radioInterior };
          const punta = { x: centro.x + Math.cos(angulo) * radioExterior, y: centro.y + Math.sin(angulo) * radioExterior };
          const petaloMedio = { x: centro.x + Math.cos(anguloMedio) * radioMedio, y: centro.y + Math.sin(anguloMedio) * radioMedio };
          const siguientePuntaAngulo = angulo + Math.PI / 4;
          const siguientePunta = { x: centro.x + Math.cos(siguientePuntaAngulo) * radioExterior, y: centro.y + Math.sin(siguientePuntaAngulo) * radioExterior };
          page.drawLine({ start: interior, end: petaloMedio, color: colorSecundario, thickness: 0.42, opacity: 0.16 });
          page.drawLine({ start: petaloMedio, end: punta, color: colorSecundario, thickness: 0.42, opacity: 0.16 });
          page.drawLine({ start: punta, end: siguientePunta, color: tonoNodo, thickness: 0.4, opacity: 0.13 });
        }
      }
      // Un segundo octágono enlazado añade detalle geométrico sin introducir
      // rellenos que interfieran con texto, QR u OMR.
      if (destacado && rect.width >= 250 && rect.height >= 80) {
        const radio = 10.8;
        const puntos = Array.from({ length: 8 }, (_, indice) => {
          const angulo = Math.PI / 8 + (Math.PI * 2 * indice) / 8;
          return { x: centro.x + Math.cos(angulo) * radio, y: centro.y + Math.sin(angulo) * radio };
        });
        for (let indice = 0; indice < puntos.length; indice += 1) {
          page.drawLine({
            start: puntos[indice]!,
            end: puntos[(indice + 1) % puntos.length]!,
            color: colorSecundario,
            thickness: 0.38,
            opacity: 0.14
          });
        }
      }

      // Rosetas originales de simetría séxtuple: siete círculos enlazados
      // forman una trama de geometría sagrada, ligera y sin rellenos.
      if (destacado && (fila + columna) % 3 === 0 && rect.width >= 250 && rect.height >= 80) {
        const radio = 4.2;
        const centros = [{ x: centro.x, y: centro.y }];
        for (let segmento = 0; segmento < 6; segmento += 1) {
          const angulo = (Math.PI * 2 * segmento) / 6;
          centros.push({
            x: centro.x + Math.cos(angulo) * radio,
            y: centro.y + Math.sin(angulo) * radio
          });
        }
        for (const centroRoseta of centros) {
          page.drawCircle({
            x: centroRoseta.x,
            y: centroRoseta.y,
            size: radio,
            color: rgb(1, 1, 1),
            opacity: 0,
            borderColor: tonoNodo,
            borderWidth: 0.4,
            borderOpacity: 0.18
          });
        }
      }
    }
  }
}

function dibujarPatronBloqueCaptura(
  page: PDFPage,
  rect: RectBox,
  color: PdfColor,
  exclusiones: RectBox[]
) {
  // El bloque completo recibe únicamente una retícula de puntos tenue. Las
  // líneas de captura se excluyen por completo para preservar una superficie
  // limpia donde se escribe a mano; los patrones geométricos complejos quedan
  // reservados para la cabecera institucional.
  const margen = 4;
  const xMin = rect.x + margen;
  const xMax = rect.x + rect.width - margen;
  const yMin = rect.y + margen;
  const yMax = rect.y + rect.height - margen;
  const dentro = (caja: RectBox) =>
    caja.x >= xMin && caja.y >= yMin && caja.x + caja.width <= xMax && caja.y + caja.height <= yMax;
  const libre = (caja: RectBox) => dentro(caja) && exclusiones.every((exclusion) => !rectInterseca(caja, exclusion));
  const colorSecundario = rgb(0.12, 0.38, 0.58);
  const dibujarPunto = (x: number, y: number, radio: number, tono: PdfColor) => {
    const caja = { x: x - radio, y: y - radio, width: radio * 2, height: radio * 2 };
    if (!libre(caja)) return;
    page.drawCircle({ x, y, size: radio, color: tono, opacity: 0.055 });
  };

  // Malla fina continua y muy clara: mantiene profundidad visual en todo el
  // bloque sin crear bordes falsos ni competir con el texto.
  for (let fila = 0, y = yMin + 4; y <= yMax - 4; fila += 1, y += 9) {
    const desplazamiento = fila % 2 === 0 ? 0 : 4.5;
    for (let x = xMin + 4 + desplazamiento; x <= xMax - 4; x += 9) {
      dibujarPunto(x, y, 0.3, fila % 3 === 0 ? colorSecundario : color);
    }
  }
}

function dibujarPatronPunteadoReactivo(
  page: PDFPage,
  rect: RectBox,
  color: PdfColor
) {
  // Conserva la textura editorial con menos marcas vectoriales por área.
  // El paso de 18.375 pt reduce ~36 % los puntos frente a 14.7 pt sin cambiar
  // su radio, tono ni opacidad; la jerarquía y la geometría funcional permanecen.
  const inset = 2.8;
  const xMin = rect.x + inset;
  const xMax = rect.x + rect.width - inset;
  const yMin = rect.y + inset;
  const yMax = rect.y + rect.height - inset;
  const paso = 18.375;
  for (let fila = 0, y = yMin; y <= yMax; fila += 1, y += paso) {
    const desplazamiento = fila % 2 === 0 ? 0 : paso / 2;
    for (let x = xMin + desplazamiento; x <= xMax; x += paso) {
      page.drawCircle({
        x,
        y,
        size: 0.34,
        color,
        opacity: 0.055
      });
    }
  }
}

function dibujarOrnamentoPunteadoCuerpo(
  page: PDFPage,
  rect: RectBox,
  color: PdfColor
) {
  // Adorno de muy baja cobertura en las esquinas del cuerpo. Aporta
  // continuidad visual sin poner tinta debajo de preguntas, respuestas ni
  // paneles OMR. Los puntos se dibujan antes de los elementos funcionales.
  const margen = 8;
  const puntos = [
    { x: rect.x + margen, y: rect.y + margen },
    { x: rect.x + margen + 4.5, y: rect.y + margen },
    { x: rect.x + margen, y: rect.y + margen + 4.5 },
    { x: rect.x + rect.width - margen, y: rect.y + rect.height - margen },
    { x: rect.x + rect.width - margen - 4.5, y: rect.y + rect.height - margen },
    { x: rect.x + rect.width - margen, y: rect.y + rect.height - margen - 4.5 }
  ];
  for (const punto of puntos) {
    page.drawCircle({ x: punto.x, y: punto.y, size: 0.42, color, opacity: 0.08 });
  }
}

// Iconos de cabecera alineados con el sistema SVG existente en
// `apps/frontend/src/ui/iconos.tsx`. Se reutilizan sus trazos y proporciones
// mediante drawSvgPath para que la iconografia de la aplicacion y del PDF sea
// consistente, nítida y estable al imprimir en escala de grises.
const SVG_ICONO_ALUMNO_HOMBROS = 'M5.5 21a6.5 6.5 0 0 1 13 0';
const SVG_ICONO_ALUMNOS_HOMBRO = 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2';
const SVG_ICONO_ALUMNOS_DERECHA = 'M22 21v-2a4 4 0 0 0-3-3.87';
const SVG_ICONO_ALUMNOS_ARCO = 'M16 3.13a4 4 0 0 1 0 7.75';
const SVG_ICONO_DOCENTE_GORRO = 'M22 10v6M2 10l10-5 10 5-10 5z';
const SVG_ICONO_DOCENTE_BANDA = 'M6 12v5c3 3 9 3 12 0v-5';
const SVG_ICONO_INFO = 'M12 16v-4';

const ESCALA_ICONO_CABECERA = 0.48;
const GROSOR_ICONO_CABECERA = 1.05;
const ALTO_ICONO_CABECERA = 11.6;

function dibujarPathIconoCabecera(
  page: PDFPage,
  path: string,
  x: number,
  y: number,
  color: PdfColor
) {
  page.drawSvgPath(path, {
    x,
    y: y + ALTO_ICONO_CABECERA,
    scale: ESCALA_ICONO_CABECERA,
    borderColor: color,
    borderWidth: GROSOR_ICONO_CABECERA,
    opacity: 0.96
  });
}

function dibujarIconoPersona(page: PDFPage, x: number, y: number, color: PdfColor): RectBox {
  const escala = ESCALA_ICONO_CABECERA;
  dibujarPathIconoCabecera(page, SVG_ICONO_ALUMNO_HOMBROS, x, y, color);
  page.drawCircle({
    x: x + 12 * escala,
    y: y + ALTO_ICONO_CABECERA - 7 * escala,
    size: 4 * escala,
    borderColor: color,
    borderWidth: GROSOR_ICONO_CABECERA
  });
  return { x, y, width: 12, height: ALTO_ICONO_CABECERA };
}

function dibujarIconoGrupo(page: PDFPage, x: number, y: number, color: PdfColor): RectBox {
  const escala = ESCALA_ICONO_CABECERA;
  dibujarPathIconoCabecera(page, SVG_ICONO_ALUMNOS_HOMBRO, x, y, color);
  dibujarPathIconoCabecera(page, SVG_ICONO_ALUMNOS_DERECHA, x, y, color);
  dibujarPathIconoCabecera(page, SVG_ICONO_ALUMNOS_ARCO, x, y, color);
  page.drawCircle({
    x: x + 9 * escala,
    y: y + ALTO_ICONO_CABECERA - 7 * escala,
    size: 4 * escala,
    borderColor: color,
    borderWidth: GROSOR_ICONO_CABECERA
  });
  return { x, y, width: 12, height: ALTO_ICONO_CABECERA };
}

function dibujarIconoDocente(page: PDFPage, x: number, y: number, color: PdfColor): RectBox {
  dibujarPathIconoCabecera(page, SVG_ICONO_DOCENTE_GORRO, x, y, color);
  dibujarPathIconoCabecera(page, SVG_ICONO_DOCENTE_BANDA, x, y, color);
  // El birrete ocupa menos altura que los iconos de captura; conservar una
  // caja ajustada evita que el icono toque la linea de materia superior.
  return { x, y, width: 12, height: 9.6 };
}

function dibujarIconoIndicaciones(page: PDFPage, x: number, y: number, color: PdfColor): RectBox {
  const escala = ESCALA_ICONO_CABECERA;
  dibujarPathIconoCabecera(page, 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18', x, y, color);
  dibujarPathIconoCabecera(page, SVG_ICONO_INFO, x, y, color);
  dibujarPathIconoCabecera(page, 'M12 8h.01', x, y, color);
  page.drawCircle({
    x: x + 12 * escala,
    y: y + ALTO_ICONO_CABECERA - 8 * escala,
    size: 1.35 * escala,
    color
  });
  return { x, y, width: 12, height: ALTO_ICONO_CABECERA };
}

function dibujarEjemplosMarca(
  page: PDFPage,
  x: number,
  y: number,
  fuente: PDFFont,
  size: number
): RectBox {
  const radio = 3.25;
  const centroY = y + 5;
  const xCorrecta = x + radio;
  const xIncorrecta = x + 65 + radio;
  const colorCorrecto = rgb(0.18, 0.43, 0.38);
  const colorIncorrecto = rgb(0.57, 0.31, 0.34);

  // Correcta: la marca queda centrada y separada del borde.
  page.drawCircle({
    x: xCorrecta,
    y: centroY,
    size: radio,
    borderColor: colorCorrecto,
    borderWidth: 0.7
  });
  page.drawCircle({ x: xCorrecta, y: centroY, size: radio - 1.1, color: colorCorrecto });
  page.drawText('Correcta', { x: x + 10, y, size, font: fuente, color: colorCorrecto });

  // Incorrecta: la marca toca el borde y se tacha suavemente para que el
  // ejemplo no se confunda con una respuesta válida del examen.
  page.drawCircle({
    x: xIncorrecta,
    y: centroY,
    size: radio,
    borderColor: colorIncorrecto,
    borderWidth: 0.7
  });
  page.drawCircle({
    x: xIncorrecta + radio - 1.2,
    y: centroY,
    size: 1.65,
    color: colorIncorrecto
  });
  page.drawLine({
    start: { x: xIncorrecta - radio - 1, y: centroY - radio - 1 },
    end: { x: xIncorrecta + radio + 1, y: centroY + radio + 1 },
    color: colorIncorrecto,
    thickness: 0.65,
    opacity: 0.82
  });
  page.drawText('Incorrecta', { x: x + 76, y, size, font: fuente, color: colorIncorrecto });

  return {
    x,
    y,
    width: Math.max(112, 76 + fuente.widthOfTextAtSize('Incorrecta', size)),
    height: Math.max(size + 2, radio * 2 + 2)
  };
}

function dibujarBordePagina(
  page: PDFPage,
  margen: number,
  color: PdfColor,
  acento: PdfColor,
  cian: PdfColor,
  magenta: PdfColor,
  ambar: PdfColor
): Array<RectBox & { side: 'top' | 'bottom' | 'left' | 'right' }> {
  const cajasGreca: Array<RectBox & { side: 'top' | 'bottom' | 'left' | 'right' }> = [];
  const inset = margen + 3.5;
  const xMin = inset;
  const xMax = ANCHO_CARTA - inset;
  const yMin = inset;
  const yMax = ALTO_CARTA - inset;
  const chaflan = 9;
  const vertices = [
    { x: xMin + chaflan, y: yMin },
    { x: xMax - chaflan, y: yMin },
    { x: xMax, y: yMin + chaflan },
    { x: xMax, y: yMax - chaflan },
    { x: xMax - chaflan, y: yMax },
    { x: xMin + chaflan, y: yMax },
    { x: xMin, y: yMax - chaflan },
    { x: xMin, y: yMin + chaflan }
  ];
  for (let indice = 0; indice < vertices.length; indice += 1) {
    page.drawLine({
      start: vertices[indice]!,
      end: vertices[(indice + 1) % vertices.length]!,
      color,
      thickness: 0.55,
      opacity: 0.66,
      lineCap: LineCapStyle.Round
    });
  }

  // Dos acentos de color sobrios refuerzan la jerarquía editorial. Se mantienen
  // en el carril exterior y fuera de los 30 pt reservados junto a fiduciales;
  // agregarMarcasRegistro vuelve a blanquear las quiet zones después del marco.
  const separacionEsquina = 30;
  const segmentos = [
    { start: { x: xMin + separacionEsquina, y: yMax }, end: { x: xMin + separacionEsquina + 36, y: yMax }, color: cian },
    { start: { x: xMax - separacionEsquina - 36, y: yMax }, end: { x: xMax - separacionEsquina, y: yMax }, color: magenta },
    { start: { x: xMin + separacionEsquina, y: yMin }, end: { x: xMin + separacionEsquina + 36, y: yMin }, color: ambar },
    { start: { x: xMax - separacionEsquina - 36, y: yMin }, end: { x: xMax - separacionEsquina, y: yMin }, color: cian },
    { start: { x: xMin, y: yMin + separacionEsquina }, end: { x: xMin, y: yMin + separacionEsquina + 28 }, color: cian },
    { start: { x: xMin, y: yMax - separacionEsquina - 28 }, end: { x: xMin, y: yMax - separacionEsquina }, color: ambar },
    { start: { x: xMax, y: yMin + separacionEsquina }, end: { x: xMax, y: yMin + separacionEsquina + 28 }, color: magenta },
    { start: { x: xMax, y: yMax - separacionEsquina - 28 }, end: { x: xMax, y: yMax - separacionEsquina }, color: cian }
  ] as const;
  for (const segmento of segmentos) {
    page.drawLine({
      ...segmento,
      thickness: 0.65,
      opacity: 0.58,
      lineCap: LineCapStyle.Round
    });
  }

  // Greca geométrica de bajo peso de tinta sobre los tramos centrales del
  // marco. Se omiten las esquinas para respetar las zonas de registro/QR.
  const dibujarGreca = (y: number, direccionInterior: -1 | 1, side: 'top' | 'bottom', tonos: PdfColor[]) => {
    const inicio = xMin + 68;
    const fin = xMax - 68;
    const paso = 18;
    let modulo = 0;
    for (let x = inicio; x + paso <= fin; x += paso, modulo += 1) {
      const altura = 2.2 * direccionInterior;
      const puntos = [
        { x, y }, { x: x + 2, y }, { x: x + 5, y: y + altura },
        { x: x + 8, y }, { x: x + 5, y: y - altura }, { x: x + 2, y },
        { x: x + 9, y }, { x: x + 12, y: y + altura }, { x: x + 15, y },
        { x: x + 12, y: y - altura }, { x: x + 9, y }, { x: x + paso, y }
      ];
      const tono = tonos[modulo % tonos.length]!;
      for (let indice = 0; indice < puntos.length - 1; indice += 1) {
        page.drawLine({ start: puntos[indice]!, end: puntos[indice + 1]!, color: tono, thickness: 0.46, opacity: 0.4 });
      }
      cajasGreca.push({ x, y: y - Math.abs(altura), width: paso, height: Math.abs(altura) * 2, side });
    }
  };
  dibujarGreca(yMax, -1, 'top', [cian, acento, magenta]);
  dibujarGreca(yMin, 1, 'bottom', [ambar, acento, cian]);

  // La greca lateral ocupa el carril exterior al marco, de modo que no
  // consume ancho de lectura OMR. En el lado izquierdo se interrumpe alrededor
  // de la reserva física de grapa para preservar su espacio libre.
  const dibujarGrecaVertical = (
    x: number,
    inicio: number,
    fin: number,
    direccionExterior: -1 | 1,
    side: 'left' | 'right',
    tonos: PdfColor[]
  ) => {
    const paso = 14;
    const largoTrazo = 5;
    const separacionRiel = 2.2 * direccionExterior;
    const rieles = [x, x + separacionRiel];
    let modulo = 0;
    for (let y = inicio; y + largoTrazo <= fin; y += paso, modulo += 1) {
      const tono = tonos[Math.floor(modulo / 3) % tonos.length]!;
      for (const [indiceRiel, xRiel] of rieles.entries()) {
        const desfase = indiceRiel === 0 ? 0 : paso / 2;
        const inicioTrazo = y + desfase;
        if (inicioTrazo + largoTrazo > fin) continue;
        page.drawLine({
          start: { x: xRiel, y: inicioTrazo },
          end: { x: xRiel, y: inicioTrazo + largoTrazo },
          color: tono,
          thickness: indiceRiel === 0 ? 0.48 : 0.38,
          opacity: indiceRiel === 0 ? 0.4 : 0.3,
          lineCap: LineCapStyle.Round
        });
        cajasGreca.push({
          x: Math.min(x, x + separacionRiel),
          y: inicioTrazo,
          width: Math.abs(separacionRiel),
          height: largoTrazo,
          side
        });
      }
    }
  };
  const lateralXInicio = yMin + separacionEsquina + 40;
  const lateralXFin = yMax - separacionEsquina - 40;
  const stapleYMin = ALTO_CARTA - mmAPuntos(43) - mmAPuntos(3);
  const stapleYMax = ALTO_CARTA - mmAPuntos(43) + mmAPuntos(20) + mmAPuntos(3);
  const coloresGrecaIzquierda = [magenta, acento, cian];
  dibujarGrecaVertical(
    xMin - 12,
    lateralXInicio,
    Math.min(lateralXFin, stapleYMin),
    -1,
    'left',
    coloresGrecaIzquierda
  );
  dibujarGrecaVertical(
    xMin - 12,
    Math.max(lateralXInicio, stapleYMax),
    lateralXFin,
    -1,
    'left',
    coloresGrecaIzquierda
  );
  dibujarGrecaVertical(xMax + 12, lateralXInicio, lateralXFin, 1, 'right', [cian, acento, magenta]);

  // Pequeños nodos y cortes oblicuos convierten las esquinas libres en
  // terminales de circuito, sin dibujar sobre las marcas de registro.
  const nodos = [
    { x: xMin + separacionEsquina + 42, y: yMax, color: acento },
    { x: xMax - separacionEsquina - 42, y: yMin, color: acento },
    { x: xMin, y: yMin + separacionEsquina + 34, color: magenta },
    { x: xMax, y: yMax - separacionEsquina - 34, color: cian }
  ];
  for (const nodo of nodos) {
    page.drawCircle({ ...nodo, size: 0.9, opacity: 0.58 });
  }
  return cajasGreca;
}

function dibujarLineaPunteada(
  page: PDFPage,
  inicio: { x: number; y: number },
  fin: { x: number; y: number },
  color: PdfColor,
  grosor = 0.55,
  opacidad = 0.62
) {
  const dx = fin.x - inicio.x;
  const dy = fin.y - inicio.y;
  const longitud = Math.hypot(dx, dy);
  if (longitud <= 0) return;
  const ux = dx / longitud;
  const uy = dy / longitud;
  const guion = 3;
  const separacion = 2;
  for (let recorrido = 0; recorrido < longitud; recorrido += guion + separacion) {
    const tramo = Math.min(guion, longitud - recorrido);
    page.drawLine({
      start: { x: inicio.x + ux * recorrido, y: inicio.y + uy * recorrido },
      end: { x: inicio.x + ux * (recorrido + tramo), y: inicio.y + uy * (recorrido + tramo) },
      color,
      thickness: grosor,
      opacity: opacidad
    });
  }
}

function dibujarCajaPunteada(
  page: PDFPage,
  caja: RectBox,
  color: PdfColor,
  incluirBordeSuperior = true,
  incluirBordeInferior = true
) {
  const x2 = caja.x + caja.width;
  const y2 = caja.y + caja.height;
  if (incluirBordeSuperior) {
    dibujarLineaPunteada(page, { x: caja.x, y: y2 }, { x: x2, y: y2 }, color);
  }
  dibujarLineaPunteada(page, { x: x2, y: y2 }, { x: x2, y: caja.y }, color);
  if (incluirBordeInferior) {
    dibujarLineaPunteada(page, { x: x2, y: caja.y }, { x: caja.x, y: caja.y }, color);
  }
  dibujarLineaPunteada(page, { x: caja.x, y: caja.y }, { x: caja.x, y: y2 }, color);
}

function dibujarInsigniaNumeroPregunta(
  page: PDFPage,
  numero: number,
  x: number,
  y: number,
  ancho: number,
  fuente: PDFFont,
  acento: PdfColor,
  colorTexto: PdfColor
): RectBox {
  const texto = String(numero);
  const tamano = texto.length >= 3 ? 8 : 9;
  const anchoTexto = fuente.widthOfTextAtSize(texto, tamano);
  const xMarca = x + 3.6;
  const yMarca = y + 1;
  const anchoMarca = ancho - 5.2;
  const altoMarca = tamano + 3;
  const largoEsquina = 2.7;
  for (const signoX of [1, -1] as const) {
    for (const signoY of [1, -1] as const) {
      const esquinaX = signoX > 0 ? xMarca : xMarca + anchoMarca;
      const esquinaY = signoY > 0 ? yMarca : yMarca + altoMarca;
      page.drawLine({
        start: { x: esquinaX, y: esquinaY },
        end: { x: esquinaX + signoX * largoEsquina, y: esquinaY },
        color: acento,
        thickness: 0.9,
        opacity: 0.95
      });
      page.drawLine({
        start: { x: esquinaX, y: esquinaY },
        end: { x: esquinaX, y: esquinaY + signoY * largoEsquina },
        color: acento,
        thickness: 0.9,
        opacity: 0.95
      });
    }
  }
  page.drawText(texto, {
    x: x + (ancho - anchoTexto) / 2,
    y: y + 3.2,
    size: tamano,
    font: fuente,
    color: colorTexto
  });
  return { x: xMarca, y: yMarca, width: anchoMarca, height: altoMarca };
}

async function embedFuenteEcofont(pdfDoc: PDFDocument): Promise<PDFFont> {
  const configurada = String(process.env.EXAMEN_FONT_ECOFONT_PATH ?? '').trim();
  const cwd = process.cwd();
  const candidatos = [
    ...(configurada ? [configurada] : []),
    path.resolve(cwd, 'apps', 'backend', 'assets', 'fonts', FUENTE_ECOFONT_ARCHIVO),
    path.resolve(cwd, 'assets', 'fonts', FUENTE_ECOFONT_ARCHIVO),
    path.resolve(cwd, '..', 'assets', 'fonts', FUENTE_ECOFONT_ARCHIVO),
    path.resolve(cwd, '..', 'apps', 'backend', 'assets', 'fonts', FUENTE_ECOFONT_ARCHIVO),
    path.resolve(cwd, '..', '..', 'apps', 'backend', 'assets', 'fonts', FUENTE_ECOFONT_ARCHIVO)
  ];

  for (const candidato of candidatos) {
    try {
      const buffer = await fs.readFile(candidato);
      return await pdfDoc.embedFont(buffer, { subset: true });
    } catch {
      // La salida sigue siendo funcional si una instalación no trae el asset.
    }
  }
  throw new Error(`No se pudo cargar la fuente obligatoria ${FUENTE_ECOFONT_ARCHIVO}`);
}

function mapearPreguntasOrdenadas(examen: ExamenPdf) {
  const mapa = new Map(examen.preguntas.map((pregunta) => [pregunta.id, pregunta]));
  return examen.mapaVariante.ordenPreguntas
    .map((idPregunta) => mapa.get(idPregunta))
    .filter((pregunta): pregunta is ExamenPdf['preguntas'][number] => Boolean(pregunta));
}

export class PdfKitRenderer {
  constructor(
    private readonly perfilOmr: PerfilPlantillaOmr,
    private readonly perfilLayout: PerfilLayoutImpresion
  ) {}

  async generarPdf(examen: ExamenPdf): Promise<ResultadoGeneracionPdf> {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.registerFontkit(fontkit);
    // El texto legible por personas conserva Ecofont. Helvetica Bold se reserva
    // para las dos referencias mecánicas que lee el OCR del pie.
    const fuente = await embedFuenteEcofont(pdfDoc);
    const fuenteBold = fuente;
    const fuenteItalica = fuente;
    const fuenteMono = fuente;
    const fuenteOcr = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    void examen.tipoExamen;

    const templateVersion = examen.layout.templateVersion;
    if (templateVersion !== TEMPLATE_VERSION_CANONICA) {
      throw new Error(`Template version ${String(templateVersion)} no compatible para renderer OMR canónico`);
    }
    const perfilOmr = resolverPerfilRender(templateVersion, this.perfilOmr);
    const omrEnLinea = perfilOmr.ubicacion === 'junto-a-opcion';
    const omrRadio = perfilOmr.burbujaRadio;
    const margenMm = examen.layout.margenMm;
    const margen = mmAPuntos(margenMm);
    const paginasObjetivo = Number.isFinite(examen.layout.totalPaginas)
      ? Math.max(1, Math.floor(examen.layout.totalPaginas))
      : 1;

    // Texto humano: proceso CMY equilibrado con casi nada de K. El negro puro
    // queda reservado para referencias OCR y señales OMR/QR.
    const colorPrimario = cmyk(0.72, 0.56, 0.43, 0.16);
    // El enunciado conserva el mismo peso tipográfico que las opciones y se
    // distingue solo por un incremento cromático muy leve.
    const colorEnunciado = cmyk(0.70, 0.53, 0.40, 0.14);
    const colorGris = cmyk(0.42, 0.33, 0.25, 0.16);
    const colorLinea = rgb(...PDF_VISUAL_BASELINE_RGB.line);
    const colorAcento = rgb(...PDF_VISUAL_BASELINE_RGB.accent);
    const colorAcentoSuave = rgb(...PDF_VISUAL_BASELINE_RGB.accentSoft);
    const colorNeonCian = cmyk(0.56, 0.18, 0.22, 0.03);
    const colorNeonMagenta = cmyk(0.18, 0.47, 0.13, 0.04);
    const colorNeonAmbar = cmyk(0.08, 0.32, 0.62, 0.06);
    const colorSeccion = rgb(...PDF_VISUAL_BASELINE_RGB.section);
  const colorFondoPagina = rgb(1, 1, 1);
    const colorTinta = colorPrimario;
    // Negro de una sola placa para preservar contraste de las señales y evitar
    // que RGB negro se convierta en una mezcla CMYK distinta según el driver.
    const colorNegroLectura = cmyk(0, 0, 0, 1);
    // El área de lectura permanece blanca: los colores decorativos se quedan
    // fuera del ROI para que la conversión a escala de grises no fabrique tinta.
    const colorPanelOmr = rgb(1, 1, 1);
    const colorBordeOmr = rgb(0.58, 0.67, 0.73);
    // Colores funcionales diferenciados: conservan contraste al imprimir en
    // color y siguen siendo distinguibles por luminancia en escala de grises.
    const colorIconoAlumno = rgb(0.19, 0.43, 0.54);
    const colorIconoGrupo = rgb(0.25, 0.47, 0.39);
    const colorIconoDocente = rgb(0.35, 0.40, 0.59);
    const colorIconoIndicaciones = rgb(0.57, 0.39, 0.54);
    const coloresPregunta = [
      { fondo: rgb(0.93, 0.96, 0.96), acento: rgb(0.19, 0.48, 0.53) },
      { fondo: rgb(0.95, 0.94, 0.98), acento: rgb(0.42, 0.39, 0.62) },
      { fondo: rgb(0.93, 0.96, 0.94), acento: rgb(0.25, 0.47, 0.38) },
      { fondo: rgb(0.99, 0.96, 0.90), acento: rgb(0.62, 0.46, 0.22) },
      { fondo: rgb(0.97, 0.93, 0.95), acento: rgb(0.61, 0.39, 0.53) },
      { fondo: rgb(0.92, 0.95, 0.97), acento: rgb(0.24, 0.44, 0.61) }
    ];
    // Plantilla base en puntos (1pt ~= 1px a 72dpi) para posicionamiento estable.
    const PLANTILLA_PX = Object.freeze({
      headerPadTop: 7,
      headerPadBottom: 7,
      titleGap: 2,
      lemaGap: 2,
      metaGapTop: 2,
      // El icono de docente se alinea a la izquierda de su metadato; esta
      // holgura mínima evita que su caja invada la línea de Materia.
      metaLine: 14,
      // Estos valores son separaciones entre cajas tipograficas, no distancias
      // de linea base; asi se evita que el texto de una fila invada la otra.
      // La banda de captura necesita aire propio: con tres puntos el ultimo
      // metadato quedaba visualmente pegado a la regla superior de Nombre.
      // Holgura mínima entre el último metadato y la fila de captura; la
      // altura real de las cajas se valida por separado contra colisiones.
      camposGapTop: 2,
      campoRowGap: 4,
      // La linea del campo queda claramente debajo del glifo, no pegada a la
      // etiqueta ni confundida con una regla de fondo al rasterizar. Un
      // descenso adicional evita que los descendentes de Ecofont parezcan
      // atravesados por la regla en fotografías de baja resolución.
      campoLineOffsetY: -5
    });

    // La configuración de densidad solo compacta el cuerpo del examen. La
    // cabecera institucional usa una escala propia y estable para que los
    // cambios de paginación no alteren sus campos OMR.
    const fontScale = Math.min(1.3, Math.max(0.75, Number(examen.layout.fontScale ?? 1) || 1));
    const lineSpacing = Math.min(1.6, Math.max(0.75, Number(examen.layout.lineSpacing ?? 1) || 1));
    const perfilCompactoAltaDensidad = examen.layout.densityMode === 'compact'
      && examen.totalPreguntas >= 36
      && perfilOmr.orientacion === 'horizontal';
    const perfilCompactoCapacidadAlta = perfilCompactoAltaDensidad && examen.totalPreguntas >= 38;
    const perfilOmrCompactoDenso = perfilCompactoAltaDensidad || (examen.layout.densityMode === 'compact' && examen.totalPreguntas === 34 && perfilOmr.orientacion === 'horizontal');
    const perfilCompacto35 = examen.layout.densityMode === 'compact'
      && examen.totalPreguntas === 35
      && perfilOmr.orientacion === 'horizontal';
    const perfilNumeroOmrExterior = perfilOmrCompactoDenso || perfilCompacto35;
    const priorizarCapacidadPorCara = perfilCompactoCapacidadAlta;
    const fontScaleCabecera = 1;
    const lineSpacingCabecera = 1;
    // La retícula 3+2 libera suficiente ancho para conservar una tipografía
    // legible mientras la cabecera usa una escala más contenida.
    const escalaPerfilDenso = 1;
    const sizeTitulo = 15.5 * fontScaleCabecera;
    // Tipografía de lectura humana. La escala del encabezado es deliberadamente
    // independiente de los ajustes automáticos del cuerpo y del OMR.
    const sizeMeta = 8.6 * fontScaleCabecera;
    const sizePregunta = 10.4 * fontScale * escalaPerfilDenso;
    const sizeOpcion = 8.8 * fontScale * escalaPerfilDenso;
    const sizeCodigoInline = 8.4 * fontScale * escalaPerfilDenso;
    const sizeCodigoBloque = 8.3 * fontScale * escalaPerfilDenso;

      const lineaPregunta = Math.max(
      (perfilOmr.orientacion === 'horizontal' ? 10.4 : 13.2) * fontScale,
      sizePregunta * 1.18
    ) * lineSpacing;
    const lineaOpcion = Math.max(
      (perfilOmr.orientacion === 'horizontal' ? 8.8 : 11.4) * fontScale,
      sizeOpcion * 1.18
    ) * lineSpacing;
    const lineaCodigoBloque = Math.max(
      (perfilOmr.orientacion === 'horizontal' ? 8.6 : 10.8) * fontScale,
      sizeCodigoBloque * 1.18
    ) * lineSpacing;
    // El espacio entre reactivos depende de la cantidad de texto del enunciado
    // y sus respuestas. La regla visible y el bloque numerado conservan la
    // separación mínima de 2 pt; los reactivos más densos reciben más aire.
    const contarCaracteresPregunta = (pregunta: ExamenPdf['preguntas'][number]) =>
      Array.from([
        pregunta.enunciado,
        ...pregunta.opciones.map((opcion) => compactarOpcionBancoParaPdf(opcion.texto))
      ].join(' ').replace(/\s+/g, ' ').trim()).length;
    const obtenerSeparacionPregunta = (pregunta: ExamenPdf['preguntas'][number]) => {
      const caracteres = contarCaracteresPregunta(pregunta);
      const separacionBase = caracteres <= 80
        ? (perfilCompactoAltaDensidad ? 0.45 : perfilCompacto35 ? SEPARACION_MINIMA_BLOQUES_TEXTO_PT : 2)
        : caracteres <= 240 ? 3 : 4;
      return perfilCompactoAltaDensidad && caracteres <= 80
        ? Math.max(SEPARACION_MINIMA_BLOQUES_TEXTO_PT, separacionBase * lineSpacing)
        : separacionBase * lineSpacing;
    };
    // Separación tipográfica visible entre la regla punteada del enunciado y
    // el inicio de las respuestas. La reserva se comparte con el planificador
    // para que el aire visible no cause desbordes ni páginas adicionales.
    const separacionEnunciadoOpciones = omrEnLinea ? omrRadio + sizeOpcion + 2 : 2;
    // El fondo del reactivo se extiende una línea por encima de su caja
    // tipográfica. Un margen inferior corto conserva la separación imprimible
    // y entrega el resto del hueco directamente al área de reactivos.
    const separacionCabeceraContenido = perfilCompactoAltaDensidad
      ? Math.max(4.5, lineaPregunta - 7.8)
      : Math.max(9, lineaPregunta - 3.5);
    // Holgura compartida por el planificador y el renderer entre tarjetas de
    // opciones. Mantener un unico valor evita que el plan reserve menos alto
    // del que finalmente consume una opcion de varias lineas.
    // La retícula 3+2 conserva solo una holgura subpunto entre filas. La altura
    // de cada fila mantiene una reserva tipográfica mínima independiente para
    // que el ahorro no acerque los glifos al separador ni al fondo siguiente.
    const separacionTarjetaOpcion = omrEnLinea ? 0 : perfilOmr.orientacion === 'horizontal' ? 0.25 : 3;
    const rellenoVerticalOpcion = 2;
    const alturaMinimaFilaOpcion = sizeOpcion + 3;
    const omrTotalLetras = 5;
    const omrPasoY = perfilOmr.burbujaPasoY;
    const omrEsquemaHorizontal = perfilOmr.orientacion === 'horizontal';
    const omrPasoX = perfilOmr.burbujaPasoX ?? 0;
    const omrMargenHorizontal = 4.5;
    const omrEtiquetaGap = 4;
    // El panel horizontal conserva el diámetro OMR canónico y concentra la
    // reserva vertical solo para la capacidad extrema (38+ reactivos). El
    // círculo conserva 1.2 pt libres arriba y la etiqueta 1 pt abajo; las
    // burbujas no cambian de tamaño, paso ni centro relativo.
    const omrMargenSuperior = omrEsquemaHorizontal
      ? (perfilCompactoCapacidadAlta ? 1.2 : perfilOmrCompactoDenso ? 4.8 : perfilCompacto35 ? 7 : 7.4)
      : 9;
    // La etiqueta de cada burbuja conserva una zona blanca propia; la reserva
    // se coordina con el desplazamiento real de las letras bajo los círculos.
    // La reserva inferior debe ser mayor que el desplazamiento de la etiqueta:
    // si ambos valores coinciden, la caja tipográfica termina exactamente sobre
    // el borde del panel y el raster puede mostrar la letra tocando la línea.
    // La reserva adicional mantiene la separación visible sin alterar el
    // diámetro, paso ni la posición de las burbujas.
    const omrMargenInferior = omrEsquemaHorizontal
      ? perfilCompactoCapacidadAlta ? 7.8 : 7.6
      : 1.5;
    // Separación positiva, subpunto y visible a 300 DPI, entre paneles OMR
    // consecutivos. El valor evita contactos sin desperdiciar la reserva
    // inferior cuando una continuación empieza debajo de los fiduciales.
    const separacionPanelOmr = perfilCompactoCapacidadAlta ? 0 : omrEsquemaHorizontal ? 0.45 : 1;
    // El perfil compacto coloca las cinco opciones en una fila controlada.
    // Cada círculo mantiene separación física de su vecino y el panel queda
    // aislado del texto para que el ROI sea inequívoco en una fotografía.
    const anchoColRespuesta = omrEnLinea ? 0 : perfilOmr.cajaOmrAncho;
    const fiducialSizeMinimo = perfilOmr.fiducialSize;
    const fiducialMarginMinimo = Math.max(1.2, perfilOmr.fiducialMargin);
    const fiducialQuietZoneMinima = perfilOmr.fiducialQuietZone;
    const separacionBurbujaQuietZoneMinima =
      2 * (fiducialSizeMinimo / 2 + fiducialQuietZoneMinima) + fiducialMarginMinimo;
    const anchoOmrMinimoSeguro =
      (omrTotalLetras - 1) * omrPasoX + 2 * (omrRadio + separacionBurbujaQuietZoneMinima);
    if (!omrEnLinea && (!Number.isFinite(anchoColRespuesta) || anchoColRespuesta < anchoOmrMinimoSeguro)) {
      throw new Error(`Perfil OMR canónico inválido: ancho de caja ${String(anchoColRespuesta)}pt`);
    }
    // Los perfiles con número exterior también deben reservar su anchura
    // durante la composición del texto, antes de comprobar las colisiones.
    const anchoDigitoExterior = Math.max(...'0123456789'.split('').map((digito) => fuenteBold.widthOfTextAtSize(digito, 5)));
    const anchoNumeroExterior = anchoDigitoExterior * String(examen.totalPreguntas).length;
    const gutterRespuesta = omrEnLinea ? 0 : perfilNumeroOmrExterior ? Math.max(6, anchoNumeroExterior + 9) : 6;
    // El panel y su halo blanco deben quedar dentro del borde imprimible.
    // Alinearlo con la reserva derecha del QR recupera espacio para el texto
    // sin apoyarlo en el borde físico: se conservan 4 pt (~1.4 mm) además
    // del margen nominal configurado para la plantilla.
    const margenExtraDerechoPanel = 4;
    const safeRight = ANCHO_CARTA - margen - margenExtraDerechoPanel;
    const xColRespuesta = safeRight - anchoColRespuesta;
    const xDerechaTexto = xColRespuesta - gutterRespuesta;

    if (omrEsquemaHorizontal && omrPasoX <= 0) {
      throw new Error('Perfil OMR denso invalido: falta el paso horizontal de las burbujas');
    }

    const xNumeroPregunta = margen;
    // Compactar únicamente el gutter entre la insignia y el texto. Se
    // conserva una separación física de 2.5 pt para evitar contacto visual,
    // mientras el ancho recuperado queda disponible para el reactivo.
    const anchoInsigniaPregunta = 17;
    const xTextoPregunta = margen + 19.5;
    const obtenerDesplazamientoTextoPorGrapa = (zona?: RectBox) => {
      const inicioCajaPregunta = xTextoPregunta - 2.5;
      const finZonaGrapa = zona ? zona.x + zona.width : Number.NEGATIVE_INFINITY;
      return zona && zona.x <= inicioCajaPregunta && finZonaGrapa > inicioCajaPregunta
        ? finZonaGrapa + 3.5 - xTextoPregunta
        : 0;
    };
    const anchoTextoPregunta = Math.max(60, xDerechaTexto - xTextoPregunta);

    const instruccionesDefault =
      'Lee cada pregunta, compara opciones y elige una. Rellena por completo un círculo con tinta oscura, sin salir del borde. Borra la marca anterior para corregir. Revisa nombre/grupo; no marques QR.';

    const defaultInstitucion = 'Centro Universitario Hidalguense';
    const defaultLema = 'Sapientia est nostra fortis';

    // Si el examen proporciona una cabecera, la identidad institucional es
    // parte de la plantilla canónica por defecto. Solo se omite cuando el
    // llamador lo solicita explícitamente, evitando que una muestra o
    // generación real pierda escuela, motto, materia y docente por olvidar un
    // booleano auxiliar.
    const mostrarMarcaInstitucional = examen.encabezado
      ? examen.encabezado.mostrarMarcaInstitucional !== false
      : false;
    const institucion = mostrarMarcaInstitucional
      ? String(examen.encabezado?.institucion ?? process.env.EXAMEN_INSTITUCION ?? defaultInstitucion).trim()
      : '';
    const lema = mostrarMarcaInstitucional
      ? String(examen.encabezado?.lema ?? process.env.EXAMEN_LEMA ?? defaultLema).trim()
      : '';
    const materia = mostrarMarcaInstitucional ? String(examen.encabezado?.materia ?? '').trim() : '';
    const docente = mostrarMarcaInstitucional ? String(examen.encabezado?.docente ?? '').trim() : '';
    // La plantilla canónica integra título, identidad institucional y metadatos
    // directamente sobre el fondo geométrico; no crea una caja central independiente.
    const tituloCabecera = examen.titulo;
    const mostrarInstrucciones = examen.encabezado?.mostrarInstrucciones !== false;
    const instrucciones = String(examen.encabezado?.instrucciones ?? '').trim() || instruccionesDefault;
    // La cabecera central tiene un ancho finito entre los dos logos y el QR.
    // Estimar las lineas antes de crear las paginas permite hacerla mas alta
    // solo para contenido largo, sin penalizar la densidad de examenes normales.
    const qrHorizontalInsetEstimado = perfilOmr.marcaCuadradoSize + perfilOmr.marcaCuadradoQuietZone + mmAPuntos(QR_STAPLE_CLEARANCE_MM);
    const qrRectXEstimado = ANCHO_CARTA - margen - 4
      - perfilOmr.qrSize - perfilOmr.qrPadding * 2 - qrHorizontalInsetEstimado;
    const separacionQrBordeSuperior = 0;
    // Los logotipos de 64 pt conservan tamaño físico suficiente para impresión
    // y liberan altura útil en la primera página. Si la identidad institucional
    // está desactivada, no reservar sus slots: el título y los campos aprovechan
    // esa banda y tampoco se dibujan los logos por accidente.
    const logoSlotSize = mostrarMarcaInstitucional ? 64 : 0;
    const logoDerechoXEstimado = qrRectXEstimado - 6 - logoSlotSize - 4;
    const xTextoHeaderEstimado = margen + logoSlotSize + 23;
    const anchoHeaderCentralEstimado = Math.max(200, logoDerechoXEstimado - 4 - 5 - xTextoHeaderEstimado);
    const estimarLineasCabecera = (texto: string, font: PDFFont, size: number) =>
      partirEnLineas({ texto, maxWidth: anchoHeaderCentralEstimado, font, size }).length;
    const metaCampos = [
      materia ? `Materia: ${materia}` : '',
      docente ? `Docente: ${docente}` : ''
    ].filter(Boolean);
    const lineasMetaEstimadas = metaCampos.reduce(
      (total, campo) => total + estimarLineasCabecera(campo, fuente, sizeMeta),
      0
    );
    const lineasExtraCabecera = Math.max(
      0,
      estimarLineasCabecera(institucion, fuenteBold, 13.6 * fontScaleCabecera) - 1
    ) + Math.max(
      0,
      estimarLineasCabecera(tituloCabecera, fuenteBold, sizeTitulo) - 1
    ) + Math.max(
      0,
      estimarLineasCabecera(lema, fuenteItalica, 9.2 * fontScaleCabecera) - 1
    ) + Math.max(
      0,
      lineasMetaEstimadas - 1
    );
    // Las indicaciones viven en la banda funcional inferior de la cabecera.
    // Medirlas con el ancho real disponible permite ampliar únicamente las
    // cabeceras excepcionales, evitando tanto el recorte contra el QR como
    // reservar espacio vertical innecesario en exámenes normales.
    const tamIndicacionesEstimado = Math.max(7.5, 6.4 * fontScaleCabecera);
    const xCajaEstimado = margen + 4;
    const xIndicacionesEstimado = xCajaEstimado + 14 + 14;
    const limiteZonaCalificacionEstimado = Math.max(xCajaEstimado + 8, qrRectXEstimado - 6);
    const xDerechaIndicacionesEstimada = Math.min(qrRectXEstimado - 12, limiteZonaCalificacionEstimado - 6);
    const anchoIndicacionesEstimado = Math.max(
      50,
      xDerechaIndicacionesEstimada
        - xIndicacionesEstimado
        - fuenteBold.widthOfTextAtSize('Indicaciones:', tamIndicacionesEstimado)
        - 9
    );
    const lineasIndicacionesEstimadas = mostrarInstrucciones
      ? partirEnLineas({
        texto: instrucciones,
        maxWidth: anchoIndicacionesEstimado,
        font: fuente,
        size: tamIndicacionesEstimado
      }).length
      : 0;
    // Reservar una fila independiente para los ejemplos evita que una
    // indicación larga comparta renglón con la leyenda visual.
    const espacioEjemplosIndicaciones = mostrarInstrucciones ? 10 : 0;
    // La reserva QR incluye la franja inferior para la clave compuesta; el
    // cálculo debe incluirla para que una cabecera compacta no la recorte.
    const altoQrTarjetaEstimado = perfilOmr.qrSize + perfilOmr.qrPadding * 2 + 12;
    // La primera cabecera debe reservar también las dos filas de la zona de
    // calificación bajo el QR. Sin esta reserva, una cabecera corta podía
    // activar el bloque con altura insuficiente y dejar la segunda fila fuera
    // del marco al validar el layout.
    // Incluye el descenso de la regla inferior y su grosor, no solo las
    // alturas tipográficas de las dos etiquetas.
    const sizeCalificacionEstimado = Math.max(6.4, 6.4 * fontScaleCabecera);
    const altoZonaCalificacionEstimado = sizeCalificacionEstimado
      + (perfilCompactoAltaDensidad || perfilCompacto35 ? 7 : 19);
    // Reducir la reserva base recupera espacio para el primer reactivo sin
    // tocar logos, QR ni la geometría OMR. La rama larga conserva holgura
    // adicional y ambas quedan protegidas por las aserciones de colisión.
    const perfilCapacidadCompacta = perfilCompacto35 || perfilCompactoAltaDensidad;
    const baseEncabezadoCompacto = perfilCapacidadCompacta || (lineasExtraCabecera <= 2 && lineasIndicacionesEstimadas <= 2) ? 64 : 70;
    const altoEncabezadoPrimeraMinimo = Math.max(
      // La fila inferior puede ocupar varias líneas; reservar el interlineado
      // efectivo más un colchón evita que la última línea caiga fuera del
      // header cuando la tipografía sube a 7.5 pt o el texto se envuelve.
      baseEncabezadoCompacto + lineasExtraCabecera * (perfilCapacidadCompacta ? 12 : 15) + (
        lineasIndicacionesEstimadas > 0
          ? (lineasIndicacionesEstimadas + 2) * (perfilCapacidadCompacta ? 11 : 12) + espacioEjemplosIndicaciones
          : 0
      ),
      // El QR queda horizontalmente a la izquierda de la quiet zone del
      // fiducial superior derecho; solo conserva 4 pt de margen al borde.
      // La reserva inferior permanece para las dos filas de calificación.
      altoQrTarjetaEstimado + separacionQrBordeSuperior + altoZonaCalificacionEstimado
    );
    const logoIzqSrc = String(examen.layout.logos?.izquierdaPath ?? '').trim()
      || String(examen.encabezado?.logos?.izquierdaPath ?? '').trim()
      || String(process.env.EXAMEN_LOGO_IZQ_PATH ?? '').trim()
      || 'logos/logo_cuh.png';
    const logoDerSrc = String(examen.layout.logos?.derechaPath ?? '').trim()
      || String(examen.encabezado?.logos?.derechaPath ?? '').trim()
      || String(process.env.EXAMEN_LOGO_DER_PATH ?? '').trim()
      || 'logos/logo_sys.png';

    const logoIzquierda = await intentarEmbedImagen(pdfDoc, logoIzqSrc);
    const logoDerecha = await intentarEmbedImagen(pdfDoc, logoDerSrc);
    const logosOmitidos: string[] = [];
    if (!logoIzquierda) logosOmitidos.push('izquierdo');
    if (!logoDerecha) logosOmitidos.push('derecho');

    const preguntasOrdenadas = mapearPreguntasOrdenadas(examen);
    const totalPreguntas = preguntasOrdenadas.length;

    const imagenesPregunta = new Map<string, LogoEmbed>();
    const estadoImagenPregunta = new Map<string, 'ok' | 'error'>();
    let imagenesIntentadas = 0;
    let imagenesRenderizadas = 0;
    let imagenesFallidas = 0;
    for (const pregunta of preguntasOrdenadas) {
      const src = String(pregunta.imagenUrl ?? '').trim();
      if (!src) continue;
      imagenesIntentadas += 1;
      const emb = await intentarEmbedImagen(pdfDoc, src);
      if (emb) {
        imagenesPregunta.set(pregunta.id, emb);
        estadoImagenPregunta.set(pregunta.id, 'ok');
        imagenesRenderizadas += 1;
      } else {
        estadoImagenPregunta.set(pregunta.id, 'error');
        imagenesFallidas += 1;
      }
    }

    const GRID_STEP = this.perfilLayout.gridStepPt;
    // Alinear el inicio de página basta para mantener el layout estable. No
    // se vuelve a cuantizar cada reactivo: el redondeo por bloque acumulaba
    // hasta un paso de retícula por reactivo y expulsaba contenido que sí cabe.
    const snapToGrid = (y: number) => Math.round(y / GRID_STEP) * GRID_STEP;
    const ajustarCursorRender = (y: number) => y;

    const markerSpec: MarkerSpecOmr = {
      family: 'solid_square_4pt_v1',
      sizeMm: Number((perfilOmr.fiducialSize / MM_A_PUNTOS).toFixed(2)),
      quietZoneMm: Number((perfilOmr.fiducialQuietZone / MM_A_PUNTOS).toFixed(2))
    };
    const letrasOmr = Array.from({ length: omrTotalLetras }, (_valor, idx) => String.fromCharCode(65 + idx));
    const etiquetaAnchoMaxOmr = Math.max(...letrasOmr.map((letra) => fuente.widthOfTextAtSize(letra, 6.8)));
    const diametroBurbujaOmr = omrRadio * 2;
    const pasoBurbujaX = 0;
    const blockSpec: BlockSpecOmr = {
      preguntasPorBloque: perfilOmr.preguntasPorBloque ?? 10,
      opcionesPorPregunta: perfilOmr.opcionesPorPregunta ?? 5,
      bubbleDiameterMm: Number((diametroBurbujaOmr / MM_A_PUNTOS).toFixed(2)),
      orientation: omrEsquemaHorizontal ? 'horizontal' : 'vertical',
      bubblePitchXmm: Number((omrPasoX / MM_A_PUNTOS).toFixed(2)),
      bubblePitchYmm: Number((omrPasoY / MM_A_PUNTOS).toFixed(2)),
      labelToBubbleMm: Number((perfilOmr.labelToBubbleMm ?? 5).toFixed(2)),
      bubbleStrokePt: Number((perfilOmr.bubbleStrokePt ?? perfilOmr.burbujaStroke).toFixed(2))
    };
    const engineHints: EngineHintsOmr = {
      preferredEngine: 'cv',
      enableClahe: true,
      adaptiveThreshold: true,
      conservativeDecision: true,
      // El mapa conserva coordenadas PDF, pero el detector debe poder usar QR
      // y fiduciales para rectificar fotografías con perspectiva. Forzar una
      // escala simple degrada precisamente ese caso de uso.
      forceSimpleScale: false,
      // La escala global queda como respaldo explícito si la captura no aporta
      // una geometría confiable; no debe ser la ruta nominal de la plantilla.
      useMapCoordinatesStrict: omrEnLinea
    };

    const paginasMeta: ResultadoGeneracionPdf['paginas'] = [];
    const metricasPaginas: ResultadoGeneracionPdf['metricasPaginas'] = [];
    const paginasOmr: PaginaOmr[] = [];
    const reversoEnBlanco = this.perfilOmr.templateId === 'omr-inline-exam-v1';
    const lineHeightViolations: Array<{ pagina: number; preguntaId: string; lineHeight: number; min: number }> = [];
    let minLineHeightApplied = Number.POSITIVE_INFINITY;

    // Las indicaciones forman parte del encabezado en la plantilla v4; no
    // reservar una caja independiente que consuma una franja completa.
    const indicacionesPendientes = false;
    const maxWidthIndicaciones = Math.max(120, xDerechaTexto - (margen + 10));

    const headerHeightFirst = this.perfilLayout.headerHeightFirst;
    const headerHeightOther = this.perfilLayout.headerHeightOther;

    let indicePregunta = 0;
    let numeroPagina = 1;
    const fragmentosEnunciadoPendientes = new Map<string, { lineas: LineaSegmentos[]; lineasImpresas: number }>();
    const fragmentosOpcionesPendientes = new Map<string, number>();

    // La cantidad configurada es un objetivo editorial, no un limite que
    // pueda provocar reactivos omitidos cuando el contenido exige mas alto.
    // El tope defensivo evita bucles infinitos si un reactivo es imposible de
    // acomodar con la tipografia minima legible.
    const maxPaginasSeguras = examen.layout.enforcePageBudget
      ? paginasObjetivo
      : Math.max(paginasObjetivo, totalPreguntas + 1);
    let zonaEngrapadoFisica: RectBox | undefined;
    while (
      numeroPagina <= maxPaginasSeguras &&
      (indicePregunta < totalPreguntas || (examen.layout.enforcePageBudget && numeroPagina <= paginasObjetivo))
    ) {
      const page = pdfDoc.addPage([ANCHO_CARTA, ALTO_CARTA]);
      const numeroPaginaPdf = pdfDoc.getPageCount();
      // El fondo teñido ocupa toda la hoja para eliminar zonas blancas
      // accidentales; las tarjetas QR y OMR se pintan después en blanco para
      // conservar contraste y robustez de detección.
      page.drawRectangle({
        x: 0,
        y: 0,
        width: ANCHO_CARTA,
        height: ALTO_CARTA,
        color: omrEnLinea ? rgb(1, 1, 1) : colorFondoPagina
      });
      let qrTextoPagina = examen.generarTextoQrPagina(numeroPaginaPdf);

      let preguntasDel = 0;
      let preguntasAl = 0;
      const mapaPagina: PaginaOmr['preguntas'] = [];
      const headerTextBlocks: Array<{
        x: number;
        y: number;
        width: number;
        height: number;
        id: string;
        fontSize?: number;
        opacity?: number;
      }> = [];
      const headerTextBackgroundBoxes: Array<{ x: number; y: number; width: number; height: number; id: string }> = [];
      const continuationTextBlocks: Array<{ x: number; y: number; width: number; height: number; id: string }> = [];
      const headerSlotBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const headerIconBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const headerFieldBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const questionBlockBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const questionTextInkBoxes: Array<RectBox & { id: string }> = [];
      const questionBackgroundBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const questionPromptBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const questionOptionFragmentBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const questionPromptNumberBoxes: Array<{ id: string; numeroPregunta: number; x: number; y: number; width: number; height: number }> = [];
      const questionPromptFragments: Array<{
        idPregunta: string;
        numeroPregunta: number;
        lineasIniciales: number;
        lineasFinales: number;
        paginaDestino: number;
        x: number;
        y: number;
        width: number;
        height: number;
      }> = [];
      const questionOptionFragments: Array<{
        idPregunta: string;
        numeroPregunta: number;
        letras: string[];
        paginaDestino: number;
      }> = [];
      const omrPanelBoxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
      const omrQuestionNumberBoxes: Array<{ id: string; numeroPregunta: number; x: number; y: number; width: number; height: number }> = [];
      const collisionBoxes: Array<{ pagina: number; a: string; b: string }> = [];
    let rectIndicaciones: RectBox | undefined;
    let stapleZone: RectBox | undefined;
    let stapleKeepOutZone: RectBox | undefined;
    let stapleLabelZone: (RectBox & { rotation?: 90 | 270 }) | undefined;

    if (zonaEngrapadoFisica) {
      const margenSeguridadGrapa = mmAPuntos(3);
      stapleKeepOutZone = {
        ...zonaEngrapadoFisica,
        x: numeroPaginaPdf % 2 === 0
          ? ANCHO_CARTA - zonaEngrapadoFisica.x - zonaEngrapadoFisica.width
          : zonaEngrapadoFisica.x
      };
      stapleKeepOutZone = {
        x: Math.max(0, stapleKeepOutZone.x - margenSeguridadGrapa),
        y: Math.max(0, stapleKeepOutZone.y - margenSeguridadGrapa),
        width: Math.min(ANCHO_CARTA, stapleKeepOutZone.x + stapleKeepOutZone.width + margenSeguridadGrapa) -
          Math.max(0, stapleKeepOutZone.x - margenSeguridadGrapa),
        height: Math.min(ALTO_CARTA, stapleKeepOutZone.y + stapleKeepOutZone.height + margenSeguridadGrapa) -
          Math.max(0, stapleKeepOutZone.y - margenSeguridadGrapa)
      };
    }
    const desplazamientoTextoPorGrapa = obtenerDesplazamientoTextoPorGrapa(stapleKeepOutZone);

      const yTop = ALTO_CARTA - margen;
      const yTopContinuacionSeguro = yTop
        - perfilOmr.marcaCuadradoSize
        - perfilOmr.marcaCuadradoQuietZone
        - 6;
      const esPrimera = numeroPagina === 1;
      const altoEncabezado = esPrimera ? Math.max(headerHeightFirst, altoEncabezadoPrimeraMinimo) : headerHeightOther;
      const xCaja = margen + 4;
      const wCaja = ANCHO_CARTA - 2 * margen - 8;
      const yCaja = yTop - altoEncabezado;

      // El cuerpo conserva el fondo cromático y sus adornos, pero una veladura
      // blanca muy ligera reduce la cobertura continua sobre el papel. La
      // cabecera de la primera página queda fuera de esta zona y no cambia.
      const rectCuerpoAhorro: RectBox = {
        x: xCaja + 1,
        y: margen + 1,
        width: Math.max(1, wCaja - 2),
        height: Math.max(1, (esPrimera ? yCaja - 1.2 : yTop - 1.2) - (margen + 1))
      };
      dibujarOrnamentoPunteadoCuerpo(page, rectCuerpoAhorro, colorAcento);

      // El texto se dibuja desde la linea base hacia arriba; dejar solo 8 pt
      // despues del encabezado permite que el primer glifo invada su borde.
      let yFinHeaderPrimera = yCaja - separacionCabeceraContenido;
      if (esPrimera) {
        if (this.perfilLayout.usarRellenosDecorativos) {
          page.drawRectangle({ x: xCaja, y: yCaja, width: wCaja, height: altoEncabezado, color: colorSeccion });
        }
        // Borde base de la cabecera, antes de aplicar sus zonas de identidad.
        page.drawRectangle({
          x: xCaja,
          y: yCaja,
          width: wCaja,
          height: altoEncabezado,
          borderWidth: 0.8,
          borderColor: colorLinea,
          color: this.perfilLayout.usarRellenosDecorativos ? colorAcentoSuave : rgb(1, 1, 1)
        });

        dibujarPatronPunteadoEncabezado(
          page,
          { x: xCaja + 1, y: yCaja + 1, width: wCaja - 2, height: altoEncabezado - 2 },
          colorAcento,
          colorNeonMagenta
        );

        // Una regla superior aporta identidad sin atravesar la tipografia. La
        // banda anterior ocupaba las mismas coordenadas que institucion y
        // titulo, por lo que los glifos quedaban cortados visualmente.
        if (this.perfilLayout.usarRellenosDecorativos) {
          page.drawRectangle({
            x: xCaja + 1,
            y: yTop - 7,
            width: wCaja - 2,
            height: 3.5,
            color: colorPrimario
          });
          page.drawRectangle({
            x: xCaja + 1,
            y: yTop - 7,
            width: wCaja - 2,
            height: 1.1,
            color: colorAcento
          });
        }

        // Banda inferior: concentra los campos que la persona debe llenar y
        // conserva el mismo fondo cromático de toda la cabecera. El blanco
        // semitransparente anterior ocultaba el patrón y dejaba una isla
        // blanca visible debajo de las indicaciones.
        dibujarLineaPunteada(
          page,
          { x: xCaja + 2, y: yCaja + 8 },
          { x: xCaja + 2, y: yCaja + 48 },
          colorAcento,
          0.65,
          0.55
        );
        // Acento interior: separa visualmente la identidad institucional del
        // contenido sin reducir el area util del encabezado.
        if (this.perfilLayout.usarRellenosDecorativos) {
          page.drawRectangle({
            x: xCaja + 5,
            y: yCaja + 8,
            width: 3.5,
            height: Math.max(24, altoEncabezado - 16),
            color: colorAcento
          });
        }

        page.drawLine({
          start: { x: xCaja, y: yTop - 6 },
          end: { x: xCaja + wCaja, y: yTop - 6 },
          color: colorLinea,
          thickness: 0.95
        });
      }

      // El marco decorativo debe quedar debajo de los fiduciales. Dibujarlo
      // despues podia atravesar su quiet zone y convertir el borde en una
      // falsa prolongacion del cuadrado durante la rectificacion CV.
      const cajasGrecasBorde = dibujarBordePagina(page, margen, colorLinea, colorAcento, colorNeonCian, colorNeonMagenta, colorNeonAmbar);
      agregarMarcasRegistro(page, margen, perfilOmr);
      let qrInfo = await agregarQr(
        pdfDoc,
        page,
        qrTextoPagina,
        margen,
        perfilOmr,
        false
      );
      const { x: xQr, y: yQr, padding: qrPadding, qrSize, cardX, cardY, cardW, cardH } = qrInfo;
      let usarZonaCalificacion = false;
      // La zona de calificación debe quedar debajo del QR y a la derecha de
      // la línea de grupo; iniciar solo 6 pt antes de la tarjeta evita que su
      // etiqueta se confunda con el renglón manuscrito.
      const xLimiteZonaCalificacion = Math.max(xCaja + 8, cardX - 6);
      // La sección compacta requiere solo dos filas bajo el QR. El umbral
      // reducido conserva ese bloque aun cuando la cabecera se comprime.
      const filaUnicaZonaCalificacion = perfilCompactoAltaDensidad || perfilCompacto35;
      const altoCajaCalificacionCompacta = sizeCalificacionEstimado + (filaUnicaZonaCalificacion ? 6 : 12);
      const alturaMinimaZonaCalificacion = filaUnicaZonaCalificacion
        ? altoCajaCalificacionCompacta + 1
        : altoZonaCalificacionEstimado;
      if (esPrimera && cardY - yCaja - 2 >= alturaMinimaZonaCalificacion) {
        // El espacio libre bajo la tarjeta QR se convierte en zona de
        // calificación. Cubrir el patrón complejo anterior evita que el
        // mandala se confunda con texto; encima solo se dibuja una retícula
        // de puntos tenue. La tarjeta y su quiet zone siguen blancas.
        const xZonaCalificacionInicio = Math.max(xCaja + 1, xLimiteZonaCalificacion);
        const zonaCalificacion: RectBox = {
          x: xZonaCalificacionInicio,
          y: filaUnicaZonaCalificacion
            ? cardY - altoCajaCalificacionCompacta - 1
            : yCaja + 1,
          width: Math.max(1, xCaja + wCaja - 1 - xZonaCalificacionInicio),
          height: filaUnicaZonaCalificacion
            ? altoCajaCalificacionCompacta
            : cardY - yCaja - 2
        };
        usarZonaCalificacion = true;
        page.drawRectangle({
          ...zonaCalificacion,
          color: rgb(1, 1, 1),
          borderWidth: 0.65,
          borderColor: colorLinea
        });
        dibujarPatronBloqueCaptura(page, zonaCalificacion, colorAcento, []);
      }
      const rectHeader: RectBox = { x: xCaja, y: yCaja, width: wCaja, height: altoEncabezado };
      const rectQr: RectBox = {
        x: cardX,
        y: cardY,
        width: cardW,
        height: cardH
      };
      assertRectDentroPagina(rectHeader, 'encabezado');
      assertRectDentroPagina(rectQr, 'qr');
      if (esPrimera) {
        assertRectContenida(rectQr, rectHeader, 'reserva QR de primera pagina');
      }

      const marcasPagina: PaginaOmr['marcasPagina'] = {
        tipo: perfilOmr.marcasEsquina,
        size: perfilOmr.marcaCuadradoSize,
        quietZone: perfilOmr.marcaCuadradoQuietZone,
        orientacion: perfilOmr.fiducialOrientacion,
        // La coordenada persistida es el vértice exterior del marcador. Tanto
        // las líneas como los cuadrados abren hacia el interior de la hoja.
        tl: { x: margen, y: ALTO_CARTA - margen },
        tr: { x: ANCHO_CARTA - margen, y: ALTO_CARTA - margen },
        bl: { x: margen, y: margen },
        br: { x: ANCHO_CARTA - margen, y: margen }
      };

      const folioQr = examen.folioNormalizado;

      // No se dibuja una caja de separación en páginas de continuación. La
      // identificación ya está en el QR/folio y eliminar la banda superior
      // recupera espacio útil sin alterar la reserva física del QR.
      const limiteContenidoContinuacion = Number.POSITIVE_INFINITY;

      const margenSeguridadFiducial = mmAPuntos(2);
      const quietZonesFiduciales: RectBox[] = (['tl', 'tr', 'bl', 'br'] as const).map((esquina) => {
        const marca = marcasPagina[esquina];
        const izquierda = esquina.endsWith('l');
        const superior = esquina.startsWith('t');
        const extension = perfilOmr.marcaCuadradoQuietZone + margenSeguridadFiducial;
        return {
          x: (izquierda ? marca.x : marca.x - perfilOmr.marcaCuadradoSize) - extension,
          y: (superior ? marca.y - perfilOmr.marcaCuadradoSize : marca.y) - extension,
          width: perfilOmr.marcaCuadradoSize + extension * 2,
          height: perfilOmr.marcaCuadradoSize + extension * 2
        };
      });
      if (stapleKeepOutZone) {
        // Las continuaciones ya expanden esta reserva 3 mm al espejarla.
        // La primera página conserva la zona física y necesita esa expansión
        // aquí para que todas las caras se comparen con el mismo criterio.
        const margenSeguridadGrapa = numeroPaginaPdf === 1 ? mmAPuntos(3) : 0;
        const zonaGrapaExpandida: RectBox = {
          x: stapleKeepOutZone.x - margenSeguridadGrapa,
          y: stapleKeepOutZone.y - margenSeguridadGrapa,
          width: stapleKeepOutZone.width + margenSeguridadGrapa * 2,
          height: stapleKeepOutZone.height + margenSeguridadGrapa * 2
        };
        const fiducialesInvadidos = quietZonesFiduciales
          .map((quietZone, indice) => rectInterseca(zonaGrapaExpandida, quietZone) ? indice + 1 : null)
          .filter((indice): indice is number => indice !== null);
        if (fiducialesInvadidos.length > 0) {
          const diagnostico = fiducialesInvadidos.map((indice) => {
            const quietZone = quietZonesFiduciales[indice - 1]!;
            return `${indice}:grapa(${zonaGrapaExpandida.x.toFixed(1)},${zonaGrapaExpandida.y.toFixed(1)},${zonaGrapaExpandida.width.toFixed(1)},${zonaGrapaExpandida.height.toFixed(1)})/quiet(${quietZone.x.toFixed(1)},${quietZone.y.toFixed(1)},${quietZone.width.toFixed(1)},${quietZone.height.toFixed(1)})`;
          });
          throw new Error(`Layout invalido: reserva de engrapado invade quiet zones de fiduciales ${diagnostico.join('; ')} en la pagina ${numeroPagina}`);
        }
      }

      if (esPrimera) {
        const headerLeft = xCaja + 8;
        const logoSlotLeftX = headerLeft + 2;
        // Logotipos ligeramente mayores, manteniendo una reserva explícita
        // para que nunca invadan el texto central ni el QR.
        const logoSlotWidth = logoSlotSize;
        const logoSlotHeight = logoSlotSize;
        const xTextoHeader = logoSlotLeftX + logoSlotWidth + 4;
        const qrSlotLeft = rectQr.x - 6;
        const logoDerechoSlotWidth = logoSlotWidth;
        const logoDerechoSlotX = qrSlotLeft - logoDerechoSlotWidth - 4;
        const xMaxEnc = logoDerechoSlotX - 4;
        // El ancho tipografico no debe consumir todo el slot central: un
        // encabezado largo necesita aire antes del logo derecho y antes del
        // borde del panel. El inset tambien evita que el rasterizador haga
        // parecer que el ultimo glifo invade la reserva vecina.
        const headerTextInset = 5;
        const xTextoHeaderInner = xTextoHeader + headerTextInset;
        const xMaxHeaderInner = xMaxEnc - headerTextInset;
        // Los datos que debe llenar la persona ocupan una banda propia y
        // continua. Antes estaban confinados al panel central y dejaban una
        // franja vacía bajo el logo izquierdo; además, una etiqueta larga
        // podía quedar recortada al calcular la línea desde xTextoHeader.
        const xDatosLeft = xCaja + 14;
        const xDatosRight = rectQr.x - 12;
        const maxWidthEnc = Math.max(200, xMaxHeaderInner - xTextoHeaderInner);
        const xCentroHeader = xTextoHeaderInner + maxWidthEnc / 2;
        const innerTop = yTop - PLANTILLA_PX.headerPadTop;
        const innerBottom = yCaja + PLANTILLA_PX.headerPadBottom;
        const xTextoCentrado = (texto: string, font: PDFFont, size: number) => {
          const ancho = font.widthOfTextAtSize(texto, size);
          const xObjetivo = xCentroHeader - ancho / 2;
          return Math.max(xTextoHeaderInner, Math.min(xMaxHeaderInner - ancho, xObjetivo));
        };

        const ajustarLineas = (texto: string, font: PDFFont, size: number) =>
          partirEnLineas({ texto, maxWidth: maxWidthEnc, font, size });

        let escala = 1;
        let yNombre: number;
        let yGrupo: number;
        let metaLineas: string[];
        let instiLineas: string[];
        let titLineas: string[];
        let lemLineas: string[];
        let sizeInst: number;
        let sizeTit: number;
        let sizeLem: number;
        let sizeMetaEsc: number;
        let sizeCampo: number;
        let metaLineGap: number;
        let yInsti: number;
        let yTitulo: number;
        let yLema: number;
        let yMeta: number;
        let yMetaUltima: number;

        let iteracionesAjuste = 0;
        do {
          sizeInst = 13.6 * fontScaleCabecera * escala;
          sizeTit = sizeTitulo * escala;
          sizeLem = 9.2 * fontScaleCabecera * escala;
          sizeMetaEsc = sizeMeta * escala;
          sizeCampo = 9.8 * fontScaleCabecera * escala;
          metaLineGap = Math.max(PLANTILLA_PX.metaLine * escala, sizeMetaEsc + 1.2);
          instiLineas = ajustarLineas(institucion, fuenteBold, sizeInst);
          titLineas = ajustarLineas(examen.titulo, fuenteBold, sizeTit);
          lemLineas = lema ? ajustarLineas(lema, fuenteItalica, sizeLem) : [];

          const lineGapInst = sizeInst + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT;
          const lineGapTit = sizeTit + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT;
          const lineGapLem = sizeLem + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT;
          yInsti = innerTop - sizeInst;
          const yInstUltima = yInsti - Math.max(0, instiLineas.length - 1) * lineGapInst;
          yTitulo = yInstUltima - (sizeTit + 1 + PLANTILLA_PX.titleGap * escala);
          const yTituloUltima = yTitulo - Math.max(0, titLineas.length - 1) * lineGapTit;
          yLema = lemLineas.length > 0
            ? yTituloUltima - (sizeLem + 1 + PLANTILLA_PX.lemaGap * escala)
            : yTituloUltima - 2;
          const yLemaUltima = yLema - Math.max(0, lemLineas.length - 1) * lineGapLem;
          yMeta = yLemaUltima - (sizeMetaEsc + 1 + PLANTILLA_PX.metaGapTop * escala);
          // Cada campo conserva su etiqueta y ocupa su propia linea. Unirlos
          // en un solo parrafo hacia que el nombre del docente quedara
          // centrado como si fuera una continuacion de la materia.
          metaLineas = metaCampos.flatMap((campo) => partirEnLineas({
            texto: campo,
            maxWidth: maxWidthEnc,
            font: fuente,
            size: sizeMetaEsc
          }));
          const yMetaUlt = yMeta - (Math.max(1, metaLineas.length) - 1) * metaLineGap;
          yMetaUltima = yMetaUlt;
          const yNombreCalculado = yMetaUlt - (sizeCampo + 1 + PLANTILLA_PX.camposGapTop * escala);
           // Los campos de captura comparten una sola línea: el grupo conserva
           // una reserva corta para cuatro letras manuscritas y el resto queda
           // disponible para el nombre del alumno.
          // `yMetaUlt` ya es la línea base del último metadato. La versión
          // anterior volvía a descontar la altura del campo más adelante y
          // empujaba nombre/grupo hacia abajo, creando una franja vacía.
          const yLimiteSuperiorCampos = yMetaUlt - 0.5;
          // En la cabecera institucional las indicaciones ya tienen una
          // banda propia debajo de los campos. No desplazar nombre/grupo
          // hacia el borde inferior al aumentar el texto: la altura extra de
          // la cabecera debe absorber las líneas adicionales. La reserva se
          // conserva para la variante sin identidad institucional, donde la
          // banda de indicaciones comparte el panel funcional.
          const reservaIndicacionesCampos = mostrarMarcaInstitucional
            ? 0
            : Math.max(0, lineasIndicacionesEstimadas - 1)
              * (Math.max(7.5, 6.1 * fontScaleCabecera) + 1.2);
          yNombre = Math.min(
            yNombreCalculado,
            yLimiteSuperiorCampos - sizeCampo - 1 - reservaIndicacionesCampos
          );
           yGrupo = yNombre;

           if (yGrupo >= innerBottom + 1) {
             break;
           }
           escala = Math.max(0.78, escala - 0.06);
           iteracionesAjuste += 1;
         } while (iteracionesAjuste < 8);

         // Anclar la fila de captura a la banda inferior de la cabecera deja
         // libre la zona institucional superior. La reserva usa el número
         // estimado de líneas de indicaciones.
         const lineGapIndicacionesEstimado = Math.max(7.5, 6.4 * fontScaleCabecera) + 1.2;
         // La fila de instrucciones necesita una separación completa aun
         // cuando no se dibuja la identidad institucional.
         // La fila de captura baja dentro de la franja libre: así conserva
         // aire respecto de los logotipos y aprovecha el espacio antes de las
         // indicaciones sin invadir su primera línea ni sus ejemplos.
         const separacionDatosIndicaciones = 22;
         const yCamposInferior = yCaja
           + 1
           + Math.max(0, lineasIndicacionesEstimadas - 1) * lineGapIndicacionesEstimado
           + espacioEjemplosIndicaciones
           + separacionDatosIndicaciones;
         yNombre = Math.min(yNombre, yCamposInferior);
         yGrupo = yNombre;

         // En perfiles con tipografía ampliada puede no existir separación
         // vertical suficiente entre la fila de captura y la zona bajo el QR.
         // En ese caso se usa el respaldo de una sola fila para no superponer
         // la etiqueta de calificación con la línea de grupo.
         // Separar la regla inferior del panel central del ultimo metadato evita
        // que el texto de Docente parezca atravesado al rasterizar a 300 DPI.
        const panelCentralBottom = mostrarMarcaInstitucional ? yMetaUltima - 10 : yCaja + 50;
        const logoY = innerTop - logoSlotHeight - 2;
        // La identidad institucional se compone directamente sobre el fondo
        // geométrico. No dibujar una caja central independiente evita que el
        // encabezado vuelva a parecer fragmentado o genere bordes falsos.
        // La fila de indicaciones ocupa una línea propia debajo de los campos
        // de captura institucionales. Extender la banda unos puntos evita
        // que el texto quede partido entre fondo y margen inferior.
        const fieldBandBottom = yGrupo - (mostrarMarcaInstitucional ? 17 : 6);
        const fieldBandTopBase = Math.min(panelCentralBottom - 1, logoY - 7);
        const etiquetaNombre = 'Nombre del alumno:';
        const etiquetaGrupo = 'Grupo:';
        const nombreAlumno = String(examen.encabezado?.alumno?.nombre ?? '').trim();
        const tokensNombreAlumno = nombreAlumno.split(/\s+/).filter(Boolean);
        const primerNombreAlumno = String(examen.encabezado?.alumno?.primerNombre ?? tokensNombreAlumno[0] ?? '').trim();
        const primerApellidoAlumno = String(
          examen.encabezado?.alumno?.primerApellido ?? (tokensNombreAlumno.length === 2 ? tokensNombreAlumno[1] : '')
        ).trim();
        const inicialesAlumno = String(examen.encabezado?.alumno?.iniciales ?? '').trim();
        const inicialesRestantesAlumno = inicialesAlumno.slice(1);
        const inicialSegundoNombre = String(examen.encabezado?.alumno?.inicialSegundoNombre ?? '').trim();
        const inicialSegundoApellido = String(examen.encabezado?.alumno?.inicialSegundoApellido ?? '').trim();
        const identidadAlumno = primerApellidoAlumno
          ? [primerNombreAlumno, inicialSegundoNombre, primerApellidoAlumno, inicialSegundoApellido]
              .filter(Boolean)
              .join('_')
          : [primerNombreAlumno, inicialesRestantesAlumno].filter(Boolean).join('_');
        const anchoEtiquetaNombre = fuenteBold.widthOfTextAtSize(etiquetaNombre, sizeCampo);
        const anchoEtiquetaGrupo = fuenteBold.widthOfTextAtSize(etiquetaGrupo, sizeCampo);
        const iconoCapturaX = xDatosLeft;
         const xEtiquetasCaptura = xDatosLeft + 14;
         const xLineaNombre = xEtiquetasCaptura + anchoEtiquetaNombre + 8;
         const anchoCampoGrupo = 42;
         const xLineaGrupoFin = xDatosRight;
         const xLineaGrupo = xLineaGrupoFin - anchoCampoGrupo;
         const xEtiquetasGrupo = xLineaGrupo - anchoEtiquetaGrupo - 8;
         const xIconoGrupo = xEtiquetasGrupo - 14;
         const xAuxiliarFallback = xLineaNombre + 48;
         // En la variante sin espacio bajo el QR, la información auxiliar
         // comparte la fila como respaldo; se acorta solo la línea manuscrita
         // del nombre para que todos los campos permanezcan dentro del marco.
         const xLineaNombreFin = usarZonaCalificacion
           ? xIconoGrupo - 8
           : Math.min(xIconoGrupo - 8, xAuxiliarFallback - 8);
         if (xLineaNombreFin <= xLineaNombre + 30) {
           throw new Error('Layout invalido: no queda espacio suficiente para el nombre y el grupo en una sola linea');
         }
        if (fieldBandTopBase > fieldBandBottom) {
          // No usar un relleno continuo: la textura punteada conserva la
          // estética de la cabecera y reduce tinta en la zona manuscrita.
          const rectPatronCaptura: RectBox = {
            x: xDatosLeft - 6,
            y: fieldBandBottom,
            width: Math.max(120, xDatosRight - xDatosLeft + 12),
            height: fieldBandTopBase - fieldBandBottom
          };
          const exclusionesPatronCaptura: RectBox[] = [
            // Las etiquetas pueden convivir con una textura tenue; las
            // líneas de escritura no. Así el bloque completo deja de verse
            // plano sin sacrificar la zona donde se escribe a mano.
            {
              x: xLineaNombre - 2,
              y: yNombre + PLANTILLA_PX.campoLineOffsetY - 2.6,
              width: xLineaNombreFin - xLineaNombre + 4,
              height: 4.4
            },
            {
              x: xLineaGrupo - 2,
              y: yGrupo + PLANTILLA_PX.campoLineOffsetY - 2.6,
              width: xLineaGrupoFin - xLineaGrupo + 4,
              height: 4.4
            },
          ];
          dibujarPatronBloqueCaptura(page, rectPatronCaptura, colorAcento, exclusionesPatronCaptura);
        }

        // La cabecera ahora es clara; mantener la institucion en blanco aqui
        // la hacia practicamente invisible al eliminar la banda oscura.
        const colorInstitucion = colorAcento;
        const dibujarTextoCabeceraLimpio = (
          texto: string,
          opciones: NonNullable<Parameters<typeof page.drawText>[1]>,
          id = `texto-${headerTextBackgroundBoxes.length + 1}`
        ) => {
          const x = opciones.x ?? 0;
          const y = opciones.y ?? 0;
          const size = opciones.size ?? 8;
          const font = opciones.font ?? fuente;
          const ancho = font.widthOfTextAtSize(texto, size);
          // El calado sigue la caja tipográfica y el interlineado deja una
          // separación visible; la caja anterior invadía el renglón vecino.
          const fondoTexto = {
            x: x - 0.5,
            y: y - 0.7,
            width: ancho + 1,
            height: size + 1,
            id
          };
          headerTextBackgroundBoxes.push(fondoTexto);
          page.drawRectangle({
            x: fondoTexto.x,
            y: fondoTexto.y,
            width: fondoTexto.width,
            height: fondoTexto.height,
            color: colorAcentoSuave
          });
          page.drawText(texto, opciones);
        };
        const dibujarLineasCabecera = (
          lineas: string[],
          yInicial: number,
          lineGap: number,
          font: PDFFont,
          size: number,
          color: PdfColor,
          id: string,
          negrita = false,
          cursiva = false
        ) => {
          lineas.forEach((linea, indice) => {
            const yLinea = yInicial - indice * lineGap;
            const xLinea = xTextoCentrado(linea, font, size);
            const inclinacion = cursiva ? { ySkew: degrees(10) } : {};
            if (id === 'titulo') {
              const anchoLinea = font.widthOfTextAtSize(linea, size);
              const centroY = yLinea + size * 0.38;
              const dibujarCorte = (x: number, colorCorte: PdfColor) => page.drawLine({
                start: { x, y: centroY - size * 0.28 },
                end: { x: x + 3.2, y: centroY + size * 0.28 },
                color: colorCorte,
                thickness: 1.1,
                opacity: 0.95,
                lineCap: LineCapStyle.Round
              });
              // El título conserva Ecofont; las barras laterales aportan
              // jerarquía editorial sin sustituir la tipografía del documento.
              if (xLinea - (xCaja + 12) >= 10) {
                dibujarCorte(xLinea - 11, colorNeonCian);
                dibujarCorte(xLinea - 6, colorNeonMagenta);
              }
              if (xCaja + wCaja - 12 - (xLinea + anchoLinea) >= 10) {
                dibujarCorte(xLinea + anchoLinea + 3, colorNeonMagenta);
                dibujarCorte(xLinea + anchoLinea + 8, colorNeonCian);
              }
            }
            dibujarTextoCabeceraLimpio(linea, { x: xLinea, y: yLinea, size, font, color, ...inclinacion });
            if (negrita) {
              // Ecofont solo dispone de regular; el segundo trazo desplazado
              // aporta peso visual sin introducir otra familia tipográfica.
              dibujarTextoCabeceraLimpio(linea, { x: xLinea + 0.22, y: yLinea, size, font, color, ...inclinacion });
            }
            headerTextBlocks.push({
              id: `${id}-${indice + 1}`,
              x: xLinea,
              y: yLinea,
              width: font.widthOfTextAtSize(linea, size),
              height: size + 1
            });
          });
        };

        if (mostrarMarcaInstitucional) {
          dibujarLineasCabecera(instiLineas, yInsti, sizeInst + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT, fuenteBold, sizeInst, colorInstitucion, 'institucion', true);
          dibujarLineasCabecera(lemLineas, yLema, sizeLem + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT, fuenteItalica, sizeLem, colorPrimario, 'lema', false, true);
        }

        // El título sí es funcional para identificar el examen, pero no
        // reintroduce la identidad institucional retirada de la plantilla.
        dibujarLineasCabecera(titLineas, yTitulo, sizeTit + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT, fuenteBold, sizeTit, colorPrimario, 'titulo', true);

        if (mostrarMarcaInstitucional) metaLineas.forEach((linea, indice) => {
          if (!linea) return;
          const yLinea = yMeta - indice * metaLineGap;
          const esMateria = linea.startsWith('Materia:');
          const fuenteMeta = esMateria ? fuenteBold : fuente;
          const xMeta = xTextoCentrado(linea, fuenteMeta, sizeMetaEsc);
          dibujarTextoCabeceraLimpio(linea, {
            x: xMeta,
            y: yLinea,
            size: sizeMetaEsc,
            font: fuenteMeta,
            color: colorGris
          });
          if (esMateria) {
            // Ecofont solo se embebe en regular; este segundo trazo compacto
            // aplica negrita visual sin cambiar de familia tipográfica.
            dibujarTextoCabeceraLimpio(linea, {
              x: xMeta + 0.22,
              y: yLinea,
              size: sizeMetaEsc,
              font: fuenteMeta,
              color: colorGris
            });
          }
            headerTextBlocks.push({
              id: linea.startsWith('Docente:') ? 'meta-docente' : `meta-${indice + 1}`,
              x: xMeta,
            y: yLinea,
            width: fuenteMeta.widthOfTextAtSize(linea, sizeMetaEsc),
            height: sizeMetaEsc + 1
          });
        });

        headerIconBoxes.push({ id: 'icono-alumno', ...dibujarIconoPersona(page, iconoCapturaX, yNombre + 0.4, colorIconoAlumno) });
        dibujarTextoCabeceraLimpio(etiquetaNombre, { x: xEtiquetasCaptura, y: yNombre, size: sizeCampo, font: fuenteBold, color: colorAcento });
        headerTextBlocks.push({
          id: 'nombre-etiqueta',
          x: xEtiquetasCaptura,
          y: yNombre,
          width: fuenteBold.widthOfTextAtSize(etiquetaNombre, sizeCampo),
          height: sizeCampo + 1
        });
        page.drawLine({
          start: { x: xLineaNombre, y: yNombre + PLANTILLA_PX.campoLineOffsetY },
          end: { x: xLineaNombreFin, y: yNombre + PLANTILLA_PX.campoLineOffsetY },
          color: colorLinea,
          thickness: 0.8
        });
        headerFieldBoxes.push({
          id: 'nombre-linea',
          x: xLineaNombre,
          y: yNombre + PLANTILLA_PX.campoLineOffsetY - 0.4,
          width: Math.max(0, xLineaNombreFin - xLineaNombre),
          height: 0.8
        });

        if (identidadAlumno) {
          const sizeIdentidadPreferido = Math.max(4.6, 5.2 * fontScaleCabecera * escala);
          const xIdentidad = xEtiquetasCaptura;
          const anchoDisponibleIdentidad = Math.max(0, xIconoGrupo - xIdentidad - 1.5);
          const anchoNaturalIdentidad = fuenteItalica.widthOfTextAtSize(identidadAlumno, 1);
          const sizeIdentidad = Math.min(
            sizeIdentidadPreferido,
            anchoNaturalIdentidad > 0 ? anchoDisponibleIdentidad / anchoNaturalIdentidad : sizeIdentidadPreferido
          );
          const anchoIdentidad = fuenteItalica.widthOfTextAtSize(identidadAlumno, sizeIdentidad);
          // Identidad pequena y semitransparente, alineada con la etiqueta
          // izquierda del campo para no quedar perdida al extremo del renglon.
          const yIdentidad = yNombre + sizeCampo + 2.6;
          const bordeSuperiorEtiquetaNombre = yNombre + sizeCampo + 1;
          if (
            sizeIdentidad < 4.5
            || xIdentidad < xDatosLeft
            || xIdentidad + anchoIdentidad > xIconoGrupo - 1.5
            || yIdentidad - bordeSuperiorEtiquetaNombre < 1.5
          ) {
            throw new Error('Layout invalido: no hay espacio suficiente para la identidad del alumno junto a su campo');
          }
          page.drawText(identidadAlumno, {
            x: xIdentidad,
            y: yIdentidad,
            size: sizeIdentidad,
            font: fuenteItalica,
            color: colorAcento,
            opacity: 0.68
          });
          headerTextBlocks.push({
            id: 'alumno-identidad',
            x: xIdentidad,
            y: yIdentidad,
            width: anchoIdentidad,
            height: sizeIdentidad + 1,
            fontSize: sizeIdentidad,
            opacity: 0.68
          });
        }

         headerIconBoxes.push({ id: 'icono-grupo', ...dibujarIconoGrupo(page, xIconoGrupo, yGrupo + 0.4, colorIconoGrupo) });
         dibujarTextoCabeceraLimpio(etiquetaGrupo, { x: xEtiquetasGrupo, y: yGrupo, size: sizeCampo, font: fuenteBold, color: colorAcento });
         headerTextBlocks.push({
           id: 'grupo-etiqueta',
           x: xEtiquetasGrupo,
           y: yGrupo,
           width: fuenteBold.widthOfTextAtSize(etiquetaGrupo, sizeCampo),
           height: sizeCampo + 1
        });
        page.drawLine({
          start: { x: xLineaGrupo, y: yGrupo + PLANTILLA_PX.campoLineOffsetY },
          end: { x: xLineaGrupoFin, y: yGrupo + PLANTILLA_PX.campoLineOffsetY },
          color: colorLinea,
          thickness: 0.8
        });
        headerFieldBoxes.push({
          id: 'grupo-linea',
          x: xLineaGrupo,
          y: yGrupo + PLANTILLA_PX.campoLineOffsetY - 0.4,
          width: Math.max(0, xLineaGrupoFin - xLineaGrupo),
          height: 0.8
        });

        if (mostrarMarcaInstitucional && docente) {
          const indiceDocente = metaLineas.findIndex((linea) => linea.startsWith('Docente:'));
          if (indiceDocente >= 0) {
            const lineaDocente = metaLineas[indiceDocente] ?? '';
            const xDocente = xTextoCentrado(lineaDocente, fuente, sizeMetaEsc);
            headerIconBoxes.push({
              id: 'icono-docente',
              ...dibujarIconoDocente(page, xDocente - 16, yMeta - indiceDocente * metaLineGap + 0.1, colorIconoDocente)
            });
          }
        }
        if (esPrimera && docente && !headerTextBlocks.some((bloque) => bloque.id === 'meta-docente')) {
          throw new Error('Layout invalido: el nombre del docente no aparece en la cabecera');
        }

        // La zona bajo el QR concentra el conteo de reactivos y la
        // calificación. Mantenerlos aquí elimina una fila saturada a la
        // izquierda y aprovecha un espacio que antes solo tenía decoración.
        if (usarZonaCalificacion) {
        const sizeCampoAux = Math.max(6.4, 6.4 * fontScaleCabecera);
        const xZonaCalificacion = xLimiteZonaCalificacion;
        const xZonaCalificacionFin = xCaja + wCaja - 8;
        // Dos filas compactas conservan ambos campos bajo el QR y recuperan
        // el espacio horizontal que antes se desperdiciaba dentro de su tarjeta.
        // Anclar las dos filas a la base de la cabecera deja libre la franja
        // superior para nombre y grupo. El marco conserva toda la reserva
        // vertical bajo el QR, pero el contenido ya no queda flotando cerca
        // de su borde superior.
        const yCalificacionZona = filaUnicaZonaCalificacion
          ? cardY - sizeCampoAux - 3
          : yCaja + 3.3;
        const yReactivosZonaCalificacion = yCalificacionZona + (perfilCompacto35 ? 10 : 15.5);
        const etiquetaReactivos = 'Reactivos:';
        const textoConteoReactivos = `/ ${examen.totalPreguntas}`;
        const anchoEtiquetaReactivos = fuenteBold.widthOfTextAtSize(etiquetaReactivos, sizeCampoAux);
        const xLineaReactivos = xZonaCalificacion + anchoEtiquetaReactivos + 3;
        const anchoConteoReactivos = fuente.widthOfTextAtSize(textoConteoReactivos, sizeCampoAux);
        const xConteoReactivos = Math.min(
          xZonaCalificacionFin - anchoConteoReactivos,
          xLineaReactivos + (filaUnicaZonaCalificacion ? 13 : 23)
        );
        const xLineaReactivosFin = xConteoReactivos - 3;
        const etiquetaCalificacion = filaUnicaZonaCalificacion ? 'Calif. (0-5):' : 'Calificación (0-5):';
        const anchoEtiquetaCalificacion = fuenteBold.widthOfTextAtSize(etiquetaCalificacion, sizeCampoAux);
        // La regla continúa a la derecha de la etiqueta, como un campo de
        // captura convencional; antes quedaba debajo del texto y parecía
        // tacharlo al rasterizar la cabecera.
        const xEtiquetaCalificacion = Math.max(
          filaUnicaZonaCalificacion
            ? xConteoReactivos + anchoConteoReactivos + 6
            : xZonaCalificacion,
          xIconoGrupo + 14
        );
        const xLineaCalificacion = xEtiquetaCalificacion + anchoEtiquetaCalificacion + 3;
        const xLineaCalificacionFin = xZonaCalificacionFin;
        if (
          xLineaReactivosFin - xLineaReactivos < (filaUnicaZonaCalificacion ? 10 : 1)
          || xConteoReactivos + anchoConteoReactivos > xZonaCalificacionFin
          || xLineaCalificacionFin - xLineaCalificacion < (filaUnicaZonaCalificacion ? 15 : 1)
        ) {
          throw new Error('Layout invalido: la zona de calificacion no tiene espacio suficiente');
        }
        dibujarTextoCabeceraLimpio(etiquetaReactivos, {
          x: xZonaCalificacion,
          y: filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion,
          size: sizeCampoAux,
          font: fuenteBold,
          color: colorPrimario
        }, 'reactivos-etiqueta');
        headerTextBlocks.push({
          id: 'reactivos-etiqueta',
          x: xZonaCalificacion,
          y: filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion,
          width: anchoEtiquetaReactivos,
          height: sizeCampoAux + 1
        });
        page.drawLine({
          start: { x: xLineaReactivos, y: (filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion) - 1.4 },
          end: { x: xLineaReactivosFin, y: (filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion) - 1.4 },
          color: colorLinea,
          thickness: 0.8
        });
        headerFieldBoxes.push({
          id: 'reactivos-linea',
          x: xLineaReactivos,
          y: (filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion) - 1.8,
          width: Math.max(0, xLineaReactivosFin - xLineaReactivos),
          height: 0.8
        });
        dibujarTextoCabeceraLimpio(textoConteoReactivos, {
          x: xConteoReactivos,
          y: filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion,
          size: sizeCampoAux,
          font: fuente,
          color: colorGris
        }, 'conteo-reactivos');
        headerTextBlocks.push({
          id: 'conteo-reactivos',
          x: xConteoReactivos,
          y: filaUnicaZonaCalificacion ? yCalificacionZona : yReactivosZonaCalificacion,
          width: anchoConteoReactivos,
          height: sizeCampoAux + 1
        });
        dibujarTextoCabeceraLimpio(etiquetaCalificacion, {
          x: xEtiquetaCalificacion,
          y: yCalificacionZona,
          size: sizeCampoAux,
          font: fuenteBold,
          color: colorPrimario
        }, 'calificacion-etiqueta');
        headerTextBlocks.push({
          id: 'calificacion-etiqueta',
          x: xEtiquetaCalificacion,
          y: yCalificacionZona,
          width: anchoEtiquetaCalificacion,
          height: sizeCampoAux + 1
        });
        const yLineaCalificacion = yCalificacionZona - (filaUnicaZonaCalificacion ? 3.2 : 1.5);
        page.drawLine({
          start: { x: xLineaCalificacion, y: yLineaCalificacion },
          end: { x: xLineaCalificacionFin, y: yLineaCalificacion },
          color: colorLinea,
          thickness: 0.8
        });
        headerFieldBoxes.push({
          id: 'calificacion-linea',
          x: xLineaCalificacion,
          y: yLineaCalificacion,
          width: Math.max(0, xLineaCalificacionFin - xLineaCalificacion),
          height: 0.8
        });
        } else {
          // Cabeceras compactas sin espacio bajo el QR conservan los campos
          // en la fila izquierda; así el contenido sigue disponible en todos
          // los perfiles sin forzar texto fuera del encabezado.
           const sizeCampoAux = perfilCompactoAltaDensidad ? 6.4 : Math.max(4, 4.2 * fontScaleCabecera);
           const etiquetaReactivos = 'Reactivos:';
           const xEtiquetaReactivos = xAuxiliarFallback;
          const anchoEtiquetaReactivos = fuenteBold.widthOfTextAtSize(etiquetaReactivos, sizeCampoAux);
          const xLineaReactivos = xEtiquetaReactivos + anchoEtiquetaReactivos + 4;
           const xLineaReactivosFin = Math.min(xDatosRight, xLineaReactivos + 12);
          const textoConteoReactivos = `/ ${examen.totalPreguntas} reactivos`;
          const anchoTextoConteoReactivos = fuente.widthOfTextAtSize(textoConteoReactivos, sizeCampoAux);
          const xConteoReactivos = xLineaReactivosFin + 4;
          const xEtiquetaCalificacion = xConteoReactivos + anchoTextoConteoReactivos + 5;
          const yCalificacionFallback = yGrupo;
          const etiquetaCalificacion = 'Calif.:';
          const anchoEtiquetaCalificacion = fuenteBold.widthOfTextAtSize(etiquetaCalificacion, sizeCampoAux);
          const xLineaCalificacion = xEtiquetaCalificacion + anchoEtiquetaCalificacion + 3;
          const xLineaCalificacionFin = xDatosRight;
          dibujarTextoCabeceraLimpio(etiquetaReactivos, { x: xEtiquetaReactivos, y: yGrupo, size: sizeCampoAux, font: fuenteBold, color: colorPrimario }, 'reactivos-etiqueta');
          headerTextBlocks.push({ id: 'reactivos-etiqueta', x: xEtiquetaReactivos, y: yGrupo, width: anchoEtiquetaReactivos, height: sizeCampoAux + 1 });
          page.drawLine({ start: { x: xLineaReactivos, y: yGrupo + PLANTILLA_PX.campoLineOffsetY }, end: { x: xLineaReactivosFin, y: yGrupo + PLANTILLA_PX.campoLineOffsetY }, color: colorLinea, thickness: 0.8 });
          headerFieldBoxes.push({ id: 'reactivos-linea', x: xLineaReactivos, y: yGrupo + PLANTILLA_PX.campoLineOffsetY - 0.4, width: Math.max(0, xLineaReactivosFin - xLineaReactivos), height: 0.8 });
          dibujarTextoCabeceraLimpio(textoConteoReactivos, { x: xConteoReactivos, y: yGrupo, size: sizeCampoAux, font: fuente, color: colorGris }, 'conteo-reactivos');
          headerTextBlocks.push({ id: 'conteo-reactivos', x: xConteoReactivos, y: yGrupo, width: anchoTextoConteoReactivos, height: sizeCampoAux + 1 });
        dibujarTextoCabeceraLimpio(etiquetaCalificacion, { x: xEtiquetaCalificacion, y: yCalificacionFallback, size: sizeCampoAux, font: fuenteBold, color: colorAcento }, 'calificacion-etiqueta');
          headerTextBlocks.push({ id: 'calificacion-etiqueta', x: xEtiquetaCalificacion, y: yCalificacionFallback, width: anchoEtiquetaCalificacion, height: sizeCampoAux + 1 });
          page.drawLine({ start: { x: xLineaCalificacion, y: yCalificacionFallback + PLANTILLA_PX.campoLineOffsetY }, end: { x: xLineaCalificacionFin, y: yCalificacionFallback + PLANTILLA_PX.campoLineOffsetY }, color: colorLinea, thickness: 0.8 });
          headerFieldBoxes.push({ id: 'calificacion-linea', x: xLineaCalificacion, y: yCalificacionFallback + PLANTILLA_PX.campoLineOffsetY - 0.4, width: Math.max(0, xLineaCalificacionFin - xLineaCalificacion), height: 0.8 });
        }
        if (mostrarInstrucciones && instrucciones.length > 0) {
          // La etiqueta y el texto comparten una banda horizontal. El texto
          // se envuelve usando el ancho restante después de la etiqueta; el
          // cálculo anterior medía el ancho total y luego recortaba la primera
          // línea contra el QR en cabeceras largas.
          const etiquetaIndicaciones = 'Indicaciones:';
          // La fila inferior tiene ancho y altura propios para mostrar las
          // instrucciones completas también en la cabecera institucional.
          // Ya no se sustituye el texto por una leyenda breve: el alumno debe
          // recibir todas las reglas de marcado en la misma hoja.
          const textoIndicacionesHeader = instrucciones;
          const xIndicacionesBase = xDatosLeft;
          const xIndicacionesHeader = xIndicacionesBase + 14;
          const tamIndicacionesHeader = Math.max(7.5, 6.4 * fontScaleCabecera);
          const anchoEtiquetaIndicaciones = fuenteBold.widthOfTextAtSize(etiquetaIndicaciones, tamIndicacionesHeader);
          const xTextoIndicacionesHeader = xIndicacionesHeader + anchoEtiquetaIndicaciones + 5;
          const xDerechaIndicaciones = usarZonaCalificacion
            ? Math.min(xDatosRight, xLimiteZonaCalificacion - 6)
            : xDatosRight;
          const anchoIndicacionesHeader = xDerechaIndicaciones - xTextoIndicacionesHeader - 4;
          if (anchoIndicacionesHeader < 50) {
            throw new Error('Layout invalido: la cabecera no tiene ancho suficiente para las indicaciones');
          }
          const lineGapIndicacionesHeader =
            tamIndicacionesHeader + 1 + SEPARACION_MINIMA_BLOQUES_TEXTO_PT;
          const lineasIndicacionesHeader = partirEnLineas({
            texto: textoIndicacionesHeader,
            maxWidth: anchoIndicacionesHeader,
            font: fuente,
            size: tamIndicacionesHeader
          });
          // Normalizar las líneas físicas antes de posicionarlas evita que un
          // subenvolvimiento de una línea larga se dibuje sobre la siguiente.
          const lineasFisicasIndicaciones = lineasIndicacionesHeader.flatMap((linea, indice) => {
            const xLineaIndicaciones = indice === 0 ? xTextoIndicacionesHeader : xIndicacionesHeader;
            const anchoLineaDisponible = indice === 0
              ? anchoIndicacionesHeader
              : xDerechaIndicaciones - xIndicacionesHeader - 4;
            const lineasFisicas = indice === 0
              ? [linea]
              : partirEnLineas({
                texto: linea,
                maxWidth: anchoLineaDisponible,
                font: fuente,
                size: tamIndicacionesHeader
              });
            return lineasFisicas.map((lineaFisica, subIndice) => ({
              texto: lineaFisica,
              x: subIndice === 0 ? xLineaIndicaciones : xIndicacionesHeader
            }));
          });
          // La última línea textual queda encima de una fila propia para la
          // leyenda, y esa fila sí se apoya en el límite inferior del marco.
          const yIndicacionesHeader = yCaja
            + 1
            + espacioEjemplosIndicaciones
            + Math.max(0, lineasFisicasIndicaciones.length - 1) * lineGapIndicacionesHeader;
          headerIconBoxes.push({
            id: 'icono-indicaciones',
            ...dibujarIconoIndicaciones(page, xIndicacionesBase, yIndicacionesHeader + 0.2, colorIconoIndicaciones)
          });
          dibujarTextoCabeceraLimpio(etiquetaIndicaciones, {
            x: xIndicacionesHeader,
            y: yIndicacionesHeader,
            size: tamIndicacionesHeader,
            font: fuenteBold,
          color: colorNeonCian
          }, 'indicaciones-etiqueta');
          headerTextBlocks.push({
            id: 'indicaciones-etiqueta',
            x: xIndicacionesHeader,
            y: yIndicacionesHeader,
            width: anchoEtiquetaIndicaciones,
            height: tamIndicacionesHeader + 1
          });
          lineasFisicasIndicaciones.forEach(({ texto, x }, indice) => {
              const yLinea = yIndicacionesHeader - indice * lineGapIndicacionesHeader;
              dibujarTextoCabeceraLimpio(texto, {
                x,
                y: yLinea,
                size: tamIndicacionesHeader,
                font: fuente,
                color: colorTinta
              }, `indicaciones-${indice + 1}`);
              headerTextBlocks.push({
                id: `indicaciones-${indice + 1}`,
                x,
                y: yLinea,
                width: fuente.widthOfTextAtSize(texto, tamIndicacionesHeader),
                height: tamIndicacionesHeader + 1
              });
          });
          const yUltimaIndicacion = yCaja + 1;
          const anchoEjemplosMarca = 120;
          const xEjemplosMarca = xDerechaIndicaciones - anchoEjemplosMarca;
          const rectEjemplosMarca = dibujarEjemplosMarca(
            page,
            xEjemplosMarca,
            yUltimaIndicacion,
            fuente,
            6
          );
          headerTextBlocks.push({
            id: 'ejemplos-marca',
            ...rectEjemplosMarca
          });
        }

        const logoIzqSlot: RectBox = {
          x: logoSlotLeftX,
          y: logoY,
          width: logoSlotWidth,
          height: logoSlotHeight
        };
        const logoDerSlot: RectBox = {
          x: logoDerechoSlotX,
          y: logoY,
          width: logoDerechoSlotWidth,
          height: logoSlotHeight
        };
        assertRectDentroPagina(logoIzqSlot, 'slot-logo-izquierdo');
        assertRectDentroPagina(logoDerSlot, 'slot-logo-derecho');
        assertRectContenida(logoIzqSlot, rectHeader, 'slot-logo-izquierdo');
        assertRectContenida(logoDerSlot, rectHeader, 'slot-logo-derecho');
        if (rectInterseca(logoIzqSlot, rectQr) || rectInterseca(logoDerSlot, rectQr)) {
          throw new Error('Layout invalido: un slot de logo invade la reserva del QR');
        }
        if (logoSlotSize > 0) {
          headerSlotBoxes.push(
            { id: 'logo-izquierdo', ...logoIzqSlot },
            { id: 'logo-derecho', ...logoDerSlot }
          );
        }
        if (logoSlotSize > 0 && logoIzquierda) {
          const escala = Math.min(1, logoSlotWidth / Math.max(1, logoIzquierda.width), logoSlotHeight / Math.max(1, logoIzquierda.height));
          const w = logoIzquierda.width * escala;
          const h = logoIzquierda.height * escala;
          const xLogo = logoSlotLeftX + (logoSlotWidth - w) / 2;
          const yLogo = logoIzqSlot.y + (logoSlotHeight - h) / 2;
          page.drawImage(logoIzquierda.image, { x: xLogo, y: yLogo, width: w, height: h });
        }

        if (logoSlotSize > 0 && logoDerecha) {
          const escala = Math.min(1, logoDerechoSlotWidth / Math.max(1, logoDerecha.width), logoSlotHeight / Math.max(1, logoDerecha.height));
          const w = logoDerecha.width * escala;
          const h = logoDerecha.height * escala;
          const xLogo = logoDerechoSlotX + (logoDerechoSlotWidth - w) / 2;
          const yLogo = logoDerSlot.y + (logoSlotHeight - h) / 2;
          if (xLogo + w <= rectQr.x - 8) {
            page.drawImage(logoDerecha.image, { x: xLogo, y: yLogo, width: w, height: h });
          } else {
            logosOmitidos.push('derecho');
          }
        }

        // La caja del grupo conserva un respiro claro antes del primer reactivo.
        yFinHeaderPrimera = Math.min(yCaja - separacionCabeceraContenido, yGrupo - 8.5);
      }

      if (esPrimera) {
        // La coordenada de una línea de texto es su línea base; la caja real
        // del glifo se extiende hacia arriba. Separar solo la línea base de la
        // cabecera deja que el primer enunciado toque el borde o la leyenda.
        const bordeInferiorCabecera = Math.min(
          rectHeader.y,
          ...headerTextBlocks.map((bloque) => bloque.y),
          ...headerIconBoxes.map((caja) => caja.y),
          ...headerFieldBoxes.map((caja) => caja.y),
          ...headerSlotBoxes.map((caja) => caja.y)
        );
        yFinHeaderPrimera = Math.min(
          yFinHeaderPrimera,
          bordeInferiorCabecera
            - lineaPregunta
            - SEPARACION_MINIMA_BLOQUES_TEXTO_PT
            - GRID_STEP / 2
        );
      }

      // La reserva del QR y la metadata son zonas independientes: cualquier
      // interseccion aqui es un error de composicion, no una preferencia visual.
      for (let i = 0; i < headerTextBlocks.length; i += 1) {
        const bloque = headerTextBlocks[i];
        assertRectContenida(bloque, rectHeader, `texto ${bloque.id} de la cabecera de la pagina ${numeroPagina}`);
        if (rectInterseca(bloque, rectQr)) {
          collisionBoxes.push({ pagina: numeroPagina, a: bloque.id, b: 'qr' });
        }
        for (let j = i + 1; j < headerTextBlocks.length; j += 1) {
          const otro = headerTextBlocks[j];
          if (rectInterseca(bloque, otro)) {
            collisionBoxes.push({ pagina: numeroPagina, a: bloque.id, b: otro.id });
          }
        }
      }
      for (const field of headerFieldBoxes) {
        assertRectContenida(field, rectHeader, `campo ${field.id} de la cabecera de la pagina ${numeroPagina}`);
        if (rectInterseca(field, rectQr)) {
          collisionBoxes.push({ pagina: numeroPagina, a: field.id, b: 'qr' });
        }
        for (const textBlock of headerTextBlocks) {
          if (rectInterseca(field, textBlock)) {
            collisionBoxes.push({ pagina: numeroPagina, a: field.id, b: textBlock.id });
          }
        }
      }
      for (const icon of headerIconBoxes) {
        assertRectContenida(icon, rectHeader, `icono ${icon.id} de la cabecera de la pagina ${numeroPagina}`);
        if (rectInterseca(icon, rectQr)) {
          collisionBoxes.push({ pagina: numeroPagina, a: icon.id, b: 'qr' });
        }
        for (const other of headerIconBoxes) {
          if (other.id !== icon.id && rectInterseca(icon, other)) {
            collisionBoxes.push({ pagina: numeroPagina, a: icon.id, b: other.id });
          }
        }
        for (const textBlock of headerTextBlocks) {
          if (rectInterseca(icon, textBlock)) {
            collisionBoxes.push({ pagina: numeroPagina, a: icon.id, b: textBlock.id });
          }
        }
      }
      if (collisionBoxes.length > 0) {
        const obtenerCaja = (id: string) => [...headerIconBoxes, ...headerTextBlocks, ...headerFieldBoxes]
          .find((caja) => caja.id === id);
        const detalle = collisionBoxes.map((colision) => {
          const a = obtenerCaja(colision.a);
          const b = obtenerCaja(colision.b);
          return `${colision.a}<->${colision.b}${a && b ? ` (${a.x.toFixed(1)},${a.y.toFixed(1)},${a.width.toFixed(1)},${a.height.toFixed(1)} vs ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.width.toFixed(1)},${b.height.toFixed(1)})` : ''}`;
        }).join(', ');
        throw new Error(`Layout invalido: colisiones en cabecera de la pagina ${numeroPagina}: ${detalle}`);
      }

      // Reserva separacion visual clara entre encabezado y primera pregunta.
      const yZonaContenidoBase = esPrimera
        ? Math.min(yFinHeaderPrimera, yCaja - separacionCabeceraContenido)
        // La primera pregunta de una continuación usa la zona izquierda junto
        // al QR. Su panel permanece debajo del QR, en la columna derecha; así
        // se aprovecha la franja superior sin superponer reservas.
         : !omrEsquemaHorizontal
           ? Math.min(yTop - 8, rectQr.y + 8, limiteContenidoContinuacion)
           : Math.min(yTopContinuacionSeguro, limiteContenidoContinuacion);
      // En continuacion, el primer reactivo usa la izquierda del QR y su
      // panel se baja por separado; no es necesario desperdiciar toda la
      // franja superior solo por la reserva derecha.
      const yZonaContenido = (examen.layout.distribuirEnPaginasObjetivo || examen.tipoExamen === 'extraordinario') && !esPrimera && stapleKeepOutZone
        ? Math.min(yZonaContenidoBase, stapleKeepOutZone.y - mmAPuntos(2))
        : yZonaContenidoBase;
      const cursorYInicio = snapToGrid(yZonaContenido);
      if (esPrimera && cursorYInicio >= yCaja) {
        throw new Error('Layout invalido: el contenido invade el encabezado de la primera pagina');
      }
      let cursorY = cursorYInicio;

      const alturaDisponibleMin = margen + this.perfilLayout.bottomSafePt;
      const maxImagenPreguntaAncho = Math.min(anchoTextoPregunta * 0.42, 130);
      const maxImagenPreguntaAlto = 34;
      // Las cajas de texto usan baseline + lineHeight; reservar una línea
      // completa evita que el ascendente de "A)" toque o invada el borde
      // inferior de la ilustración al imprimir.
      const separacionImagenOpciones = Math.max(4, lineaOpcion, lineaCodigoBloque) + 1.5;
      const separacionColumnaImagen = 8;
      const calcularLayoutImagen = (emb: LogoEmbed | undefined, anchoDisponible: number) => {
        if (!emb) return undefined;
        const maxW = Math.min(maxImagenPreguntaAncho, anchoDisponible * 0.42);
        const escala = Math.min(1, maxW / emb.width, maxImagenPreguntaAlto / emb.height);
        const width = emb.width * escala;
        const height = emb.height * escala;
        const anchoTexto = anchoDisponible - width - separacionColumnaImagen;
        // La columna lateral solo se usa si mantiene una medida de lectura
        // razonable; en anchos estrechos la imagen vuelve debajo del texto.
        return {
          width,
          height,
          anchoTexto,
          lateral: anchoTexto >= Math.max(180, anchoDisponible * 0.48)
        };
      };

      const xDerechaTextoContinuacion = Math.max(
        xTextoPregunta + 60,
        Math.min(xDerechaTexto, rectQr.x - 10, xColRespuesta - gutterRespuesta)
      );
    const obtenerLayoutOpciones = (
        pregunta: ExamenPdf['preguntas'][number],
        limiteDerecho = xDerechaTexto,
        ordenOpcionesOverride?: number[],
        ordenOpcionesCompletas?: number[]
      ) => {
        const ordenOpcionesBase = examen.mapaVariante.ordenOpcionesPorPregunta[pregunta.id] ?? [0, 1, 2, 3, 4];
        const ordenOpciones = ordenOpcionesOverride ?? ordenOpcionesBase;
        const ordenCompleto = ordenOpcionesCompletas ?? ordenOpcionesBase;
        const totalOpciones = ordenOpciones.length;
        const anchoOpcionesTotal = Math.max(80, limiteDerecho - xTextoPregunta);
        const prefixWidth = fuenteBold.widthOfTextAtSize('E) ', sizeOpcion) + 3;
        if (omrEnLinea) {
          const anchoLinea = Math.max(30, anchoOpcionesTotal - (omrRadio * 2 + mmAPuntos(3)) - prefixWidth);
          const filas = ordenOpciones.map((indiceOpcion) => {
            const lineas = envolverTextoMixto({
              texto: compactarOpcionBancoParaPdf(pregunta.opciones[indiceOpcion]?.texto),
              maxWidth: anchoLinea,
              fuente,
              fuenteBold,
              fuenteItalica,
              fuenteMono,
              sizeTexto: sizeOpcion,
              sizeCodigoInline: Math.min(sizeCodigoInline, sizeOpcion),
              sizeCodigoBloque,
              lineHeightTexto: lineaOpcion,
              lineHeightCodigo: lineaCodigoBloque
            });
            const altoTexto = lineas.reduce((total, linea) => total + linea.lineHeight, 0);
            const alto = Math.max(10.5 * MM_A_PUNTOS, omrRadio * 2, altoTexto + rellenoVerticalOpcion);
            return { indiceOpcion, letra: String.fromCharCode(65 + ordenCompleto.indexOf(indiceOpcion)), lineas, alto };
          });
          return {
            columnas: 1,
            porColumna: filas.length,
            gutterCols: 0,
            colWidth: anchoOpcionesTotal,
            alturas: filas.map((fila) => fila.alto),
            alturaGrid: filas.reduce((total, fila) => total + fila.alto, 0),
            inlineRows: filas
          };
        }
        // Si las cinco respuestas caben en una linea por celda, usar una
        // fila reduce la altura del reactivo sin bajar la tipografia. La
        // reticula 3+2 se conserva como fallback ante cualquier wrap o ancho
        // insuficiente, y el mismo layout alimenta el plan y el render.
        if (omrEsquemaHorizontal && totalOpciones === 5) {
          const columnasCompactas = 5;
          const gutterCompacto = 5;
          const anchoColumnaCompacta =
            (anchoOpcionesTotal - gutterCompacto * (columnasCompactas - 1)) / columnasCompactas;
          const anchoTextoCompacto = anchoColumnaCompacta - prefixWidth;
          if (anchoTextoCompacto >= 50) {
            const lineasCompactas = ordenOpciones.map((indiceOpcion) => envolverTextoMixto({
              texto: compactarOpcionBancoParaPdf(pregunta.opciones[indiceOpcion]?.texto),
              maxWidth: anchoTextoCompacto,
              fuente,
              fuenteBold,
              fuenteItalica,
              fuenteMono,
              sizeTexto: sizeOpcion,
              sizeCodigoInline: Math.min(sizeCodigoInline, sizeOpcion),
              sizeCodigoBloque,
              lineHeightTexto: lineaOpcion,
              lineHeightCodigo: lineaCodigoBloque
            }));
            if (lineasCompactas.every((lineas) => lineas.length === 1)) {
              const altoFilaCompacta = Math.max(
                alturaMinimaFilaOpcion,
                ...lineasCompactas.map((lineas) =>
                  lineas.reduce((total, linea) => total + linea.lineHeight, 0) + rellenoVerticalOpcion
                )
              );
              return {
                columnas: columnasCompactas,
                porColumna: 1,
                gutterCols: gutterCompacto,
                colWidth: anchoColumnaCompacta,
                alturas: lineasCompactas.map(() => altoFilaCompacta + separacionTarjetaOpcion),
                alturaGrid: altoFilaCompacta + separacionTarjetaOpcion
              };
            }
          }
        }

        // Las respuestas que no caben en cinco celdas de una linea conservan
        // la reticula 3+2 ya validada para el perfil horizontal.
        const hayOpcionExtensa = totalOpciones === 5
          && ordenOpciones.some((indiceOpcion) => compactarOpcionBancoParaPdf(pregunta.opciones[indiceOpcion]?.texto).length >= 90);
        const candidatos = totalOpciones >= 5
          ? (omrEsquemaHorizontal ? [hayOpcionExtensa ? 2 : 3] : [2])
          : [1, 2];
        return candidatos
          .map((columnas) => {
            // Cada reactivo conserva como mínimo dos pistas verticales. Con
            // cinco opciones la retícula 3+2 ya las produce; con menos
            // opciones se reserva la segunda pista para evitar bloques
            // comprimidos y mantener un ritmo visual estable.
            const porColumna = Math.max(2, Math.ceil(totalOpciones / columnas));
            const gutterCols = columnas === 3 ? 6 : 8;
            const colWidth = totalOpciones > 1
              ? (anchoOpcionesTotal - gutterCols * (columnas - 1)) / columnas
              : anchoOpcionesTotal;
            // Distribución por filas, no por columnas: con cinco opciones la
            // retícula queda A|B, C|D y E centrada. Esto evita que una columna
            // termine dos filas antes que la otra y conserva el orden natural
            // de lectura.
            const cols = Array.from({ length: columnas }, () => [] as number[]);
            ordenOpciones.forEach((indiceOpcion, indice) => {
              cols[indice % columnas]?.push(indiceOpcion);
            });
            const alturasPorColumna = cols.map((col) => col.map((indiceOpcion) => {
              const opcion = pregunta.opciones[indiceOpcion];
              const lineas = envolverTextoMixto({
                texto: compactarOpcionBancoParaPdf(opcion?.texto),
                maxWidth: Math.max(30, colWidth - prefixWidth),
                fuente,
                fuenteBold,
                fuenteItalica,
                fuenteMono,
                sizeTexto: sizeOpcion,
                sizeCodigoInline: Math.min(sizeCodigoInline, sizeOpcion),
                sizeCodigoBloque,
                lineHeightTexto: lineaOpcion,
                lineHeightCodigo: lineaCodigoBloque
              });
              const altoTexto = lineas.reduce((acc, linea) => acc + linea.lineHeight, 0);
              return Math.max(alturaMinimaFilaOpcion, altoTexto + rellenoVerticalOpcion);
            }));
            const alturas = alturasPorColumna.map((col) => col.reduce(
              (total, altoFila) => total + altoFila + separacionTarjetaOpcion,
              0
            ));
            // Ambas columnas comparten la misma retícula horizontal. El alto de
            // cada pista es el máximo de sus dos celdas; así los fondos de A-D,
            // B-E, etc. terminan exactamente en el mismo eje.
            const alturaGrid = Array.from({ length: porColumna }, (_valor, indiceFila) => Math.max(
              alturaMinimaFilaOpcion,
              ...alturasPorColumna.map((col) => col[indiceFila] ?? 0)
            )).reduce((total, altoFila) => total + altoFila + separacionTarjetaOpcion, 0);

            return { columnas, porColumna, gutterCols, colWidth, alturas, alturaGrid };
          })
          .sort((a, b) => {
            const alturaA = a.alturaGrid;
            const alturaB = b.alturaGrid;
            // Dos columnas ofrecen mayor ancho de lectura. Solo se cambia a
            // tres cuando la reduccion vertical es material, por ejemplo en
            // opciones extensas que de otro modo dispararian otra pagina.
            const ratioAB = alturaA / Math.max(1, alturaB);
            const ratioBA = alturaB / Math.max(1, alturaA);
            if (a.columnas === 2 && b.columnas === 3 && ratioAB <= 1.35) return -1;
            if (a.columnas === 3 && b.columnas === 2 && ratioBA <= 1.35) return 1;
            return alturaA - alturaB || a.columnas - b.columnas;
          })[0]!;
      };

      const calcularAlturaPregunta = (
        pregunta: ExamenPdf['preguntas'][number],
        limiteDerecho = xDerechaTexto
      ) => {
        const anchoTextoPreguntaActual = Math.max(60, limiteDerecho - xTextoPregunta);
        const emb = imagenesPregunta.get(pregunta.id);
        const layoutImagen = calcularLayoutImagen(emb, anchoTextoPreguntaActual);
        const anchoEnunciado = layoutImagen?.lateral
          ? layoutImagen.anchoTexto
          : anchoTextoPreguntaActual;
        const fragmentoPendiente = fragmentosEnunciadoPendientes.get(pregunta.id);
        const lineasEnunciado = fragmentoPendiente?.lineas ?? envolverTextoMixto({
          texto: pregunta.enunciado,
          maxWidth: anchoEnunciado,
          fuente,
          fuenteBold,
          fuenteItalica: fuenteItalica,
          fuenteMono,
          sizeTexto: sizePregunta,
          sizeCodigoInline,
          sizeCodigoBloque,
          lineHeightTexto: lineaPregunta,
          lineHeightCodigo: lineaCodigoBloque
        });
        const lineasEnunciadoPendientes = fragmentoPendiente
          ? lineasEnunciado.slice(fragmentoPendiente.lineasImpresas)
          : lineasEnunciado;

        let alto = lineasEnunciadoPendientes.reduce((acc, linea) => acc + linea.lineHeight, 0);

        if (emb) {
          if (layoutImagen?.lateral) {
            alto = Math.max(alto, layoutImagen.height) + separacionImagenOpciones;
          } else {
            alto += (layoutImagen?.height ?? Math.min(maxImagenPreguntaAlto, emb.height)) + separacionImagenOpciones;
          }
        }

        const ordenOpcionesCompletas = examen.mapaVariante.ordenOpcionesPorPregunta[pregunta.id] ?? [0, 1, 2, 3, 4];
        const opcionesYaImpresas = fragmentosOpcionesPendientes.get(pregunta.id) ?? 0;
        const ordenOpcionesPendientes = ordenOpcionesCompletas.slice(opcionesYaImpresas);
        const layoutOpciones = obtenerLayoutOpciones(
          pregunta,
          limiteDerecho,
          ordenOpcionesPendientes,
          ordenOpcionesCompletas
        );
        // La retícula comparte la altura de cada fila entre columnas. Usar la
        // columna más alta subestima el bloque cuando una opción vecina se
        // envuelve a más líneas y deja que el plan difiera del dibujo real.
        const altoOpciones = layoutOpciones.alturaGrid;
        const altoOmrMin = omrEnLinea
          ? 0
          : omrEsquemaHorizontal
          // En el esquema horizontal el panel OMR se coloca en la misma
          // banda vertical que la pregunta. Reservar además `omrHeaderGap`
          // y el margen de seguridad del flujo duplicaba parte de esa banda
          // y provocaba una página extra en exámenes de 25 reactivos.
          ? Math.max(22, omrRadio * 2 + omrMargenSuperior + omrMargenInferior)
          : perfilOmr.omrHeaderGap + 10 + (omrTotalLetras - 1) * omrPasoY + omrRadio + omrMargenInferior + 2;
        // En continuaciones el panel de la primera pregunta vive en la
        // columna derecha, debajo del QR. Medirlo como una segunda fila bajo
        // las opciones inflaba artificialmente la altura y dejaba páginas
        // finales subutilizadas.
        const separacionReactivo = obtenerSeparacionPregunta(pregunta) + (examen.totalPreguntas > 20 ? 0 : 1);
        if (omrEnLinea) {
          alto += altoOpciones;
        } else if (omrEsquemaHorizontal) {
          // Texto/opciones y panel OMR usan columnas distintas: cada pista
          // reserva su propio interlineado y el reactivo ocupa la mayor.
          // Sumar el separador del texto al alto del panel sobrerreserva cada
          // reactivo corto, aunque el panel ya conserva su paso mínimo real.
          const altoFlujoTexto = alto + altoOpciones + separacionEnunciadoOpciones + separacionReactivo;
          const altoFlujoOmr = altoOmrMin + separacionPanelOmr;
          return Math.max(altoFlujoTexto, altoFlujoOmr);
        } else {
          // En el perfil vertical el panel sí queda debajo de las opciones;
          // conservar la suma evita que las cinco burbujas salgan de la hoja.
          alto += Math.max(altoOpciones, altoOmrMin);
        }
        // El render ajusta el cursor a la retícula después de cada bloque y
        // conserva la línea divisoria. La reserva adicional cubre ese ajuste
        // y la diferencia entre la altura tipográfica estimada y la posición
        // final de las opciones, evitando planificar contenido que luego no
        // alcanza el margen inferior seguro. La holgura queda acotada para
        // conservar diez reactivos legibles en una hoja Letter cuando el
        // contenido es corto; el ajuste de retícula ya cubre el redondeo.
        // La composición rica dibuja tarjetas de opción y el cursor final se
        // redondea a la retícula. Esta reserva adicional mantiene paridad
        // entre el plan y el render real, evitando que una hoja final quede
        // con un solo reactivo por acumulación de redondeos.
        // La posición final se ajusta a una retícula de impresión después de
        // dibujar el bloque. El planificador no agrega una holgura ficticia:
        // el separador real y las comprobaciones geométricas del renderer son
        // la guarda contra colisiones y permiten aprovechar toda la altura.
        return alto + separacionEnunciadoOpciones + separacionReactivo;
      };

      if (esPrimera && indicacionesPendientes) {
        const xInd = margen + 10;
        const yTopInd = yCaja - 8;
        const wIndMax = Math.max(140, xDerechaTexto - xInd - 6);
        const wInd = Math.min(wIndMax, maxWidthIndicaciones + 16);

        const hDisponible = yTopInd - (alturaDisponibleMin + 2);
        let hMin = 30;
        const hMax = Math.max(hMin, hDisponible);

        let sizeIndicaciones = 8 * fontScaleCabecera;
        let lineaIndicaciones = 9.6 * fontScaleCabecera * lineSpacingCabecera;
        // Reservar una franja propia para el rotulo evita que la primera
        // linea de instrucciones invada el titulo al renderizar en PDF.
        const offsetPrimeraLinea = 31;
        const paddingInferior = 8;
        let lineasIndicaciones = partirEnLineas({
          texto: instrucciones,
          maxWidth: wInd - 16,
          font: fuente,
          size: sizeIndicaciones
        });

        for (let i = 0; i < 10; i += 1) {
          const hNecesaria = offsetPrimeraLinea + lineasIndicaciones.length * lineaIndicaciones + paddingInferior;
          if (hNecesaria <= hMax) break;
          sizeIndicaciones = Math.max(7.2, sizeIndicaciones - 0.2);
          lineaIndicaciones = Math.max(8.6, lineaIndicaciones - 0.2);
          lineasIndicaciones = partirEnLineas({
            texto: instrucciones,
            maxWidth: wInd - 16,
            font: fuente,
            size: sizeIndicaciones
          });
        }

        const hNecesariaFinal = offsetPrimeraLinea + lineasIndicaciones.length * lineaIndicaciones + paddingInferior;
        hMin = Math.max(hMin, hNecesariaFinal, 40);
        const hCaja = Math.max(hMin, hNecesariaFinal);

        page.drawRectangle({
          x: xInd,
          y: yTopInd - hCaja,
          width: wInd,
          height: hCaja,
          borderWidth: 1,
          borderColor: colorLinea,
          color: this.perfilLayout.usarRellenosDecorativos ? colorSeccion : rgb(1, 1, 1)
        });
        rectIndicaciones = { x: xInd, y: yTopInd - hCaja, width: wInd, height: hCaja };

        dibujarLineaPunteada(
          page,
          { x: xInd + 1, y: yTopInd - 2 },
          { x: xInd + wInd - 1, y: yTopInd - 2 },
          colorPrimario,
          0.65,
          0.62
        );

        page.drawLine({
          start: { x: xInd + 8, y: yTopInd - 21 },
          end: { x: xInd + Math.min(wInd - 8, 92), y: yTopInd - 21 },
          color: colorLinea,
          thickness: 0.8
        });

        page.drawText('Indicaciones', { x: xInd + 8, y: yTopInd - 16, size: 9 * fontScaleCabecera, font: fuenteBold, color: colorAcento });

        let yLinea = yTopInd - offsetPrimeraLinea;
        const yMinTexto = yTopInd - hCaja + 8;
        if (yLinea < yMinTexto) yLinea = yMinTexto;

        for (const linea of lineasIndicaciones) {
          if (yLinea < yMinTexto) break;
          page.drawText(linea, { x: xInd + 8, y: yLinea, size: sizeIndicaciones, font: fuente, color: colorTinta });
          yLinea -= lineaIndicaciones;
        }

        // La línea base no es el límite superior del glifo: reservar este
        // espacio evita que ascendentes/descendentes invadan el borde de la
        // caja de indicaciones en el PDF impreso.
        // La separación editorial después de las indicaciones debe conservar
        // un colchón tipográfico real: la línea base no coincide con el borde
        // superior de los glifos del primer enunciado.
        cursorY = snapToGrid(yTopInd - hCaja - 18);
        if (hCaja > hDisponible || cursorY <= alturaDisponibleMin) {
          throw new Error(`Layout invalido: el bloque de indicaciones deja sin espacio la pagina ${numeroPagina}`);
        }
      }

      // No imponer un tope editorial por cara: el planificador se detiene por
      // la altura disponible del texto y por la capacidad física de los paneles
      // OMR. Así entran todos los reactivos legibles que caben en cada página.
      const maxPreguntasPorPagina = Number.MAX_SAFE_INTEGER;
      // El objetivo editorial es maximizar la capacidad de cada página del
      // par dúplex. La capacidad física decide el corte; `totalPaginas` no
      // puede forzar un reparto equilibrado que expulse reactivos a una hoja
      // adicional. Si las dos caras no bastan, el bucle abre otra página real.
      // En continuaciones, el primer panel OMR queda debajo del QR, no a la
      // altura del primer enunciado. Limitar por la altura del texto solamente
      // podía planear más paneles de los que caben en esa columna; el ajuste
      // final hacia arriba terminaba solapando los dos últimos paneles.
      const altoPanelOmrMin = omrEsquemaHorizontal
        ? Math.max(22, omrRadio * 2 + omrMargenSuperior + omrMargenInferior)
        : 0;
      const rellenoPanelOmr = Math.max(0, perfilOmr.omrPanelPadding);
      const pasoPanelOmrMin = altoPanelOmrMin + separacionPanelOmr + rellenoPanelOmr * 2;
      const reservaInferiorOmrEnPlan = omrEsquemaHorizontal
        ? Math.max(0, omrMargenInferior - (perfilCompactoAltaDensidad ? 1.5 : 1.1))
        : 0;
      const separacionQrPanelOmrContinuacion = perfilCompacto35 || perfilCompactoCapacidadAlta ? 1 : 8;
      const fondoPrimerPanelContinuacion = rectQr.y - separacionQrPanelOmrContinuacion - omrRadio * 2 - omrMargenSuperior - omrMargenInferior;
      const capacidadPanelContinuacion = omrEsquemaHorizontal
        ? Math.max(1, Math.floor((fondoPrimerPanelContinuacion - alturaDisponibleMin) / pasoPanelOmrMin) + 1)
        : maxPreguntasPorPagina;
      const topePaginaActual = Math.min(
        maxPreguntasPorPagina,
        !esPrimera ? capacidadPanelContinuacion : maxPreguntasPorPagina
      );
      const preguntasRestantesParaDistribuir = totalPreguntas - indicePregunta;
      const paginasObjetivoRestantes = paginasObjetivo - numeroPagina + 1;
      const topeDistribuido = examen.layout.distribuirEnPaginasObjetivo && paginasObjetivoRestantes > 0
        ? Math.ceil(preguntasRestantesParaDistribuir / paginasObjetivoRestantes)
        : topePaginaActual;
      const topePreguntasPlanPagina = examen.layout.distribuirEnPaginasObjetivo
        ? Math.min(topePaginaActual, Math.max(1, topeDistribuido))
        : topePaginaActual;
      // La separación funcional ya está contenida en `separacionPregunta` y
      // en la línea divisoria. No se redistribuye el sobrante de la página:
      // hacerlo producía huecos grandes entre reactivos, especialmente cuando
      // la última página tenía pocos bloques. El plan y el render usan cero
      // separación editorial adicional, conservando las guardas tipográficas.
      const planPagina: Array<{ indice: number; altura: number }> = [];
      let yPlanPagina = cursorY;
      const recalcularPlanPagina = () => {
        let yBase = cursorY;
        for (const item of planPagina) yBase = ajustarCursorRender(yBase - item.altura);
        const separacionExtraPlan = 0;
        let yRender = cursorY;
        for (let indice = 0; indice < planPagina.length; indice += 1) {
          const item = planPagina[indice]!;
          yRender = ajustarCursorRender(yRender - item.altura - (indice < planPagina.length - 1 ? separacionExtraPlan : 0));
        }
        return { yBase, yRender };
      };
      while (indicePregunta + planPagina.length < preguntasOrdenadas.length && planPagina.length < topePreguntasPlanPagina) {
        const preguntaPlan = preguntasOrdenadas[indicePregunta + planPagina.length];
        if (!preguntaPlan) break;
        const limiteDerechoPlan = !esPrimera && planPagina.length === 0 ? xDerechaTextoContinuacion : xDerechaTexto;
        const alturaPlan = calcularAlturaPregunta(
          preguntaPlan,
          limiteDerechoPlan
        );
        if (yPlanPagina - alturaPlan < alturaDisponibleMin + reservaInferiorOmrEnPlan) break;
        planPagina.push({ indice: indicePregunta + planPagina.length, altura: alturaPlan });
        // El renderer vuelve a ajustar cada cursor a la retícula de impresión;
        // simularlo durante la planificación evita acumular fracciones que
        // permiten planear un reactivo que el render real ya no puede dibujar.
        yPlanPagina = ajustarCursorRender(yPlanPagina - alturaPlan);
      }
      while (planPagina.length > 0) {
        const simulacion = recalcularPlanPagina();
        if (simulacion.yRender >= alturaDisponibleMin + reservaInferiorOmrEnPlan) {
          break;
        }
        planPagina.pop();
      }
      // Si el corte natural deja una partición muy desigual, probar colas
      // crecientes del plan actual y minimizar el espacio vertical libre. En
      // compactos de 38+ reactivos se omite: llenar cada cara hasta su
      // capacidad física evita expulsar contenido a una página adicional.
      const restantesSinRebalance = preguntasOrdenadas.length - (indicePregunta + planPagina.length);
      const conteosYaEquilibrados = Math.abs(planPagina.length - restantesSinRebalance) <= 1;
      if (
        planPagina.length > 2
        && numeroPagina < paginasObjetivo
        && !examen.layout.distribuirEnPaginasObjetivo
        && !conteosYaEquilibrados
        && !priorizarCapacidadPorCara
      ) {
        const restantesTrasPlan = preguntasOrdenadas.length - (indicePregunta + planPagina.length);
        if (restantesTrasPlan > 0 && restantesTrasPlan <= planPagina.length) {
          const yInicioNuevaContinuacion = snapToGrid(
            omrEsquemaHorizontal
              ? Math.min(yTopContinuacionSeguro, limiteContenidoContinuacion)
              : Math.min(yTop - 8, limiteContenidoContinuacion)
          );
          const maxReactivosParaMover = Math.min(planPagina.length - 2, 5);
          let movimientoElegido = 0;
          let mejorDiferenciaEspacioLibre = Number.POSITIVE_INFINITY;
          const capacidadPaginaActual = Math.max(0, cursorY - alturaDisponibleMin);
          const capacidadPaginaSiguiente = Math.max(0, yInicioNuevaContinuacion - alturaDisponibleMin);
          for (let reactivosAMover = 0; reactivosAMover <= maxReactivosParaMover; reactivosAMover += 1) {
            const reactivosRestantesPaginaActual = planPagina.length - reactivosAMover;
            const alturaPaginaActual = planPagina
              .slice(0, reactivosRestantesPaginaActual)
              .reduce((total, item) => total + item.altura, 0);
            if (alturaPaginaActual > capacidadPaginaActual) continue;

            const totalNuevaPagina = reactivosAMover + restantesTrasPlan;
            // Aplicar el mismo tope de paneles OMR que usará la página de
            // continuación. Medir solo el texto podía mover reactivos a una
            // franja que no existe debajo del QR y abrir una hoja extra.
            if (totalNuevaPagina > capacidadPanelContinuacion) continue;
            let yNuevaPagina = yInicioNuevaContinuacion;
            let cabenEnNuevaPagina = true;
            for (let offset = 0; offset < totalNuevaPagina; offset += 1) {
              const indicePlan = indicePregunta + planPagina.length - reactivosAMover + offset;
              const preguntaPlan = preguntasOrdenadas[indicePlan];
              if (!preguntaPlan) {
                cabenEnNuevaPagina = false;
                break;
              }
              const limiteDerechoPlan = offset === 0 ? xDerechaTextoContinuacion : xDerechaTexto;
              const alturaPlan = calcularAlturaPregunta(preguntaPlan, limiteDerechoPlan);
              if (yNuevaPagina - alturaPlan < alturaDisponibleMin) {
                cabenEnNuevaPagina = false;
                break;
              }
              yNuevaPagina -= alturaPlan;
            }
            if (cabenEnNuevaPagina) {
              const espacioLibreActual = capacidadPaginaActual - alturaPaginaActual;
              const espacioLibreSiguiente = capacidadPaginaSiguiente - (yInicioNuevaContinuacion - yNuevaPagina);
              const diferenciaEspacioLibre = Math.abs(espacioLibreActual - espacioLibreSiguiente);
              if (diferenciaEspacioLibre < mejorDiferenciaEspacioLibre - 0.01) {
                mejorDiferenciaEspacioLibre = diferenciaEspacioLibre;
                movimientoElegido = reactivosAMover;
              }
            }
          }
          if (movimientoElegido > 0) {
            for (let indice = 0; indice < movimientoElegido; indice += 1) planPagina.pop();
          }
        }
      }
      // El sobrante se reparte entre reactivos ya planificados. La separación
      // se limita por intervalo, no por página completa: así una continuación
      // corta no queda comprimida arriba, pero tampoco crea huecos editoriales
      // excesivos entre preguntas.
      // `calcularAlturaPregunta` incluye holgura defensiva para no planificar
      // bloques al limite. No se reutiliza como espacio dibujable: hacerlo
      // puede provocar una hoja adicional en bancos que parecen cortos pero
      // tienen opciones de dos lineas.
      while (indicePregunta < preguntasOrdenadas.length && cursorY > alturaDisponibleMin) {
        if (mapaPagina.length >= planPagina.length) break;
        const pregunta = preguntasOrdenadas[indicePregunta];
        const numero = indicePregunta + 1;
        const yPreguntaTop = cursorY;
        const textRunsPregunta: TextRunDebug[] = [];
        const textRunsEnunciado: TextRunDebug[] = [];
        let imagenPregunta: RectBox | undefined;
        const esPrimeraPreguntaContinuacion = !esPrimera && mapaPagina.length === 0;
        const desplazamientoTextoPregunta = !esPrimera ? desplazamientoTextoPorGrapa : 0;
        const xTextoPreguntaRender = xTextoPregunta + desplazamientoTextoPregunta;
        const limiteDerechoPregunta = (esPrimeraPreguntaContinuacion ? xDerechaTextoContinuacion : xDerechaTexto)
          - desplazamientoTextoPregunta;
        const anchoTextoPreguntaActual = Math.max(60, limiteDerechoPregunta - xTextoPregunta);

        const alturaNecesaria = calcularAlturaPregunta(
          pregunta,
          limiteDerechoPregunta
        );
        if (cursorY - alturaNecesaria < alturaDisponibleMin) break;

        if (!preguntasDel) preguntasDel = numero;
        preguntasAl = numero;

        const estiloPregunta = coloresPregunta[(numero - 1) % coloresPregunta.length]!;
        // El reactivo completo es la unidad visual: un fondo tenue alternado
        // contiene enunciado, imagen y respuestas. El OMR permanece fuera de
        // esta tarjeta, con fondo blanco para proteger su lectura.
        // Los bbox de texto parten de la línea base; reservar el interlineado
        // superior más una holgura corta evita que el filete punteado quede
        // pegado a los ascendentes del primer renglón.
        const reservaSuperiorFondo = Math.max(2, lineaPregunta + 2.5);
        const altoFondoPregunta = Math.max(
          1,
          alturaNecesaria - obtenerSeparacionPregunta(pregunta) - (examen.totalPreguntas > 20 ? 0 : 1)
        );
        const fondoPregunta = {
          x: xTextoPreguntaRender - 2.5,
          y: yPreguntaTop - altoFondoPregunta,
          width: Math.max(20, limiteDerechoPregunta - xTextoPregunta + 4),
          height: altoFondoPregunta + reservaSuperiorFondo
        };
        // La candidata inline reserva blanco impreso detrás del carril OMR:
        // los puntos de fondo pueden transparentarse desde el reverso y caer
        // dentro de la lectura de una burbuja aun cuando el panel local sea blanco.
        if (!omrEnLinea) {
          dibujarPatronPunteadoReactivo(page, fondoPregunta, estiloPregunta.acento);
          page.drawLine({
            start: { x: fondoPregunta.x + 2.2, y: fondoPregunta.y + fondoPregunta.height - 0.55 },
            end: { x: fondoPregunta.x + fondoPregunta.width, y: fondoPregunta.y + fondoPregunta.height - 0.55 },
            color: estiloPregunta.acento,
            thickness: 0.65,
            opacity: 0.42
          });
          dibujarLineaPunteada(
            page,
            { x: fondoPregunta.x + 1.1, y: fondoPregunta.y },
            { x: fondoPregunta.x + 1.1, y: fondoPregunta.y + fondoPregunta.height },
            estiloPregunta.acento,
            0.7,
            0.55
          );
        }
        const wNum = anchoInsigniaPregunta;
        const xNum = xNumeroPregunta + desplazamientoTextoPregunta;
        // En la primera pregunta de una continuación horizontal el texto
        // empieza debajo de la zona segura superior, pero el fiducial de la
        // esquina ocupa todavía parte de esa banda. Bajar solo la insignia
        // evita que la cubra sin desplazar el bloque tipográfico completo.
        const yNum = cursorY - 1 - (esPrimeraPreguntaContinuacion && omrEsquemaHorizontal ? 9 : 0);
        const fragmentoEnunciado = fragmentosEnunciadoPendientes.get(pregunta.id);
        if (!fragmentoEnunciado || fragmentoEnunciado.lineasImpresas === 0) {
          const cajaNumero = dibujarInsigniaNumeroPregunta(
            page,
            numero,
            xNum,
            yNum,
            wNum,
            fuenteBold,
            estiloPregunta.acento,
            colorPrimario
          );
          questionPromptNumberBoxes.push({ id: `numero-pregunta-${numero}`, numeroPregunta: numero, ...cajaNumero });
          questionTextInkBoxes.push({ id: `numero-${numero}`, ...cajaNumero });
        }
        const emb = imagenesPregunta.get(pregunta.id);
        const layoutImagen = calcularLayoutImagen(emb, anchoTextoPreguntaActual);
        const anchoEnunciado = layoutImagen?.lateral
          ? layoutImagen.anchoTexto
          : anchoTextoPreguntaActual;
        const lineasEnunciadoCompletas = fragmentoEnunciado?.lineas ?? envolverTextoMixto({
          texto: quitarPrefijoReactivo(pregunta.enunciado, numero),
          maxWidth: anchoEnunciado,
          fuente,
          fuenteBold,
          fuenteItalica: fuenteItalica,
          fuenteMono,
          sizeTexto: sizePregunta,
          sizeCodigoInline,
          sizeCodigoBloque,
          lineHeightTexto: lineaPregunta,
          lineHeightCodigo: lineaCodigoBloque
        });
        const lineasEnunciado = fragmentoEnunciado
          ? lineasEnunciadoCompletas.slice(fragmentoEnunciado.lineasImpresas)
          : lineasEnunciadoCompletas;
        const altoEnunciado = lineasEnunciado.reduce((total, linea) => total + linea.lineHeight, 0);
        const interlineadoUltimoEnunciado = lineasEnunciado[lineasEnunciado.length - 1]?.lineHeight ?? lineaPregunta;
        // La línea inferior del enunciado no debe rozar los descendentes del
        // último renglón. El pequeño margen superior mantiene la misma lectura
        // cuando el filete superior del fondo queda cerca del primer renglón.
        const separacionPreguntaRespuesta = Math.max(1, sizePregunta * 0.08);
        const separacionSuperiorCajaPregunta = 3.5;
        const cajaPregunta: RectBox = {
          x: xTextoPreguntaRender - 2.5,
          // El borde inferior se calcula desde la última línea real del
          // enunciado, no desde la base de la primera opción. Así queda en la
          // franja libre entre ambos bloques y no atraviesa sus glifos.
          y: yPreguntaTop - altoEnunciado + interlineadoUltimoEnunciado - separacionPreguntaRespuesta,
          width: Math.max(30, anchoEnunciado + 2.5),
          height: Math.max(
            4,
            altoEnunciado - interlineadoUltimoEnunciado + separacionPreguntaRespuesta + separacionSuperiorCajaPregunta
          )
        };
        if (lineasEnunciado.length > 0) {
          assertRectDentroPagina(cajaPregunta, `caja de pregunta ${numero}`);
          page.drawRectangle({
            ...cajaPregunta,
            color: rgb(1, 1, 1),
            // El enunciado necesita una superficie claramente distinta de las
            // opciones; la opacidad alta mantiene legible el texto sin cubrirlo.
            opacity: 0.84,
            borderWidth: 0
          });
          // El borde superior se omite deliberadamente: no hay una banda libre
          // entre reactivos consecutivos y colocarla allí podría atravesar el
          // último renglón de la pregunta anterior. Los laterales y el borde
          // inferior delimitan el enunciado sin cruzar ningún glifo.
          dibujarCajaPunteada(page, cajaPregunta, estiloPregunta.acento, false);
          questionPromptBoxes.push({ id: `caja-pregunta-${numero}`, ...cajaPregunta });
        }
        const minLocalEnunciado = Math.max(
          (omrEsquemaHorizontal ? 10.1 : 12.8) * fontScale,
          sizePregunta * 1.18
        ) * lineSpacing;
        for (const linea of lineasEnunciado) {
          minLineHeightApplied = Math.min(minLineHeightApplied, linea.lineHeight);
          if (linea.lineHeight + 0.001 < minLocalEnunciado) {
            lineHeightViolations.push({
              pagina: numeroPagina,
              preguntaId: pregunta.id,
              lineHeight: linea.lineHeight,
              min: minLocalEnunciado
            });
          }
        }
        cursorY = dibujarLineasMixtas({
          page,
          lineas: lineasEnunciado,
          x: xTextoPreguntaRender,
          y: cursorY,
          colorTexto: colorEnunciado,
          registrarRuns: (run) => {
            textRunsPregunta.push(run);
            textRunsEnunciado.push(run);
          }
        });

        if (emb) {
          const w = layoutImagen?.width ?? emb.width;
          const h = layoutImagen?.height ?? emb.height;
          const x = layoutImagen?.lateral
            ? xTextoPreguntaRender + layoutImagen.anchoTexto + separacionColumnaImagen
            : xTextoPreguntaRender;
          const y = layoutImagen?.lateral
            ? yPreguntaTop - h
            : cursorY - h;
          imagenPregunta = { x, y, width: w, height: h };
          page.drawImage(emb.image, imagenPregunta);
          cursorY = layoutImagen?.lateral
            ? Math.min(cursorY, yPreguntaTop - h) - separacionImagenOpciones
            : cursorY - h - separacionImagenOpciones;
        }

        const ordenOpcionesCompletas = examen.mapaVariante.ordenOpcionesPorPregunta[pregunta.id] ?? [0, 1, 2, 3, 4];
        const opcionesYaImpresas = fragmentosOpcionesPendientes.get(pregunta.id) ?? 0;
        const ordenOpciones = ordenOpcionesCompletas.slice(opcionesYaImpresas);
        const layoutOpciones = obtenerLayoutOpciones(
          pregunta,
          limiteDerechoPregunta,
          ordenOpciones,
          ordenOpcionesCompletas
        );
        const { columnas, porColumna, gutterCols, colWidth } = layoutOpciones;
        const anchoOpcionesTotal = Math.max(80, limiteDerechoPregunta - xTextoPregunta);
        const xCols = Array.from({ length: columnas }, (_valor, idx) => xTextoPreguntaRender + idx * (colWidth + gutterCols));
        const prefixWidth = fuenteBold.widthOfTextAtSize('E) ', sizeOpcion) + 3;

        const yInicioOpciones = cursorY - separacionEnunciadoOpciones;
        // Las respuestas reciben una banda propia, ligeramente diferenciada
        // del enunciado. Se dibuja antes del texto y no cambia la geometría,
        // por lo que no reduce capacidad ni altera el ROI OMR.
        const fondoRespuestas: RectBox = {
          x: xTextoPreguntaRender - 2.5,
          y: yInicioOpciones - layoutOpciones.alturaGrid - 0.8,
          width: Math.max(30, anchoOpcionesTotal + 2.5),
          height: layoutOpciones.alturaGrid + 2.2
        };
        if (!omrEnLinea) {
          page.drawRectangle({
            ...fondoRespuestas,
            color: rgb(1, 1, 1),
            opacity: 0.28,
            borderWidth: 0
          });
          dibujarPatronPunteadoReactivo(page, fondoRespuestas, estiloPregunta.acento);
        }

        const opcionesOmr: Array<{
          letra: string;
          x: number;
          y: number;
          radio?: number;
          labelBounds?: { x: number; y: number; width: number; height: number };
        }> = [];

        const opcionesCompactas = 'compacto' in layoutOpciones && layoutOpciones.compacto === true;
        const dibujarEtiquetaInciso = (etiqueta: string, x: number, y: number) => {
          const estiloEtiqueta = {
            size: Math.min(sizeOpcion, 8.2),
            font: fuenteBold,
          // Las etiquetas de inciso pueden quedar a pocos puntos de una
          // burbuja inline; usar el tono editorial oscuro y neutro evita que
          // un acento cromático saturado se filtre al ROI OMR al rasterizar.
          color: colorPrimario
          } as const;
          dibujarTextoConPesoVisual(page, etiqueta, { x, y, ...estiloEtiqueta }, true);
          const altoEtiqueta = Math.max(estiloEtiqueta.size * 1.18, estiloEtiqueta.size + 1);
          textRunsPregunta.push({
            tipo: 'texto',
            fuente: FUENTE_ECOFONT_FAMILIA,
            size: estiloEtiqueta.size,
            lineHeight: altoEtiqueta,
            bbox: {
              x,
              y,
              width: fuenteBold.widthOfTextAtSize(etiqueta, estiloEtiqueta.size),
              height: altoEtiqueta
            }
          });
        };
        if (opcionesCompactas) {
          const lineasFlujo: LineaSegmentos[] = 'lineasFlujo' in layoutOpciones
            ? (layoutOpciones as { lineasFlujo: LineaSegmentos[] }).lineasFlujo
            : [];
          dibujarLineasMixtas({
            page,
            lineas: lineasFlujo,
            x: xTextoPreguntaRender,
            y: yInicioOpciones,
            colorTexto: colorTinta,
            registrarRuns: (run) => textRunsPregunta.push(run)
          });
        } else {
        const itemsCols = Array.from({ length: columnas }, () => [] as Array<{ indiceOpcion: number; letra: string }>);
        ordenOpciones.forEach((indiceOpcion, indice) => {
          itemsCols[indice % columnas]?.push({
            indiceOpcion,
          letra: String.fromCharCode(65 + ordenOpcionesCompletas.indexOf(indiceOpcion))
          });
        });

        const opcionesRender = itemsCols.map((items) => items.map((item) => {
          const opcion = pregunta.opciones[item.indiceOpcion];
          const textoOpcion = compactarOpcionBancoParaPdf(opcion?.texto);
          const textoLimpio = sanitizarTextoPdf(textoOpcion);
          const lineasOpcion = envolverTextoMixto({
            texto: textoLimpio,
            maxWidth: Math.max(30, colWidth - prefixWidth - (omrEnLinea ? omrRadio * 2 + mmAPuntos(3) : 0)),
            fuente,
            fuenteBold,
            fuenteItalica: fuenteItalica,
            fuenteMono,
            sizeTexto: sizeOpcion,
            sizeCodigoInline: Math.min(sizeCodigoInline, sizeOpcion),
            sizeCodigoBloque,
            lineHeightTexto: lineaOpcion,
            lineHeightCodigo: lineaCodigoBloque
          });
          const minLocalOpcion = Math.max(
            (omrEsquemaHorizontal ? 8.5 : 11) * fontScale,
            sizeOpcion * 1.18
          ) * lineSpacing;
          for (const linea of lineasOpcion) {
            minLineHeightApplied = Math.min(minLineHeightApplied, linea.lineHeight);
            if (linea.lineHeight + 0.001 < minLocalOpcion) {
              lineHeightViolations.push({
                pagina: numeroPagina,
                preguntaId: pregunta.id,
                lineHeight: linea.lineHeight,
                min: minLocalOpcion
              });
            }
          }
          const altoTextoOpcion = lineasOpcion.reduce((acc, linea) => acc + linea.lineHeight, 0);
          const altoFilaOpcion = Math.max(
            alturaMinimaFilaOpcion,
            altoTextoOpcion + rellenoVerticalOpcion,
            omrEnLinea ? Math.max(omrRadio * 2, 10.5 * MM_A_PUNTOS) : 0
          );
          return { item, lineasOpcion, altoFilaOpcion };
        }));
        const alturasFilas = Array.from({ length: porColumna }, (_valor, indiceFila) => Math.max(
          alturaMinimaFilaOpcion,
          ...opcionesRender.map((col) => col[indiceFila]?.altoFilaOpcion ?? 0)
        ));
        let yFilaGrid = yInicioOpciones;

        const dibujarItem = (
          xCol: number,
          yLocal: number,
          altoFilaCompartida: number,
          indiceFila: number,
          render: { item: { indiceOpcion: number; letra: string }; lineasOpcion: LineaSegmentos[]; altoFilaOpcion: number }
        ) => {
          const { item, lineasOpcion, altoFilaOpcion } = render;
          const yTexto = yLocal - Math.max(0, (altoFilaCompartida - altoFilaOpcion) / 2);
          // El fondo alternado ya fue dibujado para todo el reactivo; no se
          // generan tarjetas independientes para cada respuesta.
          const xInciso = xCol + (omrEnLinea ? omrRadio * 2 + mmAPuntos(3) : 0);
          if (omrEnLinea) {
            const xBurbuja = xCol + omrRadio;
            const yBurbuja = yTexto + sizeOpcion * 0.42;
            const cajaBurbuja: RectBox = {
              x: xBurbuja - omrRadio,
              y: yBurbuja - omrRadio,
              width: omrRadio * 2,
              height: omrRadio * 2
            };
            assertRectDentroPagina(cajaBurbuja, `burbuja inline ${item.letra} de pregunta ${pregunta.id}`);
            page.drawCircle({
              x: xBurbuja,
              y: yBurbuja,
              size: omrRadio,
              borderWidth: perfilOmr.bubbleStrokePt ?? perfilOmr.burbujaStroke,
              borderColor: rgb(0, 0, 0)
            });
            const anchoEtiqueta = fuenteBold.widthOfTextAtSize(`${item.letra})`, Math.min(sizeOpcion, 8.2));
            opcionesOmr.push({
              letra: item.letra,
              x: xBurbuja,
              y: yBurbuja,
              radio: omrRadio,
              labelBounds: { x: xInciso, y: yTexto, width: anchoEtiqueta, height: Math.max(Math.min(sizeOpcion, 8.2) * 1.18, Math.min(sizeOpcion, 8.2) + 1) }
            });
          }
          dibujarEtiquetaInciso(`${item.letra})`, xInciso, yTexto);
          const yFinal = dibujarLineasMixtas({
            page,
            lineas: lineasOpcion,
            x: xInciso + prefixWidth,
            y: yTexto,
            colorTexto: colorTinta,
            registrarRuns: (run) => textRunsPregunta.push(run)
          });
          // Reservar una holgura explicita evita que las tarjetas consecutivas
          // se toquen cuando una opcion ocupa varias lineas. El planificador
          // usa la misma altura de texto y conserva el ritmo vertical.
          return yFinal - separacionTarjetaOpcion;
        };

        for (let indiceFila = 0; indiceFila < porColumna; indiceFila += 1) {
          const altoFilaCompartida = alturasFilas[indiceFila] ?? 0;
          const celdasFila = opcionesRender.filter((col) => Boolean(col[indiceFila]));
          for (let idxCol = 0; idxCol < opcionesRender.length; idxCol += 1) {
            const render = opcionesRender[idxCol]?.[indiceFila];
            if (!render) continue;
            const xCelda = celdasFila.length === 1
              ? xTextoPreguntaRender + (anchoOpcionesTotal - colWidth) / 2
              : (xCols[idxCol] ?? xTextoPreguntaRender);
            dibujarItem(
              xCelda,
              yFilaGrid,
              altoFilaCompartida,
              indiceFila,
              render
            );
          }
          yFilaGrid -= altoFilaCompartida + separacionTarjetaOpcion;
        }
        }
        const letras = letrasOmr;
        let cajaOmrPregunta: RectBox;
        let etiquetaBordeInferiorGapOmr: number | undefined;
        let fiducialesOmrPregunta: NonNullable<PaginaOmr['preguntas'][number]['fiduciales']> | undefined;
        if (omrEnLinea) {
          if (opcionesOmr.length !== letras.length) {
            throw new Error(`Layout invalido: faltan burbujas inline para la pregunta ${numero}`);
          }
          const left = Math.min(...opcionesOmr.map((item) => item.x - omrRadio));
          const right = Math.max(...opcionesOmr.map((item) => item.x + omrRadio));
          const bottom = Math.min(...opcionesOmr.map((item) => item.y - omrRadio));
          const top = Math.max(...opcionesOmr.map((item) => item.y + omrRadio));
          cajaOmrPregunta = { x: left, y: bottom, width: right - left, height: top - bottom };
          assertRectDentroPagina(cajaOmrPregunta, `caja de burbujas inline de la pregunta ${numero}`);
        } else {
        // En una continuación, el primer reactivo usa el ancho izquierdo para
        // no invadir el QR. Su panel OMR, sin embargo, cabe en la columna
        // derecha justo debajo del QR. Colocarlo allí evita añadir una altura
        // artificial debajo de las opciones y mejora el reparto entre páginas.
        const panelOmrLateralContinuacion = esPrimeraPreguntaContinuacion;
        const yPrimeraBurbujaLateral = rectQr.y - separacionQrPanelOmrContinuacion - omrRadio - omrMargenSuperior;
        const yPrimeraBurbujaBase = panelOmrLateralContinuacion
          ? yPrimeraBurbujaLateral
          // El panel normal comparte la franja de opciones, pero no debe
          // colgar por debajo del margen seguro cuando el último reactivo de
          // la hoja queda cerca del pie. Subirlo 6 pt mantiene asociación
          // visual, sin alterar radio, paso ni quiet zones.
          : yInicioOpciones - perfilOmr.omrHeaderGap - 4 + (perfilCompactoCapacidadAlta ? 12 : 0);
        const pasoBurbujaVertical = omrPasoY;
        const topBase = yPrimeraBurbujaBase + omrRadio + omrMargenSuperior;
        const panelAnterior = omrEsquemaHorizontal
          ? omrPanelBoxes[omrPanelBoxes.length - 1]
          : undefined;
        // Cada panel conserva una separación mínima respecto al anterior. La
        // corrección se calcula con la geometría efectiva, por lo que también
        // cubre continuaciones, textos de distinta altura y redondeos de la
        // retícula sin recurrir a desplazamientos fijos.
        const desplazamientoPanelPorColision = panelAnterior
          ? Math.max(0, topBase - (panelAnterior.y - separacionPanelOmr))
          : 0;
        let yPrimeraBurbuja = yPrimeraBurbujaBase - desplazamientoPanelPorColision;
        // El cálculo tipográfico puede dejar el último panel horizontal unos
        // puntos por debajo del margen seguro porque su etiqueta inferior
        // tiene una reserva propia. Subir únicamente el panel conserva el
        // texto y evita que la impresora recorte la fila OMR.
        const bottomCalculado = yPrimeraBurbuja
          - (omrEsquemaHorizontal ? 0 : (letras.length - 1) * pasoBurbujaVertical)
          - omrRadio
          - omrMargenInferior;
        if (bottomCalculado < alturaDisponibleMin) {
          yPrimeraBurbuja += alturaDisponibleMin - bottomCalculado;
        }
        const top = yPrimeraBurbuja + omrRadio + omrMargenSuperior;
        const bottom = omrEsquemaHorizontal
          ? yPrimeraBurbuja - omrRadio - omrMargenInferior
          : yPrimeraBurbuja - (letras.length - 1) * pasoBurbujaVertical - omrRadio - omrMargenInferior;
        const hCaja = Math.max(22, top - bottom);
        const panelPad = perfilOmr.omrPanelPadding;
        const xPanel = xColRespuesta;
        const panelRect: RectBox = {
          x: xPanel,
          y: bottom,
          width: anchoColRespuesta,
          height: hCaja
        };
        cajaOmrPregunta = panelRect;
        const panelOuterRect: RectBox = {
          x: xPanel - panelPad,
          y: bottom - panelPad,
          width: anchoColRespuesta + panelPad * 2,
          height: hCaja + panelPad * 2
        };
        assertRectDentroPagina(panelOuterRect, `halo-omr-pregunta-${numero}`);
        if (esPrimeraPreguntaContinuacion && rectInterseca(panelOuterRect, rectQr)) {
          throw new Error(`Layout invalido: el primer panel OMR de la pagina ${numeroPagina} invade el QR`);
        }
        if (panelOuterRect.x < margen + 3.5 || panelOuterRect.x + panelOuterRect.width > ANCHO_CARTA - margen - 3.5) {
          throw new Error(`Layout invalido: panel OMR ${numero} invade el marco imprimible`);
        }
        omrPanelBoxes.push({ id: `omr-${numero}`, ...panelOuterRect });

        if (panelPad > 0) {
          page.drawRectangle({
            ...panelOuterRect,
            color: rgb(1, 1, 1)
          });
        }
        page.drawRectangle({
          ...panelRect,
          borderWidth: perfilOmr.omrBoxBorderWidth,
          borderColor: colorBordeOmr,
          color: colorPanelOmr
        });
        assertRectDentroPagina(
          panelRect,
          `omr-pregunta-${numero}`
        );
        if (panelRect.y < alturaDisponibleMin - 0.01) {
          throw new Error(
            `Layout invalido: el panel OMR ${numero} invade la zona segura inferior de la pagina ${numeroPagina}`
          );
        }

        const hTag = perfilNumeroOmrExterior ? 0 : perfilOmr.omrTagHeight;
        const wTag = perfilOmr.omrTagWidth;
        // El fiducial superior izquierdo ocupa la esquina del panel. Separar
        // la etiqueta del borde evita que el cuadrado se lea como un símbolo
        // pegado al número del reactivo al rasterizar a baja resolución.
        // El fiducial reforzado necesita una reserva horizontal mayor; mover
        // la insignia unos puntos evita invadir su quiet zone sin acercarla
        // al borde derecho del panel.
        const xTag = xPanel + 13;
        // El borde superior del panel es una reserva real: colocar aquí la
        // insignia deja la holgura completa de la banda antes de la burbuja,
        // incluso si sus proyecciones horizontales coinciden.
        const yTag = omrEsquemaHorizontal ? top - hTag : yPrimeraBurbuja + omrRadio + 3;
        const cajaNumeroOmr: RectBox = {
          x: xTag,
          y: yTag,
          width: perfilNumeroOmrExterior ? 0 : wTag,
          height: hTag
        };
        assertRectContenida(cajaNumeroOmr, panelRect, `insignia numerica OMR de la pregunta ${numero}`);
        // Los números van fuera de la retícula en perfiles compactos para
        // preservar la lectura OMR.
        if (perfilNumeroOmrExterior) {
          // Se dibujan después de validar texto, burbujas y fiduciales.
        } else if (this.perfilLayout.usarEtiquetaOmrSolida) {
          page.drawRectangle({ x: xTag, y: yTag, width: wTag, height: hTag, color: colorNegroLectura, opacity: 0.9 });
          for (const punto of [
            { x: xTag + 2.1, y: yTag + 2.1 },
            { x: xTag + wTag - 2.1, y: yTag + hTag - 2.1 }
          ]) {
            page.drawCircle({ x: punto.x, y: punto.y, size: 0.3, color: rgb(1, 1, 1), opacity: 0.18 });
          }
          const anchoNumero = fuenteBold.widthOfTextAtSize(String(numero), perfilOmr.omrTagFontSize);
          page.drawText(String(numero), {
            x: xTag + Math.max(0.8, (wTag - anchoNumero) / 2),
            y: yTag + Math.max(0.4, (hTag - perfilOmr.omrTagFontSize) / 2),
            size: perfilOmr.omrTagFontSize,
            font: fuenteBold,
            color: rgb(1, 1, 1)
          });
          page.drawText(String(numero), {
            x: xTag + Math.max(0.8, (wTag - anchoNumero) / 2) + 0.18,
            y: yTag + Math.max(0.4, (hTag - perfilOmr.omrTagFontSize) / 2),
            size: perfilOmr.omrTagFontSize,
            font: fuenteBold,
            color: rgb(1, 1, 1)
          });
        } else {
          // El número queda directamente sobre el fondo del panel: la caja
          // se conserva solo como reserva lógica para proteger la burbuja,
          // pero ya no se imprime su rectángulo.
          const anchoNumero = fuenteBold.widthOfTextAtSize(String(numero), perfilOmr.omrTagFontSize);
          page.drawText(String(numero), {
            x: xTag + Math.max(0.8, (wTag - anchoNumero) / 2),
            y: yTag + Math.max(0.4, (hTag - perfilOmr.omrTagFontSize) / 2),
            size: perfilOmr.omrTagFontSize,
            font: fuenteBold,
            color: colorNegroLectura
          });
          page.drawText(String(numero), {
            x: xTag + Math.max(0.8, (wTag - anchoNumero) / 2) + 0.18,
            y: yTag + Math.max(0.4, (hTag - perfilOmr.omrTagFontSize) / 2),
            size: perfilOmr.omrTagFontSize,
            font: fuenteBold,
            color: colorNegroLectura
          });
        }

        // No se imprime una etiqueta auxiliar dentro del ROI OMR. La leyenda
        // `RESP.` competía con la primera fila de burbujas al rasterizar y no
        // aporta información necesaria para detectar ni calificar respuestas.

        const etiquetaAnchoMax = etiquetaAnchoMaxOmr;
        const diametroBurbuja = diametroBurbujaOmr;
        const etiquetaGapBurbuja = omrEsquemaHorizontal ? 1.2 : omrEtiquetaGap;
        // Mantener las letras separadas del círculo y del borde inferior sin
        // aumentar la caja OMR: el panel debe seguir siendo compacto y la
        // etiqueta debe conservar una reserva visible al rasterizar.
        const etiquetaOmrOffsetVertical = omrEsquemaHorizontal ? 6.8 : 8.5;
        etiquetaBordeInferiorGapOmr = omrMargenInferior - etiquetaOmrOffsetVertical;
        const xBurbujaBase = omrEsquemaHorizontal
          ? xPanel + (anchoColRespuesta - (letras.length - 1) * omrPasoX) / 2
          : xPanel + Math.max(
              omrMargenHorizontal + etiquetaAnchoMax + etiquetaGapBurbuja + omrRadio,
              anchoColRespuesta * 0.48
            );
        const cajasBurbujas: RectBox[] = [];
        const cajasEtiquetasOmr: RectBox[] = [];
        for (let idx = 0; idx < letras.length; idx += 1) {
          const letra = letras[idx];
          const xBurbuja = omrEsquemaHorizontal
            ? xBurbujaBase + idx * omrPasoX
            : xBurbujaBase;
          const yBurbuja = omrEsquemaHorizontal
            ? yPrimeraBurbuja
            : yPrimeraBurbuja - idx * pasoBurbujaVertical;
          const tamanoEtiquetaOmr = omrEsquemaHorizontal ? 5 : 6.8;
          const etiquetaAncho = fuente.widthOfTextAtSize(letra, tamanoEtiquetaOmr);
          if (xBurbuja - omrRadio < xPanel || xBurbuja + omrRadio > xPanel + anchoColRespuesta) {
            throw new Error(`Layout invalido: opcion OMR ${letra} fuera del panel de la pregunta ${numero}`);
          }
          const cajaBurbuja: RectBox = {
            x: xBurbuja - omrRadio,
            y: yBurbuja - omrRadio,
            width: diametroBurbuja,
            height: diametroBurbuja
          };
          if (rectInterseca(cajaNumeroOmr, cajaBurbuja)) {
            throw new Error(`Layout invalido: la insignia numerica invade la burbuja ${letra} de la pregunta ${numero}`);
          }
          assertRectContenida(cajaBurbuja, panelRect, `burbuja ${letra} de la pregunta ${numero}`);
          const cajaEtiqueta: RectBox = omrEsquemaHorizontal
            ? {
                x: xBurbuja - etiquetaAncho / 2,
                y: yBurbuja - omrRadio - etiquetaOmrOffsetVertical,
                width: etiquetaAncho,
                height: tamanoEtiquetaOmr + 1
              }
            : {
                x: xBurbuja - omrRadio - etiquetaGapBurbuja - etiquetaAncho,
                y: yBurbuja - 2.4,
                width: etiquetaAncho,
                height: 6.8 + 1
              };
          assertRectContenida(cajaEtiqueta, panelRect, `etiqueta ${letra} de la pregunta ${numero}`);
          cajasEtiquetasOmr.push(cajaEtiqueta);
          if (cajasBurbujas.some((anterior) => rectInterseca(anterior, cajaBurbuja))) {
            throw new Error(`Layout invalido: burbujas OMR superpuestas en la pregunta ${numero}`);
          }
          cajasBurbujas.push(cajaBurbuja);
          page.drawCircle({
            x: xBurbuja,
            y: yBurbuja,
            size: omrRadio,
            borderWidth: perfilOmr.bubbleStrokePt ?? perfilOmr.burbujaStroke,
            borderColor: rgb(0, 0, 0)
          });
          page.drawText(letra, {
            x: omrEsquemaHorizontal ? xBurbuja - etiquetaAncho / 2 : xBurbuja - omrRadio - etiquetaGapBurbuja - etiquetaAncho,
            y: omrEsquemaHorizontal ? yBurbuja - omrRadio - etiquetaOmrOffsetVertical : yBurbuja - 2.4,
            size: tamanoEtiquetaOmr,
            font: fuente,
            color: colorTinta
          });
          opcionesOmr.push({ letra, x: xBurbuja, y: yBurbuja, radio: omrRadio, labelBounds: cajaEtiqueta });
        }
        for (const cajaEtiqueta of cajasEtiquetasOmr) {
          if (cajasBurbujas.some((cajaBurbuja) => rectInterseca(cajaEtiqueta, cajaBurbuja))) {
            throw new Error(`Layout invalido: una etiqueta OMR invade una burbuja de la pregunta ${numero}`);
          }
        }

        const fidSize = perfilOmr.fiducialSize;
        const fidMargin = Math.max(1.2, perfilOmr.fiducialMargin);
        const halfFid = fidSize / 2;
        // El quiet zone tambien ocupa tinta/espacio: el centro debe
        // calcularse a partir de ambos, no solo del tamano del fiducial.
        const fidEdgeInset = halfFid + perfilOmr.fiducialQuietZone + fidMargin;
        const xFid = xPanel + fidEdgeInset;
        const xFidRight = xPanel + anchoColRespuesta - fidEdgeInset;
        const yFidTop = top - fidEdgeInset;
        const yFidBottom = bottom + fidEdgeInset;
        if (yFidBottom >= yFidTop) {
          throw new Error(`Layout invalido: fiduciales invertidos en pregunta ${numero}`);
        }
        dibujarFiducialOmr(page, xFid, yFidTop, fidSize, perfilOmr.fiducialQuietZone);
        dibujarFiducialOmr(page, xFid, yFidBottom, fidSize, perfilOmr.fiducialQuietZone);
        dibujarFiducialOmr(page, xFidRight, yFidTop, fidSize, perfilOmr.fiducialQuietZone);
        dibujarFiducialOmr(page, xFidRight, yFidBottom, fidSize, perfilOmr.fiducialQuietZone);

        const cajasQuietFiduciales = [
          { x: xFid - halfFid - perfilOmr.fiducialQuietZone, y: yFidTop - halfFid - perfilOmr.fiducialQuietZone, width: fidSize + perfilOmr.fiducialQuietZone * 2, height: fidSize + perfilOmr.fiducialQuietZone * 2 },
          { x: xFid - halfFid - perfilOmr.fiducialQuietZone, y: yFidBottom - halfFid - perfilOmr.fiducialQuietZone, width: fidSize + perfilOmr.fiducialQuietZone * 2, height: fidSize + perfilOmr.fiducialQuietZone * 2 },
          { x: xFidRight - halfFid - perfilOmr.fiducialQuietZone, y: yFidTop - halfFid - perfilOmr.fiducialQuietZone, width: fidSize + perfilOmr.fiducialQuietZone * 2, height: fidSize + perfilOmr.fiducialQuietZone * 2 },
          { x: xFidRight - halfFid - perfilOmr.fiducialQuietZone, y: yFidBottom - halfFid - perfilOmr.fiducialQuietZone, width: fidSize + perfilOmr.fiducialQuietZone * 2, height: fidSize + perfilOmr.fiducialQuietZone * 2 }
        ];
        if (perfilNumeroOmrExterior) {
          const sizeNumeroPanel = 5;
          const anchoNumeroPanel = fuenteBold.widthOfTextAtSize(String(numero), sizeNumeroPanel);
          const xNumeroPanel = xPanel - anchoNumeroPanel - 8;
          const yNumeroPanel = yPrimeraBurbuja - sizeNumeroPanel / 2;
          const cajaNumeroPanel: RectBox = {
            x: xNumeroPanel,
            y: yNumeroPanel,
            width: anchoNumeroPanel,
            height: sizeNumeroPanel
          };
          assertRectDentroPagina(cajaNumeroPanel, `numero de pregunta OMR ${numero}`);
          if (cajaNumeroPanel.x + cajaNumeroPanel.width >= panelRect.x) {
            throw new Error(`Layout invalido: el numero ${numero} invade el panel OMR`);
          }
          if (textRunsPregunta.some((run) => rectInterseca(run.bbox, cajaNumeroPanel))) {
            throw new Error(`Layout invalido: el numero ${numero} invade el texto de su pregunta`);
          }
          for (const [indiceFid, cajaFid] of cajasQuietFiduciales.entries()) {
            if (rectInterseca(cajaNumeroPanel, cajaFid)) {
              throw new Error(`Layout invalido: el numero ${numero} invade la quiet zone del fiducial ${indiceFid + 1}`);
            }
          }
          if (cajasBurbujas.some((cajaBurbuja) => rectInterseca(cajaNumeroPanel, cajaBurbuja))) {
            throw new Error(`Layout invalido: el numero ${numero} invade una burbuja OMR`);
          }
          page.drawText(String(numero), {
            x: xNumeroPanel,
            y: yNumeroPanel,
            size: sizeNumeroPanel,
            font: fuenteBold,
            color: colorNegroLectura
          });
          omrQuestionNumberBoxes.push({ id: `numero-omr-${numero}`, numeroPregunta: numero, ...cajaNumeroPanel });
        }
        for (const [indiceFid, cajaFid] of cajasQuietFiduciales.entries()) {
          assertRectContenida(cajaFid, panelRect, `quiet zone fiducial ${indiceFid + 1} de la pregunta ${numero}`);
          if (rectInterseca(cajaNumeroOmr, cajaFid)) {
            throw new Error(`Layout invalido: la insignia numerica invade la quiet zone del fiducial ${indiceFid + 1} de la pregunta ${numero}`);
          }
          if (cajasBurbujas.some((cajaBurbuja) => rectInterseca(cajaBurbuja, cajaFid))) {
            throw new Error(`Layout invalido: una burbuja invade la quiet zone de un fiducial en la pregunta ${numero}`);
          }
        }

        if (imagenPregunta) {
          assertRectDentroPagina(imagenPregunta, `imagen de pregunta ${numero}`);
          for (const run of textRunsPregunta) {
            if (rectInterseca(run.bbox, imagenPregunta)) {
              collisionBoxes.push({ pagina: numeroPagina, a: `texto-${numero}`, b: `imagen-${numero}` });
            }
          }
        }
        for (const run of textRunsPregunta) {
          if (rectInterseca(run.bbox, panelRect)) {
            collisionBoxes.push({ pagina: numeroPagina, a: `texto-${numero}`, b: `omr-${numero}` });
          }
        }
        for (const run of textRunsPregunta) {
          if (!textRunsEnunciado.includes(run) && rectInterseca(run.bbox, cajaPregunta)) {
            collisionBoxes.push({ pagina: numeroPagina, a: `respuestas-${numero}`, b: `caja-pregunta-${numero}` });
          }
        }
        if (rectInterseca(cajaPregunta, panelOuterRect)) {
          collisionBoxes.push({ pagina: numeroPagina, a: `caja-pregunta-${numero}`, b: `omr-${numero}` });
        }
        if (rectInterseca(fondoPregunta, panelOuterRect)) {
          collisionBoxes.push({ pagina: numeroPagina, a: `fondo-pregunta-${numero}`, b: `omr-${numero}` });
        }
        if (rectInterseca(fondoRespuestas, panelOuterRect)) {
          collisionBoxes.push({ pagina: numeroPagina, a: `fondo-respuestas-${numero}`, b: `omr-${numero}` });
        }
        for (const previo of omrPanelBoxes) {
          if (omrEsquemaHorizontal && previo.id !== `omr-${numero}` && rectInterseca(previo, panelOuterRect)) {
            collisionBoxes.push({ pagina: numeroPagina, a: previo.id, b: `omr-${numero}` });
          }
        }
        questionTextInkBoxes.push(...textRunsPregunta.map((run, index) => ({ id: `texto-${numero}-${index + 1}`, ...run.bbox })));
        if (imagenPregunta) questionTextInkBoxes.push({ id: `imagen-${numero}`, ...imagenPregunta });
        if (collisionBoxes.length > 0) {
          const detalle = collisionBoxes.map((colision) => `${colision.a}<->${colision.b}`).join(', ');
          throw new Error(`Layout invalido: colisiones en la pregunta ${numero} de la pagina ${numeroPagina}: ${detalle}`);
        }
        fiducialesOmrPregunta = {
          leftTop: { x: xFid, y: yFidTop },
          leftBottom: { x: xFid, y: yFidBottom },
          rightTop: { x: xFidRight, y: yFidTop },
          rightBottom: { x: xFidRight, y: yFidBottom }
        };
        }
        // El planificador reserva el máximo entre el flujo de texto y el panel
        // OMR. Reusar la altura planificada mantiene ambos carriles en la
        // misma retícula y evita que la altura menor del texto acumule deriva.
        const separacionPreguntaActual = obtenerSeparacionPregunta(pregunta) + (examen.totalPreguntas > 20 ? 0 : 1);
        const alturaPlanificadaActual = planPagina[mapaPagina.length]?.altura;
        if (!Number.isFinite(alturaPlanificadaActual) || alturaPlanificadaActual <= 0) {
          throw new Error(`Layout invalido: falta altura planificada para el reactivo ${numero}`);
        }
        cursorY = yPreguntaTop - alturaPlanificadaActual;
        page.drawLine({
          // La regla queda debajo de la siguiente línea base; con una
          // separación compacta no debe atravesar los ascendentes del próximo
          // enunciado.
          start: { x: xTextoPreguntaRender, y: cursorY - 3.2 },
          end: { x: limiteDerechoPregunta, y: cursorY - 3.2 },
          color: estiloPregunta.acento,
          thickness: 0.55
        });
        const yFinPregunta = cursorY + separacionPreguntaActual;

        indicePregunta += 1;
        const bboxPregunta = {
          x: xNumeroPregunta,
          y: yFinPregunta,
          width: xColRespuesta + anchoColRespuesta - xNumeroPregunta,
          height: Math.max(1, yPreguntaTop - yFinPregunta)
        };
        questionBlockBoxes.push({ id: `pregunta-${numero}`, ...bboxPregunta });
        questionBackgroundBoxes.push({ id: `fondo-pregunta-${numero}`, ...fondoPregunta });

        mapaPagina.push({
          numeroPregunta: numero,
          idPregunta: pregunta.id,
          bboxPregunta,
          opciones: opcionesOmr,
          textRuns: textRunsPregunta,
          imagen: imagenPregunta,
          imagenDisposicion: imagenPregunta
            ? (layoutImagen?.lateral ? 'lateral' : 'inferior')
            : undefined,
          imageRenderStatus: estadoImagenPregunta.get(pregunta.id),
          cajaOmr: cajaOmrPregunta,
          perfilOmr: {
            radio: omrRadio,
            pasoY: omrPasoY,
            pasoX: omrPasoX || pasoBurbujaX,
            cajaAncho: cajaOmrPregunta.width,
            orientacion: perfilOmr.orientacion,
            etiquetaBordeInferiorGap: etiquetaBordeInferiorGapOmr,
            ubicacion: omrEnLinea ? 'junto-a-opcion' : 'panel-separado'
          },
          fiduciales: fiducialesOmrPregunta
        });
        if (
          fragmentoEnunciado
          && fragmentoEnunciado.lineasImpresas >= fragmentoEnunciado.lineas.length
        ) {
          fragmentosEnunciadoPendientes.delete(pregunta.id);
        }
        fragmentosOpcionesPendientes.delete(pregunta.id);
      }

      // Si queda espacio para leer el inicio del siguiente enunciado, se
      // adelanta únicamente ese reactivo. Sus opciones permanecen junto a él
      // en la página destino, evitando separar enunciados consecutivos de sus
      // respectivas respuestas.
      if (!examen.layout.allowCapacityProbe && indicePregunta < preguntasOrdenadas.length) {
        const preguntaSiguiente = preguntasOrdenadas[indicePregunta];
        if (preguntaSiguiente && !imagenesPregunta.has(preguntaSiguiente.id)) {
          const numeroSiguiente = indicePregunta + 1;
          const estadoFragmento = fragmentosEnunciadoPendientes.get(preguntaSiguiente.id);
          const anchoContinuacion = Math.max(
            60,
            xDerechaTexto - desplazamientoTextoPorGrapa - xTextoPregunta
          );
          const lineasCompletas = estadoFragmento?.lineas ?? envolverTextoMixto({
            texto: quitarPrefijoReactivo(preguntaSiguiente.enunciado, numeroSiguiente),
            maxWidth: anchoContinuacion,
            fuente,
            fuenteBold,
            fuenteItalica,
            fuenteMono,
            sizeTexto: sizePregunta,
            sizeCodigoInline,
            sizeCodigoBloque,
            lineHeightTexto: lineaPregunta,
            lineHeightCodigo: lineaCodigoBloque
          });
          const lineasIniciales = estadoFragmento?.lineasImpresas ?? 0;
          const disponibles = lineasCompletas.slice(lineasIniciales);
          const separacionFragmento = 1.5;
          const limiteSuperiorPie = margen + PIE_PANEL_Y_INSET_PT + PIE_PANEL_HEIGHT_PT;
          const limiteInferiorFragmento = Math.max(
            alturaDisponibleMin,
            limiteSuperiorPie + PIE_CONTENT_CLEARANCE_PT
          );
          const altoDisponibleFragmento = cursorY - limiteInferiorFragmento - 3;
          let altoTextoFragmento = 0;
          let cantidadLineasFragmento = 0;
          for (const linea of disponibles) {
            if (separacionFragmento + altoTextoFragmento + linea.lineHeight > altoDisponibleFragmento) {
              break;
            }
            altoTextoFragmento += linea.lineHeight;
            cantidadLineasFragmento += 1;
          }
          if (cantidadLineasFragmento > 0) {
            const inicioLinea = lineasIniciales;
            const finLinea = inicioLinea + cantidadLineasFragmento;
            const estiloFragmento = coloresPregunta[(numeroSiguiente - 1) % coloresPregunta.length]!;
            const xFragmento = xTextoPregunta + desplazamientoTextoPorGrapa;
            const lineasFragmento = disponibles.slice(0, cantidadLineasFragmento);
            const yInicioFragmento = cursorY - separacionFragmento - lineasFragmento[0]!.lineHeight;
            const yDespuesEnunciado = yInicioFragmento - altoTextoFragmento;
            const ordenOpcionesCompletas = examen.mapaVariante.ordenOpcionesPorPregunta[preguntaSiguiente.id]
              ?? [0, 1, 2, 3, 4];
            const opcionesYaImpresas = fragmentosOpcionesPendientes.get(preguntaSiguiente.id) ?? 0;
            const anchoRespuesta = Math.max(80, xDerechaTexto - xTextoPregunta - desplazamientoTextoPorGrapa);
            const anchoEtiquetaOpcion = fuenteBold.widthOfTextAtSize('E) ', sizeOpcion) + 3;
            const opcionesPreview: Array<{
              indiceOpcion: number;
              letra: string;
              lineas: LineaSegmentos[];
              altoTexto: number;
              altoFila: number;
            }> = [];
            let altoOpcionesPreview = 0;
            if (finLinea >= lineasCompletas.length && !omrEnLinea) {
              for (const [indiceOrden, indiceOpcion] of ordenOpcionesCompletas.entries()) {
                if (indiceOrden < opcionesYaImpresas || indiceOrden >= ordenOpcionesCompletas.length - 1) continue;
                const textoOpcion = sanitizarTextoPdf(compactarOpcionBancoParaPdf(
                  preguntaSiguiente.opciones[indiceOpcion]?.texto
                ));
                const lineasOpcion = envolverTextoMixto({
                  texto: textoOpcion,
                  maxWidth: Math.max(30, anchoRespuesta - anchoEtiquetaOpcion),
                  fuente,
                  fuenteBold,
                  fuenteItalica,
                  fuenteMono,
                  sizeTexto: sizeOpcion,
                  sizeCodigoInline: Math.min(sizeCodigoInline, sizeOpcion),
                  sizeCodigoBloque,
                  lineHeightTexto: lineaOpcion,
                  lineHeightCodigo: lineaCodigoBloque
                });
                const altoTextoOpcion = lineasOpcion.reduce((total, linea) => total + linea.lineHeight, 0);
                const altoFilaOpcion = Math.max(alturaMinimaFilaOpcion, altoTextoOpcion + rellenoVerticalOpcion);
                const yFilaOpcion = yDespuesEnunciado - separacionEnunciadoOpciones - altoOpcionesPreview;
                if (yFilaOpcion - altoTextoOpcion - rellenoVerticalOpcion < limiteInferiorFragmento) break;
                opcionesPreview.push({
                  indiceOpcion,
                  letra: String.fromCharCode(65 + indiceOrden),
                  lineas: lineasOpcion,
                  altoTexto: altoTextoOpcion,
                  altoFila: altoFilaOpcion
                });
                altoOpcionesPreview += altoFilaOpcion + separacionTarjetaOpcion;
              }
            }
            const altoRespuestasSinSeparacionFinal = opcionesPreview.length > 0
              ? altoOpcionesPreview - separacionTarjetaOpcion
              : 0;
            const yInferiorFragmento = yDespuesEnunciado
              - (opcionesPreview.length > 0 ? separacionEnunciadoOpciones + altoRespuestasSinSeparacionFinal : 0)
              - 2;
            const cajaFragmento = {
              x: xTextoPregunta + desplazamientoTextoPorGrapa - 2.5,
              y: yInferiorFragmento,
              width: anchoRespuesta + 5,
              height: cursorY - yInferiorFragmento - 1
            };
            assertRectDentroPagina(cajaFragmento, `fragmento de enunciado ${numeroSiguiente}`);
            page.drawRectangle({
              ...cajaFragmento,
              color: rgb(1, 1, 1),
              opacity: 1,
              borderWidth: 0
            });
            dibujarPatronPunteadoReactivo(page, cajaFragmento, estiloFragmento.acento);
            const inicioRunsFragmento = questionTextInkBoxes.length;
            dibujarLineasMixtas({
              page,
              lineas: lineasFragmento,
              x: xFragmento,
              y: yInicioFragmento,
              colorTexto: colorEnunciado,
              registrarRuns: (run) => questionTextInkBoxes.push({ id: `fragmento-${numeroSiguiente}-${questionTextInkBoxes.length + 1}`, ...run.bbox })
            });
            const cajasRunsFragmento = questionTextInkBoxes.slice(inicioRunsFragmento);
            const xMinTexto = Math.min(...cajasRunsFragmento.map((caja) => caja.x));
            const yMinTexto = Math.min(...cajasRunsFragmento.map((caja) => caja.y));
            const xMaxTexto = Math.max(...cajasRunsFragmento.map((caja) => caja.x + caja.width));
            const yMaxTexto = Math.max(...cajasRunsFragmento.map((caja) => caja.y + caja.height));
            if (inicioLinea === 0) {
              const cajaNumero = dibujarInsigniaNumeroPregunta(
                page,
                numeroSiguiente,
                xNumeroPregunta + desplazamientoTextoPorGrapa,
                yInicioFragmento - 3.2,
                anchoInsigniaPregunta,
                fuenteBold,
                estiloFragmento.acento,
                colorPrimario
              );
              questionPromptNumberBoxes.push({
                id: `numero-pregunta-${numeroSiguiente}`,
                numeroPregunta: numeroSiguiente,
                ...cajaNumero
              });
              questionTextInkBoxes.push({ id: `numero-${numeroSiguiente}`, ...cajaNumero });
            }
            const rectTextoFragmento = {
              id: `fragmento-enunciado-${numeroSiguiente}`,
              x: xMinTexto,
              y: yMinTexto,
              width: xMaxTexto - xMinTexto,
              height: yMaxTexto - yMinTexto
            };
            const cajaEnunciadoFragmento = {
              x: Math.max(cajaFragmento.x, xMinTexto - 2.5),
              y: yMinTexto - 1.5,
              width: Math.min(cajaFragmento.x + cajaFragmento.width, xMaxTexto + 2.5) - Math.max(cajaFragmento.x, xMinTexto - 2.5),
              height: yMaxTexto - yMinTexto + 3
            };
            dibujarCajaPunteada(page, cajaEnunciadoFragmento, estiloFragmento.acento, false, false);
            questionPromptBoxes.push(rectTextoFragmento);
            let yRespuestaPreview = yDespuesEnunciado - separacionEnunciadoOpciones;
            for (const opcionPreview of opcionesPreview) {
              const sizeEtiqueta = Math.min(sizeOpcion, 8.2);
              dibujarTextoConPesoVisual(page, `${opcionPreview.letra})`, {
                x: xFragmento,
                y: yRespuestaPreview,
                size: sizeEtiqueta,
                font: fuenteBold,
                color: colorPrimario
              }, true);
              const altoEtiqueta = Math.max(sizeEtiqueta * 1.18, sizeEtiqueta + 1);
              questionTextInkBoxes.push({
                id: `fragmento-opcion-etiqueta-${numeroSiguiente}-${opcionPreview.letra}`,
                x: xFragmento,
                y: yRespuestaPreview,
                width: fuenteBold.widthOfTextAtSize(`${opcionPreview.letra})`, sizeEtiqueta),
                height: altoEtiqueta
              });
              const yFinOpcion = dibujarLineasMixtas({
                page,
                lineas: opcionPreview.lineas,
                x: xFragmento + anchoEtiquetaOpcion,
                y: yRespuestaPreview,
                colorTexto: colorTinta,
                registrarRuns: (run) => questionTextInkBoxes.push({
                  id: `fragmento-opcion-${numeroSiguiente}-${opcionPreview.letra}-${questionTextInkBoxes.length + 1}`,
                  ...run.bbox
                })
              });
              const cajaOpcionPreview = {
                id: `fragmento-opcion-${numeroSiguiente}-${opcionPreview.letra}`,
                x: xFragmento,
                y: yFinOpcion,
                width: anchoRespuesta,
                height: yRespuestaPreview - yFinOpcion
              };
              questionOptionFragmentBoxes.push(cajaOpcionPreview);
              yRespuestaPreview -= opcionPreview.altoFila + separacionTarjetaOpcion;
            }
            if (opcionesPreview.length > 0) {
              fragmentosOpcionesPendientes.set(preguntaSiguiente.id, opcionesYaImpresas + opcionesPreview.length);
              questionOptionFragments.push({
                idPregunta: preguntaSiguiente.id,
                numeroPregunta: numeroSiguiente,
                letras: opcionesPreview.map((opcion) => opcion.letra),
                paginaDestino: numeroPagina + 1
              });
            }
            questionPromptFragments.push({
              idPregunta: preguntaSiguiente.id,
              numeroPregunta: numeroSiguiente,
              lineasIniciales: inicioLinea,
              lineasFinales: finLinea,
              paginaDestino: numeroPagina + 1,
              x: cajaFragmento.x,
              y: cajaFragmento.y,
              width: cajaFragmento.width,
              height: cajaFragmento.height
            });
            fragmentosEnunciadoPendientes.set(preguntaSiguiente.id, {
              lineas: lineasCompletas,
              lineasImpresas: finLinea
            });
            cursorY = cajaFragmento.y;
          }
        }
      }

      if (mapaPagina.length !== planPagina.length) {
        throw new Error(
          `Layout invalido: el plan de la pagina ${numeroPagina} reserva ${planPagina.length} reactivos ` +
            `pero el renderer dibujo ${mapaPagina.length}`
        );
      }
      const violacionesTipograficasPagina = lineHeightViolations.filter((violacion) => violacion.pagina === numeroPagina);
      if (violacionesTipograficasPagina.length > 0) {
        throw new Error(`Layout invalido: el reactivo no conserva la altura tipografica minima en la pagina ${numeroPagina}`);
      }

      const alturasPlanificadasRenderizadas = mapaPagina.map((preguntaRenderizada, indice) => {
        const preguntaPlanificada = planPagina[indice];
        const preguntaBasePlanificada = preguntaPlanificada
          ? preguntasOrdenadas[preguntaPlanificada.indice]
          : undefined;
        const alturaPlanificada = preguntaPlanificada?.altura ?? 0;
        const alturaRenderizada = preguntaRenderizada.bboxPregunta?.height ?? 0;
        if (
          !Number.isFinite(alturaPlanificada)
          || alturaPlanificada <= 0
          || !Number.isFinite(alturaRenderizada)
          || alturaRenderizada <= 0
          || alturaRenderizada > alturaPlanificada + GRID_STEP + 0.05
        ) {
          throw new Error(
            `Layout invalido: el reactivo ${preguntaRenderizada.numeroPregunta} de la pagina ${numeroPagina} ` +
              `excede su reserva previa (${alturaRenderizada.toFixed(2)} pt dibujados, ` +
              `${alturaPlanificada.toFixed(2)} pt planeados)`
          );
        }
        if ((preguntaRenderizada.bboxPregunta?.y ?? 0) < alturaDisponibleMin - 0.01) {
          throw new Error(
            `Layout invalido: el reactivo ${preguntaRenderizada.numeroPregunta} invade el margen inferior seguro ` +
              `de la pagina ${numeroPagina}`
          );
        }
        return {
          questionId: preguntaRenderizada.idPregunta,
          plannedHeightPt: Number(alturaPlanificada.toFixed(3)),
          renderedHeightPt: Number(alturaRenderizada.toFixed(3)),
          contentCharacters: preguntaBasePlanificada ? contarCaracteresPregunta(preguntaBasePlanificada) : 0,
          interQuestionGapPt: preguntaBasePlanificada
            ? Number(obtenerSeparacionPregunta(preguntaBasePlanificada).toFixed(3))
            : 0
        };
      });

      if (mapaPagina.length === 0 && indicePregunta < totalPreguntas && questionPromptFragments.length === 0) {
        throw new Error(
          `Layout invalido: el reactivo ${String(indicePregunta + 1)} no cabe en una pagina ` +
            `con el tamano de letra minimo legible (${fontScale.toFixed(2)}x).`
        );
      }

      // El QR debe describir la pagina fisica ya renderizada, no todo el
      // examen. Codificar todas las preguntas aumentaba la version del QR,
      // reducia los pixeles por modulo y hacia mas fragil la lectura movil.
      // Se redibuja sobre la reserva ya calculada para conservar el layout.
      const questionIdsPagina = mapaPagina.map((pregunta) => pregunta.idPregunta);
      const qrTextoPaginaFinal = examen.generarTextoQrPagina(numeroPaginaPdf, questionIdsPagina);
      qrTextoPagina = qrTextoPaginaFinal;
      qrInfo = await agregarQr(pdfDoc, page, qrTextoPagina, margen, perfilOmr);

      // Dibujar la leyenda después de la actualización final del QR. En una
      // página densa el QR se regenera con sus preguntas reales; hacerlo antes
      // dejaría la leyenda cubierta por la segunda tarjeta blanca.
      {
        const altoFranjaLeyendaQr = 10;
        const anchoReservaQr = cardW;
        const loteQr = String(examen.loteId ?? '').trim();
        const identificadorLoteCorto = loteQr ? loteQr.slice(-8).toUpperCase() : '';
        const leyendaQr = `${identificadorLoteCorto ? `L:${identificadorLoteCorto} · ` : ''}${folioQr} · P${numeroPaginaPdf}`;
        const anchoLeyendaDisponible = Math.max(24, anchoReservaQr - 4);
        let sizeLeyendaQr = 6.2;
        while (
          sizeLeyendaQr > 4.8 &&
          fuenteBold.widthOfTextAtSize(leyendaQr, sizeLeyendaQr) > anchoLeyendaDisponible
        ) {
          sizeLeyendaQr = Math.max(4.8, sizeLeyendaQr - 0.2);
        }
        const anchoLeyendaQr = fuenteBold.widthOfTextAtSize(leyendaQr, sizeLeyendaQr);
        if (anchoLeyendaQr > anchoLeyendaDisponible) {
          throw new Error(`Layout invalido: el identificador compuesto no cabe bajo el QR de pagina ${numeroPagina}`);
        }
        const xLeyendaQr = cardX + Math.max(4, (cardW - anchoLeyendaQr) / 2);
        page.drawRectangle({
          x: cardX + 1,
          y: cardY + 0.5,
          width: Math.max(1, cardW - 2),
          height: altoFranjaLeyendaQr - 1,
          color: rgb(0.96, 0.98, 1),
          opacity: 0.96
        });
        page.drawText(leyendaQr, {
          x: xLeyendaQr,
          y: cardY + (altoFranjaLeyendaQr - sizeLeyendaQr) / 2,
          size: sizeLeyendaQr,
          font: fuenteBold,
          color: colorPrimario
        });
      }

      // Una sola grapa sostiene el paquete. La reserva y la corona quedan
      // verticales, paralelas al borde izquierdo; la etiqueta también se
      // compone en vertical y se separa de la línea para conservar legibilidad.
      if (esPrimera) {
        const stapleWidth = mmAPuntos(8);
        const stapleHeight = mmAPuntos(20);
        const slotLogoIzquierdo = headerSlotBoxes.find((slot) => slot.id === 'logo-izquierdo');
        const stapleXPreferido = mmAPuntos(4.5);
        const stapleXMinimo = mmAPuntos(4.5);
        // Mantener la guía en el margen izquierdo; desplazarla solo lo
        // necesario para conservar 1 mm de separación del slot institucional.
        const stapleXMaximo = slotLogoIzquierdo
          ? slotLogoIzquierdo.x - stapleWidth
          : stapleXPreferido;
        if (stapleXMaximo < stapleXMinimo) {
          throw new Error('Layout invalido: no hay espacio imprimible seguro para la grapa');
        }
        const stapleX = Math.min(stapleXPreferido, stapleXMaximo);
        stapleZone = {
          x: stapleX,
          // Se baja 1 mm para conservar el despeje adicional al reflejar la
          // reserva dúplex hacia el fiducial de la esquina opuesta.
          y: ALTO_CARTA - mmAPuntos(43),
          width: stapleWidth,
          height: stapleHeight
        };
        zonaEngrapadoFisica = stapleZone;
        stapleKeepOutZone = stapleZone;
        assertRectDentroPagina(stapleZone, 'zona de engrapado');
        const rectQrExpandido: RectBox = {
          x: rectQr.x - mmAPuntos(1),
          y: rectQr.y - mmAPuntos(1),
          width: rectQr.width + mmAPuntos(2),
          height: rectQr.height + mmAPuntos(2)
        };
        const bloquesNoGrapables = [
          ...headerSlotBoxes,
          ...headerTextBlocks,
          ...headerIconBoxes,
          ...headerFieldBoxes,
          ...questionPromptBoxes,
          ...questionOptionFragmentBoxes,
          ...questionTextInkBoxes,
          ...omrPanelBoxes
        ];
        const qrInvadido = rectInterseca(stapleKeepOutZone, rectQrExpandido);
        const contenidoInvadido = bloquesNoGrapables.filter((caja) => rectInterseca(stapleKeepOutZone!, caja)).map(({ id }) => id);
        if (qrInvadido || contenidoInvadido.length > 0) {
          throw new Error(`Layout invalido: reserva de engrapado invade qr=${qrInvadido}, contenido=${contenidoInvadido.join(',')}`);
        }
        // Calado blanco sin cobertura de tinta: evita que el marco y el
        // ornamento preexistentes atraviesen la marca de engrapado.
        page.drawRectangle({ ...stapleZone, color: rgb(1, 1, 1) });
        const pasoPuntosGrapa = 4.2;
        const puntoIzquierdo = stapleZone.x + 1;
        const puntoDerecho = stapleZone.x + stapleZone.width - 1;
        for (let y = stapleZone.y + 2; y <= stapleZone.y + stapleZone.height - 2; y += pasoPuntosGrapa) {
          page.drawCircle({ x: puntoIzquierdo, y, size: 0.28, color: colorAcento, opacity: 0.12 });
          page.drawCircle({ x: puntoDerecho, y, size: 0.28, color: colorAcento, opacity: 0.12 });
        }
        for (let x = stapleZone.x + 2; x <= stapleZone.x + stapleZone.width - 2; x += pasoPuntosGrapa) {
          page.drawCircle({ x, y: stapleZone.y + 1, size: 0.28, color: colorAcento, opacity: 0.12 });
          page.drawCircle({ x, y: stapleZone.y + stapleZone.height - 1, size: 0.28, color: colorAcento, opacity: 0.12 });
        }
        const centroGrapa = {
          x: stapleZone.x + stapleZone.width / 2,
          y: stapleZone.y + stapleZone.height / 2
        };
        const mediaCorona = mmAPuntos(6.4);
        const extensionPata = mmAPuntos(3);
        for (const signo of [-1, 1] as const) {
          const extremo = { x: centroGrapa.x, y: centroGrapa.y + signo * mediaCorona };
          page.drawLine({
            start: extremo,
            end: { x: extremo.x + extensionPata, y: extremo.y },
            color: colorPrimario,
            thickness: 0.5
          });
        }
        page.drawLine({
          start: { x: centroGrapa.x, y: centroGrapa.y - mediaCorona },
          end: { x: centroGrapa.x, y: centroGrapa.y + mediaCorona },
          color: colorPrimario,
          thickness: 0.5
        });
        const etiquetaGrapa = 'GRAPA';
        const etiquetaGrapaSize = 4.2;
        const etiquetaGrapaWidth = fuente.widthOfTextAtSize(etiquetaGrapa, etiquetaGrapaSize);
        const etiquetaGrapaFontHeight = fuenteBold.heightAtSize(etiquetaGrapaSize);
        // Tras rotar 270°, PDF-lib toma x como el borde derecho de la caja
        // visible. Guardamos el borde real centrado y compensamos el origen al dibujar.
        const etiquetaGrapaX = stapleZone.x + (stapleZone.width - etiquetaGrapaFontHeight) / 2;
        const etiquetaGrapaY = stapleZone.y + (stapleZone.height - etiquetaGrapaWidth) / 2;
        stapleLabelZone = {
          x: etiquetaGrapaX,
          y: etiquetaGrapaY,
          width: etiquetaGrapaFontHeight,
          height: etiquetaGrapaWidth,
          rotation: 270
        };
        page.drawText(etiquetaGrapa, {
          x: etiquetaGrapaX + etiquetaGrapaFontHeight,
          y: etiquetaGrapaY + etiquetaGrapaWidth,
          size: etiquetaGrapaSize,
          font: fuenteBold,
          color: colorPrimario,
          rotate: degrees(270)
        });
      }

      if (stapleKeepOutZone) {
        if (!esPrimera) {
          const cajasContenidoEnReserva = [
            { id: 'qr', ...rectQr },
            ...headerSlotBoxes,
            ...headerTextBlocks,
            ...headerIconBoxes,
            ...headerFieldBoxes,
            ...questionPromptBoxes,
            ...questionOptionFragmentBoxes,
            ...omrPanelBoxes,
            ...continuationTextBlocks
          ];
          const colisionesReserva = cajasContenidoEnReserva
            .filter((caja) => rectInterseca(stapleKeepOutZone!, caja))
            .map(({ id }) => id);
          if (colisionesReserva.length > 0) {
            throw new Error(`Layout invalido: la reserva de engrapado invade ${colisionesReserva.join(', ')} en la pagina ${numeroPagina}`);
          }
          page.drawRectangle({ ...stapleKeepOutZone, color: rgb(1, 1, 1) });
        }
        for (const pregunta of mapaPagina) {
          for (const opcion of pregunta.opciones) {
            const puntoX = Math.max(stapleKeepOutZone.x, Math.min(opcion.x, stapleKeepOutZone.x + stapleKeepOutZone.width));
            const puntoY = Math.max(stapleKeepOutZone.y, Math.min(opcion.y, stapleKeepOutZone.y + stapleKeepOutZone.height));
            if (Math.hypot(opcion.x - puntoX, opcion.y - puntoY) < perfilOmr.burbujaRadio) {
              throw new Error(`Layout invalido: una burbuja OMR invade la reserva fisica de engrapado en la pagina ${numeroPagina}`);
            }
          }
        }
      }

      const alturaUtil = Math.max(1, cursorYInicio - alturaDisponibleMin);
      const alturaRestante = Math.max(0, cursorY - alturaDisponibleMin);
      const fraccionVacia = Math.max(0, Math.min(1, alturaRestante / alturaUtil));
      metricasPaginas.push({ numero: numeroPaginaPdf, fraccionVacia, preguntas: mapaPagina.length });

      if (mapaPagina.length === 0 && (preguntasDel !== 0 || preguntasAl !== 0)) {
        throw new Error(`Layout invalido: rangos inconsistentes en pagina ${numeroPagina}`);
      }
      if (mapaPagina.length > 0) {
        const esperadoDel = mapaPagina[0]?.numeroPregunta ?? 0;
        const esperadoAl = mapaPagina[mapaPagina.length - 1]?.numeroPregunta ?? 0;
        if (preguntasDel !== esperadoDel || preguntasAl !== esperadoAl) {
          throw new Error(
            `Layout invalido: pagina ${numeroPagina} calculada ${preguntasDel}-${preguntasAl} pero render ${esperadoDel}-${esperadoAl}`
          );
        }
      }

      paginasMeta.push({ numero: numeroPaginaPdf, qrTexto: qrTextoPagina, preguntasDel, preguntasAl, tipoPagina: 'examen' });
      paginasOmr.push({
        numeroPagina: numeroPaginaPdf,
        tipoPagina: 'examen',
        duplex: {
          hoja: Math.ceil(numeroPaginaPdf / 2),
          lado: numeroPaginaPdf % 2 === 1 ? 'frente' : 'reverso',
          indiceEnHoja: numeroPaginaPdf % 2 === 1 ? 1 : 2
        },
        templateVersion: perfilOmr.version,
        templateId: perfilOmr.templateId,
        markerSpec,
        engineHints,
        qr: {
          texto: qrTextoPagina,
          x: xQr,
          y: yQr,
          size: qrSize,
          padding: qrPadding,
          errorCorrectionLevel: qrInfo.errorCorrectionLevel,
          marginModules: qrInfo.marginModules,
          matrixModules: qrInfo.matrixModules,
          moduleSize: qrInfo.moduleSize
        },
        marcasPagina,
        preguntas: mapaPagina,
        layoutDebug: {
          layoutTemplateVersion: TEMPLATE_VERSION_CANONICA,
          header: { x: rectHeader.x, y: rectHeader.y, width: rectHeader.width, height: rectHeader.height },
          bindingZone: stapleZone,
          bindingKeepOutZone: stapleKeepOutZone,
          bindingLabel: stapleLabelZone,
          pageEdgeGrecaBoxes: cajasGrecasBorde,
          continuationTextBlocks,
          qr: { x: rectQr.x, y: rectQr.y, width: rectQr.width, height: rectQr.height },
          instructions: rectIndicaciones,
          headerSlots: headerSlotBoxes,
          headerIconBoxes,
          headerTextBlocks,
          headerTextBackgroundBoxes,
          headerFieldBoxes,
          plannedQuestionHeights: alturasPlanificadasRenderizadas,
          lineHeightViolations: lineHeightViolations
            .filter((v) => v.pagina === numeroPagina)
            .map((v) => ({ preguntaId: v.preguntaId, lineHeight: v.lineHeight, min: v.min })),
          contentStartY: cursorYInicio,
          contentEndY: cursorY,
          questionBlockBoxes,
          questionBackgroundBoxes,
          questionPromptBoxes,
          questionOptionFragmentBoxes,
          questionPromptNumberBoxes,
          questionPromptFragments,
          questionOptionFragments,
          omrPanelBoxes,
          omrQuestionNumberBoxes,
          collisionBoxes
        }
      });

      if (reversoEnBlanco) {
        // La candidata integrada mantiene sus burbujas en una sola cara de
        // cada hoja: el reverso vacío evita que la tinta impresa atraviese el
        // papel y cambie el umbral de lectura en fotos móviles.
        pdfDoc.addPage([ANCHO_CARTA, ALTO_CARTA]);
        const numeroReversoPdf = pdfDoc.getPageCount();
        paginasMeta.push({
          numero: numeroReversoPdf,
          qrTexto: '',
          preguntasDel: 0,
          preguntasAl: 0,
          tipoPagina: 'reverso-vacio'
        });
        metricasPaginas.push({ numero: numeroReversoPdf, fraccionVacia: 1, preguntas: 0 });
        paginasOmr.push({
          numeroPagina: numeroReversoPdf,
          tipoPagina: 'reverso-vacio',
          duplex: {
            hoja: Math.ceil(numeroReversoPdf / 2),
            lado: 'reverso',
            indiceEnHoja: 2
          },
          templateVersion: perfilOmr.version,
          templateId: perfilOmr.templateId,
          preguntas: []
        });
      }

      numeroPagina += 1;
    }

    const paginasExamen = paginasMeta.filter((pagina) => pagina.tipoPagina === 'examen');
    const posicionesPie = [ANCHO_CARTA * 0.1, ANCHO_CARTA * 0.52];
    const anchoZonaPie = ANCHO_CARTA * 0.38;
    const pieSizePreferido = 9.5;
    const pieSizeReducido = 8.5;
    const pieY = margen + 2.5;
    const piePanel: RectBox = {
      x: posicionesPie[0]!,
      y: margen + PIE_PANEL_Y_INSET_PT,
      width: ANCHO_CARTA * 0.8,
      height: PIE_PANEL_HEIGHT_PT
    };
    for (const [indicePagina, paginaMeta] of paginasExamen.entries()) {
      const page = pdfDoc.getPages()[paginaMeta.numero - 1];
      if (!page) throw new Error(`Layout invalido: no existe la pagina ${paginaMeta.numero} para dibujar el pie`);
      const paginaOmr = paginasOmr.find((pagina) => pagina.numeroPagina === paginaMeta.numero);
      const marcasFooter = paginaOmr?.marcasPagina;
      if (!marcasFooter) throw new Error(`Layout invalido: faltan fiduciales para el pie de pagina ${paginaMeta.numero}`);
      const quietZonesFooter: RectBox[] = (['tl', 'tr', 'bl', 'br'] as const).map((esquina) => {
        const marca = marcasFooter[esquina];
        const izquierda = esquina.endsWith('l');
        const superior = esquina.startsWith('t');
        const extension = marcasFooter.quietZone + mmAPuntos(2);
        return {
          x: (izquierda ? marca.x : marca.x - marcasFooter.size) - extension,
          y: (superior ? marca.y - marcasFooter.size : marca.y) - extension,
          width: marcasFooter.size + extension * 2,
          height: marcasFooter.size + extension * 2
        };
      });
      const cajasContenidoPie = [
        ...(paginaOmr.layoutDebug?.qr ? [paginaOmr.layoutDebug.qr] : []),
        ...(paginaOmr.layoutDebug?.questionBlockBoxes ?? []),
        ...(paginaOmr.layoutDebug?.questionPromptBoxes ?? []),
        ...(paginaOmr.layoutDebug?.questionOptionFragmentBoxes ?? []),
        ...(paginaOmr.layoutDebug?.omrPanelBoxes ?? []),
        ...paginaOmr.preguntas.flatMap((pregunta) => (pregunta.textRuns ?? []).map((run) => run.bbox))
      ];
      const colisionesPie = cajasContenidoPie.filter((caja) => rectInterseca(piePanel, caja));
      if (colisionesPie.length > 0) {
        const diagnostico = colisionesPie.map((caja) =>
          `${'id' in caja ? caja.id : 'bloque'}(${caja.x.toFixed(1)},${caja.y.toFixed(1)},${caja.width.toFixed(1)},${caja.height.toFixed(1)})`
        );
        throw new Error(`Layout invalido: el pie invade contenido OMR en la pagina ${paginaMeta.numero}: ${diagnostico.join('; ')}`);
      }
      const numeroPaginaExamen = indicePagina + 1;
      const loteCompleto = String(examen.loteId ?? '').trim() || examen.folioNormalizado;
      const loteIdPie = loteCompleto.toUpperCase();
      const folioPie = String(examen.folioNormalizado).toUpperCase();
      const referenciaPie = loteIdPie === folioPie
        ? `FOLIO ${folioPie} · P${numeroPaginaExamen}`
        : `LOTE ${loteIdPie} · FOLIO ${folioPie} · P${numeroPaginaExamen}`;
      // Cada mitad debe bastar por sí sola: el OCR coteja dos regiones
      // independientes, y la referencia del lote debe seguir impresa en ambas.
      const referenciasPie = [referenciaPie, referenciaPie];
      const textosPie = referenciasPie.map((pieTexto) => {
        let size = pieSizePreferido;
        let width = fuenteOcr.widthOfTextAtSize(pieTexto, size);
        if (width > anchoZonaPie) {
          size = pieSizeReducido;
          width = fuenteOcr.widthOfTextAtSize(pieTexto, size);
        }
        if (width > anchoZonaPie) {
          throw new Error(`Layout invalido: la referencia OCR de la pagina ${numeroPaginaExamen} excede el ancho permitido a ${size} pt`);
        }
        return { pieTexto, size, width };
      });
      const posicionesTexto: RectBox[] = [];
      page.drawRectangle({
        ...piePanel,
        color: rgb(1, 1, 1),
        borderColor: colorLinea,
        borderWidth: 0.45,
        borderOpacity: 0.7
      });
      page.drawLine({
        start: { x: ANCHO_CARTA * 0.5, y: piePanel.y + 1.5 },
        end: { x: ANCHO_CARTA * 0.5, y: piePanel.y + piePanel.height - 1.5 },
        color: colorLinea,
        thickness: 0.45,
        opacity: 0.75
      });
      const acentoPie = [colorNeonCian, colorNeonMagenta, colorNeonMagenta, colorNeonCian] as const;
      const extremosPie = [
        { x: piePanel.x + 1, y: piePanel.y + piePanel.height - 1 },
        { x: piePanel.x + piePanel.width - 1, y: piePanel.y + piePanel.height - 1 },
        { x: piePanel.x + 1, y: piePanel.y + 1 },
        { x: piePanel.x + piePanel.width - 1, y: piePanel.y + 1 }
      ];
      extremosPie.forEach((inicio, indice) => page.drawLine({
        start: inicio,
        end: { x: inicio.x + (indice % 2 === 0 ? 12 : -12), y: inicio.y },
        color: acentoPie[indice]!,
        thickness: 1.05
      }));
      for (const [indice, pieX] of posicionesPie.entries()) {
        const { pieTexto, size, width } = textosPie[indice]!;
        const x = pieX + (anchoZonaPie - width) / 2;
        const bbox = { x, y: pieY - 1, width, height: size + 2 };
        assertRectDentroPagina(bbox, `referencia OCR ${indice + 1} de pagina ${numeroPaginaExamen}`);
        if (quietZonesFooter.some((quietZone) => rectInterseca(bbox, quietZone))) {
          throw new Error(`Layout invalido: referencia OCR ${indice + 1} invade un fiducial en la pagina ${numeroPaginaExamen}`);
        }
        posicionesTexto.push(bbox);
        page.drawText(pieTexto, { x, y: pieY, size, font: fuenteOcr, color: colorNegroLectura });
      }
      if (paginaOmr?.layoutDebug) {
        paginaOmr.layoutDebug.footerReferences = posicionesTexto.map((bbox, indice) => ({
          text: textosPie[indice]!.pieTexto,
          fontFamily: StandardFonts.HelveticaBold,
          size: textosPie[indice]!.size,
          bbox
        }));
      }
    }

    // Los reversos del candidato integrado son blancos; la plantilla canónica
    // conserva su paginación histórica sin insertar caras adicionales.
    if (paginasOmr.length !== paginasMeta.length || metricasPaginas.length !== paginasMeta.length) {
      throw new Error('Layout invalido: la salida PDF no conserva correspondencia entre paginas, mapa OMR y metricas');
    }

    const preguntasRestantes = Math.max(0, totalPreguntas - indicePregunta);
    if (examen.layout.enforcePageBudget && preguntasRestantes > 0 && !examen.layout.allowCapacityProbe) {
      throw Object.assign(new Error(`El contenido excede el presupuesto de ${paginasObjetivo} páginas; se rechazó el PDF incompleto.`), {
        code: 'EXAMEN_PRESUPUESTO_EXCEDIDO',
        detalles: { paginasObjetivo, paginasGeneradas: pdfDoc.getPageCount(), preguntasRestantes }
      });
    }
    if (examen.layout.enforcePageBudget && pdfDoc.getPageCount() !== paginasObjetivo) {
      throw new Error(`Layout inválido: se esperaban ${paginasObjetivo} páginas y se renderizaron ${pdfDoc.getPageCount()}.`);
    }
    const pdfBytes = Buffer.from(await pdfDoc.save());

    return {
      pdfBytes,
      layoutEngine: 'pdf-lib-canonical',
      layoutTemplateVersion: TEMPLATE_VERSION_CANONICA,
      paginas: paginasMeta,
      metricasPaginas,
      metricasLayout: {
        minLineHeightApplied: Number.isFinite(minLineHeightApplied) ? minLineHeightApplied : lineaOpcion,
        fontSizePregunta: sizePregunta,
        fontSizeOpcion: sizeOpcion,
        fontSizeIndicaciones: 8 * fontScaleCabecera,
        lineHeightPregunta: lineaPregunta,
        lineHeightOpcion: lineaOpcion,
        preguntasConFormatoRico: preguntasOrdenadas.length,
        imagenesIntentadas,
        imagenesRenderizadas,
        imagenesFallidas,
        logosOmitidos
      },
      mapaOmr: {
        margenMm,
        templateVersion: perfilOmr.version,
        templateId: perfilOmr.templateId,
        markerSpec,
        blockSpec,
        engineHints,
        impresion: {
          modo: 'duplex',
          volteo: 'borde-largo',
          paginasPorHoja: 2,
          toleranciaRegistroMm: (() => {
            const valor = Number.parseFloat(process.env.EXAMEN_OMR_TOLERANCIA_REGISTRO_DUPLEX_MM ?? '3');
            return Number.isFinite(valor) ? Math.min(10, Math.max(0, valor)) : 3;
          })()
        },
        perfilLayout: {
          gridStepPt: this.perfilLayout.gridStepPt,
          headerHeightFirst: this.perfilLayout.headerHeightFirst,
          headerHeightOther: this.perfilLayout.headerHeightOther,
          bottomSafePt: this.perfilLayout.bottomSafePt,
          usarRellenosDecorativos: this.perfilLayout.usarRellenosDecorativos,
          usarEtiquetaOmrSolida: this.perfilLayout.usarEtiquetaOmrSolida
        },
        perfil: {
          qrSize: perfilOmr.qrSize,
          qrPadding: perfilOmr.qrPadding,
          qrMarginModulos: perfilOmr.qrMarginModulos,
          marcasEsquina: perfilOmr.marcasEsquina,
          marcaCuadradoSize: perfilOmr.marcaCuadradoSize,
          marcaCuadradoQuietZone: perfilOmr.marcaCuadradoQuietZone,
          burbujaRadio: perfilOmr.burbujaRadio,
          burbujaPasoY: perfilOmr.burbujaPasoY,
          burbujaPasoX: perfilOmr.burbujaPasoX,
          orientacion: perfilOmr.orientacion,
          cajaOmrAncho: perfilOmr.cajaOmrAncho,
          fiducialSize: perfilOmr.fiducialSize,
          bubbleStrokePt: perfilOmr.bubbleStrokePt,
          labelToBubbleMm: perfilOmr.labelToBubbleMm,
          preguntasPorBloque: perfilOmr.preguntasPorBloque,
          opcionesPorPregunta: perfilOmr.opcionesPorPregunta
        },
        paginas: paginasOmr
      },
      preguntasRestantes
    };
  }
}

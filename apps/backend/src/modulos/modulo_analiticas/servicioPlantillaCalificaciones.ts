import JSZip from 'jszip';
import { ErrorAplicacion } from '../../compartido/errores/errorAplicacion.js';

export type FilaCalificacionesPlantilla = {
  matricula: string;
  examenPrimerParcialLista?: string;
  continuaPrimerParcialLista?: string;
  tareasYEjerciciosPrimerParcial?: string;
  practicaPrimerParcial?: string;
  tareasYEjercicios2doParcial?: string;
  practica2doParcial?: string;
  examen2doParcial?: string;
  examenGlobalLista?: string;
  continuaTercerParcialLista?: string;
};

type Celda = { nombre: string; atributos: Record<string, string>; cuerpo: string; completa: string };
type FilaXml = { numero: number; atributos: Record<string, string>; celdas: Celda[]; completa: string };
type HojaXml = { nombre: string; ruta: string; filas: FilaXml[] };
type Escritura = { ruta: string; fila: number; celda: string; valor: number };

export type PreviewPlantillaCalificaciones = {
  alumnosEnPlantilla: number;
  alumnosEnPeriodo: number;
  alumnosCoincidentes: number;
  alumnosSinDatos: number;
  calificacionesActualizables: number;
  celdasProtegidasPorFormula: number;
  camposSinDatoEnEvaluaPro: number;
};

type PlanPlantilla = { zip: JSZip; hojas: Map<string, HojaXml>; escrituras: Escritura[]; preview: PreviewPlantillaCalificaciones };

const MAX_XLSX_BYTES = 8 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 40 * 1024 * 1024;
const NS_CELDAS = /<((?:[\w.-]+:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
const NS_FILAS = /<((?:[\w.-]+:)?row)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
const NS_ELEMENTO = (nombre: string) => new RegExp(`<((?:[\\w.-]+:)?${nombre})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/\\1>)`, 'g');

function errorPlantilla(mensaje: string): never {
  throw new ErrorAplicacion('PLANTILLA_CALIFICACIONES_INVALIDA', mensaje, 400);
}

function decodificarXml(valor: string): string {
  return valor.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entidad, codigo: string) => {
    const nombre = codigo.toLowerCase();
    if (nombre === 'amp') return '&';
    if (nombre === 'lt') return '<';
    if (nombre === 'gt') return '>';
    if (nombre === 'quot') return '"';
    if (nombre === 'apos') return "'";
    const numero = nombre.startsWith('#x') ? Number.parseInt(nombre.slice(2), 16) : Number.parseInt(nombre.slice(1), 10);
    return Number.isFinite(numero) ? String.fromCodePoint(numero) : entidad;
  });
}

function atributosXml(fragmento: string): Record<string, string> {
  const atributos: Record<string, string> = {};
  const regex = /([\w:.-]+)\s*=\s*(["'])(.*?)\2/g;
  for (const coincidencia of fragmento.matchAll(regex)) atributos[coincidencia[1]] = decodificarXml(coincidencia[3]);
  return atributos;
}

function contenidoTextoXml(fragmento: string): string {
  const pila: string[] = [];
  const textos: string[] = [];
  let raiz: string | undefined;
  let cursor = 0;
  while (cursor < fragmento.length) {
    if (fragmento.startsWith('<!--', cursor)) {
      const finComentario = fragmento.indexOf('-->', cursor + 4);
      if (finComentario < 0) errorPlantilla('La plantilla contiene estructura XML inválida.');
      cursor = finComentario + 3;
      continue;
    }
    if (fragmento.startsWith('<![CDATA[', cursor)) {
      const finCdata = fragmento.indexOf(']]>', cursor + 9);
      if (finCdata < 0) errorPlantilla('La plantilla contiene estructura XML inválida.');
      if (pila[pila.length - 1] === 't') textos.push(fragmento.slice(cursor + 9, finCdata));
      cursor = finCdata + 3;
      continue;
    }
    if (fragmento[cursor] === '<') {
      const finTag = buscarFinTagXml(fragmento, cursor);
      if (finTag < 0) errorPlantilla('La plantilla contiene estructura XML inválida.');
      const tag = fragmento.slice(cursor, finTag + 1);
      if (tag.startsWith('<?')) {
        cursor = finTag + 1;
        continue;
      }
      const nombreTag = tag.match(/^<\s*\/?\s*((?:[\w.-]+:)?[\w.-]+)\b/)?.[1];
      if (!nombreTag) errorPlantilla('La plantilla contiene estructura XML inválida.');
      const nombre = nombreTag.slice(nombreTag.lastIndexOf(':') + 1).toLowerCase();
      const esCierre = /^<\s*\//.test(tag);
      const esAutocierre = !esCierre && /\/\s*>$/.test(tag);
      if (esCierre) {
        if (pila.pop() !== nombre) errorPlantilla('La plantilla contiene estructura XML inválida.');
      } else {
        if (pila[pila.length - 1] === 't') errorPlantilla('La plantilla contiene estructura XML inválida en un nodo de texto.');
        const padre = pila[pila.length - 1];
        if (!padre) {
          if (raiz || !['si', 'is'].includes(nombre)) errorPlantilla('La plantilla contiene estructura XML inválida.');
          raiz = nombre;
        } else if (nombre === 't') {
          const abuelo = pila[pila.length - 2];
          const textoValido = padre === raiz || (['r', 'rph'].includes(padre) && abuelo === raiz);
          if (!textoValido) errorPlantilla('La plantilla contiene estructura XML inválida en un nodo de texto.');
        } else if (['r', 'rph'].includes(nombre) && padre !== raiz) {
          errorPlantilla('La plantilla contiene estructura XML inválida.');
        }
        if (!esAutocierre) pila.push(nombre);
      }
      cursor = finTag + 1;
      continue;
    }
    const siguienteTag = fragmento.indexOf('<', cursor);
    const finTexto = siguienteTag < 0 ? fragmento.length : siguienteTag;
    if (pila[pila.length - 1] === 't') textos.push(decodificarXml(fragmento.slice(cursor, finTexto)));
    else if (!pila.length && fragmento.slice(cursor, finTexto).replace(/^\uFEFF/, '').trim()) errorPlantilla('La plantilla contiene estructura XML inválida.');
    cursor = finTexto;
  }
  if (!raiz || pila.length) errorPlantilla('La plantilla contiene estructura XML inválida.');
  return textos.join('');
}

function buscarFinTagXml(valor: string, inicio: number): number {
  let comilla: string | undefined;
  for (let indice = inicio + 1; indice < valor.length; indice += 1) {
    const caracter = valor[indice];
    if (comilla) {
      if (caracter === comilla) comilla = undefined;
    } else if (caracter === '"' || caracter === "'") {
      comilla = caracter;
    } else if (caracter === '>') {
      return indice;
    }
  }
  return -1;
}

function leerCeldas(cuerpo: string): Celda[] {
  const celdas: Celda[] = [];
  for (const coincidencia of cuerpo.matchAll(NS_CELDAS)) {
    celdas.push({
      nombre: coincidencia[1],
      atributos: atributosXml(coincidencia[2]),
      cuerpo: coincidencia[3] ?? '',
      completa: coincidencia[0]
    });
  }
  return celdas;
}

function leerFilas(xml: string): FilaXml[] {
  const filas: FilaXml[] = [];
  for (const coincidencia of xml.matchAll(NS_FILAS)) {
    const atributos = atributosXml(coincidencia[2]);
    const numero = Number(atributos.r);
    if (!Number.isInteger(numero)) continue;
    filas.push({ numero, atributos, celdas: leerCeldas(coincidencia[3] ?? ''), completa: coincidencia[0] });
  }
  return filas;
}

function leerValorCelda(celda: Celda | undefined, cadenas: string[]): string {
  if (!celda) return '';
  if (/<(?:[\w.-]+:)?f\b/.test(celda.cuerpo)) return '';
  if (celda.atributos.t === 'inlineStr') return contenidoTextoXml(celda.cuerpo);
  const valor = celda.cuerpo.match(/<(?:[\w.-]+:)?v\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?v>/)?.[1];
  if (valor === undefined) return '';
  const decodificado = decodificarXml(valor);
  if (celda.atributos.t === 's') return cadenas[Number(decodificado)] ?? '';
  return decodificado.trim();
}

function normalizarEncabezado(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function normalizarCorte(valor: string): string {
  const texto = normalizarEncabezado(valor);
  if (texto.includes('primer') || /\b1(?:er|ro)?\b/.test(texto) || texto === '1') return 'primer parcial';
  if (texto.includes('segundo') || /\b2(?:do|do)?\b/.test(texto) || texto === '2') return 'segundo parcial';
  return texto;
}

function letraColumna(indice: number): string {
  let valor = indice;
  let salida = '';
  while (valor > 0) {
    const resto = (valor - 1) % 26;
    salida = String.fromCharCode(65 + resto) + salida;
    valor = Math.floor((valor - 1) / 26);
  }
  return salida;
}

function indiceColumna(referencia: string): number {
  const letras = referencia.match(/^[A-Z]+/i)?.[0]?.toUpperCase() ?? '';
  return [...letras].reduce((acumulado, letra) => acumulado * 26 + letra.charCodeAt(0) - 64, 0);
}

function mapaEncabezados(fila: FilaXml, cadenas: string[]): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const celda of fila.celdas) {
    const referencia = celda.atributos.r ?? '';
    const valor = normalizarEncabezado(leerValorCelda(celda, cadenas));
    if (referencia && valor && !mapa.has(valor)) mapa.set(valor, indiceColumna(referencia));
  }
  return mapa;
}

function buscarColumna(mapa: Map<string, number>, ...aliases: string[]): number | undefined {
  for (const alias of aliases) {
    const columna = mapa.get(normalizarEncabezado(alias));
    if (columna) return columna;
  }
  return undefined;
}

function refCelda(fila: FilaXml, columna: number): string {
  return `${letraColumna(columna)}${fila.numero}`;
}

function obtenerHojaXml(xml: string): HojaXml[] {
  const sheets = [...xml.matchAll(NS_ELEMENTO('sheet'))];
  return sheets.map((coincidencia) => ({
    nombre: atributosXml(coincidencia[2]).name ?? '',
    ruta: '',
    filas: []
  })).filter((hoja) => Boolean(hoja.nombre));
}

function leerCadenasCompartidas(xml: string | undefined): string[] {
  if (!xml) return [];
  return [...xml.matchAll(NS_ELEMENTO('si'))].map((coincidencia) => contenidoTextoXml(coincidencia[0]));
}

function normalizarRutaXml(target: string): string {
  const segmentos: string[] = [];
  for (const segmento of target.replace(/^\//, '').split('/')) {
    if (!segmento || segmento === '.') continue;
    if (segmento === '..') segmentos.pop();
    else segmentos.push(segmento);
  }
  return target.startsWith('/') ? segmentos.join('/') : `xl/${segmentos.join('/')}`;
}

function analizarHojas(workbookXml: string, relacionesXml: string): Map<string, HojaXml> {
  const relaciones = new Map<string, string>();
  for (const relacion of relacionesXml.matchAll(NS_ELEMENTO('Relationship'))) {
    const atributos = atributosXml(relacion[2]);
    if (atributos.Id && atributos.Target && !atributos.Target.startsWith('http')) {
      relaciones.set(atributos.Id, normalizarRutaXml(atributos.Target));
    }
  }
  const hojas = new Map<string, HojaXml>();
  for (const hojaXml of obtenerHojaXml(workbookXml)) {
    if (!['LIBRO DE CALIFICACIONES', 'Detalle Classroom'].includes(hojaXml.nombre)) continue;
    const tag = [...workbookXml.matchAll(NS_ELEMENTO('sheet'))].find((item) => atributosXml(item[2]).name === hojaXml.nombre);
    const atributos = tag ? atributosXml(tag[2]) : {};
    const relationshipId = atributos['r:id'] ?? atributos.id;
    const ruta = relationshipId ? relaciones.get(relationshipId) : undefined;
    if (!ruta) errorPlantilla(`No se pudo resolver la hoja «${hojaXml.nombre}» del libro.`);
    hojas.set(hojaXml.nombre, { ...hojaXml, ruta, filas: [] });
  }
  return hojas;
}

function resolverValorNumerico(valor: string | undefined): number | undefined {
  if (valor === undefined || String(valor).trim() === '') return undefined;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : undefined;
}

function planificarEscritura(
  hoja: HojaXml,
  fila: FilaXml,
  columna: number,
  valor: number | undefined,
  maximo: number,
  escrituras: Escritura[],
  contador: { formulas: number; faltantes: number }
) {
  if (valor === undefined) {
    contador.faltantes += 1;
    return;
  }
  const referencia = refCelda(fila, columna);
  const celda = fila.celdas.find((item) => item.atributos.r === referencia);
  if (!celda) errorPlantilla(`La plantilla no contiene la celda de calificación ${hoja.nombre}!${referencia}.`);
  if (/<(?:[\w.-]+:)?f\b/.test(celda.cuerpo)) {
    contador.formulas += 1;
    return;
  }
  if (!Number.isFinite(valor) || valor < 0 || valor > maximo) errorPlantilla(`La calificación de ${hoja.nombre}!${referencia} está fuera de la escala 0–${maximo}.`);
  escrituras.push({ ruta: hoja.ruta, fila: fila.numero, celda: referencia, valor });
}

async function crearPlan(buffer: Buffer, filasPeriodo: FilaCalificacionesPlantilla[]): Promise<PlanPlantilla> {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4 || buffer.length > MAX_XLSX_BYTES || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    errorPlantilla('Selecciona un archivo XLSX válido de hasta 8 MB.');
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer, { checkCRC32: true, createFolders: false });
  } catch {
    errorPlantilla('El archivo no es un libro XLSX íntegro o está dañado.');
  }
  const entradas = Object.keys(zip.files);
  const bytesDescomprimidos = entradas.reduce((total, ruta) => {
    const entrada = zip.files[ruta] as JSZip.JSZipObject & { _data?: { uncompressedSize?: number } };
    return total + Number(entrada._data?.uncompressedSize ?? 0);
  }, 0);
  if (entradas.length > 1200 || bytesDescomprimidos > MAX_UNCOMPRESSED_BYTES
    || entradas.some((ruta) => ruta.startsWith('/') || ruta.split('/').includes('..'))) {
    errorPlantilla('La estructura comprimida de la plantilla no es compatible.');
  }
  if (entradas.some((ruta) => /\.(xlsm|vbaProject\.bin)$/i.test(ruta))) errorPlantilla('La plantilla no debe contener macros.');
  const leer = async (ruta: string) => {
    const archivo = zip.file(ruta);
    return archivo ? archivo.async('string') : undefined;
  };
  const [libro, relaciones, cadenasXml] = await Promise.all([
    leer('xl/workbook.xml'), leer('xl/_rels/workbook.xml.rels'), leer('xl/sharedStrings.xml')
  ]);
  if (!libro || !relaciones) errorPlantilla('El archivo no contiene una estructura XLSX reconocible.');
  const cadenas = leerCadenasCompartidas(cadenasXml);
  const hojas = analizarHojas(libro, relaciones);
  const principal = hojas.get('LIBRO DE CALIFICACIONES');
  const detalle = hojas.get('Detalle Classroom');
  if (!principal || !detalle) errorPlantilla('La lista no corresponde al formato académico admitido.');
  const [principalXml, detalleXml] = await Promise.all([leer(principal.ruta), leer(detalle.ruta)]);
  if (!principalXml || !detalleXml) errorPlantilla('Falta una hoja necesaria de la lista académica.');
  principal.filas = leerFilas(principalXml);
  detalle.filas = leerFilas(detalleXml);

  const encabezadoPrincipal = principal.filas.find((fila) => {
    const mapa = mapaEncabezados(fila, cadenas);
    return buscarColumna(mapa, 'Nombre del alumno') && buscarColumna(mapa, 'Id. del alumno', 'Matrícula')
      && buscarColumna(mapa, 'Exámen 1er Parcial', 'Examen 1er Parcial');
  });
  if (!encabezadoPrincipal) errorPlantilla('No se reconocen los encabezados de la hoja de calificaciones.');
  const columnasPrincipales = mapaEncabezados(encabezadoPrincipal, cadenas);
  const colMatricula = buscarColumna(columnasPrincipales, 'Id. del alumno', 'Matrícula')!;
  const columnasPorCampo = [
    ['examenPrimerParcialLista', ['Exámen 1er Parcial', 'Examen 1er Parcial'], 5],
    ['continuaPrimerParcialLista', ['Evaluación Continua 1er Parcial', 'Evaluacion Continua 1er Parcial'], 5],
    ['examen2doParcial', ['Exámen 2do Parcial', 'Examen 2do Parcial'], 5],
    ['examenGlobalLista', ['Exámen Global', 'Examen Global'], 5],
    ['continuaTercerParcialLista', ['Evaluación Continua 3er Parcial (Proyecto)', 'Evaluacion Continua 3er Parcial (Proyecto)'], 5]
  ] as const;
  for (const [, aliases] of columnasPorCampo) {
    if (!buscarColumna(columnasPrincipales, ...aliases)) errorPlantilla(`Falta el campo «${aliases[0]}» en la plantilla.`);
  }
  const alumnosPlantilla = new Map<string, FilaXml>();
  for (const fila of principal.filas.filter((item) => item.numero > encabezadoPrincipal.numero)) {
    const matricula = leerValorCelda(fila.celdas.find((celda) => celda.atributos.r === refCelda(fila, colMatricula)), cadenas).trim();
    if (!matricula) continue;
    if (alumnosPlantilla.has(matricula)) errorPlantilla('La plantilla contiene matrículas duplicadas; no se exportó ningún cambio.');
    alumnosPlantilla.set(matricula, fila);
  }

  const porMatricula = new Map<string, FilaCalificacionesPlantilla>();
  for (const fila of filasPeriodo) {
    const matricula = String(fila.matricula ?? '').trim();
    if (!matricula || porMatricula.has(matricula)) errorPlantilla('EvaluaPro devolvió una matrícula vacía o duplicada; no se exportó ningún cambio.');
    porMatricula.set(matricula, fila);
  }
  const noCoinciden = [...alumnosPlantilla.keys()].filter((id) => !porMatricula.has(id)).length
    + [...porMatricula.keys()].filter((id) => !alumnosPlantilla.has(id)).length;
  if (!alumnosPlantilla.size || noCoinciden > 0) errorPlantilla('La matrícula de la plantilla no coincide exactamente con el periodo seleccionado en EvaluaPro. Actualiza la lista de alumnos y vuelve a previsualizar.');

  const encabezadoDetalle = detalle.filas.find((fila) => {
    const mapa = mapaEncabezados(fila, cadenas);
    return buscarColumna(mapa, 'Corte') && buscarColumna(mapa, 'Matrícula')
      && buscarColumna(mapa, 'Tareas guardadas en el libro')
      && buscarColumna(mapa, 'Práctica guardada en el libro');
  });
  if (!encabezadoDetalle) errorPlantilla('No se reconoce la tabla de resumen Classroom de la plantilla.');
  const columnasDetalle = mapaEncabezados(encabezadoDetalle, cadenas);
  const colCorte = buscarColumna(columnasDetalle, 'Corte')!;
  const colMatriculaDetalle = buscarColumna(columnasDetalle, 'Matrícula')!;
  const colTareas = buscarColumna(columnasDetalle, 'Tareas guardadas en el libro')!;
  const colPractica = buscarColumna(columnasDetalle, 'Práctica guardada en el libro')!;
  const resumenPorCorte = new Map<string, FilaXml>();
  for (const fila of detalle.filas.filter((item) => item.numero > encabezadoDetalle.numero)) {
    const matricula = leerValorCelda(fila.celdas.find((celda) => celda.atributos.r === refCelda(fila, colMatriculaDetalle)), cadenas).trim();
    const corte = leerValorCelda(fila.celdas.find((celda) => celda.atributos.r === refCelda(fila, colCorte)), cadenas).trim();
    if (!matricula || !corte) continue;
    const clave = `${matricula}|${normalizarCorte(corte)}`;
    if (resumenPorCorte.has(clave)) errorPlantilla('El resumen Classroom contiene filas duplicadas por matrícula y corte.');
    resumenPorCorte.set(clave, fila);
  }

  const escrituras: Escritura[] = [];
  const contadores = { formulas: 0, faltantes: 0 };
  let alumnosSinDatos = 0;
  for (const [matricula, filaDatos] of porMatricula) {
    const escriturasAntesAlumno = escrituras.length;
    const fila = alumnosPlantilla.get(matricula)!;
    for (const [campo, aliases, maximo] of columnasPorCampo) {
      const valor = resolverValorNumerico(filaDatos[campo]);
      planificarEscritura(principal, fila, buscarColumna(columnasPrincipales, ...aliases)!, valor, maximo, escrituras, contadores);
    }
    const resumenCortes = [
      { corte: 'primer parcial', tareas: resolverValorNumerico(filaDatos.tareasYEjerciciosPrimerParcial), practica: resolverValorNumerico(filaDatos.practicaPrimerParcial) },
      { corte: 'segundo parcial', tareas: resolverValorNumerico(filaDatos.tareasYEjercicios2doParcial), practica: resolverValorNumerico(filaDatos.practica2doParcial) }
    ];
    for (const resumen of resumenCortes) {
      const filaDetalle = resumenPorCorte.get(`${matricula}|${normalizarCorte(resumen.corte)}`);
      if (!filaDetalle) errorPlantilla(`Falta la fila de ${resumen.corte} para una matrícula del periodo.`);
      planificarEscritura(detalle, filaDetalle, colTareas, resumen.tareas, 10, escrituras, contadores);
      planificarEscritura(detalle, filaDetalle, colPractica, resumen.practica, 10, escrituras, contadores);
    }
    if (escrituras.length === escriturasAntesAlumno) alumnosSinDatos += 1;
  }
  const preview: PreviewPlantillaCalificaciones = {
    alumnosEnPlantilla: alumnosPlantilla.size,
    alumnosEnPeriodo: porMatricula.size,
    alumnosCoincidentes: alumnosPlantilla.size,
    alumnosSinDatos,
    calificacionesActualizables: escrituras.length,
    celdasProtegidasPorFormula: contadores.formulas,
    camposSinDatoEnEvaluaPro: contadores.faltantes
  };
  return { zip, hojas, escrituras, preview };
}

function actualizarCeldaXml(celda: Celda, valor: number): string {
  const primerEspacio = celda.completa.indexOf(' ');
  const finAtributos = celda.completa.indexOf('>');
  const atributosOriginales = primerEspacio >= 0 ? celda.completa.slice(primerEspacio, finAtributos) : '';
  const atributos = atributosOriginales.replace(/\s+t\s*=\s*(["']).*?\1/g, '').replace(/\s*\/\s*$/, '');
  const etiqueta = celda.nombre;
  const prefijo = etiqueta.includes(':') ? etiqueta.slice(0, etiqueta.indexOf(':') + 1) : '';
  return `<${etiqueta}${atributos}><${prefijo}v>${String(valor)}</${prefijo}v></${etiqueta}>`;
}

function aplicarEscrituras(xml: string, escrituras: Escritura[]): string {
  const porRef = new Map(escrituras.map((item) => [item.celda, item.valor]));
  let aplicadas = 0;
  const actualizado = xml.replace(NS_FILAS, (filaCompleta, etiqueta: string, attrs: string, contenido: string) => {
    const filaAttrs = atributosXml(attrs);
    const filaNumero = Number(filaAttrs.r);
    const relevantes = escrituras.filter((item) => item.fila === filaNumero);
    if (!relevantes.length) return filaCompleta;
    const nuevaFila = contenido.replace(NS_CELDAS, (celdaCompleta, nombreCelda: string, attrsCelda: string, cuerpo: string) => {
      const celdaAttrs = atributosXml(attrsCelda);
      const valor = porRef.get(celdaAttrs.r ?? '');
      if (valor === undefined) return celdaCompleta;
      if (/<(?:[\w.-]+:)?f\b/.test(cuerpo ?? '')) errorPlantilla(`Se intentó escribir sobre una fórmula (${celdaAttrs.r}).`);
      aplicadas += 1;
      const celda: Celda = { nombre: nombreCelda, atributos: celdaAttrs, cuerpo: cuerpo ?? '', completa: celdaCompleta };
      return actualizarCeldaXml(celda, valor);
    });
    return `<${etiqueta}${attrs}>${nuevaFila}</${etiqueta}>`;
  });
  if (aplicadas !== escrituras.length) errorPlantilla('No se pudieron aplicar todas las calificaciones a la plantilla.');
  return actualizado;
}

async function finalizarPlan(plan: PlanPlantilla, descargar: boolean) {
  if (descargar) {
    for (const hoja of plan.hojas.values()) {
      const objetivo = plan.escrituras.filter((item) => item.ruta === hoja.ruta);
      if (!objetivo.length) continue;
      const entrada = plan.zip.file(hoja.ruta);
      if (!entrada) errorPlantilla('Una hoja de la plantilla dejó de estar disponible.');
      const original = await entrada.async('string');
      plan.zip.file(hoja.ruta, aplicarEscrituras(original, objetivo));
    }
  }
  return descargar
    ? { buffer: await plan.zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } }), preview: plan.preview }
    : { preview: plan.preview };
}

export async function previsualizarPlantillaCalificaciones(buffer: Buffer, filas: FilaCalificacionesPlantilla[]) {
  return finalizarPlan(await crearPlan(buffer, filas), false);
}

export async function completarPlantillaCalificaciones(buffer: Buffer, filas: FilaCalificacionesPlantilla[]) {
  return finalizarPlan(await crearPlan(buffer, filas), true) as Promise<{ buffer: Buffer; preview: PreviewPlantillaCalificaciones }>;
}

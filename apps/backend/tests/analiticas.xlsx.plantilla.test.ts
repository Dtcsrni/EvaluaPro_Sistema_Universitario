import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { completarPlantillaCalificaciones, previsualizarPlantillaCalificaciones } from '../src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.js';
import { validarArchivoPlantillaXlsx } from '../src/modulos/modulo_analiticas/rutasAnaliticas.js';

const matricula = 'M-001';

function prefijarXml(xml: string): string {
  return xml.replace(/<(\/?)((?!\?)[A-Za-z][\w.-]*)/g, '<$1x:$2').replace('<x:workbook', '<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"');
}

async function crearPlantilla(matriculaFila = matricula) {
  const zip = new JSZip();
  zip.file('xl/workbook.xml', prefijarXml('<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="LIBRO DE CALIFICACIONES" sheetId="1" r:id="rId1"/><sheet name="Detalle Classroom" sheetId="2" r:id="rId2"/><sheet name="Informe examen" sheetId="3" r:id="rId3"/></sheets></workbook>'));
  zip.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/></Relationships>');
  zip.file('xl/sharedStrings.xml', '<sst><si><t>preservar</t></si></sst>');
  zip.file('xl/styles.xml', '<styles><cellXfs count="1"/></styles>');
  zip.file('xl/worksheets/sheet1.xml', prefijarXml(`<worksheet><sheetData>
    <row r="10"><c r="C10" t="inlineStr"><is><t>Nombre del alumno</t></is></c><c r="D10" t="inlineStr"><is><t>Id. del alumno</t></is></c><c r="AL10" t="inlineStr"><is><t>Evaluación Continua 1er Parcial</t></is></c><c r="AM10" t="inlineStr"><is><t>Exámen 1er Parcial</t></is></c><c r="AR10" t="inlineStr"><is><t>Exámen 2do Parcial</t></is></c><c r="AT10" t="inlineStr"><is><t>Exámen Global</t></is></c><c r="AU10" t="inlineStr"><is><t>Evaluación Continua 3er Parcial (Proyecto)</t></is></c></row>
    <row r="11"><c r="C11" t="inlineStr"><is><t>Alumno</t></is></c><c r="D11" t="inlineStr"><is><t>${matriculaFila}</t></is></c><c r="AL11" s="39"><f>SUM(AJ11,AK11)</f><v>8</v></c><c r="AM11" s="39"><v>1</v></c><c r="AR11" s="39"/><c r="AT11" s="39"/><c r="AU11" s="39"/></row>
  </sheetData></worksheet>`));
  zip.file('xl/worksheets/sheet2.xml', prefijarXml(`<worksheet><sheetData>
    <row r="4"><c r="A4" t="inlineStr"><is><t>Corte</t></is></c><c r="B4" t="inlineStr"><is><t>Matrícula</t></is></c><c r="G4" t="inlineStr"><is><t>Tareas guardadas en el libro</t></is></c><c r="H4" t="inlineStr"><is><t>Práctica guardada en el libro</t></is></c></row>
    <row r="5"><c r="A5" t="inlineStr"><is><t>Primer Parcial</t></is></c><c r="B5" t="inlineStr"><is><t>${matriculaFila}</t></is></c><c r="G5" s="12"/><c r="H5" s="13"/></row>
    <row r="6"><c r="A6" t="inlineStr"><is><t>Segundo Parcial</t></is></c><c r="B6" t="inlineStr"><is><t>${matriculaFila}</t></is></c><c r="G6" s="12"><v>6</v></c><c r="H6" s="13"><v>7</v></c></row>
  </sheetData></worksheet>`));
  zip.file('xl/worksheets/sheet3.xml', prefijarXml('<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Informe preexistente</t></is></c></row></sheetData></worksheet>'));
  return zip.generateAsync({ type: 'nodebuffer' });
}

const filaPeriodo = {
  matricula,
  examenPrimerParcialLista: '3.75',
  continuaPrimerParcialLista: '4.25',
  tareasYEjercicios2doParcial: '8.5',
  practica2doParcial: '7',
  examen2doParcial: '4.25',
  examenGlobalLista: '4.5',
  continuaTercerParcialLista: '5'
};

describe('exportación de calificaciones sobre plantilla XLSX', () => {
  it('valida el archivo multipart obligatorio y su límite antes de procesar la plantilla', () => {
    const capturarError = (file: unknown) => {
      let error: unknown;
      validarArchivoPlantillaXlsx({ file } as never, {} as never, (siguiente) => { error = siguiente; });
      return error as { codigo?: string; estadoHttp?: number } | undefined;
    };

    expect(capturarError(undefined)).toMatchObject({ codigo: 'ARCHIVO_REQUERIDO', estadoHttp: 400 });
    expect(capturarError({ originalname: 'lista.xlsx', buffer: Buffer.alloc(0) }))
      .toMatchObject({ codigo: 'ARCHIVO_REQUERIDO', estadoHttp: 400 });
    expect(capturarError({ originalname: 'lista.csv', buffer: Buffer.from('PK') }))
      .toMatchObject({ codigo: 'ARCHIVO_NO_SOPORTADO', estadoHttp: 400 });
    expect(capturarError({ originalname: 'lista.xlsx', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) }))
      .toMatchObject({ codigo: 'ARCHIVO_NO_SOPORTADO', estadoHttp: 400 });
    expect(capturarError({ originalname: 'lista.xlsx', buffer: Buffer.from('PK') })).toBeUndefined();
  });

  it('previsualiza por matrícula y actualiza entradas sin tocar fórmulas, estilos ni otras hojas', async () => {
    const original = await crearPlantilla();
    const resultado = await completarPlantillaCalificaciones(original, [filaPeriodo]);
    const final = await JSZip.loadAsync(resultado.buffer);
    const principal = await final.file('xl/worksheets/sheet1.xml')!.async('string');
    const detalle = await final.file('xl/worksheets/sheet2.xml')!.async('string');

    expect(principal).toContain('<x:f>SUM(AJ11,AK11)</x:f><x:v>8</x:v>');
    expect(principal).toContain('<x:c r="AM11" s="39"><x:v>3.75</x:v></x:c>');
    expect(principal).toContain('<x:c r="AR11" s="39"><x:v>4.25</x:v></x:c>');
    expect(principal).toContain('<x:c r="AT11" s="39"><x:v>4.5</x:v></x:c>');
    expect(principal).toContain('<x:c r="AU11" s="39"><x:v>5</x:v></x:c>');
    expect(detalle).toContain('<x:c r="G6" s="12"><x:v>8.5</x:v></x:c>');
    expect(detalle).toContain('<x:c r="H6" s="13"><x:v>7</x:v></x:c>');
    expect(await final.file('xl/styles.xml')!.async('string')).toBe('<styles><cellXfs count="1"/></styles>');
    expect(await final.file('xl/worksheets/sheet3.xml')!.async('string')).toContain('Informe preexistente');
    expect(resultado.preview.alumnosCoincidentes).toBe(1);
    expect(resultado.preview.calificacionesActualizables).toBe(6);
    expect(resultado.preview.celdasProtegidasPorFormula).toBe(1);
  });

  it('rechaza etiquetas XML anidadas en un texto en vez de quitarlas y reinterpretar el valor', async () => {
    const original = await crearPlantilla('<script>alert(1)</script>');
    await expect(previsualizarPlantillaCalificaciones(original, [{ ...filaPeriodo, matricula: 'alert(1)' }]))
      .rejects.toThrow(/XML inválida/i);
  });

  it('rechaza un texto incrustado bajo un elemento no permitido', async () => {
    const zip = await JSZip.loadAsync(await crearPlantilla('alert(1)'));
    const hoja = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    const anterior = '<x:is><x:t>alert(1)</x:t></x:is>';
    expect(hoja).toContain(anterior);
    zip.file('xl/worksheets/sheet1.xml', hoja.replace(anterior, '<x:is><x:script><x:t>alert(1)</x:t></x:script></x:is>'));
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    await expect(previsualizarPlantillaCalificaciones(original, [{ ...filaPeriodo, matricula: 'alert(1)' }]))
      .rejects.toThrow(/estructura XML inválida/i);
  });

  it('trata entidades XML válidas como texto literal y no las expone en la vista previa', async () => {
    const textoHtml = '<script>alert(1)</script>';
    const textoXml = '&lt;script&gt;alert(1)&lt;/script&gt;';
    const original = await crearPlantilla(textoXml);
    const filas = [{ ...filaPeriodo, matricula: textoHtml }];
    const vista = await previsualizarPlantillaCalificaciones(original, filas);
    expect(vista.preview.alumnosCoincidentes).toBe(1);
    expect(JSON.stringify(vista.preview)).not.toContain(textoHtml);

    const resultado = await completarPlantillaCalificaciones(original, filas);
    const final = await JSZip.loadAsync(resultado.buffer);
    const principal = await final.file('xl/worksheets/sheet1.xml')!.async('string');
    expect(principal).toContain(`<x:t>${textoXml}</x:t>`);
    expect(principal).not.toContain(`<x:t>${textoHtml}</x:t>`);
  });

  it('lee CDATA dentro de la celda como texto y conserva la coincidencia por matrícula', async () => {
    const zip = await JSZip.loadAsync(await crearPlantilla());
    const hoja = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
    const anterior = '<x:t>M-001</x:t>';
    expect(hoja).toContain(anterior);
    zip.file('xl/worksheets/sheet1.xml', hoja.replace(anterior, '<x:t><![CDATA[M-001]]></x:t>'));
    const original = await zip.generateAsync({ type: 'nodebuffer' });
    const vista = await previsualizarPlantillaCalificaciones(original, [filaPeriodo]);
    expect(vista.preview.alumnosCoincidentes).toBe(1);
  });

  it('expone una vista previa sin modificar el archivo de entrada', async () => {
    const original = await crearPlantilla();
    const antes = Buffer.from(original);
    const resultado = await previsualizarPlantillaCalificaciones(original, [filaPeriodo]);
    expect(resultado.preview.calificacionesActualizables).toBe(6);
    expect(original.equals(antes)).toBe(true);
  });

  it('rechaza matrículas que no coinciden y no devuelve un libro parcial', async () => {
    const original = await crearPlantilla('OTRA-MATRICULA');
    await expect(previsualizarPlantillaCalificaciones(original, [filaPeriodo])).rejects.toThrow(/matrícula.*no coincide/i);
  });

  it('rechaza matrículas duplicadas en los datos de EvaluaPro', async () => {
    const original = await crearPlantilla();
    await expect(previsualizarPlantillaCalificaciones(original, [filaPeriodo, filaPeriodo])).rejects.toThrow(/duplicada/i);
  });

  it('rechaza calificaciones fuera de la escala propia de examen', async () => {
    const original = await crearPlantilla();
    await expect(previsualizarPlantillaCalificaciones(original, [{ ...filaPeriodo, examenPrimerParcialLista: '6' }]))
      .rejects.toThrow(/escala 0–5/i);
  });
});

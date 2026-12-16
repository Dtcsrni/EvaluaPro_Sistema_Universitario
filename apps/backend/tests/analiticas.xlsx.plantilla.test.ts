import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { completarPlantillaCalificaciones, previsualizarPlantillaCalificaciones } from '../src/modulos/modulo_analiticas/servicioPlantillaCalificaciones.js';
import { validarArchivoPlantillaXlsx } from '../src/modulos/modulo_analiticas/rutasAnaliticas.js';

import { crearPlantilla as crearPlantillaParaMatricula } from './utils/plantillaCalificacionesXlsx.js';

const matricula = 'M-001';
const crearPlantilla = (matriculaFila = matricula) => crearPlantillaParaMatricula(matriculaFila);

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

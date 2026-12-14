import JSZip from 'jszip';

function prefijarXml(xml: string): string {
  return xml.replace(/<(\/?)((?!\?)[A-Za-z][\w.-]*)/g, '<$1x:$2').replace('<x:workbook', '<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"');
}

export async function crearPlantilla(matriculaFila: string) {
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

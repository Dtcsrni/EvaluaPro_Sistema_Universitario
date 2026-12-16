/**
 * journey-docente-integral.spec
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import { expect, test } from './visual-fixtures';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { crearPlantilla } from '../../apps/backend/tests/utils/plantillaCalificacionesXlsx';

const docenteApiPort = process.env.E2E_DOCENTE_API_PORT || '4000';
const alumnoWebPort = process.env.E2E_ALUMNO_WEB_PORT || '4174';

test.describe('Journey docente integral visual', () => {
  test.setTimeout(240_000);

  async function crearFixtureAcademico(page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext, cantidadReactivos = 20) {
    const token = await page.evaluate(() => localStorage.getItem('tokenDocente'));
    if (!token) throw new Error('No hay token docente en el contexto visual');
    const base = `http://127.0.0.1:${docenteApiPort}/api`;
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    
    const periodosResp = await request.get(`${base}/periodos?activo=1`, { headers: { Authorization: `Bearer ${token}` } });
    const periodosCuerpo = await periodosResp.json();
    const periodo = (periodosCuerpo.periodos ?? periodosCuerpo.materias ?? [])[0];
    if (!periodo?._id) throw new Error('No se encontró la materia creada en el fixture visual');
    
    const alumnosResp = await request.get(`${base}/alumnos`, { headers: { Authorization: `Bearer ${token}` } });
    const alumnosCuerpo = await alumnosResp.json();
    const alumno = (alumnosCuerpo.alumnos ?? []).find((item: any) => item.periodoId === periodo._id) ?? alumnosCuerpo.alumnos?.[0];
    if (!alumno?._id) throw new Error('No se encontró el alumno creado en el fixture visual');

    const temaResp = await request.post(`${base}/banco-preguntas/temas`, { headers: auth, data: { periodoId: periodo._id, nombre: 'Tema E2E Integral' } });
    expect(temaResp.status()).toBe(201);
    const temaId = String((await temaResp.json()).tema._id);
    const batch = {
      contract: 'evaluapro.reactivos.batch',
      schemaVersion: 1,
      batchId: `e2e-integral-${Date.now()}`,
      target: { periodoId: String(periodo._id), temaIds: [temaId] },
      source: { kind: 'manual', generator: 'playwright-e2e', generatedAt: new Date().toISOString() },
      items: Array.from({ length: cantidadReactivos }, (_, indice) => ({
        externalKey: `integral-${indice + 1}`,
        itemId: null,
        expectedVersion: null,
        format: 'omr.mcq5',
        stem: { format: 'richtext', value: `Reactivo integral ${indice + 1}` },
        options: ['A', 'B', 'C', 'D', 'E'].map((key, opcion) => ({ key, value: `Respuesta ${key} ${indice + 1}`, isCorrect: opcion === 0 })),
        metadata: { difficultyHypothesis: 'medium' },
        provenance: { origin: 'authored', confidence: 1, notes: 'fixture E2E aislado' }
      }))
    };
    const previewResp = await request.post(`${base}/banco-preguntas/importaciones/preview`, { headers: auth, data: batch });
    expect(previewResp.status()).toBe(200);
    const preview = await previewResp.json();
    expect(preview.summary.create).toBe(cantidadReactivos);
    const confirmarResp = await request.post(`${base}/banco-preguntas/importaciones/${preview.importId}/confirmar`, {
      headers: auth,
      data: { planHash: preview.planHash, payload: batch }
    });
    expect(confirmarResp.status()).toBe(200);
    const confirmado = await confirmarResp.json();
    expect(confirmado.reactivoIds).toHaveLength(cantidadReactivos);
    for (const reactivoId of confirmado.reactivoIds as string[]) {
      const detalleResp = await request.get(`${base}/banco-preguntas/reactivos/${reactivoId}`, { headers: auth });
      expect(detalleResp.status()).toBe(200);
      const detalle = await detalleResp.json();
      const opciones = detalle.reactivo.version.opciones as Array<{ clave: string }>;
      const verificacionResp = await request.post(`${base}/banco-preguntas/reactivos/${reactivoId}/verificaciones`, {
        headers: auth,
        data: {
          clientRequestId: randomUUID(),
          contentHash: detalle.reactivo.version.contentHash,
          respuestaDerivada: 'A',
          razonamiento: 'La opción A es la respuesta definida por el fixture sintético de esta prueba.',
          opcionesRevision: opciones.map((opcion) => ({ clave: opcion.clave, evaluacion: `Evaluación sintética de la opción ${opcion.clave}.` })),
          fuentes: [{ titulo: 'Fixture de prueba', referencia: 'Clave controlada por los datos sintéticos de esta E2E.' }]
        }
      });
      expect(verificacionResp.status()).toBe(201);
      const revisarResp = await request.post(`${base}/banco-preguntas/reactivos/${reactivoId}/revisar`, { headers: auth, data: {} });
      expect(revisarResp.status()).toBe(200);
      const publicarResp = await request.post(`${base}/banco-preguntas/reactivos/${reactivoId}/publicar`, { headers: auth, data: {} });
      expect(publicarResp.status()).toBe(200);
    }
    return { periodoId: String(periodo._id), alumnoId: String(alumno._id), alumnoMatricula: String(alumno.matricula), temaId };
  }

  test('genera y descarga desde la interfaz el lote sintético completo de 14 alumnos', async ({ page, request }) => {
    const sufijo = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nombreMateria = `Materia E2E Lote ${sufijo}`;
    const apiBase = `http://127.0.0.1:${docenteApiPort}/api`;

    await page.goto('/acceso');
    await page.getByRole('button', { name: 'Registrar', exact: true }).dispatchEvent('click');
    const registrarCorreo = page.getByRole('button', { name: /Registrar con correo/i });
    if (await registrarCorreo.isVisible().catch(() => false)) await registrarCorreo.click();
    await page.fill('input[placeholder="Ej. Juan Carlos"]', 'Docente');
    await page.getByLabel('Apellidos', { exact: true }).fill('Lote E2E');
    await page.fill('input[type="email"]', `lote_${sufijo}@evaluapro.local`);
    await page.fill('input[type="password"]', 'P@ssword123');
    await page.getByRole('button', { name: /Crear cuenta/i }).click({ noWaitAfter: true });
    await expect(page.getByRole('button', { name: 'Banco', exact: true })).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Materias', exact: true }).click();
    const mostrarFormularioMateria = page.getByRole('button', { name: /Mostrar formulario/i });
    if (await mostrarFormularioMateria.isVisible().catch(() => false)) await mostrarFormularioMateria.click();
    await page.locator('label:has-text("Nombre de la materia") >> input').fill(nombreMateria);
    await page.locator('label:has-text("Fecha de inicio") >> input').fill('2026-01-01');
    await page.locator('label:has-text("Fecha de término") >> input').fill('2026-12-31');
    await page.locator('label:has-text("Grupos") >> input').fill('Grupo A');
    await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
    await expect(page.getByText(new RegExp(nombreMateria, 'i')).first()).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Alumnos', exact: true }).click();
    const matriculaInicial = `CUH${Math.floor(100000000 + Math.random() * 899999999)}`;
    await page.getByLabel('Matrícula').fill(matriculaInicial);
    await page.locator('label:has-text("Nombres") >> input').fill('Alumno');
    await page.locator('label:has-text("Apellidos") >> input').fill('Lote 01');
    await page.getByRole('combobox', { name: 'Materia del alumno', exact: true }).selectOption({ index: 1 });
    await page.locator('label:has-text("Grupo") >> input').fill('Grupo A');
    await page.getByRole('button', { name: /Crear alumno/i }).click();
    await expect(page.getByText(/Alumno Lote 01/i).first()).toBeVisible({ timeout: 20_000 });

    const fixture = await crearFixtureAcademico(page, request, 5);
    const token = await page.evaluate(() => localStorage.getItem('tokenDocente'));
    if (!token) throw new Error('No hay token docente en el contexto E2E');
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    for (let indice = 2; indice <= 14; indice += 1) {
      const matricula = `CUH${String(900000000 + indice).padStart(9, '0')}`;
      const alta = await request.post(`${apiBase}/alumnos`, {
        headers: auth,
        data: { periodoId: fixture.periodoId, matricula, nombres: 'Alumno', apellidos: `Lote ${String(indice).padStart(2, '0')}`, grupo: 'Grupo A', activo: true }
      });
      expect(alta.status()).toBe(201);
    }

    await page.reload();
    await page.getByRole('button', { name: 'Diseño de Exámenes', exact: true }).click();
    const formulario = page.getByRole('region', { name: 'Formulario de plantilla' });
    const tituloPlantilla = `Plantilla E2E Lote ${sufijo}`;
    await formulario.getByLabel('Título', { exact: false }).fill(tituloPlantilla);
    await formulario.getByLabel('Materia', { exact: false }).selectOption(fixture.periodoId);
    await page.getByRole('button', { name: /Tema E2E Integral/i }).click();
    await formulario.getByLabel('Preguntas del examen').fill('5');
    await formulario.getByRole('button', { name: 'Crear plantilla', exact: true }).click();
    await expect(formulario.getByText('Plantilla creada', { exact: true })).toBeVisible({ timeout: 20_000 });

    const previewPlantilla = page.getByRole('button', { name: 'Previsualizar PDF', exact: true }).first();
    await expect(previewPlantilla).toBeVisible({ timeout: 20_000 });
    const previewResponse = page.waitForResponse((response) => response.url().includes('/previsualizar/pdf/visual') && response.status() === 200);
    const resumenPreviewResponse = page.waitForResponse((response) => response.url().endsWith('/previsualizar') && response.request().method() === 'GET');
    await previewPlantilla.click();
    await previewResponse;
    const resumenPreview = await resumenPreviewResponse;
    expect(resumenPreview.status()).toBe(200);
    expect(await resumenPreview.json()).toMatchObject({ layoutConfirmado: true, totalDisponibles: 5, totalUsados: 5 });
    await expect(page.getByText(/^PDF real:/)).toBeVisible({ timeout: 20_000 });

    await page.getByRole('tab', { name: /Generar Paquete PDF\/OMR/i }).click();
    const generacion = page.getByRole('tabpanel', { name: 'Generar Paquete PDF/OMR' });
    const selectorPlantilla = generacion.locator('select').first();
    const opcionPlantilla = selectorPlantilla.locator('option', { hasText: tituloPlantilla });
    await expect(opcionPlantilla).toBeAttached({ timeout: 20_000 });
    const plantillaId = await opcionPlantilla.getAttribute('value');
    expect(plantillaId).toBeTruthy();
    await selectorPlantilla.selectOption(plantillaId!);
    await expect(generacion.getByRole('button', { name: 'Generar lote PDF consolidado (14 alumnos)' })).toBeEnabled();

    const enviosLote: Array<Record<string, unknown>> = [];
    page.on('request', (solicitud) => {
      if (solicitud.method() === 'POST' && solicitud.url().includes('/examenes/generados/lote')) {
        enviosLote.push(solicitud.postDataJSON() as Record<string, unknown>);
      }
    });
    await generacion.getByRole('button', { name: 'Generar lote PDF consolidado (14 alumnos)' }).click();
    const confirmacion = page.getByRole('alertdialog');
    await expect(confirmacion.getByRole('heading', { name: 'Generar paquete masivo' })).toBeVisible();
    await expect(confirmacion).toContainText('Se generarán 14 exámenes');
    const respuestaLotePromise = page.waitForResponse((respuesta) => respuesta.url().includes('/examenes/generados/lote') && respuesta.request().method() === 'POST');
    await confirmacion.getByRole('button', { name: 'Sí, generar paquete', exact: true }).click();
    const respuestaLote = await respuestaLotePromise;
    expect(respuestaLote.status()).toBe(201);
    const lote = await respuestaLote.json();
    expect(lote.totalAlumnos).toBe(14);
    expect(lote.totalPaginas).toBe(28);
    expect(lote.examenesGenerados).toHaveLength(14);
    expect(new Set(lote.examenesGenerados.map((examen: { folio: string }) => examen.folio)).size).toBe(14);
    expect(enviosLote).toHaveLength(1);
    expect(enviosLote[0]).toMatchObject({ plantillaId, confirmarMasivo: true, variantPolicy: 'unique' });
    expect(enviosLote[0]).not.toHaveProperty('grupo');
    await expect(generacion.getByRole('status')).toContainText('Generación de paquete lista. Alumnos: 14. Exámenes generados: 14.', { timeout: 60_000 });

    const progresoResponse = await request.get(`${apiBase}/examenes/generados/lote/${encodeURIComponent(lote.loteId)}/progreso?plantillaId=${encodeURIComponent(plantillaId!)}&totalEsperado=14`, { headers: auth });
    expect(progresoResponse.status()).toBe(200);
    const progreso = await progresoResponse.json();
    expect(progreso).toMatchObject({ loteId: lote.loteId, totalEsperado: 14, generados: 14, completado: true, loteRegistrado: true, artefactoVerificado: true, totalPaginas: 28, pdfSha256: lote.pdfSha256 });

    const descargaPdfPromise = page.waitForEvent('download');
    const respuestaPdfPromise = page.waitForResponse((respuesta) => respuesta.url().includes(`/examenes/generados/lote/${encodeURIComponent(lote.loteId)}/pdf`) && respuesta.request().method() === 'GET');
    await generacion.getByRole('button', { name: 'Descargar PDF consolidado', exact: true }).click();
    const [descargaPdf, respuestaPdf] = await Promise.all([descargaPdfPromise, respuestaPdfPromise]);
    const rutaPdf = await descargaPdf.path();
    if (!rutaPdf) throw new Error('La descarga del PDF consolidado no produjo ruta temporal');
    const bytesPdf = fs.readFileSync(rutaPdf);
    expect(bytesPdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(createHash('sha256').update(bytesPdf).digest('hex')).toBe(lote.pdfSha256);
    expect((await respuestaPdf.allHeaders())['x-evaluapro-pdf-sha256']).toBe(lote.pdfSha256);
    expect((await respuestaPdf.allHeaders())['x-evaluapro-pdf-pages']).toBe('28');

    // SPEC-070 REQ-030. Cerrar únicamente la materia sintética de esta prueba.
    const cierre = await request.post(`${apiBase}/periodos/${fixture.periodoId}/actualizar`, {
      headers: auth, data: { fechaFin: '2026-01-02' }
    });
    expect(cierre.ok()).toBeTruthy();
    const rutaLote = `/examenes/generados/lote/${encodeURIComponent(lote.loteId)}`;
    const historial = page.getByRole('tabpanel', { name: /Historial de Lotes/i });
    await page.getByRole('tab', { name: /Historial de Lotes/i }).click();
    const esperarArchivo = () => page.waitForResponse(
      respuesta => respuesta.request().method() === 'POST' && respuesta.url().endsWith(`${rutaLote}/archivar`)
    );
    const archivar = async () => {
      await historial.getByRole('button', { name: /Archivar paquete completo/ }).click();
      const respuesta = esperarArchivo();
      await page.getByRole('button', { name: 'Sí, archivar lote' }).click();
      return respuesta;
    };
    // El servidor confirma el cambio, pero la respuesta original no llega a la interfaz.
    await page.route(`**${rutaLote}/archivar`, async route => {
      const original = await route.fetch();
      expect(original.status()).toBe(200);
      expect(await original.json()).toMatchObject({ loteId: lote.loteId, archivado: true, repetida: false });
      await route.fulfill({ status: 503, json: { mensaje: 'Respuesta interrumpida durante la prueba' } });
    }, { times: 1 });
    const interrumpida = await archivar();
    expect(interrumpida.status()).toBe(503);
    const reintento = await archivar();
    expect(reintento.status()).toBe(200);
    expect(reintento.request().postDataJSON()).toEqual(interrumpida.request().postDataJSON());
    expect(await reintento.json()).toMatchObject({ loteId: lote.loteId, archivado: true, repetida: true });
    const sinSesion = await request.post(`${apiBase}${rutaLote}/restaurar`, {
      data: { clientRequestId: randomUUID() }
    });
    expect(sinSesion.status()).toBe(401);
    const archivados = await request.get(`${apiBase}/examenes/generados/lotes?archivado=true`, { headers: auth });
    expect(archivados.status()).toBe(200);
    expect((await archivados.json()).lotes).toMatchObject([{ loteId: lote.loteId, archivado: true }]);
    expect((await request.get(`${apiBase}${rutaLote}/pdf`, { headers: auth })).status()).toBe(410);

    await historial.getByRole('button', { name: 'Restaurar paquete de 14 exámenes' }).click();
    const restauracion = page.waitForResponse(respuesta => respuesta.url().endsWith(`${rutaLote}/restaurar`));
    await page.getByRole('button', { name: 'Sí, restaurar paquete' }).click();
    expect((await restauracion).status()).toBe(200);
    const auditoria = await request.get(`${apiBase}${rutaLote}/auditoria`, { headers: auth });
    expect(auditoria.status()).toBe(200);
    expect((await auditoria.json()).eventos).toMatchObject([{ accion: 'restaurar' }, { accion: 'archivar' }]);
    const descargaRestaurada = page.waitForEvent('download');
    const pdfRestaurado = page.waitForResponse(r => r.url().endsWith(`${rutaLote}/pdf`));
    await historial.getByRole('button', { name: /Descargar PDF consolidado/ }).click();
    const respuestaRestaurada = await pdfRestaurado;
    expect(respuestaRestaurada.status()).toBe(200);
    expect(await respuestaRestaurada.headerValue('x-evaluapro-pdf-pages')).toBe('28');
    const rutaRestaurada = await (await descargaRestaurada).path();
    if (!rutaRestaurada) throw new Error('No se recuperó el PDF del lote restaurado');
    expect(createHash('sha256').update(fs.readFileSync(rutaRestaurada)).digest('hex')).toBe(lote.pdfSha256);
  });

  test('conserva y exporta la calificación manual tras recargar', async ({ page, request }) => {
    const api = `http://127.0.0.1:${docenteApiPort}/api`;
    const registro = await request.post(`${api}/autenticacion/registrar`, {
      data: { nombreCompleto: 'Docente de prueba', correo: `f06-${randomUUID()}@prueba.test`, contrasena: 'Secreto123!' }
    });
    expect(registro.status()).toBe(201);
    const { token } = await registro.json();
    const headers = { Authorization: `Bearer ${token}` };
    const periodo = await request.post(`${api}/periodos`, {
      headers, data: { nombre: 'Materia F06', fechaInicio: '2026-01-01', fechaFin: '2026-12-31', grupos: ['A'] }
    });
    expect(periodo.status()).toBe(201);
    const periodoId = (await periodo.json()).periodo._id;
    const matricula = 'CUH512410168';
    const alumno = await request.post(`${api}/alumnos`, {
      headers, data: { periodoId, matricula, nombres: 'Ana', apellidos: 'Prueba', grupo: 'A' }
    });
    expect(alumno.status()).toBe(201);
    await page.addInitScript(tokenDocente => localStorage.setItem('tokenDocente', tokenDocente), token);
    await page.goto('/');
    const abrirDetalle = async () => {
      await page.getByRole('button', { name: 'Calificaciones', exact: true }).click();
      await page.getByRole('combobox', { name: 'Materia', exact: true }).selectOption(periodoId);
      await page.getByRole('button', { name: new RegExp(`Ver detalle.*${matricula}`) }).click();
      await page.getByRole('button', { name: 'Primer Parcial', exact: true }).click();
    };
    await abrirDetalle();
    const examen = page.getByRole('spinbutton', { name: /Examen 1er Parcial/ });
    await examen.fill('4.67');
    const guardado = page.waitForResponse(respuesta => respuesta.request().method() === 'POST'
      && respuesta.url().endsWith('/lista-academica/calificaciones'));
    await page.getByRole('button', { name: 'Guardar examen', exact: true }).click();
    expect((await guardado).status()).toBe(201);
    await page.reload();
    await abrirDetalle();
    await expect(examen).toHaveValue('4.67');

    const archivo = await crearPlantilla(matricula);
    await page.getByRole('button', { name: 'Cerrar detalle' }).click();
    await page.getByRole('button', { name: /Reportes y exportación/i }).click();
    const reportes = page.getByRole('form', { name: 'Reportes de calificaciones' });
    await reportes.getByRole('combobox', { name: 'Periodo de calificaciones' }).selectOption(periodoId);
    const plantilla = page.getByRole('region', { name: 'Completar una lista existente' });
    await plantilla.getByLabel('Plantilla XLSX del curso').setInputFiles({
      name: 'lista.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: archivo
    });
    const descargar = plantilla.getByRole('button', { name: 'Descargar copia completada' });
    await expect(descargar).toBeDisabled();
    await plantilla.getByRole('button', { name: 'Revisar lista' }).click();
    await expect(plantilla.getByLabel('Vista previa de exportación de lista')).toContainText('1 de 1');
    const eventoDescarga = page.waitForEvent('download');
    await descargar.click();
    const rutaDescargada = await (await eventoDescarga).path();
    if (!rutaDescargada) throw new Error('El navegador no guardó el XLSX');
    const libro = await JSZip.loadAsync(fs.readFileSync(rutaDescargada));
    const notas = await libro.file('xl/worksheets/sheet1.xml')?.async('string');
    expect(notas).toContain('<x:c r="AM11" s="39"><x:v>4.67</x:v></x:c>');
    expect(notas).toContain('<x:f>SUM(AJ11,AK11)</x:f>');
  });

  test('persiste y reabre el pase de lista entre navegador, API y resumen', async ({ page, request }) => {
    const sufijo = String(Date.now()) + '-' + String(Math.floor(Math.random() * 1000));
    const nombreMateria = 'Materia E2E Asistencias ' + sufijo;
    const matricula = 'CUH' + String(Math.floor(100000000 + Math.random() * 899999999));
    const nombreAlumno = 'Alumno Asistencia ' + sufijo;
    const temaAsistencia = 'Pase persistencia E2E ' + sufijo;
    const apiBase = 'http://127.0.0.1:' + docenteApiPort + '/api';

    await page.goto('/acceso');
    await page.getByRole('button', { name: 'Registrar', exact: true }).dispatchEvent('click');
    const registrarCorreo = page.getByRole('button', { name: /Registrar con correo/i });
    if (await registrarCorreo.isVisible().catch(() => false)) await registrarCorreo.click();
    await page.fill('input[placeholder="Ej. Juan Carlos"]', 'Docente');
    await page.getByLabel('Apellidos', { exact: true }).fill('Asistencias');
    await page.fill('input[type="email"]', 'asistencia_' + sufijo + '@evaluapro.local');
    await page.fill('input[type="password"]', 'P@ssword123');
    await page.getByRole('button', { name: /Crear cuenta/i }).click({ noWaitAfter: true });
    await expect(page.getByRole('button', { name: 'Banco', exact: true })).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Materias', exact: true }).click();
    const mostrarFormularioMateria = page.getByRole('button', { name: /Mostrar formulario/i });
    if (await mostrarFormularioMateria.isVisible().catch(() => false)) await mostrarFormularioMateria.click();
    await expect(page.getByRole('button', { name: 'Crear materia', exact: true })).toBeVisible({ timeout: 15_000 });
    await page.locator('label:has-text("Nombre de la materia") >> input').fill(nombreMateria);
    await page.locator('label:has-text("Fecha de inicio") >> input').fill('2026-01-01');
    await page.locator('label:has-text("Fecha de término") >> input').fill('2026-12-31');
    await page.locator('label:has-text("Grupos") >> input').fill('Grupo A');
    await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
    await expect(page.getByRole('button', { name: /Abrir grupo Grupo A de Materia E2e Asistencias/i })).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Alumnos', exact: true }).click();
    await page.getByLabel('Matrícula').fill(matricula);
    await page.locator('label:has-text("Nombres") >> input').fill(nombreAlumno);
    await page.locator('label:has-text("Apellidos") >> input').fill('E2E');
    await page.getByRole('combobox', { name: 'Materia del alumno', exact: true }).selectOption({ index: 1 });
    await page.locator('label:has-text("Grupo") >> input').fill('Grupo A');
    await page.getByRole('button', { name: /Crear alumno/i }).click();
    await expect(page.getByText(nombreAlumno, { exact: false }).first()).toBeVisible({ timeout: 20_000 });

    const token = await page.evaluate(() => localStorage.getItem('tokenDocente'));
    if (!token) throw new Error('No hay token docente en el contexto E2E');
    const auth = { Authorization: 'Bearer ' + token };
    const [periodosResponse, alumnosResponse] = await Promise.all([
      request.get(apiBase + '/periodos?activo=1', { headers: auth }),
      request.get(apiBase + '/alumnos', { headers: auth })
    ]);
    expect(periodosResponse.status()).toBe(200);
    expect(alumnosResponse.status()).toBe(200);
    const cuerpoPeriodos = await periodosResponse.json();
    const cuerpoAlumnos = await alumnosResponse.json();
    const periodo = (cuerpoPeriodos.periodos ?? cuerpoPeriodos.materias ?? []).find((item: any) => item.nombre?.toLocaleLowerCase('es-MX') === nombreMateria.toLocaleLowerCase('es-MX'));
    const alumno = (cuerpoAlumnos.alumnos ?? []).find((item: any) => item.matricula === matricula);
    expect(periodo?._id).toBeTruthy();
    expect(alumno?._id).toBeTruthy();
    const nombreCompletoAlumno = String(alumno.nombreCompleto);

    await page.getByRole('button', { name: 'Asistencias', exact: true }).click();
    await page.getByLabel('Materia o Periodo Académico').selectOption(periodo._id);
    await page.getByLabel('Filtrar por Grupo').selectOption('Grupo A');
    await page.getByLabel('Grupo académico').selectOption('Grupo A');
    await expect(page.getByLabel('Grupo académico')).toHaveValue('Grupo A');
    await page.getByPlaceholder('Ej. Unidad 2').fill(temaAsistencia);

    const crearSesionResponse = page.waitForResponse((response) =>
      response.url().includes('/asistencias/sesiones') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Crear e Iniciar Pase de Lista', exact: true }).click();
    const sesionResponse = await crearSesionResponse;
    expect(sesionResponse.status()).toBe(201);
    const { sesion } = await sesionResponse.json();
    expect(sesion?._id).toBeTruthy();
    expect(sesion?.periodoId).toBe(periodo._id);
    expect(sesion?.grupo).toBe('Grupo A');

    // SPEC-038 REQ-001 y SPEC-039 REQ-004. La matrícula identifica al alumno dentro de la materia.
    const alta = { matricula, nombreCompleto: 'Otro alumno', correo: 'otro@prueba.test', grupo: 'Grupo A' };
    const duplicado = await request.post(`${apiBase}/alumnos`, {
      headers: auth, data: { ...alta, periodoId: periodo._id }
    });
    expect(duplicado.status()).toBe(409);
    const otraMateria = await request.post(`${apiBase}/periodos`, {
      headers: auth, data: { nombre: 'Otro periodo de prueba', fechaInicio: '2026-01-01', fechaFin: '2026-12-31', grupos: ['Grupo A'] }
    });
    expect(otraMateria.status()).toBe(201);
    const otroPeriodoId = (await otraMateria.json()).periodo._id;
    const otraAlta = await request.post(`${apiBase}/alumnos`, {
      headers: auth, data: { ...alta, periodoId: otroPeriodoId }
    });
    expect(otraAlta.status()).toBe(201);
    const otroId = (await otraAlta.json()).alumno._id;
    expect(otroId).not.toBe(alumno._id);
    const rutaRegistros = `${apiBase}/asistencias/sesiones/${sesion._id}/registros`;
    const cruce = await request.post(rutaRegistros, {
      headers: auth, data: { registros: [{ alumnoId: alumno._id, estado: 'F' }, { alumnoId: otroId, estado: 'F' }] }
    });
    expect(cruce.status()).toBe(400);
    const trasRechazo = await request.get(rutaRegistros, { headers: auth });
    expect(trasRechazo.status()).toBe(200);
    expect((await trasRechazo.json()).registros).toEqual([]);

    const marcarFalta = page.getByRole('button', { name: 'Marcar a ' + nombreCompletoAlumno + ' como Falta', exact: true });
    await expect(marcarFalta).toBeVisible();
    await marcarFalta.scrollIntoViewIfNeeded();
    await expect(marcarFalta).toBeInViewport();
    await marcarFalta.click();
    await expect(marcarFalta).toHaveAttribute('aria-pressed', 'true');

    const guardarAsistenciaResponse = page.waitForResponse((response) =>
      response.url().includes('/asistencias/sesiones/' + sesion._id + '/registros') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Guardar lista', exact: true }).click();
    const guardado = await guardarAsistenciaResponse;
    expect(guardado.status()).toBeLessThan(300);
    expect((await guardado.json()).total).toBe(1);
    await expect(page.getByRole('tab', { name: 'Resumen General', exact: true })).toHaveClass(/activo/);

    const resumenAlumno = page.getByRole('row').filter({ hasText: nombreCompletoAlumno });
    await expect(resumenAlumno.locator('td').nth(2)).toHaveText('Grupo A');
    await expect(resumenAlumno.locator('td').nth(4)).toHaveText('1');
    await expect(resumenAlumno).toContainText('0%');

    await page.reload();
    await expect(page.getByRole('button', { name: 'Banco', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Asistencias', exact: true }).click();
    await page.getByLabel('Materia o Periodo Académico').selectOption(periodo._id);
    const sesionGuardada = page.getByRole('button', { name: new RegExp(temaAsistencia) });
    await expect(sesionGuardada).toBeVisible({ timeout: 20_000 });
    await sesionGuardada.click();
    const faltaReabierta = page.getByRole('button', { name: 'Marcar a ' + nombreCompletoAlumno + ' como Falta', exact: true });
    await expect(faltaReabierta).toHaveAttribute('aria-pressed', 'true');

    const registrosPersistidos = await request.get(apiBase + '/asistencias/sesiones/' + sesion._id + '/registros', {
      headers: auth
    });
    expect(registrosPersistidos.status()).toBe(200);
    const cuerpoPersistido = await registrosPersistidos.json();
    expect(cuerpoPersistido.registros).toHaveLength(1);
    expect(cuerpoPersistido.registros).toEqual(expect.arrayContaining([
      expect.objectContaining({ alumnoId: alumno._id, estado: 'F', periodoId: periodo._id, grupo: 'Grupo A' })
    ]));

    await page.getByRole('tab', { name: 'Resumen General', exact: true }).click();
    const resumenTrasReapertura = page.getByRole('row').filter({ hasText: nombreCompletoAlumno });
    await expect(resumenTrasReapertura.locator('td').nth(2)).toHaveText('Grupo A');
    await expect(resumenTrasReapertura.locator('td').nth(4)).toHaveText('1');
    await expect(resumenTrasReapertura).toContainText('0%');
  });

  test('recorre diseño, generación, entrega, evaluación, calificación y publicación', async ({ page, request }) => {
    // Este recorrido captura decenas de estados; limitar las imágenes al viewport
    // evita acumular cientos de MB de capturas full-page y colgar Chromium al final.
    const screenshotWithinViewport = page.screenshot.bind(page);
    page.screenshot = (options = {}) => screenshotWithinViewport({ ...options, fullPage: false });

    const reactUnknownTagWarnings: string[] = [];
    page.on('pageerror', (error) => console.error(`[E2E pageerror] ${error.stack || error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        const { url, lineNumber, columnNumber } = message.location();
        console.error(`[E2E console.error @ ${url}:${lineNumber}:${columnNumber}] ${message.text()}`);
        if (message.text().includes('is unrecognized in this browser')) reactUnknownTagWarnings.push(message.text());
      }
    });
    const sufijo = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const outputDir = process.env.E2E_SCREENSHOT_DIR || path.join(process.cwd(), 'docs', 'assets', 'ui');
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    // Paso 1: Acceso / Login
    await page.goto('/acceso');
    await expect(page.getByRole('button', { name: 'Registrar', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '07_acceso_login.png'), fullPage: true, animations: 'disabled' });

    await page.getByRole('button', { name: 'Registrar', exact: true }).dispatchEvent('click');
    const registrarCorreo = page.getByRole('button', { name: /Registrar con correo/i });
    if (await registrarCorreo.isVisible().catch(() => false)) await registrarCorreo.click();
    await page.fill('input[placeholder="Ej. Juan Carlos"]', 'Docente');
    await page.getByLabel('Apellidos', { exact: true }).fill('Journey');
    await page.fill('input[type="email"]', `journey_${sufijo}@evaluapro.local`);
    await page.fill('input[type="password"]', 'P@ssword123');
    await page.screenshot({ path: path.join(outputDir, '08_acceso_registro_form.png'), fullPage: true });

    await page.getByRole('button', { name: /Crear cuenta/i }).click({ noWaitAfter: true });
    await expect(page.getByRole('button', { name: 'Banco', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '10_tablero_inicial.png'), fullPage: true });

    // Paso 2: Materias
    const nombreMateria = `Materia E2E Integral ${sufijo}`;
    await page.getByRole('button', { name: 'Materias', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Materias', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '11_materia_seccion.png'), fullPage: true });

    const mostrarFormularioMateria = page.getByRole('button', { name: /Mostrar formulario/i });
    if (await mostrarFormularioMateria.isVisible().catch(() => false)) {
      await mostrarFormularioMateria.click();
    }
    await expect(page.getByRole('button', { name: 'Crear materia', exact: true })).toBeVisible({ timeout: 15_000 });
    await page.locator('label:has-text("Nombre de la materia") >> input').fill(nombreMateria);
    await page.locator('label:has-text("Fecha de inicio") >> input').fill('2026-01-01');
    await page.locator('label:has-text("Fecha de término") >> input').fill('2026-12-31');
    await page.locator('label:has-text("Grupos") >> input').fill('Grupo A');
    await page.screenshot({ path: path.join(outputDir, '12_materia_formulario_llenado.png'), fullPage: true });

    await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
    await expect(page.getByText(new RegExp(nombreMateria, 'i')).first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '13_materia_creada_lista.png'), fullPage: true });

    const btnArchivadas = page.getByRole('button', { name: /Ver archivadas/i });
    if (await btnArchivadas.isVisible().catch(() => false)) {
      await btnArchivadas.click();
      await page.screenshot({ path: path.join(outputDir, '14_materia_archivadas_vista.png'), fullPage: true });
      await page.getByRole('button', { name: /Ver activas/i }).click();
    }

    // Paso 3: Alumnos
    await page.getByRole('button', { name: 'Alumnos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Alumnos', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '15_alumno_seccion.png'), fullPage: true });

    const matricula = `CUH${Math.floor(100000000 + Math.random() * 899999999)}`;
    await page.getByLabel('Matrícula').fill(matricula);
    await page.locator('label:has-text("Nombres") >> input').fill('Alumno');
    await page.locator('label:has-text("Apellidos") >> input').fill('Integral');
    await page.getByRole('combobox', { name: 'Materia del alumno', exact: true }).selectOption({ index: 1 });
    await page.locator('label:has-text("Grupo") >> input').fill('Grupo A');
    await page.screenshot({ path: path.join(outputDir, '16_alumno_datos_llenados.png'), fullPage: true });

    await page.getByRole('button', { name: /Crear alumno/i }).click();
    await expect(page.getByText(/Alumno Integral/i).first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '17_alumno_creado_lista.png'), fullPage: true });

    // Paso 3b: Asistencias y Temarios
    const tabAsistencias = page.getByRole('button', { name: 'Asistencias', exact: true });
    if (await tabAsistencias.isVisible().catch(() => false)) {
      await tabAsistencias.click();
      await expect(page.getByRole('heading', { name: 'Asistencias', exact: true })).toBeVisible({ timeout: 20_000 });
      await page.screenshot({ path: path.join(outputDir, '18_asistencias_seccion.png'), fullPage: true, animations: 'disabled' });
    }
    const tabTemarios = page.getByRole('button', { name: 'Temarios', exact: true });
    if (await tabTemarios.isVisible().catch(() => false)) {
      await tabTemarios.click();
      await expect(page.getByRole('heading', { name: 'Temarios', exact: true })).toBeVisible({ timeout: 20_000 });
      await page.screenshot({ path: path.join(outputDir, '19_temarios_seccion.png'), fullPage: true, animations: 'disabled' });
    }

    const fixture = await crearFixtureAcademico(page, request);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Banco', exact: true })).toBeVisible({ timeout: 20_000 });

    // Paso 4: Banco
    await page.getByRole('button', { name: 'Banco', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Banco de preguntas/i })).toBeVisible();
    await expect(page.getByText('Reactivo integral 1', { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '20_banco_seccion.png'), fullPage: true });

    // Paso 5: Plantillas
    await page.getByRole('button', { name: 'Diseño de Exámenes', exact: true }).click({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Diseño de Exámenes', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '24_plantilla_seccion.png'), fullPage: true, animations: 'disabled' });

    const formularioPlantilla = page.getByRole('region', { name: 'Formulario de plantilla' });
    await formularioPlantilla.getByLabel('Título', { exact: false }).fill(`Plantilla E2E Integral ${sufijo}`);
    await formularioPlantilla.getByLabel('Materia', { exact: false }).selectOption(fixture.periodoId);
    const temaIntegral = page.getByRole('button', { name: /Tema E2E Integral/i });
    await expect(temaIntegral).toBeVisible({ timeout: 20_000 });
    await temaIntegral.click();
    await expect(temaIntegral).toHaveClass(/plantillas-tema-chip--selected/);
    // El banco se valida con 20 reactivos arriba; el tramo PDF/OMR usa un fixture
    // deliberadamente pequeño para medir el flujo completo sin saturar el runner.
    await expect(formularioPlantilla.getByRole('status', { name: 'Presupuesto de páginas no editable' }))
      .toHaveText('Parcial · 2 páginas · 1 hoja dúplex');
    await formularioPlantilla.getByLabel('Preguntas del examen').fill('5');
    await expect(formularioPlantilla.getByLabel('Preguntas del examen')).toHaveValue('5');
    await page.screenshot({ path: path.join(outputDir, '25_plantilla_formulario.png'), fullPage: true });

    await formularioPlantilla.getByRole('button', { name: 'Crear plantilla', exact: true }).click();
    await expect(formularioPlantilla.getByText('Plantilla creada', { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '26_plantilla_creada_exito.png'), fullPage: true });

    const previewPlantilla = page.getByRole('button', { name: 'Previsualizar PDF', exact: true }).first();
    await expect(previewPlantilla).toBeVisible({ timeout: 20_000 });
    const previewResponse = page.waitForResponse((response) => response.url().includes('/previsualizar/pdf') && response.status() === 200);
    await previewPlantilla.click();
    await previewResponse;
    const paginasPreview = page.locator('.plantillas-preview__pdfPage img');
    await expect(paginasPreview.first()).toBeVisible({ timeout: 20_000 });
    await expect.poll(
      () => paginasPreview.first().evaluate((imagen) => (imagen as HTMLImageElement).naturalWidth),
      { message: 'La página renderizada del PDF debe cargar con dimensiones reales', timeout: 20_000 }
    ).toBeGreaterThan(0);
    await expect(page.getByText(/^PDF real:/)).toBeVisible();
    await expect(page.locator('.toast-viewport .toast')).toHaveCount(0, { timeout: 12_000 });
    await page.screenshot({ path: path.join(outputDir, '26a_plantilla_preview_pdf.png'), fullPage: true });

    await page.getByRole('tab', { name: /Generar Paquete PDF\/OMR/i }).click();
    const generacion = page.getByRole('tabpanel', { name: 'Generar Paquete PDF/OMR' });
    await expect(generacion).toBeVisible({ timeout: 20_000 });
    const plantillaSelect = generacion.locator('select').first();
    const plantillaOption = plantillaSelect.locator('option', { hasText: `Plantilla E2E Integral ${sufijo}` });
    await expect(plantillaOption).toBeAttached({ timeout: 20_000 });
    const plantillaId = await plantillaOption.getAttribute('value');
    expect(plantillaId).toBeTruthy();
    await plantillaSelect.selectOption(plantillaId!);
    await generacion.getByRole('button', { name: /Examen Individual de Muestra/i }).click();
    await page.screenshot({ path: path.join(outputDir, '27_plantilla_panel_generar.png'), fullPage: true });

    const generarResponse = page.waitForResponse((response) => response.url().includes('/examenes/generados') && response.request().method() === 'POST');
    await page.getByRole('button', { name: /Generar examen individual/i }).click();
    expect((await generarResponse).status()).toBeLessThan(400);
    await expect(generacion.getByRole('status')).toContainText(/Examen generado/i, { timeout: 30_000 });
    await expect(generacion.getByRole('button', { name: /Ver historial de lotes/i })).toBeVisible();
    await generacion.getByRole('button', { name: /Ver historial de lotes/i }).click();
    const historial = page.getByRole('tabpanel', { name: 'Historial de Lotes' });
    await expect(historial).toBeVisible({ timeout: 20_000 });
    await expect(historial.getByText(/Folio:/).first()).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: path.join(outputDir, '28_examen_generado_pdf.png'), fullPage: true });

    // Paso 6: OMR
    const descargarHojaOmr = page.getByRole('button', { name: /^Descargar hoja OMR del folio / });
    await expect(descargarHojaOmr).toBeVisible({ timeout: 30_000 });
    const descargaOmr = page.waitForEvent('download');
    await descargarHojaOmr.click();
    const omrDownload = await descargaOmr;
    const omrPath = await omrDownload.path();
    if (!omrPath) throw new Error('La descarga de la hoja OMR no produjo ruta temporal');
    await page.screenshot({ path: path.join(outputDir, '29_omr_descarga_hoja.png'), fullPage: true });

    const omrInput = historial.locator('.plantillas-omr input[type="file"]').first();
    await omrInput.setInputFiles({
      name: omrDownload.suggestedFilename() || 'hoja-omr.pdf',
      mimeType: 'application/pdf',
      buffer: fs.readFileSync(omrPath)
    });
    await page.screenshot({ path: path.join(outputDir, '30_omr_panel_carga.png'), fullPage: true });

    await page.getByRole('button', { name: 'Procesar capturas', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Trabajo OMR', exact: true })).toBeVisible({ timeout: 60_000 });
    await page.screenshot({ path: path.join(outputDir, '31_omr_job_procesando.png'), fullPage: true });

    await expect(historial.getByText('Estado: Completado', { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Finalizar trabajo', exact: true })).toHaveCount(0);
    await page.screenshot({ path: path.join(outputDir, '32_omr_ingesta_completada.png'), fullPage: true });

    const examen = await page.evaluate(async ({ plantillaTitulo, apiPort }) => {
      const token = localStorage.getItem('tokenDocente');
      const base = `http://127.0.0.1:${apiPort}/api`;
      const respuesta = await fetch(`${base}/examenes/plantillas`, { headers: { Authorization: `Bearer ${token}` } });
      const plantillas = await respuesta.json();
      const plantilla = (plantillas.plantillas ?? []).find((item: any) => item.titulo === plantillaTitulo);
      const generados = await fetch(`${base}/examenes/generados?plantillaId=${encodeURIComponent(plantilla._id)}&limite=10`, { headers: { Authorization: `Bearer ${token}` } });
      const cuerpo = await generados.json();
      const item = cuerpo.examenes?.[0];
      if (!item?.folio || !item?._id) throw new Error('No se encontró el examen generado para el journey');
      return { examenId: String(item._id), folio: String(item.folio) };
    }, { plantillaTitulo: `Plantilla E2E Integral ${sufijo}`, apiPort: docenteApiPort });

    // Paso 7: Entrega
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.getByRole('button', { name: 'Entrega', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Entrega', exact: true })).toHaveAttribute('aria-current', 'page', { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Vinculación manual por folio', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.locator('.entregas-qr-companion > summary').click();
    await expect(page.locator('details.entregas-qr-companion')).toHaveJSProperty('open', true);
    await expect.poll(async () => {
      const imagen = page.getByRole('img', { name: 'QR para abrir en movil', exact: true });
      if (await page.getByText(/QR no disponible\. Abre este enlace manualmente/i).isVisible().catch(() => false)) return true;
      if (await imagen.count() === 0) return false;
      return imagen.evaluate((element) => {
        const image = element as HTMLImageElement;
        return image.complete && image.naturalWidth > 0;
      });
    }, { message: 'El QR de Entrega debe decodificarse o mostrar su fallback textual', timeout: 10_000 }).toBe(true);
    await page.screenshot({ path: path.join(outputDir, '33_entrega_seccion.png'), fullPage: true });

    await expect(page.getByLabel('Folio impreso del examen', { exact: true })).toBeVisible();
    await page.getByLabel('Folio impreso del examen', { exact: true }).fill(examen.folio);
    await page.getByRole('combobox', { name: 'Alumno receptor', exact: true }).selectOption(fixture.alumnoId);
    await page.screenshot({ path: path.join(outputDir, '34_entrega_folio_llenado.png'), fullPage: true });

    const entregaResponse = page.waitForResponse((response) => response.url().includes('/entregas/vincular-folio'));
    await page.getByRole('button', { name: 'Vincular examen', exact: true }).click();
    expect((await entregaResponse).status()).toBeLessThan(400);
    await expect(page.getByText(/Entregados/i).first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '35_entrega_vinculada_exito.png'), fullPage: true });

    // Paso 8: Evaluaciones
    await page.getByRole('button', { name: 'Evaluaciones', exact: true }).click();
    const iconoAlumnos = page.locator('.evaluaciones-panel__head .banco-mini-kpi__icon').nth(1).locator('svg');
    await expect(iconoAlumnos).toBeVisible();
    await expect(iconoAlumnos.locator('path, circle, line, polyline, rect')).not.toHaveCount(0);
    expect(await iconoAlumnos.evaluate((svg) =>
      svg.namespaceURI === 'http://www.w3.org/2000/svg'
      && Array.from(svg.children).every((element) => element.namespaceURI === 'http://www.w3.org/2000/svg')
    )).toBe(true);
    await page.mouse.move(1, 1);
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
    await page.screenshot({ path: path.join(outputDir, '36_evaluaciones_seccion.png'), fullPage: true });

    const evaluaciones = page.locator('.evaluaciones-panel');
    await evaluaciones.getByRole('combobox', { name: 'Periodo', exact: true }).selectOption(fixture.periodoId);
    await evaluaciones.getByRole('combobox', { name: 'Alumno', exact: true }).selectOption(fixture.alumnoId);
    await evaluaciones.getByRole('button', { name: 'Guardar política', exact: true }).click();
    await expect(evaluaciones).toContainText(/guardada|política/i, { timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '37_evaluaciones_politica_guardada.png'), fullPage: true });

    await evaluaciones.getByRole('tab', { name: 'Evidencias', exact: true }).click();
    await expect(evaluaciones.getByRole('tabpanel', { name: 'Evidencias' })).toBeVisible();
    await evaluaciones.getByLabel('Título de la evidencia', { exact: true }).fill('Evidencia visual integral');
    await evaluaciones.getByLabel('Calificación').fill('4.5');
    await evaluaciones.getByLabel('Ponderación').fill('2');
    const evidenciaResponse = page.waitForResponse((response) => response.url().includes('/evaluaciones/v2/evidencias') && response.request().method() === 'POST');
    await evaluaciones.getByRole('button', { name: 'Guardar evidencia', exact: true }).click();
    expect((await evidenciaResponse).status()).toBeLessThan(400);
    await expect(evaluaciones).toContainText(/guardada|evidencia/i, { timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '38_evaluaciones_evidencia_guardada.png'), fullPage: true });

    // Paso 9: Calificaciones
    await page.getByRole('button', { name: 'Calificaciones', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Calificaciones', exact: true })).toBeVisible({ timeout: 20_000 });
    const listaFisica = page.locator('.calificaciones-consulta');
    await listaFisica.locator('.calificaciones-consulta__subject select').selectOption(fixture.periodoId);
    const filaListaFisica = listaFisica.locator('tbody tr').filter({ hasText: fixture.alumnoMatricula });
    await expect(filaListaFisica).toBeVisible({ timeout: 20_000 });
    await filaListaFisica.getByRole('button', { name: /Ver detalle de/ }).click();
    await expect(page.getByText('Examen 1er Parcial automático · referencia')).toBeVisible();
    const examenPrimerParcial = page.getByRole('spinbutton', { name: 'Examen 1er Parcial · 0–5.25 (incluye bono de guía)' });
    await expect(examenPrimerParcial).toHaveAttribute('max', '5.25');
    await examenPrimerParcial.fill('5.25');
    const [examenPrimerParcialResponse] = await Promise.all([
      page.waitForResponse((response) => response.url().includes('/analiticas/lista-academica/calificaciones') && response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Guardar examen' }).click()
    ]);
    expect(examenPrimerParcialResponse.status()).toBe(201);
    await expect(examenPrimerParcial).toHaveValue('5.25');
    await expect(page.getByRole('button', { name: 'Guardar examen' })).toBeEnabled();

    await page.getByRole('button', { name: 'Segundo Parcial', exact: true }).click();
    await expect(page.getByText('Examen 2do Parcial automático · referencia')).toBeVisible();
    await page.getByRole('spinbutton', { name: 'Práctica 2do Parcial · 0–10' }).fill('7.5');
    const [practicaListaResponse] = await Promise.all([
      page.waitForResponse((response) => response.url().includes('/analiticas/lista-academica/calificaciones') && response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Guardar práctica' }).click()
    ]);
    expect(practicaListaResponse.status()).toBe(201);
    await expect(page.getByRole('spinbutton', { name: 'Práctica 2do Parcial · 0–10' })).toHaveValue('7.5');
    await expect(page.getByRole('button', { name: 'Guardar práctica' })).toBeEnabled();
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 20_000 });
    const examenSegundoParcial = page.getByRole('spinbutton', { name: 'Examen 2do Parcial · 0–5.25' });
    await examenSegundoParcial.fill('5.25');
    const editorSegundoParcial = page.getByRole('region', { name: 'Columnas físicas del Segundo Parcial' });
    const guardarExamenSegundoParcial = editorSegundoParcial.getByRole('button', { name: 'Guardar examen', exact: true });
    await expect(guardarExamenSegundoParcial).toBeVisible();
    await expect(guardarExamenSegundoParcial).toBeEnabled();
    const [respuestaExamenSegundoParcial] = await Promise.all([
      page.waitForResponse((response) => response.url().includes('/analiticas/lista-academica/calificaciones') && response.request().method() === 'POST'),
      guardarExamenSegundoParcial.click()
    ]);
    expect(respuestaExamenSegundoParcial.status()).toBe(201);
    await expect(examenSegundoParcial).toHaveValue('5.25');
    const themeButton = page.locator('button.boton--tema');
    for (let attempt = 0; attempt < 3 && await themeButton.getAttribute('aria-label') !== 'Tema: Claro'; attempt += 1) {
      await themeButton.click();
    }
    await expect(themeButton).toHaveAttribute('aria-label', 'Tema: Claro');
    await expect(page.locator('.calificaciones-consulta__detail')).toHaveCSS('color', 'rgb(16, 32, 51)');
    await expect(page.locator('.calificaciones-consulta__manual-editors label > span').first()).toHaveCSS('color', 'rgb(51, 78, 104)');
    const fieldContrast = await page.locator('.calificaciones-consulta__subject select').evaluate((element) => {
      const context = document.createElement('canvas').getContext('2d');
      if (!context) throw new Error('Canvas 2D no disponible para verificar contraste.');
      const readComposite = (foreground: string) => {
        context.fillStyle = '#fff';
        context.fillRect(0, 0, 1, 1);
        context.fillStyle = foreground;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
      };
      const luminance = (color: number[]) => color.reduce((sum, channel, index) => {
        const linear = channel / 255 <= 0.04045 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4;
        return sum + linear * [0.2126, 0.7152, 0.0722][index];
      }, 0);
      const style = getComputedStyle(element);
      const background = luminance(readComposite(style.backgroundColor));
      const foreground = luminance(readComposite(style.color));
      return {
        theme: document.documentElement.dataset.theme,
        ratio: (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05)
      };
    });
    expect(fieldContrast.theme).toBe('light');
    expect(fieldContrast.ratio).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator('.calificaciones-workspace-nav button.is-active strong')).toHaveCSS('color', 'rgb(16, 32, 51)');
    await expect(page.locator('.calificaciones-workspace-nav button.is-active small')).toHaveCSS('color', 'rgb(51, 78, 104)');
    const captionAccesible = page.locator('.calificaciones-consulta__table caption.sr-only');
    await expect(captionAccesible).toBeAttached({ timeout: 20_000 });
    await expect(captionAccesible).toHaveCSS('position', 'absolute');
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 20_000 });
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(outputDir, '39_calificaciones_seccion.png'), fullPage: true, animations: 'disabled' });

    await page.getByRole('button', { name: /Revisión y captura/i }).click();
    const panelManual = page.locator('.calificaciones-manual-panel');
    await panelManual.getByLabel('Alumno').selectOption(fixture.alumnoId);
    await expect(panelManual.getByLabel('Examen entregado').locator('option')).toHaveCount(2, { timeout: 20_000 });
    await panelManual.getByLabel('Examen entregado').selectOption(examen.examenId);
    await panelManual.getByRole('button', { name: 'Usar examen para calificación manual', exact: true }).click();
    await expect(page.getByText('Modo manual activado para el examen seleccionado.', { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('spinbutton', { name: 'Aciertos obtenidos' }).fill('1');
    await expect(page.getByRole('checkbox', { name: /Confirmar marca de guía/i })).toBeDisabled();
    // One correct answer out of 20 is 0.25 on the 0–5 exam scale.
    await expect(page.getByText(/Calificación final: 0\.25 \/ 5\.00/i)).toBeVisible();
    await page.screenshot({ path: path.join(outputDir, '40_calificaciones_modo_manual.png'), fullPage: true });

    const previsualizarCalificacion = page.getByRole('button', { name: 'Analizar marca y previsualizar', exact: true });
    const previewCalificacionResponse = page.waitForResponse((response) => response.url().includes('/calificaciones/calificar') && response.request().method() === 'POST');
    await previsualizarCalificacion.click();
    const previewCalificacionReal = await previewCalificacionResponse;
    expect(previewCalificacionReal.status()).toBe(200);
    const previewCalificacion = await previewCalificacionReal.json();
    expect(Number(previewCalificacion.preview.calificacionExamenFinalTexto)).toBe(0.25);
    expect(Number(previewCalificacion.preview.bonoTexto)).toBe(0);
    await expect(page.getByRole('button', { name: 'Guardar calificación', exact: true })).toBeEnabled();

    const guardarCalificacion = page.getByRole('button', { name: 'Guardar calificación', exact: true });
    const calificarResponse = page.waitForResponse((response) => response.url().includes('/calificaciones/calificar') && response.request().method() === 'POST');
    await guardarCalificacion.click();
    const calificarResponseReal = await calificarResponse;
    expect(calificarResponseReal.status()).toBeLessThan(400);
    const calificacionGuardada = await calificarResponseReal.json();
    expect(Number(calificacionGuardada.calificacion.bonoTexto)).toBe(0);
    expect(Number(calificacionGuardada.calificacion.calificacionExamenFinalTexto)).toBe(0.25);
    await expect(page.getByLabel('Panel de calificación').getByText('Calificación guardada', { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: path.join(outputDir, '41_calificaciones_guardada_exito.png'), fullPage: true });

    // Paso 10: Reportes
    await page.getByRole('button', { name: /Reportes y exportación/i }).click();
    const reportes = page.getByRole('form', { name: 'Reportes de calificaciones', exact: true });
    await reportes.getByRole('combobox', { name: 'Periodo de calificaciones', exact: true }).selectOption(fixture.periodoId);
    await page.screenshot({ path: path.join(outputDir, '42_reportes_seccion.png'), fullPage: true });

    const descargaCsv = page.waitForEvent('download');
    await reportes.getByRole('button', { name: 'Descargar CSV', exact: true }).click();
    const csvDownload = await descargaCsv;
    expect(await csvDownload.path()).toBeTruthy();
    await page.screenshot({ path: path.join(outputDir, '43_reportes_descarga_csv.png'), fullPage: true });

    const descargaXlsx = page.waitForEvent('download');
    await reportes.getByRole('button', { name: 'Descargar XLSX', exact: true }).click();
    const xlsxDownload = await descargaXlsx;
    expect(await xlsxDownload.path()).toBeTruthy();
    await page.screenshot({ path: path.join(outputDir, '44_reportes_descarga_xlsx.png'), fullPage: true });

    // Paso 11: Sincronización & Backup
    await page.getByRole('button', { name: 'Sincronización', exact: true }).click();
    await page.screenshot({ path: path.join(outputDir, '45_sincronizacion_seccion.png'), fullPage: true });

    const backupPanel = page.getByRole('heading', { name: 'Respaldo completo del equipo', exact: true }).locator('..');
    await backupPanel.getByLabel('Contraseña actual', { exact: true }).fill('P@ssword123');
    const descargaBackup = page.waitForEvent('download');
    await backupPanel.getByRole('button', { name: 'Exportar respaldo completo', exact: true }).click();
    const backupDownload = await descargaBackup;
    const backupPath = await backupDownload.path();
    if (!backupPath) throw new Error('La exportación de backup no produjo ruta temporal');
    expect(backupDownload.suggestedFilename()).toMatch(/\.ep-snapshot$/);
    await expect(backupPanel).toContainText('Instantánea exportada', { timeout: 20_000 });
    await expect(backupPanel).toContainText('checksum', { timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '46_backup_exportar_cifrado.png'), fullPage: true });

    await backupPanel.getByLabel('Contraseña actual', { exact: true }).fill('P@ssword123');
    await backupPanel.getByLabel(/Importar respaldo completo \(\.ep-snapshot\)/i).setInputFiles(backupPath);
    await expect(page.getByRole('button', { name: 'Sí, reemplazar e importar', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '47_backup_importar_paquete.png'), fullPage: true });
    const paginaTrasImportar = page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame());
    await page.getByRole('button', { name: 'Sí, reemplazar e importar', exact: true }).click();
    await paginaTrasImportar;

    // Paso 12: Publicación
    await page.getByRole('button', { name: 'Sincronización', exact: true }).click();
    await page.getByRole('link', { name: 'Publicar en Portal Alumno', exact: true }).click();
    const publicar = page.getByRole('heading', { name: 'Publicación y acceso al Portal Alumno', exact: true }).locator('..');
    await publicar.getByRole('combobox', { name: 'Materia para publicar', exact: true }).selectOption(fixture.periodoId);
    await page.screenshot({ path: path.join(outputDir, '48_publicacion_publicar.png'), fullPage: true });

    const codigoResponse = page.waitForResponse((response) => response.url().includes('/sincronizaciones/codigo-acceso') && response.request().method() === 'POST');
    await publicar.getByRole('button', { name: 'Generar código de acceso', exact: true }).click();
    expect((await codigoResponse).status()).toBeLessThan(400);
    const codigoGenerado = page.getByRole('region', { name: 'Código de acceso generado' });
    await expect(codigoGenerado.getByText('Listo para compartir', { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: path.join(outputDir, '49_publicacion_codigo_generado.png'), fullPage: true });

    const publicarResponse = page.waitForResponse((response) => response.url().includes('/sincronizaciones/publicar') && response.request().method() === 'POST');
    await publicar.getByRole('button', { name: 'Publicar resultados', exact: true }).click();
    const respuestaPublicacion = await publicarResponse;
    expect(respuestaPublicacion.status(), `Respuesta de publicación: ${await respuestaPublicacion.text()}`).toBeLessThan(400);

    const codigoAcceso = (await codigoGenerado.locator('code').textContent())?.trim();
    if (!codigoAcceso) throw new Error('No se pudo extraer el código de acceso visible.');

    // Paso 13: Portal Alumno
    await page.goto(`http://127.0.0.1:${alumnoWebPort}/acceso`);
    await expect(page.getByLabel('Código de acceso', { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '50_portal_alumno_acceso.png'), fullPage: true });

    await page.getByRole('textbox', { name: 'Código de acceso', exact: true }).fill(codigoAcceso);
    await page.getByLabel('Matrícula').fill(fixture.alumnoMatricula);
    await page.screenshot({ path: path.join(outputDir, '51_portal_alumno_credenciales.png'), fullPage: true });

    await page.getByRole('button', { name: /Consultar/i }).click();
    await expect(page.getByText(/Resultados disponibles/i)).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: path.join(outputDir, '52_portal_alumno_resultados_lista.png'), fullPage: true });

    const resultadoAlumno = page.getByRole('listitem').filter({ hasText: examen.folio });
    await resultadoAlumno.getByRole('button', { name: /Ver detalle/i }).click();
    await expect(resultadoAlumno).toContainText(/Comparativa|Detalle|Respuesta/i, { timeout: 20_000 });
    await page.screenshot({ path: path.join(outputDir, '53_portal_alumno_detalle.png'), fullPage: true });

    // Paso 14: Cuenta
    await page.goto('/acceso');
    await page.getByRole('button', { name: 'Cuenta', exact: true }).click();
    await expect(page.locator('.cuenta-panel')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Cuenta', exact: true })).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: path.join(outputDir, '54_docente_cuenta_perfil.png'), fullPage: true });

    // Classroom aislado: valida interfaz y consentimiento sin OAuth ni escritura real en Google.
    const corsHeaders = {
      'access-control-allow-origin': `http://127.0.0.1:${process.env.E2E_DOCENTE_WEB_PORT || '4173'}`,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'Authorization, Content-Type, If-None-Match'
    };
    let classroomImportFinished = false;
    let classroomJobRequest: Record<string, unknown> | null = null;
    let classroomJobPolls = 0;
    await page.route('**/api/evaluaciones/evidencias**', async (route) => {
      const evidencias = classroomImportFinished ? [{
        id: 'evidencia-classroom-e2e',
        alumnoId: fixture.alumnoId,
        titulo: 'Ejercicios vencidos E2E',
        fechaEvidencia: '2026-10-14T12:00:00.000Z',
        calificacionDecimal: 9,
        estadoCaptura: 'calificada',
        fuente: 'classroom',
        classroom: {
          courseId: 'curso-classroom-e2e',
          courseWorkId: 'cw-classroom-e2e',
          submissionId: 'submission-classroom-e2e',
          courseWorkTitle: 'Ejercicios vencidos E2E',
          assignedGrade: 90,
          maxPoints: 100,
          submissionState: 'TURNED_IN'
        }
      }] : [];
      return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ evidencias }) });
    });
    await page.route('**/api/autenticacion/capacidades-integraciones', (route) => route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: 'application/json',
      body: JSON.stringify({ capacidadesIntegraciones: { classroomBackend: true, passwordLoginAllowed: true } })
    }));
    await page.route('**/api/evaluaciones/v2/classroom/**', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });
      const url = new URL(request.url());
      if (url.pathname.endsWith('/estado')) {
        return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ estado: { conectado: true, correoGoogle: 'classroom-fixture@evaluapro.local' } }) });
      }
      if (url.pathname.endsWith('/cursos')) {
        return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ cursos: [{ id: 'curso-classroom-e2e', name: 'Curso Classroom E2E', courseState: 'ACTIVE' }] }) });
      }
      if (url.pathname.includes('/actividades')) {
        return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ actividades: [{
          id: 'cw-classroom-e2e', title: 'Ejercicios vencidos E2E', maxPoints: 100, state: 'PUBLISHED',
          mapeo: { corte: 2, destinoColumna: 'Tareas y Ejercicios 2do Parcial', activo: true }
        }] }) });
      }
      if (url.pathname.includes('/alumnos')) {
        return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ alumnosLocales: [], alumnosClassroom: [] }) });
      }
      if (url.pathname.endsWith('/importaciones/preview')) {
        const resultado = {
          planHash: 'a'.repeat(64),
          totalActividades: 1, graded: 1, pending: 0, unmatched: 0, wouldCreate: 1, wouldUpdate: 0,
          submissionsProcesadas: 1, importadas: 0, actualizadas: 0, omitidas: 0, errores: [],
          actividades: [{
            courseWorkId: 'cw-classroom-e2e', courseWorkTitle: 'Ejercicios vencidos E2E', corte: 2,
            destinoColumna: 'Tareas y Ejercicios 2do Parcial', submissions: [{
              submissionId: 'submission-classroom-e2e', alumnoId: fixture.alumnoId, alumnoNombre: 'Alumno Integral',
              estadoClassroom: 'TURNED_IN', vencida: false, puedeConfirmarFaltante: false,
              faltanteExplicito: false, fechaVencimiento: '2026-09-20T23:59:00.000Z'
            }]
          }],
        };
        return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify(resultado) });
      }
      if (url.pathname.endsWith('/importaciones/jobs') && request.method() === 'POST') {
        classroomJobRequest = request.postDataJSON() as Record<string, unknown>;
        return route.fulfill({ status: 202, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({
          jobId: 'job-classroom-e2e', estado: 'queued', progreso: 0, total: 1
        }) });
      }
      if (url.pathname.endsWith('/importaciones/jobs/job-classroom-e2e') && request.method() === 'GET') {
        classroomJobPolls += 1;
        if (classroomJobPolls === 1) {
          return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({
            jobId: 'job-classroom-e2e', estado: 'running', progreso: 0, total: 1
          }) });
        }
        classroomImportFinished = true;
        return route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({
          jobId: 'job-classroom-e2e', estado: 'succeeded', progreso: 1, total: 1,
          resultado: {
            totalActividades: 1, submissionsProcesadas: 1, importadas: 1, actualizadas: 0, omitidas: 0, errores: [],
            actividades: [{ courseWorkId: 'cw-classroom-e2e', courseWorkTitle: 'Ejercicios vencidos E2E', corte: 2,
              destinoColumna: 'Tareas y Ejercicios 2do Parcial', submissions: [{
                submissionId: 'submission-classroom-e2e', alumnoId: fixture.alumnoId, alumnoNombre: 'Alumno Integral',
                estadoClassroom: 'TURNED_IN', assignedGrade: 90, maxPoints: 100
              }] }]
          }
        }) });
      }
      return route.fulfill({ status: 404, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ error: 'Ruta Classroom E2E no prevista' }) });
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Classroom', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Classroom', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Google Classroom', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Calificaciones', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Calificaciones', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('navigation', { name: 'Espacios de calificaciones' }).getByRole('button', { name: /05 Classroom/ }).click();
    const classroomConsulta = page.locator('.calificaciones-workspace-view');
    await expect(classroomConsulta.getByRole('heading', { name: 'Calificaciones asignadas y evidencias', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(classroomConsulta.getByRole('option', { name: 'Curso Classroom E2E' })).toBeAttached({ timeout: 20_000 });
    await classroomConsulta.getByRole('combobox', { name: 'Curso de Classroom' }).selectOption('curso-classroom-e2e');
    await classroomConsulta.getByRole('button', { name: 'Previsualizar evaluación continua' }).click();
    await expect(classroomConsulta).toContainText('1 actividades · 1 calificadas', { timeout: 20_000 });
    await classroomConsulta.getByRole('button', { name: 'Confirmar y sincronizar selección' }).click();
    const confirmacionClassroom = page.getByRole('alertdialog', { name: 'Actualizar evaluación continua' });
    await expect(confirmacionClassroom).toBeVisible({ timeout: 10_000 });
    await confirmacionClassroom.getByRole('button', { name: 'Sincronizar selección' }).click();
    await expect(classroomConsulta).toContainText('Sincronización completada. Nuevas: 1; actualizadas: 0. Evidencias releídas.', { timeout: 20_000 });
    await expect(classroomConsulta).toContainText('90 / 100', { timeout: 10_000 });
    expect(classroomJobRequest).toMatchObject({ periodoId: fixture.periodoId, planHash: 'a'.repeat(64) });
    expect(classroomJobRequest?.clientRequestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(classroomJobPolls).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate((key) => localStorage.getItem(key), `evaluapro.classroom.importRequest:${fixture.periodoId}`)).toBeNull();
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
    await page.screenshot({ path: path.join(outputDir, '55_classroom_consulta_calificaciones.png'), fullPage: true, animations: 'disabled' });
    expect(reactUnknownTagWarnings, 'No deben generarse etiquetas DOM desconocidas durante el recorrido GUI').toEqual([]);
  });
});

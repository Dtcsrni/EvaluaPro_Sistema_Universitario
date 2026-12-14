import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const modulePath = 'apps/backend/src/modulos/modulo_escaneo_omr/';
const profiles = [
  ['archivos', /archivoTemporal/i, ['archivoTemporalOmr']],
  ['qr', /etapaQr|qrReferencia|recuperarQr/i, ['omr.recuperarQrIngesta', 'omr.qrReferenciaPdf', 'integracion/qrEscaneoOmr']],
  ['ocr', /ocrPie/i, ['omr.ocrPie', 'omr.ocr.bono']],
  ['ingesta', /ingesta|rasterizador/i, ['rasterizadorIngestaPdfOmr', 'omr.paginasCapturables', 'omr.recuperarQrIngesta']],
  ['jobs', /job|agruparPaginas|paginasCapturables|rutasEscaneo/i, ['omr.jobs.policy', 'omr.job-finalization.policy', 'omr.intentos.repetidos', 'omr.paginasCapturables']],
  ['datos', /dataset|piloto/i, ['omrDatasetExport', 'omr.porFolioDataset', 'omr.dataset-grain', 'integracion/omrDatasetExportApi']],
  ['geometria', /fiducial|duplexOmrGuard/i, ['omr.fiduciales.local', 'omr.geometry.reference']],
  ['decision', /consenso|estadoRespuesta|respuestaRevision|respuestaPuntuable|scoring/i, ['omr.etapaScoring.fallback', 'omr.consenso.robusto', 'omr.estado-respuesta', 'omr.respuestaRevision']],
  ['calificacion', /calificacion|evaluatorCodeFingerprint/i, ['omr.politicaAutoCalificacion', 'calificacion.omr.local', 'omr.etapaScoring.fallback', 'integracion/evaluaciones.modulo']],
  ['motor', /omrCore|imagenProcesamiento|etapaDeteccion|etapaCalidad|omrCvEngine|servicioOmr|ejecutorPipeline|engineRelease/i,
    ['omr.core.decision', 'omr.cv.engine', 'omr.contrato', 'omr.prevalidacion']],
  ['copias', /copiasFormulario/i, ['copiasFormularioOmr']],
  ['diagnostico', /diagnostico|etapaDebug/i, ['omr.runtime-diagnostics']],
  ['contrato', /./, ['omr.contrato', 'omr.prevalidacion']]
];

export const isOmrTest = file => /^tests\/.*omr.*\.test\.tsx?$/i.test(file);
export function isOmrSource(file) {
  return (file.startsWith(modulePath) || /^apps\/backend\/src\/.*omr[^/]*\.ts$/i.test(file)) &&
    /\.(?:ts|js|py|mjs|json)$/i.test(file);
}

export function significantDiff(patch) {
  return patch.split(/\r?\n/).some(line => {
    if (!/^[+-]/.test(line) || /^(?:\+\+\+ |--- )/.test(line)) return false;
    const text = line.slice(1).trim();
    return text && !text.startsWith('//') && !/^\/\*.*\*\/$/.test(text);
  });
}

// CI compara commits. En local también se incluyen índice, árbol de trabajo y archivos nuevos.
export function significantFiles(files, base, head = '', cwd = root) {
  const git = args => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (!files.some(isOmrSource)) return files;
  const from = git(['merge-base', base, head || 'HEAD']).trim();
  return files.filter(file => {
    if (!isOmrSource(file)) return true;
    const patch = git(['diff', '--no-ext-diff', '--no-renames', '-U0', '--ignore-space-at-eol', from,
      ...(head ? [head] : []), '--', file]);
    if (patch || head || git(['ls-files', '--', file]).trim()) return significantDiff(patch);
    const path = resolve(cwd, file);
    return existsSync(path) && significantDiff(readFileSync(path, 'utf8').replace(/^/gm, '+'));
  });
}

export function planOmr(files) {
  const modules = new Set();
  const tests = new Set();
  for (const file of files.filter(isOmrSource)) {
    const name = file.split('/').pop();
    const [id, , selected] = profiles.find(([, pattern]) => pattern.test(name));
    modules.add(id);
    for (const test of selected) tests.add('tests/' + test + '.test.ts');
  }
  const extended = modules.has('motor') || modules.has('geometria');
  return { modules: [...modules], tests: [...tests], extended };
}

// Solo mediante petición específica y con cambios en el módulo correspondiente.
const extendedSuites = {
  motor: ['tests/omr.test.ts'],
  geometria: ['tests/omr.tv4.synthetic.metrics.test.ts'],
  ingesta: ['tests/integracion/omrJobsWorkflow.test.ts'],
  jobs: ['tests/integracion/omrJobsWorkflow.test.ts'],
  ocr: ['tests/pdf.omr.ocr.e2e.test.ts'],
  datos: ['tests/omr.tv4.real-lot-replay.test.ts'],
  calificacion: ['tests/calificacion.omr.lote.test.ts', 'tests/calificacion.omr.payload.test.ts']
};

export function extendedTests(plan, name) {
  if (!plan.modules.includes(name) || !Object.hasOwn(extendedSuites, name)) {
    throw new Error('Bateria OMR no justificada por el cambio: ' + name);
  }
  return extendedSuites[name];
}

export function selectBatches(batches, plan) {
  return batches.flatMap(batch => {
    const args = batch.args.filter(arg => !isOmrTest(arg) || plan.tests.includes(arg));
    return args.some(arg => arg.startsWith('tests/')) ? [{ ...batch, args }] : [];
  });
}

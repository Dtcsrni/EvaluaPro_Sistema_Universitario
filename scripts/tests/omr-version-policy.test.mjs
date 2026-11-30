import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { normalizarSaltosLinea, listarArchivosHuellaEvaluador, calcularHuellaFuentes } from '../../apps/backend/scripts/omr-evaluator-code-hash.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');

function leer(relativo) {
  return fs.readFileSync(path.join(ROOT, relativo), 'utf8');
}

function leerJson(relativo) {
  return JSON.parse(leer(relativo));
}

const policy = leerJson('config/omr-version-policy.json');
const engineRelease = leer('apps/backend/src/modulos/modulo_escaneo_omr/omr/engineRelease.ts');
const backendTemplate = leer('apps/backend/src/modulos/modulo_generacion_pdf/domain/templateCanonico.ts');
const backendTypes = leer('apps/backend/src/modulos/modulo_generacion_pdf/shared/tiposPdf.ts');
const frontendVersion = leer('apps/frontend/src/ui/version/versionInfo.ts');
const versionPage = leer('apps/frontend/src/ui/version/VersionInfoPage.tsx');
const shellDocente = leer('apps/frontend/src/apps/app_docente/ShellDocente.tsx');
const omrWorkflow = leer('apps/frontend/src/apps/app_docente/features/plantillas/components/PlantillasOmrWorkflow.tsx');
const omrActions = leer('apps/frontend/src/apps/app_docente/features/plantillas/hooks/usePlantillasOmrActions.ts');
const packageJson = leerJson('package.json');
const syntheticManifest = leerJson('omr_samples_tv4/manifest.json');

test('la huella OMR canoniza CRLF/LF y saltos finales para ser reproducible', () => {
  assert.equal(normalizarSaltosLinea('contenido\r\n\r\n'), 'contenido\n');
  assert.equal(normalizarSaltosLinea('contenido\n'), 'contenido\n');
  assert.equal(normalizarSaltosLinea('sin salto'), 'sin salto');
});

test('la huella incluye identidad QR, manifiesto y contrato de plantilla', async () => {
  const files = await listarArchivosHuellaEvaluador();
  for (const name of ['qrExamen.ts', 'recoveryManifest.ts', 'templateCanonico.ts', 'contratosOmrHistoricos.ts']) {
    const file = files.find((entry) => entry.file.endsWith(`/${name}`));
    assert.ok(file, `falta ${name}`);
    const before = await calcularHuellaFuentes(files);
    const after = await calcularHuellaFuentes(files, async (target) => {
      const content = await fs.promises.readFile(target, 'utf8');
      return target === file.filePath ? `${content}\n// cambio de prueba\n` : content;
    });
    assert.notEqual(after, before, name);
  }
});

test('la política declara una única identidad OMR canónica', () => {
  assert.equal(policy.active.templateVersion, 4);
  assert.equal(policy.active.contractId, 'omr-canonical-1.0.0');
  assert.equal(policy.active.layoutVersion, '1.1.0-dev.1');
  assert.equal(policy.active.displayLabel, `OMR · ${policy.active.layoutVersion}`);
  assert.equal(policy.active.displayLabel, 'OMR · 1.1.0-dev.1');
  assert.equal(policy.active.wireMarker, 'O1.1.0');
  assert.equal(policy.oldVersionsOperational, false);
  assert.equal(policy.legacyQrReadable, true);
  assert.equal(policy.selectionRule, 'explicit-canonical-only');
  assert.equal(policy.rejectionRule, 'fail-closed');
});

test('el motor OMR/QR tiene release SemVer independiente de app y plantilla', () => {
  assert.match(engineRelease, /id:\s*'evaluapro-omr-qr'/);
  assert.match(engineRelease, /version:\s*'\d+\.\d+\.\d+-dev\.\d+'/);
  assert.match(engineRelease, /channel:\s*'development'/);
  assert.match(engineRelease, /export const OMR_ENGINE_RELEASE/);
  assert.match(leer('apps/backend/src/modulos/modulo_escaneo_omr/servicioOmrCv.ts'), /engineRelease:\s*OMR_ENGINE_RELEASE/);
  assert.match(leer('apps/backend/src/modulos/modulo_escaneo_omr/controladorEscaneoOmr.ts'), /engineRelease:\s*OMR_ENGINE_RELEASE/);
  assert.match(leer('apps/backend/scripts/omr-eval-real-dataset.mjs'), /engineRelease:\s*OMR_ENGINE_RELEASE/);
  assert.doesNotMatch(engineRelease, /package\.json|TEMPLATE_VERSION|TV4/);
});

test('backend y frontend usan la misma versión y etiqueta declaradas', () => {
  assert.match(backendTemplate, /TEMPLATE_VERSION_CANONICA:\s*TemplateVersion\s*=\s*4/);
  assert.match(backendTemplate, /OMR_CANONICAL_CONTRACT_ID\s*=\s*'omr-canonical-1\.0\.0'/);
  assert.match(backendTemplate, /OMR_LAYOUT_RELEASE_VERSION\s*=\s*'1\.1\.0-dev\.1'/);
  assert.match(backendTemplate, /OMR_CANONICAL_DISPLAY_LABEL\s*=\s*`OMR · \$\{OMR_LAYOUT_RELEASE_VERSION\}`/);
  assert.match(backendTypes, /export type TemplateVersion\s*=\s*4/);
  assert.match(frontendVersion, /VITE_OMR_CANONICAL_VERSION/);
  assert.match(frontendVersion, /omr-canonical-1\.0\.0/);
  assert.match(frontendVersion, /OMR · 1.1.0-dev.1/);
  assert.match(versionPage, /(?:Contrato|Motor) OMR:?/);
  assert.match(versionPage, /vm\.omrDisplayLabel/);
  assert.doesNotMatch(versionPage, /Versiones antiguas:/);
});

test('la GUI marca el contrato activo y no presenta OMR V1', () => {
  assert.match(omrWorkflow, /OMR_CANONICAL_DISPLAY_LABEL/);
  assert.match(omrActions, /OMR_CANONICAL_DISPLAY_LABEL/);
  assert.doesNotMatch(`${shellDocente}\n${omrWorkflow}\n${omrActions}`, /OMR V1|assessment V1/i);
});

test('el gate de política está publicado en el contrato raíz', () => {
  assert.equal(packageJson.scripts['test:omr:version-policy'], 'node --test scripts/tests/omr-version-policy.test.mjs');
});

test('los artefactos históricos OMR/PDF fueron retirados del árbol activo', () => {
  const removedPaths = [
    'apps/backend/src/modulos/modulo_escaneo_omr/infra/imagenProcesamientoLegacy.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/domain/layoutTemplateV9.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/domain/layoutTemplateV10.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/domain/templateCompat.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/domain/tv3Compat.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/domain/tv4Compat.ts',
    'apps/backend/src/modulos/modulo_generacion_pdf/infra/html',
    'apps/backend/src/modulos/modulo_generacion_pdf/infra/resolverPdfEngine.ts',
    'apps/backend/src/modulos/modulo_omr_v1',
    'apps/backend/scripts/omr-tv3-e2e.ts',
    'apps/backend/tests/omr.tv3.realGolden.test.ts',
    'apps/backend/tests/omr.v1.workflow.test.ts',
    'scripts/testing/run-omr-tv-gate.mjs',
    'omr_samples_tv3',
    'omr_samples_tv3_real_manual_min',
    'omr_samples_tv3_real_por_folio'
  ];
  for (const relativePath of removedPaths) {
    assert.equal(fs.existsSync(path.join(ROOT, relativePath)), false, relativePath);
  }
  assert.doesNotMatch(leer('apps/backend/tsconfig.json'), /modulo_omr_v1|layoutTemplateV9|infra\/html/);
  assert.doesNotMatch(leer('apps/backend/vitest.config.ts'), /omr\.tv3|omr\.v1|pdf\.renderer\.fallback|pdf\.visual\.baseline/);
});

test('el fixture sintético activo conserva la geometría OMR canónica', () => {
  const mmToPt = (mm) => mm * (72 / 25.4);
  assert.equal(syntheticManifest.datasetType, 'synthetic_tv4');
  assert.equal(syntheticManifest.examSpec.templateVersion, 4);
  assert.equal(syntheticManifest.examSpec.totalQuestions, 20);
  assert.equal(syntheticManifest.examSpec.totalPages, 2);
  assert.equal(syntheticManifest.capturas.length, 12);
  assert.ok(Math.abs(syntheticManifest.renderSpec.marginPt - mmToPt(10)) < 0.001);
  assert.ok(Math.abs(syntheticManifest.renderSpec.cornerMarkerSizePt - mmToPt(7)) < 0.001);
  assert.ok(Math.abs(syntheticManifest.renderSpec.qrSizePt - mmToPt(31)) < 0.001);

  for (const capture of syntheticManifest.capturas) {
    assert.equal(capture.templateVersion, 4, capture.captureId);
    const mapa = JSON.parse(fs.readFileSync(path.join(ROOT, 'omr_samples_tv4', capture.mapaOmrPath), 'utf8'));
    assert.equal(mapa.templateVersion, 4, capture.captureId);
    assert.ok(Math.abs(mapa.marcasPagina.size - mmToPt(7)) < 0.001, capture.captureId);
    assert.ok(Math.abs(mapa.qr.size - mmToPt(31)) < 0.001, capture.captureId);
  }
});


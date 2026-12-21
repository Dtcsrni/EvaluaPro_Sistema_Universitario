/**
 * omr-canonical-gate-runner.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clasificarDatasetPiloto, debeOmitirseDatasetVacioEnCi, resolveConfig, tieneCapturasPiloto } from '../testing/run-omr-canonical-gate.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('runner OMR resuelve el piloto real de la plantilla canónica', () => {
  const resolved = resolveConfig();
  assert.equal(resolved.gate, 'omr-canonical-pilot-real');
  assert.match(resolved.datasetManifest, /omr_samples_tv4_pilot_real\/manifest\.json/);
  assert.match(resolved.wrapperReport, /omr-canonical-gate-wrapper\.json/);
  assert.match(resolved.command, /omr:validate:pilot-real/);
  assert.equal(tieneCapturasPiloto({ capturas: [] }), false);
  assert.equal(tieneCapturasPiloto({ capturas: [{ captureId: 'pilot-001' }] }), true);
});

test('el gate extendido ejecuta el validador requerido y publica su artefacto real', async () => {
  const packageJson = JSON.parse(await fs.readFile(path.join(repoRoot, 'package.json'), 'utf8'));
  const pipeline = JSON.parse(await fs.readFile(path.join(repoRoot, 'ci/pipeline.matrix.json'), 'utf8'));
  const gate = pipeline.stages.find((item) => item.name === 'omr-tv-extended-gate');

  assert.deepEqual(gate?.commands, ['npm run test:omr:canonical:gate:required']);
  assert.deepEqual(gate?.artifacts, [resolveConfig().wrapperReport]);
  assert.equal(packageJson.scripts['test:omr:canonical:gate:required'], 'node scripts/testing/run-omr-canonical-gate.mjs');
});

test('el corpus de CI usa exclusivamente la versión canónica de plantilla vigente', async () => {
  const datasetRoot = path.join(repoRoot, 'omr_samples_tv4');
  const manifest = JSON.parse(await fs.readFile(path.join(datasetRoot, 'manifest.json'), 'utf8'));
  const templateSource = await fs.readFile(
    path.join(repoRoot, 'apps/backend/src/modulos/modulo_generacion_pdf/domain/templateCanonico.ts'),
    'utf8'
  );
  const templateVersionMatch = templateSource.match(/TEMPLATE_VERSION_CANONICA:\s*TemplateVersion\s*=\s*(\d+)/);
  assert.ok(templateVersionMatch, 'la versión canónica debe exponerse en templateCanonico.ts');
  const templateVersionVigente = Number(templateVersionMatch[1]);

  assert.equal(manifest.datasetType, 'synthetic_tv4');
  assert.equal(manifest.examSpec.templateVersion, templateVersionVigente);
  assert.equal(manifest.examSpec.totalPages, 2);
  assert.equal(manifest.examSpec.questionsPerPage, 10);
  assert.equal(manifest.capturas.length, 12);
  assert.ok(manifest.capturas.every((capture) => capture.templateVersion === templateVersionVigente));

  const folios = new Map();
  for (const capture of manifest.capturas) {
    const pages = folios.get(capture.folio) ?? [];
    pages.push(capture.numeroPagina);
    folios.set(capture.folio, pages);

    const mapa = JSON.parse(await fs.readFile(path.join(datasetRoot, capture.mapaOmrPath), 'utf8'));
    assert.equal(mapa.templateVersion, templateVersionVigente, `${capture.captureId} debe usar el mapa de la plantilla vigente`);
    assert.equal(mapa.numeroPagina, capture.numeroPagina);
    await fs.access(path.join(datasetRoot, capture.imagePath));
    await fs.access(path.join(datasetRoot, capture.sourcePdfPath));
  }

  assert.equal(folios.size, 6);
  for (const [folio, pages] of folios) {
    assert.deepEqual(pages.sort(), [1, 2], `${folio} debe tener ambas páginas TV4`);
  }
});

test('el piloto real vacío bloquea la liberación en lugar de producir un falso pase', () => {
  assert.deepEqual(clasificarDatasetPiloto({ capturas: [] }), {
    allowed: false,
    status: 'not_applicable',
    reason: 'dataset_vacio',
    captureCount: 0
  });
  assert.equal(debeOmitirseDatasetVacioEnCi({ capturas: [] }, false), false);
  assert.equal(debeOmitirseDatasetVacioEnCi({ capturas: [] }, true), true);
  assert.equal(debeOmitirseDatasetVacioEnCi({ capturas: [{ captureId: 'pilot-001' }] }, true), false);
});

test('el piloto con capturas se valida en el comando canónico', () => {
  assert.deepEqual(clasificarDatasetPiloto({ capturas: [{ captureId: 'pilot-001' }] }), {
    allowed: true,
    status: 'ready',
    reason: null,
    captureCount: 1
  });
});

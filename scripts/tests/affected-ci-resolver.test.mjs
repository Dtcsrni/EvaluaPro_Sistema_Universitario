/**
 * affected-ci-resolver.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

import { evaluateAffectedChangeSet } from '../testing/resolve-affected-ci.mjs';

const root = process.cwd();
const config = JSON.parse(fs.readFileSync(path.join(root, 'ci', 'affected-test-map.json'), 'utf8'));

test('el panel instalado activa sus pruebas y los contratos del instalador', () => {
  for (const file of ['scripts/dashboard-refresh-policy.mjs', 'scripts/dashboard.html', 'scripts/launcher-dashboard.mjs']) {
    const { commands } = evaluateAffectedChangeSet(config, [file]);
    assert.ok(commands.includes('npm run test:dashboard:refresh'), file);
    assert.ok(commands.includes('npm run test:installer-hub:contract'), file);
  }
  for (const file of ['scripts/generate-installation-manifest.ps1', 'scripts/testing/e2e-sandbox.mjs']) {
    assert.ok(evaluateAffectedChangeSet(config, [file]).matchedGroups.installer, file);
  }
});

test('frontend-only activa frontend y ux, pero no backend ni perf/compliance', () => {
  const result = evaluateAffectedChangeSet(config, ['apps/frontend/src/ui/App.tsx']);

  assert.equal(result.escalation, 'affected');
  assert.equal(result.matchedGroups.frontend, true);
  assert.equal(result.matchedGroups.backend, false);
  assert.equal(result.matchedGates['ux-visual-check'], true);
  assert.equal(result.matchedGates['perf-check'], false);
  assert.equal(result.matchedGates['clean-architecture-check'], false);
  assert.equal(result.matchedGates['compliance-evidence'], false);
  assert.equal(result.matchedJobs.core_frontend, true);
  assert.equal(result.matchedJobs.ext_funcionales, true);
  assert.equal(result.matchedJobs.ext_perf_arquitectura, false);
  assert.equal(result.matchedJobs.ext_compliance_evidencia, false);
});

test('los cambios en los E2E de GUI ejecutan el gate visual y funcional', () => {
  const result = evaluateAffectedChangeSet(config, [
    'tests/gui-responsive/journey-docente-integral.spec.ts',
    'tests/gui-responsive/responsive-docente.spec.ts'
  ]);

  assert.equal(result.matchedGroups.frontend, true);
  assert.equal(result.matchedGroups.gui_e2e, true);
  assert.equal(result.escalation, 'full-extended');
  assert.equal(result.matchedJobs.core_frontend, true);
  assert.equal(result.matchedGates['ux-visual-check'], true);
  assert.equal(result.matchedJobs.ext_funcionales, true);
  assert.ok(result.selectedJobs.includes('ext_funcionales'));
});

test('guardas WCAG activan frontend antes de integrar cambios en PR', () => {
  const guards = [
    'scripts/wcag-guard.mjs',
    'scripts/tests/ui-contrast-audit.mjs',
    'scripts/tests/wcag-guard.contract.test.mjs',
    'docs/WCAG_UI_POLICY.md'
  ];

  for (const guard of guards) {
    const result = evaluateAffectedChangeSet(config, [guard]);
    assert.equal(result.matchedGroups.frontend, true, `${guard} debe activar el grupo frontend`);
    assert.equal(result.matchedJobs.core_frontend, true, `${guard} debe ejecutar el core frontend`);
    assert.equal(result.matchedGates['ux-visual-check'], true, `${guard} debe ejecutar el gate UX`);
  }
});

test('docs-only activa docs y evita gates extended no relacionados', () => {
  const result = evaluateAffectedChangeSet(config, ['docs/README.md']);

  assert.equal(result.escalation, 'affected');
  assert.equal(result.matchedGroups.docs, true);
  assert.equal(result.matchedJobs.core_contract_docs_gov, true);
  assert.equal(result.matchedJobs.ext_funcionales, false);
  assert.equal(result.matchedJobs.ext_perf_arquitectura, false);
  assert.equal(result.matchedJobs.ext_compliance_evidencia, false);
});

test('cambios SDD/TDD y del auditor seleccionan solo los checks locales SDD', () => {
  for (const file of [
    'docs/specs/SPEC-170_sdd_auditoria_estricta_por_defecto.spec.md',
    'docs/POLITICA_SDD.md',
    'docs/POLITICA_TDD.md',
    'scripts/sdd-audit.mjs',
    'scripts/tests/sdd-audit.test.mjs'
  ]) {
    const result = evaluateAffectedChangeSet(config, [file]);

    assert.equal(result.matchedGroups.docs, true, `${file} debe activar el grupo docs`);
    assert.ok(result.commands.includes('npm run sdd:audit'));
    assert.ok(result.commands.includes('npm run test:sdd:policy'));
  }
});

test('cambios CI escalan el workflow a gates extendidos sin seleccionar jobs funcionales directamente', () => {
  const fromCi = evaluateAffectedChangeSet(config, ['ci/pipeline.matrix.json']);
  const fromRelease = evaluateAffectedChangeSet(config, ['scripts/release/promote-stable.mjs']);

  assert.equal(fromCi.escalation, 'full-extended');
  assert.equal(fromCi.matchedGroups.ci_tooling, true);
  assert.equal(fromCi.matchedJobs.core_contract_docs_gov, true);
  assert.equal(fromCi.matchedJobs.ext_funcionales, false);
  assert.equal(fromCi.matchedJobs.ext_perf_arquitectura, false);
  assert.equal(fromRelease.escalation, 'affected');
  assert.equal(fromRelease.matchedGroups.release, true);
  assert.equal(fromRelease.matchedJobs.core_contract_docs_gov, true);
  assert.equal(fromRelease.matchedJobs.ext_funcionales, false);
  assert.equal(fromRelease.matchedJobs.ext_perf_arquitectura, false);
});

test('workflow Package Images y contratos de workflows activan las suites que validan cambios CI', () => {
  const packageWorkflow = evaluateAffectedChangeSet(config, ['.github/workflows/package.yml']);
  const workflowContract = evaluateAffectedChangeSet(config, ['scripts/tests/ci-workflow-contract.test.mjs']);
  const rootScriptPolicy = evaluateAffectedChangeSet(config, ['package.json']);

  assert.equal(packageWorkflow.matchedGroups.release, true);
  assert.equal(packageWorkflow.escalation, 'affected');
  assert.equal(packageWorkflow.matchedJobs.core_contract_docs_gov, true);
  assert.equal(packageWorkflow.matchedGates['perf-check'], false);
  assert.equal(workflowContract.matchedGroups.ci_tooling, true);
  assert.equal(workflowContract.matchedGroups.shared, false);
  assert.equal(workflowContract.escalation, 'full-extended');
  assert.equal(workflowContract.matchedJobs.core_contract_docs_gov, true);
  assert.equal(rootScriptPolicy.matchedGroups.ci_tooling, true);
  assert.equal(rootScriptPolicy.matchedGroups.shared, false);
  assert.equal(rootScriptPolicy.escalation, 'full-extended');
  assert.equal(rootScriptPolicy.matchedJobs.ext_funcionales, false);
});

test('cambios del actualizador activan su suite enfocada en Core', () => {
  for (const file of [
    'scripts/update-manager.mjs',
    'scripts/tests/update-manager.test.mjs'
  ]) {
    const result = evaluateAffectedChangeSet(config, [file]);
    assert.equal(result.matchedGroups.updater, true, `${file} debe activar el grupo updater`);
    assert.ok(result.commands.includes('npm run test:update'), `${file} debe ejecutar test:update`);
    assert.equal(result.matchedJobs.core_contract_docs_gov, true, `${file} debe ejecutar el trabajo Core correspondiente`);
    assert.equal(result.escalation, 'affected');
  }
});

test('los gates OMR solo corren cuando cambia OMR o su dataset', () => {
  const unrelatedBackend = evaluateAffectedChangeSet(config, [
    'apps/backend/src/modulos/modulo_asistencias/servicioAsistencia.ts'
  ]);
  const omrTest = evaluateAffectedChangeSet(config, [
    'apps/backend/tests/archivoTemporalOmr.test.ts'
  ]);

  assert.equal(unrelatedBackend.matchedGroups.backend, true);
  assert.equal(unrelatedBackend.matchedGroups.backend_omr, false);
  assert.equal(unrelatedBackend.matchedGates['omr-tv-extended-gate'], false);
  assert.equal(unrelatedBackend.matchedJobs.ext_funcionales, false);
  assert.equal(omrTest.matchedGroups.backend_omr, false);
  assert.equal(omrTest.matchedGates['omr-tv-extended-gate'], false);
  const scoped = evaluateAffectedChangeSet(config, ['apps/backend/src/modulos/modulo_escaneo_omr/archivoTemporalOmr.ts']);
  assert.deepEqual(scoped.omr.modules, ['archivos']);
  assert.equal(scoped.matchedGates['omr-tv-extended-gate'], false);
  const core = evaluateAffectedChangeSet(config, ['apps/backend/src/modulos/modulo_escaneo_omr/omrCore.ts']);
  assert.equal(core.matchedGates['omr-tv-extended-gate'], true);
  assert.equal(omrTest.matchedGates['pdf-print-check'], false);
  assert.equal(omrTest.matchedGates['dataset-prodlike-check'], false);
});

test('cambios al runner de cobertura seleccionan solo los contratos focales de infraestructura', () => {
  const result = evaluateAffectedChangeSet(config, [
    'scripts/testing/run-backend-coverage-batches.mjs',
    'scripts/testing/source-tree-identity.mjs',
    'scripts/tests/source-tree-identity.test.mjs'
  ]);

  assert.equal(result.matchedGroups.coverage_runner, true);
  assert.equal(result.matchedGroups.backend, false);
  assert.equal(result.matchedGroups.backend_omr, false);
  assert.equal(result.matchedGroups.ci_tooling, false);
  assert.equal(result.escalation, 'affected');
  assert.equal(result.matchedJobs.core_contract_docs_gov, true);
  assert.ok(result.commands.some((command) => command.includes('affected-ci-resolver.test.mjs')));
  assert.ok(result.commands.some((command) => command.includes('backend-test-batches.test.mjs')));
  assert.ok(result.commands.some((command) => command.includes('source-tree-identity.test.mjs')));
  assert.equal(result.commands.includes('npm run test:backend:ci'), false);
});

test('shared backend compartido escala al menos a full-core', () => {
  const result = evaluateAffectedChangeSet(config, ['apps/backend/src/compartido/seguridad/token.ts']);

  assert.equal(result.escalation, 'full-core');
  assert.equal(result.matchedGroups.shared, true);
  assert.equal(result.matchedJobs.core_backend_portal, true);
  assert.equal(result.matchedJobs.core_frontend, true);
});

test('cambios classroom activan auditoria focal desde el mapa afectado', () => {
  const result = evaluateAffectedChangeSet(config, [
    'apps/backend/src/modulos/modulo_integraciones_classroom/servicioSyncClassroom.ts'
  ]);

  assert.equal(result.matchedGroups.classroom, true);
  assert.equal(result.matchedGates['classroom-audit-check'], true);
  assert.equal(result.matchedJobs.core_backend_portal, true);
});

test('cambios installer activan contrato en el integrador core', () => {
  const installerContractFiles = [
    'scripts/installer-burn/InstallerBurnHelper.ps1',
    'scripts/tests/installer-hub-contract.test.mjs',
    'scripts/tests/installer-upgrade-e2e-contract.test.mjs',
    'scripts/tests/github-release-asset-download.test.mjs',
    'scripts/tests/windows-release-smoke-ownership.test.mjs',
    'scripts/tests/windows-release-smoke.test.mjs',
    'scripts/tests/runtime-env.test.mjs',
    'scripts/tests/installer-flavor-contract-scope.test.mjs'
  ];

  for (const file of installerContractFiles) {
    const result = evaluateAffectedChangeSet(config, [file]);

    assert.equal(result.escalation, 'affected', `${file} no debe ejecutar gates extendidos`);
    assert.equal(result.matchedGroups.installer, true, `${file} debe activar el grupo installer`);
    assert.equal(result.matchedJobs.core_contract_docs_gov, true, `${file} debe ejecutar el contrato installer`);
  }
});

test('cambios en carga de env del runtime activan contrato installer', () => {
  const runtimeEnv = evaluateAffectedChangeSet(config, ['scripts/runtime-env.mjs']);
  const launcher = evaluateAffectedChangeSet(config, ['scripts/start-docente-native.mjs']);

  for (const result of [runtimeEnv, launcher]) {
    assert.equal(result.escalation, 'affected');
    assert.equal(result.matchedGroups.installer, true);
    assert.equal(result.matchedJobs.core_contract_docs_gov, true);
  }
});

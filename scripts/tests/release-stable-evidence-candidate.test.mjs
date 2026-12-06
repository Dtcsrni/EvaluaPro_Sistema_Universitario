import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectStableEvidenceCandidate } from '../release/resolve-stable-evidence-candidate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const installerWorkflow = fs.readFileSync(path.join(root, '.github/workflows/ci-installer-windows.yml'), 'utf8');
const stableWorkflow = fs.readFileSync(path.join(root, '.github/workflows/release-stable-gate.yml'), 'utf8');

const CANDIDATE_SHA = 'a'.repeat(40);
const manifest = { version: '1.2.34', commit: CANDIDATE_SHA };

function run(id, overrides = {}) {
  return {
    id,
    name: 'CI Installer Windows',
    event: 'push',
    head_branch: 'main',
    head_sha: CANDIDATE_SHA,
    status: 'completed',
    conclusion: 'success',
    ...overrides
  };
}

function artifacts(...items) {
  return { [items[0]?.runId ?? 101]: { artifacts: items.map(({ runId, ...artifact }) => artifact) } };
}

test('selecciona el único build push exitoso de main ligado al commit de evidencia y artifact vigente', () => {
  const selected = selectStableEvidenceCandidate({
    manifest,
    version: '1.2.34',
    workflowRuns: [run(100, { conclusion: 'failure' }), run(101)],
    artifactsByRunId: artifacts({
      runId: 101,
      id: 700,
      name: 'installer-windows',
      expired: false,
      size_in_bytes: 4096
    })
  });

  assert.deepEqual(selected, {
    candidateSha: CANDIDATE_SHA,
    installerRunId: '101',
    artifactId: '700'
  });
});

test('falla cerrado si no hay un build exacto y exitoso', () => {
  for (const candidate of [
    run(101, { head_sha: 'b'.repeat(40) }),
    run(101, { event: 'workflow_dispatch' }),
    run(101, { head_branch: 'feature' }),
    run(101, { status: 'in_progress', conclusion: null }),
    run(101, { conclusion: 'failure' })
  ]) {
    assert.throws(() => selectStableEvidenceCandidate({
      manifest,
      version: '1.2.34',
      workflowRuns: [candidate],
      artifactsByRunId: artifacts({ runId: 101, id: 700, name: 'installer-windows', expired: false, size_in_bytes: 4096 })
    }));
  }
});

test('falla cerrado si evidencia, version, candidatos o artefacto no son unívocos y vigentes', () => {
  const validArtifact = artifacts({ runId: 101, id: 700, name: 'installer-windows', expired: false, size_in_bytes: 4096 });
  const validRun = run(101);
  const cases = [
    { manifest: { ...manifest, commit: 'placeholder' }, workflowRuns: [validRun], artifactsByRunId: validArtifact },
    { manifest: { ...manifest, version: '1.2.33' }, workflowRuns: [validRun], artifactsByRunId: validArtifact },
    { manifest, workflowRuns: [validRun, run(102)], artifactsByRunId: { ...validArtifact, 102: validArtifact[101] } },
    { manifest, workflowRuns: [validRun], artifactsByRunId: artifacts({ runId: 101, id: 700, name: 'installer-windows', expired: true, size_in_bytes: 4096 }) },
    { manifest, workflowRuns: [validRun], artifactsByRunId: artifacts({ runId: 101, id: 700, name: 'installer-windows', expired: false, size_in_bytes: 0 }) },
    { manifest, workflowRuns: [validRun], artifactsByRunId: artifacts({ runId: 101, id: 700, name: 'installer-windows', expired: false, size_in_bytes: 4096 }, { runId: 101, id: 701, name: 'installer-windows', expired: false, size_in_bytes: 4096 }) }
  ];

  for (const input of cases) {
    assert.throws(() => selectStableEvidenceCandidate({ version: '1.2.34', ...input }));
  }
});

test('un push de main construye candidato firmado con E2E sin activar jobs de publicación', () => {
  const installerTriggers = installerWorkflow.match(/^on:\n([\s\S]*?)^concurrency:/m)?.[1] || '';
  assert.match(installerTriggers, /push:\s*\n\s+branches:\s*\n\s+- main\s*\n\s+tags:/);
  assert.match(installerWorkflow, /RELEASE_IS_CANDIDATE:[\s\S]*?github\.ref == 'refs\/heads\/main'/);
  assert.match(installerWorkflow, /EVALUAPRO_RELEASE_FLAVOR:[\s\S]*?github\.ref == 'refs\/heads\/main'/);
  assert.match(installerWorkflow, /Verificar el SHA de origen[\s\S]*?github\.ref == 'refs\/heads\/main'/);
  assert.match(installerWorkflow, /E2E completa sobre el bundle docente que se publicará[\s\S]*?refs\/heads\/main/);

  const publishJobs = installerWorkflow.slice(installerWorkflow.indexOf('  publish_installer_release:'));
  assert.doesNotMatch(publishJobs, /refs\/heads\/main/);
});

test('un bump de versión en main no se clasifica como cambio documental y genera candidato', () => {
  const detectorStart = installerWorkflow.indexOf('- name: Habilitar build fuera de PR');
  const buildJobStart = installerWorkflow.indexOf('  installer_windows_build:');
  const mainDetector = installerWorkflow.slice(detectorStart, buildJobStart);
  const mainControlPaths = mainDetector.match(/RELEASE_CONTROL_PATHS=\(([\s\S]*?)\n\s*\)/)?.[1];
  assert.ok(mainDetector.length > 0 && buildJobStart > detectorStart, 'el detector de push a main debe existir');
  assert.ok(mainControlPaths, 'el detector de main debe declarar su allowlist de control');
  assert.match(mainDetector, /EVIDENCE_PREFIX/);
  assert.doesNotMatch(mainControlPaths, /config\/hub-version\.json|config\/app-version\.json|package\.json|package-lock\.json/);
  assert.match(installerWorkflow, /if: \$\{\{ \(\(github\.event_name == 'pull_request' \|\| \(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\)\) && needs\.detectar_cambios\.outputs\.run_installer == 'true'/);
});

test('push de evidencia real resuelve candidato único y reutiliza su run solo después de Go', () => {
  const stableTriggers = stableWorkflow.match(/^on:\n([\s\S]*?)^concurrency:/m)?.[1] || '';
  assert.match(stableTriggers, /push:\s*\n\s+branches:\s*\n\s+- main[\s\S]*?classroom-e2e-real\.json/);
  assert.match(stableWorkflow, /resolve-stable-evidence-candidate\.mjs/);
  assert.match(stableWorkflow, /artifacts\?per_page=100/);
  assert.match(stableWorkflow, /run-id:\s*\$\{\{ steps\.candidate\.outputs\.installer_run_id \}\}/);
  assert.match(stableWorkflow, /needs\.stable_gate\.result == 'success'[\s\S]*?github\.event_name == 'push'/);
  assert.match(stableWorkflow, /inputs\[candidate_run_id\]=\$CANDIDATE_RUN_ID/);
  assert.match(stableWorkflow, /inputs\[source_sha\]=\$SOURCE_SHA/);
});

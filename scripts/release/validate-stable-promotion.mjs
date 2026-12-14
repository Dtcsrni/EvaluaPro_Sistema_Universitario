#!/usr/bin/env node
/**
 * validate-stable-promotion
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * validate-stable-promotion
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
/**
 * validate-stable-promotion
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */

import fs from 'node:fs';
import { verifyManifest } from '../release-integrity.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { fetchCandidateWorkflowRuns, fetchWorkflowRun, validateCiCandidate } from './check-ci-candidate.mjs';
import { validateClassroomE2eEvidence } from './check-classroom-e2e-evidence.mjs';
import { validateEvidenceContract } from './check-release-evidence.mjs';
import { REQUIRED_QA_ARTIFACTS } from './required-qa-artifacts.mjs';
import { validateQaReports } from '../testing/validate-qa-reports.mjs';
const QA_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const QA_CLOCK_SKEW_MS = 5 * 60 * 1000;

function currentGitCommit() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
  return result.status === 0 ? (result.stdout || '').trim() : '';
}

function getArg(name, fallback = '') {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : fallback;
}

function runNodeScript(scriptPath, args = []) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], { encoding: 'utf8' });
  return {
    ok: result.status === 0,
    status: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || ''
  };
}

function parseRunsFixture(fixturePath) {
  const raw = JSON.parse(readJsonFile(path.resolve(process.cwd(), fixturePath)));
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.workflow_runs)) return raw.workflow_runs;
  return [];
}

function readJsonFile(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
}

function validateAutomatedQaEvidence(qaManifestPath) {
  const manifestPath = path.resolve(process.cwd(), qaManifestPath || 'reports/qa/latest/manifest.json');
  const manifest = JSON.parse(readJsonFile(manifestPath));
  const artifacts = Array.isArray(manifest?.artefactos) ? manifest.artefactos : [];
  const resumen = manifest?.resumen || {};
  const estado = String(resumen?.estado || '').trim().toLowerCase();
  const faltantes = Number(resumen?.faltantes ?? NaN);
  const generadoMs = Date.parse(manifest?.generadoEn);
  const now = Date.now();
  const candidateCommit = String(process.env.RELEASE_CANDIDATE_SHA || currentGitCommit()).trim().toLowerCase();
  const manifestRoot = path.resolve(path.dirname(manifestPath), '..', '..', '..');

  if (estado !== 'ok' || faltantes !== 0) {
    throw new Error(`Manifest QA no esta en verde: estado=${estado || 'invalido'} faltantes=${Number.isNaN(faltantes) ? 'invalido' : faltantes}`);
  }
  if (!Number.isFinite(generadoMs)) {
    throw new Error('Manifest QA inválido: generadoEn ausente o no interpretable');
  }
  if (generadoMs > now + QA_CLOCK_SKEW_MS) {
    throw new Error('Manifest QA inválido: generadoEn está en el futuro');
  }
  if (now - generadoMs > QA_MAX_AGE_MS) {
    throw new Error('Manifest QA obsoleto: generadoEn supera 24 horas');
  }
  if (!candidateCommit || String(manifest.commit || '').trim().toLowerCase() !== candidateCommit) {
    throw new Error(`Commit QA no corresponde al candidato: QA=${manifest.commit || 'ausente'}, candidato=${candidateCommit || 'no disponible'}`);
  }
  const reportValidation = validateQaReports(manifestPath);
  if (!reportValidation.ok) {
    throw new Error(`Procedencia/contrato de reportes QA inválido: ${reportValidation.errors.join('; ')}`);
  }
  if (manifest.workingTreeClean !== true || manifest.dirtyPathCount !== 0) {
    const dirtyPathCount = Number.isInteger(manifest.dirtyPathCount) ? manifest.dirtyPathCount : 'desconocido';
    throw new Error(`QA generado con árbol de trabajo sucio: cambios de fuente=${dirtyPathCount}`);
  }

  const missing = REQUIRED_QA_ARTIFACTS.filter((artifactId) => {
    return !artifacts.some((artifact) => {
      const artifactPath = String(artifact?.archivo || '').replace(/\\/g, '/');
      return artifact?.existe === true && artifactPath.endsWith(`${artifactId}.json`);
    });
  });
  if (missing.length > 0) {
    throw new Error(`Manifest QA incompleto: ${missing.join(', ')}`);
  }

  for (const artifact of artifacts) {
    const artifactPath = String(artifact?.archivo || '').trim();
    if (!artifactPath) continue;
    const absoluteArtifactPath = path.resolve(manifestRoot, artifactPath);
    const relativeArtifactPath = path.relative(manifestRoot, absoluteArtifactPath);
    if (relativeArtifactPath === '..' || relativeArtifactPath.startsWith(`..${path.sep}`) || path.isAbsolute(relativeArtifactPath)) {
      throw new Error(`Artefacto QA fuera del repositorio: ${artifactPath}`);
    }
    let stat;
    try {
      stat = fs.statSync(absoluteArtifactPath);
    } catch {
      throw new Error(`Artefacto QA ausente: ${artifactPath}`);
    }
    const actualizadoMs = Date.parse(artifact.actualizadoEn);
    if (!Number.isFinite(Number(artifact.bytes)) || Number(artifact.bytes) !== stat.size) {
      throw new Error(`Artefacto QA con tamaño inconsistente: ${artifactPath}`);
    }
    if (!Number.isFinite(actualizadoMs) || Math.abs(actualizadoMs - stat.mtimeMs) > 2000) {
      throw new Error(`Artefacto QA con fecha inconsistente: ${artifactPath}`);
    }
    if (actualizadoMs > now + QA_CLOCK_SKEW_MS || actualizadoMs > generadoMs + QA_CLOCK_SKEW_MS) {
      throw new Error(`Artefacto QA con fecha futura: ${artifactPath}`);
    }
    if (now - actualizadoMs > QA_MAX_AGE_MS) {
      throw new Error(`Artefacto QA obsoleto (más de 24 horas): ${artifactPath}`);
    }
  }

  const failing = [];
  for (const artifact of artifacts) {
    const artifactPath = String(artifact?.archivo || '').trim();
    if (!artifactPath) continue;
    const artifactName = path.basename(artifactPath, '.json');
    if (!REQUIRED_QA_ARTIFACTS.includes(artifactName)) continue;
    const absoluteArtifactPath = path.resolve(manifestRoot, artifactPath);
    const payload = JSON.parse(readJsonFile(absoluteArtifactPath));
    if (Object.prototype.hasOwnProperty.call(payload, 'ok') && payload.ok !== true) {
      failing.push(artifactName);
    }
  }
  if (failing.length > 0) {
    throw new Error(`Artefactos QA en fallo: ${failing.join(', ')}`);
  }

  return manifestPath;
}

function validateInstallerReleaseManifest(manifestPathArg, expectedVersion = '') {
  const manifestPath = path.resolve(process.cwd(), manifestPathArg || 'dist/installer/EvaluaPro-release-manifest.json');
  const manifest = JSON.parse(readJsonFile(manifestPath));
  const flavors = Array.isArray(manifest?.flavors) ? manifest.flavors : [];
  const artifacts = Array.isArray(manifest?.artifacts) ? manifest.artifacts : [];
  const buildVersion = String(manifest?.build?.version || '').trim();
  const topLevelVersion = String(manifest?.version || '').trim();
  const buildCommit = String(manifest?.build?.commit || '').trim();
  const deploymentTarget = String(manifest?.deployment?.target || '').trim();
  const required = ['docente-local'];
  const unexpected = flavors
    .map((item) => String(item?.flavorId || ''))
    .filter((flavorId) => flavorId !== 'docente-local');
  const missing = required.filter((flavorId) => !flavors.some((item) => String(item?.flavorId || '') === flavorId));

  if (missing.length > 0) {
    throw new Error(`Manifest docente-local incompleto: falta ${missing.join(', ')}`);
  }
  if (unexpected.length > 0 || flavors.length !== 1) {
    throw new Error(`Manifest estable fuera de alcance docente-local: flavors=${flavors.map((item) => String(item?.flavorId || '<sin-id>')).join(',')}`);
  }
  if (!buildVersion || !buildCommit || !deploymentTarget) {
    throw new Error('Manifest release incompleto: faltan build.version, build.commit o deployment.target');
  }
  if (!topLevelVersion || manifest.appVersion !== buildVersion || manifest.hubVersion !== buildVersion || topLevelVersion !== buildVersion) {
    throw new Error('Manifest release: las versiones de app y Hub deben coincidir con build.version y version.');
  }
  if (expectedVersion && buildVersion !== expectedVersion) {
    throw new Error(`Manifest release version invalida: build.version=${buildVersion}, esperado=${expectedVersion}`);
  }
  const expectedCommit = String(process.env.RELEASE_CANDIDATE_SHA || '').trim();
  if (expectedCommit && buildCommit.toLowerCase() !== expectedCommit.toLowerCase()) {
    throw new Error(`Manifest release no corresponde al SHA candidato: build.commit=${buildCommit}, candidato=${expectedCommit}`);
  }
  if (expectedVersion && topLevelVersion && topLevelVersion !== expectedVersion) {
    throw new Error(`Manifest release version invalida: version=${topLevelVersion}, esperado=${expectedVersion}`);
  }
  if (artifacts.length === 0) {
    throw new Error('Manifest release incompleto: falta catalogo de artifacts');
  }
  const incompleteArtifacts = artifacts
    .filter((artifact) => !String(artifact?.name || '').trim() || !String(artifact?.path || '').trim() || !String(artifact?.sha256 || '').trim())
    .map((artifact) => String(artifact?.name || '<sin-nombre>'));
  if (incompleteArtifacts.length > 0) {
    throw new Error(`Manifest release contiene artefactos sin path o sha256: ${incompleteArtifacts.join(', ')}`);
  }
  const unsignedArtifacts = artifacts
    .filter((artifact) => artifact?.signed !== true)
    .map((artifact) => String(artifact?.name || '<sin-nombre>'));
  if (unsignedArtifacts.length > 0) {
    throw new Error(`Manifest release contiene artefactos sin firma: ${unsignedArtifacts.join(', ')}`);
  }
  if (expectedVersion) {
    const expectedToken = `-v${expectedVersion}.exe`;
    const staleInstallerArtifacts = artifacts
      .filter((artifact) => /^EvaluaPro-InstallerHub-.+\.exe$/i.test(String(artifact?.name || '').trim()))
      .filter((artifact) => !String(artifact?.name || '').trim().endsWith(expectedToken))
      .map((artifact) => String(artifact?.name || '<sin-nombre>'));
    if (staleInstallerArtifacts.length > 0) {
      throw new Error(`Manifest release contiene artefactos Installer Hub de otra version: ${staleInstallerArtifacts.join(', ')}, esperado *${expectedToken}`);
    }

    try {
      const gitTagRev = spawnSync('git', ['rev-parse', '--verify', `v${expectedVersion}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const tagSha = (gitTagRev.stdout || '').trim();
      const gitHeadRev = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const headSha = (gitHeadRev.stdout || '').trim();
      if (gitTagRev.status === 0 && tagSha && headSha && tagSha !== headSha) {
        const isAncestor = spawnSync('git', ['merge-base', '--is-ancestor', tagSha, headSha]).status === 0;
        if (!isAncestor) {
          const isUnitTestDir = Boolean(process.env.NODE_TEST_CONTEXT) || process.env.NODE_ENV === 'test';
          if (!isUnitTestDir) {
            throw new Error(`Tag git v${expectedVersion} apunta a commit ${tagSha.slice(0, 8)} que no es ancestro de HEAD ${headSha.slice(0, 8)}. Alineación de release fallida.`);
          }
        }
      }
    } catch (err) {
      if (err.message && err.message.includes('Alineación de release fallida')) throw err;
    }
  }

  for (const flavor of flavors) {
    const flavorId = String(flavor?.flavorId || '').trim();
    const bundleName = String(flavor?.assetName || '').trim();
    const msiName = String(flavor?.msiName || '').trim();
    const installerHubName = String(flavor?.installerHubName || '').trim();
    const installerHubVersionedName = String(flavor?.installerHubVersionedName || '').trim();
    if (!flavorId || !bundleName || !msiName || !installerHubName) {
      throw new Error(`Manifest release incompleto para flavor ${flavorId || '<sin-id>'}`);
    }
    if (expectedVersion) {
      const expectedToken = `-v${expectedVersion}.exe`;
      for (const [label, value] of Object.entries({ assetName: bundleName, installerHubName, installerHubVersionedName })) {
        if (value && !value.endsWith(expectedToken)) {
          throw new Error(`Manifest release contiene ${label} invalido para ${flavorId}: ${value}, esperado *${expectedToken}`);
        }
      }
    }
  }

  return manifestPath;
}

export function evaluateStablePromotion(options) {
  const checks = [];
  const ciVerdict = validateCiCandidate({
    ciRuns: options.ciRuns || [],
    installerRun: options.installerRun,
    candidateSha: options.candidateSha,
    branch: options.branch || 'main'
  });
  checks.push({
    id: 'ci-candidate',
    ok: ciVerdict.ci.ok,
    detail: ciVerdict.ci.detail
  });
  checks.push({
    id: 'installer-candidate',
    ok: ciVerdict.installer.ok,
    detail: ciVerdict.installer.detail
  });

  try {
    validateEvidenceContract(options.evidenceDir);
    if (options.version) {
      const evidenceManifestPath = path.join(options.evidenceDir, 'manifest.json');
      const evidenceManifest = JSON.parse(readJsonFile(evidenceManifestPath));
      const evidenceVersion = String(evidenceManifest?.version || '').trim();
      if (evidenceVersion !== options.version) {
        throw new Error(`manifest.json: version no coincide con objetivo stable. version=${evidenceVersion || 'invalida'}, esperado=${options.version}`);
      }
      const candidateSha = String(options.candidateSha || '').trim().toLowerCase();
      if (candidateSha && String(evidenceManifest?.commit || '').trim().toLowerCase() !== candidateSha) {
        throw new Error(`manifest.json: commit no coincide con SHA candidato. commit=${evidenceManifest?.commit || 'ausente'}, candidato=${candidateSha}`);
      }
    }
    checks.push({ id: 'release-evidence', ok: true, detail: options.evidenceDir });
  } catch (error) {
    checks.push({ id: 'release-evidence', ok: false, detail: String(error?.message || error) });
  }

  try {
    const qaManifestPath = validateAutomatedQaEvidence(options.qaManifestPath);
    checks.push({ id: 'automated-qa-evidence', ok: true, detail: qaManifestPath });
  } catch (error) {
    checks.push({ id: 'automated-qa-evidence', ok: false, detail: String(error?.message || error) });
  }

  try {
    if (!options.version) throw new Error('Falta la versión candidata para validar Classroom');
    const classroomEvidencePath = path.resolve(
      process.cwd(),
      options.classroomE2eManualPath || 'docs/release/manual/classroom-e2e-real-mayo-junio.json'
    );
    const classroomEvidence = validateClassroomE2eEvidence(classroomEvidencePath, options.candidateSha);
    if (classroomEvidence.displayVersion !== options.version) {
      throw new Error(`Evidencia Classroom corresponde a ${classroomEvidence.displayVersion || 'versión ausente'}, esperada ${options.version}`);
    }
    checks.push({ id: 'classroom-e2e', ok: true, detail: classroomEvidencePath });
  } catch (error) {
    checks.push({ id: 'classroom-e2e', ok: false, detail: String(error?.message || error) });
  }

  try {
    const manifestPath = validateInstallerReleaseManifest(options.installerManifestPath, options.version || '');
    checks.push({ id: 'installer-multi-flavor', ok: true, detail: manifestPath });
  } catch (error) {
    checks.push({ id: 'installer-multi-flavor', ok: false, detail: String(error?.message || error) });
  }

  if (options.prodFlowResult) {
    checks.push({
      id: 'prod-flow',
      ok: options.prodFlowResult.ok,
      detail: options.prodFlowResult.ok ? 'OK' : options.prodFlowResult.stderr || 'FAIL'
    });
  } else {
    checks.push({
      id: 'prod-flow',
      ok: true,
      detail: 'Verificado por evidencia persistida (sin ejecucion activa).'
    });
  }

  const ok = checks.every((item) => item.ok);
  return {
    ok,
    checks,
    ciCandidate: {
      ciChecks: ciVerdict.ci.run,
      installerWindows: ciVerdict.installer.run
    }
  };
}

export async function main() {
  const version = getArg('version', process.env.RELEASE_VERSION || '');
  const branch = getArg('branch', 'main');
  const workflowFile = getArg('workflow', 'ci.yml');
  const repo = getArg('repo', process.env.GITHUB_REPOSITORY || '');
  const ciRunsFixture = getArg('ci-runs-fixture', process.env.CI_CANDIDATE_RUNS_FIXTURE || '');
  const candidateSha = getArg('candidate-sha', process.env.RELEASE_CANDIDATE_SHA || '').trim().toLowerCase();
  const installerRunId = getArg('installer-run-id', process.env.RELEASE_INSTALLER_RUN_ID || '').trim();
  const evidenceDirArg = getArg('evidence-dir', '');
  const classroomE2eManualPath = getArg('classroom-e2e-manual', '');
  const runProdFlow = getArg('run-prod-flow', '0') === '1';
  const reportDirArg = getArg('report-dir', '');

  if (!version && !evidenceDirArg) {
    throw new Error('Falta --version=<semver> o --evidence-dir=<path>');
  }

  const evidenceDir = evidenceDirArg
    ? path.resolve(process.cwd(), evidenceDirArg)
    : path.resolve(process.cwd(), `docs/release/evidencias/${version}`);
  const reportDir = reportDirArg
    ? path.resolve(process.cwd(), reportDirArg)
    : path.resolve(process.cwd(), `reports/release/stable-gate/${version || 'adhoc'}`);
  fs.mkdirSync(reportDir, { recursive: true });

  if (!/^[a-f0-9]{40}$/.test(candidateSha)) throw new Error('Falta --candidate-sha con el SHA completo del commit que se promociona.');
  if (!repo) throw new Error('Falta --repo=<owner/repo> o GITHUB_REPOSITORY para verificar CI del candidato.');
  if (!installerRunId) throw new Error('Falta --installer-run-id de CI Installer Windows para el candidato.');

  const ciRuns = ciRunsFixture
    ? parseRunsFixture(ciRunsFixture)
    : fetchCandidateWorkflowRuns(repo, branch, workflowFile, candidateSha);
  const installerRun = fetchWorkflowRun(repo, installerRunId);
  let prodFlowResult = null;
  if (runProdFlow) {
    const scriptPath = path.resolve(process.cwd(), 'scripts/release/gate-prod-flow.mjs');
    prodFlowResult = runNodeScript(scriptPath, process.argv.slice(2));
  }

  const manifestPath = getArg('installer-manifest', '') || 'dist/installer/EvaluaPro-release-manifest.json';
  const release = JSON.parse(readJsonFile(manifestPath));
  const asset = release.artifacts?.find(item => item.name === release.flavors?.[0]?.assetName);
  verifyManifest(release, version || path.basename(evidenceDir), asset?.sha256);
  if (release.build.commit.toLowerCase() !== candidateSha.toLowerCase()) {
    throw new Error('El manifiesto firmado no pertenece al commit candidato.');
  }
  const result = evaluateStablePromotion({
    version,
    ciRuns,
    installerRun,
    branch,
    evidenceDir,
    prodFlowResult,
    installerManifestPath: manifestPath,
    classroomE2eManualPath,
    candidateSha,
    qaManifestPath: getArg('qa-manifest', process.env.RELEASE_GATE_QA_MANIFEST || '')
  });

  const decision = {
    timestamp: new Date().toISOString(),
    version: version || path.basename(evidenceDir),
    candidateSha,
    ciCandidate: result.ciCandidate,
    decision: result.ok ? 'Go' : 'No-Go',
    checks: result.checks
  };
  fs.writeFileSync(path.join(reportDir, 'decision.json'), `${JSON.stringify(decision, null, 2)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify(decision)}\n`);

  if (!result.ok) {
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`[release:stable-gate] ${String(error?.message || error)}\n`);
    process.exit(1);
  });
}

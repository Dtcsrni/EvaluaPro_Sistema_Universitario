#!/usr/bin/env node
/** Resolve the unique signed Windows candidate linked to stable release evidence. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SHA_RE = /^[a-f0-9]{40}$/i;

function requireVersion(version) {
  const value = String(version || '').trim();
  if (!VERSION_RE.test(value)) throw new Error('La versión de evidencia debe ser SemVer estable X.Y.Z.');
  return value;
}

function getArtifactList(artifactsByRunId, runId) {
  if (artifactsByRunId instanceof Map) return artifactsByRunId.get(runId)?.artifacts || [];
  return artifactsByRunId?.[runId]?.artifacts || [];
}

export function selectStableEvidenceCandidate({ manifest, version, workflowRuns, artifactsByRunId }) {
  const expectedVersion = requireVersion(version);
  if (String(manifest?.version || '').trim() !== expectedVersion) {
    throw new Error(`La versión del manifest de evidencia no coincide: esperada=${expectedVersion}, recibida=${manifest?.version || 'ausente'}.`);
  }

  const candidateSha = String(manifest?.commit || '').trim().toLowerCase();
  if (!SHA_RE.test(candidateSha)) throw new Error('manifest.json debe identificar un SHA completo de 40 caracteres.');

  const candidates = (Array.isArray(workflowRuns) ? workflowRuns : []).filter((run) =>
    String(run?.name || '').trim() === 'CI Installer Windows' &&
    String(run?.event || '').trim() === 'push' &&
    String(run?.head_branch || '').trim() === 'main' &&
    String(run?.head_sha || '').trim().toLowerCase() === candidateSha &&
    String(run?.status || '').trim().toLowerCase() === 'completed' &&
    String(run?.conclusion || '').trim().toLowerCase() === 'success' &&
    /^\d+$/.test(String(run?.id || ''))
  );

  if (candidates.length !== 1) {
    throw new Error(`Se esperaba exactamente un CI Installer Windows push exitoso de main para ${candidateSha}; encontrados=${candidates.length}.`);
  }

  const runId = String(candidates[0].id);
  const matchingArtifacts = getArtifactList(artifactsByRunId, runId).filter((artifact) =>
    String(artifact?.name || '').trim() === 'installer-windows' &&
    artifact?.expired === false &&
    /^\d+$/.test(String(artifact?.id || '')) &&
    Number.isSafeInteger(Number(artifact?.size_in_bytes)) &&
    Number(artifact.size_in_bytes) > 0
  );
  if (matchingArtifacts.length !== 1) {
    throw new Error(`El run ${runId} debe conservar exactamente un artefacto installer-windows vigente y no vacío; encontrados=${matchingArtifacts.length}.`);
  }

  return { candidateSha, installerRunId: runId, artifactId: String(matchingArtifacts[0].id) };
}

function parseArgs(argv) {
  return new Map(argv.map((arg) => {
    const separator = arg.indexOf('=');
    return separator < 0 ? [arg, ''] : [arg.slice(0, separator), arg.slice(separator + 1)];
  }));
}

export function main(argv = process.argv.slice(2), env = process.env) {
  const args = parseArgs(argv);
  const get = (name) => args.get(`--${name}`) || '';
  const version = requireVersion(get('version'));
  const evidenceDir = path.resolve(get('evidence-dir'));
  const expectedEvidenceDir = path.resolve('docs', 'release', 'evidencias', version);
  if (evidenceDir !== expectedEvidenceDir) {
    throw new Error(`La evidencia debe residir en docs/release/evidencias/${version}.`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'manifest.json'), 'utf8'));
  if (!fs.existsSync(path.join(evidenceDir, 'classroom-e2e-real.json'))) {
    throw new Error(`Falta evidencia Classroom: ${path.join(evidenceDir, 'classroom-e2e-real.json')}`);
  }
  const runsPayload = JSON.parse(fs.readFileSync(path.resolve(get('runs')), 'utf8'));
  const workflowRuns = Array.isArray(runsPayload) ? runsPayload : runsPayload?.workflow_runs;
  if (!Array.isArray(workflowRuns)) throw new Error('La respuesta de GitHub no contiene workflow_runs.');

  const preliminaryRuns = workflowRuns.filter((run) =>
    String(run?.name || '').trim() === 'CI Installer Windows' &&
    String(run?.event || '').trim() === 'push' &&
    String(run?.head_branch || '').trim() === 'main' &&
    String(run?.head_sha || '').trim().toLowerCase() === String(manifest?.commit || '').trim().toLowerCase() &&
    String(run?.status || '').trim().toLowerCase() === 'completed' &&
    String(run?.conclusion || '').trim().toLowerCase() === 'success' &&
    /^\d+$/.test(String(run?.id || ''))
  );
  const artifactsByRunId = {};
  const artifactsDir = path.resolve(get('artifacts-dir'));
  for (const run of preliminaryRuns) {
    const runId = String(run.id);
    const artifactPath = path.join(artifactsDir, `${runId}.json`);
    artifactsByRunId[runId] = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  }

  const selected = selectStableEvidenceCandidate({ manifest, version, workflowRuns, artifactsByRunId });
  const output = get('output') || env.GITHUB_OUTPUT;
  if (output) {
    fs.appendFileSync(output, `source_sha=${selected.candidateSha}\ninstaller_run_id=${selected.installerRunId}\n`);
  }
  process.stdout.write(`${JSON.stringify(selected)}\n`);
  return selected;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`[release:resolve-stable-evidence-candidate] ${String(error?.message || error)}\n`);
    process.exit(1);
  }
}

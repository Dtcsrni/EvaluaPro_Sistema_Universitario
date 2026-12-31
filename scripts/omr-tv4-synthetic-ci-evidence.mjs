import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const flags = ['pagePass', 'autoCalificableOmr', 'groundTruthComplete', 'claramenteElegible'];
const reasons = new Set(['estado_analisis_no_ok', 'omision_sin_evidencia_de_ausencia', 'ratio_ambiguas_supera_umbral', 'respuesta_requiere_revision_humana']);
const states = new Set(['ok','requiere_revision','error']);
const metrics = ['precision','recall','f1','invalidDetectionRate','falsePositiveRate','pagePassRate','gradeConsistency','autoGradeTrustRate','autoCoverageRate','autoEligibleCaptures','groundTruthCompleteCaptures','clearlyEligibleCaptures','automaticGradeDiscordances','totalCapturas','totalPreguntas'];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const requireString = (value, pattern) => {
  if (typeof value !== 'string' || !pattern.test(value)) throw new Error('Invalid provenance metadata');
  return value;
};
function numericFields(source, names) {
  return Object.fromEntries(names.map(name => {
    if (typeof source?.[name] !== 'number' || !Number.isFinite(source[name])) throw new Error('Invalid synthetic metric');
    return [name, source[name]];
  }));
}
export function sanitizeSynthetic({ reportBytes, manifestBytes, sha, nodeVersion, npmVersion, rootLockBytes, backendLockBytes }) {
  const report = JSON.parse(reportBytes);
  const manifest = JSON.parse(manifestBytes);
  if (manifest.datasetType !== 'synthetic_tv4' || report.datasetProfile !== 'synthetic_tv4' || typeof report.ok !== 'boolean') throw new Error('Synthetic evidence required');
  const values = numericFields(report.metrics, metrics);
  if (!Array.isArray(report.perCapture) || !Array.isArray(manifest.capturas) ||
      report.perCapture.length === 0 || report.perCapture.length !== values.totalCapturas ||
      report.perCapture.length !== manifest.capturas.length) throw new Error('Capture count mismatch');
  const manifestIds = manifest.capturas.map(row => row.captureId);
  const reportById = new Map(report.perCapture.map(row => [row.captureId, row]));
  if (!manifestIds.every(id => typeof id === 'string' && id.length > 0) ||
      new Set(manifestIds).size !== manifestIds.length ||
      reportById.size !== manifestIds.length || !manifestIds.every(id => reportById.has(id))) {
    throw new Error('Capture membership mismatch');
  }
  const perCapture = manifestIds.map((id, index) => {
    const row = reportById.get(id);
    const indicators = Object.fromEntries(flags.map(name => {
      if (typeof row[name] !== 'boolean') throw new Error('Invalid synthetic flag');
      return [name, row[name]];
    }));
    if (!states.has(row.estadoAnalisis) || !Array.isArray(row.motivosAutoCalificacion)) throw new Error('Invalid synthetic categories');
    if (!row.motivosAutoCalificacion.every(reason => typeof reason === 'string')) throw new Error('Invalid reason');
    // Ordinal is opaque. Never emit captureId, examiner, paths, options, grades or scores per page.
    return { ordinal: index + 1, ...indicators, estadoAnalisis: row.estadoAnalisis,
      motivosAutoCalificacion: [...new Set(row.motivosAutoCalificacion.map(reason => reasons.has(reason) ? reason : 'other'))].sort() };
  });
  return { schemaVersion: 1, datasetType: 'synthetic_tv4', source: {
    commit: requireString(sha, /^[a-f0-9]{40}$/),
    node: requireString(nodeVersion, /^v\d+\.\d+\.\d+$/),
    npm: requireString(npmVersion, /^\d+\.\d+\.\d+$/),
    rootLockSha256: digest(rootLockBytes), backendLockSha256: digest(backendLockBytes),
    manifestSha256: digest(manifestBytes), reportSha256: digest(reportBytes)
  }, ok: report.ok, metrics: values, perCapture };
}
export function runGate({ root, output, npmExec, exec = spawnSync, git = execFileSync }) {
  if (existsSync(output)) throw new Error('Evidence destination already exists');
  const scratch = mkdtempSync(join(tmpdir(), 'omr-tv4-ci-'));
  const dataset = join(scratch, 'dataset');
  const report = join(scratch, 'raw.json');
  const npm = args => exec(process.execPath, [npmExec, ...args], { cwd:root, stdio:'inherit' });
  try {
    const generate = npm(['-C','apps/backend','run','omr:generate:synthetic:explicit','--','--dataset',dataset]);
    if (generate.status !== 0) return 1;
    const evaluation = npm(['-C','apps/backend','run','omr:eval:synthetic:explicit','--','--dataset',dataset,'--report',report]);
    // Missing/invalid report fails closed even if evaluator unexpectedly exits 0.
    const evidence = sanitizeSynthetic({
      reportBytes: readFileSync(report), manifestBytes: readFileSync(join(dataset,'manifest.json')),
      sha: git('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(), nodeVersion:process.version,
      npmVersion:git(process.execPath,[npmExec,'--version'],{cwd:root,encoding:'utf8'}).trim(),
      rootLockBytes:readFileSync(join(root,'package-lock.json')),
      backendLockBytes:readFileSync(join(root,'apps/backend/package-lock.json'))
    });
    writeFileSync(output, JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
    return evaluation.status === 0 && evidence.ok ? 0 : 1;
  } finally {
    if (dirname(resolve(scratch)) !== resolve(tmpdir()) || !basename(scratch).startsWith('omr-tv4-ci-')) throw new Error('Unexpected scratch location');
    rmSync(scratch,{recursive:true,force:true});
  }
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1] || '')).href) {
  try {
    if (!process.env.npm_execpath) throw new Error('Run from npm');
    const output = process.env.OMR_TV4_EVIDENCE_PATH || join(mkdtempSync(join(tmpdir(),'omr-tv4-evidence-')),'evidence.json');
    process.exitCode=runGate({root:process.cwd(),output,npmExec:process.env.npm_execpath});
  } catch { console.error('Synthetic gate evidence missing or invalid; gate failed'); process.exitCode=1; }
}

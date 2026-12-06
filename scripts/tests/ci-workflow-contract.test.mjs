/**
 * ci-workflow-contract.test
 *
 * Responsabilidad: Modulo interno del sistema.
 * Limites: Mantener contrato y comportamiento observable del modulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildModuleCoveragePlan } from '../testing/run-module-coverage.mjs';
import { resolveThreshold } from '../testing/check-diff-coverage.mjs';
import { evaluateAffectedChangeSet } from '../testing/resolve-affected-ci.mjs';

const root = process.cwd();
const workflowPath = path.join(root, '.github', 'workflows', 'ci.yml');
const workflowDir = path.join(root, '.github', 'workflows');
const packageJsonPath = path.join(root, 'package.json');
const backendDockerfilePath = path.join(root, 'apps', 'backend', 'Dockerfile');
const frontendDockerfilePath = path.join(root, 'apps', 'frontend', 'Dockerfile');
const require = createRequire(import.meta.url);

function extractJobBlock(workflow, jobKey) {
  const startMarker = `  ${jobKey}:\n`;
  const start = workflow.indexOf(startMarker);
  assert.ok(start >= 0, `job no encontrado: ${jobKey}`);

  const rest = workflow.slice(start + startMarker.length);
  const nextJobMatch = rest.match(/\n  [a-z0-9_]+:\n/i);
  const end = nextJobMatch ? start + startMarker.length + nextJobMatch.index : workflow.length;
  return workflow.slice(start, end);
}

function extractStepBlock(job, stepName) {
  const start = job.indexOf(`      - name: ${stepName}\n`);
  assert.ok(start >= 0, `step no encontrado: ${stepName}`);
  const rest = job.slice(start);
  const nextStep = rest.indexOf('\n      - name:', 1);
  return nextStep >= 0 ? rest.slice(0, nextStep) : rest;
}

test('los jobs CI instalan dependencias desde lockfiles y sharp proviene del manifest', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'ext_perf_arquitectura');
  const setupActionPath = path.join(root, '.github', 'actions', 'setup-node-project', 'action.yml');
  const setupAction = fs.readFileSync(setupActionPath, 'utf8');
  const backendPackage = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'backend', 'package.json'), 'utf8'));
  const backendLock = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'backend', 'package-lock.json'), 'utf8'));

  assert.match(block, /uses: \.\/\.github\/actions\/setup-node-project/);
  assert.match(setupAction, /actions\/setup-node@[^\s]+ # v6/);
  assert.match(setupAction, /npm ci --foreground-scripts/);
  assert.match(setupAction, /cache-dependency-path:[\s\S]*package-lock\.json/);
  assert.equal(backendPackage.dependencies?.sharp, '^0.35.5');
  assert.equal(backendLock.packages?.['node_modules/sharp']?.version, '0.35.5');
  assert.doesNotMatch(workflow, /npm install --no-save[^\n]*sharp/);
  const contract = fs.readFileSync(path.join(root, 'ci', 'pipeline.contract.md'), 'utf8');
  assert.match(contract, /incluido `sharp`, se instalan con `npm ci` desde el lockfile raíz/);
  assert.doesNotMatch(contract, /npm install --no-save[^\n]*sharp/);
  assert.match(block, /run:\s*npm run perf:check/);
});

test('security-scan usa SQLite local y credenciales efímeras sin leer secretos del repositorio', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const start = workflow.indexOf('      - name: Etapa security-scan\n');
  assert.ok(start >= 0, 'step security-scan no encontrado');
  const rest = workflow.slice(start);
  const nextStep = rest.indexOf('\n      - name:', 1);
  const block = nextStep >= 0 ? rest.slice(0, nextStep) : rest;

  assert.match(block, /BACKEND_DATABASE_URL='file:\.\/data\/evaluapro_ci\.db'/);
  assert.match(block, /JWT_SECRETO=.*randomBytes\(48\)/);
  assert.match(block, /while\s*\(secret\.includes\(['"]1234['"]\)\)/);
  assert.match(block, /PORTAL_ALUMNO_API_KEY=.*randomBytes\(32\)/);
  assert.doesNotMatch(block, /MONGODB_URI|CI_MONGODB_URI|secrets\./);
  assert.doesNotMatch(block, /JWT_SECRETO:.*\|\||PORTAL_ALUMNO_API_KEY:.*\|\|/);
  assert.match(block, /npm run security:env:check/);
  assert.match(block, /npm run security:audit/);
});

test('CI centraliza Node y no oculta fallos de suites con reintentos generales', () => {
  const workflows = ['ci.yml', 'ci-backend.yml', 'ci-frontend.yml', 'ci-portal.yml', 'ci-docs.yml', 'autogen-docs.yml'];
  for (const name of workflows) {
    const workflow = fs.readFileSync(path.join(workflowDir, name), 'utf8');
    assert.match(workflow, /uses: \.\/\.github\/actions\/setup-node-project/, name);
  }

  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  for (const scriptName of ['test:frontend:ci', 'test:portal:ci', 'test:coverage:ci']) {
    assert.doesNotMatch(packageJson.scripts[scriptName], /scripts\/retry\.mjs/, scriptName);
  }
});

test('el detector de CI publica el plan affected y preserva su código de error', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const detector = extractJobBlock(workflow, 'detectar_cambios');
  const step = extractStepBlock(detector, 'Resolver impacto canónico de CI');

  assert.match(step, /set -o pipefail/);
  assert.match(step, /resolve-affected-ci\.mjs[^\n]*\| tee reports\.affected-ci\.json/);
});

test('la suite OMR canónica tiene un único dueño automático', () => {
  const central = fs.readFileSync(workflowPath, 'utf8');
  const backendModule = fs.readFileSync(path.join(workflowDir, 'ci-backend.yml'), 'utf8');
  const moduleGate = backendModule.match(/- name: Etapa gate OMR canónico[\s\S]*?(?=\n      - name:|$)/)?.[0] ?? '';

  assert.match(central, /npm run test:omr:canonical:gate:ci/);
  assert.match(moduleGate, /if: github\.event_name == 'workflow_dispatch'/);
});

test('CI integral y Installer E2E no se cancelan por pushes ordinarios', () => {
  const central = fs.readFileSync(workflowPath, 'utf8');
  const installer = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');

  assert.match(central, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \|\| github\.event_name == 'push' \}\}/);
  assert.match(central, /format\('\{0\}-\{1\}', github\.event_name, github\.run_id\)/);
  assert.match(installer, /format\('dispatch-\{0\}', github\.run_id\)/);
  assert.match(installer, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \|\| \(github\.event_name == 'push' && !startsWith\(github\.ref, 'refs\/tags\/hub-v'\)\) \}\}/);
});

test('ext_funcionales usa el gate OMR canónico', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'ext_funcionales');

  assert.match(block, /Etapa omr-canonical-real-gate/);
  assert.doesNotMatch(block, /OMR_TV_GATE_VERSION/);
  assert.match(block, /npm run test:omr:canonical:gate:ci/);
});

test('ext_funcionales ejecuta PDF print y visual juntos', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'ext_funcionales');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

  assert.match(block, /runs-on: ubuntu-24\.04/, 'PDF/Chromium debe usar un runner LTS fijado');
  assert.match(block, /Preparar runtime PDF \(poppler\)/);
  const pdfRuntime = extractStepBlock(block, 'Preparar runtime PDF (poppler)');
  assert.match(pdfRuntime, /apt-get install -y --no-install-recommends poppler-utils/);
  assert.match(pdfRuntime, /gate_ux_visual_check == 'true'/, 'el preview PDF del E2E UX visual también requiere Poppler');
  assert.match(pdfRuntime, /gate_pdf_print_check == 'true'/);
  assert.match(pdfRuntime, /gate_omr_tv_extended_gate == 'true'/, 'el gate OMR TV4 renderiza capturas PDF y requiere Poppler');
  assert.match(block, /Etapa pdf-print-check/);
  assert.match(block, /npm run test:pdf-print:ci/);
  assert.match(block, /npm run test:pdf-visual:ci/);
  assert.match(block, /E2E_BROWSER_CHANNEL: chromium/);
  assert.match(block, /evaluapro-pdf-edge-results/);
  assert.match(packageJson.scripts['test:pdf-visual:ci'], /test:gui:pdf:e2e:ci/);
  assert.doesNotMatch(packageJson.scripts['test:pdf-visual:ci'], /test:pdf-print:ci/);
});

test('ext_funcionales conserva quality visual y journeys para UX', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'ext_funcionales');

  assert.match(block, /Etapa ux-visual-check/);
  assert.match(block, /npm run test:ux-quality:ci/);
  assert.match(block, /npm run test:ux-visual:ci/);
  assert.match(block, /npm run test:e2e:journeys:ci/);
  assert.match(block, /Instalar Chromium para E2E visual de GUI/);
  const chromiumInstall = extractStepBlock(block, 'Instalar Chromium para E2E visual de GUI');
  assert.match(chromiumInstall, /npx playwright install chromium/);
  assert.doesNotMatch(chromiumInstall, /--with-deps/);
  assert.match(block, /E2E_PLAYWRIGHT_OUTPUT_DIR/);
  assert.match(block, /Publicar evidencia E2E funcional y visual/);

  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  assert.match(packageJson.scripts['test:e2e:journeys:ci'], /test:gui:responsive:e2e:ci/);
  assert.match(packageJson.scripts['test:e2e:journeys:ci'], /test:gui:cycle:e2e:ci/);
  assert.doesNotMatch(packageJson.scripts['test:e2e:journeys:ci'], /test:ux-visual:ci/);

  const performanceJob = extractJobBlock(workflow, 'ext_perf_arquitectura');
  const performanceArtifact = extractStepBlock(performanceJob, 'Publicar reporte de performance');
  assert.match(performanceArtifact, /reports\/qa\/latest\/clean-architecture\.json/, 'el artefacto del job debe incluir el reporte que explica un fallo de arquitectura');

  for (const config of [
    'tests/gui-responsive/playwright.config.mjs',
    'tests/gui-responsive/playwright.alumno.config.mjs',
    'tests/gui-responsive/playwright.admin.config.mjs',
    'tests/gui-responsive/playwright.ciclo.config.mjs',
    'tests/gui-responsive/playwright.pdf-edge.config.mjs'
  ]) {
    const configSource = fs.readFileSync(path.join(root, config), 'utf8');
    assert.match(configSource, /retries:\s*0/);
    assert.match(configSource, /actionTimeout:\s*20_000/);
    assert.match(configSource, /navigationTimeout:\s*30_000/);
  }
});

test('core backend ejecuta auditoria focal classroom cuando el mapa la activa', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'core_backend_portal');

  assert.match(workflow, /gate_classroom_audit_check/);
  assert.match(block, /Etapa classroom-audit-check/);
  assert.match(block, /npm run test:classroom:audit:ci/);
});

test('CI Checks audita specs SDD antes de los gates afectados', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'detectar_cambios');
  const packageManifest = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

  assert.match(block, /name: Auditoría SDD estricta[\s\S]*?npm run sdd:audit/);
  assert.match(block, /name: Gate de deuda TDD y exclusiones de cobertura[\s\S]*?npm run test:tdd:enforcement:ci/);
  assert.match(packageManifest.scripts['test:coverage:exclusions:debt'], /node scripts\/testing\/run-coverage-exclusions-debt-gate\.mjs/);
});

test('core contract valida installer afectado sin depender del bundle release', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const block = extractJobBlock(workflow, 'core_contract_docs_gov');

  assert.match(block, /Etapa installer-contract-check/);
  assert.match(block, /needs\.detectar_cambios\.outputs\.installer == 'true'/);
  assert.match(block, /npm run test:installer-hub:contract/);
  assert.match(block, /npm run test:wix:policy/);
});

test('workflow CI cancela solo trabajo obsoleto por rama fuente', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');

  assert.match(workflow, /concurrency:/);
  assert.match(workflow, /github\.event\.pull_request\.head\.repo\.full_name, github\.event\.pull_request\.head\.ref/);
  assert.match(workflow, /github\.event_name, github\.run_id/);
  assert.match(workflow, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \|\| github\.event_name == 'push' \}\}/);
  assert.doesNotMatch(workflow, /group:\s*ci-\$\{\{\s*github\.workflow\s*\}\}-\$\{\{\s*github\.ref\s*\}\}/);
});

test('workflow CI expone force_full_ci y gating affected-only en extended', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');

  assert.match(workflow, /workflow_dispatch:\s+inputs:\s+force_full_ci:/s);
  assert.match(workflow, /compare_recovery_bundle_isolation:[\s\S]{0,180}type: boolean/);
  assert.match(workflow, /job_ext_funcionales/);
  assert.match(workflow, /job_ext_perf_arquitectura/);
  assert.match(workflow, /job_ext_compliance_evidencia/);
  assert.match(workflow, /gate_flujo_docente_check/);
  assert.match(workflow, /gate_perf_check/);
  assert.match(workflow, /gate_qa_manifest/);
  assert.match(workflow, /inputs\.force_full_ci/);
  assert.match(workflow, /needs\.detectar_cambios\.outputs\.escalation == 'full-extended'/);
});

test('CI Checks es dueño de validación automática; módulos quedan como diagnóstico manual', () => {
  const central = fs.readFileSync(workflowPath, 'utf8');
  const pushConfig = central.match(/^  push:\n([\s\S]*?)(?=^  [a-z_]+:)/m)?.[1] ?? '';
  assert.match(pushConfig, /branches:\n\s+- "main"/s);
  assert.doesNotMatch(pushConfig, /release\/\*\*/);
  assert.match(central, /^  pull_request:/m);

  for (const workflowName of ['ci-backend.yml', 'ci-docs.yml', 'ci-frontend.yml', 'ci-portal.yml']) {
    const workflow = fs.readFileSync(path.join(workflowDir, workflowName), 'utf8');
    assert.match(workflow, /^  workflow_dispatch:/m, workflowName);
    assert.doesNotMatch(workflow, /^  (?:push|pull_request|schedule):/m, workflowName);
  }
});

test('workflow CI mantiene schedule full para jobs extended', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const funcionales = extractJobBlock(workflow, 'ext_funcionales');
  const perf = extractJobBlock(workflow, 'ext_perf_arquitectura');
  const compliance = extractJobBlock(workflow, 'ext_compliance_evidencia');

  assert.match(funcionales, /github\.event_name == 'schedule'/);
  assert.match(perf, /github\.event_name == 'schedule'/);
  assert.match(compliance, /github\.event_name == 'schedule'/);
});

test('los jobs extended corren en paralelo con Core y el agregado conserva ambos gates', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const jobs = [
    extractJobBlock(workflow, 'ext_funcionales'),
    extractJobBlock(workflow, 'ext_perf_arquitectura'),
    extractJobBlock(workflow, 'ext_compliance_evidencia')
  ];

  for (const job of jobs) {
    assert.match(job, /!cancelled\(\) &&/);
    assert.match(job, /needs\.detectar_cambios\.result == 'success'/);
    assert.doesNotMatch(job, /verificaciones_core/);
  }

  const aggregate = extractJobBlock(workflow, 'verificaciones_ext');
  assert.match(aggregate, /- verificaciones_core/);
  assert.match(aggregate, /- ext_funcionales/);
  assert.match(aggregate, /- ext_perf_arquitectura/);
  assert.match(aggregate, /- ext_compliance_evidencia/);
});

test('gate estable valida CI Checks y el instalador sobre el SHA candidato, sin racha histórica', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');

  assert.match(workflow, /--candidate-sha=\$SOURCE_SHA/);
  assert.match(workflow, /INSTALLER_RUN_ID: \$\{\{ steps\.candidate\.outputs\.installer_run_id \}\}/);
  assert.match(workflow, /--installer-run-id=\$INSTALLER_RUN_ID/);
  assert.match(workflow, /--branch=main/);
  assert.doesNotMatch(workflow, /required-streak|ci-green|CI_STREAK/i);
  const publishIndex = workflow.indexOf('  publish_after_go:');
  assert.doesNotMatch(workflow.slice(0, publishIndex), /needs\.stable_gate\.outputs\.installer_run_id/);
  assert.match(workflow.slice(publishIndex), /inputs\[candidate_run_id\]=\$CANDIDATE_RUN_ID/);
});

test('gate estable cubre el SHA candidato y usa evidencia Classroom versionada', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const coverageStepStart = workflow.indexOf('name: Ejecutar cobertura completa del SHA candidato');
  const qaStepStart = workflow.indexOf('name: Generar evidencia QA completa del SHA candidato');
  const validateStepStart = workflow.indexOf('name: Ejecutar gate estable');
  const coverageStep = workflow.slice(coverageStepStart, workflow.indexOf('\n      - name:', coverageStepStart + 1));
  const validateStep = workflow.slice(validateStepStart, workflow.indexOf('\n      - name:', validateStepStart + 1));

  assert.ok(coverageStepStart >= 0, 'la release estable debe ejecutar cobertura completa');
  assert.ok(qaStepStart > coverageStepStart, 'la cobertura debe terminar antes de generar el manifiesto QA');
  assert.ok(validateStepStart > qaStepStart, 'la decisión estable debe ejecutarse después de cobertura y QA');
  assert.match(coverageStep, /working-directory:\s*candidate/);
  assert.match(coverageStep, /npm run test:coverage:ci/);
  assert.match(coverageStep, /assert-candidate-clean\.mjs/);
  assert.match(validateStep, /EVIDENCE_DIR="\$\{EVIDENCE_DIR:-docs\/release\/evidencias\/\$TARGET_VERSION\}"/);
  assert.match(validateStep, /--classroom-e2e-manual=\$EVIDENCE_DIR\/classroom-e2e-real\.json/);
  assert.match(validateStep, /--evidence-dir=\$EVIDENCE_DIR/);
});

test('escalacion full-extended ejecuta sus gates en PR antes del merge', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const jobs = [
    extractJobBlock(workflow, 'ext_funcionales'),
    extractJobBlock(workflow, 'ext_perf_arquitectura'),
    extractJobBlock(workflow, 'ext_compliance_evidencia')
  ];
  const aggregate = extractJobBlock(workflow, 'verificaciones_ext');

  for (const job of jobs) {
    assert.match(job, /github\.event_name == 'pull_request'/);
    assert.match(job, /needs\.detectar_cambios\.outputs\.escalation == 'full-extended'/);
  }
  assert.match(aggregate, /github\.event_name == 'pull_request'/);
});

test('jobs extended generan Prisma antes de importar backend', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const setupAction = fs.readFileSync(path.join(root, '.github', 'actions', 'setup-node-project', 'action.yml'), 'utf8');
  const lockedInstallIndex = setupAction.indexOf('npm ci --foreground-scripts');
  const cases = [
    ['ext_funcionales', 'run: npm run test:flujo-docente:ci'],
    ['ext_perf_arquitectura', 'run: npm run perf:check'],
    ['ext_compliance_evidencia', 'run: npm run test:compliance:dsr-flow']
  ];

  for (const [jobKey, firstBackendCommand] of cases) {
    const block = extractJobBlock(workflow, jobKey);
    const setupIndex = block.indexOf('uses: ./.github/actions/setup-node-project');
    const prismaIndex = block.indexOf('npx prisma generate --config=apps/backend/prisma.config.mjs');
    const commandIndex = block.indexOf(firstBackendCommand);

    assert.ok(lockedInstallIndex >= 0, 'acción compartida debe instalar desde lockfile con npm ci');
    assert.ok(setupIndex >= 0, `${jobKey}: falta acción compartida de setup`);
    assert.ok(prismaIndex > setupIndex, `${jobKey}: prisma generate debe ejecutarse despues del setup con npm ci`);
    assert.ok(commandIndex > prismaIndex, `${jobKey}: comandos backend deben ejecutarse despues de prisma generate`);
  }
});

test('workflows usan actions oficiales compatibles con runtime Node 24', () => {
  const workflows = fs.readdirSync(workflowDir).filter((file) => /\.ya?ml$/i.test(file));
  const deprecatedRuntimeActions = [
    /actions\/checkout@v4/,
    /actions\/setup-node@v4/,
    /actions\/upload-artifact@v4/
  ];

  for (const workflow of workflows) {
    const content = fs.readFileSync(path.join(workflowDir, workflow), 'utf8');

    for (const action of deprecatedRuntimeActions) {
      assert.doesNotMatch(content, action, `${workflow} conserva ${action}`);
    }
  }
});

test('gate backend CI usa runner por lotes para evitar crashes monoliticos de workers', () => {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const gate = String(packageJson.scripts?.['test:backend:ci'] ?? '');

  assert.match(gate, /npm -C apps\/backend run omr:fingerprint:check &&/);
  assert.match(gate, /node scripts\/testing\/run-backend-test-batches\.mjs/);
});

test('release stable gate expone GH_TOKEN para gh cli', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');

  assert.match(workflow, /GH_TOKEN:\s*\$\{\{\s*github\.token\s*\}\}/);
  assert.match(workflow, /validate-stable-promotion\.mjs/);
});

test('CI reutiliza evidencia de instalador solo cuando SHA, versión y digest coinciden', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const build = extractJobBlock(workflow, 'installer_windows_build');
  const reuse = extractJobBlock(workflow, 'reuse_installer_candidate');
  const gate = extractJobBlock(workflow, 'installer_windows');
  const publisher = extractJobBlock(workflow, 'publish_installer_release');
  const draft = extractJobBlock(workflow, 'post_publish_installer_e2e');
  const publicE2e = extractJobBlock(workflow, 'verify_public_installer_e2e');

  assert.match(workflow, /candidate_run_id:[\s\S]*?required: false/);
  assert.match(build, /inputs\.candidate_run_id != ''/);
  assert.match(build, /bundle_sha256: \$\{\{ steps\.candidate_digest\.outputs\.bundle_sha256 \}\}/);
  assert.match(build, /id: candidate_digest/);
  assert.match(reuse, /git merge-base --is-ancestor/);
  assert.match(reuse, /CANDIDATE_RUN_ID/);
  assert.match(reuse, /\(\.event == \"workflow_dispatch\" or \.event == \"push\"\) and \.head_branch == \"main\"/);
  assert.match(reuse, /\.event == \"push\" and \.head_branch == \$tag/);
  assert.match(reuse, /\.name == \"CI Installer Windows\"/);
  assert.match(reuse, /E2E completa sobre el bundle docente que se publicará/);
  assert.match(reuse, /E2E visual de vista y descarga PDF en Edge/);
  assert.match(reuse, /Publicar evidencia de la E2E completa/);
  assert.match(reuse, /actions\/download-artifact/);
  assert.match(reuse, /run-id: \$\{\{ inputs\.candidate_run_id \}\}/);
  assert.match(reuse, /sidecar no coincide con el bundle reutilizado/);
  assert.match(gate, /needs\.reuse_installer_candidate\.result/);
  assert.match(publisher, /needs: \[installer_windows_build, reuse_installer_candidate\]/);
  assert.match(publisher, /inputs\.candidate_run_id \|\| github\.run_id/);
  assert.match(draft, /actualHash -eq \$env:CANDIDATE_SHA256/);
  assert.match(draft, /name: Descargar y verificar EXE y sidecar desde el release draft[\s\S]*?name: Configurar \.NET SDK 10 para la E2E\s+if: steps\.draft_asset\.outputs\.run_e2e == 'true'/);
  assert.match(draft, /name: Instalar WiX CLI estable para la E2E\s+if: steps\.draft_asset\.outputs\.run_e2e == 'true'/);
  assert.match(draft, /name: Configurar Node\.js para la E2E\s+if: steps\.draft_asset\.outputs\.run_e2e == 'true'/);
  assert.match(draft, /name: Instalar dependencias de la E2E\s+if: steps\.draft_asset\.outputs\.run_e2e == 'true'/);
  assert.match(draft, /sidecarDigest\.Groups\[1\]\.Value\.ToLowerInvariant\(\) -ne \$sidecarFileHash/);
  assert.match(draft, /needs\.reuse_installer_candidate\.outputs\.bundle_sha256 \|\| needs\.installer_windows_build\.outputs\.bundle_sha256/);
  assert.match(draft, /if: \$\{\{ always\(\) && !cancelled\(\)[\s\S]*needs\.publish_installer_release\.result == 'success'/);
  assert.match(draft, /needs\.installer_windows\.result == 'success'/);
  assert.match(draft, /needs\.reuse_installer_candidate\.result == 'success' \|\| needs\.installer_windows_build\.result == 'success'/);
  assert.match(draft, /if: steps\.draft_asset\.outputs\.run_e2e == 'true'/);
  assert.match(draft, /candidate_id: \$\{\{ steps\.draft_asset\.outputs\.candidate_id \}\}/);
  assert.match(draft, /sidecar_digest: \$\{\{ steps\.draft_asset\.outputs\.sidecar_digest \}\}/);
  assert.match(publicE2e, /VERIFIED_CANDIDATE_ID: \$\{\{ needs\.post_publish_installer_e2e\.outputs\.candidate_id \}\}/);
  assert.match(publicE2e, /verify_asset "\$exe_name"/);
  assert.match(publicE2e, /verify_asset "\$sidecar_name"/);
  assert.match(publicE2e, /verify_asset "\$manifest_name"/);
  assert.match(publicE2e, /curl .*--head/);
  assert.match(publicE2e, /--retry 3 --retry-all-errors/);
  assert.match(publicE2e, /browser_download_url/);
  assert.doesNotMatch(publicE2e, /actions\/checkout|setup-dotnet|setup-node|npm ci|playwright install|BASELINE_BUNDLE_PATH|installer-hub-e2e-docente\.ps1|ExpectedSha256/);
  assert.match(publicE2e, /runs-on: ubuntu-latest[\s\S]*timeout-minutes: 10/);
  assert.match(draft, /sha256=\$actualHash/);
});

test('E2E del release draft delimita variable PowerShell seguida de dos puntos', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const draftAssetBlock = workflow.match(/id: draft_asset[\s\S]*?run:\s*\|([\s\S]*?)(?=\n\s{6}- name:)/)?.[1] ?? '';
  const draftAssetJob = workflow.match(/post_publish_installer_e2e:[\s\S]*?(?=\n  [a-z][a-z0-9_]+:|$)/)?.[0] ?? '';

  assert.ok(draftAssetBlock, 'falta el bloque de verificación del asset draft');
  assert.match(draftAssetJob, /ref:\s*\$\{\{\s*inputs\.source_sha\s*\|\|\s*github\.sha\s*\}\}/, 'el draft se valida con el SHA fuente porque su tag aún no está publicada');
  assert.match(draftAssetJob, /RELEASE_ID:\s*\$\{\{\s*needs\.publish_installer_release\.outputs\.release_id\s*\}\}/);
  assert.match(draftAssetBlock, /gh api "repos\/\$repository\/releases\/\$releaseId"/);
  assert.match(draftAssetBlock, /\$release\.tag_name -ne \$tag -or -not \$release\.draft/);
  assert.doesNotMatch(draftAssetBlock, /releases\?per_page=/);
  assert.match(draftAssetBlock, /\$\{candidateName\}:/);
  const releaseBuildJob = workflow.match(/publish_installer_release:[\s\S]*?(?=\n  [a-z][a-z0-9_]+:|$)/)?.[0] ?? '';
  assert.match(releaseBuildJob, /Verificar assets candidato y fijar target del borrador/);
  const uploadIndex = releaseBuildJob.indexOf('uses: softprops/action-gh-release');
  const tagPreflightIndex = releaseBuildJob.indexOf('Verificar tag existente antes de reemplazar assets');
  const retargetIndex = releaseBuildJob.indexOf('gh api --method PATCH "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID"');
  assert.ok(tagPreflightIndex >= 0 && tagPreflightIndex < uploadIndex, 'una tag existente incompatible debe bloquear antes de reemplazar assets publicados');
  assert.ok(uploadIndex >= 0 && retargetIndex > uploadIndex, 'el target solo se fija después de subir los assets candidatos');
  const tagPreflightBlock = releaseBuildJob.slice(tagPreflightIndex, uploadIndex);
  assert.match(tagPreflightBlock, /git\/ref\/tags\/\$RELEASE_TAG/);
  assert.match(tagPreflightBlock, /no se reemplazan assets ni se retargetea/);
  const retargetBlock = releaseBuildJob.slice(retargetIndex - 5000, retargetIndex + 1800);
  assert.match(retargetBlock, /published_at == null/);
  assert.match(retargetBlock, /prerelease == false/);
  assert.match(retargetBlock, /git\/ref\/tags\/\$RELEASE_TAG/);
  assert.match(releaseBuildJob, /git\/tags\/\$tag_object_sha/);
  assert.match(releaseBuildJob, /EvaluaPro-InstallerHub-docente-local-v\$VERSION\.exe/);
  assert.match(releaseBuildJob, /tag_preexisting=true/);
  assert.match(releaseBuildJob, /\[\[ "\$tag_preexisting" == true \]\]/);
  assert.match(releaseBuildJob, /no se retargetea/);
  assert.match(retargetBlock, /check_asset\s+.*exe_hash/);
  assert.match(retargetBlock, /check_asset\s+.*manifest_hash/);
  assert.match(retargetBlock, /tag_name=\$RELEASE_TAG/);
  assert.match(retargetBlock, /target_commitish=\$\{SOURCE_SHA,,\}/);
  assert.match(retargetBlock, /reconsultarlo/);
  assert.doesNotMatch(draftAssetBlock, /\$candidateName:/);
});

test('apps que exponen Express fijan proxy-addr en la primera versión corregida', () => {
  const manifests = [
    ['package.json', 'package-lock.json'],
    ['apps/backend/package.json', 'apps/backend/package-lock.json'],
    ['apps/portal_alumno_cloud/package.json', 'apps/portal_alumno_cloud/package-lock.json']
  ];

  for (const [manifestPath, lockPath] of manifests) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, manifestPath), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(root, lockPath), 'utf8'));

    assert.equal(manifest.overrides?.['proxy-addr'], '2.0.8', manifestPath);
    assert.equal(lock.packages?.['node_modules/proxy-addr']?.version, '2.0.8', lockPath);
  }
});

test('proxy-addr conserva rangos IPv4 validos y rechaza el prefijo IPv6 mapeado ambiguo', () => {
  const proxyaddr = require('proxy-addr');
  const ambiguousMappedRange = proxyaddr.compile(['::ffff:10.0.0.0/8']);
  const validMappedRange = proxyaddr.compile(['::ffff:10.0.0.0/104']);
  const validIpv4Range = proxyaddr.compile(['10.0.0.0/8']);

  assert.equal(ambiguousMappedRange('203.0.113.9', 0), false);
  assert.equal(validMappedRange('::ffff:10.1.2.3', 0), true);
  assert.equal(validIpv4Range('10.1.2.3', 0), true);
  assert.equal(validIpv4Range('203.0.113.9', 0), false);
});

test('workflows de validacion reducen GITHUB_TOKEN a lectura', () => {
  const readOnlyWorkflows = [
    'ci.yml',
    'ci-backend.yml',
    'ci-frontend.yml',
    'ci-portal.yml',
    'ci-docs.yml',
    'ci-antivirus-gate.yml',
    'ci-policy-audit.yml'
  ];

  for (const workflowName of readOnlyWorkflows) {
    const workflow = fs.readFileSync(path.join(workflowDir, workflowName), 'utf8');
    assert.match(workflow, /^permissions:\s*\n\s+contents:\s*read\s*$/m, workflowName);
  }

  const installerWorkflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  assert.match(installerWorkflow, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.match(installerWorkflow, /installer_windows:[\s\S]*?permissions:\s*\n\s+contents:\s*read/);
  assert.match(installerWorkflow, /publish_installer_release:[\s\S]*?permissions:\s*\n\s+contents:\s*write/);
  assert.match(installerWorkflow, /post_publish_installer_e2e:[\s\S]*?permissions:\s*\n\s+contents:\s*write/);
  assert.match(installerWorkflow, /post_publish_installer_e2e:[\s\S]*?persist-credentials:\s*false/);
  assert.match(installerWorkflow, /id:\s*draft_asset[\s\S]*?GH_TOKEN:\s*\$\{\{\s*github\.token\s*\}\}/);

  const beta = fs.readFileSync(path.join(workflowDir, 'release-beta.yml'), 'utf8');
  assert.match(beta, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.match(beta, /beta_release:[\s\S]*?permissions:\s*\n\s+contents:\s*write/);

  const stable = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  assert.match(stable, /^permissions:\s*\n\s+contents:\s*read\s*\n\s+actions:\s*read\s*$/m);
  assert.match(stable, /publish_after_go:[\s\S]*?permissions:\s*\n\s+contents:\s*read\s*\n\s+actions:\s*write/);
  assert.doesNotMatch(stable.match(/stable_gate:[\s\S]*?publish_after_go:/)?.[0] ?? '', /contents:\s*write/);

  const pages = fs.readFileSync(path.join(workflowDir, 'pages-marketing.yml'), 'utf8');
  assert.match(pages, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.match(pages, /deploy:[\s\S]*?permissions:[\s\S]*?pages:\s*write[\s\S]*?id-token:\s*write/);
  assert.doesNotMatch(pages.match(/validate:[\s\S]*?deploy:/)?.[0] ?? '', /pages:\s*write|id-token:\s*write/);

  const autogen = fs.readFileSync(path.join(workflowDir, 'autogen-docs.yml'), 'utf8');
  assert.match(autogen, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.match(autogen, /publish_docs:[\s\S]*?permissions:\s*\n\s+contents:\s*write/);

  const tagGuard = fs.readFileSync(path.join(workflowDir, 'tag-release-guard.yml'), 'utf8');
  assert.match(tagGuard, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.match(tagGuard, /cleanup_invalid_tag:[\s\S]*?permissions:\s*\n\s+contents:\s*write/);
});

test('publicaciones externas serializan ejecuciones en curso', () => {
  const nonInterruptibleWorkflows = [
    'release-beta.yml',
    'release-stable-gate.yml',
    'tag-release-guard.yml'
  ];

  for (const workflowName of nonInterruptibleWorkflows) {
    const workflow = fs.readFileSync(path.join(workflowDir, workflowName), 'utf8');
    assert.match(workflow, /cancel-in-progress:\s*false/, workflowName);
  }

  const installerWorkflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  assert.match(installerWorkflow, /cancel-in-progress:[\s\S]{0,100}github\.event_name == 'pull_request' \|\| \(github\.event_name == 'push' && !startsWith\(github\.ref, 'refs\/tags\/hub-v'\)\)/);
});

test('release beta es manual y valida gates del SHA antes de publicar', () => {
  const beta = fs.readFileSync(path.join(workflowDir, 'release-beta.yml'), 'utf8');
  const triggers = beta.match(/^on:\n([\s\S]*?)^concurrency:/m)?.[1] ?? '';

  assert.match(triggers, /workflow_dispatch:/);
  assert.doesNotMatch(triggers, /workflow_run:/);
  assert.match(beta, /name: Consultar gates requeridos del SHA candidato/);
  assert.match(beta, /gh api --paginate[\s\S]*\.workflow_runs\[\]/);
  assert.match(beta, /--candidate-runs-file=/);
  assert.match(beta, /name: Publicar prerelease beta[\s\S]*?prerelease: true/);
});

test('limpieza beta estable ocurre tras el E2E público y verifica versión y SHA exactos', () => {
  const stable = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const cleanup = stable.match(/^  cleanup_same_sha_beta:[\s\S]*$/m)?.[0] ?? '';

  assert.match(cleanup, /needs: \[stable_gate, publish_after_go, mark_latest\]/);
  assert.match(cleanup, /needs\.publish_after_go\.result == 'success'/);
  assert.match(cleanup, /plan-beta-cleanup\.mjs/);
  assert.match(cleanup, /--cleanup-tag/);
  assert.match(cleanup, /beta-stable-transition\.json/);
  assert.match(cleanup, /prereleasesTemporalesRetiradas/);
  assert.match(cleanup, /TARGET_VERSION/);
  assert.match(cleanup, /CANDIDATE_SHA/);
});

test('runner de cobertura de módulos usa solo suites afectadas en PR y cobertura completa fuera de PR', () => {
  const sinCambios = buildModuleCoveragePlan('frontend', 'origin/main', []);
  assert.equal(sinCambios.mode, 'skip');
  assert.equal(sinCambios.args, null);

  const cambioFrontend = buildModuleCoveragePlan('frontend', 'origin/main', ['apps/frontend/src/features/Example.tsx']);
  assert.equal(cambioFrontend.mode, 'changed');
  assert.ok(cambioFrontend.args.includes('--changed=origin/main'));
  assert.ok(cambioFrontend.args.includes('--coverage.thresholds.lines=0'));
  assert.ok(cambioFrontend.args.includes('--coverage.thresholds.functions=0'));
  assert.ok(cambioFrontend.args.includes('--coverage.thresholds.branches=0'));
  assert.ok(cambioFrontend.args.includes('--coverage.thresholds.statements=0'));

  const cambioPortal = buildModuleCoveragePlan('portal', 'origin/main', ['apps/portal_alumno_cloud/src/rutas.ts']);
  assert.equal(cambioPortal.mode, 'changed');
  assert.ok(cambioPortal.args.includes('--changed=origin/main'));

  assert.equal(buildModuleCoveragePlan('portal').mode, 'full');
  assert.throws(() => buildModuleCoveragePlan('frontend', '--bad-ref', []), /referencia Git válida/);
});

test('diff coverage no impone umbral sin configuración explícita', () => {
  assert.equal(resolveThreshold([], {}), null);
  assert.equal(resolveThreshold(['--min=78.5'], {}), 78.5);
  assert.equal(resolveThreshold(['--min', '91'], {}), 91);
  assert.equal(resolveThreshold([], { DIFF_COVERAGE_MIN: '82' }), 82);
  assert.throws(() => resolveThreshold(['--min=101'], {}), /Valor inválido/);
});
test('CI selecciona pruebas afectadas por módulo y reserva cobertura global para validaciones completas', () => {
  const central = fs.readFileSync(workflowPath, 'utf8');
  const coreBackend = extractJobBlock(central, 'core_backend_portal');
  const coreFrontend = extractJobBlock(central, 'core_frontend');
  const backendRunner = fs.readFileSync(path.join(root, 'scripts', 'testing', 'run-backend-test-batches.mjs'), 'utf8');
  const moduleWorkflows = ['ci-backend.yml', 'ci-frontend.yml', 'ci-portal.yml', 'ci-docs.yml'];

  assert.match(coreBackend, /BACKEND_TEST_CHANGED_FROM:[^\n]*github\.event_name == 'pull_request'/);
  assert.match(coreBackend, /run: npm run test:backend:ci/);
  assert.match(backendRunner, /buildFocusedTestArgsForFiles/);
  assert.match(backendRunner, /sin perfil focal completo; fallback a suite completa/);
  assert.match(coreFrontend, /VITEST_CHANGED_FROM:[^\n]*github\.event_name == 'pull_request'/);
  assert.match(coreFrontend, /--changed=\"\$VITEST_CHANGED_FROM\"/);
  assert.match(coreBackend, /Etapa coverage backend\n        if: \(github\.event_name == 'workflow_dispatch' && inputs\.force_full_ci\)/);
  assert.match(coreBackend, /BACKEND_COVERAGE_COMPARE_ISOLATED:\s*"true"/);
  assert.match(coreBackend, /BACKEND_COVERAGE_COMPARE_RECOVERY_BUNDLE:[^\n]*inputs\.compare_recovery_bundle_isolation/);
  assert.match(coreBackend, /Etapa coverage portal\n        if: \(github\.event_name == 'workflow_dispatch' && inputs\.force_full_ci\)/);
  assert.match(coreFrontend, /Etapa coverage frontend\n        if: \(github\.event_name == 'workflow_dispatch' && inputs\.force_full_ci\)/);
  assert.doesNotMatch(central, /DIFF_COVERAGE_MIN|Etapa diff-coverage-check|Preparar base para diff coverage/);
  assert.doesNotMatch(central, /DIFF_COVERAGE_IGNORE_PATH_SUBSTRINGS:[^\n]*apps\/(?:backend|frontend|portal_alumno_cloud)\/src(?:[;" ]|$)/);

  for (const name of moduleWorkflows) {
    const moduleWorkflow = fs.readFileSync(path.join(workflowDir, name), 'utf8');
    assert.doesNotMatch(moduleWorkflow, /test:coverage|test:coverage:diff|test:coverage:exclusions:debt/, name);
  }

  const backendModule = fs.readFileSync(path.join(workflowDir, 'ci-backend.yml'), 'utf8');
  assert.match(backendModule, /backend_omr:\s*\$\{\{ steps\.affected\.outputs\.group_backend_omr \}\}/);
  assert.match(backendModule, /if: github\.event_name == 'workflow_dispatch' \|\| needs\.detectar_cambios\.outputs\.backend_omr == 'true'/);
  assert.doesNotMatch(backendModule, /outputs\.backend == 'true' \|\| needs\.detectar_cambios\.outputs\.shared == 'true'/);
});

test('CI publica diagnósticos de cobertura aunque el runner escriba bajo .vitest-reports', () => {
  const central = fs.readFileSync(workflowPath, 'utf8');
  const coreBackend = extractJobBlock(central, 'core_backend_portal');
  const upload = coreBackend.match(/- name: Publicar diagnóstico de cobertura backend[\s\S]*?(?=\n      - name:|$)/)?.[0] ?? '';

  assert.match(upload, /if:\s*always\(\)/);
  assert.match(upload, /apps\/backend\/\.vitest-reports\/\*\*\/run-summary\.json/);
  assert.match(upload, /apps\/backend\/\.vitest-reports\/backend-coverage-logs\/\*\.log/);
  assert.match(upload, /include-hidden-files:\s*true/);
});

test('el empaquetado de contenedores permanece fuera del producto soportado', () => {
  assert.equal(fs.existsSync(path.join(workflowDir, 'package.yml')), false);
});

test('qa:full usa el runner fail-closed que conserva diagnósticos y valida reportes', () => {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const qaFull = String(packageJson.scripts?.['qa:full'] ?? '');
  const runnerPath = path.join(root, 'scripts/testing/run-qa-full.mjs');
  const runner = fs.readFileSync(runnerPath, 'utf8');

  assert.equal(qaFull, 'node scripts/testing/run-qa-full.mjs');
  assert.match(runner, /QA_FULL_TASKS/);
  assert.match(runner, /test:qa:manifest/);
  assert.match(runner, /validateQaReports/);
  assert.doesNotMatch(runner, /break;|return 1;\s*\/\/ stop/);
});

test('qa manifest consolida evidencia fresca transferida desde todos sus jobs productores', () => {
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const functional = extractJobBlock(workflow, 'ext_funcionales');
  const performance = extractJobBlock(workflow, 'ext_perf_arquitectura');
  const compliance = extractJobBlock(workflow, 'ext_compliance_evidencia');
  const manifestStep = extractStepBlock(compliance, 'Consolidar manifiesto QA');

  assert.match(functional, /gate_qa_manifest == 'true'/);
  assert.match(performance, /gate_qa_manifest == 'true'/);
  for (const [step, command] of [
    ['Etapa dataset-prodlike-check', 'test:dataset-prodlike:ci'],
    ['Etapa docente-alumno-e2e-check', 'test:e2e:docente-alumno:ci'],
    ['Etapa global-grade-check', 'test:global-grade:ci'],
    ['Etapa evaluaciones-policy-check', 'test:evaluaciones:policy:ci'],
    ['Etapa evaluaciones-e2e-check', 'test:evaluaciones:e2e:ci'],
    ['Etapa pdf-print-check', 'test:pdf-print:ci'],
    ['Etapa ux-visual-check', 'test:ux-visual:ci']
  ]) {
    const block = extractStepBlock(functional, step);
    assert.match(block, /gate_qa_manifest == 'true'/, `${step} debe ejecutarse al solicitar el manifiesto`);
    assert.match(block, new RegExp(`npm run ${command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  }
  const architectureStep = extractStepBlock(performance, 'Etapa clean-architecture-check');
  assert.match(architectureStep, /gate_qa_manifest == 'true'/);
  assert.match(architectureStep, /npm run test:module-contracts/);
  assert.match(architectureStep, /npm run qa:module-contracts:check/);
  assert.match(architectureStep, /npm run qa:clean-architecture:strict/);
  const functionalArtifact = extractStepBlock(functional, 'Publicar reportes QA funcionales');
  assert.match(functionalArtifact, /name: qa-reports-functional-/);
  for (const report of [
    'dataset-prodlike', 'e2e-docente-alumno', 'global-grade', 'evaluaciones-policy',
    'evaluaciones-e2e', 'pdf-print', 'ux-visual'
  ]) assert.match(functionalArtifact, new RegExp(`${report}\\.json`));
  const architectureArtifact = extractStepBlock(performance, 'Publicar reporte QA de arquitectura');
  assert.match(architectureArtifact, /name: qa-reports-perf-/);
  assert.match(performance, /name: qa-reports-perf-/);
  assert.match(compliance, /- ext_funcionales\n\s+- ext_perf_arquitectura/);
  assert.match(compliance, /name: Descargar reportes QA funcionales/);
  assert.match(compliance, /name: Descargar reporte QA de arquitectura/);
  assert.ok(compliance.indexOf('name: Descargar reportes QA funcionales') < compliance.indexOf('name: Consolidar manifiesto QA'));
  assert.ok(compliance.indexOf('name: Descargar reporte QA de arquitectura') < compliance.indexOf('name: Consolidar manifiesto QA'));
  assert.match(manifestStep, /npm run test:qa:manifest/);
});

test('release stable gate consume build inmutable y delega E2E única más validación pública ligera', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const downloadIndex = workflow.indexOf('name: Descargar artefacto inmutable del build candidato');
  const manifestIndex = workflow.indexOf('dist/installer/EvaluaPro-release-manifest.json');
  const validateIndex = workflow.indexOf('validate-stable-promotion.mjs');
  const publishIndex = workflow.indexOf('actions/workflows/ci-installer-windows.yml/dispatches');
  const manifestCheckStart = workflow.indexOf('name: Comprobar manifiesto docente-local y versión antes de QA');
  const manifestCheckEnd = workflow.indexOf('\n      - name:', manifestCheckStart + 1);
  const manifestCheck = workflow.slice(manifestCheckStart, manifestCheckEnd);

  assert.match(workflow, /source_sha:[\s\S]*?required: false/);
  assert.match(workflow, /candidate_run_id:[\s\S]*?required: false/);
  assert.match(workflow, /dispatch_release_after_gate:[\s\S]*?default: false[\s\S]*?type: boolean/);
  assert.match(workflow, /run-id:\s*\$\{\{ steps\.candidate\.outputs\.installer_run_id \}\}/);
  assert.ok(downloadIndex >= 0, 'release stable gate debe descargar el artefacto del run candidato');
  assert.ok(manifestIndex > downloadIndex, 'release stable gate debe revisar el manifiesto descargado');
  assert.ok(validateIndex > manifestIndex, 'release stable gate debe validar despues de descargar el manifest');
  assert.match(manifestCheck, /node scripts\/release\/installer-release-manifest\.mjs --manifest=dist\/installer\/EvaluaPro-release-manifest\.json/);
  assert.match(manifestCheck, /TARGET_VERSION: \$\{\{ steps\.resolve_version\.outputs\.target \}\}/);
  assert.match(manifestCheck, /SOURCE_SHA: \$\{\{ steps\.candidate\.outputs\.sha \}\}/);
  assert.doesNotMatch(manifestCheck, /JSON\.parse\(fs\.readFileSync/);
  assert.ok(publishIndex > validateIndex, 'el pipeline de publicación solo se despacha despues del gate');
  assert.doesNotMatch(workflow.slice(0, validateIndex), /gh release download|releases\/tags\/v/);
  assert.match(workflow, /if: needs\.stable_gate\.result == 'success' && \(github\.event_name == 'push' \|\| inputs\.dispatch_release_after_gate == true\)/);
  assert.match(workflow, /inputs\[candidate_run_id\]=\$CANDIDATE_RUN_ID/);
  assert.match(workflow, /inputs\[source_sha\]=\$SOURCE_SHA/);
  assert.match(workflow, /inputs\[release_tag\]=\$TAG/);
  assert.match(workflow, /return_run_details=true/);
  assert.match(workflow, /\.workflow_run_id/);
});

test('release stable gate aísla la preparación visual y ubica la primera etapa que ensucia el checkout', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const installIndex = workflow.indexOf('npm ci --foreground-scripts');
  const prismaIndex = workflow.indexOf('npx prisma generate --config=apps/backend/prisma.config.mjs');
  const playwrightIndex = workflow.indexOf('npx playwright install chromium');
  const matrixIndex = workflow.indexOf('npm run gui:screen-matrix');
  const restoreIndex = workflow.indexOf('git restore -- docs/release/manual/gui-screen-matrix.md reports/qa/latest/gui-screen-matrix.json');
  const visualIndex = workflow.indexOf('npm run test:gui:visual-contract');
  const responsiveIndex = workflow.indexOf('npm run test:gui:responsive:e2e:ci');
  const cycleIndex = workflow.indexOf('npm run test:gui:cycle:e2e:ci');
  const pdfIndex = workflow.indexOf('npm run test:gui:pdf:e2e:ci');
  const initialCleanIndex = workflow.indexOf('Confirmar checkout candidato limpio antes de preparar QA');
  const cleanCheckIndex = workflow.indexOf("node scripts/release/assert-candidate-clean.mjs 'checkout inicial'");
  const finalCleanIndex = workflow.indexOf('Confirmar árbol fuente limpio antes de QA completa');
  const qaIndex = workflow.indexOf('npm run qa:full');
  const validateIndex = workflow.indexOf('validate-stable-promotion.mjs');
  const preparation = workflow.slice(initialCleanIndex, finalCleanIndex);

  assert.ok(installIndex >= 0, 'release stable gate debe instalar dependencias');
  assert.ok(prismaIndex > installIndex, 'Prisma debe generarse despues de instalar dependencias');
  assert.ok(playwrightIndex > prismaIndex, 'Playwright debe instalar el navegador despues de preparar el proyecto');
  assert.doesNotMatch(workflow, /npx playwright install --with-deps chromium/,
    'Playwright no debe repetir la transaccion APT del sistema');
  assert.ok(matrixIndex > playwrightIndex, 'la matriz GUI debe generarse despues de instalar Chromium');
  assert.ok(restoreIndex > matrixIndex, 'todos los productos de la matriz deben restaurarse despues de generarla');
  assert.ok(visualIndex > restoreIndex, 'el contrato visual debe correr despues de restaurar los productos generados');
  assert.ok(responsiveIndex > visualIndex, 'E2E responsive debe generar capturas antes del manifiesto');
  assert.ok(cycleIndex > responsiveIndex, 'E2E de ciclo debe permanecer en la preparación visual');
  assert.ok(pdfIndex > cycleIndex, 'E2E PDF debe permanecer en la preparación visual');
  assert.ok(initialCleanIndex >= 0, 'el checkout candidato debe comprobarse limpio antes de preparar QA');
  assert.ok(cleanCheckIndex > initialCleanIndex, 'el guard común debe ejecutarse en el checkout inicial');
  for (const stage of [
    'npm ci',
    'generación de Prisma',
    'instalación de Poppler',
    'instalación de Playwright',
    'matriz GUI',
    'contrato visual',
    'E2E responsive',
    'E2E de ciclo',
    'E2E PDF'
  ]) {
    assert.ok(preparation.includes(`assert-candidate-clean.mjs '${stage}'`), `falta checkpoint para ${stage}`);
  }
  assert.match(preparation, /assert-candidate-clean\.mjs/);
  assert.match(preparation, /git restore -- docs\/release\/manual\/gui-screen-matrix\.md reports\/qa\/latest\/gui-screen-matrix\.json/);
  assert.doesNotMatch(preparation, /git restore --(?! docs\/release\/manual\/gui-screen-matrix\.md reports\/qa\/latest\/gui-screen-matrix\.json)/);
  assert.match(preparation, /E2E_SCREENSHOT_DIR:\s*\$\{\{ runner\.temp \}\}\/evaluapro-responsive-screenshots/);
  assert.match(preparation, /E2E_SCRATCH_ROOT:\s*\$\{\{ runner\.temp \}\}\/evaluapro-e2e-cycle/);
  assert.match(preparation, /E2E_PLAYWRIGHT_OUTPUT_DIR="\$RUNNER_TEMP\/evaluapro-responsive-playwright-results"/);
  assert.match(preparation, /E2E_PLAYWRIGHT_OUTPUT_DIR="\$RUNNER_TEMP\/evaluapro-cycle-playwright-results"/);
  assert.match(preparation, /E2E_REPORT_DIR="\$RUNNER_TEMP\/evaluapro-pdf-edge-results"/);
  assert.ok(finalCleanIndex > pdfIndex, 'la comprobación final ocurre tras las E2E visuales');
  assert.ok(qaIndex > finalCleanIndex, 'QA completa debe iniciar solo con el checkout limpio');
  assert.match(workflow.slice(finalCleanIndex, qaIndex), /assert-candidate-clean\.mjs 'guard final previo a QA completa'/);
  assert.ok(validateIndex > qaIndex, 'el gate debe validar despues de generar QA del SHA actual');
  assert.doesNotMatch(preparation, /--retries|retry:|timeout-minutes:/i, 'la preparación no debe añadir retries ni elevar timeouts');
  assert.match(workflow, /ref:\s*\$\{\{ steps\.resolve_candidate\.outputs\.source_sha \}\}[\s\S]*?path: candidate/);
  assert.match(workflow, /git rev-parse origin\/main/);
  assert.match(workflow, /git merge-base --is-ancestor/);
  assert.match(workflow, /docs\/release\/evidencias\/\$VERSION/);
  assert.match(workflow, /working-directory: candidate/);
  assert.match(workflow, /RUN_SHA.*SOURCE_SHA/);
  assert.match(workflow, /RELEASE_CANDIDATE_SHA="\$SOURCE_SHA"/);
  assert.match(workflow, /QA_MANIFEST: candidate\/reports\/qa\/latest\/manifest\.json/);
  assert.match(workflow, /reports\/qa\/latest/);
});
test('CI central y mapa affected asignan las guardas WCAG a frontend', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'ci-frontend.yml'), 'utf8');
  const central = fs.readFileSync(workflowPath, 'utf8');
  const frontendMap = JSON.parse(fs.readFileSync(path.join(root, 'ci', 'affected-test-map.json'), 'utf8')).groups.frontend.paths;
  const packageScripts = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')).scripts;
  const guards = [
    'scripts/wcag-guard.mjs',
    'scripts/tests/ui-contrast-audit.mjs',
    'scripts/tests/wcag-guard.contract.test.mjs',
    'docs/WCAG_UI_POLICY.md'
  ];

  assert.match(central, /npm run guard:wcag/);
  assert.match(packageScripts['guard:wcag'], /scripts\/wcag-guard\.mjs/);
  assert.match(packageScripts['test:wcag:policy'], /scripts\/tests\/ui-contrast-audit\.mjs/);
  assert.match(packageScripts['test:wcag:policy'], /scripts\/tests\/wcag-guard\.contract\.test\.mjs/);
  for (const guard of guards) assert.ok(frontendMap.includes(guard), `el mapa affected CI debe asignar ${guard} al frontend`);
});

test('el gate estable deja margen suficiente para CI de instalador y QA completa', () => {
  const installer = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const tagGuard = fs.readFileSync(path.join(workflowDir, 'tag-release-guard.yml'), 'utf8');
  const stableGate = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const installerMinutes = Number(installer.match(/installer_windows_build:[\s\S]*?timeout-minutes:\s*(\d+)/)?.[1]);
  const tagTimeoutMinutes = Number(tagGuard.match(/timeout-minutes:\s*(\d+)/)?.[1]);
  const tagAttempts = Number(tagGuard.match(/max_attempts=(\d+)/)?.[1]);
  const tagSleepSeconds = Number(tagGuard.match(/sleep_seconds=(\d+)/)?.[1]);
  const stableTimeoutMinutes = Number(stableGate.match(/timeout-minutes:\s*(\d+)/)?.[1]);
  const qaBudgetMinutes = 90;

  assert.ok(tagAttempts * tagSleepSeconds / 60 >= installerMinutes, 'tag guard debe cubrir build MSI');
  assert.ok(tagTimeoutMinutes >= tagAttempts * tagSleepSeconds / 60 + 10, 'timeout del tag guard debe cubrir la ventana y margen');
  assert.ok(stableTimeoutMinutes >= installerMinutes + qaBudgetMinutes, 'gate estable debe dejar margen para instalador y QA completa');
});

test('release stable gate es el unico que promueve Latest despues de validar', () => {
  const installerWorkflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const stableGateWorkflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const validateIndex = stableGateWorkflow.indexOf('validate-stable-promotion.mjs');
  const latestIndex = stableGateWorkflow.indexOf('gh release edit "hub-v$TARGET_VERSION"');

  assert.match(installerWorkflow, /make_latest:\s*false/);
  assert.doesNotMatch(installerWorkflow, /make_latest:\s*\$\{\{[^}]*!\(/);
  assert.match(stableGateWorkflow, /mark_latest:[\s\S]*?permissions:\s*\n\s+contents:\s*write/);
  assert.ok(validateIndex >= 0, 'release stable gate debe ejecutar validate-stable-promotion');
  assert.ok(latestIndex > validateIndex, 'release stable gate debe marcar Latest solo despues de validar');
  assert.match(stableGateWorkflow.slice(latestIndex), /--latest/);
});

test('release stable gate resuelve SemVer del commit candidato y pasa argumentos con array sin interpolación shell', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const resolveIndex = workflow.indexOf("require('./config/hub-version.json').version");
  const semverIndex = workflow.indexOf('La versión estable debe ser SemVer X.Y.Z');
  const tagIndex = workflow.indexOf('TAG="hub-v$TARGET_VERSION"');
  const argsIndex = workflow.indexOf('args=(');
  const invokeIndex = workflow.indexOf('node scripts/release/validate-stable-promotion.mjs "${args[@]}"');

  assert.ok(resolveIndex >= 0, 'la versión del Hub debe obtenerse del SHA candidato');
  assert.ok(semverIndex > resolveIndex, 'SemVer numérico debe validarse antes de usar la versión');
  assert.ok(tagIndex > semverIndex, 'la tag del release debe construirse despues del gate');
  assert.ok(argsIndex >= 0, 'los argumentos deben componerse en un array Bash');
  assert.ok(invokeIndex > argsIndex, 'el CLI debe recibir el array como argumentos separados');
  assert.match(workflow, /TARGET_VERSION:\s*\$\{\{ steps\.resolve_version\.outputs\.target \}\}/);
  assert.match(workflow, /SOURCE_SHA:\s*\$\{\{ steps\.candidate\.outputs\.sha \}\}/);
  assert.match(workflow, /EVIDENCE_DIR:\s*\$\{\{ steps\.resolve_candidate\.outputs\.evidence_dir \}\}/);
});

test('el instalador solo publica la distribución docente local', () => {
  const flavors = JSON.parse(fs.readFileSync(path.join(root, 'config', 'installer-flavors.json'), 'utf8'));
  const pipeline = JSON.parse(fs.readFileSync(path.join(root, 'ci', 'pipeline.matrix.json'), 'utf8'));
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const installScript = fs.readFileSync(path.join(root, 'scripts', 'Install-EvaluaPro.ps1'), 'utf8');
  const iconGenerator = fs.readFileSync(path.join(root, 'scripts', 'icons', 'generate-installer-flavor-icon.ps1'), 'utf8');
  const buildScript = fs.readFileSync(path.join(root, 'scripts', 'build-msi.ps1'), 'utf8');
  const containerArtifacts = [
    '.dockerignore',
    'docker-compose.yml',
    'docker-compose.prod-build.yml',
    'apps/backend/Dockerfile',
    'apps/frontend/Dockerfile',
    'apps/portal_alumno_cloud/Dockerfile',
    '.github/workflows/package.yml'
  ];

  assert.deepEqual(flavors.flavors.map((flavor) => flavor.flavorId), ['docente-local']);
  assert.doesNotMatch(JSON.stringify(pipeline), /docker build|image-digests\.txt/i);
  for (const artifact of containerArtifacts) {
    assert.equal(fs.existsSync(path.join(root, artifact)), false, `${artifact} debe estar retirado`);
  }
  assert.match(packageJson.scripts['installer:hub:build'], /-Flavor docente-local/);
  assert.match(installScript, /ValidateSet\('docente-local'\)/);
  assert.doesNotMatch(installScript + iconGenerator, /saas-completo/);
  assert.match(buildScript, /\[string\]\$Flavor = 'docente-local'/);
});

test('release estable conserva identidad del asset verificado y lo oculta si falla la publicación', () => {
  const installer = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const stableGate = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const finalizeIndex = installer.indexOf('finalize_installer_release:');
  const publicE2eIndex = installer.indexOf('verify_public_installer_e2e:');
  const rollbackIndex = installer.indexOf('redraft_failed_public_installer_release:');
  const publicE2e = installer.slice(publicE2eIndex, rollbackIndex);
  const rollback = installer.slice(rollbackIndex);
  const finalize = installer.slice(finalizeIndex, publicE2eIndex);

  assert.ok(finalizeIndex >= 0, 'debe existir el job que hace público el release');
  assert.ok(publicE2eIndex > finalizeIndex, 'la E2E debe correr despues de que el release sea público');
  assert.match(finalize, /if:\s*\$\{\{\s*always\(\)\s*&&\s*!cancelled\(\)[\s\S]*needs\.publish_installer_release\.result == 'success'[\s\S]*needs\.post_publish_installer_e2e\.result == 'success'/, 'la promoción debe ejecutarse al reutilizar el candidato, solo tras publicar y validar el draft');
  assert.match(publicE2e, /if:\s*\$\{\{\s*always\(\)\s*&&\s*!cancelled\(\)[\s\S]*needs\.finalize_installer_release\.result == 'success'[\s\S]*needs\.post_publish_installer_e2e\.result == 'success'/, 'la verificación pública corre tras promoción exitosa aunque el build se haya reutilizado');
  assert.match(publicE2e, /needs:\s*\[?finalize_installer_release/);
  assert.match(publicE2e, /contents:\s*read/);
  assert.match(publicE2e, /\.browser_download_url/);
  assert.match(publicE2e, /releases\/download\/\$tag\/\$exe_name/);
  assert.match(publicE2e, /verify_asset "\$sidecar_name"/);
  assert.match(publicE2e, /VERIFIED_CANDIDATE_DIGEST/);
  assert.match(publicE2e, /VERIFIED_SIDECAR_DIGEST/);
  assert.match(publicE2e, /VERIFIED_MANIFEST_DIGEST/);
  assert.match(publicE2e, /"\$id" == "\$expected_id"/);
  assert.match(publicE2e, /"\$size" == "\$expected_size"/);
  assert.match(publicE2e, /"\$digest" == "\$expected_digest"/);
  assert.match(publicE2e, /curl .*--head/);
  assert.doesNotMatch(publicE2e, /windows-latest|npm ci|playwright install|download-github-release-asset|installer-hub-e2e-docente\.ps1/);
  assert.match(rollback, /needs:\s*verify_public_installer_e2e/);
  assert.match(rollback, /needs\.verify_public_installer_e2e\.result != 'success'/);
  assert.match(rollback, /contents:\s*write/);
  assert.match(rollback, /-F draft=true/);
  assert.match(stableGate, /gh api --include "repos\/\$GITHUB_REPOSITORY\/releases\/tags\/\$TAG"/);
  const tagRefIndex = stableGate.indexOf('git/ref/tags/$TAG');
  const resolveTagIndex = stableGate.indexOf('commits/$TAG');
  assert.ok(tagRefIndex >= 0 && resolveTagIndex > tagRefIndex, 'el gate confirma la existencia del ref antes de resolver el commit');
  assert.ok(stableGate.includes("if grep -qE '^HTTP/[0-9.]+ 2[0-9]{2} '"), 'la respuesta 2xx confirma un ref existente antes de resolverlo');
  assert.match(stableGate, /La tag estable existe, pero no se pudo resolver a un commit/);
  assert.match(stableGate, /validate-existing-stable-draft\.mjs/);
  assert.match(stableGate, /publish_after_go:[\s\S]*?uses: actions\/checkout@[a-f0-9]{40}[\s\S]*?ref: \$\{\{ github\.sha \}\}[\s\S]*?validate-existing-stable-draft\.mjs/);
  assert.doesNotMatch(stableGate, /existing_tag_commit/);
  assert.doesNotMatch(stableGate, /releases\/tags\/\$TAG.*DELETE|git\/refs\/tags\/\$TAG/);
  assert.match(installer, /inputs\.release_tag != ''/);
  assert.match(installer, /tag_name: \$\{\{ inputs\.release_tag \|\| github\.ref_name \}\}/);
  assert.match(installer, /target_commitish: \$\{\{ inputs\.source_sha \|\| github\.sha \}\}/);
  assert.doesNotMatch(publicE2e, /actions\/checkout/);
});
test('smoke Windows fija la identidad antes de la primera acción del broker', () => {
  const smoke = fs.readFileSync(path.join(root, 'scripts', 'tests', 'windows-release-smoke.test.mjs'), 'utf8');
  const requestedAtIndex = smoke.indexOf('const openRequestedAt = new Date().toISOString();');
  const verifyIndex = smoke.indexOf("'-Action', 'verify-installation'");
  const openIndex = smoke.indexOf("'-Action', 'open-dashboard'");
  const verifyRunIdIndex = smoke.indexOf("'-RunId', openRunId", verifyIndex);
  const openRunIdIndex = smoke.indexOf("'-RunId', openRunId", openIndex);

  assert.ok(requestedAtIndex >= 0 && requestedAtIndex < verifyIndex, 'la identidad debe fecharse antes de verify-installation');
  assert.ok(verifyIndex >= 0 && verifyRunIdIndex > verifyIndex && verifyRunIdIndex < openIndex, 'verify-installation debe usar el RunId del smoke');
  assert.ok(openIndex >= 0 && openRunIdIndex > openIndex, 'open-dashboard debe conservar el mismo RunId');
});

test('Installer Windows omite PR sin cambios de payload y conserva la E2E para cambios publicados', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const mapPath = path.join(root, 'ci', 'affected-test-map.json');
  const affectedMap = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
  const detector = extractJobBlock(workflow, 'detectar_cambios');
  const installerBuild = extractJobBlock(workflow, 'installer_windows_build');
  const installerGate = extractJobBlock(workflow, 'installer_windows');

  assert.match(detector, /resolve-affected-ci\.mjs --github-output=/);
  assert.match(detector, /group_\(installer\|backend\|frontend\|portal\|shared\)=true/);
  assert.match(detector, /run_installer:.*steps\.resolve\.outputs\.run_installer.*steps\.resolve_non_pr\.outputs\.run_installer/);
  const nonPrResolver = extractStepBlock(detector, 'Habilitar build fuera de PR');
  assert.match(nonPrResolver, /PUSH_BEFORE_SHA/);
  assert.match(nonPrResolver, /PUSH_REF.*refs\/heads\/main|refs\/heads\/main/);
  assert.match(nonPrResolver, /git diff --name-only "\$PUSH_BEFORE_SHA\.\.\.\$\{GITHUB_SHA\}"/);
  assert.match(nonPrResolver, /EVIDENCE_PREFIX/);
  assert.match(nonPrResolver, /run_installer=false/);
  assert.match(nonPrResolver, /No se pudo clasificar el push; se conserva la validación completa/);
  assert.match(installerBuild, /needs: detectar_cambios/);
  assert.match(installerBuild, /needs\.detectar_cambios\.outputs\.run_installer == 'true'/);
  assert.match(installerGate, /name: Installer Windows \(MSI \+ Bundle\)/);
  assert.match(installerGate, /if: always\(\)/);
  assert.match(installerGate, /needs: \[detectar_cambios, installer_windows_build, reuse_installer_candidate\]/);
  assert.match(installerGate, /BUILD_RESULT: \$\{\{ needs\.installer_windows_build\.result \}\}/);
  assert.match(installerGate, /REUSE_RESULT: \$\{\{ needs\.reuse_installer_candidate\.result \}\}/);
  assert.match(installerGate, /Sin cambios de payload: build MSI\/Bundle omitido/);

  const docsOnly = evaluateAffectedChangeSet(affectedMap, ['docs/README.md']);
  assert.equal(docsOnly.matchedGroups.installer, false);
  assert.equal(docsOnly.matchedGroups.backend, false);
  assert.equal(docsOnly.matchedGroups.frontend, false);
  assert.equal(docsOnly.matchedGroups.portal, false);
  assert.equal(docsOnly.matchedGroups.shared, false);

  const installerWorkflowOnly = evaluateAffectedChangeSet(affectedMap, ['.github/workflows/ci-installer-windows.yml']);
  assert.equal(installerWorkflowOnly.matchedGroups.release, false);
  assert.equal(installerWorkflowOnly.matchedGroups.ci_tooling, true);

  const payload = evaluateAffectedChangeSet(affectedMap, ['apps/backend/src/app.ts']);
  assert.equal(payload.matchedGroups.backend, true);
});

test('la deriva posterior al candidato se limita a controles exactos y omite E2E solo en PR de control', () => {
  const installerWorkflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const stableGate = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const releaseControlPaths = [
    '.github/workflows/ci-installer-windows.yml',
    '.github/workflows/release-stable-gate.yml',
    'scripts/tests/ci-workflow-contract.test.mjs',
    'scripts/tests/installer-upgrade-e2e-contract.test.mjs',
    'docs/specs/SPEC-122_estabilizacion_release_1_2_8.spec.md',
    'scripts/release/check-release-evidence.mjs',
    'scripts/tests/release-evidence-contract.test.mjs',
    'scripts/tests/release-stable-promotion.test.mjs',
    'ci/pipeline.matrix.json',
    'docs/RELEASE_GATE_STABLE.md',
    'docs/RELEASE_STATUS.md',
    'docs/specs/SPEC-163_evidencia_release_sin_smoke_productivo.spec.md'
  ];
  const pullRequestReleaseControlPaths = [
    '.github/workflows/ci-installer-windows.yml',
    '.github/workflows/release-stable-gate.yml',
    'scripts/tests/ci-workflow-contract.test.mjs',
    'scripts/tests/installer-upgrade-e2e-contract.test.mjs',
    'scripts/tests/installer-hub-contract.test.mjs',
    'scripts/tests/installer-hub-lifecycle-contract.test.mjs',
    'scripts/tests/release-stable-evidence-candidate.test.mjs',
    'scripts/release/resolve-stable-evidence-candidate.mjs',
    'docs/specs/SPEC-180_publicacion_estable_por_evidencia.spec.md',
    'docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.json',
    'docs/handoff/sesiones/2026-12-06/stable-release-1-2-34-2026-12-06.md',
    'docs/specs/SPEC-122_estabilizacion_release_1_2_8.spec.md',
    'docs/VERSIONADO.md',
    'CHANGELOG.md',
    'docs/release/version-history.json',
    'config/app-version.json',
    'config/hub-version.json',
    'docs/contracts/module-contracts.v2.json',
    'scripts/api/openapi.json',
    'package.json',
    'package-lock.json',
    'apps/backend/package.json',
    'apps/backend/package-lock.json',
    'apps/frontend/package.json',
    'apps/frontend/package-lock.json',
    'apps/portal_alumno_cloud/package.json',
    'apps/portal_alumno_cloud/package-lock.json',
    ...releaseControlPaths.slice(5)
  ];
  const extractQuotedPaths = (block) => [...block.matchAll(/^\s*'([^']+)'\s*,?\s*$/gm)].map((match) => match[1]);
  const installerAllowlist = installerWorkflow.match(/\$allowedPostCandidatePaths = @\(([\s\S]*?)\n\s*\)/);
  const stableAllowlist = stableGate.match(/ALLOWED_RELEASE_CONTROL_PATHS=\(([\s\S]*?)\n\s*\)/);
  const prAllowlist = installerWorkflow.match(/RELEASE_CONTROL_PATHS=\(([\s\S]*?)\n\s*\)/);

  assert.ok(installerAllowlist, 'Installer Windows debe declarar su allowlist exacta');
  assert.ok(stableAllowlist, 'Stable Gate debe declarar su allowlist exacta');
  assert.ok(prAllowlist, 'el detector de PR debe declarar la allowlist exacta para omitir E2E');
  assert.deepEqual(extractQuotedPaths(installerAllowlist[1]), releaseControlPaths);
  assert.deepEqual(extractQuotedPaths(stableAllowlist[1]), releaseControlPaths);
  assert.deepEqual(extractQuotedPaths(prAllowlist[1]), pullRequestReleaseControlPaths);

  assert.match(installerWorkflow, /\$allowedPostCandidatePaths -ccontains \$_/);
  assert.match(installerWorkflow, /\$expectedPrefix = "docs\/release\/evidencias\/\$version\/"[\s\S]*?StartsWith\(\$expectedPrefix/);
  assert.match(installerWorkflow, /PULL_REQUEST_BASE_SHA:[\s\S]*?PULL_REQUEST_HEAD_SHA:/);
  assert.match(installerWorkflow, /set -euo pipefail[\s\S]*?PR_CHANGED_PATHS_OUTPUT="\$\(git diff --name-only "\$PULL_REQUEST_BASE_SHA\.\.\.\$PULL_REQUEST_HEAD_SHA"\)"/);
  assert.match(installerWorkflow, /if \[\[ "\$allowed" != true \]\]; then[\s\S]*?RELEASE_CONTROL_ONLY=false/);
  assert.match(installerWorkflow, /if \[\[ "\$RELEASE_CONTROL_ONLY" == true \]\]; then[\s\S]*?run_installer=false[\s\S]*?elif grep -Eq/);
  assert.match(stableGate, /Cambio posterior al candidato fuera de las rutas permitidas/);
  assert.match(stableGate, /EVIDENCE_PREFIX="docs\/release\/evidencias\/\$VERSION\/"[\s\S]*?\[\[ "\$changed_path" == "\$EVIDENCE_PREFIX"\* \]\]/);
  assert.match(stableGate, /\[\[ "\$allowed" == true \]\] \|\|/);

  const acceptsCandidateDrift = (changedPath) => changedPath.startsWith('docs/release/evidencias/1.2.8/')
    || releaseControlPaths.includes(changedPath);
  assert.equal(acceptsCandidateDrift('docs/release/evidencias/1.2.8/manifest.json'), true);
  assert.equal(acceptsCandidateDrift('docs/release/evidencias/1.2.80/manifest.json'), false);
  assert.equal(acceptsCandidateDrift('apps/backend/src/app.ts'), false);
});

test('Installer Windows ejecuta y conserva el ciclo E2E completo para PR, releases y ejecuciones manuales', () => {
  const workflow = fs.readFileSync(path.join(workflowDir, 'ci-installer-windows.yml'), 'utf8');
  const installerContractTests = fs.readFileSync(path.join(root, 'scripts', 'tests', 'installer-hub-contract.test.mjs'), 'utf8');
  const installerBuild = extractJobBlock(workflow, 'installer_windows_build');
  const installerGate = extractJobBlock(workflow, 'installer_windows');
  assert.match(installerBuild, /runs-on: windows-latest/);
  assert.match(installerBuild, /name: Etapa contract-check Installer Hub[\s\S]*?npm run test:installer-hub:contract/);
  assert.ok(
    /test\('el contrato valida el snapshot elevado desde memoria sin volver a leer una ruta',\s*\{\s*skip:\s*process\.platform !== 'win32'/.test(installerContractTests),
    'solo el host Windows debe ejecutar el caso PowerShell/.NET específico del Installer Hub'
  );
  assert.match(installerGate, /name: Installer Windows \(MSI \+ Bundle\)/);
  assert.match(installerGate, /if: always\(\)/);

  const e2eCondition = "if: github.event_name == 'pull_request' || startsWith(github.ref, 'refs/tags/hub-v') || github.event_name == 'workflow_dispatch' || (github.event_name == 'push' && github.ref == 'refs/heads/main')";

  for (const stepName of [
    'Instalar Chromium para la E2E docente completa',
    'Determinar si aplica upgrade desde v1.2.3',
    'E2E completa sobre el bundle docente que se publicará'
  ]) {
    const start = installerBuild.indexOf('- name: ' + stepName);
    assert.ok(start >= 0, 'falta el paso ' + stepName);
    const rest = installerBuild.slice(start);
    const nextStep = rest.indexOf('\n      - name:');
    const step = nextStep >= 0 ? rest.slice(0, nextStep) : rest;
    assert.ok(step.includes(e2eCondition), stepName + ' debe correr para PR, release o dispatch manual');
  }

  const evidenceStart = installerBuild.indexOf('- name: Publicar evidencia de la E2E completa');
  assert.ok(evidenceStart >= 0, 'falta el paso de evidencia E2E');
  const evidenceRest = installerBuild.slice(evidenceStart);
  const evidenceEnd = evidenceRest.indexOf('\n      - name:');
  const evidence = evidenceEnd >= 0 ? evidenceRest.slice(0, evidenceEnd) : evidenceRest;
  assert.ok(evidence.includes("if: always() && steps.preparar_reporte_e2e.outputs.report_dir != '' && (github.event_name == 'pull_request' || startsWith(github.ref, 'refs/tags/hub-v') || github.event_name == 'workflow_dispatch' || (github.event_name == 'push' && github.ref == 'refs/heads/main'))"));

  assert.ok(installerBuild.includes("name: Verificar artefactos\n        if: github.event_name == 'pull_request'"), 'los PR conservan la verificación de MSI y bundle');
});

test('el diagnóstico smoke excluye PowerShell y solo considera Node del dashboard', () => {
  const smoke = fs.readFileSync(path.join(root, 'scripts', 'tests', 'windows-release-smoke.test.mjs'), 'utf8');
  assert.ok(smoke.includes("Where-Object { $_.ProcessId -ne $PID -and $_.Name -ieq 'node.exe'"));
});


test('el gate estable instala Poppler en el runner que genera el preview PDF', () => {
  const stableGate = fs.readFileSync(path.join(workflowDir, 'release-stable-gate.yml'), 'utf8');
  const start = stableGate.indexOf('      - name: Preparar QA candidato y validar cada etapa de E2E visual\n');
  assert.ok(start >= 0, 'falta la preparación de evidencias visuales del candidato');
  const rest = stableGate.slice(start);
  const nextStep = rest.indexOf('\n      - name:', 1);
  const step = nextStep >= 0 ? rest.slice(0, nextStep) : rest;
  const popplerIndex = step.indexOf('sudo apt-get install -y --no-install-recommends poppler-utils');
  const previewE2eIndex = step.indexOf('npm run test:gui:responsive:e2e:ci');

  assert.ok(popplerIndex >= 0, 'el runner debe instalar Poppler antes del E2E que llama al endpoint PDF');
  assert.ok(previewE2eIndex > popplerIndex, 'Poppler debe estar disponible antes de iniciar el E2E del preview');
});

test('la matriz deja el smoke productivo opcional y conserva Classroom como bloqueante', () => {
  const pipeline = JSON.parse(fs.readFileSync(path.join(root, 'ci', 'pipeline.matrix.json'), 'utf8'));
  const gates = pipeline.post_release_gates;
  const productionSmoke = gates.find((gate) => gate.name === 'prod-flow-smoke-optional');
  const classroomE2e = gates.find((gate) => gate.name === 'classroom-real-e2e');

  assert.equal(productionSmoke?.blocking_for_stable, false);
  assert.equal(classroomE2e?.blocking_for_stable, true);
  assert.match(classroomE2e?.commands.join(' ') || '', /release:check:classroom-e2e/);
});

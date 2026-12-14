import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { planOmr, significantFiles } from './omr-impact.mjs';
import { evaluateAffectedChangeSet } from './resolve-affected-ci.mjs';

export function plan(files, conflicts = [], deleted = [], effective = files) {
  if (conflicts.length) throw new Error('Resolver conflictos antes de validar');
  if (!files.length) throw new Error('Alcance vacío. Indica el commit base correcto.');
  const checks = new Set(['ci:policy:audit', 'docs:check']);
  const config = JSON.parse(readFileSync('ci/affected-test-map.json', 'utf8'));
  const affected = evaluateAffectedChangeSet(config, files, planOmr(effective));
  const evidence = files.filter(file => !deleted.includes(file));
  const unknown = files.filter(file =>
    !['AGENTS.md', 'README.md', '.gitignore'].includes(file) &&
    !/^scripts\/tests\/.+\.test\.mjs$/.test(file) &&
    !evaluateAffectedChangeSet(config, [file]).selectedGroups.length);
  if (unknown.length) throw new Error('Cambios sin clasificar: ' + unknown.join(', '));
  if (affected.matchedGroups.installer) {
    checks.add('test:release:integrity');
    if (process.platform === 'win32') checks.add('test:signing:pki');
    checks.add('test:wix:policy');
    checks.add('test:installer-hub:contract');
  }
  if (affected.matchedGroups.updater) {
    checks.add('test:update');
    checks.add('test:dashboard:refresh');
  }
  for (const app of ['backend', 'frontend', 'portal_alumno_cloud']) {
    const prefix = 'apps/' + app + '/';
    if (!files.some(f => f.startsWith(prefix))) continue;
    if (files.some(f => f.startsWith(prefix + 'src/'))) {
      if (!evidence.some(f => f.startsWith(prefix + 'tests/') && /\.test\.[jt]sx?$/.test(f))) {
        throw new Error('Falta prueba de regresión en ' + app);
      }
      if (!evidence.some(f => /^docs\/specs\/SPEC-\d+_.+\.spec\.md$/.test(f))) throw new Error('Falta spec con evidencia');
    }
    checks.add('lint');
    checks.add('typecheck');
    checks.add('test:' + (app === 'portal_alumno_cloud' ? 'portal' : app) + ':ci');
  }
  const scriptTests = evidence.filter(file => /^scripts\/tests\/.+\.test\.mjs$/.test(file));
  return { checks: [...checks], scriptTests, omr: affected.omr, gates: affected.selectedGates, additionalReview: affected.commands };
}

export function run(checks, execute) {
  for (const task of checks) {
    const result = execute(task);
    if (result.status !== 0) throw new Error('Validación fallida o interrumpida en ' + task);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const paths = (...args) => git(...args).split('\0').filter(Boolean);
  const [base = 'HEAD', mode] = process.argv.slice(2);
  if (process.argv.length > 4 || (mode !== undefined && mode !== '--run')) {
    throw new Error('Usa npm run agent:check -- BASE [--run]');
  }
  const sha = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}').trim();
  git('diff', '--check', sha, '--');
  const files = [...new Set([...paths('diff', '--no-renames', '--name-only', '-z', sha, '--'),
    ...paths('ls-files', '-o', '--exclude-standard', '-z')])];
  const result = plan(files, paths('diff', '--diff-filter=U', '--name-only', '-z'),
    paths('diff', '--no-renames', '--diff-filter=D', '--name-only', '-z', sha, '--'), significantFiles(files, sha));
  console.log(JSON.stringify({ base: sha, files, ...result }, null, 2));
  if (mode) {
    if (result.scriptTests.length) {
      run(['node --test'], () => spawnSync(process.execPath, ['--test', ...result.scriptTests], { stdio: 'inherit' }));
    }
    run(result.checks, task => spawnSync(process.execPath, [process.env.npm_execpath, 'run', task], {
      stdio: 'inherit', env: { ...process.env, BACKEND_TEST_CHANGED_FROM: sha, BACKEND_COVERAGE_CHANGED_FROM: sha }
    }));
    console.log('Controles locales completos. Verifica por separado los controles adicionales y el build.');
  }
}

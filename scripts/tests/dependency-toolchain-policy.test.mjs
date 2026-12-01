import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const nombrePaqueteEnLock = (location) => location.split('node_modules/').at(-1);

test('Node, npm y .NET tienen versiones estables fijadas y compatibles', () => {
  const pkg = readJson('package.json');
  const sdk = readJson('global.json');
  assert.equal(pkg.packageManager, 'npm@12.2.1');
  assert.equal(pkg.engines.node, '>=24.15.0');
  assert.equal(pkg.engines.npm, '>=12.1.0');
  assert.equal(pkg.devDependencies['@types/node'], '^26.6.6');
  for (const app of ['apps/backend', 'apps/frontend', 'apps/portal_alumno_cloud']) {
    assert.equal(readJson(`${app}/package.json`).devDependencies['@types/node'], '^26.6.6');
  }
  assert.equal(sdk.sdk.version, '10.0.401');
  assert.equal(sdk.sdk.allowPrerelease, false);
});

test('npm 12 permite solo scripts requeridos y fijados, niega descargas opcionales', () => {
  const scripts = readJson('package.json').allowScripts;
  for (const key of ['@prisma/engines@7.10.1', 'better-sqlite3@12.11.1', 'esbuild@0.28.2', 'prisma@7.10.1']) {
    assert.equal(scripts[key], true, `falta aprobación explícita para ${key}`);
  }
  assert.equal(scripts['puppeteer@25.16.0'], false);
  assert.equal(scripts['tesseract.js@7.0.0'], false);

  const backendScripts = readJson('apps/backend/package.json').allowScripts;
  for (const key of ['@primno/dpapi@2.0.1', '@prisma/engines@7.10.1', 'better-sqlite3@12.11.1', 'prisma@7.10.1']) {
    assert.equal(backendScripts[key], true, `falta aprobación explícita para backend: ${key}`);
  }
  assert.equal(backendScripts['tesseract.js@7.0.0'], false);

  assert.equal(readJson('apps/frontend/package.json').allowScripts['tesseract.js@7.0.0'], false);
  const portalScripts = readJson('apps/portal_alumno_cloud/package.json').allowScripts;
  for (const key of ['@prisma/engines@7.10.1', 'better-sqlite3@12.11.1', 'prisma@7.10.1']) {
    assert.equal(portalScripts[key], true, `falta aprobación explícita para portal: ${key}`);
  }
});

test('Prisma 7 SQLite usa adapter y URLs externas a los schemas', () => {
  for (const app of ['apps/backend', 'apps/portal_alumno_cloud']) {
    const pkg = readJson(`${app}/package.json`);
    const schema = fs.readFileSync(path.join(root, app, 'prisma/schema.prisma'), 'utf8');
    const config = fs.readFileSync(path.join(root, app, 'prisma.config.mjs'), 'utf8');
    assert.equal(pkg.dependencies['@prisma/client'], '^7.10.1');
    assert.equal(pkg.dependencies['@prisma/adapter-better-sqlite3'], '^7.10.1');
    assert.equal(pkg.devDependencies.prisma, '^7.10.1');
    assert.match(config, /datasource:\s*\{\s*url:/);
    assert.doesNotMatch(schema, /url\s*=\s*env\(/);
  }
});

test('WiX y Burn usan v7 y aceptación explícita de la EULA wix7', () => {
  const build = fs.readFileSync(path.join(root, 'scripts/build-msi.ps1'), 'utf8');
  const csproj = fs.readFileSync(path.join(root, 'packaging/wix/BurnBootstrapperApp/EvaluaPro.BurnBootstrapperApp.csproj'), 'utf8');
  assert.match(build, /eula', 'accept', 'wix7/);
  assert.match(build, /wixext7/);
  assert.match(csproj, /WixToolset\.BootstrapperApplicationApi" Version="7\.0\.0"/);
  for (const file of ['.github/workflows/ci-installer-windows.yml', '.github/workflows/release-beta.yml']) {
    const workflow = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(workflow, /dotnet-version:\s*10\.0\.x/);
    assert.match(workflow, /wix --version/);
    assert.match(workflow, /wix eula accept wix7/);
  }
});

test('locks de npm cubren todas las dependencias declaradas por cada proyecto', () => {
  for (const project of ['.', 'apps/backend', 'apps/frontend', 'apps/portal_alumno_cloud']) {
    const pkg = readJson(path.join(project, 'package.json'));
    const lock = readJson(path.join(project, 'package-lock.json'));
    assert.equal(lock.packages[''].name, pkg.name);
    for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
      for (const [name, version] of Object.entries(pkg[section] ?? {})) {
        const entry = lock.packages[''].dependencies?.[name]
          ?? lock.packages[''].devDependencies?.[name]
          ?? lock.packages[''].optionalDependencies?.[name];
        assert.equal(entry, version, `${project}: lock desactualizado para ${name}`);
      }
    }
  }
});

test('ningún lockfile conserva cross-spawn dentro del rango crítico GHSA-ghv9-86vm-4v8m', () => {
  const compareVersion = (left, right) => {
    const a = left.split('.').map(Number);
    const b = right.split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const difference = (a[i] ?? 0) - (b[i] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  };
  const esVulnerable = (version) => compareVersion(version, '6.0.7') < 0
    || (compareVersion(version, '7.0.0') >= 0 && compareVersion(version, '7.1.0') < 0);
  assert.equal(esVulnerable('5.0.0'), true);
  assert.equal(esVulnerable('6.0.6'), true);
  assert.equal(esVulnerable('6.0.7'), false);
  assert.equal(esVulnerable('7.0.0'), true);
  assert.equal(esVulnerable('7.0.6'), true);
  assert.equal(esVulnerable('7.1.0'), false);

  const affectedLocks = [];
  for (const project of ['.', 'apps/backend', 'apps/frontend', 'apps/portal_alumno_cloud']) {
    const lock = readJson(path.join(project, 'package-lock.json'));
    affectedLocks.push(...Object.entries(lock.packages ?? {})
      .filter(([location, metadata]) => /(?:^|\/)node_modules\/cross-spawn$/.test(location)
        && esVulnerable(metadata.version))
      .map(([location, metadata]) => ({ project, location, version: metadata.version })));
  }
  assert.deepEqual(affectedLocks, [], 'algún lockfile conserva cross-spawn dentro del rango crítico');
});

test('lockfiles no conservan las dependencias vulnerables de la auditoría npm', () => {
  const compareVersion = (left, right) => {
    const a = left.split('.').map(Number);
    const b = right.split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const difference = (a[i] ?? 0) - (b[i] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  };
  const vulnerablePackages = [];
  const vulnerabilityRules = {
    effect: (version) => compareVersion(version, '3.0.0') >= 0 && compareVersion(version, '3.22.1') < 0,
    glob: (version) => compareVersion(version, '9.0.0') >= 0 && compareVersion(version, '13.0.7') < 0,
    minimatch: (version) => compareVersion(version, '7.0.0') >= 0 && compareVersion(version, '11.0.8') < 0,
    'gcp-metadata': (version) => ['8.1.3', '8.1.4'].includes(version),
    gaxios: (version) => version === '7.1.3',
    rimraf: (version) => compareVersion(version, '4.2.0') >= 0 && compareVersion(version, '6.1.2') < 0
  };
  assert.equal(vulnerabilityRules.minimatch('11.0.7'), true, 'minimatch 11.0.7 sigue en rangos afectados');
  assert.equal(vulnerabilityRules.minimatch('11.0.8'), false, '11.0.8 es la primera versión fuera de los advisories');
  for (const project of ['.', 'apps/backend', 'apps/frontend', 'apps/portal_alumno_cloud']) {
    const lock = readJson(path.join(project, 'package-lock.json'));
    for (const [location, metadata] of Object.entries(lock.packages ?? {})) {
      if (!location.includes('node_modules/')) continue;
      const name = nombrePaqueteEnLock(location);
      if (vulnerabilityRules[name]?.(metadata.version)) {
        vulnerablePackages.push({ project, name, version: metadata.version, location });
      }
    }
  }

  assert.deepEqual(vulnerablePackages, [], 'algún lockfile conserva una dependencia npm vulnerable');
  assert.equal(readJson('apps/backend/package.json').dependencies.archiver, '8.0.0');
  for (const project of ['.', 'apps/backend', 'apps/portal_alumno_cloud']) {
    assert.equal(
      readJson(path.join(project, 'package.json')).overrides?.['@prisma/config']?.effect,
      '3.22.1',
      `${project}: falta el override acotado de Effect para @prisma/config`
    );
  }
  for (const project of ['.', 'apps/backend']) {
    assert.equal(
      readJson(path.join(project, 'package.json')).overrides?.['readdir-glob@3']?.minimatch,
      '11.0.10',
      `${project}: falta fijar minimatch corregido solo en el subárbol de Archiver`
    );
  }
});

test('el lector de lockfiles detecta nombres en rutas raíz y anidadas', () => {
  assert.equal(nombrePaqueteEnLock('node_modules/effect'), 'effect');
  assert.equal(nombrePaqueteEnLock('node_modules/prisma/node_modules/effect'), 'effect');
});

test('frontend declara el peer requerido por sus pruebas de Testing Library', () => {
  const frontend = readJson('apps/frontend/package.json');
  const lock = readJson('apps/frontend/package-lock.json');

  assert.equal(frontend.devDependencies['@testing-library/dom'], '^10.4.2');
  assert.equal(lock.packages?.['node_modules/@testing-library/dom']?.version, '10.4.2');
});

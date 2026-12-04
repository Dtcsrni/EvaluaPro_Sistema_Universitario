import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('prepara docente-local con build y firma Authenticode en una orden; hashes se regeneran al final', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const script = fs.readFileSync(path.join(root, 'scripts', 'prepare-installer-release.ps1'), 'utf8');
  const signingScript = fs.readFileSync(path.join(root, 'scripts', 'sign-installer-artifacts.ps1'), 'utf8');
  const policy = packageJson.scripts['test:release:policy'];
  const build = script.indexOf('installer:hub:build');
  const sign = script.indexOf('installer:sign');

  assert.match(packageJson.scripts['installer:release:prepare'], /prepare-installer-release\.ps1/);
  assert.ok(build >= 0 && build < sign, 'el flujo debe construir antes de firmar');
  assert.doesNotMatch(script, /installer:hashes/, 'la firma ya regenera hashes y manifiesto al terminar');
  const targetSigning = signingScript.indexOf('foreach ($target in $targets)');
  const postSignHashes = signingScript.indexOf('generate-installer-hashes.ps1');
  assert.ok(targetSigning >= 0 && targetSigning < postSignHashes, 'el firmador debe generar hashes/manifiesto después de firmar los artefactos');
  assert.match(script, /EVALUAPRO_RELEASE_FLAVOR\s*=\s*'docente-local'/);
  assert.match(script, /EVALUAPRO_SIGN_LOCAL_ONLY\s*=\s*'1'/);
  assert.match(script, /EVALUAPRO_SIGN_TIMESTAMP_URL/);
  assert.match(policy, /installer-release-prepare\.test\.mjs/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stampBackendBuild, verifyCoordinatedBuild } from '../build-identity.mjs';

const id = '123e4567-e89b-42d3-a456-426614174000';

test('sella backend y verifica el mismo identificador en ambos builds', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-build-id-'));
  try {
    const backend = path.join(dir, 'backend.js');
    const frontend = path.join(dir, 'frontend');
    await fs.mkdir(frontend);
    await fs.writeFile(backend, 'export const id="__EVALUAPRO_BUILD_ID__";');
    await fs.writeFile(path.join(frontend, 'bundle.js'), `const id="EP_BUILD_ID:${id}";`);
    await stampBackendBuild(backend, id);
    assert.equal(await verifyCoordinatedBuild(backend, frontend, id), true);
    await fs.writeFile(path.join(frontend, 'bundle.js'), 'const id="EP_BUILD_ID:223e4567-e89b-42d3-a456-426614174000";');
    await assert.rejects(verifyCoordinatedBuild(backend, frontend, id), /identificador/i);
    await fs.writeFile(path.join(frontend, 'bundle.js'), `const a="EP_BUILD_ID:${id}", b="EP_BUILD_ID:invalid";`);
    await assert.rejects(verifyCoordinatedBuild(backend, frontend, id), /identificador/i);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('rechaza identificador inválido y marcador ausente o duplicado', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-build-id-'));
  try {
    const backend = path.join(dir, 'backend.js');
    await fs.writeFile(backend, 'sin marcador');
    await assert.rejects(stampBackendBuild(backend, 'invalid'), /identificador/i);
    await assert.rejects(stampBackendBuild(backend, id), /marcador/i);
    await fs.writeFile(backend, '__EVALUAPRO_BUILD_ID__ __EVALUAPRO_BUILD_ID__');
    await assert.rejects(stampBackendBuild(backend, id), /marcador/i);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('el empaquetado Windows genera, sella y verifica identidad antes de completar el payload', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const script = await fs.readFile(path.join(root, 'scripts/build-msi.ps1'), 'utf8');
  const versionPolicyCheck = script.indexOf('$versionPolicyScript = Join-Path $root');
  const buildId = script.indexOf('$coordinatedBuildId = [guid]::NewGuid().ToString(\'D\')');
  const frontendBuild = script.indexOf("run 'build:docente'");
  const backendBuild = script.indexOf("run 'build'");
  const stamp = script.indexOf(' stamp $backendIdentity $frontendTarget $coordinatedBuildId');
  const verify = script.indexOf(' verify $backendIdentity $frontendTarget $coordinatedBuildId');
  const completePayload = script.indexOf("Write-Host '[msi] Payload compilado agregado al staging.'");

  assert.ok(versionPolicyCheck >= 0, 'el build MSI debe ejecutar el verificador canónico de versiones');
  assert.ok(versionPolicyCheck < script.indexOf('$effectiveVersionTag ='), 'el versionado se valida antes de resolver la identidad del payload');
  assert.ok(buildId >= 0, 'cada empaquetado debe crear UUID nuevo');
  assert.ok(frontendBuild > buildId, 'el frontend debe heredar el UUID generado');
  assert.ok(backendBuild > frontendBuild, 'el backend debe heredar el mismo UUID');
  assert.ok(stamp > backendBuild, 'el sello del backend debe aplicarse tras compilar ambos componentes');
  assert.ok(verify > stamp, 'la verificación coordinada debe seguir al sellado');
  assert.ok(completePayload > verify, 'el MSI no debe completar el payload antes de verificarlo');
  assert.match(script, /if \(\$LASTEXITCODE -ne 0\) \{ throw 'No se pudo sellar el build del backend\.'/);
  assert.match(script, /if \(\$LASTEXITCODE -ne 0\) \{ throw 'Frontend y backend no tienen la misma identidad de build\.'/);
});

test('OpenAPI documenta la identidad del proceso de backend y el estado sin sello', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const contract = JSON.parse(await fs.readFile(path.join(root, 'scripts/api/openapi.json'), 'utf8'));
  const response = contract.paths['/version'].get.responses['200'];
  const schemaRef = response.content['application/json'].schema.$ref;
  const schema = contract.components.schemas[schemaRef.split('/').at(-1)];
  assert.equal(schema.properties.build.properties.id.oneOf[0].format, 'uuid');
  assert.equal(schema.properties.build.properties.id.oneOf[1].type, 'null');
});

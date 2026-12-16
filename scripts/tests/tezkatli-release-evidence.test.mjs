import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { assertTezkatliReleaseEvidence } from '../release/check-tezkatli-release-evidence.mjs';

test('SPEC-180 REQ-004: exige reversión en Tezkatli con los mismos bytes que se publican', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tezkatli-release-evidence-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const name = 'candidato.exe';
  const installerPath = path.join(root, name);
  const contents = 'instalador ficticio';
  await fs.writeFile(installerPath, contents);
  const sha256 = createHash('sha256').update(contents).digest('hex');
  const commit = 'e'.repeat(40);
  const manifest = {
    appVersion: '1.2.37', build: { commit }, flavors: [{ flavorId: 'docente-local', assetName: name }],
    artifacts: [{ name, sha256 }]
  };
  const evidence = {
    host: 'TEZKATLI', version: '1.2.37', commit, installerSha256: sha256, syntheticData: true,
    signedInstallerVerified: true, backupRestored: true, postReplacementHealthFailureObserved: true,
    previousMsiRestored: true, previousServicesHealthy: true
  };
  const verify = changes => assertTezkatliReleaseEvidence({ manifest, installerPath, evidence: { ...evidence, ...changes } });
  await assert.doesNotReject(verify({}));
  await assert.rejects(verify({ installerSha256: '0'.repeat(64) }), /no coincide/);
  await assert.rejects(verify({ host: 'runner' }), /identificar Tezkatli/);
  await assert.rejects(verify({ backupRestored: false }), /backupRestored/);
  await assert.rejects(verify({ postReplacementHealthFailureObserved: false }), /postReplacementHealthFailureObserved/);
  await assert.rejects(verify({ previousMsiRestored: false }), /previousMsiRestored/);
  await fs.writeFile(installerPath, 'binario distinto');
  await assert.rejects(verify({}), /no coincide/);
});

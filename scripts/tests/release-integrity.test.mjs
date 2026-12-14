import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyDownload, signManifest, verifyManifest, officialAsset, officialFeed } from '../release-integrity.mjs';

const key = generateKeyPairSync('ed25519');
const pin = key.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const policy = { keys: [pin], revoked: [], minimum: '1.2.34' };
const hash = 'a'.repeat(64);
const version = '1.2.34';
const name = 'EvaluaPro-InstallerHub-docente-local-v1.2.34.exe';
function fixture() {
  return { version, appVersion: version, hubVersion: version, build: { version, commit: 'a'.repeat(40) },
    artifacts: [{ name, signed: true, sha256: hash }],
    flavors: [{ flavorId: 'docente-local', assetName: name, sha256AssetName: name + '.sha256' }] };
}
test('firma Ed25519 y verifica la descarga exacta del repositorio', () => {
  const doc = signManifest(fixture(), key.privateKey, policy);
  assert.equal(verifyManifest(JSON.parse(JSON.stringify(doc)), version, hash, policy), true);
  assert.throws(() => verifyManifest(doc, version, '0'.repeat(64), policy));
  assert.throws(() => verifyManifest(doc, '1.2.35', hash, policy));
  assert.throws(() => verifyManifest(doc, version, hash, { ...policy, revoked: [pin] }));
  assert.throws(() => verifyManifest(doc, version, hash, { ...policy, minimum: '1.2.35' }));
  assert.throws(() => verifyManifest(doc, version, hash, { ...policy, keys: [] }));
  assert.throws(() => signManifest(fixture(), generateKeyPairSync('ed25519').privateKey, policy));
  doc.build.commit = 'b'.repeat(40);
  assert.throws(() => verifyManifest(doc, version, hash, policy));
});
test('descarga con política local, detecta sustitución y permite rotación previamente aprobada', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'xadiva-integrity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const modulePath = join(dir, 'release-integrity.mjs');
  copyFileSync(new URL('../release-integrity.mjs', import.meta.url), modulePath);
  const verifier = await import(pathToFileURL(modulePath).href);
  const file = join(dir, name);
  writeFileSync(file, 'fixture');
  const manifest = fixture();
  const digest = createHash('sha256').update('fixture').digest('hex');
  manifest.artifacts[0].sha256 = digest;
  const next = generateKeyPairSync('ed25519');
  const nextPin = next.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const transition = { ...policy, keys: [pin, nextPin] };
  const doc = signManifest(manifest, next.privateKey, transition);
  const fetchManifest = async url => {
    assert.equal(url, officialAsset(version, 'EvaluaPro-release-manifest.json'));
    return { ok: true, url, body: [Buffer.from(JSON.stringify(doc))] };
  };
  const local = join(dir, 'release-trust.json');
  writeFileSync(local, JSON.stringify(policy));
  await assert.rejects(verifier.verifyDownload(version, file, fetchManifest), /Ed25519/);
  writeFileSync(local, JSON.stringify(transition));
  assert.equal(await verifier.verifyDownload(version, file, fetchManifest), digest);
  writeFileSync(file, 'alterado');
  await assert.rejects(verifier.verifyDownload(version, file, fetchManifest), /SHA-256/);
});

test('bloquea redirecciones externas y limita el tamaño antes de leer el instalador', async () => {
  const response = (url, data) => ({ ok: true, url, body: [Buffer.from(data)] });
  await assert.rejects(verifyDownload(version, 'unused', async () => response('https://example.org', '{}')), /Redirección/);
  await assert.rejects(verifyDownload(version, 'unused', async () => response('https://github.com', Buffer.alloc(1048577))), /excesivo/);
});

test('rechaza manifiesto sin firma, ambiguo o con binario sin Authenticode', () => {
  assert.throws(() => verifyManifest(fixture(), version, hash, policy));
  for (const mutate of [
    m => m.artifacts.push(m.artifacts[0]), m => { m.artifacts[0].signed = false; },
    m => { m.flavors[0].assetName = '../other.exe'; }, m => { m.appVersion = '1.0.0'; }
  ]) {
    const m = fixture();
    mutate(m);
    assert.throws(() => signManifest(m, key.privateKey, policy));
  }
});
test('no admite repositorios alternos, etiquetas ambiguas ni rutas inyectadas', () => {
  assert.match(officialFeed, /Dtcsrni\/EvaluaPro_Sistema_Universitario\/releases$/);
  assert.equal(officialAsset(version, name), 'https://github.com/Dtcsrni/EvaluaPro_Sistema_Universitario/releases/download/hub-v1.2.34/' + name);
  assert.throws(() => officialAsset('../1.2.34', name));
  assert.throws(() => officialAsset(version, '../other'));
});

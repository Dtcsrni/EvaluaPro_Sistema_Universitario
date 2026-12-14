import { createPublicKey, sign, verify, createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const repo = 'Dtcsrni/EvaluaPro_Sistema_Universitario';
export const officialFeed = 'https://api.github.com/repos/' + repo + '/releases';
export const manifestName = 'EvaluaPro-release-manifest.json';
const policyFile = new URL('./release-trust.json', import.meta.url);
const trust = () => JSON.parse(readFileSync(policyFile, 'utf8'));
const stable = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
const hub = version => 'EvaluaPro-InstallerHub-docente-local-v' + version + '.exe';

export function officialAsset(version, name) {
  if (!stable.test(version) || ![manifestName, hub(version), hub(version) + '.sha256'].includes(name)) {
    throw new Error('Ruta de publicación no autorizada');
  }
  return 'https://github.com/' + repo + '/releases/download/hub-v' + version + '/' + name;
}

function claims(doc, version, policy) {
  if (!stable.test(version) || !stable.test(policy.minimum) ||
      version.localeCompare(policy.minimum, 'en', { numeric: true }) < 0 ||
      [doc.version, doc.appVersion, doc.hubVersion, doc.build?.version].some(v => v !== version) ||
      !/^[a-f0-9]{40}$/i.test(doc.build.commit)) throw new Error('Versión o commit inválido');
  const name = hub(version);
  const flavor = doc.flavors?.[0];
  const entries = doc.artifacts?.filter(a => a.name === name);
  if (!Array.isArray(doc.flavors) || doc.flavors.length !== 1 || flavor.flavorId !== 'docente-local' ||
      flavor.assetName !== name || flavor.sha256AssetName !== name + '.sha256' ||
      entries?.length !== 1 || entries[0].signed !== true || !/^[a-f0-9]{64}$/i.test(entries[0].sha256)) {
    throw new Error('Artefacto ambiguo, ausente o sin firma');
  }
  return entries[0].sha256.toLowerCase();
}

function message(payload) {
  return Buffer.from('Xadiva Pro release v1\n' + repo + '\n' + JSON.stringify(payload));
}

export function signManifest(doc, key, policy = trust()) {
  if (key.asymmetricKeyType !== 'ed25519' || doc.integrity !== undefined) throw new Error('Clave o entrada inválida');
  const hash = claims(doc, doc.version, policy);
  const signed = { ...doc, integrity: sign(null, message(doc), key).toString('base64') };
  verifyManifest(signed, doc.version, hash, policy);
  return signed;
}

export function verifyManifest(doc, version, digest, policy = trust()) {
  const { integrity, ...payload } = doc;
  if (typeof integrity !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(integrity) ||
      claims(payload, version, policy) !== digest.toLowerCase()) throw new Error('Firma o SHA-256 inválido');
  const valid = policy.keys.some(pin => {
    if (policy.revoked.includes(pin)) return false;
    const key = createPublicKey({ key: Buffer.from(pin, 'base64'), format: 'der', type: 'spki' });
    return key.asymmetricKeyType === 'ed25519' && verify(null, message(payload), key, Buffer.from(integrity, 'base64'));
  });
  if (!valid) throw new Error('La firma Ed25519 no corresponde a una clave autorizada');
  return true;
}

export async function hashInstaller(file) {
  const hash = createHash('sha256');
  for await (const block of createReadStream(file)) hash.update(block);
  return hash.digest('hex');
}

export async function verifyDownload(version, file, fetchImpl = fetch) {
  const response = await fetchImpl(officialAsset(version, manifestName), { signal: AbortSignal.timeout(20000) });
  if (!response.ok || !response.body) throw new Error('No se pudo descargar el manifiesto oficial');
  const origin = new URL(response.url).origin;
  if (!['https://github.com', 'https://release-assets.githubusercontent.com', 'https://objects.githubusercontent.com'].includes(origin)) {
    throw new Error('Redirección del manifiesto no permitida');
  }
  const blocks = [];
  let size = 0;
  for await (const block of response.body) {
    size += block.length;
    if (size > 1048576) throw new Error('Manifiesto excesivo');
    blocks.push(block);
  }
  const data = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(blocks));
  const digest = await hashInstaller(file);
  verifyManifest(JSON.parse(data), version, digest);
  return digest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [version, digest] = process.argv.slice(2);
  verifyManifest(JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, '')), version, digest);
  console.log('verified');
}

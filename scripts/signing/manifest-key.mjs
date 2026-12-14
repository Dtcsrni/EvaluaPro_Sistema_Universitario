import { createPrivateKey, createPublicKey, X509Certificate, generateKeyPairSync, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { signManifest } from '../release-integrity.mjs';

const [mode, target] = process.argv.slice(2);
const passphrase = process.env.XADIVA_MANIFEST_PASSWORD;
if (!passphrase || passphrase.length < 20) throw new Error('Falta contraseña de manifiestos de al menos 20 caracteres');
if (mode === 'generate') {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const options = { flag: 'wx', mode: 0o600 };
  writeFileSync(join(target, 'manifest-key.pem'), privateKey.export({
    format: 'pem', type: 'pkcs8', cipher: 'aes-256-cbc', passphrase
  }), options);
  const pin = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  writeFileSync(join(target, 'manifest-public.txt'), pin + '\n', options);
} else if (mode === 'sign' || mode === 'check') {
  const key = process.env.XADIVA_MANIFEST_KEY_BASE64
    ? Buffer.from(process.env.XADIVA_MANIFEST_KEY_BASE64, 'base64')
    : readFileSync(process.env.XADIVA_MANIFEST_KEY_PATH);
  if (!key.toString().startsWith('-----BEGIN ENCRYPTED PRIVATE KEY-----')) throw new Error('Se requiere PKCS8 cifrado');
  const privateKey = createPrivateKey({ key, passphrase });
  const policy = JSON.parse(readFileSync(new URL('../release-trust.json', import.meta.url)));
  const pin = createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).toString('base64');
  if (privateKey.asymmetricKeyType !== 'ed25519' || !policy.keys.includes(pin) || policy.revoked.includes(pin)) {
    throw new Error('Clave Ed25519 no autorizada');
  }
  if (mode === 'check') {
    if (target) {
      const cert = new X509Certificate(readFileSync(target));
      const id = cert.fingerprint256.replaceAll(':', '');
      if (!policy.signers.includes(id) || policy.revoked.includes(id) || cert.ca ||
          !cert.keyUsage?.includes('1.3.6.1.5.5.7.3.3') ||
          Date.parse(cert.validFrom) > Date.now() || Date.parse(cert.validTo) < Date.now() + 30 * 86400000) {
        throw new Error('Certificado no aprobado, revocado o a menos de 30 dias del vencimiento');
      }
    }
    console.log('Identidad de firma verificada');
    process.exit(0);
  }
  const payload = JSON.parse(readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
  const signed = signManifest(payload, privateKey);
  const temp = target + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(signed, null, 2) + '\n', { flag: 'wx' });
  renameSync(temp, target);
} else {
  throw new Error('Acción esperada: generate o sign');
}

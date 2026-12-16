import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hashInstaller } from '../release-integrity.mjs';
import { readInstallerReleaseManifest } from './installer-release-manifest.mjs';

export async function assertTezkatliReleaseEvidence({ evidence, manifest, installerPath }) {
  const flavor = manifest.flavors?.find(candidate => candidate.id === 'docente-local' || candidate.flavorId === 'docente-local');
  const entry = manifest.artifacts?.find(artifact => artifact.name === flavor?.assetName);
  const hash = (await hashInstaller(installerPath)).toLowerCase();
  if (!entry || entry.sha256?.toLowerCase() !== hash || evidence.installerSha256?.toLowerCase() !== hash) {
    throw new Error('El ejecutable distribuible no coincide con el manifiesto y la evidencia de Tezkatli.');
  }
  if (evidence.host?.toLowerCase() !== 'tezkatli' || evidence.version !== manifest.appVersion ||
      evidence.commit !== manifest.build?.commit || evidence.syntheticData !== true) {
    throw new Error('La evidencia debe identificar Tezkatli, la versión, el commit y el uso de datos ficticios.');
  }
  for (const check of ['signedInstallerVerified', 'backupRestored', 'postReplacementHealthFailureObserved', 'previousMsiRestored', 'previousServicesHealthy']) {
    if (evidence[check] !== true) throw new Error(`Falta evidencia satisfactoria de ${check}.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [evidencePath, manifestPath, installerPath] = process.argv.slice(2);
  try {
    const evidence = JSON.parse(fs.readFileSync(evidencePath, 'utf8').replace(/^\uFEFF/, ''));
    await assertTezkatliReleaseEvidence({ evidence, manifest: readInstallerReleaseManifest(manifestPath), installerPath });
    process.stdout.write('Evidencia de restauración y reversión en Tezkatli coincide con el instalador candidato.\n');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

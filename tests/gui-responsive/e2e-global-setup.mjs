import process from 'node:process';
import { verifyE2EApiIdentity } from '../../scripts/testing/e2e-sandbox.mjs';

export default async function e2eIdentitySetup() {
  const runId = process.env.E2E_RUN_ID;
  const apiPort = process.env.E2E_DOCENTE_API_PORT;
  if (!runId || !apiPort) {
    throw new Error('Faltan E2E_RUN_ID o E2E_DOCENTE_API_PORT; se cancela antes de ejecutar pruebas docentes.');
  }

  await verifyE2EApiIdentity({
    baseUrl: `http://127.0.0.1:${apiPort}`,
    expectedRunId: runId
  });
}

/** Contratos de hojas emitidas: sus identificadores son inmutables. */
export const CONTRATO_OMR_TV4 = 'omr-canonical-1.0.0' as const;

export function resolverMarcadorOmrHistorico(marcador: string) {
  const normalizado = String(marcador).trim().toUpperCase();
  if (normalizado === 'TV4' || normalizado === 'O1.1.0') {
    return { templateVersion: 4 as const, templateId: CONTRATO_OMR_TV4 };
  }
  return null;
}

export function esContratoOmrHistorico(contractId: unknown, templateVersion: unknown) {
  return contractId === CONTRATO_OMR_TV4 && templateVersion === 4;
}

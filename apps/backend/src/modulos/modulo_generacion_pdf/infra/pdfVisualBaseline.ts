/**
 * Tokens visuales canónicos del PDF.
 *
 * Mantienen la paridad visual A050929D entre renderers para que
 * preview, individual y lote compartan la misma identidad gráfica.
 */
export const PDF_VISUAL_BASELINE = {
  primaryHex: '#26364a',
  textSoftHex: '#526174',
  lineHex: '#8fa7ad',
  accentHex: '#286f78',
  accentSoftHex: '#edf4f2',
  sectionHex: '#f0f5f3',
  whiteHex: '#ffffff',
  blackHex: '#000000'
} as const;

export const PDF_VISUAL_BASELINE_RGB = {
  primary: [0.15, 0.21, 0.29],
  textSoft: [0.32, 0.38, 0.45],
  line: [0.56, 0.65, 0.68],
  accent: [0.16, 0.43, 0.47],
  accentSoft: [0.93, 0.96, 0.95],
  section: [0.95, 0.97, 0.96]
} as const;

export function construirFirmaVisualPdf(): string {
  return [
    PDF_VISUAL_BASELINE.primaryHex,
    PDF_VISUAL_BASELINE.textSoftHex,
    PDF_VISUAL_BASELINE.lineHex,
    PDF_VISUAL_BASELINE.accentHex,
    PDF_VISUAL_BASELINE.accentSoftHex,
    PDF_VISUAL_BASELINE.sectionHex
  ].join('|');
}

import { expect } from 'vitest';
import type { generarPdfExamen } from '../../src/modulos/modulo_generacion_pdf/servicioGeneracionPdf.js';

export const interseca = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

export function verificarReservaDuplex(resultado: Awaited<ReturnType<typeof generarPdfExamen>>) {
  const zona = resultado.mapaOmr.paginas[0]!.layoutDebug?.bindingZone;
  expect(zona).toBeDefined();
  const despejeGrapa = (3 * 72) / 25.4;
  const ladosConGrapa = new Set<string>();
  for (const [indicePagina, paginaDuplex] of resultado.mapaOmr.paginas.entries()) {
    const zonaReserva = paginaDuplex.layoutDebug?.bindingKeepOutZone;
    expect(zonaReserva).toBeDefined();
    const margenSeguroPagina = indicePagina === 0 ? 0 : despejeGrapa;
    const esReverso = paginaDuplex.duplex?.lado === 'reverso';
    ladosConGrapa.add(esReverso ? 'reverso' : 'frente');
    const xBase = esReverso ? 612 - zona!.x - zona!.width : zona!.x;
    const xEsperada = Math.max(0, xBase - margenSeguroPagina);
    const yEsperada = Math.max(0, zona!.y - margenSeguroPagina);
    expect(zonaReserva!.x).toBeCloseTo(xEsperada, 5);
    expect(zonaReserva!.y).toBeCloseTo(yEsperada, 5);
    expect(zonaReserva!.width).toBeCloseTo(
      Math.min(612, xBase + zona!.width + margenSeguroPagina) - xEsperada,
      5
    );
    expect(zonaReserva!.height).toBeCloseTo(
      Math.min(792, zona!.y + zona!.height + margenSeguroPagina) - yEsperada,
      5
    );
    const marcasPagina = paginaDuplex.marcasPagina;
    expect(marcasPagina).toBeDefined();
    const margenQuiet = Number(marcasPagina!.quietZone) + (2 * 72) / 25.4;
    const margenGrapa = paginaDuplex.numeroPagina === 1 ? (3 * 72) / 25.4 : 0;
    const zonaGrapaSegura = {
      x: Math.max(0, zonaReserva!.x - margenGrapa),
      y: Math.max(0, zonaReserva!.y - margenGrapa),
      width: Math.min(612, zonaReserva!.x + zonaReserva!.width + margenGrapa) - Math.max(0, zonaReserva!.x - margenGrapa),
      height: Math.min(792, zonaReserva!.y + zonaReserva!.height + margenGrapa) - Math.max(0, zonaReserva!.y - margenGrapa)
    };
    for (const esquina of ['tl', 'tr', 'bl', 'br'] as const) {
      const marca = marcasPagina![esquina];
      const izquierda = esquina.endsWith('l');
      const superior = esquina.startsWith('t');
      const quietZone = {
        x: (izquierda ? marca.x : marca.x - marcasPagina!.size) - margenQuiet,
        y: (superior ? marca.y - marcasPagina!.size : marca.y) - margenQuiet,
        width: marcasPagina!.size + margenQuiet * 2,
        height: marcasPagina!.size + margenQuiet * 2
      };
      expect(interseca(zonaGrapaSegura, quietZone), `la grapa de ${paginaDuplex.duplex?.lado} invade ${esquina}`)
        .toBe(false);
    }
    const reservaQr = paginaDuplex.layoutDebug?.qr;
    expect(reservaQr).toBeDefined();
    const despejeQrGrapa = (12.5 * 72) / 25.4;
    const distanciaQrGrapa = esReverso
      ? zonaReserva!.x - (reservaQr!.x + reservaQr!.width)
      : reservaQr!.x - (zonaReserva!.x + zonaReserva!.width);
    expect(distanciaQrGrapa).toBeGreaterThanOrEqual(despejeQrGrapa);
    if (indicePagina > 0) {
      const contenidoCritico = [
        paginaDuplex.layoutDebug?.qr,
        ...(paginaDuplex.layoutDebug?.questionPromptBoxes ?? []),
        ...(paginaDuplex.layoutDebug?.continuationTextBlocks ?? []),
        ...(paginaDuplex.layoutDebug?.omrPanelBoxes ?? [])
      ].filter((caja): caja is NonNullable<typeof caja> => Boolean(caja));
      expect(contenidoCritico.every((caja) => !interseca(zonaReserva!, caja))).toBe(true);
    }
    for (const pregunta of paginaDuplex.preguntas) {
      for (const opcion of pregunta.opciones) {
        const puntoX = Math.max(zonaReserva!.x, Math.min(opcion.x, zonaReserva!.x + zonaReserva!.width));
        const puntoY = Math.max(zonaReserva!.y, Math.min(opcion.y, zonaReserva!.y + zonaReserva!.height));
        expect(Math.hypot(opcion.x - puntoX, opcion.y - puntoY)).toBeGreaterThanOrEqual(
          resultado.mapaOmr.perfil.burbujaRadio
        );
      }
    }
  }
  expect(ladosConGrapa).toEqual(new Set(['frente', 'reverso']));
}

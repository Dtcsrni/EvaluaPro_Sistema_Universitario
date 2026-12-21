import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import sharp from 'sharp';
import {
  detectarQrPorMatrizEsperada,
  seleccionarPayloadQrPorMatriz
} from '../src/modulos/modulo_escaneo_omr/infra/imagenProcesamientoCanonico.js';
import { detectarQrPorMatrizEnFuenteOriginal } from '../src/modulos/modulo_escaneo_omr/servicioOmrCv.js';

function renderizarQr(texto: string, escala = 8, margen = 4) {
  const simbolo = (QRCode as unknown as {
    create: (value: string, options: { errorCorrectionLevel: 'H' }) => { modules: { size: number; data: Uint8Array } };
  }).create(texto, { errorCorrectionLevel: 'H' }).modules;
  const lado = (simbolo.size + margen * 2) * escala;
  const rgba = new Uint8ClampedArray(lado * lado * 4).fill(255);
  for (let y = 0; y < lado; y += 1) {
    for (let x = 0; x < lado; x += 1) rgba[(y * lado + x) * 4 + 3] = 255;
  }
  for (let fila = 0; fila < simbolo.size; fila += 1) {
    for (let columna = 0; columna < simbolo.size; columna += 1) {
      if (simbolo.data[fila * simbolo.size + columna] === 0) continue;
      for (let dy = 0; dy < escala; dy += 1) {
        for (let dx = 0; dx < escala; dx += 1) {
          const x = (columna + margen) * escala + dx;
          const y = (fila + margen) * escala + dy;
          const indice = (y * lado + x) * 4;
          rgba[indice] = 0;
          rgba[indice + 1] = 0;
          rgba[indice + 2] = 0;
        }
      }
    }
  }
  return { rgba, width: lado, height: lado, matrixModules: simbolo.size };
}

describe('rescate de identidad QR por matriz registrada', () => {
  it('rectifica una captura girada y dañada, y devuelve solo el payload exacto esperado', async () => {
    const esperado = 'EXAMEN:QA-MATRIX-RESCUE:P2:TV4:ABC123';
    const captura = renderizarQr(esperado);
    const dañada = captura.rgba.slice();
    const simboloInicio = 4 * 8;
    for (let y = simboloInicio + 13 * 8; y < simboloInicio + 18 * 8; y += 1) {
      for (let x = simboloInicio + 17 * 8; x < simboloInicio + 22 * 8; x += 1) {
        const indice = (y * captura.width + x) * 4;
        dañada[indice] = 255;
        dañada[indice + 1] = 255;
        dañada[indice + 2] = 255;
      }
    }
    const rotada = await sharp(Buffer.from(dañada), {
      raw: { width: captura.width, height: captura.height, channels: 4 }
    }).rotate(3, { background: { r: 255, g: 255, b: 255, alpha: 1 } }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    const resultado = detectarQrPorMatrizEsperada(new Uint8ClampedArray(rotada.data), rotada.info.width, rotada.info.height, {
      matrixModules: captura.matrixModules,
      errorCorrectionLevel: 'H',
      payloadsEsperados: [esperado]
    });

    expect(resultado?.texto).toBe(esperado);
  });

  it('se abstiene ante candidato registrado incorrecto, candidatos próximos y conjunto excesivo', () => {
    const observado = 'EXAMEN:QA-AMBIGUO:P1:TV4:10';
    const cercano = 'EXAMEN:QA-AMBIGUO:P1:TV4:54';
    const captura = renderizarQr(observado);
    const opciones = {
      matrixModules: captura.matrixModules,
      errorCorrectionLevel: 'H' as const
    };

    expect(detectarQrPorMatrizEsperada(captura.rgba, captura.width, captura.height, {
      ...opciones,
      payloadsEsperados: ['EXAMEN:QA-OTRO:P1:TV4:99']
    })).toBeNull();
    expect(detectarQrPorMatrizEsperada(captura.rgba, captura.width, captura.height, {
      ...opciones,
      payloadsEsperados: [observado, cercano]
    })?.texto).toBe(observado);
    expect(detectarQrPorMatrizEsperada(captura.rgba, captura.width, captura.height, {
      ...opciones,
      payloadsEsperados: Array.from({ length: 1201 }, (_, indice) => `EXAMEN:QA:${indice}:P1`)
    })).toBeNull();
  });

  it('se abstiene si dos matrices registradas quedan a la misma distancia', () => {
    const primero = 'EXAMEN:QA-EMPATE:P1:TV4:10';
    const segundo = 'EXAMEN:QA-EMPATE:P1:TV4:54';
    const matrizPrimero = (QRCode as unknown as {
      create: (value: string, options: { errorCorrectionLevel: 'H' }) => { modules: { size: number; data: Uint8Array } };
    }).create(primero, { errorCorrectionLevel: 'H' }).modules;
    const matrizSegundo = (QRCode as unknown as {
      create: (value: string, options: { errorCorrectionLevel: 'H' }) => { modules: { size: number; data: Uint8Array } };
    }).create(segundo, { errorCorrectionLevel: 'H' }).modules;
    expect(matrizSegundo.size).toBe(matrizPrimero.size);
    const indicesDiferentes: number[] = [];
    for (let indice = 0; indice < matrizPrimero.data.length; indice += 1) {
      if (matrizPrimero.data[indice] !== matrizSegundo.data[indice]) indicesDiferentes.push(indice);
    }
    const observada = matrizPrimero.data.slice();
    for (const indice of indicesDiferentes.slice(0, Math.floor(indicesDiferentes.length / 2))) {
      observada[indice] = matrizSegundo.data[indice]!;
    }

    expect(seleccionarPayloadQrPorMatriz({ size: matrizPrimero.size, data: observada }, [
      { texto: primero, data: matrizPrimero.data },
      { texto: segundo, data: matrizSegundo.data }
    ])).toBeNull();
  });

  it('recupera desde la captura original dañada usando solo geometría y payload registrados', async () => {
    const esperado = 'EXAMEN:QA-RAW-SOURCE:P1:TV4:ABC123';
    const captura = renderizarQr(esperado, 3, 4);
    const width = 1224;
    const height = 1584;
    const pagina = new Uint8Array(width * height * 4).fill(255);
    const left = 1000;
    const top = 100;
    for (let y = 0; y < captura.height; y += 1) {
      for (let x = 0; x < captura.width; x += 1) {
        const origen = (y * captura.width + x) * 4;
        const destino = ((top + y) * width + left + x) * 4;
        pagina[destino] = captura.rgba[origen]!;
        pagina[destino + 1] = captura.rgba[origen + 1]!;
        pagina[destino + 2] = captura.rgba[origen + 2]!;
        pagina[destino + 3] = 255;
      }
    }
    // Daño localizado equivalente a módulos borrados, dentro de la corrección H.
    for (let y = top + 12 * 3; y < top + 15 * 3; y += 1) {
      for (let x = left + 17 * 3; x < left + 20 * 3; x += 1) {
        const indice = (y * width + x) * 4;
        pagina[indice] = 255;
        pagina[indice + 1] = 255;
        pagina[indice + 2] = 255;
      }
    }
    const png = await sharp(Buffer.from(pagina), { raw: { width, height, channels: 4 } }).png().toBuffer();

    const recuperado = await detectarQrPorMatrizEnFuenteOriginal(png, {
      x: 500,
      y: 700,
      size: 42,
      matrixModules: captura.matrixModules,
      errorCorrectionLevel: 'H'
    }, [esperado]);

    expect(recuperado?.texto).toBe(esperado);
  }, 30_000);
});

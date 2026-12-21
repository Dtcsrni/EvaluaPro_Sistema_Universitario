import { rasterizarPdfParaPreview, type OpcionesRasterizadoPdf, type PaginaPdfPreviewVisual } from '../../modulo_generacion_pdf/index.js';

type RasterPdf = { paginas: PaginaPdfPreviewVisual[]; paginasTotales: number; paginasOmitidas: number };
type RasterizarPdf = (buffer: Buffer, opciones: OpcionesRasterizadoPdf) => Promise<RasterPdf>;

export async function rasterizarBloqueIngestaOmr(
  buffer: Buffer,
  desdePagina: number,
  cantidadPaginas: number,
  rasterizar: RasterizarPdf = rasterizarPdfParaPreview
) {
  if (!Number.isInteger(desdePagina) || desdePagina < 1 || !Number.isInteger(cantidadPaginas) || cantidadPaginas < 1) {
    throw new RangeError('El bloque OMR requiere página inicial y cantidad de páginas positivas.');
  }
  const paginas = new Map<number, PaginaPdfPreviewVisual>();
  const fallidas = new Set<number>();
  async function rasterizarConSubdivision(inicio: number, cantidad: number, dpi = 144): Promise<void> {
    if (Array.from({ length: cantidad }, (_, index) => inicio + index).every((numero) => paginas.has(numero))) return;
    let numerosRecuperados: number[];
    try {
      const bloque = await rasterizar(buffer, { dpi, desdePagina: inicio, cantidadPaginas: cantidad });
      const numerosPorContenido = new Map<string, Set<number>>();
      for (const pagina of bloque.paginas) {
        if (typeof pagina.dataUrl !== 'string' || !pagina.dataUrl) continue;
        const numeros = numerosPorContenido.get(pagina.dataUrl) ?? new Set<number>();
        numeros.add(pagina.numero);
        numerosPorContenido.set(pagina.dataUrl, numeros);
      }
      const paginasDuplicadas = new Set(
        [...numerosPorContenido.values()]
          .filter((numeros) => numeros.size > 1)
          .flatMap((numeros) => [...numeros])
      );

      if (paginasDuplicadas.size > 0) {
        for (const numero of paginasDuplicadas) await rasterizarConSubdivision(numero, 1, 200);
        const contenidoIndividualPorNumero = new Map<number, string>();
        for (const numero of paginasDuplicadas) {
          const pagina = paginas.get(numero);
          if (pagina) contenidoIndividualPorNumero.set(numero, pagina.dataUrl);
        }
        const numerosIndividualesPorContenido = new Map<string, Set<number>>();
        for (const [numero, dataUrl] of contenidoIndividualPorNumero) {
          const numeros = numerosIndividualesPorContenido.get(dataUrl) ?? new Set<number>();
          numeros.add(numero);
          numerosIndividualesPorContenido.set(dataUrl, numeros);
        }
        for (const numeros of numerosIndividualesPorContenido.values()) {
          if (numeros.size < 2) continue;
          for (const numero of numeros) {
            paginas.delete(numero);
            fallidas.add(numero);
          }
        }
      }

      for (const pagina of bloque.paginas) {
        if (!paginasDuplicadas.has(pagina.numero)) paginas.set(pagina.numero, pagina);
      }
      numerosRecuperados = Array.from({ length: cantidad }, (_, index) => inicio + index)
        .filter((numero) => !paginas.has(numero) && !fallidas.has(numero));
    } catch {
      numerosRecuperados = Array.from({ length: cantidad }, (_, index) => inicio + index);
    }

    if (numerosRecuperados.length === 0) return;
    if (cantidad === 1) {
      fallidas.add(inicio);
      return;
    }
    const mitad = Math.ceil(cantidad / 2);
    await rasterizarConSubdivision(inicio, mitad);
    await rasterizarConSubdivision(inicio + mitad, cantidad - mitad);
  }

  await rasterizarConSubdivision(desdePagina, cantidadPaginas);
  return { paginas, fallidas };
}

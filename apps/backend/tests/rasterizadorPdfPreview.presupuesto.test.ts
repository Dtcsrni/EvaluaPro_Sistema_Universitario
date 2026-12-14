import { PDFDocument } from 'pdf-lib';
import { afterEach, expect, it, vi } from 'vitest';
import { rasterizarPdfParaPreview } from '../src/modulos/modulo_generacion_pdf/infra/rasterizadorPdfPreview.js';

const { launch, ejecutar } = vi.hoisted(() => ({ launch: vi.fn(), ejecutar: vi.fn() }));
vi.mock('playwright', () => ({ chromium: { launch } }));
vi.mock('sharp', () => ({ default: () => { throw new Error('Sharp sin soporte PDF'); } }));
vi.mock('../src/modulos/modulo_generacion_pdf/infra/procesoPdfLimitado.js', () => ({
  ejecutarProcesoPdfLimitado: ejecutar
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it.each([
  { transcurrido: 0, disponible: 20_000 },
  { transcurrido: 18_000, disponible: 12_000 },
  { transcurrido: 30_000, disponible: 0 }
])('acota Chromium al presupuesto de preview tras $transcurrido ms', async ({ transcurrido, disponible }) => {
  const documento = await PDFDocument.create();
  documento.addPage([612, 792]);
  const pdf = Buffer.from(await documento.save());
  const reloj = vi.spyOn(Date, 'now').mockReturnValue(100_000);
  ejecutar.mockImplementation(async () => {
    reloj.mockReturnValue(100_000 + transcurrido);
    throw new Error('Poppler no disponible');
  });
  launch.mockRejectedValue(new Error('Chromium no disponible'));

  const resultado = rasterizarPdfParaPreview(pdf, { cantidadPaginas: 1, dpi: 144 });
  if (!disponible) {
    await expect(resultado).rejects.toMatchObject({ code: 'PDF_RASTER_BUDGET_EXCEEDED' });
    expect(launch).not.toHaveBeenCalled();
    return;
  }
  await expect(resultado).rejects.toThrow('Chromium no disponible');
  expect(launch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ timeout: disponible }));
});

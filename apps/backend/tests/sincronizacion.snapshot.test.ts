/** Contratos de la instantanea local 1:1 usando una SQLite temporal. */
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorAplicacion } from '../src/compartido/errores/errorAplicacion.js';

const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-snapshot-test-'));
const db = path.join(raiz, 'evaluapro.db');
process.env.DATABASE_URL = `file:${db.replace(/\\/g, '/')}`;
process.env.BACKEND_DATABASE_URL = process.env.DATABASE_URL;
const directorioArtefactosAnterior = process.env.EVALUAPRO_ARCHIVOS_DIR;
process.env.EVALUAPRO_ARCHIVOS_DIR = path.join(raiz, 'examenes');

const [{ prisma, conectarSqlite, desconectarSqlite }, { crearHash }, modulo] = await Promise.all([
  import('../src/infraestructura/baseDatos/sqlite.js'),
  import('../src/modulos/modulo_autenticacion/servicioHash.js'),
  import('../src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocal.js')
]);

const docenteId = 'snapshot-docente-1';
const password = 'Snapshot-Password-123!';

describe('instantanea local 1:1', () => {
  beforeAll(async () => {
    await conectarSqlite();
  });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('PRAGMA foreign_keys = OFF');
    const tablas = await prisma.$queryRawUnsafe<Array<{ name: string }>>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    for (const tabla of tablas) await prisma.$executeRawUnsafe(`DELETE FROM "${tabla.name.replace(/"/g, '""')}"`);
    await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON');
    await prisma.docente.create({ data: { id: docenteId, correo: 'snapshot@evaluapro.test', nombreCompleto: 'Docente Snapshot', hashContrasena: await crearHash(password), roles: '["docente"]', activo: true } });
    await fs.rm(path.join(raiz, 'examenes'), { recursive: true, force: true });
    await fs.mkdir(path.join(raiz, 'examenes'), { recursive: true });
  });
  afterAll(async () => {
    await desconectarSqlite();
    await fs.rm(raiz, { recursive: true, force: true });
    if (directorioArtefactosAnterior === undefined) delete process.env.EVALUAPRO_ARCHIVOS_DIR;
    else process.env.EVALUAPRO_ARCHIVOS_DIR = directorioArtefactosAnterior;
  });

  it('exporta SQLite y archivos en un unico archivo cifrado', async () => {
    await prisma.periodo.create({ data: { id: 'periodo-1', docenteId, nombre: 'Origen', nombreNormalizado: 'origen', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });
    await fs.writeFile(path.join(raiz, 'examenes', 'fixture.pdf'), Buffer.from('pdf-fixture'));
    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    expect(resultado.archivo.toString('utf8')).not.toContain('pdf-fixture');
    expect(resultado.archivo.toString('utf8')).not.toContain(password);
    expect(resultado.archivo.toString('utf8')).not.toContain('hashContrasena');
    expect(resultado.conteos).toMatchObject({ archivos: 1 });
  });

  it('exporta los artefactos junto al runtime cuando no hay override', async () => {
    const runtimeRoot = path.join(raiz, 'runtime-xadiva');
    const rutaAdjunto = path.join(runtimeRoot, 'data', 'examenes', 'runtime-only.pdf');
    const overrideAnterior = process.env.EVALUAPRO_ARCHIVOS_DIR;
    const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(runtimeRoot);
    delete process.env.EVALUAPRO_ARCHIVOS_DIR;
    let exportado: Awaited<ReturnType<typeof modulo.exportarInstantaneaLocalStreaming>> | undefined;
    try {
      await fs.mkdir(path.dirname(rutaAdjunto), { recursive: true });
      await fs.writeFile(rutaAdjunto, Buffer.from('runtime-only-fixture'));
      const { resolverDirectorioArchivosExamenes } = await import('../src/infraestructura/archivos/almacenLocal.js');
      expect(resolverDirectorioArchivosExamenes()).toBe(path.resolve(runtimeRoot, 'data', 'examenes'));
      const { exportarInstantaneaLocalStreaming } = await import('../src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.js');
      exportado = await exportarInstantaneaLocalStreaming({ docenteId, metodo: 'contrasena', credencial: password });
      expect(exportado.conteos).toMatchObject({ archivos: 1, archivosBytes: Buffer.byteLength('runtime-only-fixture') });
    } finally {
      await exportado?.limpiar();
      cwdSpy.mockRestore();
      if (overrideAnterior === undefined) delete process.env.EVALUAPRO_ARCHIVOS_DIR;
      else process.env.EVALUAPRO_ARCHIVOS_DIR = overrideAnterior;
    }
  });

  it('usa el mismo override de artefactos configurado por el almacenamiento local', async () => {
    const runtimeRoot = path.join(raiz, 'runtime-override');
    const artefactos = path.join(raiz, 'artefactos-configurados');
    const rutaAdjunto = path.join(artefactos, 'override-only.pdf');
    const overrideAnterior = process.env.EVALUAPRO_ARCHIVOS_DIR;
    const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(runtimeRoot);
    process.env.EVALUAPRO_ARCHIVOS_DIR = artefactos;
    let exportado: Awaited<ReturnType<typeof modulo.exportarInstantaneaLocalStreaming>> | undefined;
    try {
      await fs.mkdir(path.dirname(rutaAdjunto), { recursive: true });
      await fs.writeFile(rutaAdjunto, Buffer.from('configured-artifact-fixture'));
      const { exportarInstantaneaLocalStreaming } = await import('../src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.js');
      exportado = await exportarInstantaneaLocalStreaming({ docenteId, metodo: 'contrasena', credencial: password });
      expect(exportado.conteos).toMatchObject({ archivos: 1, archivosBytes: Buffer.byteLength('configured-artifact-fixture') });
    } finally {
      await exportado?.limpiar();
      cwdSpy.mockRestore();
      if (overrideAnterior === undefined) delete process.env.EVALUAPRO_ARCHIVOS_DIR;
      else process.env.EVALUAPRO_ARCHIVOS_DIR = overrideAnterior;
    }
  });

  it('acepta una SQLite valida cuando la cuenta autenticada no es la primera docente', async () => {
    await prisma.docente.delete({ where: { id: docenteId } });
    await prisma.docente.create({ data: { id: 'snapshot-primera-cuenta', correo: 'otra-cuenta@evaluapro.test', nombreCompleto: 'Otra cuenta', hashContrasena: await crearHash('Otra-Password-123!'), roles: '["docente"]', activo: true } });
    await prisma.docente.create({ data: { id: docenteId, correo: 'snapshot@evaluapro.test', nombreCompleto: 'Docente Snapshot', hashContrasena: await crearHash(password), roles: '["docente"]', activo: true } });
    await prisma.periodo.create({ data: { id: 'periodo-multiple-docentes', docenteId, nombre: 'Cuenta no primera', nombreNormalizado: 'cuenta no primera', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });

    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    await expect(modulo.importarInstantaneaLocal({ docenteId, archivo: resultado.archivo, metodo: 'contrasena', credencial: password, dryRun: true })).resolves.toMatchObject({ mensaje: 'Instantánea válida' });
  });

  it('rechaza password incorrecta sin modificar la instalacion', async () => {
    await prisma.periodo.create({ data: { id: 'periodo-2', docenteId, nombre: 'Protegido', nombreNormalizado: 'protegido', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });
    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    await expect(modulo.importarInstantaneaLocal({ docenteId, archivo: resultado.archivo, metodo: 'contrasena', credencial: 'incorrecta', dryRun: true })).rejects.toMatchObject({ codigo: 'SYNC_CREDENCIAL_INVALIDA' });
    expect(await prisma.periodo.count({ where: { docenteId } })).toBe(1);
  });

  it('rechaza una instantánea alterada sin modificar la instalación', async () => {
    await prisma.periodo.create({ data: { id: 'periodo-alterado', docenteId, nombre: 'Protegido', nombreNormalizado: 'protegido', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });
    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    const sobre = JSON.parse(resultado.archivo.toString('utf8')) as { payload: { ciphertext: string } };
    const bytes = Buffer.from(sobre.payload.ciphertext, 'base64');
    bytes[0] ^= 0x01;
    sobre.payload.ciphertext = bytes.toString('base64');
    const alterada = Buffer.from(JSON.stringify(sobre), 'utf8');

    await expect(modulo.importarInstantaneaLocal({ docenteId, archivo: alterada, metodo: 'contrasena', credencial: password, dryRun: true })).rejects.toMatchObject({ codigo: 'SYNC_INSTANTANEA_INVALIDA' });
    expect(await prisma.periodo.findUnique({ where: { id: 'periodo-alterado' } })).toBeTruthy();
  });

  it('rechaza Google sin credencial y no permite un desbloqueo implícito', async () => {
    await prisma.docente.update({ where: { id: docenteId }, data: { googleSub: 'google-snapshot-sub' } });
    await expect(modulo.exportarInstantaneaLocal({ docenteId, metodo: 'google' })).rejects.toMatchObject({ codigo: 'SYNC_CREDENCIAL_INVALIDA' });
  });

  it('valida e importa reemplazando la base y conservando respaldo', async () => {
    await prisma.periodo.create({ data: { id: 'periodo-origen', docenteId, nombre: 'Origen', nombreNormalizado: 'origen', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });
    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    await prisma.periodo.create({ data: { id: 'periodo-extra', docenteId, nombre: 'Extra', nombreNormalizado: 'extra', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["B"]' } });
    const validacion = await modulo.importarInstantaneaLocal({ docenteId, archivo: resultado.archivo, metodo: 'contrasena', credencial: password, dryRun: true });
    expect(validacion.mensaje).toBe('Instantánea válida');
    expect(await prisma.periodo.count({ where: { docenteId } })).toBe(2);
    const aplicado = await modulo.importarInstantaneaLocal({ docenteId, archivo: resultado.archivo, metodo: 'contrasena', credencial: password, dryRun: false });
    expect(aplicado.requiereReinicioSesion).toBe(true);
    expect(await prisma.periodo.findUnique({ where: { id: 'periodo-origen' } })).toBeTruthy();
    expect(await prisma.periodo.findUnique({ where: { id: 'periodo-extra' } })).toBeNull();
    expect(aplicado.respaldo).toBeTruthy();
  });

  it('restaura v2 en copia aislada con relaciones y adjuntos, y conserva el estado previo ante corrupción', async () => {
    const { exportarInstantaneaLocalStreaming, importarInstantaneaLocalDesdeArchivo } = await import('../src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.js');
    const rutaAdjunto = path.join(raiz, 'examenes', 'qa', 'evidencia.pdf');
    await prisma.periodo.create({ data: { id: 'periodo-v2-qa', docenteId, nombre: 'Materia QA', nombreNormalizado: 'materia qa', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["QA"]', activo: true } });
    await prisma.alumno.create({ data: { id: 'alumno-v2-qa', periodoId: 'periodo-v2-qa', matricula: 'QA-001', nombreCompleto: 'Alumno Ficticio QA', correo: 'alumno-qa@evaluapro.test', grupo: 'QA' } });
    await fs.mkdir(path.dirname(rutaAdjunto), { recursive: true });
    await fs.writeFile(rutaAdjunto, Buffer.from('adjunto-ficticio-v2'));

    const exportado = await exportarInstantaneaLocalStreaming({ docenteId, metodo: 'contrasena', credencial: password });
    const estadoPrevio = await prisma.periodo.create({ data: { id: 'periodo-previo-qa', docenteId, nombre: 'Dato previo QA', nombreNormalizado: 'dato previo qa', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["B"]', activo: true } });
    const rutaAlterada = path.join(raiz, 'alterada.ep-snapshot');

    try {
      const bytesAlterados = await fs.readFile(exportado.rutaArchivo);
      bytesAlterados[bytesAlterados.length - 1] ^= 0x01;
      await fs.writeFile(rutaAlterada, bytesAlterados);
      await expect(importarInstantaneaLocalDesdeArchivo({ docenteId, rutaArchivo: rutaAlterada, metodo: 'contrasena', credencial: password, dryRun: false })).rejects.toMatchObject({ codigo: 'SYNC_INSTANTANEA_INVALIDA' });
      expect(await prisma.periodo.findUnique({ where: { id: estadoPrevio.id } })).toBeTruthy();

      const aplicado = await importarInstantaneaLocalDesdeArchivo({ docenteId, rutaArchivo: exportado.rutaArchivo, metodo: 'contrasena', credencial: password, dryRun: false });
      expect(aplicado.requiereReinicioSesion).toBe(true);
      expect(await prisma.periodo.findUnique({ where: { id: 'periodo-v2-qa' }, include: { alumnos: true } })).toMatchObject({ activo: true, alumnos: [{ id: 'alumno-v2-qa', periodoId: 'periodo-v2-qa', matricula: 'QA-001' }] });
      expect(await prisma.periodo.findUnique({ where: { id: estadoPrevio.id } })).toBeNull();
      expect(await fs.readFile(path.join(raiz, 'examenes', 'qa', 'evidencia.pdf'), 'utf8')).toBe('adjunto-ficticio-v2');
      expect(await prisma.$queryRawUnsafe<Array<{ table: string; rowid: number; parent: string; fkid: number }>>('PRAGMA foreign_key_check')).toEqual([]);
      await expect(fs.access(path.join(aplicado.respaldo, 'evaluapro.db'))).resolves.toBeUndefined();
      await expect(fs.readFile(path.join(aplicado.respaldo, 'examenes', 'qa', 'evidencia.pdf'), 'utf8')).resolves.toBe('adjunto-ficticio-v2');
    } finally {
      await exportado.limpiar();
      await fs.rm(rutaAlterada, { force: true });
    }
  });

  it.skipIf(process.env.EVALUAPRO_BACKUP_STREAMING_LARGE !== '1')('exporta y valida un artefacto mayor de 65 MiB por streaming', async () => {
    const { exportarInstantaneaLocalStreaming, importarInstantaneaLocalDesdeArchivo } = await import('../src/modulos/modulo_sincronizacion_nube/domain/instantaneaLocalStreaming.js');
    const tamanoEsperado = 66 * 1024 * 1024;
    const rutaAdjunto = path.join(raiz, 'examenes', 'qa', 'artefacto-grande.bin');
    await fs.mkdir(path.dirname(rutaAdjunto), { recursive: true });
    const salida = createWriteStream(rutaAdjunto, { flags: 'wx' });
    for (let escritos = 0; escritos < tamanoEsperado; escritos += 1024 * 1024) {
      if (!salida.write(randomBytes(1024 * 1024))) await once(salida, 'drain');
    }
    const finalizado = once(salida, 'finish');
    salida.end();
    await finalizado;

    const exportado = await exportarInstantaneaLocalStreaming({ docenteId, metodo: 'contrasena', credencial: password });
    try {
      expect(exportado.conteos.archivosBytes).toBe(tamanoEsperado);
      expect(exportado.tamanoArchivo).toBeGreaterThan(65 * 1024 * 1024);
      await expect(importarInstantaneaLocalDesdeArchivo({ docenteId, rutaArchivo: exportado.rutaArchivo, metodo: 'contrasena', credencial: password, dryRun: true })).resolves.toMatchObject({ mensaje: 'Instantánea válida', conteos: { archivosBytes: tamanoEsperado } });
    } finally {
      await exportado.limpiar();
    }
  });

  it('no reemplaza la SQLite si el lease se pierde antes del intercambio', async () => {
    await prisma.periodo.create({ data: { id: 'periodo-guard-origen', docenteId, nombre: 'Origen guardado', nombreNormalizado: 'origen guardado', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });
    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    await prisma.periodo.create({ data: { id: 'periodo-guard-extra', docenteId, nombre: 'Dato local', nombreNormalizado: 'dato local', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["B"]' } });

    const directorioTemporal = await fs.mkdtemp(path.join(raiz, 'lease-perdido-'));
    await expect(modulo.importarInstantaneaLocal({
      docenteId,
      archivo: resultado.archivo,
      metodo: 'contrasena',
      credencial: password,
      dryRun: false,
      opcionesInternas: { directorioTemporal },
      verificarAntesDeReemplazar: async () => {
        throw new ErrorAplicacion('SYNC_LEASE_REQUERIDO', 'El lease expiró antes del intercambio', 423);
      }
    })).rejects.toMatchObject({ codigo: 'SYNC_LEASE_REQUERIDO', estadoHttp: 423 });
    expect(await prisma.periodo.findUnique({ where: { id: 'periodo-guard-extra' } })).toBeTruthy();
    expect(await prisma.periodo.findUnique({ where: { id: 'periodo-guard-origen' } })).toBeTruthy();
    expect(await fs.readdir(directorioTemporal)).toEqual([]);
  });

  it('limpia solo su temporal si otra importacion concurrente sigue activa', async () => {
    await prisma.periodo.create({ data: { id: 'periodo-concurrente-origen', docenteId, nombre: 'Origen', nombreNormalizado: 'origen', fechaInicio: new Date('2026-01-01T00:00:00.000Z'), fechaFin: new Date('2026-06-30T00:00:00.000Z'), grupos: '["A"]' } });
    const resultado = await modulo.exportarInstantaneaLocal({ docenteId, metodo: 'contrasena', credencial: password });
    const directorioPrimera = await fs.mkdtemp(path.join(raiz, 'lease-primero-'));
    const directorioSegunda = await fs.mkdtemp(path.join(raiz, 'lease-segundo-'));

    let indicarPreparacionSegunda!: () => void;
    const segundaPreparada = new Promise<void>((resolve) => { indicarPreparacionSegunda = resolve; });
    let liberarSegunda!: () => void;
    const bloqueoSegunda = new Promise<void>((resolve) => { liberarSegunda = resolve; });
    const importacionSegunda = modulo.importarInstantaneaLocal({
      docenteId,
      archivo: resultado.archivo,
      metodo: 'contrasena',
      credencial: password,
      dryRun: false,
      opcionesInternas: { directorioTemporal: directorioSegunda },
      verificarAntesDeReemplazar: async () => {
        indicarPreparacionSegunda();
        await bloqueoSegunda;
        throw new ErrorAplicacion('SYNC_LEASE_REQUERIDO', 'El lease expiró antes del intercambio', 423);
      }
    });
    const rechazoSegunda = expect(importacionSegunda).rejects.toMatchObject({ codigo: 'SYNC_LEASE_REQUERIDO', estadoHttp: 423 });
    await segundaPreparada;

    await expect(modulo.importarInstantaneaLocal({
      docenteId,
      archivo: resultado.archivo,
      metodo: 'contrasena',
      credencial: password,
      dryRun: false,
      opcionesInternas: { directorioTemporal: directorioPrimera },
      verificarAntesDeReemplazar: async () => {
        throw new ErrorAplicacion('SYNC_LEASE_REQUERIDO', 'El lease expiró antes del intercambio', 423);
      }
    })).rejects.toMatchObject({ codigo: 'SYNC_LEASE_REQUERIDO', estadoHttp: 423 });

    expect(await fs.readdir(directorioPrimera)).toEqual([]);
    const temporalSegunda = (await fs.readdir(directorioSegunda)).find((nombre) => nombre.startsWith('evaluapro-local-snapshot-'));
    expect(temporalSegunda).toBeTruthy();
    await expect(fs.access(path.join(directorioSegunda, temporalSegunda!, 'evaluapro.db'))).resolves.toBeUndefined();

    liberarSegunda();
    await rechazoSegunda;
    expect(await fs.readdir(directorioSegunda)).toEqual([]);
    expect(await prisma.periodo.findUnique({ where: { id: 'periodo-concurrente-origen' } })).toBeTruthy();
  });
});

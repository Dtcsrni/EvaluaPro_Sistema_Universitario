import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  conectarPersistenciaTrasPreflightQa,
  ejecutarMantenimientoInicio,
  iniciarSchedulersInicio
} from '../src/arranqueMantenimiento.js';

const temporales: string[] = [];

afterEach(() => {
  for (const directory of temporales.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

function crearEntornoQa() {
  const localAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-qa-startup-'));
  temporales.push(localAppData);
  const qaRoot = path.join(localAppData, 'XadivaQA');
  const restoreRoot = path.join(qaRoot, 'restore');
  const dataRoot = path.join(restoreRoot, 'data');
  const artifactsRoot = path.join(restoreRoot, 'artifacts');
  fs.mkdirSync(dataRoot, { recursive: true });
  fs.mkdirSync(artifactsRoot, { recursive: true });
  const databasePath = path.join(dataRoot, 'restored.db');
  fs.writeFileSync(databasePath, 'fixture');
  const databaseUrl = pathToFileURL(databasePath).href;
  return {
    NODE_ENV: 'test',
    EVALUAPRO_FLAVOR: 'docente-local-test',
    EVALUAPRO_QA_DISABLE_STARTUP_TASKS: '1',
    LOCALAPPDATA: localAppData,
    EVALUAPRO_QA_RESTORE_ROOT: restoreRoot,
    EVALUAPRO_ARCHIVOS_DIR: artifactsRoot,
    PUERTO_API: '4100',
    DATABASE_URL: databaseUrl,
    BACKEND_DATABASE_URL: databaseUrl
  };
}

function crearAcciones() {
  return {
    recuperarJobsClassroom: vi.fn().mockResolvedValue(3),
    recuperarIngestasOmr: vi.fn().mockResolvedValue(2),
    seedAdminDocente: vi.fn().mockResolvedValue(undefined),
    iniciarSchedulerCobranza: vi.fn(),
    iniciarSchedulerRetencion: vi.fn()
  };
}

describe('mantenimiento del arranque docente', () => {
  it('omite recuperaciones, seed y schedulers solo en el perfil QA explícito', async () => {
    const env = crearEntornoQa();
    const acciones = crearAcciones();

    const resultado = await ejecutarMantenimientoInicio(env, acciones);
    const schedulersIniciados = iniciarSchedulersInicio(env, acciones);

    expect(resultado).toEqual({ omitidoPorQa: true, jobsClassroom: 0, ingestasOmr: 0 });
    expect(schedulersIniciados).toBe(false);
    expect(acciones.recuperarJobsClassroom).not.toHaveBeenCalled();
    expect(acciones.recuperarIngestasOmr).not.toHaveBeenCalled();
    expect(acciones.seedAdminDocente).not.toHaveBeenCalled();
    expect(acciones.iniciarSchedulerCobranza).not.toHaveBeenCalled();
    expect(acciones.iniciarSchedulerRetencion).not.toHaveBeenCalled();
  });

  it('acepta una copia restaurada aislada bajo ProgramData sin duplicar sus archivos', async () => {
    const localAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-qa-local-'));
    const programData = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-qa-programdata-'));
    temporales.push(localAppData, programData);
    const restoreRoot = path.join(programData, 'EvaluaPro', 'qa', 'restore');
    const artifactsRoot = path.join(restoreRoot, 'artifacts');
    const dataRoot = path.join(restoreRoot, 'data');
    fs.mkdirSync(artifactsRoot, { recursive: true });
    fs.mkdirSync(dataRoot, { recursive: true });
    const databaseUrl = pathToFileURL(path.join(dataRoot, 'restored.db')).href;
    fs.writeFileSync(path.join(dataRoot, 'restored.db'), 'fixture');
    const env = {
      NODE_ENV: 'test',
      EVALUAPRO_FLAVOR: 'docente-local-test',
      EVALUAPRO_QA_DISABLE_STARTUP_TASKS: '1',
      LOCALAPPDATA: localAppData,
      PROGRAMDATA: programData,
      EVALUAPRO_QA_RESTORE_ROOT: restoreRoot,
      EVALUAPRO_ARCHIVOS_DIR: artifactsRoot,
      PUERTO_API: '4101',
      DATABASE_URL: databaseUrl,
      BACKEND_DATABASE_URL: databaseUrl
    };
    const acciones = crearAcciones();

    const resultado = await ejecutarMantenimientoInicio(env, acciones);

    expect(resultado.omitidoPorQa).toBe(true);
    expect(acciones.recuperarJobsClassroom).not.toHaveBeenCalled();
  });

  it('no permite que el flag suprima tareas del flavor productivo', async () => {
    const env = {
      NODE_ENV: 'production',
      EVALUAPRO_FLAVOR: 'docente-local',
      EVALUAPRO_QA_DISABLE_STARTUP_TASKS: '1'
    };
    const acciones = crearAcciones();

    const resultado = await ejecutarMantenimientoInicio(env, acciones);
    const schedulersIniciados = iniciarSchedulersInicio(env, acciones);

    expect(resultado).toEqual({ omitidoPorQa: false, jobsClassroom: 3, ingestasOmr: 2 });
    expect(schedulersIniciados).toBe(true);
    expect(acciones.recuperarJobsClassroom).toHaveBeenCalledOnce();
    expect(acciones.recuperarIngestasOmr).toHaveBeenCalledOnce();
    expect(acciones.seedAdminDocente).toHaveBeenCalledOnce();
    expect(acciones.iniciarSchedulerCobranza).toHaveBeenCalledOnce();
    expect(acciones.iniciarSchedulerRetencion).toHaveBeenCalledOnce();
  });

  it('rechaza la activación QA si la SQLite apunta fuera de LOCALAPPDATA/XadivaQA', async () => {
    const env = crearEntornoQa();
    const localDatabase = path.join(os.tmpdir(), 'evaluapro-outside-qa.db');
    fs.writeFileSync(localDatabase, 'fixture');
    temporales.push(localDatabase);
    env.DATABASE_URL = pathToFileURL(localDatabase).href;

    await expect(ejecutarMantenimientoInicio(env, crearAcciones())).rejects.toThrow(/copia aislada/);
  });

  it('rechaza XadivaQA si la raíz es un junction redirigido', async () => {
    const env = crearEntornoQa();
    const qaRoot = path.join(env.LOCALAPPDATA, 'XadivaQA');
    const destinoJunction = path.join(env.LOCALAPPDATA, 'qa-target');
    fs.renameSync(qaRoot, destinoJunction);
    fs.symlinkSync(destinoJunction, qaRoot, 'junction');
    env.PROGRAMDATA = path.join(env.LOCALAPPDATA, 'programdata-sin-qa');

    await expect(ejecutarMantenimientoInicio(env, crearAcciones())).rejects.toThrow(/raíz QA|enlace|junction|copia aislada/i);
  });

  it('rechaza una raíz ProgramData redirigida desde una carpeta superior', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-qa-parent-junction-'));
    temporales.push(tempRoot);
    const localAppData = path.join(tempRoot, 'local');
    const programData = path.join(tempRoot, 'programdata');
    const destinoRedirigido = path.join(tempRoot, 'redirected');
    const carpetaSuperior = path.join(programData, 'EvaluaPro');
    const restoreRoot = path.join(carpetaSuperior, 'qa', 'restore');
    const artifactsRoot = path.join(restoreRoot, 'artifacts');
    fs.mkdirSync(localAppData, { recursive: true });
    fs.mkdirSync(destinoRedirigido, { recursive: true });
    fs.mkdirSync(path.join(destinoRedirigido, 'qa', 'restore', 'artifacts'), { recursive: true });
    fs.mkdirSync(path.join(destinoRedirigido, 'qa', 'restore', 'data'), { recursive: true });
    fs.mkdirSync(programData, { recursive: true });
    fs.symlinkSync(destinoRedirigido, carpetaSuperior, 'junction');
    const databasePath = path.join(destinoRedirigido, 'qa', 'restore', 'data', 'restored.db');
    fs.writeFileSync(databasePath, 'fixture');
    const databaseUrl = pathToFileURL(databasePath).href;
    const env = {
      NODE_ENV: 'test',
      EVALUAPRO_FLAVOR: 'docente-local-test',
      EVALUAPRO_QA_DISABLE_STARTUP_TASKS: '1',
      LOCALAPPDATA: localAppData,
      PROGRAMDATA: programData,
      EVALUAPRO_QA_RESTORE_ROOT: restoreRoot,
      EVALUAPRO_ARCHIVOS_DIR: artifactsRoot,
      PUERTO_API: '4102',
      DATABASE_URL: databaseUrl,
      BACKEND_DATABASE_URL: databaseUrl
    };

    await expect(ejecutarMantenimientoInicio(env, crearAcciones())).rejects.toThrow(/raíz QA|enlace|junction|copia aislada/i);
  });

  it('valida el destino restaurado antes de conectar SQLite y ejecutar migraciones', async () => {
    const env = crearEntornoQa();
    const artifactsFueraDeQa = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-artifacts-outside-qa-'));
    temporales.push(artifactsFueraDeQa);
    env.EVALUAPRO_ARCHIVOS_DIR = artifactsFueraDeQa;
    const conectar = vi.fn().mockResolvedValue(undefined);

    await expect(conectarPersistenciaTrasPreflightQa(env, conectar)).rejects.toThrow(/copia aislada/);
    expect(conectar).not.toHaveBeenCalled();
  });

  it('conecta SQLite después de validar una copia QA restaurada', async () => {
    const env = crearEntornoQa();
    const conectar = vi.fn().mockResolvedValue(undefined);

    await conectarPersistenciaTrasPreflightQa(env, conectar);

    expect(conectar).toHaveBeenCalledOnce();
  });

  it('conserva la conexión normal si el perfil QA no está activado', async () => {
    const conectar = vi.fn().mockResolvedValue(undefined);

    await conectarPersistenciaTrasPreflightQa({ NODE_ENV: 'test', EVALUAPRO_FLAVOR: 'docente-local-test' }, conectar);

    expect(conectar).toHaveBeenCalledOnce();
  });

  it.each(['4000', '4173', '4519', '4520'])('rechaza el puerto activo o reservado %s en modo QA', async (port) => {
    const env = crearEntornoQa();
    env.PUERTO_API = port;

    await expect(ejecutarMantenimientoInicio(env, crearAcciones())).rejects.toThrow(/puerto.*QA|QA.*puerto/i);
  });

  it('exige un puerto QA explícito fuera de los puertos del runtime local', async () => {
    const env = crearEntornoQa();
    delete env.PUERTO_API;

    await expect(ejecutarMantenimientoInicio(env, crearAcciones())).rejects.toThrow(/puerto.*QA|QA.*puerto/i);
  });

  it('mantiene el arranque habitual de tests si no se activa el opt-in QA', async () => {
    const env = { NODE_ENV: 'test', EVALUAPRO_FLAVOR: 'docente-local-test' };
    const acciones = crearAcciones();

    const resultado = await ejecutarMantenimientoInicio(env, acciones);
    const schedulersIniciados = iniciarSchedulersInicio(env, acciones);

    expect(resultado.omitidoPorQa).toBe(false);
    expect(schedulersIniciados).toBe(true);
    expect(acciones.recuperarJobsClassroom).toHaveBeenCalledOnce();
    expect(acciones.recuperarIngestasOmr).toHaveBeenCalledOnce();
    expect(acciones.seedAdminDocente).toHaveBeenCalledOnce();
  });
});

import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { NextFunction, Response } from 'express';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import {
  recibirInstantaneaLocal,
  type SolicitudConInstantaneaLocal
} from '../src/modulos/modulo_sincronizacion_nube/middlewareInstantaneaLocal.js';

const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'evaluapro-upload-middleware-test-'));
const tipoContenido = 'application/vnd.evaluapro.snapshot';

function codificarCabecera() {
  const cabecera = Buffer.from(JSON.stringify({ metodo: 'contrasena', credencial: 'test-secret', dryRun: true }));
  const longitud = Buffer.alloc(4);
  longitud.writeUInt32BE(cabecera.length);
  return Buffer.concat([longitud, cabecera]);
}

function crearSolicitud(partes: Buffer[], error?: Error) {
  const fuente = (async function* () {
    for (const parte of partes) yield parte;
    if (error) throw error;
  })();
  const request = Readable.from(fuente) as unknown as SolicitudConInstantaneaLocal;
  Object.assign(request, { is: (tipo: string) => tipo === tipoContenido });
  return request;
}

function crearRespuesta() {
  return new EventEmitter() as Response & EventEmitter;
}

async function esperarResultado(request: SolicitudConInstantaneaLocal, response: Response & EventEmitter) {
  return new Promise<unknown>((resolve) => {
    recibirInstantaneaLocal(request, response, ((error?: unknown) => resolve(error)) as NextFunction);
  });
}

afterEach(() => vi.restoreAllMocks());
afterAll(async () => fs.rm(raiz, { recursive: true, force: true }));

describe('recibirInstantaneaLocal', () => {
  it('escribe el cuerpo por chunks y elimina el temporal al finalizar la respuesta', async () => {
    const temporal = path.join(raiz, 'upload-finish');
    await fs.mkdir(temporal, { recursive: true });
    vi.spyOn(fs, 'mkdtemp').mockResolvedValue(temporal);
    const solicitud = crearSolicitud([codificarCabecera(), Buffer.from('snapshot-'), Buffer.from('fixture')]);
    const respuesta = crearRespuesta();

    await expect(esperarResultado(solicitud, respuesta)).resolves.toBeUndefined();
    const rutaArchivo = solicitud.instantaneaLocal?.rutaArchivo;
    expect(rutaArchivo).toBe(path.join(temporal, 'importacion.ep-snapshot'));
    await expect(fs.readFile(rutaArchivo!, 'utf8')).resolves.toBe('snapshot-fixture');

    const rmOriginal = fs.rm.bind(fs);
    const limpiado = new Promise<void>((resolve) => {
      vi.spyOn(fs, 'rm').mockImplementation(async (target, options) => {
        await rmOriginal(target, options);
        if (String(target) === temporal) resolve();
      });
    });
    respuesta.emit('finish');
    await limpiado;
    await expect(fs.access(temporal)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('limpia el temporal cuando se interrumpe la carga antes de completar el cuerpo', async () => {
    const temporal = path.join(raiz, 'upload-aborted');
    await fs.mkdir(temporal, { recursive: true });
    vi.spyOn(fs, 'mkdtemp').mockResolvedValue(temporal);
    const solicitud = crearSolicitud([codificarCabecera(), Buffer.from('partial-body')], new Error('upload interrupted'));
    const respuesta = crearRespuesta();

    const error = await esperarResultado(solicitud, respuesta);
    expect(error).toMatchObject({ message: 'upload interrupted' });
    await expect(fs.access(temporal)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(solicitud.instantaneaLocal).toBeUndefined();
  });

  it('limpia el temporal cuando la respuesta se cierra antes de finalizar', async () => {
    const temporal = path.join(raiz, 'upload-close');
    await fs.mkdir(temporal, { recursive: true });
    vi.spyOn(fs, 'mkdtemp').mockResolvedValue(temporal);
    const solicitud = crearSolicitud([codificarCabecera(), Buffer.from('snapshot')]);
    const respuesta = crearRespuesta();

    await expect(esperarResultado(solicitud, respuesta)).resolves.toBeUndefined();
    const rmOriginal = fs.rm.bind(fs);
    const limpiado = new Promise<void>((resolve) => {
      vi.spyOn(fs, 'rm').mockImplementation(async (target, options) => {
        await rmOriginal(target, options);
        if (String(target) === temporal) resolve();
      });
    });
    respuesta.emit('close');
    await limpiado;
    await expect(fs.access(temporal)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

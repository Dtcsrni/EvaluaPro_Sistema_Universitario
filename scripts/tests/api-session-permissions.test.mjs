import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolverPermisosSesion } from '../api/sesion-local-permissions.mjs';
import { asegurarSesionApiLocal } from '../api/sesion-local-auth.mjs';
import { EvaluaproApiError } from '../api/evaluapro-client.mjs';

test('la autorización OMR pide solo scopes usados por el flujo de calificación', () => {
  assert.deepEqual(resolverPermisosSesion(['--purpose=omr-grading']), [
    'omr:analizar', 'banco:leer', 'calificaciones:calificar'
  ]);
});

test('la sesión conserva el conjunto de solo lectura si no se indica propósito', () => {
  assert.deepEqual(resolverPermisosSesion([]), [
    'periodos:leer', 'temarios:leer', 'banco:leer', 'plantillas:leer', 'examenes:leer'
  ]);
});

test('status sin propósito conserva la consulta de autenticación sin exigir scopes', () => {
  assert.deepEqual(resolverPermisosSesion([], { defaultPermissions: false }), []);
});

test('authorize sin perfil deja que la API solicite el catálogo delegable completo', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cli = fs.readFileSync(path.join(root, 'api', 'sesion-local.mjs'), 'utf8');
  assert.match(cli, /resolverPermisosSesion\(argumentos, \{ defaultPermissions: false \}\)/);
  assert.match(cli, /if \(permisos\.length\)[\s\S]*?opciones\.permisos = permisos/);
});

test('los scopes personalizados se limpian y deduplican', () => {
  assert.deepEqual(resolverPermisosSesion(['--permissions=omr:analizar, omr:analizar,calificaciones:calificar']), [
    'omr:analizar', 'calificaciones:calificar'
  ]);
});

test('rechaza propósitos desconocidos y opciones de permisos simultáneas', () => {
  assert.throws(() => resolverPermisosSesion(['--purpose=admin']), /purpose debe ser omr-grading/);
  assert.throws(() => resolverPermisosSesion(['--purpose=omr-grading', '--permissions=omr:analizar']), /no ambos/);
});

test('status comprueba permisos requeridos y falla cerrado ante scopes ausentes', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cli = fs.readFileSync(path.join(root, 'api', 'sesion-local.mjs'), 'utf8');
  assert.match(cli, /const requiredPermissions = resolverPermisosSesion\(argumentos, \{ defaultPermissions: false \}\);/);
  assert.match(cli, /api\.preflight\(\{ requiredPermissions \}\)/);
  assert.match(cli, /estado\.permissionCheck\.state !== 'satisfied'\) process\.exitCode = 3/);
  assert.match(cli, /asegurarSesionApiLocal\(api, opciones\)/);
});

test('authorize reutiliza la credencial existente cuando ya cubre los scopes', async () => {
  const llamadas = [];
  const api = {
    async recuperarSesionApi() { llamadas.push('recuperar'); return true; },
    async preflight(opciones) {
      llamadas.push(['preflight', opciones]);
      return { authenticated: true, permissions: ['omr:analizar'], permissionCheck: { state: 'satisfied' } };
    },
    async solicitarAutorizacionApi() { llamadas.push('autorizar'); throw new Error('No debe pedir consentimiento.'); }
  };

  const resultado = await asegurarSesionApiLocal(api, { permisos: ['omr:analizar'] });

  assert.deepEqual(resultado, { reutilizada: true, permisos: ['omr:analizar'] });
  assert.deepEqual(llamadas, ['recuperar', ['preflight', { requiredPermissions: ['omr:analizar'] }]]);
});

test('authorize solicita consentimiento solo cuando una credencial vigente no tiene los scopes pedidos', async () => {
  const llamadas = [];
  const api = {
    async recuperarSesionApi() { return true; },
    async preflight() { return { authenticated: true, permissions: ['omr:analizar'], permissionCheck: { state: 'missing' } }; },
    async solicitarAutorizacionApi(opciones) {
      llamadas.push(opciones);
      return { esperarAprobacion: async () => ({ credencialId: 'cred-nueva' }) };
    }
  };

  const resultado = await asegurarSesionApiLocal(api, { permisos: ['omr:analizar', 'calificaciones:calificar'] });

  assert.deepEqual(resultado, { reutilizada: false, credencialId: 'cred-nueva' });
  assert.equal(llamadas.length, 1);
  assert.deepEqual(llamadas[0].permisos, ['omr:analizar', 'calificaciones:calificar']);
});

test('authorize no crea otra credencial si la API no puede confirmar la sesión por un error de red', async () => {
  let solicitudes = 0;
  const api = {
    async recuperarSesionApi() { throw new Error('red no disponible'); },
    async solicitarAutorizacionApi() { solicitudes += 1; }
  };

  await assert.rejects(asegurarSesionApiLocal(api, { permisos: ['omr:analizar'] }), /red no disponible/);
  assert.equal(solicitudes, 0);
});

test('authorize inicia consentimiento cuando no hay credencial local', async () => {
  const llamadas = [];
  const api = {
    async recuperarSesionApi() { return false; },
    async preflight() { llamadas.push('preflight'); },
    async solicitarAutorizacionApi() {
      llamadas.push('consentimiento');
      return { esperarAprobacion: async () => ({ credencialId: 'cred-inicial' }) };
    }
  };

  const resultado = await asegurarSesionApiLocal(api, { permisos: ['classroom:pull'] });

  assert.deepEqual(resultado, { reutilizada: false, credencialId: 'cred-inicial' });
  assert.deepEqual(llamadas, ['consentimiento']);
});

test('authorize usa el catálogo vigente si no se define un conjunto de scopes', async () => {
  const permisos = ['classroom:conectar', 'classroom:pull', 'examenes:leer'];
  let solicitado;
  const api = {
    async recuperarSesionApi() { return false; },
    async listarPermisosApiDelegables() { return permisos; },
    async solicitarAutorizacionApi(input) {
      solicitado = input.permisos;
      return { esperarAprobacion: async () => ({ credencialId: 'cred-catalogo' }) };
    }
  };

  const resultado = await asegurarSesionApiLocal(api);

  assert.deepEqual(solicitado, permisos);
  assert.deepEqual(resultado, { reutilizada: false, credencialId: 'cred-catalogo' });
});

test('authorize puede pedir consentimiento tras detectar credencial revocada o expirada (401/403)', async () => {
  for (const status of [401, 403]) {
    const llamadas = [];
    const api = {
      async recuperarSesionApi() { throw new EvaluaproApiError('credencial inválida', { status }); },
      async preflight() { llamadas.push('preflight'); },
      async solicitarAutorizacionApi() {
        llamadas.push('consentimiento');
        return { esperarAprobacion: async () => ({ credencialId: `cred-reemitida-${status}` }) };
      }
    };

    const resultado = await asegurarSesionApiLocal(api, { permisos: ['classroom:pull'] });

    assert.deepEqual(resultado, { reutilizada: false, credencialId: `cred-reemitida-${status}` });
    assert.deepEqual(llamadas, ['consentimiento']);
  }
});

test('authorize falla cerrado cuando el preflight de la credencial actual no está disponible', async () => {
  let solicitudes = 0;
  const api = {
    async recuperarSesionApi() { return true; },
    async preflight() { throw new Error('preflight sin respuesta'); },
    async solicitarAutorizacionApi() { solicitudes += 1; }
  };

  await assert.rejects(asegurarSesionApiLocal(api, { permisos: ['classroom:pull'] }), /preflight sin respuesta/);
  assert.equal(solicitudes, 0);
});

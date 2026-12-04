import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import test from 'node:test';
import { createNativeProcessLog } from '../native-process-log.mjs';

test('el log nativo rota al superar el límite y conserva solo dos respaldos', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  const writer = createNativeProcessLog(file, { maxBytes: 5, keepFiles: 2 });

  await writer.write('1234');
  await writer.write('5678');
  await writer.write('abcd');
  await writer.write('efgh');
  await writer.write('WXYZ');
  await writer.close();

  assert.equal(fs.readFileSync(file, 'utf8'), 'WXYZ');
  assert.equal(fs.readFileSync(`${file}.1`, 'utf8'), 'efgh');
  assert.equal(fs.readFileSync(`${file}.2`, 'utf8'), 'abcd');
  assert.equal(fs.existsSync(`${file}.3`), false);
});

test('un bloque grande se divide entre archivos sin rebasar el límite', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-large-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  const writer = createNativeProcessLog(file, { maxBytes: 5, keepFiles: 2 });

  await writer.write('abc\ndefgh');
  await writer.close();

  assert.equal(fs.readFileSync(`${file}.1`, 'utf8'), 'abc\n');
  assert.equal(fs.readFileSync(file, 'utf8'), 'defgh');
  assert.ok(fs.statSync(`${file}.1`).size <= 5);
  assert.ok(fs.statSync(file).size <= 5);
});

test('el corte de archivos conserva caracteres UTF-8 completos cuando hay margen', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-utf8-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  const writer = createNativeProcessLog(file, { maxBytes: 2, keepFiles: 2 });

  await writer.write('aé');
  await writer.close();

  assert.equal(fs.readFileSync(`${file}.1`, 'utf8'), 'a');
  assert.equal(fs.readFileSync(file, 'utf8'), 'é');
  assert.ok(fs.statSync(`${file}.1`).size <= 2);
  assert.ok(fs.statSync(file).size <= 2);
});

test('recorta logs heredados sobredimensionados antes de conservar las rotaciones', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-legacy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  fs.writeFileSync(file, 'ABCDEFGHIJ');
  fs.writeFileSync(`${file}.1`, 'klmnopqrst');
  fs.writeFileSync(`${file}.2`, 'uvwxyz0123');
  const writer = createNativeProcessLog(file, { maxBytes: 5, keepFiles: 2 });

  await writer.close();

  assert.equal(fs.readFileSync(`${file}.1`, 'utf8'), 'FGHIJ');
  assert.equal(fs.readFileSync(`${file}.2`, 'utf8'), 'pqrst');
  for (const target of [file, `${file}.1`, `${file}.2`]) {
    assert.ok(fs.statSync(target).size <= 5);
  }
});

test('ENOSPC al recortar un log heredado conserva el original y no deja temporales', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-trim-enospc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  fs.writeFileSync(file, 'ABCDEFGHIJ');
  const errors = [];
  const fileSystem = new Proxy(fs, {
    get(target, property) {
      if (property === 'writeSync') {
        return () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); };
      }
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  const writer = createNativeProcessLog(file, {
    maxBytes: 5,
    fileSystem,
    onError: (error) => errors.push(error)
  });

  await writer.close();

  assert.equal(fs.readFileSync(file, 'utf8'), 'ABCDEFGHIJ');
  assert.deepEqual(errors, [{ code: 'ENOSPC' }]);
  assert.equal(writer.enabled, false);
  assert.deepEqual(fs.readdirSync(dir), ['api.log']);
});

test('ENOSPC desactiva la persistencia de log sin volver a escribir ni arrojar error', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-enospc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  const errors = [];
  let writes = 0;
  const writer = createNativeProcessLog(file, {
    createWriteStream() {
      return new Writable({
        write(_chunk, _encoding, callback) {
          writes += 1;
          const error = Object.assign(new Error('disk full'), { code: 'ENOSPC' });
          callback(error);
        }
      });
    },
    onError: (error) => errors.push(error)
  });

  await writer.write('fallará');
  await writer.write('no debe reintentar');
  await writer.close();

  assert.equal(writes, 1);
  assert.deepEqual(errors, [{ code: 'ENOSPC' }]);
  assert.equal(writer.enabled, false);
});

test('close espera las escrituras encoladas y descarta las que llegan después', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-close-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'api.log');
  const writer = createNativeProcessLog(file);

  const queuedWrite = writer.write('conservar esta salida');
  const closing = writer.close();
  const lateWrite = writer.write('descartar esta salida');

  await Promise.all([queuedWrite, closing, lateWrite]);

  assert.equal(fs.readFileSync(file, 'utf8'), 'conservar esta salida');
  assert.equal(writer.enabled, false);
});

test('las llamadas repetidas a close esperan el drenado del stream', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evaluapro-native-log-close-idempotent-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let finalStartedResolve;
  let finishFinal;
  const finalStarted = new Promise((resolve) => { finalStartedResolve = resolve; });
  const writer = createNativeProcessLog(path.join(dir, 'api.log'), {
    createWriteStream() {
      return new Writable({
        write(_chunk, _encoding, callback) { callback(); },
        final(callback) {
          finishFinal = callback;
          finalStartedResolve();
        }
      });
    }
  });

  const queuedWrite = writer.write('persistir antes de cerrar');
  const firstClose = writer.close();
  let secondCloseResolved = false;
  const secondClose = writer.close().then(() => { secondCloseResolved = true; });

  await finalStarted;
  await Promise.resolve();
  assert.equal(secondCloseResolved, false);
  finishFinal();
  await Promise.all([queuedWrite, firstClose, secondClose]);
});

test('el launcher transmite stdout y stderr aunque falle la persistencia de logs', () => {
  const source = fs.readFileSync(new URL('../start-docente-native.mjs', import.meta.url), 'utf8');
  assert.match(source, /createNativeProcessLog/);
  assert.ok(source.includes('process.stdout.write(`[${name}] ${chunk}`)'));
  assert.ok(source.includes('process.stderr.write(`[${name}] ${chunk}`)'));
  assert.match(source, /log\.write\(chunk\)/);
});

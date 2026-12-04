import fs from 'node:fs';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import process from 'node:process';

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_KEEP_FILES = 2;

export function createNativeProcessLog(filePath, options = {}) {
  const maxBytes = positiveInteger(options.maxBytes, DEFAULT_MAX_BYTES);
  const keepFiles = Math.min(10, positiveInteger(options.keepFiles, DEFAULT_KEEP_FILES));
  const fileSystem = options.fileSystem || fs;
  const createWriteStream = options.createWriteStream || ((...args) => fileSystem.createWriteStream(...args));
  const onError = typeof options.onError === 'function' ? options.onError : () => {};

  let enabled = true;
  let closing = false;
  let closed = false;
  let closePromise = null;
  let stream = null;
  let currentBytes = 0;
  let pending = Promise.resolve();

  function reportError(error) {
    if (!enabled) return;
    enabled = false;
    const failedStream = stream;
    stream = null;
    try { failedStream?.destroy(); } catch { /* best-effort cleanup after an I/O error */ }
    const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
      ? error.code
      : 'LOG_IO_ERROR';
    try { onError({ code }); } catch { /* diagnostics must not affect the runtime */ }
  }

  function statSize(targetPath = filePath) {
    try {
      return Number(fileSystem.statSync(targetPath).size) || 0;
    } catch (error) {
      if (error?.code === 'ENOENT') return 0;
      throw error;
    }
  }

  function capExistingLog(targetPath) {
    const size = statSize(targetPath);
    if (size <= maxBytes) return;

    const temporaryPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    let sourceFd;
    let temporaryFd;
    let temporaryCreated = false;
    try {
      const tail = Buffer.allocUnsafe(maxBytes);
      sourceFd = fileSystem.openSync(targetPath, 'r');
      const bytesRead = fileSystem.readSync(sourceFd, tail, 0, maxBytes, size - maxBytes);
      fileSystem.closeSync(sourceFd);
      sourceFd = undefined;

      temporaryFd = fileSystem.openSync(temporaryPath, 'wx');
      temporaryCreated = true;
      let bytesWritten = 0;
      while (bytesWritten < bytesRead) {
        const written = fileSystem.writeSync(temporaryFd, tail, bytesWritten, bytesRead - bytesWritten, bytesWritten);
        if (written <= 0) throw new Error('No se pudo completar el recorte del log.');
        bytesWritten += written;
      }
      const fd = temporaryFd;
      temporaryFd = undefined;
      fileSystem.closeSync(fd);
      fileSystem.renameSync(temporaryPath, targetPath);
      temporaryCreated = false;
    } finally {
      if (sourceFd !== undefined) fileSystem.closeSync(sourceFd);
      if (temporaryFd !== undefined) fileSystem.closeSync(temporaryFd);
      if (temporaryCreated && exists(temporaryPath)) fileSystem.unlinkSync(temporaryPath);
    }
  }

  function exists(file) {
    try { return fileSystem.existsSync(file); } catch { return false; }
  }

  function rotateFiles() {
    const oldest = `${filePath}.${keepFiles}`;
    if (exists(oldest)) fileSystem.unlinkSync(oldest);
    for (let index = keepFiles - 1; index >= 1; index -= 1) {
      const source = `${filePath}.${index}`;
      if (exists(source)) fileSystem.renameSync(source, `${filePath}.${index + 1}`);
    }
    if (exists(filePath)) fileSystem.renameSync(filePath, `${filePath}.1`);
  }

  function openStream() {
    if (!enabled || closed || stream) return;
    stream = createWriteStream(filePath, { flags: 'a' });
    stream.on('error', reportError);
  }

  function closeStream(current) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        current.removeListener('finish', onFinish);
        current.removeListener('error', onErrorEvent);
        if (error) reject(error);
        else resolve();
      };
      const onFinish = () => finish();
      const onErrorEvent = (error) => finish(error);
      current.once('finish', onFinish);
      current.once('error', onErrorEvent);
      try { current.end(); } catch (error) { finish(error); }
    });
  }

  async function rotateActiveFile() {
    const current = stream;
    stream = null;
    if (current) await closeStream(current);
    if (!enabled || closed) return;
    rotateFiles();
    currentBytes = 0;
    openStream();
  }

  try {
    fileSystem.mkdirSync(path.dirname(filePath), { recursive: true });
    for (let index = 0; index <= keepFiles; index += 1) {
      capExistingLog(index === 0 ? filePath : `${filePath}.${index}`);
    }
    currentBytes = statSize();
    if (currentBytes >= maxBytes) {
      rotateFiles();
      currentBytes = 0;
    }
    openStream();
  } catch (error) {
    reportError(error);
  }

  function write(chunk) {
    if (!enabled || closing || closed) return pending;
    const data = Buffer.isBuffer(chunk) ? Buffer.from(chunk) : Buffer.from(String(chunk));
    if (!data.length) return pending;
    const chunks = splitIntoChunks(data, maxBytes);

    pending = pending.then(async () => {
      for (const part of chunks) {
        if (!enabled || closed) return;
        if (currentBytes > 0 && currentBytes + part.length > maxBytes) await rotateActiveFile();
        if (!enabled || closed || !stream) return;
        const target = stream;
        await new Promise((resolve, reject) => {
          target.write(part, (error) => error ? reject(error) : resolve());
        });
        if (enabled) currentBytes += part.length;
      }
    }).catch(reportError);
    return pending;
  }

  function close() {
    if (closePromise) return closePromise;
    closing = true;
    closePromise = (async () => {
      await pending;
      closed = true;
      const current = stream;
      stream = null;
      if (current) {
        try { await closeStream(current); } catch (error) { reportError(error); }
      }
      return pending;
    })();
    return closePromise;
  }

  return {
    write,
    close,
    get enabled() { return enabled && !closed; }
  };
}

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback;
}

function splitIntoChunks(data, maxBytes) {
  const chunks = [];
  let offset = 0;

  while (offset < data.length) {
    let end = Math.min(offset + maxBytes, data.length);
    if (end < data.length) {
      const newline = data.lastIndexOf(0x0a, end - 1);
      if (newline >= offset) {
        end = newline + 1;
      } else {
        end = safeUtf8Boundary(data, offset, end);
      }
    }
    chunks.push(data.subarray(offset, end));
    offset = end;
  }

  return chunks;
}

function safeUtf8Boundary(data, offset, boundary) {
  let sequenceStart = boundary;
  while (sequenceStart > offset && (data[sequenceStart] & 0xc0) === 0x80) sequenceStart -= 1;
  if (sequenceStart === boundary || sequenceStart === offset) return boundary;

  const leadByte = data[sequenceStart];
  const sequenceLength = leadByte >= 0xf0 && leadByte <= 0xf4
    ? 4
    : leadByte >= 0xe0 && leadByte <= 0xef
      ? 3
      : leadByte >= 0xc2 && leadByte <= 0xdf
        ? 2
        : 1;
  return sequenceStart + sequenceLength > boundary ? sequenceStart : boundary;
}

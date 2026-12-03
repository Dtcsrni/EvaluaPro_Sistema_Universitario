import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstat, readFile, readlink } from 'node:fs/promises';
import path from 'node:path';

function readGitBuffer(rootDir, args) {
  return execFileSync('git', args, {
    cwd: rootDir,
    encoding: 'buffer',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore']
  });
}

function readGitText(rootDir, args) {
  return execFileSync('git', args, {
    cwd: rootDir,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore']
  }).trim();
}

function unavailable(reasonCode) {
  return {
    available: false,
    headRevision: null,
    worktreeState: 'unavailable',
    changedPathCount: null,
    snapshotSha256: null,
    reasonCode
  };
}

async function hashUntrackedPath(hash, rootDir, relativePath) {
  const absolutePath = path.resolve(rootDir, relativePath);
  const relativeToRoot = path.relative(rootDir, absolutePath);
  if (relativeToRoot === '..' || relativeToRoot.startsWith(`..${path.sep}`) || path.isAbsolute(relativeToRoot)) {
    throw new Error('path-outside-root');
  }

  const metadata = await lstat(absolutePath);
  hash.update('\0untracked\0').update(relativePath).update('\0');
  if (metadata.isSymbolicLink()) {
    hash.update('symlink\0').update(await readlink(absolutePath));
    return;
  }
  if (!metadata.isFile()) throw new Error('unsupported-untracked-entry');

  const content = await readFile(absolutePath);
  hash.update('file\0').update(String(content.length)).update('\0').update(content);
}

export async function captureSourceTreeIdentity(rootDir) {
  try {
    const headRevision = readGitText(rootDir, ['rev-parse', 'HEAD']);
    const status = readGitBuffer(rootDir, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
    const diff = readGitBuffer(rootDir, ['diff', '--binary', 'HEAD', '--']);
    const untracked = readGitBuffer(rootDir, ['ls-files', '--others', '--exclude-standard', '-z'])
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
      .sort();
    const hash = createHash('sha256');
    hash.update('evaluapro-source-tree/v1\0')
      .update(headRevision)
      .update('\0status\0')
      .update(status)
      .update('\0diff\0')
      .update(diff);

    for (const relativePath of untracked) {
      await hashUntrackedPath(hash, rootDir, relativePath);
    }

    return {
      available: true,
      headRevision,
      worktreeState: status.length === 0 ? 'clean' : 'dirty',
      changedPathCount: status.toString('utf8').split('\0').filter(Boolean).length,
      snapshotSha256: `sha256:${hash.digest('hex')}`,
      reasonCode: null
    };
  } catch (error) {
    return unavailable(error?.code === 'ENOENT' ? 'git-or-file-unavailable' : 'snapshot-unavailable');
  }
}

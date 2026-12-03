import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const sourceIdentityModule = await import('../testing/source-tree-identity.mjs').catch(() => null);

test('la identidad del árbol enlaza HEAD y cambios staged, unstaged y nuevos sin guardar contenido', async () => {
  assert.equal(typeof sourceIdentityModule?.captureSourceTreeIdentity, 'function',
    'el runner necesita una función explícita para identificar el árbol probado');

  const repository = await mkdtemp(path.join(os.tmpdir(), 'evaluapro-source-identity-'));
  const git = (...args) => execFileSync('git', args, { cwd: repository, stdio: 'ignore' });

  try {
    git('init', '--quiet');
    git('config', 'user.name', 'EvaluaPro Test');
    git('config', 'user.email', 'evaluapro-test@example.invalid');
    await writeFile(path.join(repository, 'tracked.txt'), 'baseline\n');
    await writeFile(path.join(repository, 'unstaged.txt'), 'baseline\n');
    git('add', '--', 'tracked.txt', 'unstaged.txt');
    git('commit', '--quiet', '-m', 'baseline');

    const clean = await sourceIdentityModule.captureSourceTreeIdentity(repository);
    assert.equal(clean.available, true);
    assert.match(clean.headRevision, /^[\da-f]{40,64}$/i);
    assert.equal(clean.worktreeState, 'clean');
    assert.match(clean.snapshotSha256, /^sha256:[\da-f]{64}$/);

    await writeFile(path.join(repository, 'tracked.txt'), 'modified content must not be recorded\n');
    git('add', '--', 'tracked.txt');
    await writeFile(path.join(repository, 'unstaged.txt'), 'unstaged content must not be recorded\n');
    await writeFile(path.join(repository, 'new.txt'), 'untracked content must not be recorded\n');

    const dirty = await sourceIdentityModule.captureSourceTreeIdentity(repository);
    const repeated = await sourceIdentityModule.captureSourceTreeIdentity(repository);
    assert.equal(dirty.available, true);
    assert.equal(dirty.headRevision, clean.headRevision);
    assert.equal(dirty.worktreeState, 'dirty');
    assert.equal(dirty.changedPathCount, 3);
    assert.notEqual(dirty.snapshotSha256, clean.snapshotSha256);
    assert.equal(repeated.snapshotSha256, dirty.snapshotSha256);
    assert.doesNotMatch(JSON.stringify(dirty), /tracked\.txt|new\.txt|modified content|untracked content/);
  } finally {
    await rm(repository, { recursive: true, force: true });
  }
});

test('la identidad no disponible queda explícita y no permite una evidencia falsa', async () => {
  assert.equal(typeof sourceIdentityModule?.captureSourceTreeIdentity, 'function');
  const identity = await sourceIdentityModule.captureSourceTreeIdentity(os.tmpdir());

  assert.equal(identity.available, false);
  assert.equal(identity.worktreeState, 'unavailable');
  assert.equal(identity.snapshotSha256, null);
  assert.match(identity.reasonCode, /^[a-z-]+$/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const prefix = resolve(repo, '.agents/skills');
const entryNames = readdirSync(prefix).filter(n => /^(evaluapro-|xadiva-)|^classroom-activity-adaptation$/.test(n));
const fixture = JSON.parse(readFileSync(resolve(repo, 'docs/evals/xadiva-skill-evals.json'), 'utf8'));

test('each Xadiva skill is discoverable, lean and links only to bundled files', async t => {
  for (const name of entryNames) await t.test(name, () => {
    assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(name.length <= 64);
    const path = resolve(prefix, name, 'SKILL.md');
    const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    const manifest = text.match(/^---\nname: ([a-z0-9-]+)\ndescription: ("[^\n]+")\n---\n([\s\S]+)$/);
    assert.ok(manifest, 'valid, narrow project manifest');
    assert.equal(manifest[1], name);
    const description = JSON.parse(manifest[2]);
    assert.ok(description.length > 30 && description.length <= 240);
    assert.ok(text.length <= 3600, 'move conditional details to a reference');
    assert.doesNotMatch(text, /(?:C:\\Users|authuser=|BEGIN (?:RSA |EC )?PRIVATE KEY)/i);
    for (const [, target] of text.matchAll(/\]\((references\/[^)]+)\)/g)) {
      const link = resolve(dirname(path), target);
      assert.ok(existsSync(link), target);
      assert.ok(!relative(realpathSync(dirname(path)), realpathSync(link)).split(sep).includes('..'));
    }
  });
});

test('evaluation matrix covers every skill, including close negative controls', () => {
  assert.deepEqual([...new Set(fixture.map(c => c.skill))].sort(), [...entryNames].sort());
  assert.equal(new Set(fixture.map(c => c.id)).size, fixture.length);
  for (const c of fixture) {
    assert.ok(c.prompt && c.assertion && entryNames.includes(c.skill));
    if (c.mode === 'negativa') assert.ok(entryNames.includes(c.excluded) && c.excluded !== c.skill);
  }
  for (const n of entryNames) {
    assert.ok(fixture.some(c => c.skill === n && c.mode !== 'negativa'), n);
    assert.ok(fixture.some(c => c.excluded === n), n);
  }
  assert.ok(fixture.some(c => c.mode === 'explicita'));
  assert.ok(fixture.some(c => c.mode === 'implicita'));
});

test('AGENTS, catálogo y skills versionadas quedan enlazados sin rutas huérfanas', () => {
  const agents = readFileSync(resolve(repo, 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('(docs/IA_SKILLS_MCP_POLICY.md#catálogo-de-skills-de-xadiva-pro)'));
  const policy = readFileSync(resolve(repo, 'docs/IA_SKILLS_MCP_POLICY.md'), 'utf8');
  assert.match(policy, /^## Catálogo de skills de Xadiva Pro$/m);
  const listed = [...policy.matchAll(/\(\.\.\/\.agents\/skills\/([a-z0-9-]+)\/SKILL\.md\)/g)].map(m => m[1]);
  assert.deepEqual(listed.sort(), [...entryNames].sort(), 'cada skill propia aparece una sola vez en el catálogo');
  for (const match of agents.matchAll(/\(\.agents\/skills\/([a-z0-9-]+)\/SKILL\.md\)/g)) {
    assert.ok(entryNames.includes(match[1]), `enlace roto en AGENTS: ${match[1]}`);
  }
});

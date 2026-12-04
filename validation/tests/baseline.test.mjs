import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import vm from 'node:vm';
import { buildOffline } from '../../scripts/build-offline.mjs';

const root = new URL('../../', import.meta.url);
const name = 'baseline/TC_Bonder_3D_Learn_v0_4_7.html';
const original = await readFile(new URL(name, root));
const manifest = await readFile(new URL('baseline/manifest.json', root));
const fromGit = path => execFileSync('git', ['show', 'v4.7-midterm:' + path], { cwd: fileURLToPath(root) });
const recipes = JSON.parse(await readFile(new URL('../cases/v47-recipes.json', import.meta.url)));
const context = vm.createContext({ console, addEventListener() {} });
context.window = context;
const inline = original.toString('utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
vm.runInContext(inline, context);
const simulate = vm.runInContext('(c) => { const t=TCBThermal.simulate({headSetC:c.head,stageSetC:c.stage,bondTimeS:c.time}); const p=TCBPhysicalBonding.simulate(t.samples,c.force); return {t,p,r:TCBDefectRisk.evaluate(t,p,c)}; }', context);

test('the baseline and manifest match the annotated tag and source SHA-256', () => {
  assert.equal(execFileSync('git', ['cat-file','-t','v4.7-midterm'], { cwd: fileURLToPath(root), encoding:'utf8' }).trim(), 'tag');
  assert.deepEqual(original, fromGit(name));
  assert.deepEqual(manifest, fromGit('baseline/manifest.json'));
  const items = JSON.parse(manifest).items;
  assert.equal(items.length, 37);
  assert.equal(createHash('sha256').update(original).digest('hex'), items.find(x => x.tracked_path === name).sha256);
});

for (const recipe of recipes) {
  test('original v4.7 recipe: ' + recipe.id, () => {
    const { t, p, r } = simulate(recipe);
    assert.equal(t.firstMeltS, recipe.onset);
    assert.equal(t.fullMeltS, recipe.full);
    assert.equal(r.status, recipe.status);
    assert.ok(Math.abs(r.hUm - recipe.height) < 0.001);
    assert.ok(Math.abs(r.diameterMaxUm - recipe.diameter) < 0.001);
    assert.equal(t.samples.at(-1).t, recipe.time);
    assert.ok(t.samples.every((x, i, a) => x.liquidFraction >= 0 && x.liquidFraction <= 1 && (!i || x.t > a[i-1].t)));
    assert.ok(p.samples.every((x, i, a) => x.hUm >= 12 && x.hUm <= 30 && (!i || x.hUm <= a[i-1].hUm + 1e-10)));
  });
}

test('offline build switches only the loader and ships the pinned runtime', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'tcb-offline-'));
  try {
    const folder = pathToFileURL(temp + sep);
    const output = await buildOffline(folder);
    const offline = await readFile(output, 'utf8');
    assert.equal(offline, original.toString('utf8').replace('const preferLocal=false;', 'const preferLocal=true;'));
    assert.deepEqual(await readFile(new URL('three.min.js', folder)), await readFile(new URL('simulator/assets/three/three.min.js', root)));
    assert.match(await readFile(new URL('THREE-LICENSE.txt', folder), 'utf8'), /MIT License/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

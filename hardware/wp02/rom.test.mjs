import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { thermalDerivativeKPerS, thermalGapM } from './rom.mjs';

const p = JSON.parse(await readFile(new URL('./hardware_parameters.json', import.meta.url), 'utf8'));
for (const profile of [p, p.comparison_profile]) {
  test(profile.profile_id + ': ambient, power conservation and gap sign', () => {
    const { nodes, ambient_k: ref, head_power_max_w: pMax, node_c_j_k: c } = profile.plant.thermal;
    const T = Object.fromEntries(nodes.map(k => [k, ref]));
    assert.ok(Object.values(thermalDerivativeKPerS(profile, T, 0)).every(x => x === 0));
    const forced = thermalDerivativeKPerS(profile, T, pMax);
    assert.ok(Math.abs(nodes.reduce((a,k,i)=>a+forced[k]*c[i],0) - pMax)<1e-10);
    assert.ok(Math.abs(thermalGapM(profile, T, ref))<1e-15);
    assert.ok(thermalGapM(profile, T, ref+50)<0);
    assert.ok(thermalGapM(profile, {...T, tool:ref+50}, ref)<0);
    assert.throws(() => thermalDerivativeKPerS(profile, T, pMax+1), RangeError);
  });
}

import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createRun,runBatch,candidateRecipe,reference} from '../../simulator/src/v5/run.mjs';

const json=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const config={hardware:json('../../hardware/wp02/hardware_parameters.json'),
  candidateHardware:json('hardware_candidate.json'),controller:json('../../control/wp04/controller_parameters.json'),
  specimen:json('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json')};
const selected=json('recipe_selection.json');
assert.ok(selected.eligible_count>0);
const settings=selected.selected;
const run=runBatch(config,settings,'verification');
assert.equal(run.summary().phase,'COMPLETE');
assert.equal(run.summary().risk_class,'candidate');
assert.ok(run.summary().max_continuous_molten_s>=2);
assert.ok(run.summary().compression>=.15 && run.summary().clearance_final_m>30e-6);
assert.ok(run.summary().peak_force_n<20);
assert.ok(run.samples.every(r=>r.head_heater_k<573.15 && r.stage_surface_k<373.15));
assert.ok(run.samples.filter(r=>r.phase==='ALIGN').every(r=>r.gap_m>0 && r.force_contact_n===0));
assert.equal(run.log().manifest.hardware_profile_id,'candidate');
assert.throws(()=>createRun(config,{...settings,stage:99}),RangeError);
assert.throws(()=>createRun(config,{...settings,warmup:1201}),RangeError);
const stop=createRun(config,settings);
stop.start();
const safe=stop.step({estop:true});
assert.equal(safe.phase,'EMERGENCY_STOP');
assert.equal(safe.p_head_w,0);
assert.equal(safe.z_cmd_m_s,0);
const legacy=runBatch(config,reference).summary();
assert.equal(legacy.phase,'COMPLETE');
assert.ok(Math.abs(1e6*legacy.final_height_m-21.6)<1e-9);
console.log('PASS calibrated surface/profile selection, complete candidate, limits, park clearance, E-stop, legacy replay');

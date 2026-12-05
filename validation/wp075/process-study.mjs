import {readFileSync,writeFileSync} from 'node:fs';
import {createRun,csv,defaults,runBatch,candidateRecipe,reference} from '../../simulator/src/v5/run.mjs';

const local=name=>new URL(name,import.meta.url);
const json=name=>JSON.parse(readFileSync(local(name)));
const config={hardware:json('../../hardware/wp02/hardware_parameters.json'),candidateHardware:json('hardware_candidate.json'),
  controller:json('../../control/wp04/controller_parameters.json'),specimen:json('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json')};
const matchedBaseline=structuredClone(config);
matchedBaseline.candidateHardware={...structuredClone(config.hardware),
  profile_id:'baseline_at_candidate_operating_conditions',
  park_gap_m:config.candidateHardware.park_gap_m,
  operating_envelope:config.candidateHardware.operating_envelope};
matchedBaseline.candidateHardware.plant.z.stroke_max_m=config.candidateHardware.plant.z.stroke_max_m;
// Nominal 120 W FVM face/volume rise ratio. Both extended runs use a face estimate.
matchedBaseline.candidateHardware.plant.thermal.tool_face_to_body_rise_ratio=(229.38552113189667-25)/(248.82546265670828-25);
const protocol=json('../wp06/validation_protocol.json');
const writes=(name,rows)=>writeFileSync(local(name),csv(rows));
const results=[], traces=[], events=[];
function cycle(group,settings,key,variant=config,save=false) {
  const run=runBatch(variant,settings,[group,key].join('-'));
  const value=run.summary();
  const hold=run.samples.filter(r=>r.phase==='HOLD');
  const head=hold.at(-1);
  const row={group,key,profile:settings.profile,head_c:settings.head,stage_c:settings.stage,force_n:settings.force,
    hold_s:settings.hold,warmup_s:settings.warmup,ramp_k_s:settings.ramp,peak_joint_c:value.peak_joint_k===null?null:value.peak_joint_k-273.15,
    entry_tool_c:hold.length?hold[0].head_surface_k-273.15:null,entry_head_c:hold.length?hold[0].head_heater_k-273.15:null,
    entry_stage_c:hold.length?hold[0].stage_surface_k-273.15:null,tail_tool_c:head?head.head_surface_k-273.15:null,
    peak_model_heater_c:Math.max(...run.samples.map(r=>r.head_heater_k))-273.15,
    peak_stage_c:Math.max(...run.samples.map(r=>r.stage_surface_k))-273.15,
    park_min_gap_um:Math.min(...run.samples.filter(r=>r.phase==='ALIGN').map(r=>r.gap_m))*1e6,
    cycle_s:value.cycle_s,energy_j:value.heater_energy_j,full_melt_s:value.first_full_melt_s,continuous_melt_s:value.max_continuous_molten_s,
    final_height_um:value.final_height_m===null?null:value.final_height_m*1e6,compression:value.compression,
    clearance_um:value.clearance_final_m===null?null:value.clearance_final_m*1e6,peak_force_n:value.peak_force_n,
    phase:value.phase,risk:value.risk_class,fault:(value.fault_codes??[]).join('|'),reasons:(value.reasons??[]).join('|'),
    eligible:value.phase==='COMPLETE'&&value.risk_class==='candidate'};
  if(save){
    traces.push(...run.samples.filter(r=>r.tick%100===0||r.phase==='HOLD').map(r=>({group,key,...r})));
    events.push(...run.log().events.map(r=>({group,key,...r})));
  }
  return row;
}
const old=protocol.plant_search;
for(const head of old.head_c)for(const force of old.force_n){
  const setting={...defaults,head,force,stage:old.stage_c,hold:old.hold_s,warmup:old.warmup_s};
  results.push(cycle('historical_plant',setting,`${head}-${force}`));
  results.push(cycle('candidate_matched',{...setting,...candidateRecipe,head,force,stage:old.stage_c,
    hold:old.hold_s,warmup:old.warmup_s,ramp:setting.ramp},`${head}-${force}`));
}
for(const head of [255,265,275,285,295])for(const force of old.force_n){
  results.push(cycle('baseline_extended',{...defaults,...candidateRecipe,head,force},`${head}-${force}`,matchedBaseline));
  results.push(cycle('candidate_extended',{...defaults,...candidateRecipe,head,force},`${head}-${force}`));
}
const shortlist=results.filter(r=>r.group==='candidate_extended'&&r.eligible);
const best=shortlist.sort((a,b)=>a.cycle_s-b.cycle_s||b.clearance_um-a.clearance_um)[0];
const selected=best?{...candidateRecipe,head:best.head_c,force:best.force_n}:candidateRecipe;
results.push(cycle('selected', { ...defaults,...selected },'selected',config,true));
results.push(cycle('selected_same_controls', { ...defaults,...selected },'old',matchedBaseline,true));
const limited=structuredClone(config);
limited.candidateHardware.plant.thermal.head_power_max_w=120;
results.push(cycle('power_counterfactual',{...defaults,...selected},'120w_cap',limited,true));
for(const stage of [90,95,97])results.push(cycle('stage_sensitivity',{...defaults,...selected,stage},String(stage)));
for(const warmup of [850,950,1000,1050,1150])results.push(cycle('preheat_sensitivity',{...defaults,...selected,warmup},String(warmup)));
for(const hold of [8,12,18,23,35,60])results.push(cycle('hold_sensitivity',{...defaults,...selected,hold},String(hold)));
const replay=createRun(config,reference).summary();
const a=runBatch(config,reference).summary();
const b=runBatch({...config,candidateHardware:undefined},reference).summary();
if(a.phase!=='COMPLETE'||a.final_height_m!==b.final_height_m||Math.abs(a.final_height_m*1e6-21.6)>1e-9||replay.phase!=='IDLE')
  throw new Error('Reference replay changed');
writes('PROCESS_WINDOW_IMPROVEMENT.csv',results);
writes('SELECTED_RECIPE_TRACES.csv',traces);
writes('SELECTED_RECIPE_EVENTS.csv',events);
writeFileSync(local('recipe_selection.json'),JSON.stringify({selected,eligible_count:shortlist.length,completed:best?.phase??null},null,2)+'\n');
console.table(Object.entries(Object.groupBy(results,r=>r.group)).map(([group,rows])=>({group,n:rows.length,
  eligible:rows.filter(r=>r.eligible).length,peak_joint_c:Math.max(...rows.map(r=>r.peak_joint_c??-Infinity))})));
console.table(results.filter(r=>['selected','selected_same_controls','power_counterfactual','stage_sensitivity','preheat_sensitivity'].includes(r.group)));

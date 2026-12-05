import {readFileSync,writeFileSync} from 'node:fs';
import {runBatch,candidateRecipe,csv} from '../../simulator/src/v5/run.mjs';
const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const cfg={hardware:json('../../hardware/wp02/hardware_parameters.json'),candidateHardware:json('../wp075/hardware_candidate.json'),controller:json('../../control/wp04/controller_parameters.json'),specimen:json('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json')};
const cases=[['head_minus_0.5',{head:294.5}],['head_minus_1',{head:294}],['stage_minus_0.5',{stage:97.5}],['rom_minus',{},-1.27],['rom_plus',{},1.27],['contact_minus_10pct',{},0,2700],['contact_plus_10pct',{},0,3300],['extended_cool_face',{warmup:1150},-1.27],['extended_low_contact',{warmup:1150},0,2700]];
const rows=[];
for(const [id,patch,bias=0,h=3000] of cases){
 const c=structuredClone(cfg),th=c.candidateHardware.plant.thermal;
 // Series contact correction to nominal effective conductance at A = 20 × 20 mm.
 const link=th.links.find(l=>[l.a,l.b].includes('tool')&&[l.a,l.b].includes('heater'));
 link.conductance_w_k=1/(1/link.conductance_w_k+(1/h-1/3000)/0.0004);
 // Perturb face rise gain so the shift is +/-1.27 K at ~251 K nominal operating rise.
 th.tool_face_to_body_rise_ratio*=1+bias/251;
 const settings={...candidateRecipe,...patch};
 const r=runBatch(c,settings,id),s=r.summary();
 rows.push({id,head_c:settings.head,stage_c:settings.stage,warmup_s:settings.warmup,hold_s:settings.hold,h_w_m2k:h,face_shift_at_251k:bias,peak_joint_c:s.peak_joint_k-273.15,margin_k:s.peak_joint_k-499.15,molten_s:s.max_continuous_molten_s,height_um:s.final_height_m*1e6,clearance_um:s.clearance_final_m*1e6,risk:s.risk_class,phase:s.phase,cycle_s:s.cycle_s});
}
writeFileSync(new URL('ROBUSTNESS.csv',import.meta.url),csv(rows));console.table(rows);

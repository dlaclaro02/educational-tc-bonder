import {readFileSync, writeFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createSpecimen} from './specimen.mjs';
import {squareScenario} from './solder.mjs';

const local=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(local(name),'utf8');
export const parameters=JSON.parse(read('MATERIAL_AND_MODEL_PARAMETERS.json'));
export const legacy={scenario_id:'legacy_v47_replay',legacy_count:2000,load_share:.05};
const reference={id:'reference',head:320,stage:100,time:20,force:10};
export function boundary(recipe,t) {
  const stage=recipe.stage+273.15;
  return {phase:'HOLD',head_surface_k:stage+(recipe.head-recipe.stage)*(1-Math.exp(-t/3)),stage_surface_k:stage,
    force_contact_n:recipe.force,gap_m:0,align_x_m:0,align_y_m:0,align_theta_rad:0};
}
export function simulate({p=parameters,scenario=legacy,recipe=reference,dt=.05,history=false,source,initial_k=recipe.stage+273.15}) {
  const model=createSpecimen(p,scenario,{run_id:recipe.id,initial_k}); const rows=[];
  let last,peakResidual=0;
  if(history) rows.push(model.initialSample(source?source(0):boundary(recipe,0)));
  for(let i=0;i<Math.ceil(recipe.time/dt);i++){
    const end=Math.min((i+1)*dt,recipe.time),step=end-i*dt;
    if(step<1e-12)break;
    last=model.advance(step,source?source(end):boundary(recipe,end));
    peakResidual=Math.max(peakResidual,Math.abs(last.stored_step_j-last.heat_head_step_j-last.heat_stage_step_j));
    if(history) rows.push(last);
  }
  return {result:model.result(),last,history:rows,peakResidual};
}
export function original(c) {
  const html=read('../../baseline/TC_Bonder_3D_Learn_v0_4_7.html');
  if(createHash('sha256').update(html).digest('hex')!=='989ec18285ac45b35084840b3959cdabdeca7207f922d197e0346023c67d9fc2')throw new Error('baseline hash');
  const ctx=vm.createContext({console,addEventListener(){}});ctx.window=ctx;
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
  ctx.recipe=c;
  return vm.runInContext(`(()=>{
    const c=recipe,t=TCBThermal.simulate({headSetC:c.head,stageSetC:c.stage,bondTimeS:c.time});
    const p=TCBPhysicalBonding.simulate(t.samples,c.force),r=TCBDefectRisk.evaluate(t,p,c);
    return {peak_joint_k:r.peakJointC+273.15,peak_liquid_fraction:r.peakBeta,melt_onset_s:t.firstMeltS,
      first_full_melt_s:t.fullMeltS,molten_time_s:r.moltenDwellS,max_continuous_molten_s:r.moltenDwellS,
      final_height_m:r.hUm*1e-6,max_diameter_final_m:r.diameterMaxUm*1e-6,clearance_final_m:r.clearanceUm*1e-6,
      compression:r.reductionPct/100,risk_class:r.status,reasons:r.reasons.map(x=>x.code),
      final_joint_k:t.samples.at(-1).joint+273.15,final_liquid_fraction:t.samples.at(-1).liquidFraction};
    })()`,ctx);
}
function csv(name,rows) {
  const keys=Object.keys(rows[0]);
  const escape=x=>'"'+String(x??'').replaceAll('"','""')+'"';
  writeFileSync(local(name),[keys.join(','),...rows.map(r=>keys.map(k=>escape(r[k])).join(','))].join('\n')+'\n');
}
function metrics(r) {
  const fields=['peak_joint_k','peak_liquid_fraction','melt_onset_s','first_full_melt_s','molten_time_s','max_continuous_molten_s','final_height_m',
  'compression','max_diameter_final_m','clearance_final_m','risk_class','final_joint_k','final_liquid_fraction'];
  return {...Object.fromEntries(fields.map(k=>[k,r[k]])),reasons:r.reasons.join('|')};
}
const getMetrics=x=>metrics({...x.result,final_joint_k:x.last.joint_k,final_liquid_fraction:x.last.liquid_fraction});
function csvInput(file) {
  const [header,...lines]=read(file).trim().split(/\r?\n/);
  const keys=header.split(',');
  return lines.map(line=>Object.fromEntries(line.split(',').map((x,i)=>[keys[i],x])));
}
function interpolate(series,t,key,spacing) {
  const i=Math.min(series.length-1,Math.floor(t/spacing)), a=series[i],b=series[Math.min(i+1,series.length-1)];
  return +a[key]+(+b[key]-a[key])*(t-Number(a.time_s))/spacing;
}
function run() {
  const scenarios=(n,share)=>squareScenario(n,share,parameters.geometry.specimen.bump_pitch_m);
  const nominal=scenarios(6,1);
  const cases=JSON.parse(read('../../validation/cases/v47-recipes.json'));
  cases.push({id:'kim_P1_transfer',head:320,stage:80,force:10,time:35});
  const baseline=[];
  for(const c of cases) {
    const row={recipe:c.id,head_set_k:c.head+273.15,stage_set_k:c.stage+273.15,force_set_n:c.force,hold_s:c.time,dt_s:.05};
    baseline.push({...row,model:'v4.7-original',scenario_id:'legacy',...metrics(original(c))});
    for(const scenario of [legacy,nominal]) baseline.push({...row,model:'v5.0',scenario_id:scenario.scenario_id,...getMetrics(simulate({scenario,recipe:c}))});
  }
  csv('BASELINE_COMPARISON.csv',baseline);
  const sweep=[];
  function point(tag,side=6,share=1,changes={}) {
    const p=structuredClone(parameters),ht=p.plant.thermal,s=p.materials.solder;
    ht.h_head_w_m2_k*=changes.head??1;ht.h_stage_w_m2_k*=changes.stage??1;ht.h_joint_w_m2_k*=changes.joint??1;
    s.eta_pa_s*=changes.mu??1;s.gamma_n_m*=changes.gamma??1;p.plant.z.hold_speed_max_m_s*=changes.speed??1;
    const scenario=scenarios(side,share),out=simulate({p,scenario});
    sweep.push({case_id:'s'+(sweep.length+1),design:tag,head_set_k:593.15,stage_set_k:373.15,force_contact_n:10,hold_s:20,dt_s:.05,
      bump_contact:side**2,load_share:share,force_bump_n:out.last.force_bump_n,...ht,eta_pa_s:s.eta_pa_s,gamma_n_m:s.gamma_n_m,
      hold_speed_max_m_s:p.plant.z.hold_speed_max_m_s,...getMetrics(out)});
  }
  // Independent axes, including a logarithmic hypothetical share sweep. No fit to a desired shape.
  for(const side of [4,5,6]) for(const share of [0,.0001,.001,.01,.05,.5,1]) point('count_share',side,share);
  for(const key of ['head','stage','joint','mu','gamma','speed']) for(const value of [.5,1,2]) point('OAT_'+key,6,1,{[key]:value});
  // Probe capillary leverage at a low independent load share and fixed count.
  for(const gamma of [.5,1,2]) point('low_share_gamma',6,.001,{gamma});
  for(const head of [.5,.65,.8,1,1.25,1.5,2]) for(const speed of [.25,.5,.75,1,1.5,2,3]) point('head_speed',6,1,{head,speed});
  csv('SENSITIVITY_ANALYSIS.csv',sweep);
  const convergence=[];
  for(const dt of [.1,.05,.025,.0125,.00625,.003125]) {
    const o=simulate({dt,scenario:nominal});
    convergence.push({dt_s:dt,...getMetrics(o),heat_head_j:o.result.heat_head_j,heat_stage_j:o.result.heat_stage_j,stored_j:o.result.stored_j,
      energy_residual_j:o.result.energy_residual_j,max_local_energy_residual_j:o.peakResidual});
  }
  csv('NUMERICAL_CONVERGENCE.csv',convergence);
  const detail=x=>({t_s:x.t_s,phase:x.phase,head_surface_k:x.head_surface_k,stage_surface_k:x.stage_surface_k,force_contact_n:x.force_contact_n,
    gap_m:x.gap_m,thermal_gap_m:x.thermal_gap_m??null,joint_k:x.joint_k,liquid_fraction:x.liquid_fraction,solder_h_m:x.solder_h_m,
    solder_dmax_m:x.solder_dmax_m,force_bump_n:x.force_bump_n});
  const historyRecipe={...reference,id:'time_varying_force_and_cool',time:40};
  const pulse=t=>{const v=boundary(reference,Math.min(t,20));v.force_contact_n=t<=6?0:t<10?(t-6)*2.5:t<=20?10:0;
    if(t>20) {v.phase='COOL'; v.head_surface_k=298.15+(v.head_surface_k-298.15)*Math.exp(-(t-20)/3);
      v.stage_surface_k=298.15+75*Math.exp(-(t-20)/8);}return v;};
  const heated=simulate({scenario:nominal,recipe:historyRecipe,source:pulse,dt:.01,history:true});
  csv('HOLD_COOL_TRACE.csv',heated.history.filter((_,i)=>i%10===0).map(detail));
  const head=csvInput('../../hardware/wp02/THERMAL_TRANSIENT_RESULTS.csv').filter(x=>x.profile==='baseline_10mm');
  const gap=csvInput('../../hardware/wp02/THERMAL_DISPLACEMENT_RESULTS.csv').filter(x=>x.profile==='baseline_10mm'&&x.stage_case==='ambient_stage');
  function wp02(t) {
    const v=boundary(reference,t);
    return {...v,phase:t<=240?'HOLD':'COOL',head_surface_k:interpolate(head,t,'tool_face_mean_k',1),stage_surface_k:298.15,
      thermal_gap_m:interpolate(gap,t,'delta_gap_m',5),force_contact_n:t<=240?10:0,gap_m:0};
  }
  for (const [trace,step] of [[head,1],[gap,5]]) {
    if(trace.length!==1000/step+1||trace.some((row,i)=>+row.time_s!==i*step))
      throw new Error('unexpected WP02 time base or incomplete trace');
  }
  const network=simulate({scenario:nominal,recipe:{...reference,id:'wp02_one_way',time:1000},source:wp02,initial_k:298.15,dt:.1,history:true});
  csv('WP02_TRACE.csv',network.history.filter((_,i)=>i%10===0).map(detail));
  writeFileSync(local('HISTORY_RESULTS.json'),JSON.stringify([heated,network].map(x=>({...x.result,cycle_peak_joint_k:Math.max(...x.history.map(v=>v.joint_k)),last_joint_k:x.last.joint_k})),null,2)+'\n');
  const inputs=['MATERIAL_AND_MODEL_PARAMETERS.json','thermal.mjs','solder.mjs','risk.mjs','specimen.mjs','experiments.mjs',
    '../../validation/cases/v47-recipes.json','../../baseline/TC_Bonder_3D_Learn_v0_4_7.html',
    '../../hardware/wp02/THERMAL_TRANSIENT_RESULTS.csv','../../hardware/wp02/THERMAL_DISPLACEMENT_RESULTS.csv'];
  const checksums=Object.fromEntries(inputs.map(path=>[path,createHash('sha256').update(readFileSync(local(path))).digest('hex')]));
  writeFileSync(local('EXPERIMENT_MANIFEST.json'),JSON.stringify({schema_version:'1.0',scope:'simulated',node_version:process.version,
    model_version:parameters.model_version,profile_id:parameters.profile_id,parameter_sha256:checksums[inputs[0]],
    integrator:'backward Euler piecewise enthalpy; constrained explicit squeeze',cases:baseline.length,sensitivity_rows:sweep.length,
    sensitivity_hold_s:20,sensitivity_dt_s:.05,checksums_sha256:checksums},null,2)+'\n');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) run();

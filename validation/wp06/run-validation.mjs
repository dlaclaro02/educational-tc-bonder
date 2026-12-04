import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';
import {execute} from '../../control/wp04/validate.mjs';
import {original,simulate,legacy,parameters as material} from '../../models/wp03/experiments.mjs';
import {makeShape,squareScenario} from '../../models/wp03/solder.mjs';
import {defaults,reference,createRun,runBatch,csv,isFault} from '../../simulator/src/v5/run.mjs';
import {scenarios,interventions} from '../../simulator/src/v5/labs.mjs';

const io=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(io(name),'utf8');
const json=name=>JSON.parse(read(name));
const out=(name,data)=>writeFileSync(io(name),typeof data==='string'?data:JSON.stringify(data,null,2)+'\n');
const table=(name,rows)=>out(name,csv(rows));
const protocol=json('validation_protocol.json'), lim=protocol.acceptance;
const config={hardware:json('../../hardware/wp02/hardware_parameters.json'),specimen:material,
  controller:json('../../control/wp04/controller_parameters.json')};
const base={...defaults,seed:protocol.seed,side:protocol.specimen.side,share:protocol.specimen.share,holdSpeed:protocol.specimen.hold_speed_um_s};
const mean=arr=>arr.length?arr.reduce((total,v)=>total+v,0)/arr.length:null;
const rms=arr=>arr.length?Math.sqrt(mean(arr.map(x=>x*x))):null;
const peak=(rows,key)=>rows.length?Math.max(...rows.map(r=>r[key])):null;
const zrange=(rows,key)=>[Math.min(...rows.map(r=>r[key])),Math.max(...rows.map(r=>r[key]))];
function check(id,criterion,actual,pass,evidence,notes='') {
  return {test_id:id,criterion,actual,status:pass===null?'Partial':pass?'Pass':'Fail',evidence,notes};
}
const checks=[];
function baselineRun() {
  const source=read('../../baseline/TC_Bonder_3D_Learn_v0_4_7.html');
  const ctx=vm.createContext({console,performance,addEventListener(){}});ctx.window=ctx;
  vm.runInContext(source.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
  return vm.runInContext(`(()=>{
    const t=TCBThermal.simulate({headSetC:320,stageSetC:100,bondTimeS:20});
    const p=TCBPhysicalBonding.simulate(t.samples,10);
    state.gap=0;state.step=4;state.forceTarget=10;state.force=0;
    return t.samples.map((x,i)=>{
      if(i)tickLogic(.05);
      return {hold_s:x.t,tool_boundary_k:x.head+273.15,chuck_boundary_k:x.stage+273.15,
        joint_k:x.joint+273.15,force_display_n:state.force,liquid_fraction:x.liquidFraction,solder_h_m:p.samples[i].hUm*1e-6};
    });
  })()`,ctx);
}
const refInput={id:'reference',head:320,stage:100,force:10,time:20};
const oldTrace=baselineRun(), old=original(refInput);
const same=simulate({dt:.05,history:true}), newV5=runBatch(config,reference,'replay-v5').log();
const layout=squareScenario(base.side,base.share,material.geometry.specimen.bump_pitch_m);
const changedLayout=simulate({scenario:layout,dt:.05,history:true});
const modern=newV5.result;
table('data/VERSION_HOLD_TRACES.csv',[
  ...oldTrace.map(r=>({case_id:'v47',...r})),
  ...same.history.map(r=>({case_id:'v5_matched_50ms',hold_s:r.t_s,tool_boundary_k:r.head_surface_k,joint_k:r.joint_k,liquid_fraction:r.liquid_fraction,solder_h_m:r.solder_h_m})),
  ...newV5.timeseries.filter(r=>r.phase==='HOLD').map(r=>({case_id:'v5_release_reference',hold_s:r.hold_elapsed_s,tool_boundary_k:r.specimen_head_k,
    joint_k:r.joint_k,liquid_fraction:r.liquid_fraction,solder_h_m:r.solder_h_m,force_contact_n:r.force_contact_n}))
]);
out('data/REFERENCE_V5_EVENTS.json',newV5.events);
const kpi=[];
for(const [field,unit] of Object.entries({peak_joint_k:'K',melt_onset_s:'s',first_full_melt_s:'s',molten_time_s:'s',final_height_m:'m',
  compression:'fraction',max_diameter_final_m:'m',clearance_final_m:'m',risk_class:'category'})) {
  kpi.push({domain:'specimen',metric:field,unit,v47:old[field],v5_matched_50ms:same.result[field],v5_release_reference:modern[field],
    changed_array_50ms:changedLayout.result[field],comparison_basis:'Same 320/100 C; 10 N; 20 s. Matched uses legacy 2000 × 0.05; changed array uses 36 × 1.'});
}
for(const [metric,unit,before,after,basis] of [
  ['HMI displayed force peak','N',peak(oldTrace,'force_display_n'),'N/A','v5 actual and measured force have separate channels'],
  ['maximum actual model contact force','N','N/A',modern.peak_force_n,'v4.7 display interpolation only; v5 Reference WP03 prescribed 10 N is separate from plant force'],
  ['step progression','sequence','PICKUP / ALIGN / APPROACH / CONTACT / BOND / HOLD / COOL / RELEASE',
   newV5.events.filter(e=>e.event_type==='transition').map(e=>e.phase_to).join(' / '),'Browser and event trace'],
  ['CSV/JSON Run export','feature','N/A','Run history, seed, preset, results and event export','Browser'],
  ['Emergency stop/reset','feature','Pause toggle','Latched, ACK, Recover, Reset and fresh Start','Browser plus command zero and state checks']
])kpi.push({domain:'system',metric,unit,v47:before,v5_release_reference:after,comparison_basis:basis});
table('KPI_COMPARISON.csv',kpi);
checks.push(check('V-01','Legacy model replay: Δpeak <1e-4 K and Δheight <0.001 µm at matched settings',
  'Δpeak '+Math.abs(old.peak_joint_k-same.result.peak_joint_k)+' K; Δh '+Math.abs(old.final_height_m-same.result.final_height_m)*1e6+' µm',
  Math.abs(old.peak_joint_k-same.result.peak_joint_k)<1e-4&&Math.abs(old.final_height_m-same.result.final_height_m)<1e-9,'KPI_COMPARISON.csv'));

const convergence=[.1,.05,.025,.0125,.00625,.003125].map(dt=>{
  const x=simulate({dt,scenario:layout,history:true});
  const r=x.result;
  return {dt_s:dt,full_s:r.first_full_melt_s,onset_s:r.melt_onset_s,height_m:r.final_height_m,
    energy_j:r.energy_residual_j,energy_relative:Math.abs(r.energy_residual_j)/(Math.abs(r.heat_head_j)+Math.abs(r.heat_stage_j)),
    beta_min:Math.min(...x.history.map(s=>s.liquid_fraction)),beta_max:Math.max(...x.history.map(s=>s.liquid_fraction)),
    minimum_height_m:Math.min(...x.history.map(s=>s.solder_h_m)),peak_step_residual_j:x.peakResidual};
});
table('data/PHYSICAL_CONVERGENCE.csv',convergence);
const fine=convergence.at(-1), second=convergence.at(-2);
const heightError=Math.abs(second.height_m-fine.height_m)*1e6,meltError=Math.abs(second.full_s-fine.full_s);
checks.push(check('M-01','SI limits, numerical shape and liquid fraction bounds','All six steps; 0≤β≤1; h≥12 µm',
  convergence.every(r=>r.beta_min>=0&&r.beta_max<=1&&r.minimum_height_m>=12e-6),'data/PHYSICAL_CONVERGENCE.csv; evidence/node-regression.log'));
checks.push(check('M-02','Last two dt: Δh ≤0.01 µm and Δfull melt ≤0.005 s',{height_error_um:heightError,melt_error_s:meltError},
  heightError<=lim.convergence_height_difference_um&&meltError<=lim.convergence_melt_crossing_s,'data/PHYSICAL_CONVERGENCE.csv'));
const shape=makeShape(material);
const errVolume=[12,14,18,21.6,27,30].map(hum=>{
  const h=hum*1e-6,profile=shape.profile(h),segments=8192;
  let v=0;
  for(let i=0;i<segments;i++)v+=Math.PI*(profile.radius_edge_m+profile.bulge_m*Math.sin(Math.PI*(i+.5)/segments))**2*h/segments;
  return {height_m:h,analytic_volume_m3:shape.volume,quadrature_volume_m3:v,relative_error:Math.abs(v/shape.volume-1)};
});
table('data/VOLUME_QUADRATURE.csv',errVolume);
checks.push(check('M-03','Energy closure ≤1e-6 of absolute boundary heat; volume deviation ≤1e-6',
  {energy:peak(convergence,'energy_relative'),volume:peak(errVolume,'relative_error')},
  peak(convergence,'energy_relative')<=lim.energy_relative&&peak(errVolume,'relative_error')<=lim.volume_relative,
  'data/PHYSICAL_CONVERGENCE.csv; data/VOLUME_QUADRATURE.csv'));

const sweep=[], recipeRuns=new Map();
function sweepGroup(group,setup,profile) {
  for(const head of setup.head_c)for(const force of setup.force_n)for(const hold of [].concat(setup.hold_s)){
    const id=group+'-'+head+'-'+force+'-'+hold;
    const run=runBatch(config,{...base,profile,head,force,stage:setup.stage_c,hold,warmup:setup.warmup_s},id);
    const {scenario,reasons,fault_codes,...result}=run.summary();
    const row={...result,group,boundary_profile:profile,head_c:head,stage_c:setup.stage_c,force_n:force,hold_s:hold,
      full_melt:Number.isFinite(result.first_full_melt_s),eligible:result.phase==='COMPLETE'&&result.risk_class==='candidate',
      fault_codes:fault_codes?.join('|'),reasons:reasons?.join('|')};
    if(group==='candidate_search'&&row.eligible)recipeRuns.set(id,run.log());
    sweep.push(row);
  }
}
sweepGroup('screen',protocol.controlled_sweep,'boundary');
sweepGroup('candidate_search',protocol.candidate_search,'boundary');
sweepGroup('plant_screen',protocol.plant_search,'plant');
table('PROCESS_WINDOW_RESULTS.csv',sweep);
const ranked=sweep.filter(r=>r.eligible&&r.group==='candidate_search').sort((a,b)=>a.cycle_s-b.cycle_s||
  b.clearance_final_m-a.clearance_final_m||a.heater_energy_j-b.heater_energy_j);
if(!ranked.length)throw Error('No candidate within specified boundary study');
const best=ranked[0], bestLog=recipeRuns.get(best.run_id);
function recipeRow(role,log,config) {
  const {scenario,reasons,...r}=log.result;
  return {role,head_c:config.head,stage_c:config.stage,force_n:config.force,hold_s:config.hold,full_melt:Number.isFinite(r.first_full_melt_s),...r};
}
const matched=runBatch(config,{...base,profile:'boundary',head:320,stage:100,force:10,hold:20,warmup:0},'reference-matched').log();
const optimizedSettings=bestLog.manifest.settings;
table('RECIPE_COMPARISON.csv',[recipeRow('legacy_reference_replay',newV5,reference),
  recipeRow('same_model_reference',matched,matched.manifest.settings),recipeRow('optimized_candidate',bestLog,optimizedSettings)]);
table('data/RECIPE_TRACES.csv',[...matched.timeseries.map(r=>({role:'same_model_reference',...r})),
  ...bestLog.timeseries.map(r=>({role:'optimized_candidate',...r}))]);
const realCandidates=sweep.filter(r=>r.eligible&&r.group==='plant_screen');
checks.push(check('O-01','Actual computed 2D grid has one or more candidates at prescribed boundary',
  'screen '+sweep.filter(r=>r.group==='screen'&&r.eligible).length+'/81; search '+ranked.length+'/45',true,'PROCESS_WINDOW_RESULTS.csv; RECIPE_COMPARISON.csv'));
checks.push(check('O-02','At least one candidate under the scanned WP02 plant conditions',
  realCandidates.length+'/25',realCandidates.length>0,'PROCESS_WINDOW_RESULTS.csv','Plant applicability gate. Designated boundary candidate does not meet this gate.'));

const definitions=json('../../control/wp04/control_test_cases.json').cases;
const ctl={}, rowsCtl=[], tracesCtl=[], coreEvents=[];
for(const c of definitions) {
  const execution=execute(c);
  ctl[c.id]=execution;
  const rows=execution.trace;
  tracesCtl.push(...rows.map(r=>({case_id:c.id,...r})));
  coreEvents.push(...execution.events.map(e=>({case_id:c.id,...e})));
  const hold=rows.filter(r=>r.phase==='HOLD'), last=hold.at(-1);
  const tail=hold.filter(r=>r.hold_elapsed_s>= (last?.hold_elapsed_s??1)*(1-lim.tail_fraction));
  const thermal=rows.filter(r=>r.t_s>=500&&r.t_s<=620);
  const approach=rows.filter(r=>['APPROACH','CONTACT','PREPARE'].includes(r.phase));
  const band=hold.findLastIndex(r=>Math.abs(r.force_contact_n-10)>.3);
  const settling=hold[band+1];
  const plateau=hold.filter(r=>r.hold_elapsed_s>8);
  rowsCtl.push({case_id:c.id,target_head_k:c.head_k??413.15,force_target_n:10,kind:c.kind,mode:c.mode,
    approach_speed_um_s:1e6*(c.speed_m_s??.00005),delay_s:c.delay_s??.04,force_offset_n:c.offset_n??0,
    heater_efficiency:c.efficiency??1,draw_w:c.draw_w??0,peak_sampled_approach_n:peak(approach,'force_contact_n'),
    exact_tick_approach_peak_n:execution.metrics.approach_peak_n,
    peak_sampled_hold_n:peak(hold,'force_contact_n'),head_tail_bias_k:mean(tail.map(r=>(c.head_k??413.15)-r.head_heater_k)),
    force_tail_bias_n:mean(tail.map(r=>10-r.force_contact_n)),disturbance_tracking_rmse_k:thermal.length&&c.kind==='thermal'?rms(thermal.map(r=>r.head_set_k-r.head_heater_k)):null,
    all_hold_rmse_n:rms(hold.map(r=>r.force_set_n-r.force_contact_n)),plateau_rmse_n:rms(plateau.map(r=>r.force_set_n-r.force_contact_n)),
    settling_to_10_n_s:settling&&last.t_s-settling.t_s>=1?settling.hold_elapsed_s:null,
    end_t_s:rows.at(-1).t_s,end_phase:rows.at(-1).phase,fault_code:execution.events.find(e=>e.event_type==='interlock')?.code,
    limits:[...zrange(rows,'p_head_w')].join('|')});
}
table('data/CONTROL_RECALCULATED.csv',rowsCtl);
table('data/CONTROL_TRACES.csv',tracesCtl);
table('data/CONTROL_EVENTS.csv',coreEvents);
const metric=id=>rowsCtl.find(r=>r.case_id===id);
const controlRow=(id,criterion,actual,pass,notes='')=>checks.push(check(id,criterion,actual,pass,'data/CONTROL_RECALCULATED.csv; data/CONTROL_TRACES.csv; data/CONTROL_EVENTS.csv',notes));
const nom=metric('force_nominal'), ol=metric('force_open');
controlRow('C-01','Nominal HOLD final 25% |mean head error| ≤2 K',nom.head_tail_bias_k,Math.abs(nom.head_tail_bias_k)<=lim.tail_head_abs_mean_k);
controlRow('C-02','Nominal HOLD final 25% |mean force error| ≤0.5 N and lower RMSE than open loop',
  {signed_bias_n:nom.force_tail_bias_n,closed_rmse_n:nom.all_hold_rmse_n,open_rmse_n:ol.all_hold_rmse_n},
  Math.abs(nom.force_tail_bias_n)<=.5&&nom.all_hold_rmse_n<ol.all_hold_rmse_n);
const distCL=metric('thermal_closed').disturbance_tracking_rmse_k,distOL=metric('thermal_open').disturbance_tracking_rmse_k;
controlRow('C-03','Under 18 W loss, matched closed-loop temperature RMSE < open-loop', {cl:distCL,ol:distOL},distCL<distOL);
controlRow('C-04','20, 50, 100 µm/s cause monotonic approach peak under fixed delay',
  ['force_slow','force_nominal','force_fast'].map(id=>metric(id).exact_tick_approach_peak_n),
  metric('force_slow').exact_tick_approach_peak_n<nom.exact_tick_approach_peak_n&&nom.exact_tick_approach_peak_n<metric('force_fast').exact_tick_approach_peak_n);
controlRow('C-05','120 ms increases approach peak compared with 40 ms',
  metric('force_delay').exact_tick_approach_peak_n,metric('force_delay').exact_tick_approach_peak_n>nom.exact_tick_approach_peak_n);
controlRow('C-06','A 0.25 N sensor bias produces 0.20–0.30 N signed actual-force error',
  metric('force_offset').force_tail_bias_n,Math.abs(metric('force_offset').force_tail_bias_n-.25)<.05);
const early=r=>r.find(x=>x.t_s>=250).head_heater_k;
const derated=early(ctl.thermal_derated.trace), nominal=early(ctl.thermal_nominal.trace);
controlRow('C-07','64% power causes at least 5 K lower temperature at 250 s',nominal-derated,nominal-derated>=5);
const gain=metric('force_pid');
controlRow('C-08','Alternate force PID yields a distinct transient and remains within the 20 N virtual limit',
  {nominal_settle_s:nom.settling_to_10_n_s,alternate_settle_s:gain.settling_to_10_n_s},
  Math.abs(nom.settling_to_10_n_s-gain.settling_to_10_n_s)>0.01 && gain.peak_sampled_hold_n<20);
const off=metric('drift_off'),on=metric('drift_on');
controlRow('C-09','Compensation reduces post-8 s HOLD RMSE; full-HOLD trade-off recorded',
  {plateau_off:off.plateau_rmse_n,plateau_on:on.plateau_rmse_n,all_off:off.all_hold_rmse_n,all_on:on.all_hold_rmse_n},
  on.plateau_rmse_n<off.plateau_rmse_n);
for(const [id,code] of [['overtemp','OVERTEMP_HEAD'],['excessive_force','OVERFORCE'],['estop_recovery','E_STOP']]) {
  const x=ctl[id],tr=x.events.find(e=>e.event_type==='interlock');
  const safe=x.trace.find(r=>r.tick===tr.tick+1);
  const valid=tr.code===code&&safe?.p_head_w===0&&safe.p_stage_w===0&&safe.z_cmd_m_s===0;
  controlRow('C-'+({overtemp:'10',excessive_force:'11',estop_recovery:'12'}[id]),code+' forces thermal and position output zero within one 10 ms tick',
    {code:tr.code,trip_s:tr.t_s,safe_sample_s:safe?.t_s},valid);
}
const events=ctl.estop_recovery.events;
controlRow('C-13','No immediate restart; explicit recovery, reset then new run ID',
  events.filter(e=>['RECOVERY_AUTHORIZED','RESET_CONFIRMED','START'].includes(e.code)).map(e=>[e.code,e.t_s,e.run_id]),
  events.some(e=>e.code==='RESET_CONFIRMED'&&e.t_s>=13)&&events.some(e=>e.code==='START'&&e.run_id.endsWith('restart')));

function trial(configForRun,id) {
  const run=createRun(config,configForRun,id);
  for(let i=0;i<190000;i++){const row=run.auto();if(row.phase==='COMPLETE'||isFault(row))return run;}
  throw Error('Troubleshooting trial did not finish '+id);
}
function recover(run) {
  run.acknowledge();
  const repaired={head_efficiency:1,force_offset_n:0,vacuum_loss:false};
  for(let i=0;i<150000;i++){
    if(isFault(run.row))run.recover(repaired);
    if(run.row.phase==='RECOVERY'&&run.row.z_down_m===0)run.reset(repaired);
    if(run.row.phase==='IDLE')return true;
    run.step(repaired);
  }
  return false;
}
const faultRows=[], faultTraces=[], faultEvents=[];
for(const id of ['01','03','04']){
  const d=scenarios.find(x=>x.id===id), s={...base,...d.patch};
  const a=trial(s,'trouble-'+id+'-before');
  const before=a.log(), recovered=isFault(a.row)?recover(a):null;
  const repair=interventions[d.fix];
  const after=trial({...s,...repair.patch},'trouble-'+id+'-after').log();
  for(const [role,log] of [['injected',before],['recovered',a.log()],['retest',after]]){
    faultTraces.push(...log.timeseries.map(r=>({case_id:id,role,...r})));
    faultEvents.push(...log.events.map(e=>({case_id:id,role,...e})));
  }
  const column=id==='01'?'head_heater_k':id==='03'?'force_contact_n':'force_meas_n';
  const values=log=>id==='01'?Math.abs(413.15-mean(log.timeseries.filter(r=>r.phase==='HOLD').slice(-20).map(r=>r[column])))
    : id==='03'?log.result.peak_force_n:Math.abs(log.timeseries.find(r=>r.active_fault_code)?.force_meas_n??log.timeseries[2].force_meas_n);
  const v1=values(before),v2=values(after), code=before.events.find(e=>e.event_type==='interlock')?.code??'ADVISORY';
  const pass=(recovered!==false)&&v2<v1&&after.result.phase==='COMPLETE';
  faultRows.push({case_id:id,injection:JSON.stringify(d.patch),symptom:code,diagnosis:d.title,corrective_action:repair.label,
    recovery:recovered===null?'N/A · advisory':recovered?'ACK / Recover / Reset → IDLE':'failed',
    before_value:v1,after_value:v2,measure:id==='01'?'heater tail absolute error, K':id==='03'?'peak actual contact load, N':'unloaded measured offset magnitude, N',
    retest_phase:after.result.phase,status:pass?'Pass':'Fail',legacy:'N/A · no equivalent injection or protection'});
  checks.push(check('D-'+id,'Symptom quantified; recovery if latched; fresh retest improves selected metric',{v1,v2,recovered},pass,
    'FAULT_RECOVERY_RESULTS.csv; data/FAULT_*'));
}
table('FAULT_RECOVERY_RESULTS.csv',faultRows);
table('data/FAULT_TRACES.csv',faultTraces);
table('data/FAULT_EVENTS.csv',faultEvents);
table('data/AUTOMATED_CHECKS.csv',checks);
out('evidence/analysis-summary.json',{windowCandidates:sweep.filter(r=>r.group==='screen'&&r.eligible).length,
  searchCandidates:ranked.length,plantCandidates:realCandidates.length,chosen:best,checks});
console.log('Runs complete:',sweep.length,'grid cases,',rowsCtl.length,'control cases,',faultRows.length,'diagnostic cases');

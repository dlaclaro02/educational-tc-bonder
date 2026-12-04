import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {createMachine} from './machine.mjs';
import {squareScenario} from '../../models/wp03/solder.mjs';
const at=name=>new URL(name,import.meta.url);
const json=name=>JSON.parse(readFileSync(at(name),'utf8'));
const config=json('controller_parameters.json'), tests=json('control_test_cases.json');
const hardware=json('../../hardware/wp02/hardware_parameters.json');
const specimenParameters=json('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json');
const scenario=squareScenario(6,1,specimenParameters.geometry.specimen.bump_pitch_m);
const dt=config.control.period_s;
const rms=x=>x.length?Math.sqrt(x.reduce((a,b)=>a+b*b,0)/x.length):null;
const mean=x=>x.length?x.reduce((a,b)=>a+b,0)/x.length:null;
function metrics(rows,start,target,key,initial,tolerance,settleEarliest=start) {
  if(!rows.length) return {};
  const threshold=q=>initial+(target-initial)*q;
  const low=rows.find(x=>x[key]>=threshold(.1)),high=rows.find(x=>x[key]>=threshold(.9));
  let out=-1;
  for(let i=0;i<rows.length;i++) if(Math.abs(rows[i][key]-target)>tolerance) out=i;
  const candidate=rows.slice(out+1).find(x=>x.t_s>=settleEarliest);
  const settled=(candidate && rows.at(-1).t_s-candidate.t_s>=1)?candidate.t_s-start:null;
  const tail=rows.filter(x=>x.t_s>=rows.at(-1).t_s-Math.min(20,(rows.at(-1).t_s-start)*.2));
  return {rise_s:low&&high?high.t_s-low.t_s:null,settle_s:settled,overshoot:Math.max(0,rows.reduce((v,x)=>Math.max(v,x[key]),-Infinity)-target),
    tail_error:mean(tail.map(x=>target-x[key])),target_rmse:rms(rows.map(x=>target-x[key]))};
}
function columns(prefix,o) {return Object.fromEntries(Object.entries(o).map(([k,v])=>[prefix+'_'+k,v]));}
function csv(file,rows) {
  const keys=[...new Set(rows.flatMap(x=>Object.keys(x)))];
  const esc=value=>'"'+String(typeof value==='number' ? Number(value.toPrecision(11)) : value??'').replaceAll('"','""')+'"';
  writeFileSync(at(file),[keys.join(','),...rows.map(o=>keys.map(k=>esc(o[k])).join(','))].join('\n')+'\n');
}
function faultInput(c,t) {
  if(t+1e-9<c.fault_at_s) return {};
  switch(c.fault) {
    case 'estop': return {estop:t<9};
    case 'overtemp': return {head_bias_k:300};
    case 'heater': return {head_efficiency:0};
    case 'offset': return {force_offset_n:.6};
    case 'sensor': return {force_sensor_failure:true};
    case 'vacuum': return {vacuum_loss:true};
    case 'stall': return {motion_stall:true};
    case 'unexpected': return {};
    default: return {};
  }
}
export function execute(c) {
  const parameters=structuredClone(config);
  if(c.head_pid) Object.assign(parameters.control.head_pid,c.head_pid);
  if(c.force_pid) Object.assign(parameters.control.force_pid,c.force_pid);
  if(c.speed_m_s) parameters.control.approach_speed_m_s=c.speed_m_s;
  if(c.delay_s) parameters.plant.force_sensor.delay_s=c.delay_s;
  if(c.fault==='unexpected') parameters.plant.initial_gap_m=12e-6;
  const recipe={...config.recipe_defaults,head_set_k:c.head_k??config.recipe_defaults.head_set_k,hold_s:c.hold_s??config.recipe_defaults.hold_s};
  const m=createMachine({hardware,specimenParameters,scenario,parameters,recipe,mode:c.mode,seed:tests.seed});
  const trace=[], log=[], every=c.kind==='thermal'?100:20;
  let prior=m.snapshot(), safeCommandS=null, physicalTripS=null;
  if(c.kind!=='fault') log.push(prior);
  const end=Math.round(c.duration_s/dt);
  for(let i=0;i<end;i++) {
    const t=i*dt;
    const input={head_efficiency:c.efficiency??1,head_heat_draw_w:t>=500&&t<620?c.draw_w??0:0,
      force_offset_n:c.offset_n??0,...faultInput(c,t)};
    if(i===0) Object.assign(input,{action:'start',run_id:c.id});
    if((c.approach_at_s!==undefined||c.fault==='unexpected')&&prior.phase==='PICKUP') input.action='pick';
    if(prior.phase==='ALIGN'&&t>=c.approach_at_s) input.action='approach';
    if(c.fault==='alignment') input.align_x_m=8e-6;
    if(prior.phase==='PREPARE') input.action='hold';
    if(prior.phase==='RELEASE') input.action='release';
    if(c.fault==='estop') {
      if(t===8.2) input.action='reset';
      if(t===9.1) input.action='recover';
      if(t===13) input.action='reset';
      if(t===14) Object.assign(input,{action:'start',run_id:c.id+'-restart'});
    }
    const row=m.step(input);
    if(c.force_guard_test&&physicalTripS===null&&row.force_contact_n>=parameters.safety.max_force_n) physicalTripS=row.t_s;
    const safe=['EMERGENCY_STOP','FAULT_LATCHED'].includes(row.phase);
    if(safe&&safeCommandS===null&&row.p_head_w===0&&row.p_stage_w===0&&row.z_cmd_m_s===0) safeCommandS=t;
    const active=row.phase==='HOLD'||row.phase==='APPROACH'||row.phase==='CONTACT'||row.phase==='PREPARE';
    if(active) trace.push(row);
    if(i%every===0||row.phase!==prior.phase||i===end-1||
       (['APPROACH','CONTACT'].includes(row.phase)&&i%2===0)) log.push(row);
    prior=row;
    if(row.phase==='COMPLETE')break;
  }
  const events=m.events(), hold=trace.filter(x=>x.phase==='HOLD');
  const first=events.find(x=>x.event_type==='interlock');
  const approach=trace.filter(x=>['APPROACH','CONTACT','PREPARE'].includes(x.phase));
  const head=c.kind==='thermal'?metrics(log,0,recipe.head_set_k,'head_heater_k',hardware.plant.thermal.ambient_k,2,c.draw_w?620:0):{};
  const stage=c.kind==='thermal'?metrics(log,0,recipe.stage_set_k,'stage_surface_k',hardware.plant.thermal.ambient_k,1):{};
  const plateau=hold.filter(x=>x.hold_elapsed_s>8);
  const force=hold.length?metrics(hold,hold[0].t_s-dt,recipe.force_set_n,'force_contact_n',sCapture(),.3):{};
  const peak=rows=>rows.length?rows.reduce((v,x)=>Math.max(v,x.force_contact_n),0):null;
  const result=m.result();
  return {trace:log,events,result,metrics:{case_id:c.id,kind:c.kind,mode:c.mode,scope:'simulated',
    ...columns('head',head),...columns('stage',stage),...columns('force',force),
    head_disturbance_tracking_rmse_k:c.kind==='thermal'&&c.draw_w?rms(log.filter(x=>x.t_s>=500&&x.t_s<=620).map(x=>x.head_heater_k-x.head_set_k)):null,
    approach_peak_n:peak(approach),hold_peak_n:peak(hold),
    hold_ramp_tracking_rmse_n:rms(hold.map(x=>x.force_contact_n-x.force_set_n)),
    plateau_tracking_rmse_n:rms(plateau.map(x=>x.force_contact_n-x.force_set_n)),
    drift_change_m:hold.length?hold.at(-1).thermal_gap_m-hold[0].thermal_gap_m:null,
    drift_estimate_rmse_m:rms(hold.map(x=>x.thermal_gap_m-x.thermal_gap_est_m)),
    final_phase:prior.phase,fault_code:first?.code??null,first_trip_s:first?.t_s??null,
    detection_latency_s:first?first.t_s-(physicalTripS??c.fault_at_s??first.t_s):null, limit_crossing_s:physicalTripS,safe_output_s:safeCommandS,
    trip_to_safe_output_s:first&&safeCommandS!==null?safeCommandS-first.t_s:null,
    risk_class:result?.risk_class??null,peak_joint_k:result?.peak_joint_k??null,height_m:result?.final_height_m??null}};
}
function sCapture() {return config.safety.contact_capture_n;}
function legacy() {
  const html=readFileSync(at('../../baseline/TC_Bonder_3D_Learn_v0_4_7.html'),'utf8');
  const sandbox=vm.createContext({console,performance,addEventListener(){}});sandbox.window=sandbox;
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],sandbox);
  return vm.runInContext(`(()=>{
    state.gap=0;state.step=4;state.forceTarget=10;state.force=0;state.vZ=.05;
    const rows=[]; const thermal=TCBThermal.simulate({headSetC:320,stageSetC:100,bondTimeS:20});
    for(let i=1;i<=400;i++){
      tickLogic(.05);
      const x=thermal.samples[i];
      rows.push({t_s:x.t,head_prescribed_k:x.head+273.15,stage_prescribed_k:x.stage+273.15,
        joint_k:x.joint+273.15,force_display_n:state.force,formula_contact_hint_n:predictedExtraForceN()});
    }return rows;
  })()`,sandbox);
}
if(process.argv[1]?.endsWith('validate.mjs')) {
  const rows=[],traces=[],events=[],results=[];
  for(const c of tests.cases) {
    const x=execute(c); rows.push(x.metrics);traces.push(...x.trace.map(r=>({case_id:c.id,...r})));
    events.push(...x.events.map(r=>({case_id:c.id,...r})));
    results.push({case_id:c.id,result:x.result});
  }
  const original=legacy();
  csv('LEGACY_V47_REPLAY.csv',original);
  rows.push({case_id:'v47_legacy',kind:'baseline',mode:'prescribed_display',scope:'original_code_replay',
    peak_joint_k:original.at(-1).joint_k,final_phase:'HOLD'});
  csv('CONTROL_VALIDATION_RESULTS.csv',rows);
  csv('CONTROL_TRACES.csv',traces);
  csv('CONTROL_EVENTS.csv',events);
  writeFileSync(at('CONTROL_PROCESS_RESULTS.json'),JSON.stringify(results,null,2)+'\n');
  const sources=['machine.mjs','plant.mjs','controllers.mjs','safety.mjs','validate.mjs','controller_parameters.json','control_test_cases.json',
    '../../hardware/wp02/hardware_parameters.json','../../hardware/wp02/rom.mjs','../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json',
    '../../models/wp03/specimen.mjs','../../models/wp03/solder.mjs','../../models/wp03/thermal.mjs','../../models/wp03/risk.mjs',
    '../../baseline/TC_Bonder_3D_Learn_v0_4_7.html'];
  writeFileSync(at('CONTROL_RUN_MANIFEST.json'),JSON.stringify({schema_version:'1.0',model_version:config.model_version,
    node_version:process.version,scope:'simulated',dt_s:dt,seed:tests.seed,scenario_id:scenario.scenario_id,
    checksums_sha256:Object.fromEntries(sources.map(name=>[name,createHash('sha256').update(readFileSync(at(name))).digest('hex')]))},null,2)+'\n');
}

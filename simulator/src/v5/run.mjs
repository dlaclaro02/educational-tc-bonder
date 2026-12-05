import {createMachine} from '../../../control/wp04/machine.mjs';
import {squareScenario} from '../../../models/wp03/solder.mjs';

export const limits = {
  plant:{head:[25,299],stage:[25,99],force:[1,18],hold:[1,180]},
  candidate:{head:[25,295],stage:[25,98],force:[1,18],hold:[1,180]},
  boundary:{head:[250,350],stage:[50,150],force:[6,14],hold:[10,30]},
  reference:{head:[320,320],stage:[100,100],force:[10,10],hold:[20,20]}
};
export const defaults = {profile:'plant',head:140,stage:80,force:10,hold:35,speed:50,ramp:.4,
  delay:0,noise:1,draw:0,efficiency:1,offset:0,seed:42,warmup:440,mode:'closed_loop',
  side:6,share:1,holdSpeed:.6};
export const tunedHead = {head_kp:10,head_ki:.008,head_kd:5};
export const candidateRecipe = {profile:'candidate',head:295,stage:98,force:6,hold:15,warmup:1100,ramp:.8,...tunedHead};
export const reference = {...defaults,profile:'reference',head:320,stage:100,hold:20,warmup:0};
export const faultStates = ['FAULT_LATCHED','EMERGENCY_STOP'];
export const isFault = row => faultStates.includes(row.phase);
export const celsius = k => Number.isFinite(k)?k-273.15:null;

function bounded(settings,name,min,max) {
  const value=settings[name];
  if(!Number.isFinite(value)||value<min||value>max) throw new RangeError(name+' · '+min+'–'+max);
}
export function validateSettings(value) {
  const s={...defaults,...value}, range=limits[s.profile];
  if(!range) throw new RangeError('Boundary profile');
  for(const name of Object.keys(range)) bounded(s,name,...range[name]);
  for(const [name,min,max] of [['speed',10,100],['ramp',.03,5],['delay',0,2],['noise',0,3],['draw',0,50],
      ['efficiency',0,1],['offset',-1,1],['seed',0,4294967295],['warmup',0,s.profile==='candidate'?1200:850],
      ['side',4,6],['share',0,1],['holdSpeed',.1,2]]) bounded(s,name,min,max);
  if(!Number.isInteger(s.seed)||!Number.isInteger(s.side)||
    !['open_loop','closed_loop','closed_loop_comp'].includes(s.mode)) throw new RangeError('Mode, seed or layout');
  for(const loop of ['head','stage','force']) for(const gain of ['kp','ki','kd']) {
    const key=loop+'_'+gain;
    if(s[key]!==undefined) bounded(s,key,0,loop==='force'?.001:200);
  }
  return s;
}
export function createRun(config, input, id='run-001') {
  let settings=validateSettings(input.profile==='candidate'?{...candidateRecipe,...input}:input);
  const candidate=settings.profile==='candidate';
  const hardware=candidate?config.candidateHardware:config.hardware;
  if(!hardware)throw new RangeError('Candidate plant is unavailable in this deployment');
  const initialSettings={...settings};
  const parameters=structuredClone(config.controller), material=structuredClone(config.specimen);
  if(candidate) {
    const park=hardware.park_gap_m;
    const stroke=hardware.plant.z.stroke_max_m;
    if(!Number.isFinite(park)||!Number.isFinite(stroke)||park<=0||park>=stroke)throw new RangeError('Invalid candidate axis envelope');
    parameters.plant.axis_max_m=stroke;
    parameters.safety.timeouts_s.ALIGN=hardware.operating_envelope.align_timeout_s;
    parameters.control.stage_pid.ki=hardware.operating_envelope.stage_ki;
    parameters.plant.initial_gap_m=park;
  }
  for(const loop of ['head','stage','force']) {
    const sensor=parameters.plant[loop+'_sensor'];
    sensor.delay_s+=settings.delay;
    sensor.noise_amplitude*=settings.noise;
    for(const gain of ['kp','ki','kd']) if(settings[loop+'_'+gain]!==undefined) parameters.control[loop+'_pid'][gain]=settings[loop+'_'+gain];
  }
  parameters.control.approach_speed_m_s=settings.speed*1e-6;
  parameters.control.temperature_ramp_k_s=settings.ramp;
  material.plant.z.hold_speed_max_m_s=settings.holdSpeed*1e-6;
  const legacy={scenario_id:'legacy_v47_replay',legacy_count:2000,load_share:.05};
  let scenario=settings.profile==='reference'?legacy:squareScenario(settings.side,settings.share,material.geometry.specimen.bump_pitch_m);
  const kelvin=c=>c+273.15;
  const recipe=s=>({head_set_k:kelvin(['candidate','plant'].includes(s.profile)?s.head:140),stage_set_k:kelvin(['candidate','plant'].includes(s.profile)?s.stage:80),
    force_set_n:s.force,hold_s:s.hold});
  function boundary(row,t,coolTime) {
    if(settings.profile==='plant'||settings.profile==='candidate')return row;
    const stage=settings.stage, head=settings.head;
    const hot=stage+(head-stage)*(-Math.expm1(-Math.min(t,settings.hold)/3));
    if(row.phase==='COOL') {
      return {...row,head_surface_k:kelvin(25+(hot-25)*Math.exp(-coolTime/3)),
        stage_surface_k:kelvin(25+(stage-25)*Math.exp(-coolTime/8))};
    }
    return {...row,head_surface_k:kelvin(hot),stage_surface_k:kelvin(stage),
      ...(settings.profile==='reference'?{force_contact_n:settings.force,gap_m:0}:null)};
  }
  const machine=createMachine({hardware,specimenParameters:material,scenario,parameters,
    recipe:recipe(settings),mode:settings.mode,seed:settings.seed,specimenBoundary:boundary});
  const samples=[machine.snapshot()], actions=[], operatorEvents=[];
  let lastEStop=false,lastInputs='';
  let row=samples[0], energy=0, peak=0, approachPeak=0, acknowledged=false;
  function step(command={}) {
    const was=row.phase;
    const {estop:stop=false,...inputs}=command;
    if(stop!==lastEStop){actions.push({tick:row.tick,action:stop?'estop_pressed':'estop_released'});lastEStop=stop;}
    const serialized=JSON.stringify(inputs);
    if(inputs.action||serialized!==lastInputs&&Object.keys(inputs).length)actions.push({tick:row.tick,...inputs});
    lastInputs=serialized;
    row=machine.step({head_efficiency:settings.efficiency,force_offset_n:settings.offset,
      head_heat_draw_w:row.t_s>=Math.max(0,settings.warmup-100)?settings.draw:0,
      vacuum_loss:settings.vacuumAt!==undefined&&row.t_s>=settings.vacuumAt,...command});
    energy+=(row.p_head_actual_w+row.p_stage_actual_w)*machine.dt;
    peak=Math.max(peak,row.force_contact_n);
    if(['APPROACH','CONTACT','PREPARE'].includes(row.phase)) approachPeak=Math.max(approachPeak,row.force_contact_n);
    if(row.tick%10===0||was!==row.phase) samples.push(row);
    return row;
  }
  function autoCommand() {
    if(row.phase==='IDLE') return {action:'start',run_id:id};
    if(row.phase==='PICKUP') return {action:'pick'};
    if(row.phase==='ALIGN'&&row.t_s>=settings.warmup) return {action:'approach'};
    if(row.phase==='PREPARE') return {action:'hold'};
    if(row.phase==='RELEASE') return {action:'release'};
    return {};
  }
  function summary() {
    const result=machine.result();
    return {run_id:id,scenario:structuredClone(scenario),cycle_s:row.t_s,heater_energy_j:energy,
      phase:row.phase,peak_force_n:peak,approach_peak_n:approachPeak,...result,
      time_after_full_melt_s:Number.isFinite(result?.first_full_melt_s)?result.hold_elapsed_s-result.first_full_melt_s:null};
  }
  const loggedEvents=()=>[...machine.events(),...operatorEvents].sort((a,b)=>a.tick-b.tick)
    .map((ev,i)=>({...ev,event_seq:i+1}));
  return {dt:machine.dt,get horizonTicks(){
    const timeouts=parameters.safety.timeouts_s;
    const horizon=settings.warmup+settings.hold+timeouts.COOL+timeouts.RELEASE+timeouts.APPROACH+timeouts.CONTACT+4;
    return Math.ceil(horizon/machine.dt);
  },get settings(){return {...settings};},get row(){return row;},samples,step,
    start(){return step({action:'start',run_id:id});},
    auto(){return step(autoCommand());},
    configure(changes) {
      const modify=Object.fromEntries(Object.entries(changes).filter(([key])=>['head','stage','force','hold','speed'].includes(key)));
      const next=validateSettings({...settings,...modify});
      machine.configure({recipe:recipe(next),approach_speed_m_s:next.speed*1e-6});settings=next;
      actions.push({tick:row.tick,action:'configure',settings:modify});
    },
    loadReference() {
      if(candidate)throw new Error('Start a fresh Learn run to load Reference');
      const next=validateSettings({...settings,...reference,speed:settings.speed,seed:settings.seed});
      machine.configure({recipe:recipe(next),scenario:legacy});
      scenario=legacy;settings=next;
      actions.push({tick:row.tick,action:'reference_loaded',settings:{...next}});
      return {...settings};
    },
    acknowledge(){
      if(isFault(row)&&!acknowledged){
        acknowledged=true;actions.push({tick:row.tick,action:'alarm_ack'});
        operatorEvents.push({run_id:id,tick:row.tick,t_s:row.t_s,event_type:'input',code:'ALARM_ACK',
          phase_from:row.phase,phase_to:row.phase});
      }
    },
    recover(overrides={}){if(acknowledged&&isFault(row))return step({...overrides,action:'recover'});return row;},
    reset(overrides={}){if(acknowledged&&row.phase==='RECOVERY')return step({...overrides,action:'reset'});return row;},
    recentEvents:()=>loggedEvents().slice(-6),
    summary,
    log() {
      const rows=samples.at(-1)?.tick===row.tick?samples.slice():[...samples,row];
      return {manifest:{schema_version:'1.0',simulator_version:config.candidateHardware?'5.0 revision 1':'5.0',scope:'simulated',run_id:id,seed:settings.seed,
        configuration:config.hashes,initial_settings:initialSettings,settings:{...settings},profile_id:settings.profile,hardware_profile_id:hardware.profile_id,control_period_s:machine.dt,scenario},
        actions:[...actions],timeseries:rows,events:loggedEvents(),result:summary()};
    }
  };
}

export function runBatch(config, settings, id) {
  const run=createRun(config,settings,id);
  for(let i=0;i<run.horizonTicks;i++) {
    const row=run.auto();
    if(row.phase==='COMPLETE'||isFault(row))return run;
  }
  throw new Error('Batch simulation exceeded the configured cycle horizon');
}

export function csv(rows) {
  const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))];
  const quote=x=>'"'+String(typeof x==='object'&&x!==null?JSON.stringify(x):x??'').replaceAll('"','""')+'"';
  return [keys.join(','),...rows.map(row=>keys.map(k=>quote(row[k])).join(','))].join('\n')+'\n';
}

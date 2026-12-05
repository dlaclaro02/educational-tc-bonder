import {createSpecimen} from '../../models/wp03/specimen.mjs';
import {createForceController,createThermalController,clip,ramp} from './controllers.mjs';
import {createPlant,createSensor} from './plant.mjs';
import {inspectSafety,LATCHED,PROCESS} from './safety.mjs';

export function createMachine({hardware, specimenParameters, scenario, parameters, recipe={}, mode='closed_loop', seed=42, specimenBoundary=null}) {
  const {control:c,plant:p,safety:s}=structuredClone(parameters);
  let r=Object.freeze({...parameters.recipe_defaults,...recipe});
  let activeScenario=scenario;
  const dt=c.period_s;
  const ambient=hardware.plant.thermal.ambient_k;
  const within=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
  const validRecipe=value=>within(value.head_set_k,ambient,s.max_head_k-1) &&
    within(value.stage_set_k,ambient,s.max_stage_k-1) &&
    within(value.force_set_n,s.contact_capture_n,s.max_force_n-2) && within(value.hold_s,1,180);
  if (!['open_loop','closed_loop','closed_loop_comp'].includes(mode) || dt!==0.01 || !validRecipe(r) ||
    !within(c.approach_speed_m_s,1e-5,p.axis_max_speed_m_s) || !within(c.temperature_ramp_k_s,0.03,5) ||
    !within(c.force_ramp_n_s,0.1,30)) throw new RangeError('WP04 recipe or configuration range');
  const plant=createPlant(hardware,p,dt);
  const headCtrl=createThermalController(c.head_pid,dt,ambient,c.head_feedforward_w_k,plant.headMax);
  const stageCtrl=createThermalController(c.stage_pid,dt,ambient,1/p.stage_r_k_w,p.stage_power_max_w);
  const forceCtrl=createForceController(c.force_pid,dt,plant.stiffness,p.force_speed_m_s);
  const headSensor=createSensor(p.head_sensor,dt,ambient,seed+1);
  const stageSensor=createSensor(p.stage_sensor,dt,ambient,seed+2);
  const loadSensor=createSensor(p.force_sensor,dt,0,seed+3);
  let thermal=plant.initial(), estimate=plant.initial(), z=0, velocity=0;
  let phase='IDLE',tick=0,entered=0,runId=null,previousId=null,vacuum=false;
  let alignment={align_x_m:0,align_y_m:0,align_theta_rad:0};
  let headSet=ambient,stageSet=ambient,forceSet=0,collapse=0;
  let specimen=null, sample=null, result=null, faultCodes=[], watch=null, holdTicks=0;
  let sensors={head:{raw:ambient,measured:ambient},stage:{raw:ambient,measured:ambient},force:{raw:0,measured:0}};
  let commanded={p_head_w:0,p_stage_w:0,z_cmd_m_s:0,saturated:false};
  const events=[];
  const aligned=()=>Math.hypot(alignment.align_x_m,alignment.align_y_m)<=s.align_limit_m &&
    Math.abs(alignment.align_theta_rad)<=s.align_limit_rad;
  const contact=()=>plant.contact(z,plant.thermalGap(thermal),collapse,vacuum);
  function event(event_type,phase_to,code,details={}) {
    events.push({run_id:runId,event_seq:events.length+1,tick,t_s:tick*dt,phase_from:phase,phase_to,event_type,
      code,observed:details.observed??null,limit:details.limit??null,unit:details.unit??null,detail:details.detail??''});
  }
  function enter(next,code='PHASE_CHANGED') {
    event('transition',next,code);
    phase=next; entered=tick;
  }
  function latch(faults) {
    const next=faults.some(f=>f.code==='E_STOP')?'EMERGENCY_STOP':LATCHED.has(phase)?phase:'FAULT_LATCHED';
    for(const failure of faults) {
      if(!faultCodes.includes(failure.code)) {
        event('interlock',next,failure.code,failure);
        faultCodes.push(failure.code);
      }
    }
    if (!LATCHED.has(phase)||phase!==next) enter(next,'SAFE_OUTPUT_OVERRIDE');
    watch=null;
    const empty={peak_joint_k:null,melt_onset_s:null,first_full_melt_s:null,molten_time_s:null,
      max_continuous_molten_s:null,final_height_m:null,max_diameter_final_m:null,clearance_final_m:null,compression:null,evidence_refs:[]};
    result={...(specimen?.result('faulted')??empty),run_id:runId,completion:'faulted',
      risk_class:'not_evaluated',reasons:[],fault_codes:[...faultCodes]};
  }
  function sampleSensors(input) {
    sensors={
      head:headSensor(thermal.head.heater,input.head_bias_k??0,input.temp_sensor_failure),
      stage:stageSensor(thermal.stage,input.stage_bias_k??0,input.stage_sensor_failure),
      force:loadSensor(contact().force,input.force_offset_n??0,input.force_sensor_failure)
    };
  }
  function sensedForSafety(input) {
    const point=contact();
    return inspectSafety({phase,sensors,thermal,force:point.force,position:z,vacuum,gap:point.gap,aligned:aligned()},input,s);
  }
  function coolEnough() {
    return Math.max(thermal.head.heater,thermal.head.tool,sensors.head.measured??Infinity)<=s.release_head_k &&
      Math.max(thermal.stage,sensors.stage.measured??Infinity)<=s.release_stage_k;
  }
  function snapshot() {
    const point=contact();
    return {run_id:runId,tick,t_s:tick*dt,phase,hold_elapsed_s:holdTicks*dt,
      head_set_k:headSet,stage_set_k:stageSet,head_heater_k:thermal.head.heater,head_surface_k:plant.toolSurface(thermal),
      stage_surface_k:thermal.stage,head_sensor_raw_k:sensors.head.raw,head_meas_k:sensors.head.measured,
      stage_sensor_raw_k:sensors.stage.raw,stage_meas_k:sensors.stage.measured,force_set_n:forceSet,
      force_contact_n:point.force,force_sensor_raw_n:sensors.force.raw,force_meas_n:sensors.force.measured,
      z_down_m:z,z_velocity_m_s:velocity,gap_m:point.gap,contact_deformation_m:point.deformation,
      thermal_gap_m:plant.thermalGap(thermal),thermal_gap_est_m:plant.thermalGap(estimate),
      z_compensation_m:mode==='closed_loop_comp'?plant.thermalGap(estimate):0,
      solder_h_m:sample?.solder_h_m??null,solder_dmax_m:sample?.solder_dmax_m??null,bulge_m:sample?.bulge_m??null,
      joint_k:sample?.joint_k??null,liquid_fraction:sample?.liquid_fraction??null,
      specimen_head_k:sample?.head_surface_k??null,specimen_stage_k:sample?.stage_surface_k??null,
      sensor_flags:Object.entries(sensors).filter(([,x])=>x.measured===null).map(([key])=>key).join('|'),
      vacuum_command:vacuum,active_fault_code:faultCodes[0]??null,...commanded};
  }
  function transition(input, faults) {
    const point=contact();
    if(LATCHED.has(phase)) {
      if(input.action==='recover' && !input.estop && coolEnough() && !input.vacuum_loss && !input.motion_stall &&
           faults.every(f=>f.code==='OVERFORCE')) enter('RECOVERY','RECOVERY_AUTHORIZED');
      return;
    }
    if(phase==='RECOVERY') {
      if(input.action==='reset' && faults.length===0 && coolEnough() && z===0 &&
        point.force<=s.release_force_n && Math.abs(sensors.force.measured)<=s.unloaded_offset_n &&
        !input.vacuum_loss && !input.motion_stall &&
        (input.head_efficiency??1)>=0.8 && (input.stage_efficiency??1)>=0.8) {
        enter('IDLE','RESET_CONFIRMED'); vacuum=false; faultCodes=[]; collapse=0; holdTicks=0;
        specimen=null; sample=null; runId=null;
        alignment={align_x_m:0,align_y_m:0,align_theta_rad:0}; headSet=ambient; stageSet=ambient; forceSet=0;
        headCtrl.reset(); stageCtrl.reset(); forceCtrl.reset(); estimate=structuredClone(thermal);
      }
      return;
    }
    if(phase==='IDLE'&&input.action==='start'&&typeof input.run_id==='string'&&input.run_id&&input.run_id!==previousId) {
      runId=input.run_id; previousId=runId; result=null; enter('PICKUP','START');
    } else if(phase==='PICKUP'&&input.action==='pick'&&!input.vacuum_loss) {
      vacuum=true; enter('ALIGN','PICK_CONFIRMED');
    } else if(phase==='ALIGN'&&(input.action==='align'||input.action==='approach')) {
      for(const key of Object.keys(alignment)) if(input[key]!==undefined) alignment[key]=input[key];
      if(!aligned() && input.action==='approach') latch([{code:'ALIGNMENT_FAILURE'}]);
      else if(input.action==='approach') enter('APPROACH');
    } else if(phase==='APPROACH'&&sensors.force.measured>=s.contact_detect_n) {
      forceSet=s.contact_capture_n;
      forceCtrl.reset(forceSet);
      enter('CONTACT','CONTACT_DETECTED');
    } else if(phase==='CONTACT'&&tick-entered>=25&&Math.abs(sensors.force.measured-s.contact_capture_n)<0.3&&point.gap===0) {
      enter('PREPARE','CONTACT_STABLE');
    } else if(phase==='PREPARE'&&input.action==='hold'&&point.gap===0&&aligned()) {
      forceCtrl.reset(s.contact_capture_n);
      const first=specimenInput(point,'HOLD',0);
      specimen=createSpecimen(specimenParameters,activeScenario,{run_id:runId,initial_k:first.stage_surface_k});
      sample=specimen.initialSample(first);
      enter('HOLD','HOLD_STARTED');
    } else if(phase==='HOLD'&&holdTicks>=Math.ceil(r.hold_s/dt-1e-9)) {
      result=specimen.result();
      enter('COOL','HOLD_COMPLETED');
    } else if(phase==='COOL'&&coolEnough()&&Math.max(point.force,Math.abs(sensors.force.measured))<=s.release_force_n&&
      (!specimenBoundary||sample.liquid_fraction<=0.001)) {
      enter('RELEASE','RELEASE_ALLOWED');
    } else if(phase==='RELEASE') {
      if(input.action==='release') vacuum=false;
      if(!vacuum&&z===0&&coolEnough()) enter('COMPLETE','CYCLE_COMPLETED');
    }
  }
  function nextCommands() {
    const enabled=PROCESS.has(phase)&&!['COOL','RELEASE'].includes(phase);
    headSet=enabled?ramp(headSet,r.head_set_k,c.temperature_ramp_k_s*dt):ambient;
    stageSet=enabled?ramp(stageSet,r.stage_set_k,c.temperature_ramp_k_s*dt):ambient;
    const zero={output:0,saturated:false};
    const head=enabled?headCtrl.step(headSet,sensors.head.measured,mode):zero;
    const stage=enabled?stageCtrl.step(stageSet,sensors.stage.measured,mode):zero;
    let motor=zero;
    if(phase==='APPROACH') motor={output:c.approach_speed_m_s,saturated:false};
    if(['CONTACT','PREPARE'].includes(phase)) {
      forceSet=s.contact_capture_n;
      const output=clip(c.capture_gain_m_s_n*(forceSet-sensors.force.measured),-p.force_speed_m_s,p.force_speed_m_s);
      motor={output,saturated:Math.abs(output)===p.force_speed_m_s};
    } else if(phase==='HOLD') {
      forceSet=ramp(forceSet,r.force_set_n,c.force_ramp_n_s*dt);
      const predicted=plant.heat(estimate,head.output,stage.output);
      const ff=mode==='closed_loop_comp'?(plant.thermalGap(predicted)-plant.thermalGap(estimate))/dt:0;
      motor=forceCtrl.step(forceSet,sensors.force.measured,ff,mode,sensors.force.measured>s.max_force_n-2);
    } else forceSet=0;
    if(phase==='COOL'&&contact().gap<10e-6) motor={output:-p.force_speed_m_s,saturated:false};
    if(phase==='RECOVERY'||(phase==='RELEASE'&&!vacuum)) motor={output:-p.axis_max_speed_m_s,saturated:false};
    return {p_head_w:head.output,p_stage_w:stage.output,z_cmd_m_s:motor.output,
      saturated:head.saturated||stage.saturated||motor.saturated};
  }
  function checkWatch(command) {
    if(command< s.heater_watch_min_w || headSet-sensors.head.measured<s.heater_watch_error_k) {
      watch=null; return;
    }
    if(!watch) watch={tick,temperature:sensors.head.measured};
    if((tick-watch.tick)*dt>=s.heater_watch_s) {
      const rise=sensors.head.measured-watch.temperature;
      if(rise<s.heater_watch_rise_k) latch([{code:'HEATER_NO_RISE',observed:rise,limit:s.heater_watch_rise_k,unit:'K'}]);
      watch=null;
    }
  }
  function specimenInput(point, inputPhase=phase, holdTime=(holdTicks+1)*dt) {
    const state={phase:inputPhase,head_surface_k:plant.toolSurface(thermal),stage_surface_k:thermal.stage,
      force_contact_n:point.force,gap_m:inputPhase==='COOL'?0:point.gap,...alignment};
    return specimenBoundary ? specimenBoundary(state,holdTime,(tick-entered+1)*dt) : state;
  }
  function configure(changes) {
    if(!['IDLE','ALIGN','PREPARE'].includes(phase)) throw new Error('Settings locked in '+phase);
    const next=Object.freeze({...r,...changes.recipe});
    const speed=changes.approach_speed_m_s??c.approach_speed_m_s;
    if(!validRecipe(next)||!within(speed,1e-5,p.axis_max_speed_m_s)) throw new RangeError('WP04 recipe or approach range');
    r=next; c.approach_speed_m_s=speed;
    if(changes.scenario)activeScenario=changes.scenario;
    event('input',phase,'SETUP_CHANGED');
  }
  function step(input={}) {
    const efficiency=input.head_efficiency??1, stageEfficiency=input.stage_efficiency??1, draw=input.head_heat_draw_w??0;
    if(!within(efficiency,0,1)||!within(stageEfficiency,0,1)||!within(draw,0,120)) throw new RangeError('disturbance input');
    for(const key of ['align_x_m','align_y_m','align_theta_rad','force_offset_n','head_bias_k','stage_bias_k'])
      if(input[key]!==undefined&&!Number.isFinite(input[key])) throw new RangeError(key);
    sampleSensors(input);
    let faults=sensedForSafety(input);
    if(phase==='RECOVERY') faults=faults.filter(f=>f.code!=='OVERFORCE');
    const elapsed=(tick-entered)*dt;
    if(elapsed>(s.timeouts_s[phase]??Infinity)&& !(phase==='RECOVERY'&&z===0)) {
      const code=['APPROACH','CONTACT','RELEASE','RECOVERY'].includes(phase)?'MOTION_TIMEOUT':phase+'_TIMEOUT';
      faults.push({code,observed:elapsed,limit:s.timeouts_s[phase],unit:'s'});
    }
    if(z===p.axis_max_m&&PROCESS.has(phase)) faults.push({code:'TRAVEL_LIMIT',observed:z,limit:p.axis_max_m,unit:'m'});
    if(faults.length) latch(faults);
    else transition(input,sensedForSafety(input));
    // Recovery override is explicitly allowed with residual overforce only.
    if(LATCHED.has(phase)&&faults.length&&input.action==='recover') transition(input,faults);
    commanded=nextCommands();
    if(!LATCHED.has(phase)&&PROCESS.has(phase)) checkWatch(commanded.p_head_w);
    if(LATCHED.has(phase)) {commanded={p_head_w:0,p_stage_w:0,z_cmd_m_s:0,saturated:false}; velocity=0;}
    thermal=plant.heat(thermal,commanded.p_head_w*efficiency,commanded.p_stage_w*stageEfficiency,draw);
    estimate=plant.heat(estimate,commanded.p_head_w,commanded.p_stage_w);
    if(!LATCHED.has(phase)) ({z,velocity}=plant.motion(z,velocity,commanded.z_cmd_m_s,input.motion_stall));
    if(specimen&&(phase==='HOLD'||phase==='COOL')) {
      const point=contact();
      sample=specimen.advance(dt,specimenInput(point));
      if(phase==='HOLD') {holdTicks++; collapse=specimenParameters.geometry.specimen.solder_t_m-sample.solder_h_m;}
    }
    tick++;
    return {...snapshot(),p_head_actual_w:commanded.p_head_w*efficiency,p_stage_actual_w:commanded.p_stage_w*stageEfficiency};
  }
  return {dt,mode,get recipe(){return r;},configure,step,snapshot,events:()=>events.map(e=>({...e})),result:()=>structuredClone(result)};
}

export const LATCHED = new Set(['FAULT_LATCHED','EMERGENCY_STOP']);
export const PROCESS = new Set(['PICKUP','ALIGN','APPROACH','CONTACT','PREPARE','HOLD','COOL','RELEASE']);

export function inspectSafety(state, input, p) {
  const faults=[];
  const add=(code,observed=null,limit=null,unit=null)=>faults.push({code,observed,limit,unit});
  const {phase,sensors,force,thermal,vacuum,position,gap,aligned}=state;
  if(input.estop) add('E_STOP');
  if(!Number.isFinite(sensors.head.measured)||!Number.isFinite(sensors.stage.measured) ||
      sensors.head.measured<273.15||sensors.stage.measured<273.15||sensors.head.measured>750||sensors.stage.measured>500)
    add('TEMP_SENSOR_INVALID');
  if(!Number.isFinite(sensors.force.measured)||sensors.force.measured< -2||sensors.force.measured>100) add('FORCE_SENSOR_INVALID');
  const head = Math.max(thermal.head.heater,thermal.head.tool,sensors.head.measured??0);
  const stage = Math.max(thermal.stage,sensors.stage.measured??0);
  if(head>=p.max_head_k) add('OVERTEMP_HEAD',head,p.max_head_k,'K');
  if(stage>=p.max_stage_k) add('OVERTEMP_STAGE',stage,p.max_stage_k,'K');
  const load = Math.max(force,sensors.force.measured??0);
  if(load>=p.max_force_n) add('OVERFORCE',load,p.max_force_n,'N');
  if(PROCESS.has(phase)&&vacuum&&input.vacuum_loss) add('VACUUM_LOSS');
  if(PROCESS.has(phase)&&phase!=='PICKUP'&&phase!=='ALIGN'&&!aligned) add('ALIGNMENT_FAILURE');
  if(['IDLE','PICKUP','ALIGN'].includes(phase) && force>=p.contact_detect_n) add('UNEXPECTED_CONTACT',force,p.contact_detect_n,'N');
  if(['IDLE','PICKUP','ALIGN'].includes(phase)&&position===0&&gap>0&&
       Math.abs(sensors.force.measured)>p.unloaded_offset_n)
    add('LOAD_CELL_OFFSET',sensors.force.measured,p.unloaded_offset_n,'N');
  return faults;
}

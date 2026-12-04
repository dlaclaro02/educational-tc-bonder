import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createPID,createThermalController} from '../../control/wp04/controllers.mjs';
import {createSensor,createPlant} from '../../control/wp04/plant.mjs';
import {createMachine} from '../../control/wp04/machine.mjs';
import {execute} from '../../control/wp04/validate.mjs';
import {squareScenario} from '../../models/wp03/solder.mjs';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const parameters=json('../../control/wp04/controller_parameters.json');
const hardware=json('../../hardware/wp02/hardware_parameters.json');
const specimenParameters=json('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json');
const scenario=squareScenario(6,1,130e-6);
const make=extra=>createMachine({hardware,parameters,specimenParameters,scenario,...extra});
const selected=id=>json('../../control/wp04/control_test_cases.json').cases.find(c=>c.id===id);

test('conditional integration handles both rails and cooling has zero minimum power',()=>{
  const pid=createPID({kp:2,ki:1,kd:0,d_tau_s:0},.01);
  for(let i=0;i<2000;i++)assert.equal(pid.step(10,0,0,0,4).output,4);
  assert.equal(pid.step(0,1,0,0,4).output,0);
  for(let i=0;i<2000;i++)assert.equal(pid.step(0,1,0,0,4).output,0);
  assert.ok(pid.step(1,0,0,0,4).output<3);
  const heater=createThermalController(parameters.control.head_pid,.01,298.15,.3,120);
  assert.equal(heater.step(298.15,450,'closed_loop').output,0);
});

test('sensor delay is fixed in ticks, independently of deterministic noise and fault',()=>{
  const read=createSensor({delay_s:.02,tau_s:0,noise_amplitude:0},.01,0,99);
  assert.equal(read(1).measured,0);assert.equal(read(2).measured,0);
  assert.equal(read(3,.3).measured,1.3);assert.equal(read(4,0,true).measured,null);
  const args=[{delay_s:0,tau_s:0,noise_amplitude:1},.01,0,99];
  assert.deepEqual(createSensor(...args)(3),createSensor(...args)(3));
});

test('contact spring is unilateral and supports thermal gap and solder collapse once',()=>{
  const plant=createPlant(hardware,parameters.plant,.01);
  const z=parameters.plant.initial_gap_m;
  assert.equal(plant.contact(0,0,0).force,0);
  const hot=plant.contact(z,-10e-6,0), collapsed=plant.contact(z,-10e-6,5e-6);
  assert.ok(Math.abs(hot.force-2*collapsed.force)<1e-10);
  assert.equal(plant.contact(z,-10e-6,0,false).force,0);
  assert.ok(plant.stiffness<parameters.plant.contact_stiffness_n_m);
});

test('preconditions guard phase commands and reject invalid recipe, disturbances and timebase',()=>{
  assert.throws(()=>make({recipe:{force_set_n:50}}),RangeError);
  const m=make();
  assert.throws(()=>m.step({head_efficiency:2}),RangeError);
  assert.equal(m.step({action:'hold'}).phase,'IDLE');
  assert.equal(m.step({action:'start',run_id:'valid'}).phase,'PICKUP');
  assert.equal(m.step({action:'release'}).phase,'PICKUP');
});

test('normal cycle connects real modeled force and surfaces to the WP03 solder snapshot',()=>{
  const r=execute(selected('force_nominal'));
  assert.equal(r.metrics.final_phase,'COMPLETE');assert.equal(r.result.risk_class,'bonding_risk');
  assert.deepEqual(r.events.filter(e=>e.event_type==='transition').map(e=>e.phase_to),
    ['PICKUP','ALIGN','APPROACH','CONTACT','PREPARE','HOLD','COOL','RELEASE','COMPLETE']);
  assert.ok(r.metrics.force_settle_s<3 && Math.abs(r.metrics.force_tail_error)<.01);
  assert.ok(r.trace.some(x=>x.joint_k!==null&&x.head_surface_k!==x.joint_k));
  assert.ok(r.trace.some(x=>x.phase==='COOL'&&x.p_head_w===0&&x.p_stage_w===0));
});

test('E-stop overrides commands, blocks early reset and requires recovery plus fresh Start',()=>{
  const x=execute(selected('estop_recovery'));
  const events=x.events.filter(e=>e.code!=='PHASE_CHANGED');
  assert.equal(x.metrics.trip_to_safe_output_s,0);
  assert.equal(events.find(e=>e.code==='RESET_CONFIRMED').t_s,13);
  const stopped=x.trace.filter(r=>r.phase==='EMERGENCY_STOP');
  assert.ok(stopped.length>0&&stopped.every(r=>r.p_head_w===0&&r.p_stage_w===0&&r.z_cmd_m_s===0&&r.vacuum_command));
  assert.equal(events.filter(e=>e.code==='START').at(-1).run_id,'estop_recovery-restart');
});

test('actual simulated force trips independent guard before the delayed load-cell detects it',()=>{
  const x=execute(selected('excessive_force'));
  assert.equal(x.metrics.fault_code,'OVERFORCE');
  assert.ok(x.metrics.approach_peak_n>=20);
  assert.equal(x.metrics.limit_crossing_s,x.metrics.first_trip_s);
  assert.equal(x.metrics.trip_to_safe_output_s,0);
});

test('heater, temperature, sensor, vacuum, alignment, timeout and unexpected contact trip',()=>{
  for(const [id,code] of [
    ['overtemp','OVERTEMP_HEAD'],['heater_failure','HEATER_NO_RISE'],['load_offset_fault','LOAD_CELL_OFFSET'],
    ['load_sensor_failure','FORCE_SENSOR_INVALID'],['vacuum_loss','VACUUM_LOSS'],
    ['alignment_failure','ALIGNMENT_FAILURE'],['motion_timeout','MOTION_TIMEOUT'],['unexpected_contact','UNEXPECTED_CONTACT']
  ]) {
    const result=execute(selected(id));
    assert.equal(result.metrics.fault_code,code,id);assert.equal(result.metrics.trip_to_safe_output_s,0,id);
    assert.equal(result.result.risk_class,'not_evaluated');
  }
});

test('compensation leaves physical drift intact and reduces plateau force tracking error',()=>{
  const off=execute(selected('drift_off')).metrics, on=execute(selected('drift_on')).metrics;
  assert.equal(off.drift_change_m,on.drift_change_m);
  assert.ok(on.plateau_tracking_rmse_n<off.plateau_tracking_rmse_n);
});

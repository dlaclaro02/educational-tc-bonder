import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRun,runBatch,defaults,reference,validateSettings,csv} from '../../simulator/src/v5/run.mjs';
import {scenarios,interventions,makeSweep,evaluateCell,timeMetrics} from '../../simulator/src/v5/labs.mjs';

const json=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url)));
const config={hardware:json('hardware/wp02/hardware_parameters.json'),specimen:json('models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json'),
  controller:json('control/wp04/controller_parameters.json'),hashes:{}};

test('reference replay retains melt, compression, and reproducible seed',()=>{
  const a=runBatch(config,reference,'replay').log(),b=runBatch(config,reference,'replay').log();
  assert.deepEqual(a,b);
  assert.equal(a.result.phase,'COMPLETE');assert.equal(a.result.risk_class,'candidate');
  assert.ok(Math.abs(a.result.final_height_m-21.6e-6)<1e-12);
  assert.ok(Math.abs(a.result.peak_joint_k-531.1803)<1e-3);
  assert.ok(a.timeseries.some(r=>r.specimen_head_k>r.head_surface_k+100));
  assert.ok(csv(a.timeseries).includes('p_head_actual_w'));
});

test('settings validation rejects invalid axes, out of range, nonfinite and unidentified boundary',()=>{
  for(const p of [{head:360},{delay:-.1},{noise:NaN},{seed:.5},{profile:'unknown'}])assert.throws(()=>validateSettings(p),RangeError);
  assert.throws(()=>makeSweep(defaults,'head','head',[25,299],[25,299],3),RangeError);
  assert.throws(()=>makeSweep(defaults,'head','stage',[25,350],[25,99],3),RangeError);
});

test('batch and incremental 3D input pathways give matching results and events',()=>{
  const s={...defaults,profile:'boundary',head:320,stage:100,hold:20,warmup:0};
  const cell=makeSweep(s,'head','force',[300,330],[8,12],2)[0];
  const swept=evaluateCell(config,cell);
  const manual=createRun(config,cell.settings,swept.run_id);
  while(manual.row.phase!=='COMPLETE')manual.auto();
  for(const [key,value] of Object.entries(manual.summary()))assert.deepEqual(swept[key],value,key);
  assert.ok(manual.log().events.some(r=>r.code==='HOLD_STARTED'));
});

test('E-stop remains latched through premature recovery, then ACK and Reset allow a new run',()=>{
  const run=createRun(config,reference,'fault');
  run.start();run.step({action:'pick'});run.step({estop:true});
  assert.equal(run.row.p_head_w,0);assert.equal(run.row.z_cmd_m_s,0);
  run.recover();assert.equal(run.row.phase,'EMERGENCY_STOP');
  run.acknowledge();run.recover();assert.equal(run.row.phase,'RECOVERY');
  run.reset();assert.equal(run.row.phase,'IDLE');
  assert.ok(run.log().actions.some(a=>a.action==='alarm_ack'));
  assert.equal(run.log().events.at(-1).code,'RESET_CONFIRMED');
});

test('eight troubleshooting cases generate model symptoms and respond to changes',()=>{
  const expectFault={'03':'OVERFORCE','04':'LOAD_CELL_OFFSET','06':'VACUUM_LOSS'};
  for(const c of scenarios){
    const s={...defaults,...c.patch},a=runBatch(config,s,'before').log(),
      b=runBatch(config,{...s,...interventions[c.fix].patch},'after').log();
    assert.equal(b.result.phase,'COMPLETE',c.id);
    if(expectFault[c.id])assert.equal(a.result.fault_codes[0],expectFault[c.id],c.id);
    if(c.id==='01')assert.ok(Math.abs(timeMetrics(b).head.steady_error)<Math.abs(timeMetrics(a).head.steady_error));
    if(c.id==='02')assert.ok(timeMetrics(b).head.overshoot<timeMetrics(a).head.overshoot);
    if(c.id==='05')assert.ok(timeMetrics(b).plateauRMSE<timeMetrics(a).plateauRMSE);
    if(c.id==='07')assert.ok(a.result.reasons.includes('unmelted')&&b.result.risk_class==='candidate');
    if(c.id==='08')assert.ok(a.result.risk_class==='bridging'&&b.result.risk_class==='candidate');
  }
});

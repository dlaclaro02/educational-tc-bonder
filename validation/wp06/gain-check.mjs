// Independent high-rate check prompted by the 0.2 s report-grid tie.
import {readFileSync,writeFileSync} from 'node:fs';
import {createMachine} from '../../control/wp04/machine.mjs';
import {squareScenario} from '../../models/wp03/solder.mjs';
import {csv} from '../../simulator/src/v5/run.mjs';
const at=name=>new URL(name,import.meta.url);
const json=p=>JSON.parse(readFileSync(at(p),'utf8'));
const config=json('../../control/wp04/controller_parameters.json');
const defs=json('../../control/wp04/control_test_cases.json');
const hardware=json('../../hardware/wp02/hardware_parameters.json');
const specimenParameters=json('../../models/wp03/MATERIAL_AND_MODEL_PARAMETERS.json');
const scenario=squareScenario(6,1,130e-6);
const metrics=[], trace=[];
for(const id of ['force_nominal','force_pid','drift_off','drift_on']) {
  const c=defs.cases.find(row=>row.id===id), parameters=structuredClone(config);
  if(c.force_pid)Object.assign(parameters.control.force_pid,c.force_pid);
  const machine=createMachine({hardware,specimenParameters,scenario,parameters,mode:c.mode,seed:defs.seed,recipe:{hold_s:c.hold_s??config.recipe_defaults.hold_s}});
  let row=machine.snapshot();
  for(let i=0;i<=54000;i++) {
    const action={IDLE:'start',PICKUP:'pick',ALIGN:i>=Math.round(c.approach_at_s/machine.dt)?'approach':null,PREPARE:'hold'}[row.phase];
    row=machine.step(action?{action,run_id:id}:{});
    if(row.phase==='HOLD')trace.push({case_id:id,t_s:row.t_s,hold_elapsed_s:row.hold_elapsed_s,
      force_set_n:row.force_set_n,force_contact_n:row.force_contact_n,force_meas_n:row.force_meas_n});
    if(row.phase==='COOL')break;
  }
  const rows=trace.filter(r=>r.case_id===id);
  const last=rows.findLastIndex(r=>Math.abs(r.force_contact_n-10)>.3);
  const settle=rows[last+1];
  const afterEight=rows.filter(row=>row.hold_elapsed_s>8);
  metrics.push({case_id:id,kp:parameters.control.force_pid.kp,ki:parameters.control.force_pid.ki,kd:parameters.control.force_pid.kd,
    settle_s:settle?.hold_elapsed_s,peak_n:Math.max(...rows.map(r=>r.force_contact_n)),
    plateau_rmse_n:Math.sqrt(afterEight.reduce((sum,r)=>sum+(r.force_contact_n-r.force_set_n)**2,0)/afterEight.length),
    ramp_rmse_n:Math.sqrt(rows.reduce((sum,r)=>sum+(r.force_contact_n-r.force_set_n)**2,0)/rows.length)});
}
writeFileSync(at('data/CONTROL_GAIN_10MS.csv'),csv(trace));
writeFileSync(at('data/GAIN_RETEST.csv'),csv(metrics));
const [a,b]=metrics;
const ok=Math.abs(a.settle_s-b.settle_s)>.01&&b.peak_n<20;
console.log(JSON.stringify({criterion:'abs(Δsettle)>0.01 s; peak<20 N',pass:ok,metrics},null,2));
if(!ok)process.exitCode=1;

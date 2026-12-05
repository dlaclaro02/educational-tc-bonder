import {readFileSync,writeFileSync} from 'node:fs';
import {execute} from '../../control/wp04/validate.mjs';
import {csv} from '../../simulator/src/v5/run.mjs';

const local=name=>new URL(name,import.meta.url);
const {cases}=JSON.parse(readFileSync(local('../../control/wp04/control_test_cases.json')));
const nominal=cases.find(c=>c.id==='force_nominal');
const disturbance=cases.find(c=>c.id==='thermal_closed');
const designs=[
  {name:'baseline',kp:4,ki:.025,kd:0},
  {name:'lower integral A',kp:4,ki:.005,kd:0},
  {name:'lower integral B',kp:4,ki:.010,kd:0},
  {name:'higher proportional',kp:10,ki:.025,kd:0},
  {name:'filtered PD and integral',kp:10,ki:.008,kd:5}
];
const out=[], traces=[];
for(const {name,...head_pid} of designs) {
  for(const base of [nominal,disturbance]) {
    const result=execute({...base,head_pid});
    const hold=result.trace.filter(r=>r.phase==='HOLD');
    const quarter=hold.filter(r=>r.hold_elapsed_s>=hold.at(-1).hold_elapsed_s*.75);
    const end=result.trace.filter(r=>r.t_s<= (hold.at(-1)?.t_s??850));
    const bias=quarter.length?quarter.reduce((a,b)=>a+413.15-b.head_heater_k,0)/quarter.length:null;
    const peak=Math.max(...end.map(r=>r.head_heater_k))-413.15;
    out.push({controller:name,case:base.id,...head_pid,hold_bias_k:bias,head_peak_over_target_k:peak,
      max_commanded_power_w:Math.max(...end.map(r=>r.p_head_w)),power_saturated_samples:end.filter(r=>r.p_head_w>=120-1e-8).length,
      disturbance_rmse_k:result.metrics.head_disturbance_tracking_rmse_k,phase:result.metrics.final_phase,
      fault_code:result.metrics.fault_code});
    traces.push(...result.trace.map(r=>({controller:name,case:base.id,t_s:r.t_s,phase:r.phase,
      hold_elapsed_s:r.hold_elapsed_s,temperature_c:r.head_heater_k-273.15,target_c:r.head_set_k-273.15,power_w:r.p_head_w})));
  }
}
writeFileSync(local('CONTROL_IMPROVEMENT_RESULTS.csv'),csv(out));
writeFileSync(local('CONTROL_IMPROVEMENT_TRACES.csv'),csv(traces));
console.table(out);

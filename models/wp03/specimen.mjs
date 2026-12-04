import {finite,positive,beta,makeNetwork,thermalStep} from './thermal.mjs';
import {prepareLayout,contact,makeShape,compress} from './solder.mjs';
import {aboveInterval,classify} from './risk.mjs';

// Caller owns actuator kinematics. Supply the resulting physical gap only once.
export function contactGapM(gapInitialM,thermalGapM,zDownM) {
  for(const x of [gapInitialM,thermalGapM,zDownM]) finite(x,'gap component',-Infinity);
  return Math.max(0,gapInitialM+thermalGapM-zDownM);
}
export function createSpecimen(parameters,scenario,{run_id,initial_k}) {
  if(!run_id) throw new Error('run_id required');
  const p=structuredClone(parameters),g=p.geometry.specimen,r=p.risk,s=p.materials.solder;
  const bounds=p.numerics.temperature_bounds_k, fb=p.numerics.force_bounds_n;
  if(bounds.length!==2||fb.length!==2||bounds[0]<=0||bounds[0]>=bounds[1]||fb[0]!==0||fb[1]<=0||
     ![...bounds,...fb].every(Number.isFinite)) throw new RangeError('unit envelope');
  positive(p.numerics.max_step_s,'max step');
  for(const [arr,n] of [[g.die_xy_m,2],[g.bt_m,3],[g.enepig_t_m,3]]) {
    if(!Array.isArray(arr)||arr.length!==n) throw new RangeError('geometry vector');
    arr.forEach(v=>positive(v,'geometry dimension'));
  }
  const scenarioId=scenario?.scenario_id;
  const kelvin=(x)=>finite(x,'surface/initial K',...bounds);
  kelvin(initial_k);
  if(!(0<=r.onset_fraction && r.onset_fraction<r.full_melt_fraction && r.full_melt_fraction<1)) throw new RangeError('melt criteria');
  finite(r.min_compression,'min_compression',0,1); finite(r.borderline_compression,'borderline',r.min_compression,1);
  finite(r.clearance_m,'clearance',0,g.bump_pitch_m); finite(r.min_dwell_s,'dwell',0);
  positive(s.eta_pa_s,'viscosity'); positive(s.gamma_n_m,'surface tension');
  finite(p.plant.z.hold_speed_max_m_s,'hold speed',0); positive(p.numerics.mobility_exponent,'mobility');
  const layout=prepareLayout(g,scenario),shape=makeShape(p),net=makeNetwork(p);
  let temp=net.nodes.map(()=>initial_k),h=shape.h0,time=0,tick=0,cooling=false;
  let peak=initial_k,peakBeta=beta(initial_k,s),onset=null,full=null,molten=0,streak=0,longest=0,incomplete=false;
  let hold=0,qh=0,qs=0,stored=0;
  const threshold=f=>s.solidus_k+f*(s.liquidus_k-s.solidus_k);
  function result(completion='completed') {
    if(!['completed','faulted','invalid'].includes(completion)) throw new RangeError('completion');
    const profile=shape.profile(h);
    const r0={run_id,scenario_id:scenarioId,profile_id:p.profile_id,completion,hold_elapsed_s:hold,
      peak_joint_k:peak,peak_liquid_fraction:peakBeta,melt_onset_s:onset,first_full_melt_s:full,
      molten_time_s:molten,max_continuous_molten_s:longest,final_height_m:h,max_diameter_final_m:profile.diameter_max_m,
      clearance_final_m:g.bump_pitch_m-profile.diameter_max_m,compression:1-h/shape.h0,incomplete_contact:incomplete,
      heat_head_j:qh,heat_stage_j:qs,stored_j:stored,energy_residual_j:stored-qh-qs,
      fault_codes:[],evidence_refs:['MATERIAL_AND_MODEL_PARAMETERS.json','ASSUMPTIONS_REGISTER.csv']};
    return {...r0,...(hold>0&&completion==='completed'?classify(r0,r):{risk_class:'not_evaluated',reasons:[]})};
  }
  function advance(dt,u) {
    positive(dt,'dt_s');finite(dt,'dt_s',0,p.numerics.max_step_s);
    kelvin(u.head_surface_k);kelvin(u.stage_surface_k);finite(u.force_contact_n,'contact force N',...fb);
    finite(u.gap_m,'physical gap m',0);for(const k of ['align_x_m','align_y_m','align_theta_rad']) finite(u[k],k,-Infinity);
    if(!['HOLD','COOL'].includes(u.phase)|| (cooling&&u.phase==='HOLD')) throw new Error('phase sequence');
    const engaged=contact(layout,g.bump_d_m,u);
    const bumpForce=engaged.count?layout.share*u.force_contact_n/engaged.count:0;
    const step=thermalStep(net,temp,dt,u.head_surface_k,u.stage_surface_k,engaged.overlap);
    const joint=step.temperatures[2],fraction=beta(joint,s);
    if(u.phase==='HOLD') {
      const start=aboveInterval(temp[2],joint,threshold(r.onset_fraction),dt);
      const liquid=aboveInterval(temp[2],joint,threshold(r.full_melt_fraction),dt);
      if(onset===null&&start) onset=time+start[0];
      if(liquid) {
        if(full===null) full=time+liquid[0];
        const length=liquid[1]-liquid[0];
        streak=(liquid[0]===0?streak:0)+length;
        longest=Math.max(longest,streak);molten+=length;
        if(liquid[1]<dt) streak=0;
      } else streak=0;
      peak=Math.max(peak,joint);peakBeta=Math.max(peakBeta,fraction);
      incomplete ||= engaged.count<layout.count;
      h=compress(shape,p,h,bumpForce,fraction,dt);hold+=dt;
    } else cooling=true;
    temp=step.temperatures; time+=dt;tick++; qh+=step.heat_head_j;qs+=step.heat_stage_j;stored+=step.stored_j;
    const pr=shape.profile(h);
    return {...u,run_id,tick,t_s:time,hold_elapsed_s:hold,joint_k:joint,liquid_fraction:fraction,
      solder_h_m:h,solder_dmax_m:pr.diameter_max_m,solder_equiv_d_m:pr.diameter_equivalent_m,bulge_m:pr.bulge_m,
      bump_contact:engaged.count,overlap_fraction:engaged.overlap,force_bump_n:bumpForce,
      heat_head_step_j:step.heat_head_j,heat_stage_step_j:step.heat_stage_j,stored_step_j:step.stored_j,
      node_k:temp.slice()};
  }
  function initialSample(u) {
    if(tick!==0) throw new Error('initial sample available before first tick');
    if(!['HOLD','COOL'].includes(u.phase)) throw new Error('initial phase');
    kelvin(u.head_surface_k);kelvin(u.stage_surface_k);finite(u.force_contact_n,'contact force N',...fb);
    finite(u.gap_m,'gap m',0);
    for(const k of ['align_x_m','align_y_m','align_theta_rad']) finite(u[k],k,-Infinity);
    const engaged=contact(layout,g.bump_d_m,u);
    return {...u,run_id,tick,t_s:0,hold_elapsed_s:0,joint_k:initial_k,liquid_fraction:beta(initial_k,s),
      solder_h_m:h,solder_dmax_m:g.bump_d_m,solder_equiv_d_m:g.bump_d_m,bulge_m:0,bump_contact:engaged.count,
      overlap_fraction:engaged.overlap,force_bump_n:engaged.count?layout.share*u.force_contact_n/engaged.count:0,
      heat_head_step_j:0,heat_stage_step_j:0,stored_step_j:0,node_k:temp.slice()};
  }
  return {advance,result,initialSample};
}

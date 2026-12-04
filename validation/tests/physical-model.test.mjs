import test from 'node:test';
import assert from 'node:assert/strict';
import {parameters as p,simulate,boundary,original,legacy} from '../../models/wp03/experiments.mjs';
import {makeNetwork,thermalStep,beta} from '../../models/wp03/thermal.mjs';
import {makeShape,squareScenario,prepareLayout,contact} from '../../models/wp03/solder.mjs';
import {createSpecimen,contactGapM} from '../../models/wp03/specimen.mjs';
import {aboveInterval,classify} from '../../models/wp03/risk.mjs';
const grid=squareScenario(6,1,p.geometry.specimen.bump_pitch_m);
const unit={phase:'HOLD',head_surface_k:593.15,stage_surface_k:373.15,force_contact_n:10,gap_m:0,align_x_m:0,align_y_m:0,align_theta_rad:0};
const make=(par=p)=>createSpecimen(par,grid,{run_id:'test',initial_k:373.15});
const close=(a,b,t)=>assert.ok(Math.abs(a-b)<=t,`${a} vs ${b} tolerance ${t}`);
test('SI units, finite values, phase sequence, bounds and unknown layout',()=>{
  const model=make(); assert.throws(()=>createSpecimen(p,null,{run_id:'x',initial_k:300}));
  for(const [k,val] of Object.entries({head_surface_k:100,stage_surface_k:Infinity,force_contact_n:-1,gap_m:-1,align_x_m:NaN}))
    assert.throws(()=>model.advance(.01,{...unit,[k]:val}));
  assert.throws(()=>model.advance(.01,{...unit,force_contact_n:50.01}));
  for(const dt of [0,1.1,NaN]) assert.throws(()=>model.advance(dt,unit));
  assert.equal(model.result().risk_class,'not_evaluated');
  for(const temperature of [273.15,673.15]) for(const force of [0,50])
    model.advance(.01,{...unit,head_surface_k:temperature,stage_surface_k:temperature,force_contact_n:force});
  model.advance(.01,{...unit,phase:'COOL'});assert.throws(()=>model.advance(.01,unit));
  assert.equal(model.result('faulted').risk_class,'not_evaluated');
  const bad=structuredClone(p);bad.materials.solder.eta_pa_s=0;assert.throws(()=>make(bad));
  assert.throws(()=>prepareLayout(p.geometry.specimen,squareScenario(7,1,130e-6)));
});
test('uniform equilibrium and analytic steady resistances',()=>{
  const n=makeNetwork(p),u=thermalStep(n,Array(6).fill(373.15),.1,373.15,373.15,1);
  u.temperatures.forEach(t=>close(t,373.15,1e-10));
  const q=(593.15-373.15)/(1/n.headG+n.r.reduce((a,b)=>a+b)+n.film+n.contactR+1/n.stageG);
  const analytical=593.15-q*(1/n.headG+n.r[0]+n.r[1]);
  let t=Array(6).fill(373.15);for(let i=0;i<200;i++)t=thermalStep(n,t,.5,593.15,373.15,1).temperatures;
  close(t[2],analytical,1e-8);
});
test('heating, solidification, nodal energy equations and maximum principle',()=>{
  const n=makeNetwork(p);let t=Array(6).fill(298.15), fractions=[];
  for(let i=0;i<400;i++){
    const k=i<200?623.15:298.15,dt=.025, st=thermalStep(n,t,dt,k,k,1),a=st.temperatures;
    const links=n.r.map(x=>1/x);links[2]=1/(n.r[2]+n.contactR+n.film);
    for(let j=0;j<6;j++){
      const heat=n.nodes[j].c*(a[j]-t[j])+(j===2?n.latent*(beta(a[j],n.solder)-beta(t[j],n.solder)):0);
      const flux=(links[j-1]??n.headG)*((a[j-1]??k)-a[j])+(links[j]??n.stageG)*((a[j+1]??k)-a[j]);
      close(heat,dt*flux,5e-15); assert.ok(a[j]>=298.15-1e-7&&a[j]<=623.15+1e-7);
    }
    fractions.push(beta(a[2],n.solder));t=a;
  }
  assert.ok(fractions.every(x=>x>=0&&x<=1));assert.ok(fractions.includes(1));assert.equal(fractions.at(-1),0);
});
test('profile volume verified by independent numerical integration and floor for changed dimensions',()=>{
  for(const [d,h,floor] of [[75,30,12],[61,35,8]]) {
    const pp=structuredClone(p),g=pp.geometry.specimen;g.bump_d_m=g.pad_d_m=d*1e-6;g.solder_t_m=h*1e-6;pp.risk.solder_min_height_m=floor*1e-6;
    const sh=makeShape(pp);assert.throws(()=>sh.profile(0));
    for(let j=0;j<=10;j++) {
      const z=j===10?sh.h0:sh.min+j*(sh.h0-sh.min)/10, v=sh.profile(z);let vol=0;
      for(let i=0;i<1024;i++) vol+=Math.PI*(v.radius_edge_m+v.bulge_m*Math.sin(Math.PI*(i+.5)/1024))**2*z/1024;
      close(vol/sh.volume,1,1e-6);assert.ok(v.diameter_max_m+1e-18>=v.diameter_equivalent_m);
    }
    const x=simulate({p:pp,scenario:grid,recipe:{id:'saturation',head:400,stage:220,time:90,force:50}});
    close(x.last.solder_h_m,sh.min,1e-15);
  }
});
test('zero applied load, unmolten loading, opening and containment of extreme force',()=>{
  const hot={id:'zero',head:350,stage:150,time:20,force:0};
  const z=simulate({scenario:grid,recipe:hot});assert.equal(z.result.peak_liquid_fraction,1);close(z.last.solder_h_m,30e-6,0);
  const cold=simulate({scenario:grid,recipe:{...hot,head:150,stage:100,force:50}});assert.equal(cold.result.compression,0);
  const m=make();const a=m.advance(.01,{...unit,gap_m:1e-6});assert.equal(a.force_bump_n,0);assert.equal(a.bump_contact,0);
  assert.ok(m.result().reasons.includes('incomplete_contact'));
  close(contactGapM(5e-6,-2e-6,2e-6),1e-6,1e-17);assert.equal(contactGapM(5e-6,-4e-6,2e-6),0);
});
test('rotation and offset change overlap, supported count and load partition consistently',()=>{
  const l=prepareLayout(p.geometry.specimen,grid),d=75e-6;
  assert.equal(contact(l,d,unit).count,36);close(contact(l,d,unit).overlap,1,1e-14);
  const part={...unit,align_x_m:60e-6,align_theta_rad:.1};
  const a=make().advance(.01,part);assert.ok(a.bump_contact<36&&a.bump_contact>0);assert.ok(a.overlap_fraction<1&&a.overlap_fraction>0);
  close(a.bump_contact*a.force_bump_n,10,1e-13);assert.equal(contact(l,d,{...unit,align_x_m:75e-6}).count,0);
});
test('cooling and intermittent melting exclude cold gaps from longest HOLD dwell',()=>{
  assert.deepEqual(aboveInterval(0,10,5,1),[.5,1]);assert.deepEqual(aboveInterval(10,0,5,1),[0,.5]);
  const m=make();let last;
  for(let i=0;i<600;i++){const k=i<200||i>=400?623.15:298.15;last=m.advance(.01,{...unit,head_surface_k:k,stage_surface_k:k});}
  const hold=m.result();assert.ok(hold.molten_time_s>hold.max_continuous_molten_s+1);
  for(let i=0;i<200;i++)last=m.advance(.01,{...unit,head_surface_k:298.15,stage_surface_k:298.15,phase:'COOL'});
  assert.equal(last.liquid_fraction,0);assert.equal(last.solder_h_m,hold.final_height_m);
  assert.equal(m.result().molten_time_s,hold.molten_time_s);
});
test('reference HTML and matched WP03 share heat, geometry and classified recipe',()=>{
  const c={id:'reference',head:320,stage:100,force:10,time:20},old=original(c),x=simulate({scenario:legacy,recipe:c}).result;
  close(old.peak_joint_k,x.peak_joint_k,1e-8);close(old.final_height_m,x.final_height_m,1e-12);
  close(old.max_diameter_final_m,x.max_diameter_final_m,1e-12);
  assert.equal(old.risk_class,x.risk_class);close(old.melt_onset_s,x.melt_onset_s,.05);close(old.first_full_melt_s,x.first_full_melt_s,.05);
});
test('time-step refinement on grid case and live force inputs',()=>{
  const [a,b,c]=[.1,.025,.00625].map(dt=>simulate({scenario:grid,dt}).result);
  for(const k of ['peak_joint_k','final_height_m','first_full_melt_s']) assert.ok(Math.abs(b[k]-c[k])<Math.abs(a[k]-c[k]));
  const m=make(),cold=boundary({stage:100,head:320,force:10},0);let x;
  for(let i=0;i<1000;i++)x=m.advance(.01,{...cold,head_surface_k:623.15,force_contact_n:0});
  assert.equal(x.solder_h_m,30e-6);assert.equal(x.liquid_fraction,1);
  x=m.advance(.01,{...unit,head_surface_k:623.15});assert.ok(x.solder_h_m<30e-6);
});
test('risk thresholds, priority and multiple causes',()=>{
  const r={melt_onset_s:1,first_full_melt_s:2,max_continuous_molten_s:2,incomplete_contact:false,compression:.15,clearance_final_m:40e-6};
  assert.equal(classify(r,p.risk).risk_class,'candidate');assert.equal(classify({...r,compression:.10},p.risk).risk_class,'borderline');
  assert.equal(classify({...r,clearance_final_m:30e-6},p.risk).risk_class,'squeeze_out');
  const q=classify({...r,max_continuous_molten_s:1,clearance_final_m:0,compression:.09},p.risk);
  assert.equal(q.risk_class,'bridging');assert.equal(q.reasons.length,3);
});

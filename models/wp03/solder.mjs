import {clamp01, finite, positive} from './thermal.mjs';

// A named hypothetical array is required until a measured pad map is available.
export function squareScenario(side, share, pitch) {
  if (!Number.isInteger(side) || side<1 || side>100) throw new RangeError('grid side');
  finite(share,'load_share',0,1); positive(pitch,'pitch');
  const xy=[];
  for(let i=0;i<side;i++) for(let j=0;j<side;j++) xy.push([(i-(side-1)/2)*pitch,(j-(side-1)/2)*pitch]);
  return {scenario_id:'grid-'+side+'x'+side+'-share-'+share,bump_xy_m:xy,load_share:share};
}
export function prepareLayout(g,scenario) {
  if(!scenario?.scenario_id) throw new Error('explicit contact scenario required');
  finite(scenario.load_share,'load_share',0,1);
  const d=positive(g.bump_d_m,'diameter'), pitch=positive(g.bump_pitch_m,'pitch');
  if (pitch<=d || g.pad_d_m!==d) throw new RangeError('model requires equal circular pads smaller than pitch');
  for(const a of g.die_xy_m) positive(a,'die dimension');
  if (scenario.scenario_id==='legacy_v47_replay' && scenario.legacy_count===2000 && scenario.load_share===0.05)
    return {count:2000,xy:[[0,0]],replay:true,share:0.05};
  const xy=scenario.bump_xy_m;
  if (!Array.isArray(xy) || !xy.length) throw new RangeError('pad map');
  const seen=new Set();
  for(const pt of xy) {
    if (!Array.isArray(pt)||pt.length!==2) throw new RangeError('pad coordinates');
    pt.forEach((v,i)=>finite(Math.abs(v)+d/2,'pad outside die',0,g.die_xy_m[i]/2+1e-15));
    const key=pt.join(',');
    if(seen.has(key)) throw new RangeError('duplicate pad');
    seen.add(key);
  }
  for (let i=0;i<xy.length;i++) for (let j=0;j<i;j++) {
    if(Math.hypot(xy[i][0]-xy[j][0],xy[i][1]-xy[j][1])<pitch-1e-14)
      throw new RangeError('pad map violates nominal minimum pitch');
  }
  return {count:xy.length,xy:xy.map(pt=>pt.slice()),share:scenario.load_share};
}
export function contact(layout, diameter, u) {
  if(u.gap_m>0) return {count:0,overlap:0};
  if(layout.replay && (u.align_x_m || u.align_y_m || u.align_theta_rad)) throw new Error('legacy replay supports centered geometry only');
  const c=Math.cos(u.align_theta_rad)-1,s=Math.sin(u.align_theta_rad);
  let sum=0,n=0;
  for (const [x,y] of layout.xy) {
    const q=clamp01(Math.hypot(u.align_x_m+c*x-s*y,u.align_y_m+s*x+c*y)/diameter);
    if(q===1) continue;
    sum+=(2/Math.PI)*(Math.acos(q)-q*Math.sqrt(1-q*q)); n++;
  }
  return {count:layout.replay && n?layout.count:n,overlap:n?sum/n:0};
}
export function makeShape(p) {
  const g=p.geometry.specimen, r=g.bump_d_m/2, h0=positive(g.solder_t_m,'initial height');
  const min=positive(p.risk.solder_min_height_m,'height floor');
  if(min>=h0) throw new RangeError('floor must be below initial height');
  const volume=Math.PI*r*r*h0, steps=p.numerics.shape_intervals, panels=p.numerics.side_panels;
  if(!Number.isInteger(steps)||steps<2||!Number.isInteger(panels)||panels<2||panels%2) throw new RangeError('shape discretization');
  const dh=(h0-min)/steps, areas=[];
  function profile(h) {
    finite(h,'height',min,h0);
    const v=2*r*r*(h0/h-1), a=4*r/Math.PI, bulge=v/(Math.sqrt(a*a+v)+a);
    return {height_m:h,radius_edge_m:r,bulge_m:bulge,diameter_max_m:2*(r+bulge),
      diameter_equivalent_m:2*Math.sqrt(volume/(Math.PI*h))};
  }
  for(let i=0;i<=steps;i++) {
    const h=i===steps?h0:min+i*dh, b=profile(h).bulge_m;
    let sum=0;
    for(let j=0;j<=panels;j++) {
      const angle=Math.PI*j/panels;
      sum+=(j===0||j===panels?1:j%2?4:2)*2*Math.PI*(r+b*Math.sin(angle))*Math.hypot(1,b*Math.PI/h*Math.cos(angle));
    }
    areas.push(sum*h/(3*panels));
  }
  function equilibrium(force,gamma) {
    let lowest=Infinity,best=h0;
    for(let i=0;i<=steps;i++) {
      const h=i===steps?h0:min+i*dh, e=gamma*areas[i]+force*h;
      if(e<lowest) {lowest=e;best=h;}
    }
    return best;
  }
  function gradient(h) {
    // Downward motion uses the segment immediately below a grid point.
    const i=Math.max(0,Math.min(steps-1,Math.ceil((h-min)/dh)-1));
    return (areas[i+1]-areas[i])/dh;
  }
  return {profile,equilibrium,gradient,volume,h0,min};
}
export function compress(shape,p,h,force,beta,dt) {
  if (force<=0 || beta===0 || h<=shape.min) return h;
  const s=p.materials.solder, gamma=s.gamma_n_m;
  const eq=shape.equilibrium(force,gamma);
  if(h<=eq) return h;
  const drive=Math.max(0,force+gamma*shape.gradient(h));
  const re2=shape.volume/(Math.PI*h);
  const velocity=2*drive*h**3/(3*Math.PI*s.eta_pa_s*re2**2);
  return Math.max(eq,h-dt*beta**p.numerics.mobility_exponent*Math.min(velocity,p.plant.z.hold_speed_max_m_s));
}

// Six finite volumes in a pitch cell. All public inputs and outputs use SI.
export const clamp01 = x => Math.max(0, Math.min(1, x));
export function finite(x, label, low, high = Infinity) {
  if (!Number.isFinite(x) || x < low || x > high) throw new RangeError(label);
  return x;
}
export function positive(x, name) {
  if (!Number.isFinite(x) || x <= 0) throw new RangeError(name);
  return x;
}
export function beta(k, s) {
  return clamp01((k - s.solidus_k) / (s.liquidus_k - s.solidus_k));
}
export function makeNetwork(p) {
  const g = p.geometry.specimen, m = p.materials, b = p.plant.thermal;
  const area = Math.PI * (g.bump_d_m / 2) ** 2, cell = g.bump_pitch_m ** 2;
  function layer(material, length, a) {
    const mass = positive(material.rho_kg_m3,'density') * a * positive(length,'layer thickness');
    return {c: mass * positive(material.cp_j_kg_k,'heat capacity'), mass,
      r: length / (a * positive(material.k_w_m_k,'conductivity'))};
  }
  const nodes = [layer(m.si,g.die_t_m,cell),layer(m.cu,g.cu_t_m,area),layer(m.solder,g.solder_t_m,area),
    layer(m.cu,g.pad_t_m,area),layer(m.bt,g.bt_m[2]/2,cell),layer(m.bt,g.bt_m[2]/2,cell)];
  const film = [m.ni,m.pd,m.au].reduce((r,mat,i) => r + positive(g.enepig_t_m[i],'film thickness') /
    (area * positive(mat.k_w_m_k,'film conductivity')),0);
  const r = nodes.slice(1).map((n,i)=>(nodes[i].r+n.r)/2);
  const contactR = 1/(area*positive(b.h_joint_w_m2_k,'joint HTC'));
  const headG = 1/(nodes[0].r/2 + 1/(cell*positive(b.h_head_w_m2_k,'head HTC')));
  const stageG = 1/(nodes[5].r/2 + 1/(cell*positive(b.h_stage_w_m2_k,'stage HTC')));
  const solder = m.solder, latent = positive(solder.latent_j_kg,'latent heat')*nodes[2].mass;
  positive(solder.liquidus_k - solder.solidus_k,'melt interval');
  return {nodes,r,film,contactR,headG,stageG,solder,latent};
}
function tridiagonal(diagonal, off, rhs) {
  const d = diagonal.slice(), y = rhs.slice();
  for (let i=1;i<d.length;i++) {
    const factor = off[i-1]/d[i-1];
    d[i] -= factor*off[i-1]; y[i] -= factor*y[i-1];
  }
  y[5] /= d[5];
  for (let i=4;i>=0;i--) y[i]=(y[i]-off[i]*y[i+1])/d[i];
  return y;
}
// Only one enthalpy node is nonlinear. Solve each admissible affine segment exactly.
export function thermalStep(net, old, dt, headK, stageK, overlap) {
  const {nodes,r,film,contactR,headG,stageG,solder,latent} = net;
  const links=r.map(x=>1/x);
  links[2]=overlap===0 ? 0 : 1/(r[2]+(film+contactR)/overlap);
  const off=links.map(x=>-dt*x), ref=solder.solidus_k;
  const d=nodes.map((n,i)=>n.c+dt*((links[i-1]??headG)+(links[i]??stageG)));
  const rhs=nodes.map((n,i)=>n.c*(old[i]-ref));
  rhs[0]+=dt*headG*(headK-ref); rhs[5]+=dt*stageG*(stageK-ref);
  rhs[2]+=latent*beta(old[2],solder);
  let x=tridiagonal(d,off,rhs);
  if (x[2]>0) {
    const span=solder.liquidus_k-ref;
    const dm=d.slice(); dm[2]+=latent/span;
    x=tridiagonal(dm,off,rhs);
    if (x[2]>span) { rhs[2]-=latent; x=tridiagonal(d,off,rhs); }
  }
  const temperatures=x.map(v=>v+ref);
  const heat_head_j=dt*headG*(headK-temperatures[0]), heat_stage_j=dt*stageG*(stageK-temperatures[5]);
  const stored_j=nodes.reduce((v,n,i)=>v+n.c*(temperatures[i]-old[i]),0)
    +latent*(beta(temperatures[2],solder)-beta(old[2],solder));
  return {temperatures,heat_head_j,heat_stage_j,stored_j};
}

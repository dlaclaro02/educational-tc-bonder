import {thermalDerivativeKPerS,thermalGapM} from '../../hardware/wp02/rom.mjs';
import {clip} from './controllers.mjs';

export function createSensor(config, dt, initial, seed) {
  const steps = Math.round(config.delay_s / dt);
  if (!Number.isFinite(config.tau_s) || config.tau_s<0 || config.delay_s<0 || steps>10000 ||
      !Number.isInteger(steps) || !Number.isFinite(config.noise_amplitude) || config.noise_amplitude<0) throw new RangeError('sensor');
  const history = Array(steps+1).fill(initial);
  let cursor = 0, filtered = initial, rng = seed >>> 0;
  const alpha = config.tau_s === 0 ? 1 : -Math.expm1(-dt / config.tau_s);
  return (truth, offset=0, failed=false) => {
    history[cursor] = truth;
    cursor = (cursor+1) % history.length;
    const raw = history[cursor];
    filtered += alpha * (raw-filtered);
    rng = (Math.imul(1664525, rng)+1013904223) >>> 0;
    return failed ? {raw:null, measured:null} : {raw, measured:filtered+offset+config.noise_amplitude*(2*rng/4294967296-1)};
  };
}

export function createPlant(hardware, p, dt) {
  const th = hardware.plant.thermal, a = th.ambient_k;
  const initial = () => ({head:Object.fromEntries(th.nodes.map(name=>[name,a])), stage:a});
  function heat(old, pHead, pStage, heatDrawW=0) {
    const d = thermalDerivativeKPerS(hardware, old.head, pHead);
    d.heater -= heatDrawW/th.head_c_j_k;
    const head = Object.fromEntries(th.nodes.map(name=>[name,Math.max(a,old.head[name]+dt*d[name])]));
    const stage = old.stage + dt*(pStage-(old.stage-a)/p.stage_r_k_w)/p.stage_c_j_k;
    return {head,stage};
  }
  const structure = hardware.plant.z.k_eff_n_m;
  const stiffness = 1 / (1/structure + 1/p.contact_stiffness_n_m);
  function thermalGap(thermal) {
    // Limit the WP02 fit to its documented chuck range. The guard handles any overtemperature.
    const chuck = clip(thermal.stage,...th.stage_scenario_range_k);
    return thermalGapM(hardware,thermal.head,chuck);
  }
  function contact(z, thermalGap, collapse, specimenPresent=true) {
    const free = p.initial_gap_m + thermalGap + collapse - z;
    const deformation = specimenPresent ? Math.max(0,-free) : 0;
    return {gap:Math.max(0,free),deformation,force:deformation*stiffness};
  }
  function motion(z, velocity, command, stalled) {
    const v = stalled ? 0 : velocity + (command-velocity)*(-Math.expm1(-dt/p.axis_tau_s));
    const pos = clip(z+v*dt,0,p.axis_max_m);
    return {z:pos,velocity:v>0&&pos===p.axis_max_m || v<0&&pos===0 ? 0 : v};
  }
  const toolSurface = thermal => th.tool_face_to_body_rise_ratio === undefined ? thermal.head.tool
    : a + (thermal.head.tool-a)*th.tool_face_to_body_rise_ratio;
  return {initial,heat,thermalGap,contact,motion,toolSurface,stiffness,ambient:a,headMax:th.head_power_max_w};
}

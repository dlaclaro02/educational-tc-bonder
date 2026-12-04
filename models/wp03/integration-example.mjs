// Browser or Node ES module. The controller supplies a plant interval, not a recipe setpoint.
import {createSpecimen} from './specimen.mjs';
import {squareScenario} from './solder.mjs';

export function createTeachingRun(parameters,run_id,initial_k) {
  const g=parameters.geometry.specimen;
  const scenario=squareScenario(6,1,g.bump_pitch_m);
  const model=createSpecimen(parameters,scenario,{run_id,initial_k});
  return {
    scenario,
    initial: plant=>model.initialSample(plant),
    tick(plant,dt=parameters.control.period_s) {
      const sample=model.advance(dt,plant);
      // WP05 may revolve R(z)=edge+bulge*sin(pi*z/h) and use dmax for clearance.
      return {sample,micro:{edge_radius_m:g.bump_d_m/2,height_m:sample.solder_h_m,
        bulge_m:sample.bulge_m,max_diameter_m:sample.solder_dmax_m},
        macro:{time_s:sample.t_s,force_contact_n:sample.force_contact_n,head_surface_k:sample.head_surface_k}};
    },
    finish: completion=>model.result(completion)
  };
}

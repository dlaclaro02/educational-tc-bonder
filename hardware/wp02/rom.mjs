/** WP02 five-body educational ROM. Temperatures and all inputs are SI. */
function checkMode(profile) {
  if (profile.use_mode !== 'simulation_only_provisional_opt_in' || profile.physical_release !== false) {
    throw new Error('Expected the WP02 provisional simulation profile');
  }
}

function checkInputs(profile, temperatures) {
  checkMode(profile);
  const thermal = profile.plant.thermal;
  if (Object.keys(temperatures).length !== thermal.nodes.length ||
      thermal.nodes.some(node => !Number.isFinite(temperatures[node]) || temperatures[node] <= 0)) {
    throw new Error('All five named node temperatures in kelvin are required');
  }
  return thermal;
}

export function thermalDerivativeKPerS(profile, temperatures, powerW) {
  const thermal = checkInputs(profile, temperatures);
  if (!Number.isFinite(powerW) || powerW < 0 || powerW > thermal.head_power_max_w) {
    throw new RangeError('Power is outside the selected provisional profile');
  }
  const ambient = thermal.ambient_k;
  const netW = Object.fromEntries(thermal.nodes.map((node, i) => {
    const T = temperatures[node];
    const loss = (thermal.node_ambient_g_w_k[i] + thermal.node_mount_g_w_k[i]) * (T - ambient)
        + thermal.node_rad_w_k4[i] * (T ** 4 - ambient ** 4);
    return [node, (node === 'heater' ? powerW : 0) - loss];
  }));
  for (const { a, b, conductance_w_k: g } of thermal.links) {
    const flowW = g * (temperatures[a] - temperatures[b]);
    netW[a] -= flowW;
    netW[b] += flowW;
  }
  return Object.fromEntries(thermal.nodes.map((node, i) => [node, netW[node] / thermal.node_c_j_k[i]]));
}

export function thermalGapM(profile, temperatures, chuckK) {
  const thermal = checkInputs(profile, temperatures);
  const [lo, hi] = thermal.stage_scenario_range_k;
  if (!Number.isFinite(chuckK) || chuckK < lo || chuckK > hi) {
    throw new RangeError('Chuck requires a separate kelvin input within the WP02 scenario range');
  }
  const { ref_k: ref, dgap_dstage_m_k: stage, dgap_dnodes_m_k: weights } = profile.plant.drift;
  return thermal.nodes.reduce((gap, part) => gap + weights[part] * (temperatures[part] - ref), stage * (chuckK - ref));
}

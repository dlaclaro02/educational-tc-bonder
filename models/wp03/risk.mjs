// T interpolated inside each interval, including when beta saturates at either end.
export function aboveInterval(a,b,threshold,dt) {
  if(a<=threshold && b<=threshold) return null;
  if(a>threshold && b>threshold) return [0,dt];
  const cross=dt*(threshold-a)/(b-a);
  return a<=threshold?[cross,dt]:[0,cross];
}
export function classify(r,rules) {
  const reasons=[];
  if(r.first_full_melt_s===null) reasons.push(r.melt_onset_s===null?'unmelted':'partial');
  else if(r.max_continuous_molten_s<rules.min_dwell_s) reasons.push('short_dwell');
  if(r.incomplete_contact) reasons.push('incomplete_contact');
  if(r.compression<rules.min_compression) reasons.push('low_compression');
  else if(r.compression<rules.borderline_compression) reasons.push('borderline_compression');
  if(r.clearance_final_m<=0) reasons.push('bridging');
  else if(r.clearance_final_m<=rules.clearance_m) reasons.push('squeeze');
  let risk_class='candidate';
  if(reasons.includes('bridging')) risk_class='bridging';
  else if(reasons.some(x=>['unmelted','partial','short_dwell','incomplete_contact','low_compression'].includes(x))) risk_class='bonding_risk';
  else if(reasons.includes('squeeze')) risk_class='squeeze_out';
  else if(reasons.includes('borderline_compression')) risk_class='borderline';
  return {risk_class,reasons};
}

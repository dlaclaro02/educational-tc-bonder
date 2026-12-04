export const clip = (value, low, high) => Math.max(low, Math.min(high, value));
export const ramp = (current, target, maximumChange) =>
  current + clip(target - current, -maximumChange, maximumChange);

export function createPID(gains, dt) {
  const {kp, ki, kd, d_tau_s: tau} = gains;
  if (![kp,ki,kd,tau].every(x => Number.isFinite(x) && x >= 0)) throw new RangeError('PID gains');
  let integral = 0, derivative = 0, previous = null;
  return {
    reset() { integral = 0; derivative = 0; previous = null; },
    step(target, measured, ff, low, high) {
      const error = target - measured;
      const slope = previous === null ? 0 : (measured - previous) / dt;
      derivative += dt / (dt + tau) * (slope - derivative);
      previous = measured;
      const base = ff + kp * error - kd * derivative;
      const tentative = integral + ki * error * dt;
      if (!((base + tentative > high && error > 0) || (base + tentative < low && error < 0))) integral = tentative;
      const raw = base + integral;
      return {output: clip(raw, low, high), saturated: raw <= low || raw >= high};
    }
  };
}
export function createThermalController(gains, dt, ambient, loss, maximum) {
  const pid = createPID(gains, dt);
  return {
    reset: pid.reset,
    step(target, measured, mode) {
      const ff = loss * (target - ambient);
      return mode === 'open_loop'
        ? {output:clip(ff,0,maximum),saturated:ff>=maximum||ff<=0}
        : pid.step(target,measured,ff,0,maximum);
    }
  };
}
export function createForceController(gains, dt, stiffness, speedLimit) {
  const pid = createPID(gains, dt);
  let priorTarget = 0;
  return {
    reset(target=0) { priorTarget = target; pid.reset(); },
    step(target, measured, motionFeedforward, mode, blockDescent) {
      const ff = (target - priorTarget) / (stiffness * dt) + motionFeedforward;
      priorTarget = target;
      const high = blockDescent ? 0 : speedLimit;
      return mode === 'open_loop'
        ? {output:clip(ff,-speedLimit,high),saturated:ff>high||ff< -speedLimit}
        : pid.step(target,measured,ff,-speedLimit,high);
    }
  };
}

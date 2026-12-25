// Contact-patch calibration in m/s², radians and seconds. The local axle
// velocities include yaw about the centre of gravity. See the NHTSA brush
// model summary and Stanford full-vehicle drift measurements in the handling
// notes. These coefficients are game calibrations, not measured tyre data.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const ramp = (lo, hi, x) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

// Shares of lateral load transfer at the front axle, lateral slip at peak
// force, and compliance after peak. These differ even among cars with the
// same driven wheels. Lower residual grip permits a more pronounced slide.
const SETUP = Object.freeze({
  '930': [.48, .146, .74],
  svj:   [.51, .118, .82],
  f40:   [.48, .139, .69],
  gt3:   [.49, .114, .83],
  chiron:[.56, .122, .84],
  r8:    [.52, .125, .81],
  amggt: [.55, .135, .72],
  gtr:   [.60, .130, .82]
});

function gripAtLoadSplit(share, transfer) {
  const imbalance = clamp(2 * transfer / Math.max(.1, share), 0, .97);
  // Two tyres of equal construction lose combined capacity when an axle
  // loads one more than the other. Fmax grows sublinearly with wheel load.
  return .5 * ((1 + imbalance) ** .84 + (1 - imbalance) ** .84);
}

function lateralForce(slip, capacity, peakAngle, residual) {
  const n = Math.abs(slip) / peakAngle;
  const elastic = 1 - Math.max(0, 1 - n) ** 3;
  const sliding = 1 - (1 - residual) * ramp(1, 3.4, n);
  return Math.sign(slip) * capacity * elastic * sliding;
}

export function createTyreContact(model, axle, spec, workshop) {
  const [stockTransfer, stockPeak, stockResidual] = SETUP[model];
  const frontTransfer = workshop?clamp(stockTransfer+workshop.suspension.trackTransfer,.38,.71):stockTransfer;
  const peakAngle = workshop?stockPeak*workshop.tires.peak:stockPeak;
  const residual = workshop?clamp(stockResidual*workshop.tires.residual,.62,.95):stockResidual;
  const frontArm = spec.wheelbase * (1 - axle.frontMass);
  const rearArm = spec.wheelbase * axle.frontMass;
  const radiusOfGyrationSq = (.43 * spec.wheelbase) ** 2 * axle.inertia;
  const trackWidth = 1.64 * spec.half;
  const brakeBias = workshop?.brakeBias??clamp(axle.frontMass + .20, .58, .76);
  const rearPeakAngle = peakAngle * 1.08;
  let frontSlip = 0, rearSlip = 0;
  const contact = {};
  function reset() {
    frontSlip = rearSlip = 0;
    contact.frontSlip = contact.rearSlip = contact.yawAccel = contact.pathRate = 0;
    contact.frontLimit = contact.rearLimit = 0;
    contact.frontReserve = contact.rearReserve = 1;
    return contact;
  }
  reset();
  return {reset, step(h, speed, beta, yawRate, steer, previousLat, frontLoad, frontDrive,
    thrust, serviceBrake, lock, lateralCapacity, longCapacity, groundLoad) {
    const cosBeta = Math.cos(beta), sinBeta = Math.sin(beta), cosSteer = Math.cos(steer);
    const forward = Math.max(4.3, speed * cosBeta);
    const side = -speed * sinBeta;
    // Relaxation follows distance travelled. Pressure/sideslip cannot vanish
    // in a single tick after a reversal of steering or brake release.
    const relaxation = -Math.expm1(-h * Math.min(29, 6 + speed * .88));
    frontSlip += relaxation * (-steer - Math.atan2(side + yawRate * frontArm, forward) - frontSlip);
    rearSlip += relaxation * (-Math.atan2(side - yawRate * rearArm, forward) - rearSlip);
    const rearLoad = 1 - frontLoad;
    const transfer = Math.abs(previousLat) * axle.cg / (9.81 * trackWidth);
    const loadF = gripAtLoadSplit(frontLoad, transfer * frontTransfer);
    const loadR = gripAtLoadSplit(rearLoad, transfer * (1 - frontTransfer));
    const useF = (thrust * frontDrive + serviceBrake * brakeBias) /
      Math.max(.2, longCapacity * frontLoad * loadF * groundLoad);
    const useR = (thrust * (1 - frontDrive) + serviceBrake * (1 - brakeBias)) /
      Math.max(.2, longCapacity * rearLoad * loadR * groundLoad);
    const rearUse = useR + .69 * lock;
    // Friction ellipse. The service brake leaves a small steering reserve
    // like basic ABS. A separately locked handbrake can exhaust the rear.
    const reserveF = Math.sqrt(1 - Math.min(.96, useF ** 2));
    const reserveR = Math.sqrt(1 - Math.min(.975, rearUse ** 2));
    const capF = lateralCapacity * frontLoad * loadF * reserveF * groundLoad;
    const capR = lateralCapacity * rearLoad * loadR * reserveR * groundLoad;
    const fyF = lateralForce(frontSlip, capF, peakAngle, residual) * cosSteer;
    const fyR = lateralForce(rearSlip, capR, rearPeakAngle, residual * (1 - .38 * lock));
    const fx = thrust * (frontDrive * cosSteer + (1 - frontDrive)) - serviceBrake;
    const steerThrust = (thrust * frontDrive - serviceBrake * brakeBias) * -Math.sin(steer);
    const frontForce = fyF + steerThrust;
    contact.frontSlip = frontSlip;
    contact.rearSlip = rearSlip;
    contact.frontReserve = reserveF;
    contact.rearReserve = reserveR;
    contact.frontLimit = ramp(.56, 1, Math.abs(frontSlip) / peakAngle);
    contact.rearLimit = ramp(.58, 1, Math.abs(rearSlip) / rearPeakAngle);
    contact.yawAccel = (frontForce * frontArm - fyR * rearArm) / radiusOfGyrationSq;
    contact.pathRate = ((frontForce + fyR) * cosBeta + fx * sinBeta) / Math.max(6, speed);
    return contact;
  }};
}

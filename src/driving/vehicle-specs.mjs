const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

// Reference: newsroom.porsche.com/en_US/products/porsche-klassik-magazine-guus-reinerink-taycan-turbo-23319.html
// Porsche Museum 1975 930 3.0: 4-speed, boxer six, 250 km/h, 0–100 in
// 5.5 s. These are separate game tunes; gear spacings, tyre forces and the
// optional nitro are approximations, not a licensed telemetry reproduction.
// Effective longitudinal force is bounded independently by tyre traction and
// wheel power per kilogram. These are game calibrations to distinct road-car
// archetypes, not manufacturer telemetry. Ratios give road speed (m/s) at
// redline. Dimensions describe the conservative collision body, not mirrors.
// Axle-load inputs for the game, not measured individual-car telemetry.
// Static front weight and effective CG height set longitudinal weight transfer.
// Front drive share is a *range*: the AWD clutch engages when rear rubber is
// busy and releases when unloaded. A handbrake does not give a free yaw kick.
const axle = (placement,frontMass,cg,frontIdle,frontLock,clutchRate,inertia,tail,spoolRise,spoolFall) =>
  Object.freeze({placement,frontMass,cg,frontIdle,frontLock,clutchRate,inertia,tail,spoolRise,spoolFall});
export const AXLES=Object.freeze({
  '930': axle('rear', .39,.51,0,0,0,1.03,.97,2.65,7),
  svj:   axle('mid',  .43,.43,.16,.39,5.0,.96,.86,0,0),
  f40:   axle('mid',  .42,.41,0,0,0,.85,1.30,2.45,5.5),
  gt3:   axle('rear', .40,.41,0,0,0,.86,.91,0,0),
  chiron:axle('mid',  .45,.47,.33,.46,3.2,1.20,.94,3.05,5.9),
  r8:    axle('mid',  .43,.47,.13,.43,5.8,1.00,.94,0,0),
  amggt: axle('front-mid',.48,.49,0,0,0,1.06,1.20,4.50,6.6),
  gtr:   axle('front',.54,.56,.04,.48,3.4,1.14,.93,3.85,6.5)
});
function chassis(s) {
  const driveShare=s.layout==='AWD'?.78:1;
  return Object.freeze({...s, tops:Object.freeze([0,...s.tops]),
    specificPower:s.specificPower??1000*s.kw/s.kg*(s.layout==='AWD'?.94:.96),
    steerResponse:s.steerResponse??clamp((1.48e3/s.kg)**.40*(2.61/s.wheelbase)**.64,.82,1.17),
    driveShare, scrub:s.scrub??(s.layout==='AWD'?1.6:1.34)});
}
export const VEHICLE_DYNAMICS=Object.freeze({
  '930':chassis({layout:'RWD',kg:1140,kw:191,wheelbase:2.30,half:1.01,span:2.22,steerResponse:1,lock:.62,grip:12.45,down:1.25,downK:.00050,
    tops:[21.6,36.4,54.4,70.9],red:6650,max:70,boostMax:81,idle:850,torque:6.30,specificPower:196,aero:.000447,brake:10.9,cut:.215,turbo:.18}),
  svj:chassis({layout:'AWD',kg:1525,kw:566,wheelbase:2.70,half:1.075,span:2.51,steerResponse:1,lock:.56,grip:12.9,down:2.9,downK:.00072,
    tops:[24.2,38.1,51.1,64.6,78.4,91.2,105],red:8600,max:95.8,boostMax:107.5,idle:950,torque:10.45,specificPower:391,aero:.00044,brake:13.65,cut:.136,turbo:0}),
  f40:chassis({layout:'RWD',kg:1254,kw:352,wheelbase:2.45,half:1.005,span:2.20,lock:.61,grip:11.95,down:1.60,downK:.00055,
    tops:[24,39,54,71,92],red:7750,max:89.3,boostMax:99.8,idle:990,torque:8.75,aero:.00037,brake:12.15,cut:.185,turbo:.29}),
  gt3:chassis({layout:'RWD',kg:1435,kw:375,wheelbase:2.46,half:.97,span:2.30,lock:.62,grip:14.0,down:3.05,downK:.00085,
    tops:[22.8,33,44,56,68,79,89],red:9000,max:88.2,boostMax:99,idle:900,torque:9.10,aero:.000365,brake:14.25,cut:.079,turbo:0}),
  chiron:chassis({layout:'AWD',kg:1995,kw:1103,wheelbase:2.71,half:1.035,span:2.28,lock:.52,grip:12.4,down:2.80,downK:.00065,
    tops:[26.5,41.5,58,74,92,108,123],red:6700,max:116.7,boostMax:126,idle:780,torque:13.1,aero:.000305,brake:13.65,cut:.094,turbo:.115}),
  r8:chassis({layout:'AWD',kg:1595,kw:449,wheelbase:2.65,half:.99,span:2.23,lock:.59,grip:13.05,down:1.90,downK:.00061,
    tops:[22.5,34,47.5,60.7,74,86,97],red:8700,max:91.5,boostMax:102,idle:890,torque:9.72,aero:.000340,brake:13.0,cut:.084,turbo:0}),
  amggt:chassis({layout:'RWD',kg:1640,kw:430,wheelbase:2.63,half:1.015,span:2.30,lock:.60,grip:12.7,down:2.50,downK:.00069,
    tops:[22,34.5,47,60.4,72.8,83,94],red:7100,max:88.3,boostMax:99,idle:760,torque:9.35,aero:.00034,brake:13.4,cut:.105,turbo:.115}),
  gtr:chassis({layout:'AWD',kg:1750,kw:419,wheelbase:2.78,half:.985,span:2.36,lock:.57,grip:12.9,down:2.1,downK:.00064,
    tops:[20.4,34.2,47.8,61.4,76.2,91.5],red:7100,max:87.5,boostMax:98,idle:810,torque:10.32,aero:.000335,brake:12.95,cut:.119,turbo:.095})
});

// The authored eye is a datum on each shell. Calibrate both driving positions
// from it in coachwork metres [inboard, lift, forward, pitch]. Pulling the
// standard eye forward gives some road back above the instrument hood without
// shrinking the gauges. The track position still clears the header under load.
const mounts={
 '930':{standard:[.008,.032,.025,-.075],race:[.026,.086,.201,-.041]},
 f40:  {standard:[.003,.012,.012,-.052],race:[.027,.074,.199,-.033]},
 gt3:  {standard:[.008,.007,.022,-.065],race:[.030,.053,.202,-.043]},
 gtr:  {standard:[.005,.004,.009,-.054],race:[.024,.080,.161,-.044]},
 svj:  {standard:[.009,.024,.011,-.055],race:[.032,.067,.179,-.037]},
 chiron:{standard:[.010,.027,.014,-.065],race:[.036,.073,.229,-.038]},
 r8:   {standard:[.010,.048,.010,-.072],race:[.026,.097,.198,-.045]},
 amggt:{standard:[.008,.031,.010,-.073],race:[.024,.073,.162,-.036]}
};

function position([x,y,z],[inboard,up,forward,pitch]){
 return {eye:[x-inboard,y+up,z+forward],pitch};
}

export function roadSeat(model,config){
 return {...config,datum:config.eye,...position(config.eye,mounts[model].standard)};
}
export function raceSeat(model,stock){
 return position(stock.datum??stock.eye,mounts[model].race);
}

export const defaultRaceFov=53;
export function raceFov(value){
 return Number.isFinite(value)?Math.max(44,Math.min(66,Math.round(value))):defaultRaceFov;
}

// Follow the actual rotation of the car into the bend. No road lookup: a
// driver choosing a fork, countersteering or in reverse keeps their own line.
export function cornerGlance(s,turn){
 const motion=Math.min(1,Math.max(0,(s.speed-1.5)/8));
 // A drifting car can be yawing into the corner while travelling towards
 // the outside. Let the eyes follow the signed travel direction as slip
 // grows. Keep the small turn-in lead under grip and never follow a spin.
 const slip=s.driftAngle||0;
 const blend=Math.min(1,Math.max(0,(Math.abs(slip)-.06)/.29));
 const entry=Math.tanh((s.yawRate||0)*1.85-turn*.33);
 const travel=-Math.tanh(slip*2.75);
 return motion*Math.max(0,Math.cos(slip))*.132*(entry+(travel-entry)*blend*blend*(3-2*blend));
}

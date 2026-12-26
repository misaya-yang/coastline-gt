// Coachwork-local metres from the production driver eye. These are measured
// against the fitted header, steering boss and the rake of each windscreen.
// +X is the driver's left, +Z faces the bonnet. The small offset towards the
// centre of the car opens up the view beside the near A pillar.
const mounts={
 '930':{inboard:.023,up:.079,forward:.194,pitch:-.041},
 f40:  {inboard:.024,up:.060,forward:.171,pitch:-.033},
 gt3:  {inboard:.025,up:.049,forward:.206,pitch:-.043},
 gtr:  {inboard:.021,up:.074,forward:.156,pitch:-.044},
 svj:  {inboard:.033,up:.051,forward:.161,pitch:-.037},
 chiron:{inboard:.036,up:.059,forward:.212,pitch:-.038},
 r8:   {inboard:.022,up:.088,forward:.185,pitch:-.045},
 amggt:{inboard:.019,up:.054,forward:.168,pitch:-.036}
};

export function raceSeat(model,stock){
 const {inboard,up,forward,pitch}=mounts[model];
 const [x,y,z]=stock.eye;
 return {eye:[x-inboard,y+up,z+forward],pitch};
}

export const defaultRaceFov=53;
export function raceFov(value){
 return Number.isFinite(value)?Math.max(44,Math.min(66,Math.round(value))):defaultRaceFov;
}

// Follow the actual rotation of the car into the bend. No road lookup: a
// driver choosing a fork, countersteering or in reverse keeps their own line.
export function cornerGlance(s,turn){
 const motion=Math.min(1,Math.max(0,(s.speed-1.5)/8));
 return motion*.132*Math.tanh((s.yawRate||0)*1.85-turn*.33);
}

// Camera and tyre foley read physical telemetry; they do not feed any signal
// back into the tyres, input, solver, race time or steering assist.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),v=(x,f=0)=>Number.isFinite(x)?x:f;
const ease=(a,b,n)=>{const t=clamp((n-a)/(b-a),0,1);return t*t*(3-2*t);};

// Return a stable, caller-owned structure: no per-frame upload or object churn.
export function createGripCamera(){
 let travel=0,chatter=0,roll=0,pitch=0,landing=0,dist=0;
 const o={yawBias:0,elevation:0,roll:0,pitch:0};
 function reset(){
  travel=chatter=roll=pitch=landing=dist=0;
  o.yawBias=o.elevation=o.roll=o.pitch=0;return o;
 }
 return {reset,step(s,dt,active,hood=false){
  if(!active)return reset();
  const h=clamp(v(dt,1/60),.001,.07), speed=Math.abs(v(s.speed)),ground=s.airborne?0:1,rolling=ease(4,19,speed)*ground;
  const af=1-Math.exp(-h*6.3),r=ease(.20,.84,v(s.roadRoughness))*.77+.23*ease(.16,1,v(s.shoulderRatio));
  chatter+=(r*rolling-chatter)*(1-Math.exp(-10.5*h));dist=(dist+h*Math.max(0,speed))%20600;
  // A pursuit rig follows the velocity as the rear breaks loose, exposing the
  // actual angle between body and its travel. Never simulate pulling the wheel.
  let diff=0;if(v(s.speed)>4&&ground&&!hood){
   const xx=v(s.vx),zz=v(s.vz);
   if(xx*xx+zz*zz>22){const a=Math.atan2(xx,zz)-v(s.yaw);diff=Math.atan2(Math.sin(a),Math.cos(a));}
  }
  const rear=ease(.13,.83,v(s.rearScrub)), slip=ease(.045,.42,Math.abs(v(s.driftAngle)));
  const aim=hood?0:clamp(diff,-.63,.63)*(.18+.27*rear)*slip*rolling;
  travel+=(aim-travel)*(1-Math.exp(-h*(Math.abs(aim)>Math.abs(travel)?8.7:4.8)));
  // Small, distance-driven sprung-mass motion on coarse surfaces only. Two
  // incommensurate long wavelengths keep it below eye-shaking engine frequency.
  const heave=(Math.sin(dist*1.34)*.58+Math.sin(dist*2.87+.74)*.27+Math.sin(dist*.77+1.6)*.15);
  const lateral=v(s.lateralAccel),lat=clamp(lateral/11.5,-1.12,1.12);
  const wantRoll=-lat*(hood?.0090:.0037)*ground*ease(7,19,speed);
  roll+=(wantRoll-roll)*af;
  // A rigid hood mount dips with braking. The chase rig inherits part
  // of the same motion, leaving the apex readable through hard stops.
  const accel=clamp(v(s.longitudinalAccel,v(s.accel)),-13,9);
  const wantPitch=accel*(hood?.00135:.00056)*ground*ease(1,8,speed);
  pitch+=(wantPitch-pitch)*(1-Math.exp(-h*9));
  const compression=-Math.min(.065,Math.max(0,v(s.landingImpact))*.011);
  landing+=(ground*compression-landing)*(1-Math.exp(-h*18));
  const roughMotion=chatter*heave*(hood?.017:.026);
  o.yawBias=hood?0:travel;
  o.elevation=ground*(roughMotion+v(s.suspensionTravel)*.35+landing*(hood?1:.68));
  o.roll=roll;o.pitch=pitch;return o;
 }};
}

// Perceptual targets; the gain values below are before the existing limiter.
// A front axle nearly out of lateral capacity makes airier scuff; a sliding
// rear keeps the established tonal howl. Never claim wheel slip from brake usage alone.
export function gripFoley(s,weather,out){
 const speed=Math.abs(v(s.speed)),r=ease(2,20,speed),touch=s.airborne?0:r;
 const rough=clamp(v(s.roadRoughness),0,1), grass=clamp(v(s.grassRatio,s.surface==='grass'?1:0),0,1);
 const loose=Math.max(v(s.roadGravelRatio),v(s.shoulderRatio,s.surface==='gravel'?1:0));
 const mixed=clamp((loose*.84+.21*rough)*(1-grass),0,1);
 const load=ease(.71,1.01,Math.max(v(s.frontTyreWork),v(s.tireUsage)));
 const turning=ease(2.8,8.4,Math.abs(v(s.lateralAccel)));
 const front=touch*load*turning*(1-.65*ease(.22,.87,v(s.rearScrub)));
 const rear=touch*ease(.22,.90,v(s.rearScrub))*ease(.030,.29,Math.abs(v(s.driftAngle)));
 out.front=front*(1-.68*mixed);out.rear=rear*(1-.72*mixed);
 // Coarse grains and pitted asphalt are not both amplified broadband hiss.
 // Coarse grains excite our short wheel-arch resonance; a wet/grass patch damps it.
 out.pebbles=touch*mixed*(.055+.042*ease(12,36,speed))*(weather==='rain'?.32:1);
 out.rolling=touch;out.surface=mixed;
 out.pebblePitch=.70+.50*ease(5,44,speed);return out;
}

// Per-axle combined force envelope and optional driver aids. Forces are
// accelerations in m/s², loads are fractions of vehicle weight. The elastic
// peak and the post-peak branch use continuous slip with finite recovery.
// Reference: NHTSA report DOT HS 812 574, sections 2.1 and 2.2.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const ramp=(lo,hi,x)=>{
 const t=clamp((x-lo)/(hi-lo),0,1);
 return t*t*(3-2*t);
};
const damp=(x,target,rate,dt)=>x+(target-x)*(-Math.expm1(-rate*dt));

export function resolveAssists(options){
 if(options===null||typeof options!=='object')return null;
 return Object.freeze({
  abs:options.abs!==false,tcs:options.tcs!==false,esp:options.esp!==false,manual:options.manual===true,
 });
}

function combinedLimit(axleLoad,capacity,lateral){
 return Math.max(.055,axleLoad*capacity*Math.sqrt(1-lateral*lateral));
}

function sides(axleShare,steeringSlip,travel,severity){
 const turn=clamp(travel*axleShare+.24*steeringSlip,0,1);
 return Math.min(.977,turn*(.93+.07*severity));
}

export function createGripAssists(options,{wheelbase,trackWidth,cg,diffLock}){
 const patch={frontLock:0,rearLock:0,frontSpin:0,rearSpin:0};
 const result={};
 function reset(){
  Object.assign(patch,{frontLock:0,rearLock:0,frontSpin:0,rearSpin:0});
  Object.assign(result,{
   absActive:false,tcsActive:false,espActive:false,frontLock:0,rearLock:0,wheelspin:0,
   lateralShare:1,frontReserve:1,rearReserve:1,yawMoment:0,entryMoment:0,drive:0,brake:0,correctiveDrag:0,recovery:1,
  });
  return result;
 }
 reset();

 function step(h,speed,requestDrive,requestBrake,brakePedal,brakeBias,frontDrive,frontLoad,staticLoad,
   normal,capLong,capSide,steer,lateral,beta,yawRate,frontSlip,rearSlip,hand,loose,wet,grounded,accelerating){
  if(!grounded||speed<.2||!accelerating){
   reset();
   result.drive=requestDrive;
   result.brake=requestBrake;
   return result;
  }
  const steerYaw=-Math.tan(steer)*speed/wheelbase;
  const desiredYaw=clamp(steerYaw,-capSide/Math.max(6,speed),capSide/Math.max(6,speed));
  const lateralDemand=clamp(Math.max(Math.abs(lateral)/Math.max(1,capSide),
   .72*Math.abs(steerYaw)*speed/Math.max(1,capSide)*ramp(5,14,speed)),0,1.12);
  // Trail braking transfers the load towards the steer axle while drive
  // torque or braking still consumes capacity at each axle.
  const balance=clamp((frontLoad-staticLoad)*1.3,-.16,.20);
  const frontLateral=sides(1+.37*balance,Math.abs(frontSlip)/.20,lateralDemand,loose);
  const rearLateral=Math.min(.984,sides(1-.45*balance,Math.abs(rearSlip)/.22,lateralDemand,loose)+.26*hand);
  const frontCap=combinedLimit(frontLoad,capLong*normal,frontLateral);
  const rearLoad=1-frontLoad;
  const rearCap=combinedLimit(rearLoad,capLong*normal,rearLateral);
  const insideTransfer=clamp(Math.abs(lateral)*cg/(9.81*trackWidth*rearLoad),0,.70);
  const drivenRearCap=rearCap*(1-.72*(1-diffLock)*insideTransfer);
  const frontDemand=Math.max(0,requestDrive)*frontDrive;
  const rearDemand=Math.max(0,requestDrive)*(1-frontDrive);
  const brakeF=Math.max(0,requestBrake)*brakeBias;
  const brakeR=Math.max(0,requestBrake)*(1-brakeBias);
  const driveFScale=frontDemand/frontCap,driveRScale=rearDemand/drivenRearCap;
  const brakeFScale=brakeF/frontCap,brakeRScale=brakeR/rearCap;
  const severity=(wet?.85:1)*(1-.24*loose);
  const settling=(wet?.79:1)*(1-.27*loose);

  const desiredSpinF=options.tcs?0:ramp(1.025,1.79,driveFScale);
  const desiredSpinR=options.tcs?0:ramp(1.025,1.79,driveRScale);
  const desiredLockF=options.abs?0:ramp(1.009,1.47,brakeFScale);
  const desiredLockR=options.abs?0:ramp(1.009,1.47,brakeRScale);
  patch.frontSpin=damp(patch.frontSpin,desiredSpinF,desiredSpinF>patch.frontSpin?9:10*settling,h);
  patch.rearSpin=damp(patch.rearSpin,desiredSpinR,desiredSpinR>patch.rearSpin?9:10*settling,h);
  patch.frontLock=damp(patch.frontLock,desiredLockF,desiredLockF>patch.frontLock?16:12*settling,h);
  patch.rearLock=damp(patch.rearLock,desiredLockR,desiredLockR>patch.rearLock?16:12*settling,h);

  // Retain the tyre's sliding force after lock or spin. Cutting wheel
  // torque/brake pressure holds the contact around the elastic maximum.
  const driveF=Math.min(frontDemand,frontCap)*(1-(.30-.06*severity)*patch.frontSpin);
  const driveR=Math.min(rearDemand,drivenRearCap)*(1-(.30-.06*severity)*patch.rearSpin);
  const stopF=Math.min(brakeF,frontCap*(options.abs?.975:1))*(1-(.34-.07*loose)*patch.frontLock);
  const stopR=Math.min(brakeR,rearCap*(options.abs?.975:1))*(1-(.34-.07*loose)*patch.rearLock);
  result.drive=driveF+driveR;
  result.brake=stopF+stopR;
  result.absActive=options.abs&&brakePedal>.12&&speed>3&&Math.max(brakeFScale,brakeRScale)>1.03;
  result.tcsActive=options.tcs&&requestDrive>.45&&Math.max(driveFScale,driveRScale)>1.04;
  result.frontLock=patch.frontLock;
  result.rearLock=patch.rearLock;
  result.wheelspin=Math.max(patch.frontSpin,patch.rearSpin);
  const reserveF=Math.sqrt(1-Math.min(.94,((driveF-stopF)/Math.max(.05,frontLoad*capLong*normal))**2));
  const reserveR=Math.sqrt(1-Math.min(.96,((driveR-stopR)/Math.max(.05,(1-frontLoad)*capLong*normal))**2));
  const elasticF=reserveF*(1-.82*patch.frontLock-.16*patch.frontSpin);
  const elasticR=reserveR*(1-.83*patch.rearLock-.29*patch.rearSpin);
  result.frontReserve=elasticF;
  result.rearReserve=elasticR;
  const share=frontLoad*elasticF+rearLoad*elasticR;
  result.lateralShare=clamp(share,.14,1);
  const recovering=Math.max(patch.frontLock,patch.rearLock,patch.rearSpin);
  result.recovery=1-(.35+.14*loose)*recovering;

  // Selective stability braking supplies a bounded moment and some drag.
  // Steady normal cornering, low-speed full lock and handbrake initiation
  // do not apply the intervention. There is no path or heading correction.
  const yawError=yawRate-desiredYaw;
  const unstable=Math.max(Math.abs(beta),.17*Math.abs(yawError));
  const espDemand=options.esp?ramp(.108,.30,unstable)*ramp(8,19,speed)*(1-ramp(.24,.57,hand)):0;
  result.yawMoment=espDemand*clamp(-2.3*beta-1.18*yawError,-2.4,2.4)*normal*severity;
  result.espActive=Math.abs(result.yawMoment)>.051;
  result.correctiveDrag=Math.min(.92,.41*Math.abs(result.yawMoment));
  const unload=clamp(frontLoad-staticLoad,0,.23);
  const turning=ramp(.065,.43,Math.abs(desiredYaw));
  result.entryMoment=Math.sign(desiredYaw)*unload*2.4*turning*(1-.70*patch.frontLock)*
    ramp(6,15,speed)*(1-ramp(.64,.94,brakePedal));
  return result;
 }
 return {reset,step};
}

import {inductionEnvelope,rideHeightFor,torqueAt} from '../workshop/performance.mjs';

const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(lo,hi,x)=>{
 const t=clamp((x-lo)/(hi-lo),0,1);
 return t*t*(3-2*t);
};

export function configureWorkshop(spec,axle,performance){
 const {layout,mass,setup,tune,redline,idle,gearTops,shiftDuration}=performance;
 const {aero,brakes,suspension,conversion,swap,powertrain}=setup;
 const awd=layout==='AWD';
 const converted=layout!==spec.layout;
 const ratio=mass/spec.kg;
 const rideHeight=rideHeightFor(performance);
 const downforce=aero.load*(.71+.58*tune.downforce)*(1-clamp(rideHeight,-.055,.075)*2.1)/ratio;
 const drag=(1+aero.drag+(.071+1.52*aero.drag)*(tune.downforce-.5))/ratio;
 const max=powertrain?Math.min(gearTops.at(-1)*.993,
   performance.carId==='chiron'&&performance.ecu!=='race'?spec.max:135):spec.max;
 const driveSpec={
  ...spec,layout,kg:mass,red:redline,idle,cut:shiftDuration,tops:powertrain?[0,...gearTops]:spec.tops,
  max,boostMax:powertrain?Math.min(gearTops.at(-1)*1.025,max+spec.boostMax-spec.max):spec.boostMax,
  brake:spec.brake*brakes.gain,steerResponse:spec.steerResponse*(1/ratio)**.29,
  down:spec.down*downforce,downK:spec.downK*downforce,aero:spec.aero*drag,
  driveShare:awd?.78:1,
  lock:spec.lock*suspension.steering,
 };
 const frontMass=clamp(axle.frontMass+(conversion*.53+swap*(axle.placement.startsWith('front')?.23:-.20))/mass,.31,.66);
 const frontIdle=awd?(converted?.155:axle.frontIdle):0;
 const frontLock=awd?clamp((converted?.398:axle.frontLock)+.10*(tune.lock-.35),frontIdle,.55):0;
 const axleSpec={
  ...axle,frontMass,cg:clamp(axle.cg+rideHeight-.055*(1-ratio),.29,.66),
  frontIdle,frontLock,clutchRate:awd?(converted?4.9:axle.clutchRate):0,
  inertia:axle.inertia*ratio**.32,
  tail:axle.tail*(1+(awd?.11:.21)*(tune.lock-.35))*(converted?(awd?.89:1.08):1),
  spoolRise:performance.boost.rise,spoolFall:performance.boost.fall,
 };
 return {driveSpec,axleSpec,rideHeight};
}

export function advanceBoost(performance,previous,rpm,throttle,dt){
 const boost=performance.boost;
 if(boost.kind==='na')return 0;
 const envelope=inductionEnvelope(boost,rpm),target=envelope*(boost.kind==='supercharger'?throttle:throttle**.63);
 const rate=target>previous?boost.rise:boost.fall;
 const response=-Math.expm1(-dt*rate);
 return previous+(target-previous)*response;
}

export function engineRpm(performance,wheelRpm,speed,throttle){
 const rollOut=performance.gearTops[0]*.57;
 const launch=(1-smooth(0,rollOut,speed))*throttle*(performance.setup.launchRpm-performance.idle);
 return clamp(Math.max(performance.idle+launch,wheelRpm),performance.idle,performance.redline+50);
}

export function wheelAcceleration(performance,rpm,gear,pressure){
 const availableTorque=torqueAt(performance.curve,rpm);
 const envelope=inductionEnvelope(performance.boost,rpm);
 const surplus=performance.boost.share*Math.max(0,envelope-pressure);
 const limiter=1-smooth(performance.redline*.985,performance.redline+35,rpm);
 const ratio=performance.ratios[gear-1];
 return availableTorque*(1-surplus)*limiter*ratio*performance.setup.efficiency/
  (performance.radius*performance.mass);
}

export function powerCut(performance,shiftTime,shiftDirection){
 if(shiftTime<=0)return 1;
 const total=performance.shiftDuration*(shiftDirection<0?.81:1);
 const progress=1-clamp(shiftTime/total,0,1);
 return mix(.08,1,smooth(.16,.98,progress));
}

export function availableThrust(requested,limit,frontLoad,frontDrive,lastLateral,grip,normalLoad,diffLock,cg,width){
 if(requested<=0)return 0;
 const normal=clamp(normalLoad,.34,1.32);
 const lateral=clamp(Math.abs(lastLateral)/Math.max(1,limit),0,.96);
 // Older handling parameters describe lateral force. The longitudinal
 // limit uses its own scale and the actual load on the driven tyres.
 const reserve=.90*grip*normal*Math.sqrt(1-lateral*lateral*.71);
 const axleTransfer=Math.abs(lastLateral)*cg/(9.81*width);
 const rearLoad=1-frontLoad;
 const insideRear=Math.max(.06,rearLoad*.5-.5*axleTransfer);
 // An open diff is limited by the lightly loaded inside wheel. Increasing
 // preload transfers part of the request to the loaded wheel on corner exit.
 const rearTransfer=mix(2*insideRear,rearLoad,.28+.72*diffLock);
 const front=Math.min(requested*frontDrive,reserve*frontLoad);
 const rear=Math.min(requested*(1-frontDrive),reserve*rearTransfer);
 return front+rear;
}

export function brakeForceWithBias(requested,axleLimit,frontLoad,bias){
 return Math.min(requested*bias,axleLimit*frontLoad)+Math.min(requested*(1-bias),axleLimit*(1-frontLoad));
}

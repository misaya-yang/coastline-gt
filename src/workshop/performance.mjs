import {AXLES,VEHICLE_DYNAMICS} from '../driving/vehicle-specs.mjs';
import {cleanBuild,hasBrakeOverride} from './build.mjs';
import {DONORS,ENGINES} from './performance-data.mjs';

const WATTS_PER_HP=745.699872;
const RPM_TO_RAD=Math.PI/30;
const NA=Object.freeze({kind:'na',share:0,start:1,end:2,rise:1,fall:1});
const EMPTY=Object.freeze([]);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const ease=(lo,hi,x)=>{
 const t=clamp((x-lo)/(hi-lo),0,1);
 return t*t*(3-2*t);
};
const powerOf=(rpm,nm)=>rpm*RPM_TO_RAD*nm/WATTS_PER_HP;
const TIRES=Object.freeze({
 stock:{dry:1,wet:1,loose:1,longitudinal:1,peak:1,residual:1,rolling:0},
 street:{dry:1.04,wet:1.11,loose:.99,longitudinal:1.015,peak:1.01,residual:1.01,rolling:.01},
 track:{dry:1.16,wet:.83,loose:.86,longitudinal:1.032,peak:.88,residual:.94,rolling:.035},
 drift:{dry:.93,wet:.93,loose:.92,longitudinal:.97,peak:1.17,residual:.91,rolling:.02},
 rally:{dry:.96,wet:1.05,loose:1.19,longitudinal:1.016,peak:1.10,residual:1.10,rolling:.063},
});
const SUSPENSION=Object.freeze({
 stock:{spring:1,damper:1,roll:1,trackTransfer:0,roughness:1,height:0,steering:1},
 street:{spring:1.12,damper:1.12,roll:.90,trackTransfer:.012,roughness:.98,height:-.008,steering:1.026},
 track:{spring:1.52,damper:1.29,roll:.67,trackTransfer:.036,roughness:1.11,height:-.021,steering:1.07},
 drift:{spring:1.29,damper:1.12,roll:.79,trackTransfer:.049,roughness:1.035,height:-.012,steering:1.14},
 rally:{spring:.73,damper:.84,roll:1.23,trackTransfer:-.022,roughness:.86,height:.031,steering:1.02},
});
// Both the garage rig and driving model use this static spring-seat offset.
// Dynamic compression and the visible arch stops are applied separately.
export function rideHeightFor({suspension,tune}){
 return SUSPENSION[suspension].height+tune.rideHeight*.01;
}
const AERO=Object.freeze({
 stock:{load:1,drag:0},
 street:{load:1.12,drag:.023},
 track:{load:1.57,drag:.109},
 drift:{load:1.25,drag:.072},
 rally:{load:1.16,drag:.059},
});
const BRAKES=Object.freeze({
 stock:{gain:1,capacity:1,cooling:1,fadeStart:.52},
 sport:{gain:1.07,capacity:1.25,cooling:1.22,fadeStart:.64},
 race:{gain:1.14,capacity:1.56,cooling:1.38,fadeStart:.73},
});

export function donorsFor(carId){
 return Object.hasOwn(DONORS,carId)?DONORS[carId]:EMPTY;
}

export function inductionEnvelope(profile,rpm){
 if(profile.kind==='na')return 0;
 if(profile.staged){
  return .62*ease(profile.start,profile.end*.73,rpm)+.38*ease(profile.end*.76,profile.end*1.15,rpm);
 }
 return ease(profile.start,profile.end,rpm);
}

function inductionFor(engine,intake){
 const original=engine.induction==='na'?NA:Object.freeze({
  kind:'turbo',share:engine.boostShare,start:engine.boostRpm[0],end:engine.boostRpm[1],
  rise:engine.rise,fall:engine.fall,staged:!!engine.staged,
 });
 if(intake==='turbo'){
  const existing=engine.induction==='turbo';
  return {original,boost:{
   kind:'turbo',share:existing?original.share+.06:.27,
   start:existing?original.start*.95:2100,end:existing?original.end*1.045:4850,
   rise:existing?original.rise*.88:3.35,fall:existing?original.fall:7.2,staged:original.staged,
  }};
 }
 if(intake==='supercharger'){
  return {original,boost:{kind:'supercharger',share:.25,start:930,end:2700,rise:18,fall:17}};
 }
 return {original,boost:original};
}

function stockTorque(engine,rpm){
 const first=engine.torque[0],last=engine.torque.at(-1);
 if(rpm<=first[0])return first[1];
 if(rpm>=last[0])return last[1]*Math.max(.70,1-(rpm-last[0])*.00022);
 for(let i=1;i<engine.torque.length;i++){
  const [hi,nm]=engine.torque[i];
  if(rpm<=hi){
   const [lo,prev]=engine.torque[i-1];
   return prev+(nm-prev)*((rpm-lo)/(hi-lo));
  }
 }
 return last[1];
}

function buildCurve(engine,idle,redline,build,original,boost){
 const rpmNodes=new Set([idle,redline,...engine.torque.map(p=>p[0]).filter(rpm=>rpm>=idle&&rpm<=redline)]);
 for(let rpm=Math.ceil(idle/100)*100;rpm<redline;rpm+=100)rpmNodes.add(rpm);
 return Object.freeze([...rpmNodes].sort((a,b)=>a-b).map(rpm=>{
  const envelope=inductionEnvelope(boost,rpm),fraction=rpm/redline;
  let nm=stockTorque(engine,rpm);
  if(build.intake==='turbo'){
   const increment=engine.induction==='na'?.255:engine.staged?.051:.158;
   // Intake restriction and heat balance flatten the added boost at very high rpm.
   nm*=1+increment*envelope*(1-.24*ease(.89,1,fraction));
  }else if(build.intake==='supercharger'){
   const offBoost=1-original.share*inductionEnvelope(original,rpm);
   // A belt-driven replacement has a useful low-rpm response. Blower drive
   // work grows with shaft speed, and the removed turbine no longer adds boost.
   const gain=engine.staged?.39:engine.induction==='na'?.31:.45;
   nm*=offBoost*(1+gain*envelope*(1-.17*ease(.80,1,fraction))-.105*fraction*fraction);
  }
  const breathing=ease(.35,.92,fraction);
  const exhaust=build.exhaust==='race'?.081:build.exhaust==='sport'?.037:0;
  const ecu=build.ecu==='race'?.091:build.ecu==='sport'?.045:0;
  const tuneable=boost.kind==='turbo'?(.53+.47*envelope):(.42+.58*breathing);
  nm*=1+exhaust*breathing+ecu*tuneable;
  return Object.freeze({rpm,nm,hp:powerOf(rpm,nm)});
 }));
}

export function torqueAt(curve,rpm){
 if(rpm<=curve[0].rpm)return curve[0].nm;
 if(rpm>=curve.at(-1).rpm)return curve.at(-1).nm;
 let a=0,b=curve.length-1;
 while(b-a>1){
  const m=(a+b)>>1;
  if(curve[m].rpm<=rpm)a=m;else b=m;
 }
 const lo=curve[a],hi=curve[b];
 return lo.nm+(hi.nm-lo.nm)*(rpm-lo.rpm)/(hi.rpm-lo.rpm);
}

function normalizeBuild(carId,raw){
 const {rims,paint,decals,...parts}=cleanBuild(raw,donorsFor(carId));
 // Explicitly selecting the existing driven axle is not a conversion.
 // Keep the saved choice intact. Only normalize the performance view.
 if(parts.drive.toUpperCase()===VEHICLE_DYNAMICS[carId].layout)parts.drive='stock';
 const count=VEHICLE_DYNAMICS[parts.engine==='stock'?carId:parts.engine].tops.length-1;
 return Object.freeze({
  ...parts,
  tune:Object.freeze({
   ...parts.tune,gears:Object.freeze(parts.tune.gears.slice(0,count)),
  }),
 });
}

function transmission(donorId,carId,build,redline,curve){
 const donor=VEHICLE_DYNAMICS[donorId],donorEngine=ENGINES[donorId],radius=ENGINES[carId].wheelRadius;
 const finalDrive=build.tune.finalDrive;
 const base=donor.tops.slice(1).map(speed=>donor.red*RPM_TO_RAD*donorEngine.wheelRadius/speed);
 // Adjacent gear sliders can cross. Keep a small minimum gap so both
 // shifts and speed ceilings remain physically ordered.
 const ratios=base.reduce((rows,ratio,i)=>{
  const progress=i/(base.length-1);
  const stage=build.gearbox==='sport'?.045:build.gearbox==='race'?.095:0;
  const pack=1+stage*(.40+.60*progress);
  const selected=ratio*build.tune.gears[i]*finalDrive*pack;
  rows.push(i?Math.min(selected,rows[i-1]*.967):selected);
  return rows;
 },[]);
 const gearTops=ratios.map(ratio=>redline*RPM_TO_RAD*radius/ratio);
 const shiftDuration=donor.cut*(build.gearbox==='race'?.54:build.gearbox==='sport'?.76:1);
 const upshiftRpm=ratios.map((ratio,i)=>{
  const next=ratios[i+1];
  if(!next)return redline;
  let rpm=redline*.965;
  // At wide-open throttle, change where wheel force in the next gear
  // overtakes the current gear. The rev limiter remains an independent stop.
  for(let r=redline*.80;r<rpm;r+=40){
   if(torqueAt(curve,r)*ratio<torqueAt(curve,r*next/ratio)*next){rpm=r;break;}
  }
  return Math.round(rpm);
 });
 return {radius,ratios:Object.freeze(ratios),gearTops:Object.freeze(gearTops),
  upshiftRpm:Object.freeze(upshiftRpm),maxGear:ratios.length,shiftDuration,
  transmissionType:donorEngine.shift};
}

function sameAsStock(build){
 return Object.entries(build).every(([key,value])=>key==='tune'?(
  value.finalDrive===1&&value.gears.every(ratio=>ratio===1)&&value.lock===.35&&!hasBrakeOverride(value)&&
  value.rideHeight===0&&value.downforce===.5
 ):value==='stock');
}

const stockCache=new Map();
export function performanceFor(carId,rawBuild){
 const known=Object.hasOwn(VEHICLE_DYNAMICS,carId)?carId:'svj';
 const build=normalizeBuild(known,rawBuild);
 const stock=sameAsStock(build);
 if(stock&&stockCache.has(known))return stockCache.get(known);
 const {engine,intake,exhaust,ecu,gearbox,drive,brakes,weight,aero,suspension,tires,tune}=build;
 const donorId=engine==='stock'?known:engine;
 const body=VEHICLE_DYNAMICS[known],donor=VEHICLE_DYNAMICS[donorId],plant=ENGINES[donorId];
 const redline=donor.red+(ecu==='race'?(plant.staged?80:175):ecu==='sport'?65:0);
 const idle=donor.idle;
 const layout=drive==='stock'?body.layout:drive.toUpperCase();
 const conversion=layout===body.layout?0:layout==='AWD'?Math.round(39+body.kg*.027):-Math.round(20+body.kg*.013);
 const induced=intake==='turbo'?(plant.induction==='turbo'?4:22):intake==='supercharger'?(plant.induction==='turbo'?8:17):0;
 const removed=body.kg*(weight==='race'?.117:weight==='sport'?.053:0);
 const hardware=(gearbox==='race'?-6:gearbox==='sport'?-3:0)+(brakes==='race'?-9:brakes==='sport'?1:0)+
  (aero==='track'?13:aero==='stock'?0:5)+(exhaust==='race'?-7:exhaust==='sport'?-3:0)+(suspension==='stock'?0:2);
 const swap=plant.packMass-ENGINES[known].packMass+(donorId===known?0:12);
 const mass=Math.round(body.kg-removed+conversion+induced+hardware+swap);
 const {original,boost}=inductionFor(plant,intake);
 const curve=buildCurve(plant,idle,redline,build,original,boost);
 const peakHp=Math.max(...curve.map(p=>p.hp)),peakNm=Math.max(...curve.map(p=>p.nm));
 const driveSpec=transmission(donorId,known,build,redline,curve);
 const factoryBrakeBias=clamp(AXLES[known].frontMass+.20,.58,.76);
 const effectiveBrake=brakes!=='stock'||hasBrakeOverride(tune);
 const powertrain=donorId!==known||intake!=='stock'||exhaust!=='stock'||ecu!=='stock'||gearbox!=='stock'||
  layout!==body.layout||tune.finalDrive!==1||tune.gears.some(ratio=>ratio!==1);
 const setup=Object.freeze({
  conversion,swap,tires:Object.freeze({...TIRES[tires]}),suspension:Object.freeze({...SUSPENSION[suspension]}),
  aero:Object.freeze({...AERO[aero]}),brakes:Object.freeze({...BRAKES[brakes]}),effectiveBrake,powertrain,
  // Bias is an absolute axle split when the player overrides it. Otherwise
  // retain the original vehicle's factory brake balance and ABS calibration.
  factoryBrakeBias,brakeBias:hasBrakeOverride(tune)?tune.brakeBias:factoryBrakeBias,
  launchRpm:plant.launchRpm,engineBrake:(plant.packMass<230?.89:1.08),
  efficiency:layout==='AWD'?.86:.91,
 });
 const result=Object.freeze({
  ...build,build,stock,carId:known,donorId,engineName:plant.name,engineSource:plant.source,
  induction:boost.kind,boost:Object.freeze(boost),layout,redline,idle,mass,peakHp,peakNm,curve,
  ...driveSpec,setup,
 });
 if(stock)stockCache.set(known,result);
 return result;
}

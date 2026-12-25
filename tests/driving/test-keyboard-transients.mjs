import { archiveURL } from '../support/archive-paths.mjs';
// Fixed input, no state injections. Repeat both hands at hairpin, sweep and
// high-entry speeds. Compare rear slip against *velocity* heading at turn-in;
// a big body rotation alone is not an improvement in steering authority.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
import * as current from '../../src/driving/physics.mjs';
const prior=process.argv[2]&&await import(archiveURL('src/driving/physics.mjs',process.argv[2]));
const arena={length:8e6,width:1e4,sample:s=>({s,x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false};
const hz=120,h=1/hz,D=180/Math.PI,wrap=n=>Math.atan2(Math.sin(n),Math.cos(n)),round=x=>+x.toFixed(3),ids=Object.keys(current.VEHICLE_DYNAMICS);
function run(create,id,v,side,mode,steeringPreset='normal'){
  const c=create(arena,{model:id}),s=c.state,dt=(steer,throttle,brake,handbrake)=>c.update(h,{digitalSteer:true,steer:side*steer,throttle,brake,handbrake,steeringPreset});
  for(let k=0;k<9000&&s.speed*3.6<v;k++)dt(0,1,0,0);
  assert(s.speed*3.6>=v,'reach entry');
  const angle=()=>-side*Math.atan2(s.vx,s.vz)*D;
  const hair=mode==='hairpin',swap=mode==='reverse',coast=mode==='release',slide=mode!=='reverse';
  const change=hair?96:72,total=change+170;
  let peak=0,theta=0,x0=s.x,z0=s.z,dist=0,stable=0,catchSec=null,crossSec=null,overshoot=0;
  let path=0,cross=0,turnAfter=0,peakRateStep=0,peakN=0,minV=s.speed,lastRate=0,reverseRate=null;
  for(let i=0;i<total;i++){
    const ox=s.x,oz=s.z;
    let wheel=i<change?1:coast?0:-1;
    if(i>=change+86)wheel=0;
    const pull=slide&&i>=15&&i<(hair?45:61);
    const gas=i<change?(hair?.64:.70):coast?.15:.32;
    dt(wheel,gas,hair&&i<30?.26:0,pull);
    assert(Number.isFinite(s.speed)&&Number.isFinite(s.vx));
    dist+=Math.hypot(s.x-ox,s.z-oz);
    const body=-side*s.yaw*D,slip=-side*s.driftAngle*D,rate=-side*s.yawRate*D;
    const deltaR=Math.abs(rate-lastRate);lastRate=rate;
    if(i>=change)peakRateStep=Math.max(peakRateStep,deltaR);
    if(i<change){peak=Math.max(peak,slip);peakN=Math.max(peakN,Math.abs(rate));}
    if(i===change-1){path=angle();cross=-(s.x-x0)*side;theta=body;minV=s.speed;}
    if(i>=change){
      const j=i-change+1;
      if(Math.abs(slip)<3)stable++;else stable=0;
      if(stable===10&&catchSec===null)catchSec=(j-9)*h;
      if(rate<-.6&&crossSec===null)crossSec=j*h;
      if(j<=52)overshoot=Math.max(overshoot,-slip);
      if(j===60){turnAfter=angle();reverseRate=rate;}
    }
  }
  return {path,cross,peak,catchSec,crossSec,overshoot,turnAfter,reverseRate,rateStep:peakRateStep,entryExitKmh:minV*3.6};
}
const scenarios=[['hairpin',65],['hairpin',85],['counter',115],['counter',155],['release',115],['release',155],['reverse',80],['reverse',145]];
const rows=[],worst=[];
for(const [mode,v] of scenarios)for(const id of ids){
  const r=run(current.createVehicle,id,v,1,mode);
  const mirror=run(current.createVehicle,id,v,-1,mode);
  assert.deepEqual(r,mirror,id+' mirrored gesture '+v);
  assert(r.path>2&&r.cross>.21&&r.peak<35&&r.catchSec!==null&&r.catchSec<1.25,id+' recoverable '+JSON.stringify({mode,v,r}));
  if(mode==='reverse')assert(r.crossSec!==null&&r.crossSec<.5&&r.reverseRate<-.4,id+' actual steering/yaw sign change');
  if(mode==='counter')assert(r.overshoot<6.2,id+' no reverse-snap');
  assert(r.rateStep<14,'bounded yaw acceleration, no instant reversal');
  const old=prior&&run(prior.createVehicle,id,v,1,mode),out={id,mode,v,...r};
  if(old){out.deltaPath=r.path-old.path;out.deltaRecovery=r.catchSec-old.catchSec;if(mode==='hairpin'&&out.deltaPath<-.25)worst.push(out);}
  rows.push(out);
}
const summary={};
for(const [mode,v] of scenarios){
 const batch=rows.filter(r=>r.mode===mode&&r.v===v);
 const ext=key=>[Math.min(...batch.map(r=>r[key])),Math.max(...batch.map(r=>r[key]))].map(round);
 summary[mode+'@'+v]={pathRangeDeg:ext('path'),peakRangeDeg:ext('peak'),clear3DegSec:ext('catchSec'),
  ...(mode==='reverse'?{directionSwapsSec:ext('crossSec')}:{})};
 if(prior){summary[mode+'@'+v].pathGainsDeg=ext('deltaPath');summary[mode+'@'+v].changeClear3Sec=ext('deltaRecovery');}
}
console.log(JSON.stringify(summary));
console.log('worse hairpin approach paths >0.25º vs prior:',JSON.stringify(worst.map(r=>[r.id,r.v,round(r.deltaPath)])));
if(process.env.DRIVING_TAPES)console.log(JSON.stringify(rows,(_,v)=>typeof v==='number'?round(v):v));
console.log('PASS 128 mirrored keyboard hairpin/counter/neutral-release/slalom replays; yaw and realised path measured independently.');

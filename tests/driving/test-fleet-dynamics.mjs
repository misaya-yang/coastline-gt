// Deterministic player-input replays, no value injection or scripted car path.
// node test-fleet-dynamics.mjs : measures all eight real vehicle instances.
import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS as specs} from '../../src/driving/physics.mjs';
import {createTrack} from '../../src/world/track.mjs';
import * as T from '../../vendor/three/build/three.module.js';
const dt=1/120,deg=180/Math.PI,clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),r=x=>+x.toFixed(3);
const ids=['930','svj','f40','gt3','chiron','r8','amggt','gtr'];
assert.deepEqual(Object.keys(specs).sort(),ids.slice().sort());
const flat=width=>({length:1e6,width,sample:s=>({s,x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false});
const arena=flat(10000),track=createTrack(T,null);
const keys=(car,input)=>car.update(dt,{digitalSteer:true,...input});
function upTo(car,v){
  let ticks=0;
  while(car.state.speed<v&&ticks<36000){keys(car,{throttle:1});ticks++;}
  assert.ok(car.state.speed>=v,'launch target reached');return ticks*dt;
}
function acceleration(model){
  const c=createVehicle(arena,{model}),s=c.state;
  assert.equal(s.model,model);assert.equal(s.driveLayout,specs[model].layout);
  assert.equal(c.halfWidth,s.halfWidth);assert.equal(c.halfLength,s.halfLength);
  const t=upTo(c,100/3.6),stopStart=s.z;
  let stop=0;for(let k=0;k<1200;k++){
    keys(c,{brake:1});if(s.speed<.08){stop=s.z-stopStart;break;}
  }
  assert(stop>20&&stop<47,'real braking distance 100 km/h to stop');
  c.reset();
  let maxGear=1;
  for(let i=0;i<140/dt;i++){keys(c,{throttle:1});maxGear=Math.max(maxGear,s.gear);}
  assert.equal(maxGear,specs[model].tops.length-1,model+' actually reaches its final ratio');
  return {t100:r(t),stopM:r(stop),gears:maxGear,cruiseKmh:r(s.speed*3.6)};
}
function bend(model,sgn,shift,counter=true){
  const c=createVehicle(arena,{model}),s=c.state;
  upTo(c,115/3.6);
  const v=s.speed,heading0=Math.atan2(s.vx,s.vz);
  let peak=0,releaseSpeed=0,releaseSlip=0,sturdy=0,catchSec=null,overshoot=0,travelDeg=0,earlyHeading=0;
  for(let i=0;i<244;i++){
    const steer=i<67?sgn:i<124&&counter?-sgn:0;
    keys(c,{steer,throttle:i<67?.64:i<124?.39:.45,handbrake:shift&&i>=8&&i<53});
    const slip=-s.driftAngle*sgn*deg;
    const path=-wrap(Math.atan2(s.vx,s.vz)-heading0)*sgn*deg;
    if(i<67)peak=Math.max(peak,slip);
    if(i===20)earlyHeading=path;if(i===52){releaseSpeed=s.speed*3.6;releaseSlip=slip;}
    if(i===66)travelDeg=path;
    if(i>=67){
      if(Math.abs(slip)<3)sturdy++;else sturdy=0;
      if(sturdy===12&&catchSec===null)catchSec=(i-66-11)*dt;
      if(i<124)overshoot=Math.max(overshoot,-slip);
    }
  }
  return {peakDeg:r(peak),releaseSlip:r(releaseSlip),scrubKmh:r(v*3.6-releaseSpeed),travelDeg:r(travelDeg),earlyHeading:r(earlyHeading),catchSec:catchSec==null?null:r(catchSec),overshoot:r(overshoot)};
}
function soil(model,road){
  const c=createVehicle(road,{model,autoRecover:false}),s=c.state;upTo(c,68/3.6);
  let first=null;
  for(let i=0;i<620;i++){
    keys(c,{steer:i<165?1:0,throttle:i<165?.53:1});
    if(!first&&s.grassRatio>.98)first=i;
  }
  return {kmh:s.speed*3.6,grass:s.grassRatio,first};
}
// Reference SAT, intentionally independent of the gameplay solver. Includes
// the vertices touching the real beam, not merely the road station or center.
function penetration(state,half,span,road) {
  const a=state.yaw,c=Math.cos(a),s=Math.sin(a),{x,z}=state,r=Math.hypot(half,span);
  const nearby=road.barrierSegmentsIn({minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r},[]);
  const car=[[-half,-span],[-half,span],[half,span],[half,-span]].map(([u,v])=>({x:x+u*c+v*s,z:z-u*s+v*c}));
  let max=0;
  for(const q of nearby){
    let min=Infinity;
    for(const axis of [...q.edges,{nx:c,nz:-s},{nx:s,nz:c}]){
      const f=k=>k.x*axis.nx+k.z*axis.nz,r=car.map(f),t=q.vertices.map(f);
      min=Math.min(min,Math.max(...r)-Math.min(...t),Math.max(...t)-Math.min(...r));
      if(min<=0)break;
    }
    max=Math.max(max,min);
  }
  return max;
}
function barriers(model){
 let hits=0,maxOverlap=0,centerTicks=0,maxExcess=0;
 for(const [station,dir] of [[-8,-1],[73,1],[190,-1],[443,-1]]){
  const car=createVehicle(track,{model,autoRecover:false}),q=car.state;car.reset(station);
  let impact=false;
  for(let i=0;i<640;i++){
    const {speed,x,z}=q;
    keys(car,{throttle:i<475?1:0,brake:i>=475?1:0,steer:i<31?0:i<370?-dir:dir});
    impact ||= q.impact>.06;
    const excess=Math.hypot(q.x-x,q.z-z)-Math.max(Math.abs(speed),Math.abs(q.speed))*dt;
    maxExcess=Math.max(maxExcess,excess);
    for(const f of track.barrierFaces(q.s))if(q.lateral*f.side>f.inner&&q.lateral*f.side<f.outer&&Math.abs(q.speed)>3)centerTicks++;
    maxOverlap=Math.max(maxOverlap,penetration(q,car.halfWidth,car.halfLength,track));
  }
  hits+=Number(impact);
 }
 assert(hits>=3&&centerTicks===0&&maxOverlap<.01&&maxExcess<.16,
   JSON.stringify({model,hits,maxOverlap,centerTicks,maxExcess}));
 return {hits,maxOverlapM:r(maxOverlap),centerTicks,maxCorrectionM:r(maxExcess)};
}
const output={};
for(const id of ids) {
 const speed=acceleration(id),right=bend(id,1,true),left=bend(id,-1,true),grip=bend(id,1,false),noCatch=bend(id,1,true,false);
 assert.deepEqual(right,left,id+' mirror pair has no left or right bias');
 assert(right.peakDeg>8&&right.peakDeg<36&&right.releaseSlip>6&&right.peakDeg>grip.peakDeg+5,id+' slip '+JSON.stringify(right));
 assert(right.scrubKmh>1&&right.scrubKmh<18,id+' visible speed scrub '+JSON.stringify(right));
 assert(right.earlyHeading>.10&&right.travelDeg>2.2,id+' turns the real path');
 assert(right.catchSec!==null&&right.catchSec<.71&&right.overshoot<5,id+' recoverable '+JSON.stringify(right));
 assert(noCatch.catchSec===null||noCatch.catchSec>right.catchSec,id+' countersteer actually improves recovery');
 const asphalt=soil(id,arena),grass=soil(id,flat(4.0));
 assert.equal(asphalt.grass,0);assert(grass.grass>.99&&grass.first!==null&&grass.kmh<asphalt.kmh*.88,id+' four-tyre grip loss matters');
 output[id]={...speed,drift115:right,asphaltKmh:r(asphalt.kmh),grassKmh:r(grass.kmh),barriers:barriers(id)};
 console.log(id,JSON.stringify(output[id]));
}
assert(new Set(ids.map(id=>output[id].t100)).size===8,'eight actually distinct acceleration tapes, not eight names');
assert(output.chiron.t100<output.svj.t100&&output.svj.t100<output.f40.t100&&output['930'].t100>output.f40.t100);
assert(output.chiron.cruiseKmh>390&&output['930'].cruiseKmh<254);
assert(output.gt3.stopM<output['930'].stopM-5&&output.gt3.drift115.earlyHeading>output.chiron.drift115.earlyHeading);
console.log('PASS: eight unique vehicle calibrations, 115 km/h drift input both directions; automatic gearbox, braking, power-vs-dirt and real hull-vs-world impact/reverse replays.');

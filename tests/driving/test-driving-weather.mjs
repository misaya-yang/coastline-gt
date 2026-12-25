// All distances/time are measured from the integrated car under input, never
// by copying a published brake constant. Fog is an AI visibility change, not
// a different tyre. The wet road also supports an on-course gravel seam.
import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS as specs} from '../../src/driving/physics.mjs';
import {createTrack} from '../../src/world/track.mjs';import * as T from '../../vendor/three/build/three.module.js';import {createRivals} from '../../src/race/rivals.mjs';
const h=1/120,D=180/Math.PI;
const flat={length:1e8,width:1e4,sample:s=>({s,x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false};
function launch(car,v){let i=0;for(;i<5600&&car.state.speed<v;i++)car.update(h,{throttle:1,digitalSteer:true});assert(car.state.speed>=v);return i*h;}
function stop(id,weather){
 const q=createVehicle(flat,{model:id,weather});const secs=launch(q,100/3.6),s=q.state,p=s.z;
 for(let i=0;i<1800&&s.speed>.08;i++)q.update(h,{brake:1,digitalSteer:true});assert(s.speed<=.08,'braking stops the car');
 return {secs,dist:s.z-p};
}
function slide(id,weather){
 const c=createVehicle(flat,{model:id,weather}),s=c.state;launch(c,100/3.6);
 let peak=0,recover=null,stable=0,atRelease,atCatch;
 for(let i=0;i<240;i++){
   c.update(h,{throttle:i<82?.78:.25,steer:i<82?1:i<145?-1:0,handbrake:i>=12&&i<58,digitalSteer:true});
   const slip=-s.driftAngle*D;
   if(i<82)peak=Math.max(peak,slip);
   if(i===81)atRelease=slip;
   if(i===116)atCatch=slip;
   if(i>=82){stable=Math.abs(slip)<3?stable+1:0;if(stable===13&&!recover)recover=(i-81-12)*h;}
 }
 return {peak,atRelease,atCatch,recover};
}
// Same 79.2 km/h approach, no handbrake: a progressive hairpin entry,
 // full accelerator through the exit. Compare wheel workload plus actual
 // body-to-velocity angle, not a cosmetic wet effects coefficient.
function poweredExit(id,weather) {
 const c=createVehicle(flat,{model:id,weather,inputTelemetry:true}),q=c.state;
 launch(c,22);let angle=0,tyreWork=0;
 for(let i=0;i<227;i++){
   c.update(h,{steer:Math.min(1,i/18),throttle:i<85?.32:1,digitalSteer:true});
   if(i>=85){angle=Math.max(angle,Math.abs(q.driftAngle)*D);tyreWork=Math.max(tyreWork,q.rearTyreWork);}
 }
 return {angle,tyreWork};
}
function fogMatch(id){
 const d=createVehicle(flat,{model:id}),q=createVehicle(flat,{model:id,weather:'fog'});
 for(let i=0;i<2400;i++){
   const j=i%600,k={throttle:j>320?.42:1,steer:j<130?0:j<250?.87:j<331?-1:0,brake:j>375&&j<440?.41:0,handbrake:j>148&&j<189,boost:j>=482&&j<525,digitalSteer:true};
   const a=d.update(h,k),b=q.update(h,k);
   for(const f of ['x','z','speed','yaw','driftAngle','rpm','gear','boostReserve','frontScrub','rearScrub'])assert.equal(a[f],b[f],id+': fog never changes '+f);
 }
}
let rows={};const round=n=>+n.toFixed(3);
for(const id of Object.keys(specs)){
 const dry=stop(id,'clear'),rain=stop(id,'rain'),a=slide(id,'clear'),b=slide(id,'rain');
 const d=poweredExit(id,'clear'),w=poweredExit(id,'rain');
 assert(w.angle>d.angle && w.tyreWork>d.tyreWork+.045,id+' wet powered corner exit raises real rear slip/tyre work');
 if(id==='f40'||id==='amggt')assert(w.angle-d.angle>2.1,id+' wet powerful RWD requires appreciably more exit patience');
 assert(rain.dist>dry.dist*1.12&&rain.dist<dry.dist*1.40&&rain.secs>dry.secs&&rain.secs<dry.secs*1.23,id+' wet acceleration and braking should visibly change without ice physics');
 assert(b.peak<32&&b.recover&&b.recover<.72,id+' recoverable wet drift');
 fogMatch(id);
 rows[id]={stopDryM:dry.dist,stopWetM:rain.dist,dry100s:dry.secs,rain100s:rain.secs,dryPeak:a.peak,wetPeak:b.peak,wetCatchSec:b.recover,poweredRearDeg:[d.angle,w.angle]};
}
const mixRoad={...flat,surfaceType:s=>s>=120?'gravel':'asphalt'};
const c=createVehicle(mixRoad,{model:'f40'});let gravel=false,intermediate=false;
for(let i=0;i<3500;i++){
 const s=c.update(h,{throttle:1});if(s.s<119)continue;
 intermediate||=s.roadGravelRatio>0&&s.roadGravelRatio<1;
 if(s.s>140&&s.roadGravelRatio>.97){assert.equal(s.onCourse,true);assert.equal(s.surface,'gravel');assert.equal(s.shoulderRatio,0);assert.equal(s.grassRatio,0);gravel=true;break;}
}
assert(gravel&&intermediate,'on-course aggregate affects axle contact without counting as an offroad or an instant switch');
const tr=createTrack(T,null,{circuitId:'ginestre'});for(const id of ['gtr','f40']){
 const fastest={};for(const w of ['clear','rain','fog']){
   const g=createRivals(tr,{model:id,weather:w}),r=g.rivals[0];let max=0;
   for(let i=0;i<1800;i++){g.update(h);if(i<600)continue;max=Math.max(max,r.plan.targetSpeed);}
   assert.equal(r.state.weather,w);fastest[w]=max;
 }
 assert(fastest.fog<fastest.clear*.96&&fastest.rain<fastest.clear*.98,JSON.stringify(fastest));
}
console.log(JSON.stringify(rows,(_,v)=>typeof v==='number'?round(v):v));
console.log('PASS eight longer wet stops, eight recoverable wet slides, eight stronger wet power-on rear slips, exact fog/dry player tapes, section-gravel crossover and visibility-aware rival speed planning');

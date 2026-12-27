// A/B the untouched main-road footprint, then drive the four new roads
// through the real fixed-step vehicle. The cut/recovery cases use poses.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {offsetPoint,roadSupport} from '../../../src/world/road-network.mjs';
import {createVehicle,ROAD_MATERIALS,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {createBarrierContact} from '../../../src/driving/barrier-contact.mjs';
import {freeRecovery} from '../../../src/driving/grid-contact.mjs';
import {createRace,wrap} from '../../../src/race/race.mjs';

const dt=1/120,unit=x=>Math.max(0,Math.min(1,x));
const modes=[{model:'f40',weather:'clear'},{model:'r8',weather:'rain',wheelDynamics:true}];

function originalRoad(t,options){
 const baseline={...t,project:t.projectMain,branches:undefined,inJunction:undefined,
  surfaceType:undefined,segmentAt:undefined,crestPhysics:undefined,retainMainDynamics:false};
 const a=createVehicle(t,options),b=createVehicle(baseline,options);
 for(let i=0;i<440;i++){
  const input={throttle:i<360?.84:0,digitalSteer:true,steer:i>=170&&i<178?1:0};
  const q=a.update(dt,input),r=b.update(dt,input);
  assert.ok(q.s<t.branches[0].start&&!q.impact);
  for(const key of ['x','z','y','speed','roadPitch','normalLoad','roadRoughness']){
   assert.equal(q[key],r[key],t.circuitId+' main-lane '+key);
  }
 }
}

function drive(t,b,options){
 const car=createVehicle(t,{...options,autoRecover:false}),q=car.reset(b.start-60);
 const race=createRace(t);race.reset(b.start-60);
 const spec=VEHICLE_DYNAMICS[options.model];
 const at=d=>d<0?t.sample(b.start+d):d>b.length?t.sample(b.end+d-b.length):b.sample(d);
 let changes=0,straddled=false,early=false,grip=1,coast=0,release,delta;
 for(let i=0;i<4800&&q.s<b.end+25;i++){
  const prior=q.branchId,pitch=q.roadPitch,bank=q.roadBank;
  const d=prior?q.branchS:q.s<b.start?q.s-b.start:q.s>b.end?b.length+q.s-b.end:b.project(q.x,q.z).s;
  const p=at(d+6+q.speed*.4),dx=p.x-q.x,dz=p.z-q.z;
  const turn=2*Math.sin(Math.atan2(dx,dz)-q.yaw)/Math.max(4,Math.hypot(dx,dz));
  const steer=-Math.atan(spec.wheelbase*turn)/(.045+spec.lock/(1+(q.speed/10.3)**1.42));
  const error=16-q.speed;
  if(t.circuitId==='alpine'&&q.branchS>45&&coast<181){
   // Let both exponential pedal filters settle for half a second first.
   if(coast===60||coast===180){
    assert.ok(q.throttle<.00002&&q.brake<.000001&&q.gear===2);
    if(coast===60)release=q.speed;else delta=q.speed-release;
   }
   coast++;
   car.update(dt,{steer});
  }else car.update(dt,{steer,throttle:unit(.15+error*.32),brake:unit(-error*.33)});
  race.update(dt,q);
  assert.ok(q.onCourse&&!q.impact&&!q.airborne&&!race.state.routeBlocked&&!race.state.wrongWay,b.id+' at '+q.s);
  assert.ok(Math.abs(q.roadPitch-pitch)<.025&&Math.abs(q.roadBank-bank)<.015,'false bank or ramp across a Y');
  assert.ok(q.normalLoad>.65&&q.normalLoad<1.35,'implausible unloading at controlled speed');
  if(prior!==q.branchId)changes++;
  if(q.wheels)straddled||=q.wheels.some(w=>w.surface===b.surface)&&q.wheels.some(w=>w.surface==='asphalt');
  early||=!q.branchId&&q.s<b.start+b.mouths[0].d&&q.roadLatGrip<.9999;
  grip=Math.min(grip,q.roadLatGrip);
 }
 assert.ok(q.s>b.end+24&&changes===2&&!q.branchId,'drive in and out exactly once');
 assert.ok(early&&(!q.wheels||straddled),'tyres enter before the centre of the car');
 assert.ok(Math.abs(grip-ROAD_MATERIALS[b.surface].lateral)<.001);
 assert.ok(Math.abs(q.roadLatGrip-1)<.001&&q.normalLoad===1);
 return delta;
}

function exits(t,b){
 const hull=createBarrierContact(t,{halfWidth:1.08,halfLength:2.52});
 const mid=b.sample(b.length*.5);
 for(const side of [-1,1]){
  const across={...offsetPoint(mid,side*(b.halfWidth+3)),yaw:mid.yaw};
  const hit=hull.sweep(mid,across);
  assert.ok(hit?.contacts.some(q=>q.id==='branch:'+b.id+':'+side),'side beam must protect its own road');
 }
 // A perfectly legal inside line used to lose 0.76 m at an oblique merge,
 // giving the racer a one-tick wrong-way flag and spoiling a clean split.
 const race=createRace(t);
 for(const side of [-.65,.65]){
  let last;
  for(let d=0;d<b.length;d+=.2){
   const {x,z}=offsetPoint(b.sample(d),side*b.halfWidth),p=t.project(x,z);
   if(!d)race.reset(p.s);
   race.update(dt,{...p,x,z,y:roadSupport(t,p),speed:24,roadWidth:p.width});
   assert.ok(!race.state.routeBlocked&&!race.state.wrongWay);
   if(last!==undefined)assert.ok(p.s>=last-.001&&p.s-last<.55,b.id+' discontinuous race progress');
   last=p.s;
  }
 }
 // Both sweeps use the open flare. Only the first still has a continuous
 // paved or gravel strip. Crossing the empty median cannot earn a time.
 for(const extra of [-6,2]){
  const p=b.sample(b.mouths[0].d+extra),a=t.projectMain(p.x,p.z);
  race.reset(a.s);
  for(let i=0;i<=100;i++){
   const x=a.x+(p.x-a.x)*i/100,z=a.z+(p.z-a.z)*i/100,q=t.project(x,z);
   race.update(dt,{...q,x,z,y:roadSupport(t,q),speed:24,roadWidth:q.width});
  }
  assert.equal(race.state.routeBlocked,extra>0);
  assert.equal(race.relocate(b.end),false);
  const time=race.state.time;
  race.relocate(b.start-8);
  assert.ok(!race.state.routeBlocked&&race.state.time===time&&race.state.progress===wrap(b.start-8,t.length));
 }
 const s=t.project(mid.x,mid.z).s;
 assert.ok(Math.hypot(mid.x-t.sample(s).x,mid.z-t.sample(s).z)>20);
 assert.equal(freeRecovery(t,s,s,s,[{...mid,speed:0}]),s,'a different road cannot occupy this reset spot');
 const incoming=b.sample(b.length-47*.77);
 assert.equal(t.project(incoming.x,incoming.z).branchId,b.id);
 assert.equal(freeRecovery(t,b.end,b.end,b.end,[{...incoming,speed:47}]),null,'reserve a real merge');
}

for(const circuitId of ['alpine','desert','city']){
 const t=createTrack(T,null,{circuitId,layout:circuitId==='alpine'?'classic':'grand'});
 assert.equal(t.branches.length,circuitId==='alpine'?2:1);
 for(const mode of modes){
  originalRoad(t,mode);
  const changes=t.branches.map(b=>drive(t,b,mode));
  if(circuitId==='alpine')assert.ok(changes[1]-changes[0]>1.7,'opposite grades must affect off-throttle speed');
 }
 for(const b of t.branches)exits(t,b);
}
console.log('Four fork approaches, grade and surface transfer, original main-road response, cuts and grid recovery passed.');

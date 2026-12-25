import { archiveURL } from '../support/archive-paths.mjs';
// Frozen foundation A/B on the real Coastline track; player inputs only.
// Usage: node test-handling-polish.mjs [directory containing packaged modules]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [T,{createTrack},{createVehicle}]=await Promise.all([
 import(archiveURL('vendor/three/build/three.module.js',base)),
 import(archiveURL('src/world/track.mjs',base)),
 import(archiveURL('src/driving/physics.mjs',base))
]);
const road=createTrack(T),dt=1/120,deg=180/Math.PI;
const clamp=(x,l=-1,h=1)=>Math.max(l,Math.min(h,x));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const turn=s=>-Math.sign(angle(road.sample(s+22).yaw-road.sample(s+2).yaw));
const diff=(a,b)=>((a-b+1.5*road.length)%road.length)-road.length*.5;
const round=(n,d=3)=>n==null?n:Number(n.toFixed(d));
const drive=(car,input)=>car.update(dt,{digitalSteer:true,...input});
const vehicle=handling=>createVehicle(road,{model:'930',handling});
const pose=({handling:_,...q})=>q; // actual physics state, not profile label
function approach(entry,kmh,handling){
 const car=vehicle(handling),q=car.state;
 car.reset(entry-138);
 const target=kmh/3.6,inside=-turn(entry);
 let key=0;
 for(let n=0;n<120*23&&diff(q.s,entry)<0;n++){
  const aim=road.sample(q.s+7.5+.42*Math.max(0,q.speed)),d=-inside*.36;
  const x=aim.x+Math.cos(aim.yaw)*d,z=aim.z-Math.sin(aim.yaw)*d;
  const err=angle(q.yaw-Math.atan2(x-q.x,z-q.z)),dv=target-q.speed;
  if(n%9===0)key=Math.abs(err)<.014?0:Math.sign(err);
  const input={steer:key,throttle:Number(dv>-.2),brake:Number(dv< -1)*.30};
  drive(car,input);
  assert.ok(q.impact<.045&&Math.abs(q.lateral)<road.width+.2);
 }
 assert.ok(diff(q.s,entry)>=0&&Math.abs(q.speed*3.6-kmh)<4.2,'reach the start of the selected bend');
 for(let n=0;n<45;n++){
  const input={steer:turn(entry),throttle:1,handbrake:n>=9};
  drive(car,input);
 }
 return car;
}
function overheld(entry,handling,mode){
 const car=approach(entry,84,handling),q=car.state,sign=-turn(entry),initial=pose(q);
 const samples=[],byM={};
 const start=q.s;let settled=0,recovery=null,contact=null,reversal=0;
 for(let i=1;i<=144;i++){
  const active=mode==='release'?i<=72:mode==='repress'?(i<=65||i>84):true;
  const ox=q.x,oz=q.z;
  drive(car,{steer:active?sign:0,throttle:1});
  const t=i*dt, correction=Math.hypot(q.x-ox-q.vx*dt,q.z-oz-q.vz*dt);
  if(contact==null&&(q.impact>.04||correction>.14))contact=t;
  if(Math.abs(q.driftAngle)*deg<3)settled++;else settled=0;
  if(recovery==null&&settled===13)recovery=t-12*dt;
  if(contact==null)reversal=Math.max(reversal,sign*-q.driftAngle*deg);
  const observed={t,kmh:q.speed*3.6,lateral:q.lateral*sign,head:angle(Math.atan2(q.vx,q.vz)-q.roadYaw)*sign*deg};
  samples.push(observed);
  for(const m of [8,12,16])if(!byM[m]&&diff(q.s,start)>=m&&contact==null)byM[m]=observed;
 }
 return {initial,samples,byM,recovery,contact,reversal};
}
const catches=[];
for(const entry of [632,1160]){
 const old=overheld(entry,'foundation','hold'),now=overheld(entry,'polished','hold'),
  second=overheld(entry,'polished','repress'),release=overheld(entry,'polished','release');
 assert.deepEqual(now.initial,old.initial,'same 930 chassis and tyres at Shift release');
 assert.deepEqual(second.initial,now.initial);assert.deepEqual(release.initial,now.initial);
 assert.ok(now.recovery+.035<old.recovery&&now.reversal<4,'faster catch without reverse snap');
 for(const m of [8,12,16]){
  assert.ok(now.byM[m].lateral>old.byM[m].lateral+.19,'actual position, same along-track distance, before any barrier');
 }
 assert.ok(old.contact!==null,'control version reproduces a prolonged opposite-lock hit');
 assert.ok(now.contact===null||now.contact>old.contact+.075,'gain time for the driver to react; not a guarantee to take a tight curve at 84 km/h with one key held');
 assert.ok(second.samples[119].kmh>now.samples[119].kmh+3&&
  Math.abs(second.samples[119].head)>Math.abs(release.samples[119].head)+3,
  'a genuine release and new key press restores ordinary turning without a dead key or throttle lock');
 catches.push({entry,entryKmh:84,settledSec:[round(old.recovery),round(now.recovery)],
  regainRoomAt16m:round(now.byM[16].lateral-old.byM[16].lateral),
  prolongedContactSec:[round(old.contact),round(now.contact)],
  repeatingOwnTurnAfterReleaseKmh:round(second.samples[119].kmh)});
}

function brush(handling,start,side,target){
 const car=vehicle(handling),q=car.state;car.reset(start);
 let key=0;
 for(let i=0;q.s<start+75&&i<3000;i++){
  const p=road.sample(q.s+7.5+q.speed*.41),d=5.9*side;
  const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw),err=angle(q.yaw-Math.atan2(x-q.x,z-q.z));
  if(i%12===0)key=Math.abs(err)>.011?Math.sign(err):0;
  const u=target-q.speed;
  drive(car,{steer:key,throttle:clamp(.22+u*.55,0,1),brake:clamp((-.56-u)*.34,0,.48)});
 }
 for(let i=0;i<350&&q.impact<=.025;i++)drive(car,{steer:-side,throttle:.33});
 assert.ok(q.impact>.025&&q.impact<.36&&q.impactMaterial==='rail','test catches a real shallow rail touch');
 const first=pose(q),travel=q=>angle(Math.atan2(q.vx,q.vz)-q.roadYaw)*deg;
 let head=travel(q),jump=0,clear=null,secondHit=0,peakSlip=0;
 for(let i=0;i<156;i++){
  const impact=q.impact;
  drive(car,{steer:i<.04*120?-side:i<.04*120+34?side:0,throttle:.37});
  // Guardrail doesn't end; the driver's input separates the car.
  assert.ok(road.hasRail(q.s,side));
  if(clear==null&&side*q.lateral<road.width-1)clear=(i+1)*dt;
  const v=travel(q);jump=Math.max(jump,Math.abs(v-head));head=v;
  peakSlip=Math.max(peakSlip,Math.abs(q.driftAngle)*deg);
  if(i>3&&q.impact>impact+.02)secondHit++;
 }
 return {first,clear,jump,peakSlip,secondHit,kmh:q.speed*3.6};
}
const brushes=[];
for(const [start,side,target] of [[80,1,17],[190,-1,20],[1630,1,17],[111,-1,17]]){
 const old=brush('foundation',start,side,target),now=brush('polished',start,side,target);
 assert.deepEqual(now.first,old.first,'same real rail contact on each version');
 assert.ok(now.jump<old.jump*.56&&now.peakSlip<old.peakSlip-4,'less jump in true velocity, not just steering camera');
 assert.ok(now.clear!=null&&now.clear<.47&&now.secondHit===0&&Math.abs(now.kmh-old.kmh)<1,
  'small guardrail release still clears the wall, no speed injection or re-hit');
 brushes.push({atM:round(now.first.s),speedKmh:round(now.first.speed*3.6),side,clearSec:[round(old.clear),round(now.clear)],
  worstVelocityHeadingJumpDeg:[round(old.jump),round(now.jump)]});
}

function link(handling,entry,anotherPull){
 // Replay a fixed, shared input clock (not line following within the slide).
 // Explicit second Shift after 0.2s of opposing steer should transfer slip;
 // control replay with the same steering and no second pull shouldn't.
 const car=vehicle(handling),q=car.state,sgn=turn(entry),target=71/3.6;
 car.reset(entry-138);let key=0;
 for(let n=0;n<3500&&q.s<entry;n++){
  const p=road.sample(q.s+7.5+Math.abs(q.speed)*.42);
  const err=angle(q.yaw-Math.atan2(p.x-q.x,p.z-q.z)),du=target-q.speed;
  if(n%10===0)key=Math.abs(err)>=.012?Math.sign(err):0;
  drive(car,{steer:key,throttle:clamp(du*.45+.18,0,1),brake:clamp((-.48-du)*.29,0,.65)});
 }
 const flip=45+Math.round(.16*120),pull=flip+24,lift=flip+Math.round((.16+.35)*120);
 let handoff=null,maxSlip=0,threshold=null,bendAt=null,maxLateral=0,impact=0;
 for(let i=0;i<=150;i++){
  const newShift=anotherPull&&i>=pull&&i<lift;
  if(i===flip)handoff=pose(q);
  drive(car,{steer:i<flip?sgn:-sgn,throttle:i<flip?1:.68,handbrake:i<45&&i>=9||newShift});
  maxLateral=Math.max(maxLateral,Math.abs(q.lateral));impact=Math.max(impact,q.impact);
  if(i>=pull&&i<=flip+62){
   maxSlip=Math.max(maxSlip,q.driftAngle*sgn*deg);
   if(threshold==null&&q.driftAngle*sgn*deg>5)threshold=(i-pull+1)*dt;
  }
  if(i===132)bendAt=angle(Math.atan2(q.vx,q.vz)-q.roadYaw)*sgn*deg;
 }
 return {handoff,maxSlip,threshold,bendAt,maxLateral,impact};
}
const links=[];
for(const entry of [632,1160]){
 const old=link('foundation',entry,true),now=link('polished',entry,true),one=link('polished',entry,false);
 assert.deepEqual(now.handoff,old.handoff);assert.deepEqual(now.handoff,one.handoff);
 assert.ok(now.threshold!=null&&now.threshold+dt<old.threshold&&now.maxSlip>=old.maxSlip+1.1,
  'true second Shift rotates into the new slide without stale opposite bias');
 assert.ok(now.bendAt>old.bendAt+.65,'second gesture also changes the actual trajectory');
 assert.ok(one.threshold===null&&one.maxSlip<4&&now.impact===0&&now.maxLateral<road.width,
  'same steering without second Shift must not produce a second drift impulse');
 links.push({entry,newSlipAbove5Sec:[round(old.threshold),round(now.threshold)],
  secondRoadRelativeMovementDeg:[round(old.bendAt),round(now.bendAt)]});
}
const flat={length:1e6,width:150,sample:s=>({x:0,y:0,z:s,yaw:0}),project:(x,z)=>({x:0,y:0,z,s:z,lateral:x,yaw:0}),hasRail:()=>false};
function normalDrive(handling,model,digital){
 const c=createVehicle(flat,{model,handling}),samples=[];c.reset(180);
 for(let i=0;i<120*15;i++){
  c.update(dt,{digitalSteer:digital,throttle:1,steer:i>=420&&i<432?1:0,boost:i>=480&&i<600?1:0});
  if(i%60===0)samples.push(pose(c.state));
 }
 return samples;
}
for(const model of ['930','svj'])for(const digital of [false,true]){
 assert.deepEqual(normalDrive('polished',model,digital),normalDrive('foundation',model,digital),
  'ordinary acceleration, nitro and short corrections have preserved simulation');
}
const traffic=vehicle('polished');
traffic.trafficContact(.6,.8,0,2.0);
assert.equal(traffic.state.impactMaterial,'car');
assert.ok(traffic.state.impact>.1);
traffic.reset();
assert.equal(traffic.state.impactMaterial,null);
console.log(JSON.stringify({catches,brushes,links,ordinaryDrive:'930/SVJ and pad/keyboard match',carContactMaterial:'car'},null,2));

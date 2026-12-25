// Deterministic causal A/B for Coastline GT's digital handling. No direct
// state writes: every branch replays an identical, physically driven tape.
// `node test-steering-foundation.mjs --strict` enforces the causal gates.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createVehicle} from '../../src/driving/physics.mjs';

const force=process.argv.includes('--strict'), json=process.argv.includes('--json'), h=1/120, deg=180/Math.PI;
const road=createTrack(T), model='930';
const clamp=(x,a=-1,b=1)=>Math.min(b,Math.max(a,x));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const rel=(a,b)=>((a-b+1.5*road.length)%road.length)-.5*road.length;
const turnAt=s=>-Math.sign(angle(road.sample(s+22).yaw-road.sample(s+2).yaw));
const round=(v,n=3)=>Number.isFinite(v)?Number(v.toFixed(n)):v;
const copy=({handling:_,...q})=>q; // build label is metadata, not a physical state
const make=handling=>createVehicle(road,{model,handling});

// The same controller tape is used by *both* handling implementations. Run
// analogue until the exact release; this intentionally bypasses the change
// under test so all private timing (pedal, turbo, steering, slip) also agrees.
// Then test the typical all-keyboard sequence separately, with each variant
// paired at its own common release instead of overclaiming cross-build match.
function makeTape(entry,kmh,digital,handling){
 const start=entry-138, car=make(handling);car.reset(start);
 const q=car.state, tape=[], inside=-turnAt(entry), target=kmh/3.6;
 let hold=0, mode='approach';
 function tick(input){
  const before=q.s;tape.push(input);car.update(h,input);
  assert.ok(q.impact<.045&&Math.abs(q.lateral)<road.width+.2&&Math.abs(rel(q.s,before))<1.9,
   `Unclean ${mode} ${handling}, digital=${digital}, entry=${entry}, ${kmh} km/h: ${JSON.stringify({s:q.s,side:q.lateral,impact:q.impact})}`);
 }
 for(let n=0;n<120*23&&rel(q.s,entry)<0;n++){
  const reach=7.5+.42*Math.max(0,q.speed), aim=road.sample(q.s+reach);
  const targetOffset=-inside*.36; // modest shared outside trim, not special-cased by speed or build
  const x=aim.x+Math.cos(aim.yaw)*targetOffset,z=aim.z-Math.sin(aim.yaw)*targetOffset;
  const err=angle(q.yaw-Math.atan2(x-q.x,z-q.z));
  const speedError=target-q.speed;
  if(digital&&n%9===0)hold=Math.abs(err)<.014?0:Math.sign(err);
  const steer=digital?hold:clamp(err*2.75+.082*q.yawRate);
  const throttle=digital?Number(speedError>-.2):clamp(.25+.52*speedError,0,1);
  const brake=digital?Number(speedError< -1)*.30:clamp((-.30-speedError)*.31,0,.64);
  tick({steer,throttle,brake,digitalSteer:digital});
 }
 const onset=copy(q);
 assert.ok(rel(q.s,entry)>-.0001&&rel(q.s,entry)<.47&&Math.abs(q.speed*3.6-kmh)<4.2,
  'agreed physical entry station and speed: '+JSON.stringify({entry,kmh,actual:q.speed*3.6,s:q.s,handling,digital}));
 mode='0.30s Shift pull';
 for(let n=0;n<45;n++)tick({steer:turnAt(entry),throttle:1,handbrake:n>=9,digitalSteer:digital});
 return {start,tape,onset,release:copy(q)};
}
function replay(tape,hand){
 const car=make(hand);car.reset(tape.start);
 for(const keys of tape.tape)car.update(h,keys);
 assert.deepEqual(copy(car.state),tape.release,'all branches and analogue-conditioned implementations must really start at the exact same release pose');
 return car;
}
function runBranch(tape,hand,entry,steer,brake=0){
 const car=replay(tape,hand),q=car.state,inside=-turnAt(entry),base=q.s;
 const timeline=[], distances={};
 let tHit=Infinity, tOutside=Infinity,stable=0,firstCatch=null,standingSlip=0;
 let maxAbsLat=0,maxCorrection=0,minSpeed=Infinity,peakReversal=0,earlyReversal=0;
 const report=t=>{
  const p=road.project(q.x,q.z),cross=(q.vx*Math.cos(p.yaw)-q.vz*Math.sin(p.yaw))*inside;
  const vec=(q.vx*Math.sin(p.yaw)+q.vz*Math.cos(p.yaw));
  return {t,s:rel(p.s,base),cross,inside:p.lateral*inside,heading:angle(Math.atan2(q.vx,q.vz)-p.yaw)*inside*deg,
   body:angle(q.yaw-p.yaw)*inside*deg,slip:q.driftAngle*inside*deg,kmh:q.speed*3.6,impact:q.impact,
   roadSide:p.lateral,preImpact:t<tHit};
 };
 let a=report(0);timeline.push(a);
 const sign=Math.sign(q.driftAngle)||inside;
 for(let n=1;n<=144;n++){
  const x=q.x,z=q.z;
  car.update(h,{steer:steer*turnAt(entry),throttle:brake?0:1,brake,digitalSteer:true});
  const t=n*h, y=Math.hypot(q.x-x-q.vx*h,q.z-z-q.vz*h);
  if(q.impact>.04||y>.14)tHit=Math.min(t,tHit);
  if(Math.abs(q.lateral)>road.width)tOutside=Math.min(t,tOutside);
  maxCorrection=Math.max(maxCorrection,y);
  maxAbsLat=Math.max(maxAbsLat,Math.abs(q.lateral));minSpeed=Math.min(minSpeed,q.speed*3.6);
  peakReversal=Math.max(peakReversal,-q.driftAngle*sign*deg);
  if(t<=.55)earlyReversal=Math.max(earlyReversal,-q.driftAngle*sign*deg);
  if(Math.abs(q.driftAngle)>8/deg&&t>.10)standingSlip+=h;
  stable=Math.abs(q.driftAngle)<3/deg?stable+1:0;
  if(stable===13&&firstCatch===null)firstCatch=t-(stable-1)*h;
  assert.ok(Object.values(q).filter(x=>typeof x==='number').every(Number.isFinite),'finite state on physical keyboard branch');
  const b=report(t);timeline.push(b);
  for(const m of [3,5,8,10,12,15,18])if(!distances[m]&&a.s<m&&b.s>=m){
   const w=(m-a.s)/(b.s-a.s), vals=['t','cross','inside','heading','body','slip','kmh'];
   distances[m]=Object.fromEntries(vals.map(f=>[f,a[f]+(b[f]-a[f])*w]));
   distances[m].preImpact=b.preImpact;
  }
  a=b;
 }
 const spark=timeline.some(f=>f.impact>.04);
 return {timeline,distances,timeToContact:Number.isFinite(tHit)?tHit:null,timeToOutside:Number.isFinite(tOutside)?tOutside:null,
  firstCatch,standingSlip,peakReversal,earlyReversal,maxAbsLat,maxCorrection,minSpeed,spark};
}
const testCases=[];
for(const entry of [632,1160])for(const kmh of [64,71,84]){
 const tape=makeTape(entry,kmh,false,'legacy');
 const runs=[];
 for(const handling of ['legacy','foundation']){
  const branches=Object.fromEntries([['opposite',-1],['neutral',0],['inside',1]].map(([n,d])=>[n,runBranch(tape,handling,entry,d)]));
  const {opposite,neutral,inside}=branches;
  const sign=turnAt(entry), show=q=>({s:round(q.s),lat:round(q.lateral),yawDeg:round(angle(q.yaw-q.roadYaw)*deg),slipDeg:round(q.driftAngle*deg),kmh:round(q.speed*3.6)});
  const common={beforeShift:show(tape.onset),release:show(tape.release)};
  const metrics=(a,b)=>(a&&b&&a.preImpact&&b.preImpact?{insideM:round(a.inside-b.inside),normalMs:round(a.cross-b.cross),headingDeg:round(a.heading-b.heading),bodyDeg:round(a.body-b.body)}:null);
  const byTime={};for(const n of [24,36,48,60,72,90,108,132]){
   const a=inside.timeline[n],b=neutral.timeline[n],c=opposite.timeline[n];
   byTime[round(n*h)]={insideVsNeutral:metrics(a,b),insideVsOpposite:metrics(a,c)};
  }
  const byDistance={};for(const n of [3,5,8,10,12,15,18]){
   const a=inside.distances[n],b=neutral.distances[n],c=opposite.distances[n];
   byDistance[n]={insideVsNeutral:metrics(a,b),insideVsOpposite:metrics(a,c)};
  }
  const outcomes=Object.fromEntries(Object.entries(branches).map(([key,z])=>[key,Object.fromEntries(
   Object.entries(z).filter(([k])=>k!=='timeline'&&k!=='distances').map(([k,v])=>[k,typeof v==='number'?round(v):v]))]));
  runs.push({entry,kmh,sign,handling,common,byTime,byDistance,outcomes});
 }
 testCases.push({entry,kmh,runs});
}

// Additional end-to-end digital branches (no analogue conditioning) are paired
// locally; meaningful output records a normal rather than scripted off-road drift.
const allKeyboard=[];
for(const entry of [632,1160])for(const kmh of [64,71,84])for(const handling of ['legacy','foundation']){
 const tape=makeTape(entry,kmh,true,handling);
 const tags=[['inside',1,0],['neutral',0,0],['opposite',-1,0],['insideBrake',1,1]];
 const branches=tags.map(([tag,dir,brake])=>{
  const r=runBranch(tape,handling,entry,dir,brake),a=r.timeline[60];
  return {tag,releaseSpeed:round(tape.release.speed*3.6,2),releaseSide:round(tape.release.lateral),
   releaseSlip:round(tape.release.driftAngle*deg),speed05:round(a.kmh),direction05:round(a.heading),cross05:round(a.cross),inside05:round(a.inside),
   inside10:r.distances[10]?.inside===undefined||!r.distances[10].preImpact?null:round(r.distances[10].inside),
   contactSec:r.timeToContact,departSec:r.timeToOutside,reversal:round(r.peakReversal),catchWindowReversal:round(r.earlyReversal),
   minSpeed:round(r.minSpeed),standingSlip:round(r.standingSlip)};
 });
 allKeyboard.push({handling,entry,kmh,branches});
}

// Ordinary same-lane analogue and short taps must not be sacrificed to make
// one drift case look good. Verify on a physically driven homogeneous strip.
const flat={length:1e6,width:800,sample:s=>({x:0,y:0,z:s,yaw:0}),surfaceY:()=>0,
 project:(x,z)=>({x:0,y:0,z,s:z,lateral:x,yaw:0}),hasRail:()=>false};
function straight(handling,steer,digital,hold=12){
 const c=createVehicle(flat,{model,handling});c.reset(100);
 while(c.state.speed<34)c.update(h,{throttle:1,digitalSteer:digital});
 const initial=copy(c.state);let from=null;
 for(let i=0;i<84;i++){
  c.update(h,{throttle:.32,steer:i<hold?steer:0,digitalSteer:digital});
  if(i===11)from=copy(c.state);
 }
 const q=c.state;
 return {at100msYaw:round(angle(from.yaw-initial.yaw)*deg,5),at700msSide:round(q.x,5),
  at700msYawRate:round(Math.abs(q.yawRate)*deg,5),impact:q.impact,full:copy(q)};
}
const analogueLegacy=straight('legacy',.46,false,50),analogueFoundation=straight('foundation',.46,false,50);
assert.deepEqual(analogueFoundation,analogueLegacy,'digital handling changes do not corrupt progressive gamepad steering');
const quiet={legacy:straight('legacy',1,true),foundation:straight('foundation',1,true)};
if(json)console.log(JSON.stringify({testCases,allKeyboard,quiet},null,2));
else{
 const rows=[];
 for(const o of testCases)for(const r of o.runs){
  const t=r.byTime[.5],s=r.byDistance[8],end=r.outcomes;
  rows.push({entry:o.entry,kmh:o.kmh,impl:r.handling,release:round(r.common.release.kmh,1),slip:round(Math.abs(r.common.release.slipDeg),1),
   travelHeading05:t.insideVsNeutral?.headingDeg,bodyHeading05:t.insideVsNeutral?.bodyDeg,
   inwardAt8m:s.insideVsNeutral?.insideM,vsOppAt8m:s.insideVsOpposite?.insideM,
   inContact:end.inside.timeToContact,neutralContact:end.neutral.timeToContact,oppContact:end.opposite.timeToContact});
 }
 console.table(rows);
 console.table(allKeyboard.filter(x=>x.kmh===71).flatMap(x=>x.branches.map(b=>({entry:x.entry,impl:x.handling,...b}))));
 console.table(allKeyboard.map(x=>({entry:x.entry,kmh:x.kmh,impl:x.handling,...x.branches[0]})));
 console.log('Quiet high-speed tap',Object.fromEntries(Object.entries(quiet).map(([k,{full,...v}])=>[k,v])));
 console.log('Shared physical onset tape and precise branch replay verified; no synthetic rail-free movement used.');
}
if(force){
 // Foundation must retain a quiet 100ms tap at ~122 km/h and greater sustained
 // expression on both roads. Do not gate success just on hitting/no hitting rail.
 assert.ok(Math.abs(quiet.foundation.at100msYaw)<1.55&&Math.abs(quiet.foundation.at100msYaw)>.13&&quiet.foundation.at700msYawRate<1.8);
 for(const {entry,kmh,runs:[legacy,after]} of testCases){
  const near=after.byDistance[5].insideVsOpposite;
  assert.ok(near&&near.insideM>.08&&near.headingDeg>1.3,`steering advances actual direction in both hands: ${entry}m, ${kmh}km/h @ +5m`);
  const s=after.byDistance[8].insideVsNeutral, old=legacy.byDistance[8].insideVsNeutral;
  assert.ok(s&&old&&s.insideM>=Math.max(.20,old.insideM+.09)&&s.headingDeg>1.5,
   'inside steering must gain actual road-relative trajectory authority before contact: '+JSON.stringify({entry,kmh,s,old}));
 }
 for(const {handling,entry,kmh,branches:[inside,neutral,opposite,brake]} of allKeyboard){
  if(handling!=='foundation')continue;
  assert.ok(inside.cross05>neutral.cross05+.8&&inside.inside10!==null&&inside.inside10>neutral.inside10+.24,
   'real keys and typical all-key approach change the car’s travel before any impact: '+JSON.stringify({entry,kmh,inside,neutral}));
  assert.ok(inside.contactSec===null&&inside.departSec===null&&inside.standingSlip>.5,
   'inward hold keeps a usable line without deleting the drift: '+JSON.stringify({entry,kmh,inside}));
  // A half-second countersteer is a catch; holding full opposite for all
  // 1.2 s after the rear has caught is intentionally a new steering command.
  assert.ok(opposite.catchWindowReversal<6.5&&brake.speed05+8<inside.speed05,
   'countersteer does not snap into an opposite skid during the catch window, and hard braking still removes real speed: '+JSON.stringify({entry,kmh,opposite,brake}));
 }
}

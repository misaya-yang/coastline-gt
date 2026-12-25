// Deterministic actual-circuit and closed-test-facility handling probes.
// Cruise control is fixture code, not input assistance in the game.
import assert from 'node:assert/strict';
import {createVehicle} from '../../src/driving/physics.mjs';
import {createRace} from '../../src/race/race.mjs';
import {createTrack} from '../../src/world/track.mjs';
import * as T from '../../vendor/three/build/three.module.js';
const dt=1/120, clip=v=>Math.max(-1,Math.min(1,v)), wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const rad=180/Math.PI,track=createTrack(T,null);
const straight={length:1e7,width:500,sample:s=>({x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false};
const make=(road=straight,model='930')=>createVehicle(road,{model});
const tick=(c,inp)=>c.update(dt,inp);
function toSpeed(car,kmh,input={throttle:1}){
 const q=car.state;let i=0;
 while(q.speed*3.6<kmh&&i++<120*130)tick(car,input);
 assert.ok(q.speed*3.6>=kmh,'target reached');return i*dt;
}
function brake(steer,model='930',speed=200){
 const car=make(straight,model),q=car.state;toSpeed(car,speed);
 let distance=0,time=0,front=0,rear=0,peakTurn=0;
 while(q.speed>.001&&time<12){
  const before=q.speed;tick(car,{brake:1,steer});
  distance+=.5*(before+q.speed)*dt;time+=dt;
  front=Math.max(front,q.frontScrub);rear=Math.max(rear,q.rearScrub);
  peakTurn=Math.max(peakTurn,Math.abs(q.yawRate));
 }
 return {distance,time,front,rear,peakTurn};
}
const performance={};
for(const model of ['930','svj']){
 const car=make(straight,model);const acceleration=toSpeed(car,100);
 const straightStop=brake(0,model),turnStop=brake(1,model);
 assert.ok(straightStop.distance>95&&straightStop.distance<170&&straightStop.front<.01);
 assert.ok(turnStop.distance>straightStop.distance*1.09&&turnStop.distance<straightStop.distance*1.35,'combined demand costs stopping distance');
 assert.ok(turnStop.front>.56&&turnStop.rear<.25&&turnStop.peakTurn>.13,'warning before losing the rear');
 const gearSet=new Set();for(let n=0;n<120*110;n++){tick(car,{throttle:1});gearSet.add(car.state.gear);}
 const top=car.state.speed*3.6;
 if(model==='930'){assert.ok(acceleration>5.25&&acceleration<5.8&&top>246&&top<254);assert.equal(Math.max(...gearSet),4);}
 else {assert.ok(acceleration<4&&top>320);assert.equal(Math.max(...gearSet),7);}
 performance[model]={zeroTo100:+acceleration.toFixed(2),flatTopNoNitroKmh:+top.toFixed(1),gear:car.state.gear,
  hardStop200StraightM:+straightStop.distance.toFixed(1),hardStop200WhileTurningM:+turnStop.distance.toFixed(1)};
}
const follow=(q,target=21)=>{
 const p=track.sample(q.s+9+.28*Math.abs(q.speed)),error=wrap(q.yaw-Math.atan2(p.x-q.x,p.z-q.z));
 return {steer:clip(error*3.2),throttle:q.speed<target?.86:.18,brake:q.speed>target+1?.35:0};
};
function tap(held,gain,key){
 const car=make(track);car.reset(track.length-130);const q=car.state;let n=0;
 while((q.s>track.length-500||q.s<80)&&n++<2400)tick(car,follow(q,38));assert.ok(q.speed*3.6>120);
 const y=q.yaw, initial=q.speed*3.6;let settled=-1,stable=0,hit=0;
 for(let i=0;i<=Math.round((held+.55)*120);i++){
  tick(car,{digitalSteer:true,steeringGain:gain,steer:i<Math.round(held*120)?key:0,throttle:.30});
  if(i*dt>=held){stable=Math.abs(q.yawRate)*rad<1.7?stable+1:0;if(stable>=12&&settled<0)settled=i*dt-held-11*dt;}
  hit=Math.max(hit,q.impact);
 }
 return {yaw:wrap(q.yaw-y)*rad,x:q.lateral,settled,initial,hit};
}
const taps=[];
for(const gain of [.77,1,1.14]){
 const base=tap(.1,gain,0),a=tap(.1,gain,-1),hold=tap(.59,gain,-1),hb=tap(.59,gain,0);
 const change=Math.abs(a.yaw-base.yaw),holdAngle=Math.abs(hold.yaw-hb.yaw);
 assert.ok(change>.25&&change<1.4&&holdAngle>6&&holdAngle<15&&a.settled>=0&&a.settled<.20&&a.hit===0&&hold.hit===0);
 taps.push({gain,entryKmh:+a.initial.toFixed(1),yawAt100msDeg:+change.toFixed(2),laneNudgeM:+Math.abs(a.x-base.x).toFixed(2),settleSec:+a.settled.toFixed(2),heldDeg:+holdAngle.toFixed(2)});
}
assert.ok(taps[0].yawAt100msDeg<taps[1].yawAt100msDeg&&taps[1].yawAt100msDeg<taps[2].yawAt100msDeg);
function drift(entry){
 const car=make(track);car.reset(entry-125);const q=car.state;let i=0;
 while(q.s<entry&&i++<1600)tick(car,follow(q));assert.ok(q.s>=entry&&q.speed>18);
 const dir=-Math.sign(wrap(track.sample(entry+22).yaw-track.sample(entry+2).yaw)),entryKmh=q.speed*3.6;
 let peak=0,rear=0,recover=-1,stable=0,hit=0,off=0,overshoot=0;
 for(let i=0;i<480;i++){
  const t=i*dt;
  const k=t<.54?{steer:dir,throttle:.44,handbrake:1,digitalSteer:true}:
   t<1.07?{steer:i%12<4?dir:0,throttle:.77,digitalSteer:true}:
   t<1.75?{steer:-dir,throttle:.35,digitalSteer:true}:follow(q,23);
  tick(car,k);
  if(t<1.07){peak=Math.max(peak,Math.abs(q.driftAngle)*rad);rear=Math.max(rear,q.rearScrub);}
  if(t>=1.07){stable=Math.abs(q.driftAngle)*rad<3?stable+1:0;if(stable>=17&&recover<0)recover=t-1.07-16*dt;}
  if(t>=1.07&&t<1.75)overshoot=Math.max(overshoot,q.driftAngle*rad*dir);
  hit=Math.max(hit,q.impact);off=Math.max(off,Math.abs(q.lateral));
 }
 assert.ok(peak>15&&peak<36&&rear>.52&&recover>0&&recover<.8&&overshoot<6&&hit===0&&off<track.width,JSON.stringify({entry,peak,rear,recover,overshoot,hit,off}));
 return {cornerM:entry,entryKmh:+entryKmh.toFixed(1),peakDeg:+peak.toFixed(1),recoverSec:+recover.toFixed(2),oppositeOvershootDeg:+overshoot.toFixed(1)};
}
const drifts=[drift(632),drift(1160)];
// Three keyboard decisions per tenth are not assumed here; a driver updates only
// once per *whole* 100 ms. No control points snap the car back onto the road.
function liveLap(){
 const car=make(track);car.reset(0);const q=car.state;let travel=0,peak=0,ss=0,surface=0,hit=0,cmd=0;
 for(let i=0;i<120*240;i++){
  const u=Math.max(0,q.speed),aim=track.sample(q.s+9+.52*u),err=wrap(q.yaw-Math.atan2(aim.x-q.x,aim.z-q.z));
  let target=62;
  for(let d=0;d<195;d+=6){
   const k=Math.abs(wrap(track.sample(q.s+d+3).yaw-track.sample(q.s+d-3).yaw))/6;
   target=Math.min(target,Math.sqrt(Math.min(62**2,10.5/Math.max(.0001,k))+15.5*d));
  }
  if(i%12===0)cmd=Math.abs(err)>(.009+.006*Math.min(2,u/35))?Math.sign(err):0;
  const s=q.s;tick(car,{steer:cmd,digitalSteer:true,throttle:u<target?1:0,brake:Math.min(1,Math.max(0,(u-target-.2)*.36))});
  const ds=(q.s-s+1.5*track.length)%track.length-.5*track.length;assert.ok(Math.abs(ds)<4);
  travel+=ds;peak=Math.max(peak,q.speed);ss+=q.lateral*q.lateral;
  surface+=Math.abs(q.lateral)>track.width?1:0;hit+=q.impact>.05?1:0;
  if(travel>track.length*2+.6){
   assert.equal(hit,0);assert.equal(surface,0);assert.ok(peak*3.6>175);
   return {laps:2,peakKmh:+(peak*3.6).toFixed(1),trackingRmsM:+Math.sqrt(ss/(i+1)).toFixed(2),railFrames:hit,roadDepartureFrames:surface};
  }
 }
 assert.fail('2 laps not finished');
}
const laps=liveLap();
// Qualifiers: on asphalt, an actual fired bottle adds force over the matched
// stock trajectory; braking or handbrake cuts that force; resetting must not grant fuel.
const boosted=make(),ref=make();toSpeed(boosted,80);toSpeed(ref,80);
for(let i=0;i<120;i++){tick(boosted,{throttle:1,boost:1});tick(ref,{throttle:1});}
assert.ok(boosted.state.boostActive&&boosted.state.speed>ref.state.speed+2);
const used=boosted.state.boostReserve;tick(boosted,{boost:1,brake:1});assert.equal(boosted.state.boostActive,false);
boosted.reset(8,{refillBoost:false});assert.equal(boosted.state.boostReserve,used);boosted.reset();assert.equal(boosted.state.boostReserve,1);
const partial=make({...straight,width:6.2});toSpeed(partial,55);let edge=false,gravel=false;
for(let i=0;i<210;i++){const q=tick(partial,{steer:.35,throttle:.55});edge||=q.shoulderRatio>.04&&q.surface==='asphalt';gravel||=q.shoulderRatio>.67;}
assert.ok(edge&&gravel,'contact patches progressively meet shoulder before centre exits asphalt');
// At constant 20.75m/s, gate crossing / ghost should be identical, independent
// of update frequency. Cross the seam with an unwrapped Cartesian coordinate.
const facility={length:360,width:6,checkpoints:[120,230]},times=[];
for(const hz of [30,60,144]){
 let blob='';const st={getItem:()=>blob,setItem:(_,val)=>blob=val},r=createRace(facility,st);
 for(let j=1;!r.state.done&&j<25*hz;j++){
  const z=8+j*20.75/hz;r.update(1/hz,{x:0,y:0,z,yaw:0,s:z%360,lateral:0,speed:20.75});
 }
 times.push(r.best);
 const f=JSON.parse(blob).frames;
 assert.ok(Math.abs(f.at(-1)[3]-360)<.001,'finish pose falls on gate, not beyond');
 assert.ok(f.slice(1,-1).every((e,i)=>Math.abs(e[0]-f[i][0]-.1)<1e-6));
}
assert.ok(times.every(t=>Math.abs(t-352/20.75)<1e-8),'no frame-rate bias in finish timing');
console.log(JSON.stringify({performance,realRoadKeyboardTaps:taps,realRoadDrifts:drifts,realRoadTwoLap: laps,ghostFinishHz30_60_144:times.map(t=>+t.toFixed(5)),nitro:'pass',fourContacts:'pass'},null,2));

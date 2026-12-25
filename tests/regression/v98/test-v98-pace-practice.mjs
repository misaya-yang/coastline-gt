// Geometry and player-input regression. Real per-tick physics (binary W/S/A/D,
// no state teleportation on the timed attempt). Renderer is not involved here.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {createPractice,PRACTICE_SECTIONS} from '../../../src/race/practice.mjs';
import {createCornerCoach} from '../../../src/race/corner-coach.mjs';

const routes=['ginestre','akina','bayin','alpine','city','forest','desert'];
const tracks=new Map(routes.map(circuitId=>[circuitId,createTrack(T,null,{circuitId})]));
const coverage={};
for(const [id,track] of tracks){
 const coach=createCornerCoach(track,{circuitId:id}),observed=new Set();
 for(let s=0;s<track.length;s+=2){
  const n=coach.update({s,speed:13});
  if(!n||n.distance>=20)continue;
  const apex=Math.round((s+n.distance)%track.length),err=Math.atan2(Math.sin(track.sample(apex+8).yaw-track.sample(apex-8).yaw),Math.cos(track.sample(apex+8).yaw-track.sample(apex-8).yaw));
  assert.equal(n.direction,err>0?'left':'right',id+'/'+apex);
  assert.ok(n.recommended>=20&&n.recommended<=170);observed.add(apex);
 }
 assert.ok(observed.size>=9,id+' must not be restricted to three practice corners');coverage[id]=observed.size;
 if(id==='akina')for(const center of [484,828,1164,1484,1839])assert.ok([...observed].some(x=>Math.abs(x-center)<8),'named five switchbacks, not interchangeable regions');
}
const ak=tracks.get('akina'),first=[];
for(const weather of ['clear','rain']){
 const coach=createCornerCoach(ak,{circuitId:'akina',weather});
 for(let s=80;s<484;s++){const n=coach.update({s,speed:38});if(n&&Math.abs(s+n.distance-484)<2&&n.phase==='brake'){first.push({weather,distance:n.distance,target:n.recommended});break;}}
}
assert.equal(first.length,2);assert.ok(first[0].distance>143&&first[1].distance>first[0].distance+25&&first[1].target<first[0].target);
assert.equal(createCornerCoach(ak,{circuitId:'akina'}).update({s:460,speed:40,active:false}),null);
// Independent behavioral check: a 930 actually accelerates from the line;
// receive the advisory, allow 0.4 s of input reaction, and brake using the
// normal binary keyboard controls. No state writes on this approach.
const driven=[];
for(const weather of ['clear','rain']){
 const car=createVehicle(ak,{model:'930',weather,handling:'grip-v96'}),coach=createCornerCoach(ak,{circuitId:'akina',weather});
 const key={steer:0,digitalSteer:true};let cueAt=null,hit=0,clock=0,advice=null,vIssued=0,apexSpeed=0;
 for(let i=0;i<120*90&&car.state.s<484;i++){
  const q=car.state;if(i%5===0){
   const aim=ak.sample(q.s+9+.4*q.speed),a=q.yaw-Math.atan2(aim.x-q.x,aim.z-q.z);
   const e=Math.atan2(Math.sin(a),Math.cos(a));key.steer=Math.abs(e)<.013?0:Math.sign(e);
  }
  const n=coach.update({s:q.s,speed:q.speed,brake:0});
  if(!advice&&n?.phase==='brake'&&Math.abs(q.s+n.distance-484)<2){advice=n;cueAt=clock;vIssued=q.speed*3.6;}
  if(advice&&clock-cueAt>=.4){key.brake=+(q.speed*3.6>advice.recommended+1);key.throttle=+(q.speed*3.6<advice.recommended);}
  else {key.throttle=+(q.speed<38);key.brake=+(q.speed>38.8);}
  car.update(1/120,key);clock+=1/120;hit=Math.max(hit,q.impact);if(q.s>483)apexSpeed=q.speed*3.6;
 }
 assert.ok(advice&&vIssued>132&&car.state.s>=484);
 assert.ok(hit===0&&Math.abs(apexSpeed-advice.recommended)<=2,weather+' full physical brake/turn');
 driven.push({weather,brakeDistance:advice.distance,inputSpeedKmh:+vIssued.toFixed(1),apexKmh:+apexSpeed.toFixed(1),recommendedKmh:advice.recommended,peakImpact:hit});
}
const gravel=tracks.get('bayin'),wet=createCornerCoach(gravel,{circuitId:'bayin',weather:'rain'}),dry=createCornerCoach(gravel,{circuitId:'bayin'});
const sealedCopy=Object.create(gravel);sealedCopy.surfaceType=()=> 'asphalt';
const sealed=createCornerCoach(sealedCopy,{circuitId:'bayin'});
for(const apex of [1324,1452]){
 const inputs={s:apex-8,speed:15},a=dry.update(inputs),b=sealed.update(inputs),w=wet.update(inputs);
 assert.ok(a&&b&&w);assert.equal(a.distance,8);
 assert.ok(w.recommended<a.recommended&&a.recommended<b.recommended,'same geometry, different physical tyre surfaces');
}
const pack=new Map(),storage={getItem:k=>pack.get(k),setItem:(k,v)=>pack.set(k,v)};
const run=(track,course,id,target,{pauseBeforeFinish=false}={})=>{
 course.choose(id);const v=createVehicle(track,{model:'930',weather:'clear',handling:'grip-v96'});v.reset(course.start);
 const dt=1/120,angle=x=>Math.atan2(Math.sin(x),Math.cos(x));let held={},braking=0,keys=0;
 for(let i=0;i<120*47&&!course.state.done;i++){
  const q=v.state;if(i%6===0){
   const speed=q.speed,p=track.sample(q.s+8+.4*speed),e=angle(q.yaw-Math.atan2(p.x-q.x,p.z-q.z));
   held={throttle:+(speed<target),brake:+(speed>target+.5),steer:e<-.015?-1:e>.015?1:0,digitalSteer:true};
   braking+=held.brake;keys+=Math.abs(held.steer);
  }
  v.update(dt,held);course.update(dt,q);
  if(pauseBeforeFinish&&q.s>course.section.apex+3)return null;
 }
 assert.ok(course.state.done&&keys>0);return {...course.state.result,time:course.state.time,braking};
};
const samples=[];
for(const [route,id,v] of [['ginestre','coastal',13],['akina','coastal',9.9],['bayin','ridge',9.7]]){
 const track=tracks.get(route),key='test-bends:'+route,course=createPractice(track,{storage,key});
 const baseline=run(track,course,id,v);assert.equal(baseline.status,'baseline');
 // An aborted R retry must not bank progress; a fresh game instance models a
 // reload and reads only this vehicle/weather/handling/section record.
 const size=pack.size;run(track,course,id,v,{pauseBeforeFinish:true});assert.equal(pack.size,size);
 const fresh=createPractice(track,{storage,key}),better=run(track,fresh,id,v+1.4);
 assert.equal(better.status,'improved');assert.ok(better.delta<-.1&&better.exitDelta<0);
 const slower=run(track,fresh,id,v);
 assert.equal(slower.status,'repeat');assert.ok(slower.delta>.1&&slower.exitDelta>0);
 const tie=run(track,fresh,id,v+1.4);assert.equal(tie.status,'matched');assert.ok(Math.abs(tie.delta)<1e-7);
 samples.push({route,section:id,baseline:+baseline.time.toFixed(3),improved:+better.time.toFixed(3),exitDelta:+better.exitDelta.toFixed(3)});
}
const coast=tracks.get('ginestre'),section=PRACTICE_SECTIONS[0],storageKey='test-bends:ginestre:'+section.id;
const before=pack.get(storageKey),recovery=createPractice(coast,{storage,key:'test-bends:ginestre'});
for(const failure of ['skip','offroad','contact']){
 recovery.choose(section.id);
 if(failure==='skip')recovery.relocate(section.end-1);
 const start=failure==='skip'?section.end-1:section.start;let i=0;
 for(let s=start+.5;s<=section.end+.5;s+=.5,i++)recovery.update(.025,{s,lateral:i===7&&failure==='offroad'?coast.width+.3:0,speed:20,impact:i===7&&failure==='contact'?.4:0});
 assert.equal(recovery.state.result.status,'unranked');assert.equal(recovery.state.result.reason,failure);
 assert.equal(pack.get(storageKey),before,'dirty run never overwrites best');
}
const full=new Map(pack);const onNewWeather=run(coast,createPractice(coast,{storage,key:'test-bends:new-weather'}),section.id,15);
assert.equal(onNewWeather.status,'baseline');assert.equal(pack.size,full.size+1);
console.log(JSON.stringify({coverage,akina136_8Kmh:first,firstHairpinDriven:driven,keyboardCleanRuns:samples},null,2));

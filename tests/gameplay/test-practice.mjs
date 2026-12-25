// Separate practice fixture: three authored sections, normal contact and pedals,
// timer interpolation, wrong way and race/PB isolation. Node, no WebGL.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import { createTrack } from '../../src/world/track.mjs';
import { createVehicle } from '../../src/driving/physics.mjs';
import { createRace } from '../../src/race/race.mjs';
import { createPractice, PRACTICE_SECTIONS } from '../../src/race/practice.mjs';

const track=createTrack(T), h=1/120, arc=x=>Math.atan2(Math.sin(x),Math.cos(x));
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x));
const localStore=new Map();
const solo=createRace(track,{getItem:key=>localStore.get(key),setItem:(key,v)=>localStore.set(key,v)},'test-pb');
const course=createPractice(track);
assert.equal(PRACTICE_SECTIONS.length,3,'three different isolated practice routes');
assert.equal(solo.marks.length,5);
const results=[];

for(const section of PRACTICE_SECTIONS){
 course.choose(section.id); const car=createVehicle(track,{model:'930'});car.reset(course.start);
 const start=car.state.s;
 assert.deepEqual(course.marks,[section.end]);
 assert.equal(course.state.lapProgress,0);assert.equal(course.state.best,null);
 assert.equal(course.ghost(0),null);
 assert.ok(Math.abs(start-section.start)<.01);
 let events=[],wrong=false,pastApex=false;
 for(let i=0;i<120*30&&events.length===0;i++){
  const q=car.state,u=Math.max(0,q.speed),aim=track.sample(q.s+7+.46*u);
  const err=arc(q.yaw-Math.atan2(aim.x-q.x,aim.z-q.z));
  const target=section.id==='hairpin'?11.35:16.9; // modestly drive through the actual bend before trying drift
  car.update(h,{steer:clamp(err*2.8+q.yawRate*.08),throttle:clamp(.22+(target-u)*.44,0,1),brake:clamp((u-target-.45)*.35,0,.8)});
  const e=course.update(h,q);if(e)events.push(e);
  wrong||=course.state.wrongWay;
  pastApex||=q.s>section.apex;
 }
 assert.deepEqual(events,['finish'],'section ends at its own physical crossing using actual car motion');
 assert.ok(pastApex&&!wrong&&course.state.done&&course.state.next===1);
 assert.ok(car.state.s>=section.end-.02&&car.state.s<section.end+.6,'normal fixed-step position crosses the independent local finish');
 assert.ok(course.state.time>5&&course.state.time<27&&course.state.peakSpeed>(section.id==='hairpin'?37:47)&&course.state.peakSpeed<75);
 assert.ok(!course.state.impact&&course.state.lapProgress===1);
 assert.ok(course.state.apexKmh>30&&course.state.apexKmh<=course.state.peakSpeed);
 const ended=course.state.time;
 course.update(.3,car.state);assert.equal(course.state.time,ended,'section time freezes on first valid finish');
 results.push({id:section.id,seconds:+ended.toFixed(3),bendKmh:+course.state.peakSpeed.toFixed(1),finishM:+car.state.s.toFixed(2)});
 course.reset();assert.equal(course.state.time,0);assert.equal(course.state.maxSlip,0);assert.ok(!course.state.impact&&!course.state.done);
 // Direct scoring contract probes are synthetic poses on purpose. No such
 // samples were used in the previous end-to-end physics run.
 assert.equal(course.update(h,{s:section.end+1,lateral:0,speed:22}),undefined,'a direct jump past finish is not a lap');
 course.relocate(section.end-.1);
 assert.equal(course.update(h,{s:section.end+.1,lateral:track.width+.6,speed:22}),undefined,'off-road crossing is not a pass');
 course.relocate(section.end+.15);
 assert.equal(course.update(h,{s:section.end-.05,lateral:0,speed:22}),undefined,'backwards crossing is not a pass');
 assert.ok(course.state.wrongWay);
 const time=course.state.time;
 assert.equal(course.update(.015,{s:section.end+.25,lateral:0,speed:22,driftAngle:.24,impact:.30}),'finish');
 assert.ok(Math.abs(course.state.time-time-.0025)<1e-8,'finish interpolates exact line crossing');
 assert.ok(course.state.impact&&course.state.maxSlip>13,'contact and slide telemetry report real session states');
}
assert.equal(localStore.size,0,'practice never consumes or writes a solo time record');
assert.equal(solo.state.next,0);assert.equal(solo.state.time,0);
assert.equal(solo.state.done,false);assert.equal(solo.ghost(0),null);
console.log('Practice sections verified:',results);

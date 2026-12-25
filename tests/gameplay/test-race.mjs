import assert from 'node:assert/strict';
import {createRace,formatTime} from '../../src/race/race.mjs';
const t={length:1200,width:6,checkpoints:[120,360,600,840,1080]};const m=new Map(),store={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
const r=createRace(t,store); const set=s=>({s,x:0,y:8,z:s,yaw:0,lateral:0,speed:20});
const events=[]; for(let s=9;s<=1202;s++) {const e=r.update(.05,set(s%1200));if(e)events.push(e);}
assert.deepEqual(events,['checkpoint','checkpoint','checkpoint','checkpoint','checkpoint','finish']);
assert.equal(r.state.done,true); assert.equal(r.state.best,r.state.time);const q=createRace(t,store);assert.ok(q.best>0&&q.ghost(3));
assert.equal(formatTime(61.32),'1:01.320');
q.reset();q.update(.05,set(1100));q.update(.05,set(10));assert.equal(q.state.done,false);assert.equal(q.state.next,0);
q.reset(); for(let s=9;s<=130;s++)q.update(.05,{...set(s),lateral:22});assert.equal(q.state.next,0);
console.log('Race tests passed: ordered gates, one lap, local best/ghost, no shortcut, offroad exclusion');

q.reset(); for(let s=9;s<=1202;s++)q.update(.05,{...set(s%1200),lateral:s>=200&&s<210?12:0});assert.equal(q.state.done,true); console.log('Brief offroad rejoin allows valid finish');

assert.equal(createRace(t,{getItem:()=>JSON.stringify({time:3,frames:[null]})}).ghost(1),null);


const baseline=JSON.parse(m.get('coast-gt-lap-v1'));
assert.equal(baseline.splits.length,t.checkpoints.length);assert.equal(baseline.frames[0].length,6);assert.ok(Math.abs(baseline.frames[1][0]-baseline.frames[0][0]-.1)<.001);
const faster=createRace(t,store);
for(let s=9;s<121;s++)faster.update(.04,set(s));
assert.ok(faster.state.splitDelta < -1 && faster.state.splitDelta > -1.2);
faster.reset();assert.equal(faster.state.splitDelta,null);
const older={time:baseline.time,frames:baseline.frames.map(x=>x.slice(0,5))};
const oldRace=createRace(t,{getItem:()=>JSON.stringify({...older,splits:[null,32]})});
assert.equal(oldRace.best,baseline.time);assert.ok(oldRace.ghost(2));
for(let s=9;s<121;s++)oldRace.update(.04,set(s));
assert.equal(oldRace.state.splitDelta,null,'old or corrupt split data never fakes a delta');
console.log('Substep split timing, signed deltas, restart reset, and old ghost compatibility passed.');

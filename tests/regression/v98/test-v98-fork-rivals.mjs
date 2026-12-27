// Real 120 Hz rival cars, tyre patches, guardrails, traffic and common
// timing gates. The only prescribed poses below belong to traffic fixtures.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {rosterFor} from '../../../assets/rivals/loader.mjs';
import {settleGrid} from '../../../src/driving/grid-contact.mjs';
import {ROAD_MATERIALS} from '../../../src/driving/physics.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';
import {createTrack} from '../../../src/world/track.mjs';

const dt=1/120;
const course=id=>createTrack(T,null,{circuitId:id,layout:id==='alpine'?'classic':'grand'});
const grid=(t,weather,model='930',pace='sport')=>createRivals(t,{
 field:rosterFor(t.circuitId,model),model,weather,pace,handling:'grip-v96'
});
const step=(g,player)=>{
 g.update(dt,player);
 settleGrid(g.rivals.filter(r=>!r.race.state.done).map(r=>r.vehicle));
};

function drive(t,weather,{start,model,pace}={}){
 const g=grid(t,weather,model,pace);
 if(start)g.reset(start);
 const end=t.branches.at(-1).end+60;
 const runs=g.rivals.map(r=>({x:r.state.x,z:r.state.z,gates:0,used:new Map()}));
 for(let n=0;n<120*(start?90:360);n++){
  step(g);
  for(const [i,r] of g.rivals.entries()){
   const q=r.state,race=r.race.state,u=runs[i];
   if(u.done)continue;
   assert.ok(Math.hypot(q.x-u.x,q.z-u.z)<1,'rival teleported');
   u.x=q.x;u.z=q.z;u.done=race.done;
   assert.ok(!race.routeBlocked,'illegal cut');
   if(race.next!==u.gates){
    assert.equal(race.next,++u.gates);
    assert.ok(!q.branchId&&Math.abs(q.s-t.checkpoints[u.gates-1])<1,'missing common gate');
   }
   if(t.branches.some(b=>q.s>=b.start-45&&q.s<=b.end+60)){
    assert.ok(q.onCourse,'fork left the road at '+q.s);
    assert.ok(q.impact<.01,'contact at '+q.s+' on '+t.circuitId);
   }
   if(!q.branchId)continue;
   const b=t.branchById.get(q.branchId);
   if(!u.used.has(b)){
    assert.ok(q.branchS<b.mouths[0].d,'entered beyond the fork');
    u.used.set(b,{last:q.branchS,interior:0});
   }
   const pass=u.used.get(b);
   assert.ok(Math.abs(q.branchS-pass.last)<1,'jump along a branch');
   pass.last=q.branchS;
   if(!b.atMouth(q.branchS)){
    assert.equal(q.roadSurface,b.surface);
    assert.ok(Math.abs(q.roadLatGrip-ROAD_MATERIALS[b.surface].lateral)<.005);
    assert.ok(Math.abs(q.roadLongGrip-ROAD_MATERIALS[b.surface].longitudinal)<.005);
    pass.interior++;
   }
  }
  if(g.rivals.every(r=>start?r.state.s>end:r.race.state.done))break;
 }
 for(const [i,r] of g.rivals.entries()){
  if(start)assert.ok(r.state.s>end,'stuck in the merge');
  else assert.ok(r.race.state.done&&runs[i].gates===t.checkpoints.length,'missing finish');
  for(const [b,pass] of runs[i].used){
   assert.ok(pass.interior>60&&b.length-pass.last<b.mouths[1].d,'incomplete '+b.name);
  }
 }
 const choices=t.branches.map(b=>runs.filter(u=>u.used.has(b)).length);
 assert.ok(choices.every(n=>n>0&&n<runs.length),'expected a split on each road of '+t.circuitId);
 g.reset();
 assert.ok(g.rivals.every(r=>!r.state.branchId&&!r.plan.forkId&&!r.plan.mergeId),'stale fork after restart');
 return choices;
}

const alpine=course('alpine'),city=course('city'),desert=course('desert');
for(const t of [alpine,city,desert]){
 const dry=drive(t,'clear'),wet=drive(t,'rain');
 if(t===alpine)assert.ok(dry[0]>dry[1],'the shorter climb and gravel descent warrant different choices');
 if(t===desert)assert.ok(wet[0]<dry[0],'mixed field should reassess the wet gravel shelf');
}
// Compact front rows approaching the split abreast used to cross at the
// flare. These grid starts compress traffic without editing any velocities.
drive(city,'clear',{start:city.branches[0].start-285});
drive(alpine,'clear',{start:alpine.branches[0].start-285,model:'gt3',pace:'pro'});

// A parked car on the wet descent or the opposite hillside can have the
// very same race station. Only one is an actual obstacle on this line.
function pose(track,path,d,speed=0){
 const {x,y,z,yaw}=path.sample(d);
 return Object.freeze({...track.project(x,z),x,y,z,yaw,roadYaw:yaw,speed,
  vx:speed*Math.sin(yaw),vz:speed*Math.cos(yaw),halfLength:2.30,halfWidth:1.03});
}
function encounter(scenario){
 const g=grid(alpine,'rain'),b=alpine.branches[1];
 g.reset(b.start-285);
 const rival=g.rivals[2],q=rival.state,parked=pose(alpine,b,b.length*.56);
 const remote=pose(alpine,alpine,parked.s);
 assert.ok(Math.hypot(parked.x-remote.x,parked.z-remote.z)>18);
 const interior=[];
 let entered,merge,closest=Infinity,slowest=Infinity,reacted=false,yielded=false;
 for(let n=0;n<50/dt;n++){
  let player=null;
  if(q.branchId===b.id)entered??=n;
  if(scenario==='merge'&&q.branchId===b.id&&b.length-q.branchS<b.mouths[1].d*.92)
   merge??={s:b.end-(b.length-q.branchS),n,speed:q.speed};
  if(merge)player=pose(alpine,alpine,merge.s+(n-merge.n)*dt*merge.speed,merge.speed);
  if(scenario==='parked'&&entered!=null&&n-entered<9/dt)player=parked;
  const divided=q.branchId===b.id&&!b.atMouth(q.branchS);
  if(scenario==='remote'&&divided)player=remote;
  step(g,player);
  // At the merge main-road drivers have legitimately reacted to the
  // obstruction. Compare every input and pose while physically divided.
  if(divided)interior.push(n,q.x,q.z,q.speed,q.throttle,q.brake,q.steer);
  assert.ok(!rival.race.state.routeBlocked&&q.onCourse);
  if(player){
   closest=Math.min(closest,Math.hypot(q.x-player.x,q.z-player.z));
   slowest=Math.min(slowest,q.speed);
   reacted||=rival.plan.leaderId==='player';
   yielded||=rival.plan.mergeId==='player'&&rival.plan.mode==='yield';
  }
  if(q.s>b.end+50){
   assert.ok(entered>0);
   if(scenario==='parked')assert.ok(reacted&&slowest<1&&closest>5,'did not stop clear and resume');
   if(scenario==='merge')assert.ok(yielded&&closest>5,'failed to yield to the main road');
   if(scenario==='remote')assert.ok(!reacted&&closest>18,'yielded through a barrier');
   assert.ok(interior.length>100);
   return interior;
  }
 }
 assert.fail('failed to clear '+scenario);
}
assert.deepEqual(encounter('remote'),encounter('empty'));
encounter('parked');
encounter('merge');
console.log('Four through routes, mixed grids, wet stopping, cross-deck isolation and live merges passed.');

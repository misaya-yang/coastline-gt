import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {rosterFor} from '../../../assets/rivals/loader.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {settleGrid} from '../../../src/driving/grid-contact.mjs';
import {createRace} from '../../../src/race/race.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';

const h=1/120;
// Use the live stagger, actual body footprints and down-straight starting
// bearing. Aligning the parked player with the lap seam hides this failure.
for(const [circuitId,layout,model,pace,weather] of [
 ['bayin','classic','930','sport','clear'],['bayin','classic','f40','club','rain'],
 ['bayin','grand','f40','pro','dynamic'],['alpine','classic','svj','sport','clear']
]){
 const track=createTrack(T,null,{circuitId,layout});
 const field=circuitId==='bayin'?['gt3','r8','gtr']:rosterFor(circuitId,model);
 const opts={model,pace,weather,handling:'grip-v96',weatherSeed:1};
 const player=createVehicle(track,opts),grid=createRivals(track,{...opts,field});
 const cars=[player,...grid.rivals.map(r=>r.vehicle)];
 function launch(){
  const q=player.reset(8,{startingGrid:true});grid.reset();
  const initial=[q.x,q.z];
  assert.ok(Math.abs(Math.sin(q.yaw-q.roadYaw))>.1);
  for(let n=0;n<120*12;n++){
   player.update(h,{});grid.update(h,q);
   assert.equal(settleGrid(cars),null,'rival nudged the stationary player');
   assert.ok(grid.rivals.every(r=>r.state.onCourse&&!r.state.impact&&!r.race.state.routeBlocked));
   if(grid.rivals.every(r=>r.race.state.progress>16)){
    assert.deepEqual([q.x,q.z],initial);
    return grid.rivals.map(r=>[r.race.state.time,r.state.x,r.state.z]);
   }
  }
  assert.fail(circuitId+' '+layout+' '+model+' blocked the starting grid');
 }
 assert.deepEqual(launch(),launch(),'a restart should give the same passing lines');
}

// Holding throttle from this approach clips the outside of the first gate
// while still inside the rails. A legal recovery must retain elapsed time.
const track=createTrack(T,null,{circuitId:'city',layout:'grand'});
const car=createVehicle(track,{model:'930'}),race=createRace(track);
const first=track.checkpoints[0];
car.reset(902);race.reset(902);
for(let i=0;i<120*6;i++){
 car.update(h,{throttle:1,digitalSteer:true,roadSteering:true});
 race.update(h,car.state);
}
assert.ok(car.state.s>first+5&&!race.state.routeBlocked);
assert.equal(race.state.missedGate,first);
assert.ok(race.state.progress<first&&race.state.next===0);
const elapsed=race.state.time;
assert.equal(race.relocate(first+1),false);
race.relocate(first-8);car.reset(first-8);
assert.equal(race.state.missedGate,null);
assert.equal(race.state.time,elapsed);
for(let i=0;i<120*3;i++){
 car.update(h,{throttle:1,digitalSteer:true,roadSteering:true});
 race.update(h,car.state);
}
assert.ok(race.state.next===1&&race.state.splitTime>elapsed);

// Follow surveyed poses to isolate the timing rule, including the lap seam.
function drive(r,a,b,from=0,to=from){
 const n=Math.ceil(Math.abs(b-a));
 for(let i=1;i<=n;i++){
  const station=a+(b-a)*i/n,p=track.sample(station);
  const offset=from+(to-from)*i/n;
  const x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
  const hit=track.project(x,z);
  r.update(.05,{...hit,x,z,y:p.y,speed:20,roadWidth:hit.width});
  assert.ok(!r.state.routeBlocked);
 }
}
const edge=track.width+.55;
race.reset(first-12);
drive(race,first-12,first+3,edge);
assert.equal(race.state.missedGate,first);
drive(race,first+3,first-10,edge);
assert.equal(race.state.missedGate,null);
drive(race,first-10,first+4,edge,0);
assert.ok(race.state.missedGate==null&&race.state.next===1);
race.reset();
assert.equal(race.state.missedGate,null);
// Reversing through the start and coming back to the first gate from
// behind the lap cannot earn a reset to the far side of the start line.
const reverse=first-track.length;
drive(race,8,reverse-25);
drive(race,reverse-25,reverse-5,0,edge);
drive(race,reverse-5,reverse+5,edge);
assert.ok(race.state.progress<0&&race.state.missedGate==null&&race.state.next===0);
race.reset();
drive(race,8,track.length-30);
assert.equal(race.state.next,5);
drive(race,track.length-30,track.length-10,0,edge);
drive(race,track.length-10,track.length+4,edge);
assert.ok(!race.state.done&&race.state.missedGate===track.length&&race.best===null);
const endTime=race.state.time;
race.relocate(track.length-8);
drive(race,track.length-8,track.length+1);
assert.ok(race.state.done&&race.state.time>endTime&&race.state.missedGate==null);
console.log('Curved-grid passes, restart, missed control and finish recovery passed.');

import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {postRegistry} from '../../../src/world/roadside-posts.mjs';

// Same standing start, 10 Hz decisions and digital steering on both runs.
// One driver uses a single braking zone, the other uses the outside barrier.
const road=createTrack(T,null,{circuitId:'akina',quickArt:true});
const {start,apex,end}=road.practiceSections[0],h=1/120;
function pass(braking,boost){
  const car=createVehicle(road,{model:'f40'}),q=car.state;
  car.reset(start);
  let steer=0,until=0,impact=0,off=false,brake=false;
  for(let tick=0;tick<1800;tick++){
    if(tick%12===0){
      const aim=road.sample(q.s+8+.46*q.speed),a=q.yaw-Math.atan2(aim.x-q.x,aim.z-q.z);
      const err=Math.atan2(Math.sin(a),Math.cos(a));
      steer=Math.abs(err)<.022?0:Math.sign(err);
      if(braking&&!until&&q.s>=apex-(boost?48:36))until=tick+(boost?108:84);
      brake=tick<until;
    }
    car.update(h,{digitalSteer:true,steer,throttle:+!brake,brake:+brake,
      boost:boost&&!brake&&(q.s<apex-58||q.s>apex+4)});
    if(q.impact>.12)assert.equal(q.drifting,false,'do not score the rebound');
    impact=Math.max(q.impact,impact);
    off||=!q.onCourse;
    if(q.s>=end)return {seconds:(tick+1)*h,impact,off};
  }
  assert.fail('failed to exit the practice bend');
}
for(const boost of [false,true]){
  const clean=pass(true,boost),wall=pass(false,boost);
  assert.ok(!clean.off&&clean.impact===0&&wall.impact>.65);
  assert.ok(clean.seconds<wall.seconds,JSON.stringify({boost,clean,wall}));
}

// A marker in the left grid lane must yield to the first car that hits it.
// No steering intervention, vehicle placement or fake contact callback.
const grid=createTrack(T,null,{circuitId:'city',quickArt:true});
const registry=postRegistry(grid),p=grid.sample(5),lane=-2.48;
let hits=0;
registry.add({id:'grid-post',x:p.x+Math.cos(p.yaw)*lane,z:p.z-Math.sin(p.yaw)*lane,
  minY:p.y,maxY:p.y+1,radius:.09,hitBy(){hits++;}});
const race=createRivals(grid,{model:'f40',handling:'grip-v96'});
const first=race.rivals[0].state;
for(let i=0;i<360;i++)race.update(h);
assert.equal(hits,1);
assert.equal(first.postHits,1);
assert.equal(first.lastPostHit.id,'grid-post');
assert.ok(first.speed>6&&first.s>12,'post cannot immobilise a rival');
console.log('Braking beats hard contact with and without nitro. Rivals share the breakaway registry.');

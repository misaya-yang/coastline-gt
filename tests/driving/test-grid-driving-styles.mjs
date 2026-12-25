import { archiveURL } from '../support/archive-paths.mjs';
// Three autonomous production rivals per model, on the shipped circuit.
// Real steering and pedals in traffic, no scripted car locations or poses.
// Optional arguments: source directory, then one circuit id (e.g. akina).
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [T,{createTrack},{createRivals},{settleGrid},{VEHICLE_DYNAMICS:defs}]=await Promise.all(
  ['vendor/three/build/three.module.js','src/world/track.mjs','src/race/rivals.mjs','src/driving/grid-contact.mjs','src/driving/physics.mjs'].map(x=>import(archiveURL(x,root))));
const circuitId=process.argv[3]||'ginestre',weather=process.argv[4]||'clear',pace=process.env.GRID_PACE||'sport',track=createTrack(T,null,{circuitId}),dt=1/120;
assert.equal(track.circuitId,circuitId);
for(const handling of ['polished','grip-v96']) for(const model of process.argv[5]?process.argv[5].split(','):Object.keys(defs)){
  const grid=createRivals(track,{model,pace,handling,weather}),cars=grid.rivals.map(r=>r.vehicle);
  const finish=[null,null,null];let off=0,rail=0,traffic=0,peakSpeed=0;
  for(const car of cars){
    const actual=car.trafficContact;
    car.trafficContact=(nx,nz,depth,impulse)=>{traffic=Math.max(traffic,impulse);return actual(nx,nz,depth,impulse);};
  }
  for(let t=0;t<245/dt&&!finish.every(Number.isFinite);t++){
    grid.update(dt);
    for(const [j,r] of grid.rivals.entries()){
      if(finish[j]!==null)continue;
      const q=r.state;peakSpeed=Math.max(peakSpeed,q.speed);
      if(Math.abs(q.lateral)>track.width+.1)off++;
      rail=Math.max(rail,((q.impactMaterial==='rail'||q.impactMaterial==='stone')?q.impact:0));
      if(r.race.state.done){assert.equal(r.race.state.next,track.checkpoints.length);finish[j]=r.race.state.time;}
    }
    // Classifier observes every pair, not just the player-facing return
    // from settleGrid. It only measures impulses; no extra forces/motion.
    settleGrid(cars);
  }
  const result={model,handling,weather,pace,peakSpeedKmh:+(peakSpeed*3.6).toFixed(2),times:finish.map(t=>t===null?null:+t.toFixed(2)),offroadTicks:off,rail:+rail.toFixed(3),trafficImpulse:+traffic.toFixed(3)};
  console.log(JSON.stringify(result));
  assert(finish.every(t=>Number.isFinite(t)&&t>30)&&off===0&&rail<.12&&traffic<.55,JSON.stringify(result));
}
console.log('PASS balanced '+pace+' grid, full autonomous car-laps at '+circuitId+' / '+weather+' with all gates, no meaningful rail strike or road departure.');

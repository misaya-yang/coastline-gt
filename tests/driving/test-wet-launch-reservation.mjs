// On a wet circuit, front-row partners must not converge before their rear
// quarters clear. Replay every actual car footprint, not a point-mass line.
// Optional args: course id, then car id (comma-separated for either).
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createRivals} from '../../src/race/rivals.mjs';
import {settleGrid} from '../../src/driving/grid-contact.mjs';
import {VEHICLE_DYNAMICS} from '../../src/driving/physics.mjs';
const circuits=process.argv[2]?.split(',')||['ginestre','alpine','city','forest','desert','akina','bayin'];
const fleet=process.argv[3]?.split(',')||Object.keys(VEHICLE_DYNAMICS);
const weather=process.env.GRID_WEATHER||'rain',pace=process.env.GRID_PACE||'sport';
let total=0,peakImpact=0,worstOverlap=0;
for(const circuitId of circuits){
 const track=createTrack(T,null,{circuitId});assert.equal(track.circuitId,circuitId);
 for(const handling of ['polished','grip-v96']) for(const model of fleet){
  const grid=createRivals(track,{model,pace,handling,weather}),cars=grid.rivals.map(r=>r.vehicle);
  let impact=0,overlap=0;
  for(const car of cars){
    const actual=car.trafficContact;
    // settleGrid gives each car .32 of the overlapped SAT penetration.
    car.trafficContact=(nx,nz,depth,impulse)=>{
      impact=Math.max(impact,impulse);overlap=Math.max(overlap,depth/.32);
      return actual(nx,nz,depth,impulse);
    };
  }
  for(let i=0;i<1200;i++){
    grid.update(1/120);
    for(const {state:q} of grid.rivals)assert(Math.abs(q.lateral)<track.width&&q.impact<.12,'departure at '+circuitId+'/'+model);
    settleGrid(cars);
  }
  assert(grid.rivals.every(r=>r.race.state.progress>80),'launch stalled, '+circuitId+'/'+model);
  assert(impact<.55 && overlap<.135,JSON.stringify({circuitId,model,handling,impact,overlap}));
  total++;peakImpact=Math.max(peakImpact,impact);worstOverlap=Math.max(worstOverlap,overlap);
 }
}
console.log('PASS '+total+' '+weather+' '+pace+' grid launches (3 moving cars each, 10 s, 120 Hz); max impulse '+peakImpact.toFixed(3)+' m/s; max overlapping hull '+worstOverlap.toFixed(3)+' m.');

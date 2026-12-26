// Deterministic solver comparison between two unpacked local releases.
// Run with the two static roots (or two source checkouts) as CLI arguments.
// Body pitch, roll and presentation acceleration are deliberately independent.
import assert from 'node:assert/strict';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const [baseline,candidate]=process.argv.slice(2);
if(!baseline||!candidate)throw new Error('Pass the original and candidate static directories');
assert.notEqual(resolve(baseline),resolve(candidate));
async function release(dir){
 const root=pathToFileURL(resolve(dir)+sep);
 const module=name=>import(new URL(name,root));
 const [{GAME_CATALOG:catalog},T,{createVehicle},{createTrack}]=await Promise.all([
  module('src/catalog/game-catalog.mjs'),module('vendor/three/build/three.module.js'),
  module('src/driving/physics.mjs'),module('src/world/track.mjs')
 ]);
 return {catalog,createVehicle,track:circuitId=>createTrack(T,null,{circuitId,quickArt:true})};
}
const [old,now]=await Promise.all([release(baseline),release(candidate)]);
// Only the new Yunling circuit may be missing from a pre-network baseline.
// Keep all earlier IDs, models and event settings under strict comparison.
const originals=['ginestre','alpine','desert','city','forest','akina','bayin'];
const ids=c=>c.circuits.map(item=>item.id);
const prior=old.catalog.circuits.length===7;
assert.deepEqual(ids(old.catalog),prior?originals:[...originals,'yunling']);
assert.deepEqual(ids(now.catalog),[...originals,'yunling']);
assert.deepEqual(now.catalog.cars,old.catalog.cars);
assert.deepEqual(now.catalog.circuits.slice(0,old.catalog.circuits.length),old.catalog.circuits);
assert.deepEqual(now.catalog.events.filter(e=>!prior||e.circuitId!=='yunling'),old.catalog.events);
assert.deepEqual(now.catalog.events.filter(e=>e.circuitId==='yunling').map(e=>e.id),['yunling-solo','yunling-rivals','yunling-practice']);
const exactPhysicalFields=[
 'x','y','z','yaw','s','lateral','speed','vx','vz','yawRate','gear','rpm','steer',
 'impact','accel','surface','roadSurface','driftAngle','slip','boostReserve','normalLoad','landingImpact'
];
let ticks=0,drives=0;
for(const {id} of old.catalog.circuits){
 const a=old.track(id),b=now.track(id);
 assert.equal(a.length,b.length);
 for(const car of now.catalog.cars)for(const weather of ['clear','rain','fog']){
  const spec={model:car.physicsModel,weather};
  const orig=old.createVehicle(a,spec),next=now.createVehicle(b,spec);
  for(let n=0;n<120*14;n++){
   if(n===1150){
    const s=orig.state.s;
    orig.reset(s);next.reset(s);
   }
   const q=orig.state,aim=a.sample(q.s+6+.5*Math.abs(q.speed));
   const heading=q.yaw-Math.atan2(aim.x-q.x,aim.z-q.z);
   const err=Math.atan2(Math.sin(heading),Math.cos(heading));
   const button=Math.abs(err)>.017?Math.sign(err):0;
   const analog=Math.max(-1,Math.min(1,err*4.4));
   const input={
    steer:n<840?button:analog,digitalSteer:n<840,throttle:n<830||n>=1150?1:0,
    brake:n>=880&&n<1100?.9:0,boost:n>430&&n<550,handbrake:n>=670&&n<705
   };
   orig.update(1/120,input);next.update(1/120,input);
   for(const key of exactPhysicalFields){
    const value=orig.state[key];
    if(!Number.isFinite(value)&&typeof value!=='string')throw new Error('Missing reference field '+key);
    if(!Object.is(next.state[key],value))assert.equal(next.state[key],value,[id,car.id,weather,n,key].join(' / '));
   }
   ticks++;
  }
  drives++;
 }
}
assert.equal(drives,prior?168:192);
console.log(JSON.stringify({drives,ticks,exactPhysicalFields},null,2));

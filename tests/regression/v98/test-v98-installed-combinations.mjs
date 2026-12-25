import assert from 'node:assert/strict';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {library,preset,choices} from '../../../src/workshop/build.mjs';
import {performanceFor,donorsFor} from '../../../src/workshop/performance.mjs';
import {workshopSoundProfile} from '../../../src/workshop/sound-profile.mjs';

const slab={length:1e6,width:12,sample:s=>({x:0,y:0,z:s,yaw:0}),
 project:(x,z)=>({s:z,y:0,yaw:0,lateral:x}),hasRail:()=>false};
const gravel={...slab,circuitId:'bayin',surfaceType:()=> 'gravel',surfaceY:()=>0};
const records=new Map(),disk={getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v)};
const high={throttle:.93},turn={throttle:.42,steer:.29},brake={brake:.75,steer:.11};
const installs=[];
for(const {id} of GAME_CATALOG.cars){
 const donors=donorsFor(id),book=library(disk,id,donors);
 for(const engine of ['stock',...donors])for(const name of choices.aero)for(const intake of choices.intake){
  const raw={...preset(name),engine,intake};
  book.apply(raw);
  const b=book.read().current;
  assert.deepEqual(b,raw);
  const perf=performanceFor(id,b),profile=workshopSoundProfile(id,b,perf);
  assert.equal(perf.donorId,engine==='stock'?id:engine);
  assert.equal(profile.donorId,perf.donorId);
  assert.equal(profile.redline,perf.redline);
  assert.equal(profile.induction,perf.induction);
  assert.equal(perf.ratios.length,perf.maxGear);
  assert.ok(perf.ratios.every((r,i,a)=>r>0&&(!i||a[i-1]>r)));
  const checks=[];
  for(const [track,weather] of [[slab,'clear'],[slab,'rain'],[gravel,'clear']]){
   const vehicle=createVehicle(track,{model:id,performance:perf,weather,handling:'grip-v96',
      assists:{abs:true,esp:true,tcs:true,manual:false}});
   const s=vehicle.state;
   const label=[id,engine,name,intake,track.circuitId||weather].join(' ');
   function run(n,inputs){
    for(let i=0;i<n;i++)vehicle.update(1/120,inputs);
    assert.ok([s.x,s.z,s.y,s.speed,s.yaw,s.rpm,s.gear].every(Number.isFinite),label);
    return s.speed;
   }
   const launch=run(300,high),entry=run(65,turn),exit=run(55,brake);
   assert.ok(launch>4&&entry>1,label+' launch');
   assert.ok(exit>=0&&entry>exit,label+' brake');
   assert.ok(s.gear>=1&&s.gear<=perf.maxGear);
   checks.push({launch,entry,exit});
  }
  installs.push({id,engine,name,intake,bank:profile.donorId,maxGear:perf.maxGear,checks});
 }
}
assert.equal(records.size,8);
assert.equal(new Set(installs.map(r=>r.id)).size,8);
console.log('PASS',installs.length,'full preset/induction/donor installs and',installs.length*3,'short dry, wet and gravel simulation traces.');
if(process.argv.includes('--json'))console.log(JSON.stringify(installs));

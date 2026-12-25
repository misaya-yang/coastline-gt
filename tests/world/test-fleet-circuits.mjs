import { archiveURL } from '../support/archive-paths.mjs';
// Integrated-route acceptance. A 15 Hz steering/speed controller works from
// the next bend, never from waypoints that steer/move the player for it.
// Usage: node test-fleet-circuits.mjs [directory containing track.mjs]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createVehicle,VEHICLE_DYNAMICS as specs} from '../../src/driving/physics.mjs';
const root=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [{createTrack},T]=await Promise.all(['src/world/track.mjs','vendor/three/build/three.module.js'].map(f=>import(archiveURL(f,root))));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const circuits=['ginestre','alpine','city','forest','desert'];
const stats=[];
for(const circuitId of circuits) {
 const tr=createTrack(T,null,{circuitId});
 assert.equal(tr.circuitId,circuitId,'all circuits must be present, not fallback');
 const gate=tr.checkpoints, total=tr.length,rows=[];
 for(const model of Object.keys(specs)){
  const c=createVehicle(tr,{model,autoRecover:false}),q=c.state;
  c.reset(8);let key={},dist=0,off=0,impulse=0,passed=0,maxLane=0,elapsed=0;
  for(let i=0;i<120*340&&dist<total;i++){
    if(i%8===0){
      const look=8+.44*q.speed,p=tr.sample(q.s+look);
      const err=wrap(q.yaw-Math.atan2(p.x-q.x,p.z-q.z));
      let curve=.001;
      for(const ahead of [3,15,32,50,72]){
        const d=Math.abs(wrap(tr.sample(q.s+ahead+8).yaw-tr.sample(q.s+ahead-8).yaw))/16;
        curve=Math.max(curve,d/(1+ahead*.006));
      }
      const v=clamp(Math.sqrt(8.0/curve),8,34);
      key={steer:clamp(err*2.72,-1,1),throttle:clamp(.19+.34*(v-q.speed),0,1),brake:clamp(.32*(q.speed-v-.4),0,1)};
    }
    const old=q.s;c.update(1/120,key);elapsed=(i+1)/120;
    const delta=((q.s-old+1.5*total)%total)-.5*total;
    assert(Math.abs(delta)<1.5&&Number.isFinite(q.speed),'no auto reset, jump or NaN');
    dist+=delta;
    if(passed<gate.length&&dist+8>=gate[passed])passed++;
    off+=Number(Math.abs(q.lateral)>tr.width);impulse=Math.max(impulse,q.impact);maxLane=Math.max(maxLane,Math.abs(q.lateral));
  }
  const row={model,lapSec:+elapsed.toFixed(2),maxLaneM:+maxLane.toFixed(3),offroadFrames:off,impact:+impulse.toFixed(3),passedGates:passed};
  rows.push(row);
  assert(dist>=total&&passed===gate.length&&impulse<.05&&off===0,circuitId+' '+JSON.stringify(row));
 }
 console.log(circuitId,JSON.stringify(rows));stats.push(...rows);
}
assert.equal(stats.length,40);
console.log('PASS 40/40 full laps, all 200 sector gates; no rail contact, departure, resets, or numerical failure.');

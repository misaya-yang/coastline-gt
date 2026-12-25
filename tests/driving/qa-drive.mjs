import * as T from '../../vendor/three/build/three.module.js';
import assert from 'node:assert/strict';
import {createTrack} from '../../src/world/track.mjs';
import {createVehicle} from '../../src/driving/physics.mjs';
import {createRace} from '../../src/race/race.mjs';
globalThis.document??={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({}, {get:(_,k)=>k==='getImageData'?()=>({data:new Uint8ClampedArray(1048576)}):k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})})};
const track=createTrack(T,new T.Scene()), veh=createVehicle(track);
const race=createRace(track);veh.reset(race.start);
let max=0,impacts=0,events=[],s0=veh.state.s;
const wrap=(a,b)=>((a%b)+b)%b,da=a=>Math.atan2(Math.sin(a),Math.cos(a));
for(let i=0;i<120*240;i++){
 const st=veh.state,dt=1/120;
 let aim=track.sample(st.s+9+Math.max(0,st.speed)*.38);
 const desired=Math.atan2(aim.x-st.x,aim.z-st.z);
 const upcoming=track.sample(st.s+Math.max(8,st.speed*.7));
 const turn=Math.abs(da(upcoming.yaw-track.sample(st.s).yaw));
 const v= turn>.38 ? 18 : turn>.16 ? 24 : 34;
 veh.update(dt,{throttle:st.speed<v?1:0,brake:st.speed>v+2?.48:0,steer:Math.max(-1,Math.min(1,-da(desired-st.yaw)*2.25)),handbrake:false});
 const e=race.update(dt,veh.state);if(e)events.push(e);
 max=Math.max(max,veh.state.speed);
 if((veh.state.impact||0)>.1)impacts++;
 if(race.state.done)break;
}
console.log({km:track.length/1000,checkpoints:track.checkpoints,actualEvents:events,maxKmh:max*3.6,hitTicks:impacts,end:veh.state.s,lateral:veh.state.lateral,time:race.state.time,done:race.state.done});
assert.ok(track.length>=1300&&track.checkpoints.length===5);
assert.ok(max>20);
assert.ok(race.state.done, 'PI target trainer must be able to complete one ordered lap');

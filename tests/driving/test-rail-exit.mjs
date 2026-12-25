import assert from 'node:assert/strict';
import {createVehicle} from '../../src/driving/physics.mjs';

const length=10000,width=6.2;
const project=(x,z)=>({s:(z+length)%length,lateral:x,x:0,z,y:0,yaw:0});
const track={length,width,project,hasRail:()=>true,sample:s=>({x:0,z:s,y:0,yaw:0}),surfaceY:()=>0};
const tick=1/120;
for(const initial of [1,-1]){
 const car=createVehicle(track,{model:'930'}),s=car.state;
 for(let i=0;i<560;i++)car.update(tick,{throttle:1,digitalSteer:true});
 assert.ok(s.speed>17,'build a real approach speed');
 for(let i=0;i<720&&s.impact<.07;i++)car.update(tick,{throttle:.52,steer:initial,digitalSteer:true});
 assert.ok(s.impact>=.07,'real normal contact occurred');
 const startLat=s.lateral,before=Math.abs(startLat);
 let clear=null;
 for(let i=0;i<96;i++){
   car.update(tick,{throttle:.39,steer:-initial,digitalSteer:true});
   if(clear===null&&s.lateral*Math.sign(startLat)<width-.55)clear=(i+1)*tick;
 }
 assert.ok(clear!==null&&clear<.65,'pressing away exits the rail in under .65 s: '+JSON.stringify({initial,clear,before,after:s.lateral}));
 console.log({impactSide:initial,railOffset:before,exitSeconds:clear,afterLateral:s.lateral});
}

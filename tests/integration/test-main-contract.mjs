import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {createVehicle} from '../../src/driving/physics.mjs';
import {createCar} from '../../src/vehicles/car.mjs';
const ctx=new Proxy({}, {get:(_,k)=>k==='getImageData'?()=>({data:new Uint8ClampedArray(1048576)}):k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
const s=new T.Scene(),t=createTrack(T,s),g=createTerrain(T,s,t),v=createVehicle(t),c=await createCar(T,s,{track:t});
t.groundY=g.groundY;
assert.ok(t.points.length>50&&t.checkpoints.length===5&&typeof g.update==='function');
assert.ok(c.root.isObject3D&&typeof c.update==='function');
const camera=new T.PerspectiveCamera();camera.position.z=100;
for(let i=0;i<360;i++){
 const st=v.update(1/120,{throttle:1,brake:0,steer:i>240?.17:0,handbrake:false});
 c.update(st,1/120);g.update(i/120,camera);
 assert.ok(Object.values({x:st.x,y:st.y,z:st.z,yaw:st.yaw,speed:st.speed}).every(Number.isFinite));
}
let meshes=0,instances=0;s.traverse(o=>{if(o.isMesh)meshes++;if(o.isInstancedMesh)instances+=o.count});
console.log({track:t.length,meshes,instances,v:v.state.speed,car:c.root.name,checkpoints:t.checkpoints});
assert.ok(meshes>45&&v.state.speed>3);

import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {createCar} from '../../src/vehicles/car.mjs';

const ctx=new Proxy({}, {get:(_,k)=>k==='getImageData'?()=>({data:new Uint8ClampedArray(1048576)}):k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}});
globalThis.document??={createElement:()=>({getContext:()=>ctx})};
const scene=new T.Scene(), track=createTrack(T,scene), terrain=createTerrain(T,scene,track);
track.groundY=terrain.groundY;
const car=await createCar(T,scene,{track});
const road=scene.getObjectByName('Worn basalt asphalt / crowned & lightly damp');
const shoulder=scene.getObjectByName('Sealed road shoulder / camber to limestone gravel');
const terrainMeshes=[];
terrain.group.traverse(x=>{if(x.name.startsWith('Stratified coastal escarpment'))terrainMeshes.push(x);});
scene.updateMatrixWorld();
const v=new T.Vector3(), down=new T.Vector3(0,-1,0), ray=new T.Raycaster(), soles=new T.Box3();
const ordered={road:[],gaps:[],tire:[]};
function renderedY(x,y,z,all=false) {
 ray.set(v.set(x,y+18,z),down);ray.far=50;
 const mesh=[road,shoulder];
 if(all)for(const m of terrainMeshes)if(x>=m.geometry.boundingBox.min.x&&x<=m.geometry.boundingBox.max.x&&z>=m.geometry.boundingBox.min.z&&z<=m.geometry.boundingBox.max.z)mesh.push(m);
 const first=ray.intersectObjects(mesh,false)[0];
 return first?.point.y;
}
for(let i=0;i<180;i++) {
 const s=(i+.13)*track.length/180,p=track.sample(s),camber=track.surfaceY(s,0),cy=Math.cos(p.yaw),sy=Math.sin(p.yaw);
 for(const offset of [-8.0,-6.1,-4.8,-2.2,0,2.2,4.8,6.1,8.0]){
  const x=p.x+cy*offset,z=p.z-sy*offset;
  const hit=renderedY(x,camber,z,true);
  const expected=track.surfaceY(s,offset);
  if(!Number.isFinite(hit)) ordered.gaps.push({s:+s.toFixed(1),offset});
  else ordered.road.push({error:hit-expected,s:+s.toFixed(1),offset});
 }
 if(i%3===0)for(const offset of [-5.0,-2,0,2,5.0]){
  const x=p.x+cy*offset,z=p.z-sy*offset,y=track.surfaceY(s,offset);
  // Resetting at each point isolates mesh/pose support from control or time stepping.
  car.update({x,y,z,yaw:p.yaw,roadPitch:0,roadBank:0,speed:0,surface:'asphalt'},0);
  car.root.updateMatrixWorld(true);
  for(const carrier of car.roadPlane.children.filter(o=>o.name.includes('pivot'))){
   const tyre=[];carrier.traverse(t=>{if(/summer tread/i.test(t.name))tyre.push(t);});
   for(const part of tyre){
    soles.setFromObject(part,true);
    const axle=carrier.getWorldPosition(new T.Vector3());
    const hit=renderedY(axle.x,axle.y,axle.z,true);
    if(!Number.isFinite(hit))continue;
    ordered.tire.push({error:soles.min.y-hit,s:+s.toFixed(1),offset,wheel:carrier.name});
   }
  }
 }
}
function describe(xs){const order=(a,b)=>Math.abs(a.error)-Math.abs(b.error),x=[...xs].sort(order);return {count:x.length,p95:x[Math.min(x.length-1,Math.floor(.95*x.length))],worst:[...x.slice(-5)].reverse()};}
console.log(JSON.stringify({road:describe(ordered.road),missing:ordered.gaps.slice(0,10),missingCount:ordered.gaps.length,tire:describe(ordered.tire)},null,2));
assert.equal(ordered.gaps.length,0,'road/shoulder footprint must not have holes');
assert.ok(ordered.road.length>=1500 && ordered.tire.length>=1000,'enough physical geometry checked');
assert.ok(ordered.tire.every(q=>Math.abs(q.error)<.025),'parked tyre footprint within 25 mm of rendered asphalt');
assert.ok(ordered.road.every(q=>Math.abs(q.error)<.040),'queried road/shoulder matches visible surface within 40 mm');

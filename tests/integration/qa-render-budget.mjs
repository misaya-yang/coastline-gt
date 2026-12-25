// CPU-only render workload estimate. Uses Three's culling / the same camera ranges,
// but counts submitted geometry, not pixels or wall-clock GPU fps.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import * as T from '../../vendor/three/build/three.module.js';

const base=new URL('../../',import.meta.url);
const paths={track:'src/world/track.mjs',terrain:'src/world/terrain.mjs',car:'src/vehicles/car.mjs',physics:'src/driving/physics.mjs'};
const src=(name)=>process.env['QA_'+name.toUpperCase()]||new URL(paths[name],base).href;
globalThis.document??={createElement:()=>({getContext:()=>new Proxy({}, {get:(_,k)=>k==='getImageData'?()=>({data:new Uint8ClampedArray(1048576)}):k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})})};
const t0=performance.now();
const [{createTrack},{createTerrain},{createCar},{createVehicle}]=await Promise.all(['track','terrain','car','physics'].map(name=>import(src(name))));
const scene=new T.Scene();
const t1=performance.now(), track=createTrack(T,scene),t2=performance.now(), terrain=createTerrain(T,scene,track),t3=performance.now(),car=await createCar(T,scene,{track}),t4=performance.now();
track.groundY=terrain.groundY;
const vehicle=createVehicle(track), camera=new T.PerspectiveCamera(59,1366/768,.12,3100);
const view=new T.Matrix4(), frustum=new T.Frustum(), v3=new T.Vector3(), viewPos=new T.Vector3(), camFocus=new T.Vector3();
const stat=(fit,onlyShadows=false)=>{
 const out={draw:0,tris:0,by:new Map()};
 scene.traverseVisible(o=>{
  if(!o.isMesh||o.material.visible===false||(onlyShadows&&!o.castShadow)||!o.layers.test(camera.layers)||(o.frustumCulled&&!fit.intersectsObject(o)))return;
  const g=o.geometry;
  const cap=Math.min(g.drawRange?.count??Infinity,g.index?.count??g.attributes.position.count);
  if(o.count===0)return;
  const n=Math.round(cap/3)*(o.count??1),k=o.name.split(' / ')[0];
  const pass=!onlyShadows&&o.material.transparent&&!o.material.forceSinglePass&&o.material.side===T.DoubleSide?2:1;
  out.draw+=pass;out.tris+=pass*n;out.by.set(k,(out.by.get(k)||0)+n);
 });
 return out;
};
function earlyScan(o){
 if(!o.geometry)return;
 const g=o.geometry,p=g.attributes.position;
 assert.ok(p?.array?.every(Number.isFinite),'all vertex coords finite in '+o.name);
 const n=g.index?.array;
 assert.ok(!n || n.every(i=>i>=0&&i<p.count),'all vertex indices in bounds in '+o.name);
}
scene.traverse(o=>earlyScan(o));
const path=track.points,total=32;
const points=[{what:'garage',s:8},{what:'grid',s:8},...Array.from({length:total},(_,i)=>({what:'chase',s:(i+.5)*track.length/total})),{what:'hood',s:8}];
const times=[],distanceBreaks=[];
for(const {what,s} of points){
 const p=track.sample(s),forward=v3.set(Math.sin(p.yaw),0,Math.cos(p.yaw));
 vehicle.reset(s);car.update({...vehicle.state,speed:what==='chase'?38:0},0);car.root.visible=what!=='hood';
 let offset=what==='garage'?new T.Vector3(Math.cos(p.yaw)*5.7,2.34,-Math.sin(p.yaw)*5.7).addScaledVector(forward,7.55):
   new T.Vector3(0,what==='hood'?1.08:3.7,0).addScaledVector(forward,what==='hood'?1.14:-9.9);
 camera.position.copy(viewPos.set(p.x,p.y,p.z).add(offset));
 camera.lookAt(camFocus.set(p.x,p.y+(what==='garage'?.84:1.25),p.z).addScaledVector(forward,what==='hood'?22:what==='garage'?2.65:7));
 camera.updateMatrixWorld();terrain.update(0,camera);scene.updateMatrixWorld(true);
 view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(view);
 const a=stat(frustum);
 terrain.sun.shadow.updateMatrices(terrain.sun);
 const shadows=stat(terrain.sun.shadow.getFrustum(),true);
 times.push({what,s:Math.round(s),...a,shadow:shadows});if(path.length&&Math.abs(track.project(p.x,p.z).lateral)>.2)distanceBreaks.push(s);
}
assert.equal(distanceBreaks.length,0,'spawn/track projection aligned at 35 sample poses');
const byWork=times.filter(t=>t.what==='chase').sort((a,b)=>a.tris-b.tris);
const peek=(a)=>({what:a.what,s:a.s,colorDraw:a.draw,colorTris:a.tris,shadowDraw:a.shadow.draw,shadowTris:a.shadow.tris,heavy:[...a.by.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5)});
console.log(JSON.stringify({version:process.env.QA_NAME||'current',initMs:[t1-t0,t2-t1,t3-t2,t4-t3].map(Math.round),garage:peek(times[0]),grid:peek(times[1]),median:peek(byWork[byWork.length>>1]),max:peek(byWork.at(-1)),hood:peek(times.at(-1))},null,2));

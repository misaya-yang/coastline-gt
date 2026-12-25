import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {loadDockHouses} from '../../../assets/terrain/port-industrial/works.mjs';
import {createPortSkyline} from '../../../assets/terrain/port-skyline.mjs';
import {installPortOperations} from '../../../assets/terrain/port-industrial.mjs';
import {installRegionDetails} from '../../../assets/terrain/region-detail-v9.mjs';
import {portEnamelTextures} from '../../../assets/terrain/region-light.mjs';

const scene=new THREE.Scene();
const track=createTrack(THREE,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(THREE,scene,track,{quickArt:true});
await terrain.scansReady;
const groundY=terrain.renderedGroundY;
function clearance(x,z){
 const p=track.sample(track.project(x,z).s);
 return Math.hypot(x-p.x,z-p.z);
}

// Use the shipped buffers including their authored per-vertex occlusion.
// Only the browser image decode is stubbed in this test.
const hits=new Set();
const T={...THREE,TextureLoader:class{
 load(url,accept){assert(!hits.has(url),'a single decode per shared local scan');hits.add(url);accept(new THREE.Texture());}
}};
const fetchBefore=globalThis.fetch;
let docks;
try{
 globalThis.fetch=async url=>{
  assert.equal(url.protocol,'file:');
  return new Response(await readFile(url));
 };
 docks=await loadDockHouses(T,true);
}finally{globalThis.fetch=fetchBefore;}
const {bond,cooler,forge}=docks;
assert(bond&&cooler&&forge);
await portEnamelTextures(T);
assert.equal(hits.size,8);
function shoot(model,origin,dir){
 const ray=new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...dir));
 model.updateWorldMatrix(true,true);
 return ray.intersectObject(model,true)[0];
}
const door=shoot(bond,[-11,2.68,0],[1,0,0]);
const jamb=shoot(bond,[-11,2.68,3.19],[1,0,0]);
assert(door.distance>jamb.distance+2.5,'storage bay opens behind the brick piers');
const open=shoot(cooler,[0,3.62,6],[0,0,-1]);
const panel=shoot(cooler,[-5.73,3.62,6],[0,0,-1]);
assert(open.distance>panel.distance+3.5,'middle leveller exposes the inside of the receiving hall');
const window=shoot(forge,[.49,3.81,-13],[0,0,1]);
assert.match(window.object.material.name,/glass/,'recessed windows must survive the asset conversion');
assert(window.point.z>-9.1,'sash is behind the outer wall plane');

const parent=new T.Group();
const details=installRegionDetails(T,parent,{id:'city',track,groundY,bond,datum:{near:(x,z)=>({d:clearance(x,z)})}});
await details.ready;
assert(bond.parent,'the replacement follows the original 51 metre depot anchor');
assert(!parent.getObjectByName('city / Cold storage and rail canopy / warehouse aperture masonry'),'mast and door frames must not be doubled');
const kit=installPortOperations(T,parent,{track,groundY,loadTextures:false,cooler});
await kit.ready;
const installed=kit.group.getObjectByName(cooler.name)?.children[0];
assert.equal(installed?.userData.meridianWorks,'cooler');
assert.equal(kit.stats.skipped.length,0);
const yard=createPortSkyline(T,{groundY,clearance,width:track.width,forge});
assert(yard.some(p=>p===forge.parent));
for(const model of [bond,forge,installed]){
 model.updateWorldMatrix(true,true);
 const bounds=new T.Box3().setFromObject(model);
 const origin=model.getWorldPosition(new T.Vector3());
 const floor=groundY(origin.x,origin.z);
 assert(bounds.min.y<floor&&bounds.max.y>floor+7.5,'the foundation penetrates its surveyed yard');
 assert(model.userData.loadingLights.length>0);
 for(let i=0;i<=7;i++)for(let j=0;j<=7;j++){
  const x=bounds.min.x+(bounds.max.x-bounds.min.x)*i/7;
  const z=bounds.min.z+(bounds.max.z-bounds.min.z)*j/7;
  assert(clearance(x,z)>track.width+2.7,model.name+' must clear the original shoulder and barrier');
 }
}
console.log('Bonded shed, cold store, machine hall: open bays, recessed glazing, anchors, apron clearance and scan sharing verified.');

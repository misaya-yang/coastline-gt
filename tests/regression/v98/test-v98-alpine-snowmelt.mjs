import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {installAlpineSnowmelt} from '../../../assets/terrain/alpine-snowmelt.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'alpine',quickArt:true});
const terrain=createTerrain(T,scene,track);
await terrain.scansReady;

const ground=terrain.renderedGroundY;
const original=[],originalY=ground(-266,-130);
scene.traverse(o=>{if(o.geometry?.userData.exposure98)original.push(o);});
assert.equal(original.length,4,'the north cirque keeps its four exposure meshes');

const cases=[];
for(const low of [false,true]){
 const parent=new T.Group();
 const {group}=installAlpineSnowmelt(T,parent,{track,groundY:terrain.groundY,rockMaterial:original[0].material,low});
 const point=new T.Vector3(),matrix=new T.Matrix4();
 const banks=[],outcrops=[];
 let tris=0,nearest=Infinity,stonePeak=0;
 for(const mesh of group.children){
  const {geometry:g}=mesh, data=g.userData;
  const position=g.attributes.position;
  const active=g.index?[...new Set(g.index.array)]:Array.from({length:position.count},(_,i)=>i);
  assert.equal(data.exposure98,undefined,'snowmelt geometry has its own semantic marks');
  if(data.alpineErodedBank)banks.push(mesh);
  if(data.alpineMeltwaterExposure)outcrops.push(mesh);
  const instances=mesh.isInstancedMesh?mesh.count:1;
  tris+=(g.index?.count??position.count)/3*instances;
  for(let n=0;n<instances;n++){
   if(mesh.isInstancedMesh)mesh.getMatrixAt(n,matrix);else matrix.identity();
   for(const j of active){
    point.fromBufferAttribute(position,j).applyMatrix4(matrix);
    assert(point.toArray().every(Number.isFinite));
    const road=track.project(point.x,point.z);
    nearest=Math.min(nearest,Math.hypot(point.x-road.x,point.z-road.z));
    if(data.alpineErodedBank)stonePeak=Math.max(stonePeak,point.y-ground(point.x,point.z));
   }
  }
  const seam=data.alpineErodedBank?.rim??data.alpineMeltwaterExposure?.rim??[];
  for(const j of seam){
   point.fromBufferAttribute(position,j);
   assert(ground(point.x,point.z)-point.y>.48,'rock banks must bury the entire outer seam');
  }
 }
 assert.equal(outcrops.length,2);
 assert.deepEqual(banks.map(o=>o.geometry.userData.alpineErodedBank.side),[1,-1,-1,1]);
 assert(stonePeak>9&&nearest>track.width+3.7);
 assert.equal(ground(-266,-130),originalY);
 cases.push({low,tris,nearest:+nearest.toFixed(2),stonePeak:+stonePeak.toFixed(2)});
}
assert(cases[0].tris<20000&&cases[1].tris<cases[0].tris*.67);
console.log('Alpine snowmelt, distinct buried rock bands, clear driving ribbon and geometry tiers:',cases);

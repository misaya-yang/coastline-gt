import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {installMesaTalus} from '../../../assets/terrain/desert-landmarks.mjs';
import {saguaroGeometry} from '../../../assets/terrain/arid-verge.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{quickArt:true,circuitId:'desert'});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const arch=scene.getObjectByName('Red Mesa / bedded sandstone window');
assert(arch.castShadow,'the overhang shades the formation');
const names=[];
scene.traverse(o=>names.push(o.name));
assert(names.includes('Distribution feeder / pin insulators'));
assert(names.includes('Distribution feeder / sagged conductors'));
for(const name of ['Creosote forks','Brittlebush fans','Agave rosettes']){
 assert(names.includes('Red Mesa dry wash / '+name),'the dry-wash layout includes '+name);
}
assert.equal(names.filter(name=>name.includes('Slickrock cut 6')&&name.includes('sedimentary column')).length,0);

const mock={...T,TextureLoader:class {load(url,ready){queueMicrotask(()=>ready(new T.Texture()));}}};
const datum={near(x,z){
 const p=track.project(x,z);
 return {d:Math.hypot(x-p.x,z-p.z)};
}};
const parent=new T.Group();
const o={x:arch.position.x,y:arch.position.y,z:arch.position.z,yaw:arch.rotation.y};
const fetch0=globalThis.fetch;
const requested=[];
globalThis.Image=class {};
globalThis.document={createElementNS(){}};
globalThis.location={protocol:'http:'};
globalThis.fetch=async url=>{
 requested.push(url.pathname.split('/').pop());
 const bytes=await readFile(url);
 return {ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
};
try {
 assert(await installMesaTalus(mock,parent,o,track,terrain.renderedGroundY,datum));
} finally {
 globalThis.fetch=fetch0;
 delete globalThis.Image;
 delete globalThis.document;
 delete globalThis.location;
}
assert.deepEqual(requested,['coastal-shelf-lo.geo','coastal-shelf-hi.geo'],'reuse two already shipped survey tiers');
assert(parent.userData.mesaTalusScan);
const matrix=new T.Matrix4(),base=new T.Vector3(),point=new T.Vector3();
let seated=0,lateShelf=0,slumpBlocks=0,minSetback=Infinity;
for(const mesh of parent.children){
 const pos=mesh.geometry.attributes.position;
 for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,matrix);
  base.setFromMatrixPosition(matrix);
  const projected=track.project(base.x,base.z),t=projected.s/track.length;
  if(mesh.castShadow&&t>.76&&t<.82)lateShelf++;
  if(mesh.castShadow&&projected.s>1821&&projected.s<1844&&projected.lateral>15)slumpBlocks++;
  let low=Infinity,high=-Infinity;
  for(let k=0;k<pos.count;k++){
   point.fromBufferAttribute(pos,k).applyMatrix4(matrix);
   const height=point.y-terrain.renderedGroundY(point.x,point.z);
   low=Math.min(low,height);high=Math.max(high,height);
   minSetback=Math.min(minSetback,datum.near(point.x,point.z).d);
  }
  assert(low<-.15&&high>.05,'each captured rock sits partly below actual ground');
  seated++;
 }
}
assert(lateShelf>=3,'the late switchback has an embedded shelf instead of scattered needles');
assert.equal(slumpBlocks,5,'grounded high-resolution blocks replace the clipped ledge at the preceding turn');
assert(minSetback>track.width+4.5,'all captured rock vertices stay behind the playable verge');
for(let kind=1;kind<4;kind++){
 const {boundingBox}=saguaroGeometry(T,kind,true);
 const size=boundingBox.getSize(new T.Vector3());
 assert(size.x>.25&&size.z>.25,'mature branches extend into separate planes around the stem');
}
console.log('Red Mesa scan placement',JSON.stringify({seated,lateShelf,slumpBlocks,minSetback}));

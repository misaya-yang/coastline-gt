import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {decodeTerraceArchive} from '../../../assets/terrain/desert-survey/canyon-reaches.mjs';
import {buildChalkNarrows} from '../../../assets/terrain/desert-survey/chalk-scarp.mjs';

const files=new URL('../../../assets/terrain/desert-survey/',import.meta.url);
const read=name=>gunzipSync(readFileSync(new URL(name,files)));
function contents(bytes){return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);}
const survey=decodeRedCanyon(contents(read('red-canyon-height.bin.gz')));

function fragments(mesh){
 const {attributes:{position},index}=mesh.geometry;
 const parent=Int32Array.from({length:position.count},(_,i)=>i);
 function root(k){
  while(parent[k]!==k){parent[k]=parent[parent[k]];k=parent[k];}
  return k;
 }
 for(let k=0;k<index.count;k+=3){
  const a=root(index.array[k]);
  parent[root(index.array[k+1])]=parent[root(index.array[k+2])]=a;
 }
 const groups=new Map();
 for(let i=0;i<position.count;i++){
  const a=root(i);
  if(!groups.has(a))groups.set(a,[]);
  groups.get(a).push(i);
 }
 return [...groups.values()];
}

// Bucket the actual drawn triangles in 2-metre squares. Cast only to the
// matching section of bank, not to other clasts that might mask a gap.
function surface(mesh){
 const {attributes:{position:p},index}=mesh.geometry;
 const cells=new Map(),key=(x,z)=>x*4096+z,vertices=Array.from(
  {length:p.count},(_,k)=>new T.Vector3().fromBufferAttribute(p,k));
 for(let k=0;k<index.count;k+=3){
  const tri=new T.Triangle(...[0,1,2].map(offset=>vertices[index.array[k+offset]]));
  const box=new T.Box3().setFromPoints([tri.a,tri.b,tri.c]);
  for(let x=Math.floor(box.min.x/2);x<=Math.floor(box.max.x/2);x++){
   for(let z=Math.floor(box.min.z/2);z<=Math.floor(box.max.z/2);z++){
    const id=key(x,z);
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push(tri);
   }
  }
 }
 const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),hit=new T.Vector3();
 return (x,z)=>{
  ray.origin.set(x,300,z);
  let h=-Infinity;
  for(const tri of cells.get(key(Math.floor(x/2),Math.floor(z/2)))??[]){
   if(ray.intersectTriangle(tri.a,tri.b,tri.c,true,hit))h=Math.max(h,hit.y);
  }
  return h;
 };
}

let highTriangles;
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 const basin=decodeBasinField(contents(read('mid-basin/fan-field.bin.gz')),{low});
 terrain.groundY.setRedCanyon(survey,surveyedRedCanyonHeight,weatherBeds,basin);
 const ground=terrain.renderedGroundY;
 const raw=read('chalk/cliffs-'+(low?'low':'high')+'.bin.gz');
 const rawShapes=decodeTerraceArchive(raw,16);
 const narrows=buildChalkNarrows(T,terrain.group,{track,ground},raw,new T.MeshStandardMaterial());
 assert.equal(narrows.children.length,16);
 let triangles=0;
 let last;
 for(let i=0;i<8;i++){
  const bank=narrows.children[i],talus=narrows.children[i+8];
  const bed=surface(bank);
  const {position,normal,localOcclusion}=bank.geometry.attributes;
  const [a,b]=bank.userData.range;
  const side=bank.userData.side;
  assert.equal(bank.castShadow,false,'large cliff goes into the static shadow atlas only');
  assert.equal(talus.userData.side,side);
  assert.deepEqual(talus.userData.range,[a,b]);
  assert(localOcclusion.array.some(v=>v>0),'recesses retain their local occlusion');
  let vertical=0,exposed=0;
  const begin=[],end=[],local=rawShapes[i].p;
  let count=1;
  while(local[count*3]===local[0])count++;
  for(const mesh of [bank,talus]){
   triangles+=mesh.geometry.index.count/3;
   const {position:p,normal:n}=mesh.geometry.attributes;
   for(let k=0;k<p.count;k++){
    const x=p.getX(k),z=p.getZ(k),y=p.getY(k),q=track.project(x,z);
    const d=Math.hypot(x-q.x,z-q.z);
    assert(d>track.width+4.2,'cliff or talus projects into the road reserve');
    assert(Number.isFinite(n.getY(k)));
    if(mesh!==bank)continue;
    const h=y-ground(x,z);
    if(h>1.25)exposed++;
    if(h>2&&Math.abs(normal.getY(k))<.34)vertical++;
    if((a===5265&&k<count)||(b===5666&&k>=p.count-count)||k%count===0||(k+1)%count===0)
     assert(h<-.50,'both ends and the entire open perimeter lie below the visible terrain');
    const point=[x,y,z,normal.getX(k),normal.getY(k),normal.getZ(k)];
    if(k<count)begin.push(point);
    if(k>=p.count-count)end.push(point);
   }
  }
  if(i%4)assert.deepEqual(begin,last,'neighbouring sectors must agree in position and lighting');
  last=end;
  assert(begin.length>10&&begin.length===end.length);
  assert(exposed>.11*position.count,'each bank must actually project beyond the old smooth material');
  assert(vertical>(side<0?100:25),'each reach retains its near-vertical faces');
  const pieces=fragments(talus);
  assert(pieces.length>15,'the debris bed still contains separate scanned pieces');
  const p=talus.geometry.attributes.position;
  for(const piece of pieces){
   const inContact=piece.some(k=>{
    const x=p.getX(k),z=p.getZ(k);
    return p.getY(k)<=Math.max(ground(x,z),bed(x,z));
   });
   assert(inContact,'an individual fragment floats above the new terrain at '+a);
  }
 }
 if(low)assert(triangles<.37*highTriangles,'low tier keeps the cross-section with cheaper silhouettes');
 else highTriangles=triangles;
}
console.log('Chalk Narrows / both surveyed banks meet the road reserve, neighbours and detached clasts.');

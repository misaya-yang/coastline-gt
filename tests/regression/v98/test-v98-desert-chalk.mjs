import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {decodeTerraceArchive} from '../../../assets/terrain/desert-survey/canyon-reaches.mjs';
import {buildChalkNarrows,buildClaronBanks,seatClaronStems} from '../../../assets/terrain/desert-survey/chalk-scarp.mjs';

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

function checkClaron(track,terrain,low){
 const ground=terrain.renderedGroundY;
 const raw=read('claron/benches-'+(low?'low':'high')+'.bin.gz');
 const claron=buildClaronBanks(T,terrain.group,{track,ground},raw,new T.MeshStandardMaterial());
 const forms=decodeTerraceArchive(raw,36);
 const triangles=claron.children.flatMap(g=>g.children).reduce((n,m)=>n+m.geometry.index.count/3,0);
 let total=0;
 assert.equal(claron.children.length,3);
 for(const [j,district] of claron.children.entries()){
  let rock=0,visible=0;
  const sectors=district.children;
  for(const side of [-1,1]){
   let previous;
   for(let panel=0;panel<3;panel++){
    const n=(side===1?6:0)+panel,bank=sectors[n],debris=sectors[n+3];
    const {range:[a,b]}=bank.userData,local=forms[j*12+n].p;
    if(side===1)total+=b-a;
    const pos=bank.geometry.attributes.position;
    const {normal,localOcclusion}=bank.geometry.attributes;
    let width=1;
    while(local[width*3]===local[0])width++;
    const front=[],back=[];
    assert(localOcclusion.array.some(v=>v>0));
    const bed=surface(bank);
    for(const mesh of [bank,debris]){
     const p=mesh.geometry.attributes.position;
     for(let k=0;k<p.count;k++){
      const x=p.getX(k),z=p.getZ(k),y=p.getY(k),hit=track.project(x,z);
      const lift=y-ground(x,z);
      assert(Math.hypot(x-hit.x,z-hit.z)>track.width+4.2,'the new seat crosses the road reserve');
      if((Math.abs(hit.s-112)<6&&Math.abs(hit.lateral+32)<6)||
         (Math.abs(hit.s-345)<8&&Math.abs(hit.lateral-30)<6))
       assert(lift<0,'tower and pump shed foundations must remain exposed');
      if(mesh!==bank)continue;
      if(lift>1.25)visible++;
      if(lift>2&&Math.abs(normal.getY(k))<.34)rock++;
      if((panel===0&&k<width)||(panel===2&&k>=pos.count-width)||k%width===0||(k+1)%width===0)
       assert(lift<-.50,'open cliff perimeter must disappear into its own terrain');
      if(k<width||k>=pos.count-width){
       const row=k<width?front:back;
       row.push([x,y,z,normal.getX(k),normal.getY(k),normal.getZ(k)]);
      }
     }
    }
    if(previous)assert.deepEqual(front,previous,'adjacent terrain and normals must be welded');
    previous=back;
    const stone=debris.geometry.attributes.position;
    for(const piece of fragments(debris)){
     assert(piece.some(k=>{
      const x=stone.getX(k),z=stone.getZ(k);
      return stone.getY(k)<=Math.max(ground(x,z),bed(x,z));
     }),'floating rock on bank '+a);
    }
   }
  }
  assert(rock>300&&visible>2000,'each valley retains exposed sandstone and broad raised slopes on both tiers');
 }
 assert.equal(total,1008,'all three pairs of banks are present');
 const original=track.sample(1776),m=new T.Matrix4();
 const x=original.x+24*Math.cos(original.yaw),z=original.z-24*Math.sin(original.yaw);
 const example=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);
 example.setMatrixAt(0,m.makeTranslation(x,ground(x,z),z));
 example.name='Saguaro / test';
 seatClaronStems(T,{children:[example]},claron,{track,ground});
 example.getMatrixAt(0,m);
 const [a,y,b]=m.elements.slice(12,15);
 const ray=new T.Raycaster(new T.Vector3(a,260,b),new T.Vector3(0,-1,0));
 const raised=ray.intersectObjects(claron.children[1].children.filter(m=>!m.userData.debris),false)[0];
 const delta=Math.max(ground(a,b),raised?.point.y??-Infinity)-y;
 assert(delta>0&&delta<.18,'cactus retains a buried root on the visible bank');
 return triangles;
}

let highTriangles,highClaron;
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 const fields=['mid-basin/fan-field','mine-basin/copper-cut','early-basin/juniper-valley','water-tower/relief']
  .map(name=>decodeBasinField(contents(read(name+'.bin.gz')),{low}));
 const basin={shoulder:fields[0].shoulder,
  sculpt(x,z,y,d){for(const field of fields)y=field.sculpt(x,z,y,d);return y;},
  tint(axis,clearance,runoff){for(const field of fields)field.tint(axis,clearance,runoff);}};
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
 const claron=checkClaron(track,terrain,low);
 if(low)assert(claron<.30*highClaron,'Claron mobile tier must preserve all panels at reduced cost');
 else highClaron=claron;
 if(low)assert(triangles<.37*highTriangles,'low tier keeps the cross-section with cheaper silhouettes');
 else highTriangles=triangles;
}
console.log('Claron and Chalk Narrows / both surveyed banks meet the road reserve, neighbours and detached clasts.');

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderCutbank,alderSouthToeHeight,mountAlderToeShale,plantAlderSouthToe,plantCutbankRegrowth,plantCutbankToe,seatCutbankPlant} from '../../../assets/terrain/alder-cutbank.mjs';
import {growAlderSouthReach} from '../../../assets/terrain/alder-south-reach.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';
import {alderEscarpmentMeshes} from '../../../assets/terrain/woodland-v98/alder-escarpment.mjs';

const source=await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz',import.meta.url));
const bytes=gunzipSync(source);
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
track.divideElevation=decodeDivide(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const terrain=createTerrain(T,scene,track,{quickArt:true});
const previous=terrain.groundY.beforeSouthCut,newGrade=terrain.renderedGroundY;
assert.equal(typeof previous,'function','living roots can be fitted while preserving the original planting pattern');

for(const span of [[770,890,-482,-391],[437,560,-825,-709]]){
 let deepest=0,highest=0;
 for(let x=span[0];x<span[1];x+=2)for(let z=span[2];z<span[3];z+=2){
  const change=newGrade(x,z)-previous(x,z);
  deepest=Math.min(change,deepest);highest=Math.max(change,highest);
 }
 assert(deepest< -4.2&&highest>2.6,'each cut changes the actual triangles, from eroded hollows to solid ledges');
}
for(let s=4850;s<6310;s+=9.5){
 const p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
 for(const d of [-track.width-3.4,0,track.width+3.4]){
  const x=p.x+d*c,z=p.z-d*n;
  assert.equal(newGrade(x,z),previous(x,z),'travelled way and both steel rail foundations stay on the existing mesh');
 }
}
for(const [x,z] of [[-400,240],[1110,-500],[402,-790],[724,-660],[515,-190]])assert.equal(newGrade(x,z),previous(x,z));
const relief=(x,z)=>newGrade(x,z)-previous(x,z);
assert(relief(725,-747)<-5&&relief(444,-704)<-4&&relief(385,-720)>4,
 'the two south-spur hollows are separated by a raised retention bank in the rendered terrain');
assert(relief(402,-705)>.8&&relief(575,-412)<-2,
 'the lower bank and the tributary floor follow the same sculpted south reach');
const chooseGrade=alderCutbank({userData:{}});
assert.equal(chooseGrade(822,-462,16.99),0);

const plant={x:822,z:-462,y:previous(822,-462)-.09};
seatCutbankPlant(plant,newGrade,previous);
assert(Math.abs(plant.y-(newGrade(plant.x,plant.z)-.09))<.002);
const datum={near(x,z){const q=track.project(x,z);return {d:Math.abs(q.lateral),s:q.s};}};
// A paired channel and a raised colluvial bank at the lower south cut.
const across=v=>alderSouthToeHeight(529.8-26*.258-.966*v,-723.3-26*.966+.258*v,36);
assert(across(0)<-.8&&across(-10)<-.45&&across(-5)>.15,'scour branches and leaves an actual ridge between channels');
for(const [x,z] of [[489.68,-735.08],[517.78,-736.20],[534.83,-731.33]]){
 assert.equal(alderSouthToeHeight(x,z,31),0,'keep the surveyed tree collars attached to their existing ground');
 assert.equal(alderSouthToeHeight(x,z,16),0);
}
for(const low of [false,true]){
 const isolated={conifers:[],ridge:[],riparian:[]};
 growAlderSouthReach(track,isolated,newGrade,low);
 assert(isolated.conifers.some(p=>p.young&&p.height<10)&&isolated.ridge.some(p=>p.old&&p.height>24));
 assert(isolated.riparian.some(p=>p.species==='river'&&p.height>6),'low terraces establish red alder alongside the softwood age classes');
 for(const p of Object.values(isolated).flat())assert(p.y<newGrade(p.x,p.z)&&Math.abs(p.lateral)>track.width+11);

 const cuts=alderEscarpmentMeshes(T,track,newGrade,low);
 let buried=0,exposed=0,triangles=0;
 for(const {geometry} of cuts){
  const p=geometry.attributes.position;
  triangles+=geometry.index.count/3;
  for(const i of geometry.index.array){
   const x=p.getX(i),z=p.getZ(i),height=p.getY(i)-newGrade(x,z);
   buried=Math.min(height,buried);exposed=Math.max(height,exposed);
   assert(datum.near(x,z).d>track.width+13.49,'solid rock stays outside the guardrail corridor');
  }
  geometry.dispose();
 }
 assert(triangles>1000&&triangles<(low?1600:4300)&&buried<-.7&&exposed>1.8,
  'the editable cuts retain buried heels and exposed faces at both levels of detail');
 const flood=new T.Group(),floodplain=mountAlderFloodplain(T,flood,track,newGrade,low);
 const riffles=flood.getObjectByName('Alder south spur seep / glacial gravel riffles');
 assert(riffles?.geometry.index.count>0,'render the narrow south seep where the real bed sits below its waterline');
 floodplain.dispose();

 const wash={stone:[],fern:[],grass:[]},wood=[];
 plantAlderSouthToe(track,newGrade,datum,[],wash,low,wood);
 assert(wash.stone.length>10&&wash.stone.length<(low?27:46));
 assert(wash.fern.length>=2&&wood.length===1);
 assert(Math.max(...wash.stone.map(p=>p.scale))>.70&&Math.min(...wash.stone.map(p=>p.scale))<.25);
 for(const p of [...wash.stone,...wash.fern,...wood]){
  assert(p.y<=newGrade(p.x,p.z)&&datum.near(p.x,p.z).d>track.width+9.4,
   'settled material stays clear of the roadside safety corridor');
 }
 const parent=new T.Group(),rockFinish=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()});
 const lip=mountAlderToeShale(T,parent,track,newGrade,{ready:Promise.resolve(),rockFinish},low);
 await lip.ready;
 assert.equal(parent.children.length,1,'the local rill banks use one frustum-culled mesh');
 const mesh=parent.children[0],p=mesh.geometry.attributes.position;
 assert.equal(mesh.material.map,rockFinish.map,'the exposed lip shares the already loaded rock scan');
 assert.equal(mesh.material.normalMap,low?null:rockFinish.normalMap);
 assert(mesh.geometry.index.count/3<(low?560:1180));
 const height=Array.from({length:p.count},(_,i)=>{
  const x=p.getX(i),z=p.getZ(i);
  assert(datum.near(x,z).d>track.width+7,'no exposed lip vertex reaches the road');
  return p.getY(i)-newGrade(x,z);
 });
 assert(Math.min(...height)<-.13&&Math.max(...height)>.49,'fractured layers sit partly inside the rendered ground');
 lip.dispose();
 assert.equal(parent.children.length,0);
 rockFinish.dispose();
}
const floor={fern:[],stone:[],grass:[]};
plantCutbankToe(floor,newGrade,datum,false);
assert(floor.stone.length>=8&&floor.stone.length<=16&&floor.fern.length>=5&&floor.fern.length<=20);
for(const row of [...floor.stone,...floor.fern]){
 assert(row.d>=18.7+row.scale&&row.y<newGrade(row.x,row.z));
}
const trees=[];
plantCutbankRegrowth(track,newGrade,datum,trees,false);
assert(trees.length>=6&&trees.length<=10);
assert(new Set(trees.map(tree=>tree.type)).size>1&&trees.some(tree=>tree.height<7)&&trees.some(tree=>tree.height>11));
for(const tree of trees){
 assert(tree.y<newGrade(tree.x,tree.z)&&Math.abs(tree.lateral)>track.width+14);
}
console.log('Alder cut banks are bounded, meet the surveyed terrain and leave the road and rail bed intact.');

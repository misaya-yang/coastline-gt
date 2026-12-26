import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {installAlpineSnowmelt} from '../../../assets/terrain/alpine-snowmelt.mjs';
import {planAlpineTreeline} from '../../../assets/terrain/alpine-treeline.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'alpine',quickArt:true});
const terrain=createTerrain(T,scene,track);
await terrain.scansReady;

const ground=terrain.renderedGroundY;
const original=[],originalY=ground(-266,-130);
scene.traverse(o=>{if(o.geometry?.userData.exposure98)original.push(o);});
assert.equal(original.length,4,'the north cirque keeps its four exposure meshes');

const cases=[];
function checkHairpinRib(g){
 const p=g.attributes.position,idx=g.index.array;
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 assert(idx.length>0);
 for(let i=0;i<idx.length;i+=3){
  a.fromBufferAttribute(p,idx[i]);
  b.fromBufferAttribute(p,idx[i+1]).sub(a);
  c.fromBufferAttribute(p,idx[i+2]).sub(a);
  assert(b.cross(c).y>1e-4,'inner hairpin limestone must not fold over or expose its underside');
 }
}
for(const low of [false,true]){
 const parent=new T.Group();
 const {group}=installAlpineSnowmelt(T,parent,{track,groundY:terrain.groundY,rockMaterial:original[0].material,low});
 const point=new T.Vector3(),matrix=new T.Matrix4();
 const banks=[],outcrops=[],walls=[],runoffs=[];
 let tris=0,nearest=Infinity,stonePeak=0;
 for(const mesh of group.children){
  const {geometry:g}=mesh, data=g.userData;
  const position=g.attributes.position;
  const active=g.index?[...new Set(g.index.array)]:Array.from({length:position.count},(_,i)=>i);
  assert.equal(data.exposure98,undefined,'snowmelt geometry has its own semantic marks');
  if(data.alpineErodedBank)banks.push(data.alpineErodedBank);
  if(data.alpineErodedBank?.start===450)checkHairpinRib(g);
  if(data.alpineMeltwaterExposure)outcrops.push(mesh);
  if(data.alpineRetaining)walls.push(data.alpineRetaining);
  if(mesh.name.startsWith('South pasture runoff /'))runoffs.push(mesh);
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
 const [launch,feeder,hairpin,cirque,descent,lowerLeft,lowerRight]=banks;
 assert.deepEqual([launch.side,feeder.side,lowerLeft.side,lowerRight.side],[1,-1,-1,1]);
 assert(hairpin.start>430&&hairpin.start<485&&cirque.start>810&&cirque.start<890&&descent.start>1400&&descent.start<1490);
 assert.notEqual(launch.unit,feeder.unit,'opposing approach cuts expose distinct bed profiles');
 assert.notEqual(hairpin.unit,cirque.unit,'different formations at the hairpin and upper pass');
 assert(walls.some(w=>w.start<900)&&walls.some(w=>w.start>1600));
 assert(walls.every(w=>w.courses===(low?3:5)));
 assert.equal(runoffs.length,2,'the return pasture has a separate wet gully and stone apron');
 for(const mesh of runoffs){
  const position=mesh.geometry.attributes.position;
  assert(position.getY(position.count-1)<position.getY(0)-8,
   'the pasture runoff points downhill on the rendered terrain');
 }
 assert(stonePeak>9&&nearest>track.width+3.7);
 assert.equal(ground(-266,-130),originalY);
 cases.push({low,tris,nearest:+nearest.toFixed(2),stonePeak:+stonePeak.toFixed(2)});
}
assert(cases[0].tris<20000&&cases[1].tris<cases[0].tris*.67);

const grandScene=new T.Scene();
const grandTrack=createTrack(T,grandScene,{circuitId:'alpine',layout:'grand',quickArt:true});
const grandTerrain=createTerrain(T,grandScene,grandTrack);
await grandTerrain.scansReady;
const installation=installAlpineSnowmelt(T,new T.Group(),{
 track:grandTrack,groundY:grandTerrain.groundY,rockMaterial:original[0].material,low:true,
});
const grandBeds=installation.banks.filter(mesh=>{
 const {start}=mesh.geometry.userData.alpineErodedBank;
 return start>=4400&&start<=4900;
});
assert(grandBeds.length>=3,'the extended east face has its own outcrops');
const strata=new Set();
const cutPoint=new T.Vector3();
for(const {geometry} of grandBeds){
 strata.add(geometry.userData.alpineErodedBank.unit);
 for(const i of new Set(geometry.index.array)){
  cutPoint.fromBufferAttribute(geometry.attributes.position,i);
  const {lateral}=grandTrack.project(cutPoint.x,cutPoint.z);
  assert(Math.abs(lateral)>grandTrack.width+3.9,'east face stays outside both rails');
 }
}
assert.deepEqual([...strata].sort(),['flysch','limestone']);
const routeBanks=installation.banks.map(mesh=>mesh.geometry.userData.alpineErodedBank);
checkHairpinRib(installation.banks.find(mesh=>mesh.geometry.userData.alpineErodedBank.start===450).geometry);
for(const mesh of installation.group.children){
 const vertices=mesh.geometry.attributes.position.array;
 assert(vertices.every(Number.isFinite),'Grand terrain meshes, including short terminal stone courses, stay finite');
}
assert(!routeBanks.some(bank=>[1004,1126,1469].includes(bank.start)),
  'Separate raised banks must not obstruct the regraded Alpine north ascent');
for(const [a,b,unit] of [[2300,2520,'quartzite'],[5100,5350,'quartzite'],
 [6400,6590,'limestone'],[7400,7650,'moraine']]){
 assert(routeBanks.some(bank=>bank.start>=a&&bank.start<=b&&bank.unit===unit),
  'the new alignment has geology specific to its north col, snowline and lower basin');
}
const meltPatches=installation.group.children.filter(mesh=>mesh.geometry.userData.traverseDrift);
assert(meltPatches.some(mesh=>mesh.geometry.userData.traverseDrift.station<2500));
assert(meltPatches.some(mesh=>mesh.geometry.userData.traverseDrift.station>5000));
for(const {geometry} of meltPatches){
 for(const i of new Set(geometry.index.array)){
  cutPoint.fromBufferAttribute(geometry.attributes.position,i);
  assert(Math.abs(grandTrack.project(cutPoint.x,cutPoint.z).lateral)>grandTrack.width+4.8);
 }
}
const firn=installation.group.children.filter(mesh=>mesh.geometry.userData.meltPocket);
assert(firn.length>=3,'The high traverse has separate thin firn pockets');
let opaqueFirn=0;
for(const mesh of firn){
 const {geometry,material}=mesh;
 const {color,position}=geometry.attributes;
 assert(material.transparent&&!material.depthWrite&&color.itemSize===4);
 assert(geometry.userData.meltPocket.station>6360&&geometry.userData.meltPocket.station<6430);
 for(const i of new Set(geometry.index.array)){
  cutPoint.fromBufferAttribute(position,i);
  const {x,y,z}=cutPoint;
  const rim=grandTrack.project(x,z);
  assert(Math.abs(rim.lateral)>grandTrack.width+6.4);
  const lift=y-grandTerrain.renderedGroundY(x,z),a=color.getW(i);
  assert(lift>0&&lift<.09,'Even the interior deposits are shallow and follow rendered ground');
  if(a>.63)opaqueFirn++;
  if(i%11===0||i%11===10)assert(a<.001,'The outer edge fades to rock through the vertex mask');
 }
}
assert(opaqueFirn>20,'The thin patch still has snow in its protected interior');
const groundCover=grandTerrain.group.getObjectByName('Grand traverse / ridge cushions and wet sedges');
assert(groundCover?.isInstancedMesh,'wind-exposed cushion colonies enter the rendered Grand terrain');
const grandDatum={near:(x,z)=>({d:Math.abs(grandTrack.project(x,z).lateral)})};
const eastTrees=planAlpineTreeline(grandTrack,grandTerrain.renderedGroundY,grandDatum,{}, {low:true})
 .filter(([x,,z])=>x>600&&z>65&&z<265);
assert(eastTrees.some(([x,,z])=>z<142&&x>690)&&eastTrees.some(([,,z])=>z>160));
for(const [x,y,z] of eastTrees){
 const ground=grandTerrain.renderedGroundY(x,z);
 assert(y<=ground&&ground-y<1.1,'east-face tree bases follow the actual hillside');
 assert(grandDatum.near(x,z).d>grandTrack.width+10);
}
console.log('Alpine snowmelt, distinct buried rock bands, clear driving ribbon and geometry tiers:',cases);

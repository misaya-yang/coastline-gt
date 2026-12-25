import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {planCoastalUnderstory} from '../../../assets/terrain/coast-understory/index.mjs';

const assets=new URL('../../../assets/terrain/coast-understory/',import.meta.url);
for(const family of ['turf','scrub']){
 for(let form=0;form<3;form++){
  const triangles=[];
  for(const tier of ['near','mid']){
   const bytes=gunzipSync(await readFile(new URL(`${family}-${form}-${tier}.geo.gz`,assets)));
   const geometry=decodeCoastalGeometry(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
   const shape=geometry.boundingBox.getSize(new T.Vector3());
   assert.equal(geometry.boundingBox.min.y,0,'a rooted plant has its base at ground level');
   assert(shape.x>.22&&shape.z>.15&&shape.y>.14&&shape.y<1,'thin blades and branched plants have metre-scale volume');
   triangles.push(geometry.index.count/3);
   geometry.dispose();
  }
  assert(triangles[1]<triangles[0]*.78,'mid distance uses reduced geometry');
 }
}

for(const layout of ['classic','grand']){
 const track=createTrack(T,null,{circuitId:'ginestre',layout});
 const project=(x,z)=>track.project(x,z);
 const surface=(x,z)=>track.sample(project(x,z).s).y-.22;
 const clear=(x,z,pad)=>Math.abs(project(x,z).lateral)>track.width+pad;
 const high=planCoastalUnderstory(track,surface,clear);
 const low=planCoastalUnderstory(track,surface,clear,true);
 assert(high.length>500&&low.length>=high.length*.64&&low.length<high.length);
 for(const sites of [high,low]){
  const sectors=new Map();
  for(const site of sites){
   assert(clear(site.x,site.z,2.1+site.radius));
   assert(Math.abs(surface(site.x,site.z)-site.y-.035)<1e-9);
   const sector=Math.floor(site.s/200),kinds=sectors.get(sector)??new Set();
   kinds.add(site.type);
   sectors.set(sector,kinds);
  }
  for(const sector of [1,2,3,4])assert.equal(sectors.get(sector)?.size,2,'both plant families occur along the approach');
  if(layout==='grand'){
   for(const sector of [6,7,8,9,10])assert.equal(sectors.get(sector)?.size,2,'the northern fields have continuous ground cover');
   for(const [from,to] of [[2240,2630],[2640,3040],[3560,4160],[4150,4530],[4550,5200],[5210,5650],[5710,6190],[6200,6700]]){
    for(const side of [-1,1]){
     const herbs=sites.filter(p=>p.s>=from&&p.s<=to&&Math.sign(project(p.x,p.z).lateral)===side);
     assert.equal(new Set(herbs.map(p=>p.type)).size,2,`missing an understory tier on side ${side}, ${from}–${to}`);
    }
   }
  }else assert(!sites.some(site=>site.s>=1257),'the Grand field bands do not plant along the Classic route');
 }
}
console.log('Ginestre approach undergrowth: rooted meshes, both tiers, varied patches and clearance on both layouts.');

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';
import {alderLandingFrame,alderLandingSpur,mountAlderWorkingLanding} from '../../../assets/terrain/alder-working-landing.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
const bytes=gunzipSync(await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz',import.meta.url)));
track.divideElevation=decodeDivide(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const terrain=createTerrain(T,scene,track,{quickArt:true});
const ground=terrain.renderedGroundY,previous=terrain.groundY.beforeSouthCut;
assert(ground(-93,552)-previous(-93,552)>3,'Retained bench has appreciable relief in the rendered mesh');
assert(previous(39,-502)-ground(39,-502)>4,'The south outwash pool is cut into the same terrain mesh');
const {world}=alderLandingFrame();
const lift=(u,v)=>ground(...world(u,v))-previous(...world(u,v));
assert(lift(-29,70)>4&&lift(-61,111)<-4,'A harvested swale separates the raised retention banks from the hauling bench');
assert(lift(84,205)>4.5&&lift(58,174)<-4.5,'The open upper bend has a separate erosion channel between till banks');
assert(Math.abs(lift(0,30))<.001,'Keep the sorting apron on its original grade');
for(const [start,end] of [[2080,3080],[6330,7100]]){
 for(let s=start;s<end;s+=18){
  const q=track.sample(s),c=Math.cos(q.yaw),n=Math.sin(q.yaw);
  for(const d of [-track.width-3,0,track.width+3]){
   const x=q.x+c*d,z=q.z-n*d;
   assert.equal(ground(x,z),previous(x,z),'Original road and guardrail grade is preserved');
  }
 }
}
for(const low of [false,true]){
 const group=new T.Group(),rock=new T.MeshStandardMaterial();
 const landing=mountAlderWorkingLanding(T,group,track,ground,rock,low);
 assert.equal(landing.decks.length,4);
 for(const p of landing.decks){
  assert(Math.abs(track.project(p.x,p.z).lateral)>track.width+15);
  assert(p.y-ground(p.x,p.z)>=.08-1e-5&&p.y-ground(p.x,p.z)<1.4);
 }
 const apron=group.getObjectByName('Alder Mill / compacted aggregate apron and access');
 const p=apron.geometry.attributes.position;
 assert(apron.geometry.attributes.color.itemSize===4&&apron.geometry.index.count/3<(low?1010:3450));
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i);
  assert(Math.abs(ground(x,z)+.040-p.getY(i))<.001);
 }
 for(const v of [37,60,102,145,160]){
  const [x,z]=alderLandingSpur(v);
  const closest=Math.min(...Array.from({length:p.count},(_,i)=>Math.hypot(p.getX(i)-x,p.getZ(i)-z)));
  assert(closest<(low?3.0:1.4),'The compacted haul lane reaches the upland woodland in both presets');
  assert(Math.abs(track.project(x,z).lateral)>track.width+12);
 }
 landing.dispose();rock.dispose();
 const wet=mountAlderFloodplain(T,group,track,ground,low);
 const pools=group.children.filter(mesh=>mesh.name.startsWith('Alder outwash'));
 assert(pools.length>=3,'Multiple wetland pools are visible on both presets');
 for(const pool of pools){
  const position=pool.geometry.attributes.position;
  let soaked=0;
  for(const i of pool.geometry.index.array){
   const x=position.getX(i),z=position.getZ(i);
   assert(Math.abs(track.project(x,z).lateral)>track.width+8.9);
   if(ground(x,z)<position.getY(i)+.143)soaked++;
  }
  assert(soaked>pool.geometry.index.count*.35);
 }
 wet.dispose();
 assert.equal(group.children.length,0);
}
console.log('Alder working landing, outwash and retained road grades PASS.');

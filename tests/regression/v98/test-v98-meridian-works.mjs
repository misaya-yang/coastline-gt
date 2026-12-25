import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createPortGantry} from '../../../assets/terrain/port-gantry.mjs';
import {buildMeridianMoles} from '../../../assets/terrain/port-industrial/mole.mjs';
import {installMeridianHardstand} from '../../../assets/terrain/port-industrial/hardstand.mjs';
import {installMeridianWorkingCourts} from '../../../assets/terrain/port-industrial/working-courts.mjs';
import {createMeridianWork,decodeMeridianWorks} from '../../../assets/terrain/port-industrial/works.mjs';
import {meridianWorksSites as sites,meridianWorksAt} from '../../../assets/terrain/port-industrial/works-sites.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const assets={},materials={};
for(const name of ['storage','shop']){
 const data=gunzipSync(fs.readFileSync(new URL(`../../../assets/terrain/port-industrial/works-${name}.bin.gz`,import.meta.url)));
 assets[name]=decodeMeridianWorks(T,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
 for(const {kind} of assets[name])materials[kind]??=new T.MeshBasicMaterial({name:kind});
}
const variants=[[17.8,25.26], [14.10,24.33], [22.67,21.52]];
for(const [i,site] of sites.entries()){
 assert.equal(meridianWorksAt(site.x,site.z),site);
 const [width,depth]=variants[i];
 const y=terrain.renderedGroundY(site.x,site.z),origin=[site.x,y,site.z];
 const model=createMeridianWork(T,assets[site.kind],{site,origin,width,depth},materials);
 assert.equal(model.children.length,6,'fabricated finishes remain batched');
 const bounds=new T.Box3().setFromObject(model);
 assert(bounds.min.y<y-.60&&bounds.max.y>y+8.4,'footing and raised independent roof profiles');
 for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
  const x=bounds.min.x+(bounds.max.x-bounds.min.x)*i/8;
  const z=bounds.min.z+(bounds.max.z-bounds.min.z)*j/8;
  const q=track.sample(track.project(x,z).s);
  assert(Math.hypot(q.x-x,q.z-z)>track.width+2.8);
 }
 const key=site.kind==='storage'?{position:[-11,2.12,-1.85],direction:[1,0,0]}:
  {position:[-6.83,2.1,-14.76],direction:[0,0,1]};
 const door=new T.Raycaster(model.localToWorld(new T.Vector3(...key.position)),
  new T.Vector3(...key.direction).transformDirection(model.matrixWorld),0,8);
 const first=door.intersectObject(model,true)[0];
 assert(first&&first.object.material.name==='void'&&first.distance>3.4,'a loading door exposes the deeper warehouse');
}
const after=createPortGantry(T,2,{close:true});
assert(after.userData.gantry.boxBoom);
assert.equal(createPortGantry(T,1,{close:true}).userData.gantry.boxBoom,false);
const moles=buildMeridianMoles(T,scene);
assert.equal(moles.group.children.length,2);
for(const arm of moles.group.children){
 const bounds=new T.Box3().setFromObject(arm);
 assert(bounds.max.x<-420&&bounds.min.y<-.55&&bounds.max.y>7.8,'sea walls are submerged under the working navigation lights');
}
const hardstand=installMeridianHardstand(T,scene,track,terrain.renderedGroundY,{wet:true});
assert.equal(hardstand.fields.length,4);
for(const {group} of hardstand.fields){
 const {minGap,grates}=group.userData.meridianCourt;
 assert(minGap>track.width+3.19&&grates.length);
 const slab=group.children.find(e=>e.name.endsWith(' contained slab repair'));
 assert(slab.receiveShadow&&slab.geometry.attributes.color.itemSize===4);
 const {position}=slab.geometry.attributes,point=new T.Vector3();
 for(let i=0;i<position.count;i+=7){
  point.fromBufferAttribute(position,i).add(group.position);
  assert(Math.abs(point.y-terrain.renderedGroundY(point.x,point.z)-.038)<.00001);
 }
}
const courts=installMeridianWorkingCourts(T,scene,track,terrain.renderedGroundY,{wet:true});
assert.equal(courts.courts.length,4);
for(const {group,site} of courts.courts){
 scene.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(group);
 const ground=terrain.renderedGroundY(site.x,site.z);
 assert(bounds.min.y<ground&&bounds.max.y>ground+1.70);
 assert(group.userData.meridianWorkingCourt.margin>8.9);
 assert(group.children.some(m=>m.castShadow));
 const q=new T.Vector3();
 for(const m of group.children){
  const p=m.geometry.attributes.position;
  for(let i=0;i<p.count;i+=5){
   q.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
   const near=track.sample(track.project(q.x,q.z).s);
   assert(Math.hypot(q.x-near.x,q.z-near.z)>track.width+9);
  }
 }
}
assert(terrain.group.getObjectByName('Meridian / transfer tower upper setbacks'));
assert(terrain.group.getObjectByName('Meridian / transfer tower tall glazed bays'));
console.log('Meridian works: physical loading depth, stepped towers, working gantry, berth approaches and grounded cargo courts');

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {installPortOperations,PORT_WORKING_SITES} from '../../../assets/terrain/port-industrial.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const options={track,groundY:terrain.renderedGroundY,loadTextures:false};
const kit=installPortOperations(T,scene,options);
await kit.ready;
assert.equal(kit.stats.installed.length,4);
assert.deepEqual(kit.stats.skipped,[]);
assert(kit.stats.installed.every(site=>site.distance>track.width+2.7));

const stacker=kit.stats.installed.find(site=>site.kind==='stacker');
assert.equal(stacker.y,1.435,'the reach stacker uses the separate quay deck datum');
const contact=kit.group.children[0].children[0].userData.contactPatches;
assert.equal(contact.length,4);
assert.equal(contact[0][2]-contact[2][2],6.5,'unscaled machine wheelbase');
assert(Math.abs(stacker.bounds[0][1])<1e-4,'lowest tyres touch local ground');
assert(stacker.bounds[1][0]-stacker.bounds[0][0]>6,'the transverse spreader keeps 20 ft scale');

for(const index of [1,2]){
  const node=kit.group.children[index],site=PORT_WORKING_SITES[index];
  for(const [x,,z] of node.children[0].userData.contactPatches){
    const cos=Math.cos(site.yaw),sin=Math.sin(site.yaw);
    const u=site.x+cos*x+sin*z,v=site.z-sin*x+cos*z;
    assert(Math.abs(terrain.renderedGroundY(u,v)-node.position.y)<.055,'grounded ramp, booth and dock footings');
  }
}

for(const entry of kit.stats.installed){
  assert(entry.near.triangles>1.6*entry.far.triangles,'near geometry is visibly more detailed');
  assert(entry.far.draws<=7&&entry.near.draws<=7,'irregular parts are merged by finish');
}
assert(kit.stats.installed.reduce((n,e)=>n+e.far.triangles,0)<5750);
assert(kit.stats.installed.reduce((n,e)=>n+e.near.triangles,0)<16000);
assert.deepEqual(kit.stats.apronMarks,{patches:24,draws:1,triangles:2160});
kit.group.traverse(o=>{
  if(!o.isMesh)return;
  const {position,normal,color,uv}=o.geometry.attributes;
  if(o.userData.patches){assert.equal(color.itemSize,4);assert.equal(o.material.depthWrite,false);return;}
  assert(position.count%3===0&&position.count===normal.count&&position.count===color.count&&position.count===uv.count);
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
});

// Derived from the photographed chase, bend approach and hood camera positions.
// The checks only establish projection into the intended lenses, not visual quality.
const viewTests=[
  {id:'stacker',camera:[-254.278,5.491,-151.114],look:[-254.40,3.48,-135.15],fov:52.1,height:2.7,side:1},
  {id:'brickService',camera:[-254.278,5.491,-151.114],look:[-254.40,3.48,-135.15],fov:52.1,height:1.7,side:-1},
  {id:'scale',camera:[72.905,4.769,-192.812],look:[68.17,3.98,-206.99],fov:56.2,height:1.55,side:-1},
  {id:'coldStore',camera:[66.99,4.08,-266.54],look:[58.68,4.59,-285.68],fov:51,height:2.05,side:1},
];
for(const q of viewTests){
  const site=kit.stats.installed.find(s=>s.kind===q.id);
  const cam=new T.PerspectiveCamera(q.fov,16/9,.12,3100);
  cam.position.fromArray(q.camera);cam.lookAt(...q.look);cam.updateMatrixWorld(true);
  const pos=new T.Vector3(site.x,site.y+q.height,site.z).project(cam);
  assert(q.side*pos.x>.05&&q.side*pos.x<.80&&Math.abs(pos.y)<.75&&pos.z>0&&pos.z<1,q.id);
}

const start=kit.group.children[0];
const camera={position:new T.Vector3(stacker.x,stacker.y+2,stacker.z)};
kit.update(camera);
assert(start.visible&&start.children[1].visible&&!start.children[0].visible);
camera.position.z+=99;kit.update(camera);
assert(start.visible&&!start.children[1].visible&&start.children[0].visible);
camera.position.z+=900;kit.update(camera);assert(!start.visible);

const lite=installPortOperations(T,new T.Group(),{...options,low:true,loadTextures:true});
await lite.ready;
assert(lite.group.children.filter(child=>child.isGroup).every(child=>child.children.length===1));
assert.equal(lite.stats.textureCount,0);
const noQuay=installPortOperations(T,new T.Group(),{...options,quayReady:false});
assert(noQuay.stats.skipped.some(site=>site.kind==='stacker'&&site.reason==='pier unavailable'));
const road=track.sample(410);
const collided=installPortOperations(T,new T.Group(),{...options,sites:[{kind:'scale',x:road.x,z:road.z}]});
assert(collided.stats.skipped.some(site=>site.reason==='route clearance'));

const receipts=new URL('../../../assets/terrain/port-industrial/stacker-scan.source.json',import.meta.url);
const provenance=JSON.parse(await readFile(receipts,'utf8'));
assert.equal(provenance.license,'CC0-1.0');
for(const [file,{sha256,bytes}] of Object.entries(provenance.derivatives)){
  const data=await readFile(new URL(file,receipts));
  assert.equal(data.length,bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'),sha256);
}
console.log('Meridian industry: working scale, ground contact, old-lens coverage, quay fallback, LOD and scan hashes');

// The gallery spans the carriageway, but the hopper and trestle stay on
// the pier. Check the underside against the full width and actual camber.
const {grainGallery}=await import('../../../assets/terrain/port-industrial/grain-gallery.mjs');
const mats=Object.fromEntries(['paint','metal','glass','sheet','concrete'].map(k=>[k,new T.MeshStandardMaterial()]));
const elevator=terrain.landmarks['v93-Grain transshipment elevator'];
const detailed=grainGallery(T,mats,track,elevator),compact=grainGallery(T,mats,track,elevator,{low:true});
assert(detailed&&compact);
assert.equal(grainGallery(T,mats,track,null),null);
const count=g=>g.children.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0);
assert(count(detailed)>count(compact));
for(const bridge of [detailed,compact]){
 const {west,east,centre,bottom}=bridge.userData.belt;
 assert.equal(bottom,1.435);
 assert(bridge.children.length<=5);
 assert(Math.abs(east-elevator.x+9.6)<.27);
 bridge.updateMatrixWorld(true);
 const feet=new T.Box3().setFromObject(bridge);
 assert(Math.abs(feet.min.y-bottom)<.04);
 const ray=new T.Raycaster(),up=new T.Vector3(0,1,0);
 for(let across=-track.width;across<=track.width;across+=.25){
  const p=track.sample(elevator.s);
  const road=new T.Vector3(p.x+across,track.surfaceY(elevator.s,across),centre);
  ray.set(road,up);
  const hits=ray.intersectObject(bridge,true);
  assert(hits.length&&hits[0].distance>9&&hits[0].distance<19);
  assert(road.x>west+12&&road.x<east-19);
 }
}

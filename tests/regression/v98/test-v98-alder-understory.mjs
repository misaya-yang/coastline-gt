import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {alderLandscapeSites} from '../../../assets/terrain/alder-landscape.mjs';
import {alderFloorSites} from '../../../assets/terrain/alder-floor.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {planAlderUnderstory} from '../../../assets/terrain/woodland-v98/alder-understory.mjs';

for(const layout of ['classic','grand']){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout,quickArt:true});
 const terrain=createTerrain(T,scene,track,{quickArt:true}),surface=terrain.renderedGroundY;
 await terrain.scansReady;
 const datum={near(x,z){const {s,lateral}=track.project(x,z);return {s,d:Math.abs(lateral)};}};
 const {conifers,riparian,ridge}=alderLandscapeSites({track,groundY:surface,datum,landmarks:terrain.landmarks});
 const stems=[...conifers,...riparian,...ridge];
 const floor=alderFloorSites(track,surface,datum,terrain.landmarks,stems,[]);
 const normal=planAlderUnderstory(track,surface,datum,terrain.landmarks,stems,floor);
 const low=planAlderUnderstory(track,surface,datum,terrain.landmarks,stems,floor,true);
 assert.deepEqual(new Set(normal.shrubs.map(row=>row.kind)),new Set(['shade','draw','sun']));
 assert.deepEqual(new Set(normal.shrubs.map(row=>row.variant)),new Set([0,1]));
 assert(normal.shrubs.some(row=>row.height<.59)&&normal.shrubs.some(row=>row.height>1.36), 'separate mature and juvenile stature');
 assert(low.shrubs.length<normal.shrubs.length&&low.fern.length<normal.fern.length&&low.grass.length===0);
 assert(normal.fern.length>12&&normal.grass.length>12);
 for(const plan of [normal,low])for(const rows of Object.values(plan))for(const row of rows){
  const {x,y,z}=row,extent=row.height*(row.variant===1?1.02:.58)||row.scale*.8;
  assert(datum.near(x,z).d>=track.width+4.1+extent,'canopy stays clear of the travelled surface and shoulder');
  assert(y<=surface(x,z)&&surface(x,z)-y<.09,'root stays on the terrain that is drawn');
  if(layout==='grand')assert(row.s<4250||row.s>4555,'leave the steel crossing and its approaches open');
 }
}

const files=new URL('../../../assets/terrain/woodland-v98/',import.meta.url);
let transfer=(await readFile(new URL('salal-color.webp',files))).length;
for(const variant of ['a','c']){
 const meshes=[];
 for(const tier of ['near','mid']){
  const data=await readFile(new URL(`salal-${variant}-${tier}.geo.gz`,files));
  transfer+=data.length;
  const raw=gunzipSync(data);
  const mesh=decodeCoastalGeometry(T,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  const size=mesh.boundingBox.getSize(new T.Vector3());
  assert.equal(mesh.boundingBox.min.y,0);
  assert(size.y>.88&&size.y<1.43&&size.x>.9&&size.z>.88,'original metre-scale branching is three-dimensional');
  meshes.push(mesh);
 }
 assert(meshes[1].index.count<=meshes[0].index.count*.51,'middle-distance geometry halves the number of triangles');
}
assert(transfer<285*1024,'total optional shrub transfer budget');
console.log('Alder understory habitats, route clearance, ground contact, and two shrub LODs PASS.');

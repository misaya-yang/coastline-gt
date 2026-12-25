import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {filtriSettlement,seatFiltriBenches} from '../../../assets/terrain/ginestre-filtri-plan.mjs';

const route=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
const [start,end]=filtriSettlement.reach;
assert.ok(end-start>=1400);
assert.equal(seatFiltriBenches(753,334,114,route.width+8,route.width),114,'retain the road and shoulder datum');
assert.equal(seatFiltriBenches(242,395,42,80,route.width),42,'leave Vallone outside the profile');
assert.ok(seatFiltriBenches(753,334,114,52,route.width)<109,'grade the built terraces as one slope');

for(const low of [false,true]){
 const file=new URL(`../../../assets/terrain/ginestre-tour-inland${low?'-low':''}.bin.gz`,import.meta.url);
 const bytes=Uint8Array.from(gunzipSync(readFileSync(file)));
 const site=decodeGinestreTour(T,bytes.buffer).children.filter(mesh=>mesh.userData.ginestreTourSite==='canale');
 const roofCells=site.filter(mesh=>mesh.name.endsWith('scanned roof pans'));
 assert.equal(roofCells.length,4,'the roof meshes are partitioned along the valley');
 assert.ok(site.some(mesh=>mesh.name.endsWith('limewash PBR')));
 for(const roof of roofCells){
  let near=0,mid=0;
  const vertices=roof.geometry.getAttribute('position');
  for(let n=0;n<vertices.count;n+=7){
   const {lateral}=route.project(vertices.getX(n),vertices.getZ(n));
   const offset=Math.abs(lateral)-route.width;
   near+=Number(offset>=5&&offset<40);
   mid+=Number(offset>=40&&offset<150);
  }
  assert.ok(near>20&&mid>16,'each built cluster has near roofs and a second depth of buildings');
 }
}
console.log('PASS Ginestre Filtri four village cells, roadside and hillside roof bands, and continuous grading');

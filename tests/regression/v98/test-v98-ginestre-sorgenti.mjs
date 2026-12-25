import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {seatSorgentiFields,sorgentiFarms} from '../../../assets/terrain/ginestre-sorgenti-plan.mjs';

const road=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
const [start,end]=sorgentiFarms.reach;
assert.ok(end-start>=900,'include the full sequence of Sorgenti farms');
assert.equal(seatSorgentiFields(693,-153,74,road.width+9,road.width),74,
 'new field grading begins beyond the shoulder reserve');
assert.equal(seatSorgentiFields(751,329,98,45,road.width),98,
 'the Sorgenti benches leave the Filtri village and aqueduct slopes outside their bounds');
assert.ok(seatSorgentiFields(643,-404,70,60,road.width)<68,
 'the working basin links the backslope farm to the lower bench');

for(const low of [false,true]){
 const path=new URL(`../../../assets/terrain/ginestre-tour-inland${low?'-low':''}.bin.gz`,import.meta.url);
 const buffer=Uint8Array.from(gunzipSync(readFileSync(path))).buffer;
 const group=decodeGinestreTour(T,buffer);
 const crops=group.children.filter(mesh=>mesh.userData.ginestreTourSite==='sorgenti');
 const roofs=crops.filter(mesh=>mesh.name.endsWith('scanned roof pans'));
 assert.equal(roofs.length,2,'two separately culled baked farm clusters use the scanned tile material');
 for(const roof of roofs){
  const positions=roof.geometry.getAttribute('position');
  let near=0,mid=0;
  for(let i=0;i<positions.count;i+=7){
   const position=road.project(positions.getX(i),positions.getZ(i));
   assert.ok(position.s>start&&position.s<end+20,'the new houses follow the selected basin road');
   const verge=Math.abs(position.lateral)-road.width;
   near+=Number(verge>=12&&verge<40);
   mid+=Number(verge>=40&&verge<100);
  }
  assert.ok(near>=20&&mid>=20,'the farm clusters occupy both roadside and backslope depth bands');
 }
}
console.log('PASS Sorgenti basin grade, two physical roof clusters and graded-road clearance');

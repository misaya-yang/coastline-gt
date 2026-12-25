import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {inPietraGrove,pietraSettlement,shapePietraBanks} from '../../../assets/terrain/ginestre-pietra-plan.mjs';

const [start,end]=pietraSettlement.reach;
assert.ok(end-start>=440);
assert.ok(inPietraGrove(471,305)&&!inPietraGrove(690,362),'replace old stand interiors without closing the arcade');
assert.equal(shapePietraBanks(527,410,53,15,6.2),53,'keep the graded shoulder stable');
assert.ok(shapePietraBanks(527,410,53,60,6.2)>56,'shape a bank with actual relief');
const track=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
for(const low of [false,true]){
 const file=new URL(`../../../assets/terrain/ginestre-tour-cala${low?'-low':''}.bin.gz`,import.meta.url);
 const data=Uint8Array.from(gunzipSync(readFileSync(file)));
 const scene=new T.Scene();const terrain=createTerrain(T,scene,track,{coastArt,low,quickArt:true});
 const group=decodeGinestreTour(T,data.buffer);
 const land=group.children.filter(m=>m.userData.ginestreTourSite==='pietra'&&m.name.endsWith('bedrock'));
 assert.equal(land.length,2,'rock faces are culled with the two adjoining slope cells');
 let exposed=0,seated=0;
 for(const mesh of land){
  const vertex=mesh.geometry.getAttribute('position');
  for(let i=0;i<vertex.count;i+=5){
   const x=vertex.getX(i),z=vertex.getZ(i),rise=vertex.getY(i)-terrain.renderedGroundY(x,z);
   assert.ok(Math.abs(track.project(x,z).lateral)>track.width+7,'all slate faces clear the maintainable verge');
   if(rise>1.2)exposed++;
   if(rise<-.1)seated++;
  }
 }
 assert.ok(exposed>80&&seated>40,'the slate bands have exposed faces and buried ground contacts');
}
console.log('PASS Lastre rock relief, grounded bedding and protected road and arcade');

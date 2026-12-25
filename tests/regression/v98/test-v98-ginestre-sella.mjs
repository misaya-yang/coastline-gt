import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {inSellaWood,sellaReach,sellaSoilCover,shapeSellaShoulders} from '../../../assets/terrain/ginestre-sella-plan.mjs';

const [start,end]=sellaReach.reach;
assert.ok(end-start>=370);
assert.equal(shapeSellaShoulders(249,696,75,17,6.2),75,'the road shoulder keeps the existing datum');
assert.ok(shapeSellaShoulders(249,696,75,55,6.2)>77,'the approach orchard has a physical land shoulder');
assert.ok(sellaSoilCover(244,689)>.5&&sellaSoilCover(82,645)>.44&&sellaSoilCover(405,850)===0);
assert.ok(inSellaWood(226,693)&&inSellaWood(75,675)&&!inSellaWood(395,849));
const track=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
const trees=[];
for(const low of [false,true]){
 const file=new URL(`../../../assets/terrain/ginestre-tour-cala${low?'-low':''}.bin.gz`,import.meta.url);
 const data=Uint8Array.from(gunzipSync(readFileSync(file)));
 const scene=decodeGinestreTour(T,data.buffer);
 const meshes=scene.children.filter(mesh=>mesh.userData.ginestreTourSite==='sella');
 const rock=meshes.filter(mesh=>mesh.name.endsWith('bedrock'));
 assert.ok(rock.length>=3,'rocky ground continues through the three landscape cells');
 assert.ok(rock.some(mesh=>mesh.geometry.boundingBox.max.x>250));
 assert.ok(rock.some(mesh=>mesh.geometry.boundingBox.min.x<1));
 for(const mesh of meshes.filter(mesh=>!mesh.isInstancedMesh)){
  const positions=mesh.geometry.getAttribute('position');
  for(let n=0;n<positions.count;n+=11){
   const p=track.project(positions.getX(n),positions.getZ(n));
   assert.ok(Math.abs(p.lateral)>track.width+5.5,'outcrops and terrace feet clear the road');
  }
 }
 trees.push(meshes.filter(mesh=>mesh.isInstancedMesh).reduce((count,mesh)=>count+mesh.count,0));
}
assert.ok(trees[0]>trees[1]&&trees[1]>275,'high and low mesh data retain connected orchards and planted banks');
console.log('PASS Sella orchard landforms, staged crop and woodland distribution, both LODs and safe road verge');

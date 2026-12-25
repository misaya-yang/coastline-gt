import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {forestRoadsideSites} from '../../../assets/terrain/woodland-v98/forest-roadside.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
const {renderedGroundY:ground}=createTerrain(T,scene,track);
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
const high=forestRoadsideSites(track,ground,datum,false);
const low=forestRoadsideSites(track,ground,datum,true);

assert.equal(high.length,2,'two separated roadside drainage zones');
assert.deepEqual(high.map(zone=>zone.soil.map(s=>s.station)),low.map(zone=>zone.soil.map(s=>s.station)));
for(const zone of high){
 const objects=[...zone.wood.flat(),...zone.stone.flat()];
 assert(zone.soil.length>=2&&zone.wood.flat().length>=6&&zone.stone.flat().length>=15);
 assert(low[zone.zone].wood.flat().length<zone.wood.flat().length,'low tier trims smaller fragments');
 for(const p of objects){
  const road=track.project(p.x,p.z);
  assert(track.hasRail(road.s,road.lateral),'debris remains behind protected survey sections');
  assert(Math.abs(road.lateral)>track.width+4.3+.69*p.scale,'debris stays out of the road shoulder');
  assert(Math.abs(p.y-ground(p.x,p.z))<1e-8,'every scan is placed on the rendered grade');
 }
}
for(const variant of ['a','b','c']){
 for(const [tier,budget] of [['high',720],['low',220]]){
  const file=new URL(`../../../assets/terrain/woodland-v98/drainwood-${variant}-${tier}.geo`,import.meta.url);
  const blob=readFileSync(file);
  const packed=decodeCoastalGeometry(T,blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength));
  assert(packed.index.count/3>budget-3&&packed.index.count/3<=budget);
  assert(Math.abs(packed.boundingBox.min.y)<.015,'the scan retains its photographed lower contact');
  assert(packed.boundingBox.max.z-packed.boundingBox.min.z<1.4,'native metre scale');
 }
}
assert.deepEqual(forestRoadsideSites({...track,layout:'classic'},ground,datum,false),[]);
assert.deepEqual(forestRoadsideSites({...track,circuitId:'akina'},ground,datum,false),[]);
console.log('Forest Grand roadside materials use separate metre-scale scan tiers and keep the driving surface clear.');

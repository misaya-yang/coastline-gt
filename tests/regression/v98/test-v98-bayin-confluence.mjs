import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinFloodWater} from '../../../assets/terrain/bayin-reach.mjs';

const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const dem=gunzipSync(readFileSync(new URL('../../../assets/terrain/bayin/tianshan-field.bin.gz',import.meta.url)));
const survey=decodeBayinField(dem.buffer.slice(dem.byteOffset,dem.byteOffset+dem.byteLength));
const land=bayinAlluvium(track,survey);
const river=bayinRiverFrame(track);
const at=(x,z)=>land(x,z,survey(x,z).y,Math.abs(track.project(x,z).lateral));

// Check that both flanks of the bridge cut out of the measured ground and
// that the loop above the eastern pasture has two submerged divisions.
const channels=[[-99,578],[82,711],[216,607],[1032,590],[987,491],[998,412]];
for(const low of [false,true]){
 const ribbons=bayinFloodWater(low).flat();
 const outlet=(x,z)=>ribbons.find(row=>Math.hypot(x-row.x,z-row.z)<.2);
 for(const [x,z] of channels){
  const bank=outlet(x,z);
  const soil=at(x,z);
  assert(bank&&bank.flow>.9,'Each old channel retains its planform at both water LODs');
  assert(survey(x,z).y+soil.delta<bank.y-.6&&soil.meadowMud>.6,
   'The projected water follows a real wet cut');
 }
 for(const [x,z] of [[89,663],[986,471],[976,404]]){
  const bank=outlet(x,z), soil=at(x,z);
  assert(bank&&survey(x,z).y+soil.delta>bank.y+.25&&soil.meadowSilt>.3,
   'A muddy point bar projects above its associated channel stage');
 }
}
for(const [x,z,minimum] of [[-42,657,7],[100,768,9],[253,614,7],[1007,585,3],[958,725,8]]){
 const soil=at(x,z);
 assert(soil.delta>minimum&&soil.meadowCover>.35,'Dry terrace or intervening bar rises above the wet bed');
}

for(const s of [930,1082,1180,1338,1412,1530,2210,2350,2460,2580,2640]){
 const p=track.sample(s);
 for(const offset of [-track.width,0,track.width]){
  const x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
  assert.equal(at(x,z).delta,0,'Floodplain work preserves the full driving deck');
 }
}
for(const u of [-20,0,20]){
 const [x,z]=river.world(u);
 assert.equal(at(x,z).delta,0,'The active Kaidu and bridge keep their existing bed');
}
console.log('Bayanbulak cut terraces, split flood channels, pasture berms and bridge clearance pass.');

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {alpineReturnCut} from '../../../assets/terrain/alpine-return-cut.mjs';
import {decodeAlpineCirques} from '../../../assets/terrain/alpine-cirques/loader.mjs';

const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const classic=createTrack(T,null,{circuitId:'alpine',layout:'classic'});
let cut=0,ridge=0,basins=new Set();
for(let x=-136;x<=254;x+=4)for(let z=-784;z<=-635;z+=4){
  const road=track.project(x,z),shortRoad=classic.project(x,z);
  const clearance=Math.hypot(road.x-x,road.z-z),shortClearance=Math.hypot(shortRoad.x-x,shortRoad.z-z);
  const delta=alpineReturnCut(x,z,27,clearance);
  assert.equal(alpineReturnCut(x,z,27,shortClearance),0,'The return incision lies outside Classic terrain');
  if(clearance<=32)assert.equal(delta,0,'The original Grand road and its shoulder retain their section');
  if(delta<-4){cut++;basins.add(Math.floor(x/48));}
  if(delta>4)ridge++;
}
assert(cut>150&&ridge>160&&basins.size>=5,'The return requires several deep gullies separated by tall beds');
assert.equal(alpineReturnCut(58,-520,18,92),0,'The wooded lower valley is outside the east scarp incision');

for(const quality of ['high','low']){
  const url=new URL(`../../../assets/terrain/alpine-cirques/cirques-${quality}.geo.gz`,import.meta.url);
  const tiles=decodeAlpineCirques(T,Uint8Array.from(gunzipSync(readFileSync(url))).buffer,()=>0);
  const facies=new Set();
  let exposure=0,lowScree=0;
  for(const {attributes:{position,alpineBedwork,alpineSediment}} of tiles)for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    if(z>=-635||alpineBedwork.getZ(i)<.23)continue;
    const road=track.project(x,z);
    assert(Math.hypot(road.x-x,road.z-z)>30);
    facies.add(Math.floor(x/48));
    if(alpineSediment.getX(i)>.58)exposure++;
    if(alpineSediment.getZ(i)>.64)lowScree++;
  }
  assert(facies.size>=6&&exposure>96&&lowScree>42,'Both meshes preserve separate bedrock and debris faces');
}
console.log('Alpine return: regraded scarp, road clearance and two separately resolved deposits');

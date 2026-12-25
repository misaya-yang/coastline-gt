import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeAlpineCirques,alpineCirqueSurface} from '../../../assets/terrain/alpine-cirques/loader.mjs';

const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const ground=()=>9;
for(const [quality,step] of [['high',4],['low',8]]){
  const file=new URL(`../../../assets/terrain/alpine-cirques/cirques-${quality}.geo.gz`,import.meta.url);
  const tiles=decodeAlpineCirques(T,Uint8Array.from(gunzipSync(readFileSync(file))).buffer,ground);
  const surface=alpineCirqueSurface(tiles,ground,step);
  const stone=new Set(),terraces=new Set(),moisture=new Set();
  let maxLift=0;
  for(const tile of tiles){
    const {position,alpineBedwork,alpineSediment,alpineMantleDepth}=tile.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i);
      if(x>=-63||z<=-638||z>=-58||alpineBedwork.getZ(i)<.24)continue;
      const road=track.project(x,z),lift=alpineMantleDepth.getX(i);
      assert(Math.hypot(road.x-x,road.z-z)>25,'The taper preserves the Grand road and its verge');
      if(lift>2)assert(Math.abs(surface(x,z)-position.getY(i))<.002);
      const key=Math.floor(x/65)+':'+Math.floor(z/65);
      if(z>-247&&x>-315&&alpineSediment.getX(i)>.55&&lift>4.2)stone.add(key);
      if(x<-316&&alpineSediment.getZ(i)>.44&&lift>5.9)terraces.add(key);
      if(alpineSediment.getW(i)>.56&&lift>.8)moisture.add(key);
      maxLift=Math.max(maxLift,lift);
    }
  }
  assert(stone.size>=3&&terraces.size>=21&&moisture.size>=26&&maxLift>20,
    'Driving past the last road turns reveals separate bed, hills and channel sediments in both tiers');
}
console.log('Alpine terminal valley: shaded rock beds, terraced washes and road clearance in both geometry tiers');

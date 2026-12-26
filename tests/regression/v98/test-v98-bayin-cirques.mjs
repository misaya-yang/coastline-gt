// Exercise the real loader on both playable alignments. Geometry, source
// data, materials and bounds are real. Only image decoding is stubbed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeWatershed} from '../../../assets/terrain/bayin-outer-range.mjs';

const asset=file=>new URL('../../../assets/terrain/bayin/'+file,import.meta.url);
const seen=[];
const library={...T,TextureLoader:class{
 load(url,onLoad){
  seen.push(String(url).split('/').pop());
  const image=new T.Texture();
  onLoad?.(image);
  return image;
 }
 async loadAsync(url){return this.load(url);}
}};
const nativeFetch=globalThis.fetch;
globalThis.Image=class{};
globalThis.document={createElementNS(){}};
globalThis.location={protocol:'http:'};
globalThis.fetch=async url=>{
 const path=new URL(url);
 assert.equal(path.protocol,'file:');
 return new Response(readFileSync(path));
};
try{
 for(const [layout,low] of [['classic',false],['grand',true]]){
  seen.length=0;
  const track=createTrack(library,null,{circuitId:'bayin',layout,quickArt:true});
  const world=createTerrain(library,new T.Scene(),track,{low});
  await world.scansReady;
  const range=world.group.getObjectByName('Bayanbulak / outer watershed');
  assert(range,'Both Bayanbulak alignments must actually mount the distant divides');
  if(layout==='grand'){
   // The old overlapping edits turned this low fan into a row of 45 m
   // domes on the far bank. Keep the toe and the remnant bank above it.
   let highest=-Infinity,lowest=Infinity;
   for(let x=1020;x<1120;x+=10)for(let z=400;z<=670;z+=7){
    const y=world.renderedGroundY(x,z);
    highest=Math.max(highest,y);
    lowest=Math.min(lowest,y);
   }
   assert(highest>30&&highest<37&&highest-lowest>9,
    'The eastern fan needs a rolling bank below the first foothill crest');
  }
  const {material,geometry}=range.children[0];
  assert.equal(seen.includes('outer-slope.webp'),!low);
  if(!low)assert.equal(material.map.wrapS,T.RepeatWrapping);
  const {position,normal,highDivide,uv}=geometry.attributes;
  const raw=gunzipSync(readFileSync(asset('outer-range.bin.gz')));
  const {n,rows}=decodeWatershed(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  const pitch=low?2:1,stride=n/pitch+1;
  assert.equal(position.count,stride*(rows/pitch+1));
  const reach=layout==='grand'?3650:3100;
  let snow=0,rock=0;
  for(let k=0;k<position.count;k+=stride){
   const b=k+stride-1;
   for(const field of [position,normal,highDivide]){
    for(let c=0;c<3;c++)assert.equal(field.getComponent(k,c),field.getComponent(b,c),'Seam split on a bearing');
   }
   assert(Math.abs(uv.getX(b)-uv.getX(k)-1)<1e-6,'UV crosses at the same sample on adjacent sides of the seam');
  }
  let radius=0;
  for(let s=0;s<track.length;s+=5){
   const p=track.sample(s);
   radius=Math.max(radius,Math.hypot(p.x,p.z));
  }
  for(let k=0;k<position.count;k++){
   assert(radius+Math.hypot(position.getX(k),position.getY(k),position.getZ(k))+12<reach,
    'The far plane clips the outer divides when returning across the basin');
   if(highDivide.getX(k)<.53)continue;
   if(highDivide.getY(k)>.77)snow++;
   if(highDivide.getY(k)<.24)rock++;
  }
  assert(snow>80&&rock>80,'The same summit belt needs both holding snow and exposed headwalls');
 }
}finally{
 globalThis.fetch=nativeFetch;
 delete globalThis.Image;
 delete globalThis.document;
 delete globalThis.location;
}
console.log('Both Bayanbulak layouts share the complete, seam-free Tian Shan divides with distinct snow and rock.');

import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {bayinTerraceCandidates,bayinTerraceDrifts,bayinTerraceProfile} from '../../../assets/terrain/bayin-terraces.mjs';

const sites=[
 [[-410,81],[-454,125]],
 [[189,143],[211,153]],
 [[727,-225],[767,-213]],
];
for(const [bottom,crest] of sites){
 const groove=bayinTerraceProfile(...bottom,1,{});
 const bar=bayinTerraceProfile(...crest,1,{});
 assert(groove.delta<-1.25&&groove.seep>.16,'A runoff groove holds water on its physically lowered bed');
 assert(bar.delta>.7&&Math.max(bar.sod,bar.gravel)>.10,'The raised fan has an independent rooted or stony surface');
 assert.deepEqual(bayinTerraceProfile(...bottom,0,{}),{delta:0,seep:0,wetLoam:0,sod:0,gravel:0,cut:0});
}
const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const river=bayinRiverFrame(track);
const alluvium=bayinAlluvium(track,(x,z,out)=>Object.assign(out,{y:29,hollow:.32}));
for(const station of [285,295,311,3465,3481,4740,4756,1338,5612]){
 const p=track.sample(station);
 for(const d of [-13,-8,0,8,13]){
  const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  const value=alluvium(x,z,p.y,Math.abs(d));
  assert.equal(value.delta,0);
  assert.equal(value.terraceSod,0);
  assert.equal(value.terraceSeep,0);
 }
}
for(const point of [[673,-827],[714,-1040],[561,-736],...[-320,-110,0,160,350].map(u=>river.world(u,11))]){
 assert.equal(bayinTerraceProfile(...point,1,{}).delta,0,'Protected Kaidu and east-basin sections are outside the new landforms');
}
const high=bayinTerraceCandidates(false),low=bayinTerraceCandidates(true);
for(const [index] of sites.entries()){
 const rows=high.filter(site=>site.site===index);
 const light=low.filter(site=>site.site===index);
 assert(rows.length>100&&light.length>55&&light.length<rows.length);
 assert(rows.some(row=>row.profile.sod>.19)&&rows.some(row=>row.profile.seep>.20));
}
const dense=bayinTerraceDrifts(false),sparse=bayinTerraceDrifts(true);
assert(dense.some(row=>row.fringe<.32)&&dense.some(row=>row.fringe>.88));
assert(sparse.length>dense.length*.4&&sparse.length<dense.length*.7);
console.log('Bayanbulak terrace incision, deposition, grouped turf and protected routes pass.');

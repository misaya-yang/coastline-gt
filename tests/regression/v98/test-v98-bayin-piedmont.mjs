import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinAlluvium,bayinPools,bayinPoolSpan} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinOutcropPlan} from '../../../assets/terrain/bayin-outcrops.mjs';
import {bayinPoolSward} from '../../../assets/terrain/bayin-steppe.mjs';
import {bayinPiedmontStones} from '../../../assets/terrain/bayin-verge.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';

function terrainAsset(path){
 const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/'+path,import.meta.url)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
}

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'bayin',quickArt:true});
const terrain=createTerrain(T,scene,track);
const ground=terrain.renderedGroundY;
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
const field=decodeBayinField(terrainAsset('bayin/tianshan-field.bin.gz'));
field.measuredDrainage=true;
field.alluvium=bayinAlluvium(track,field);
const protectedRoad=[];
for(let s=0;s<track.length;s+=13){
 const p=track.sample(s);
 for(const offset of [-12,0,12]){
  const x=p.x+offset*Math.cos(p.yaw),z=p.z-offset*Math.sin(p.yaw);
  protectedRoad.push([x,z,ground(x,z),s,offset]);
 }
}
terrain.groundY.setSurvey(field);
for(const [x,z,h,s,offset] of protectedRoad)assert.equal(ground(x,z),h,`ground at ${s} m (offset ${offset}, x=${x}, z=${z})`);
const profile=(x,z)=>field.alluvium(x,z,ground(x,z),datum.near(x,z).d);
const chute=profile(260,240),terrace=profile(239,264),ridge=profile(290,262);
assert(chute.footslopeHeight< -5 && chute.footslopeSeep>.50);
assert(terrace.footslopeHeight>4 && terrace.footslopeDebris>.80);
assert(ridge.footslopeFace>.80 && ridge.footslopeFace<=1,
 'the dressed rock face must fit its normalized vertex channel');
assert(ground(239,264)>ground(260,240)+1.5,
 'the gravel lobe stands above the actual neighboring cut despite its lower starting grade');
assert(profile(-586,498).footslopeHeight< -6 &&
 profile(-271,-502).footslopeDebris>.84,'landforms work from both directions of travel');

const pools=bayinPools.filter(pool=>pool.braid);
const low=bayinPoolSward(track,datum,ground,{low:true});
const high=bayinPoolSward(track,datum,ground);
assert(high.length>low.length);
for(const pool of pools){
 assert(ground(pool.x,pool.z)<pool.y-.45);
 const plants=high.filter(p=>bayinPoolSpan(pool,p.x,p.z)<1.19);
 assert(plants.length>10,'each visible new basin has a fringe of wetland plants');
 for(const {x,y,z} of plants){
  assert(datum.near(x,z).d>=track.width+24);
  assert.equal(y,ground(x,z)-.035);
  assert(ground(x,z)>pool.y);
 }
}

const scan=decodeOutcrop(T,terrainAsset('alpine-outcrops/mountainside-far.geo.gz'));
const shelves=bayinOutcropPlan(T,track,datum,ground,scan).filter(p=>p.fan);
assert(shelves.some(p=>p.z>160) && shelves.some(p=>p.z< -450),
 'separate front and return areas use fractured rock seated into the modeled slope');
for(const shelf of shelves){
 assert(shelf.footing>.60 && shelf.highest>1);
 assert(datum.near(shelf.x,shelf.z).d>track.width+20);
}
await terrain.scansReady;

const grandScene=new T.Scene();
const grandTrack=createTrack(T,grandScene,{circuitId:'bayin',layout:'grand',quickArt:true});
const grandTerrain=createTerrain(T,grandScene,grandTrack);
const valley=grandTerrain.renderedGroundY;
const returnRoad=[];
for(let s=4026;s<4187;s+=4){
 const {x,yaw,z}=grandTrack.sample(s);
 for(const side of [-grandTrack.width,0,grandTrack.width]){
  const roadX=x+side*Math.cos(yaw),roadZ=z-side*Math.sin(yaw);
  returnRoad.push([roadX,roadZ,valley(roadX,roadZ)]);
 }
}
field.alluvium=bayinAlluvium(grandTrack,field);
grandTerrain.groundY.setSurvey(field);
for(const [x,z,y] of returnRoad)assert.equal(valley(x,z),y,'the gravel bend keeps its road envelope');
const classic=bayinAlluvium({...grandTrack,layout:'classic'},field);
const valleySample=(profile,x,z)=>profile(x,z,valley(x,z),Math.abs(grandTrack.project(x,z).lateral));
const undercut=valleySample(field.alluvium,-146,-687),fan=valleySample(field.alluvium,158,-711);
assert(undercut.footslopeHeight<valleySample(classic,-146,-687).footslopeHeight-12,
 'the long route exposes a deep asymmetric tributary below the return terrace');
assert(fan.footslopeHeight>valleySample(classic,158,-711).footslopeHeight+4 && fan.footslopeDebris>.65,
 'the adjacent deposit has positive relief and exposes grounded debris');
for(const low of [false,true]){
 const stones=bayinPiedmontStones(grandTrack,valley,{low}).filter(({x,z})=>x>130&&x<181&&z>-738&&z<-661);
 assert(stones.some(stone=>stone.radius>.95) && stones.some(stone=>stone.radius<.65),
  'the same fan keeps coarse debris and fines on both quality tiers');
 for(const {x,y,z,d,height} of stones){
  assert(Math.abs(d)>grandTrack.width+22);
  assert(y<=valley(x,z) && y+height>valley(x,z),'debris is seated into a rendered terrain triangle');
 }
}
await grandTerrain.scansReady;
console.log(`Bayin piedmont: ${protectedRoad.length+returnRoad.length} unchanged road samples, fed fans, grounded shelves and return-terrace debris.`);

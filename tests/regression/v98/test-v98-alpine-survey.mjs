import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {pass96Sample} from '../../../assets/terrain/pass96-fields.mjs';
import {alpineCuts,alpineHeadwall,bakeAlpineHeadwall,decodeAlpineSurvey,loadAlpineRelief} from '../../../assets/terrain/alpine-survey.mjs';
import {planAlpineTreeline} from '../../../assets/terrain/alpine-treeline.mjs';

const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/alpine-galibier.elev.gz',import.meta.url)));
const sample=decodeAlpineSurvey(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const basin=[[-347,-494],[-218,-599],[-124,-474],[-24,-555]].map(([x,z])=>sample(x,z));
assert(Math.min(...basin)>0&&Math.max(...basin)-Math.min(...basin)>.75,'the descent must not overlook a valley clipped to the datum');
assert.equal(await loadAlpineRelief(T,true),null,'compact tier skips the fine slope atlas');
const detail=readFileSync(new URL('../../../assets/terrain/alpine-headwall.webp',import.meta.url));
assert.equal(detail.subarray(8,12).toString(),'WEBP');
assert(detail.byteLength<1.7e6,'preserve the local high-resolution slope budget');
assert.throws(()=>decodeAlpineSurvey(new ArrayBuffer(12)),/Invalid Galibier/);
const shoulder=(_,z)=>100+.1*z;
assert.equal(alpineCuts(shoulder,20,18,70,65),0,'do not cut linear slopes');
assert.equal(alpineCuts(()=>0,20,18,70,19),0,'preserve near road');
assert.equal(alpineCuts(()=>0,20,18,70,180),0,'fade before distant ridge');
// An actual cut in the measured grade runs beneath the raised Blender
// deposits at the north approach and the first return moraine apron.
const planar=()=>90;
assert(alpineCuts(planar,-296,447,102,54)<-4.9);
assert(alpineCuts(planar,495,-1016,88,126)<-8.8);
assert(alpineCuts(planar,512,-1102,79,205)<-7.7);
assert.equal(alpineCuts(planar,-296,447,102,18),0);
assert.equal(alpineCuts(planar,495,-1016,88,19),0);
assert.equal(alpineCuts(planar,495,-1016,88,370),0);
assert.equal(alpineHeadwall(shoulder,20,18,190,280),0,'a linear face stays planar');
assert.equal(alpineHeadwall(sample,20,18,190,70),0,'no summit displacement in the road corridor');
const summitTexture=bakeAlpineHeadwall(T,sample,true);
assert.deepEqual([summitTexture.image.width,summitTexture.image.height],[229,229]);
assert(summitTexture.image.data.some((value,i)=>i%4===2&&value<98),'actual ridges in residual texture');
assert(summitTexture.image.data.some((value,i)=>i%4===2&&value>167),'actual channels in residual texture');
summitTexture.dispose();
const relief=[];
for(let z=-880;z<=880;z+=32)for(let x=-880;x<=880;x+=32){
 const value=sample(x,z);
 assert(Number.isFinite(value)&&value>=0&&value<520);
 relief.push(value-pass96Sample('alpine',x,z));
}
assert(relief.filter(n=>Math.abs(n)>4).length>125,'new survey contributes real relief');
assert(Math.max(...relief)>19&&Math.min(...relief)<-19,'survey has distinct crests and gullies');

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'alpine',quickArt:true});
const world=createTerrain(T,scene,track);
await world.scansReady;
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
const stand=low=>planAlpineTreeline(track,sample,datum,{}, {low}).filter(([x,y,z])=>z< -455);
const highWood=stand(false),lowWood=stand(true);
assert(highWood.length>150&&lowWood.length<.69*highWood.length&&lowWood.length>60);
for(const [x,y,z] of highWood){
 assert(y<=sample(x,z)&&sample(x,z)-y<.45,'distant spruce base touches the measured valley');
 assert(datum.near(x,z).d>=track.width+18);
}
const features=world.group.getObjectByName('Galibier / schist fans and fescue islands');
assert(features,'talus must be connected to the driving scene');
const stonePoint=new T.Vector3(),m=new T.Matrix4();
let clasts=0;
for(const mesh of features.children){
 assert(mesh.isInstancedMesh);
 for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,m);stonePoint.setFromMatrixPosition(m);
  assert(Math.abs(track.project(stonePoint.x,stonePoint.z).lateral)>track.width+4.6);
  const floor=world.renderedGroundY(stonePoint.x,stonePoint.z);
  assert(floor-stonePoint.y>=-.002&&floor-stonePoint.y<.79,'talus stays embedded in drawn terrain');
  clasts++;
 }
}
assert(clasts>400&&clasts<1800);
console.log('Alpine LiDAR registration, protected road envelope, and embedded schist fans:',clasts);

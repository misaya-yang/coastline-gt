import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {alderLandscapeSites} from '../../../assets/terrain/alder-landscape.mjs';
import {alderDeadfallSites} from '../../../assets/terrain/alder-deadfall.mjs';
import {alderFloorSites} from '../../../assets/terrain/alder-floor.mjs';
import {alderGround,stampAlder} from '../../../assets/terrain/alder-ground.mjs';
import {alderHillsideRelief} from '../../../assets/terrain/alder-relief.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true}),surface=terrain.renderedGroundY;
await terrain.scansReady;
const datum={near(x,z){const {s,lateral}=track.project(x,z);return {s,d:Math.abs(lateral)};}};
assert(alderHillsideRelief(0,625)<-3.7&&alderHillsideRelief(20,625)>.75,'the open hillside has a lower channel and raised banks');
for(let s=0;s<track.length;s+=12){
 const p=track.sample(s),u=Math.cos(p.yaw),v=-Math.sin(p.yaw),shoulder=track.width+7;
 for(const d of [-shoulder,0,shoulder])assert.equal(alderHillsideRelief(p.x+d*u,p.z+d*v),0);
}
const sites=alderLandscapeSites({track,groundY:surface,datum,landmarks:terrain.landmarks});
const returnShrubs=sites.riparian.filter(r=>{
 const hit=track.project(r.x,r.z);
 return r.height<3.2&&hit.s>1905&&hit.s<1995&&hit.lateral<-17;
});
assert(returnShrubs.length>12,'the open return bank retains an uneven layer of shorter broadleaves');
assert(returnShrubs.every(r=>r.y<surface(r.x,r.z)&&r.height>1.2));
const stems=[...sites.conifers,...sites.riparian,...sites.ridge];
const logs=alderDeadfallSites(track,surface,datum,terrain.landmarks,stems);
assert.deepEqual(new Set(logs.map(r=>r.type)),new Set([0,1]));
for(const [start,end] of [[0,600],[600,1280],[1280,1850],[1850,track.length]]){
 assert(logs.some(r=>r.s>=start&&r.s<end),'differing stands retain deadwood around the lap');
}
for(const log of logs){
 const u=Math.cos(log.yaw),v=-Math.sin(log.yaw),d=.5*log.length;
 for(const p of [-d,0,d]) assert(datum.near(log.x+p*u,log.z+p*v).d>track.width+2.9+log.diameter*.50);
 assert(Math.abs(log.y-surface(log.x,log.z))<1.7,'bole stays connected to the rendered ground');
}
const treeFloor=[...sites.conifers,...sites.riparian];
const floor=alderFloorSites(track,surface,datum,terrain.landmarks,treeFloor,logs);
const low=alderFloorSites(track,surface,datum,terrain.landmarks,treeFloor,logs,true);
assert(floor.fern.length>60&&floor.stone.some(r=>r.scale>1.8)&&floor.grass.length>90);
assert(low.fern.length<floor.fern.length&&low.stone.length<floor.stone.length&&low.grass.length===0);
for(const rows of Object.values(floor))for(const {x,y,z,d} of rows){
 assert(y<surface(x,z)&&d>=track.width+3.3,'floor cover is rooted outside the travel corridor');
}
for(const name of ['nurse-bole-a','nurse-bole-b']){
 const forms=[];
 for(const tier of [0,1]){
  const url=new URL(`../../../assets/terrain/woodland-v98/${name}-${tier}.geo.gz`,import.meta.url);
  const raw=gunzipSync(await fs.readFile(url));
  const mesh=decodeCoastalGeometry(T,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  mesh.computeBoundingBox();
  assert(mesh.boundingBox.getSize(new T.Vector3()).x>2.8,'scan retains metre-scale trunk bounds');
  forms.push(mesh);
 }
 assert(forms[1].index.count/forms[0].index.count<.38,'coarser bole uses fewer triangles');
}

const lit=new T.MeshStandardMaterial();
alderGround(T,lit);
stampAlder(T,lit,[[0,0,4,18]],'test grove',()=>0);
const shader={...T.ShaderLib.standard,uniforms:{}};
lit.onBeforeCompile(shader,null);
const occlusion=shader.uniforms.alderAO.value;
const {width,height,data}=occlusion.image;
const stride=data.length/(width*height);
assert.equal(occlusion.format,T.RGBAFormat);
assert.equal(stride,4,'contact, directional shade, wash and retention occupy distinct channels');
const [x,z,scaleX,scaleZ]=shader.uniforms.alderRect.value.toArray();
const canopyAt=(u,v)=>data[stride*(Math.floor((u-x)*scaleX*width)+width*Math.floor((v-z)*scaleZ*height))+1];
assert(canopyAt(-12,-14)>175,'afternoon shadow follows the sun opposite the standing tree');
assert.equal(canopyAt(5,5),0,'the sunlit side remains open');
console.log('Alder floor scans, rendered-grade placement, low tier and canopy light PASS.');

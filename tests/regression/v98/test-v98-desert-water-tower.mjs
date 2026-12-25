import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';
import {buildWaterTowerCliffs,decodeWaterTowerCliffs} from '../../../assets/terrain/desert-survey/water-tower/index.mjs';

const assets=new URL('../../../assets/terrain/desert-survey/water-tower/',import.meta.url);
const read=file=>gunzipSync(readFileSync(new URL(file,assets)));
const data=read('relief.bin.gz');
const datum=JSON.parse(gunzipSync(readFileSync(new URL(
 '../../../tools/redmesa/water-tower-datum.json.gz',import.meta.url))));
const track=createTrack(T,new T.Scene(),{circuitId:'desert',layout:'grand',quickArt:true});
function station(s,d){
 const p=track.sample(s);
 return [p.x+d*Math.cos(p.yaw),p.z-d*Math.sin(p.yaw)];
}
function surveyed(x,z){
 const u=(x-datum.origin[0])/datum.step,v=(z-datum.origin[1])/datum.step;
 const i=Math.floor(u),j=Math.floor(v),k=i+j*datum.nx,p=u-i,q=v-j;
 const {heights:h,nx}=datum;
 return (1-q)*((1-p)*h[k]+p*h[k+1])+q*((1-p)*h[k+nx]+p*h[k+nx+1]);
}

let highTriangles;
for(const low of [false,true]){
 const field=decodeBasinField(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),{low});
 const sculpt=(s,d)=>field.sculpt(...station(s,d),0,Math.abs(d));
 for(let s=280;s<1020;s+=8){
  for(const d of [-17,-8,0,8,17])assert.equal(sculpt(s,d),0,'the old road grade and shoulder are preserved');
 }
 assert(sculpt(690,-58)>8,'the middle slope has a substantial outer crest beyond the buried seat');
 assert(sculpt(574,-34)<-5,'the exposed buttress is cut into the old surface at the visible contact');
 assert(sculpt(574,-58)>7,'the same section retains a distinct backing slope beyond the exposed face');
 assert.equal(sculpt(1100,-39),0,'the terrain outside the district stays independent');
 const archive=decodeWaterTowerCliffs(read(low?'cliffs-low.bin.gz':'cliffs.bin.gz'));
 const cliffs=buildWaterTowerCliffs(T,track,new T.MeshStandardMaterial(),archive);
 assert.equal(cliffs.length,4);
 let triangles=0;
 for(const face of cliffs){
  const {geometry:g}=face,{position,normal}=g.attributes;
  let raised=0,buried=0,vertical=0;
  for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
   const projected=track.project(x,z);
   const d=Math.hypot(x-projected.x,z-projected.z);
   const clearance=track.width+8;
   assert(d>clearance,'bedrock keeps the engineered verge open');
   const height=y-field.sculpt(x,z,surveyed(x,z),d);
   if(height>1.15)raised++;
   if(height<-.35)buried++;
   if(height>1.15&&Math.abs(normal.getY(i))<.35)vertical++;
  }
  assert(raised>position.count*.13,face.name+' exposes a significant part of the rock');
  assert(buried>position.count*.22,face.name+' merges below the adjoining rock and soil');
  assert(vertical>position.count*.02,face.name+' retains nearly vertical relief');
  for(const v of g.attributes.color.array)assert(Number.isFinite(v)&&v>=0&&v<=1);
  triangles+=g.index.count/3;
 }
 if(low)assert(triangles<highTriangles*.48,'low tier retains the scarp without full tessellation');
 else highTriangles=triangles;
}
console.log('Water Tower / Crossbedded Gulch keep the measured road and buried cliff seats in both tiers.');

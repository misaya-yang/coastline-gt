// Exercise the actual rendered banks, including the coarse vertex lattice.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField,decodeBayinFoothills} from '../../../assets/terrain/bayin-landscape.mjs';
import {decodeBayinReaches} from '../../../assets/terrain/bayin-sculpted-reaches.mjs';
import {buildBayinPools} from '../../../assets/terrain/bayin-pools.mjs';

function data(key){
 const b=gunzipSync(readFileSync(new URL('../../../assets/terrain/bayin/'+key+'.bin.gz',import.meta.url)));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}

for(const layout of ['classic','grand']){
 const classic=layout==='classic',scene=new T.Scene();
 const track=createTrack(T,scene,{quickArt:true,circuitId:'bayin',layout});
 const {position:paint,uv}=track.root.getObjectByName('Reflective gypsum-white paint and dotted grit').geometry.attributes;
 let stripes=0;
 for(let i=0;i<paint.count;i+=2){
  const s=uv.getY(i)/1.5;
  if(s<45||s>track.length-45)continue;
  const p=track.sample(s);
  const x=.5*(paint.getX(i)+paint.getX(i+1)),z=.5*(paint.getZ(i)+paint.getZ(i+1));
  assert(Math.abs(Math.hypot(x-p.x,z-p.z)-4.08)<.03,'paved lanes need separate load-bearing shoulders');
  assert(!/gravel/i.test(track.surfaceType(s+.002))||Math.abs(s-track.surfaceSegments[2].start)<.01);
  stripes++;
 }
 assert(stripes>500&&track.width===6.2);
 const field=decodeBayinField(data('tianshan-field'),classic?null:data('east-wall'),data('tributaries'));
 const reaches=classic?null:decodeBayinReaches(data('long-reaches'));
 field.measuredDrainage=true;
 const habitat=field.alluvium=bayinAlluvium(track,field,reaches);
 const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
 assert(habitat.belt.length>=(classic?6:9));
 for(const line of habitat.belt){
  assert(line.length>20);
  for(let i=1;i<line.length;i++){
   assert(line[i].y<=line[i-1].y&&line[i].width>4);
   assert(Math.abs(Math.hypot(line[i].dx,line[i].dz)-1)<1e-6);
  }
 }
 const counts=[];
 for(const low of [true,false]){
  const terrain=createTerrain(T,new T.Scene(),track,{low});
  const surface=terrain.renderedGroundY,road=[];
  for(let s=0;s<track.length;s+=15){
   const p=track.sample(s);
   for(const o of [-8,0,8]){
    const x=p.x+o*Math.cos(p.yaw),z=p.z-o*Math.sin(p.yaw);
    road.push([x,z,surface(x,z)]);
   }
  }
  field.fairSaddles=decodeBayinFoothills(data(classic?'headwaters':'foothills'),classic);
  terrain.groundY.setSurvey(field);
  for(const [x,z,h] of road)assert.equal(surface(x,z),h,'protect the road and approach triangles');
  if(classic&&!low)assert(surface(8.26,179.97)>18.6,'the inner lake must have a downstream bank');
  const group=new T.Group();
  const pools=buildBayinPools(T,group,track,datum,surface,low,'clear',reaches,habitat.belt);
  const [water]=group.children;
  assert.equal(water.userData.skyOccluder,false,'water bounds must not block sunlight on the grazing slopes');
  const {position,bayinWaterReach:reach,bayinWaterDepth:depth,bayinCurrent:current}=water.geometry.attributes;
  let wet=0;
  const quadrants=new Set();
  for(let i=0;i<reach.count;i++){
   if(reach.getX(i)!==4||depth.getX(i)<.09)continue;
   const x=position.getX(i),z=position.getZ(i);
   assert(position.getY(i)>surface(x,z)+.088);
   assert(datum.near(x,z).d>track.width+21.99);
   assert(Math.hypot(current.getX(i),current.getY(i))>.08);
   quadrants.add(2*Number(x>0)+Number(z>0));
   wet++;
  }
  assert(wet>100&&quadrants.size>=3,'secondary channels must survive the rendered topography');
  counts.push(wet);
  pools.dispose();
  assert.equal(group.children.length,0);
 }
 assert(counts[1]>counts[0]*1.5);
 console.log({layout,stripes,channelVertices:counts});
}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivides,installDivides} from '../../../assets/terrain/desert-survey/divides.mjs';
import {applyRedCanyon,decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {loadSediment} from '../../../assets/terrain/desert-survey/northern-beds.mjs';

const folder=new URL('../../../assets/terrain/desert-survey/',import.meta.url);
const read=name=>gunzipSync(readFileSync(new URL(name,folder)));
const survey=decodeRedCanyon(Uint8Array.from(read('red-canyon-height.bin.gz')).buffer);
assert.throws(()=>decodeDivides(read('divides-low.bin.gz').subarray(0,43)),/divide/);
for(const layout of ['classic','grand']){
 let fullTriangles=0;
 for(const low of [false,true]){
  const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout,quickArt:true});
  const terrain=createTerrain(T,scene,track,{low});
  await terrain.scansReady;
  terrain.groundY.setRedCanyon(survey,surveyedRedCanyonHeight,weatherBeds);
  const ground=terrain.renderedGroundY,datum={near(x,z){
   const p=track.project(x,z);return {d:Math.hypot(x-p.x,z-p.z)};
  }};
  const rockMaterial=new T.MeshStandardMaterial();
  const surface=await installDivides(T,new T.Group(),{track,ground,datum,low,rockMaterial});
  const walls=surface.children;
  let triangles=0,toes=0;
  for(const wall of walls){
   const near=wall.name.includes('footwall');
   if(near)toes++;
   const {position:p}=wall.geometry.attributes,idx=wall.geometry.index;
   triangles+=idx.count/3;
   assert.equal(wall.material,rockMaterial);
   const rim=new Set();
   for(let k=0;k<idx.count;k++){
    const a=idx.getX(k),b=idx.getX(k%3===2?k-2:k+1);
    if(!rim.delete(b*p.count+a))rim.add(a*p.count+b);
    if(k%53===0){
     const x=p.getX(a),z=p.getZ(a);
     if(p.getY(a)>ground(x,z))assert(datum.near(x,z).d>(near?13.8:47.8),'rock occupies road reserve');
    }
   }
   assert(rim.size);
   for(const edge of rim){
    const i=Math.floor(edge/p.count);
    assert(p.getY(i)<ground(p.getX(i),p.getZ(i))-.88,'an open edge rises above the survey');
   }
  }
  assert(layout==='classic'?toes===0:toes>=3);
  if(low)assert(triangles<fullTriangles*.32,'the compact mesh lost its resolution budget');
  else fullTriangles=triangles;
  for(const s of layout==='grand'?[1250,1932,3395,3915,6532,7452]:[890,1260,1720,2140]){
   const p=track.sample(s),origin=new T.Vector3(p.x,p.y+2,p.z);
   let hits=0;
   for(const offset of [-.4,-.22,0,.22,.4]){
    const yaw=p.yaw+offset;
    const ray=new T.Raycaster(origin,new T.Vector3(Math.sin(yaw),.051,Math.cos(yaw)).normalize());
    const hit=ray.intersectObjects(walls,false).find(h=>h.distance>130&&h.point.y>ground(h.point.x,h.point.z));
    if(hit)hits++;
   }
   assert(hits>=3,layout+' horizon disappears at '+s);
  }
 }
}

// Reproduce cached gravel beating the photographic base shader to the
// renderer. No late roughness expression may depend on undeclared inputs.
for(const fansFirst of [true,false]){
 const base=new T.MeshStandardMaterial();
 const photo={map:new T.Texture(),photographs:[{map:new T.Texture()},{map:new T.Texture()}],scale:new T.Vector4(),low:false};
 const compile=material=>{
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:T.ShaderLib.standard.fragmentShader};
  material.onBeforeCompile(shader,{});
  return shader.fragmentShader;
 };
 let fans;
 if(fansFirst){
  fans=await loadSediment(T,base,new T.Texture());
  assert(!compile(fans).includes('northernRelief'));
 }
 base.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=terrainBase*1.;');
 };
 applyRedCanyon(base,photo,false);
 if(!fansFirst)fans=await loadSediment(T,base,new T.Texture());
 const source=compile(fans);
 assert(source.includes('vec4 northernRelief=')&&source.includes('northernRelief.b'));
 assert(source.indexOf('vec4 northernRelief=')<source.indexOf('northernRelief.b'));
}
console.log('Red Canyon surveyed horizon, buried contacts and both shader load orders passed');

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {installHarunaDrainage,planHarunaDrainage} from '../../../assets/terrain/haruna-drainage.mjs';

const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/haruna-geology/haruna-elevation.bin.gz',import.meta.url)));
const survey=decodeHarunaElevation(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const lanes=[570,1034,1450,1932,2872,3779];
const budgets=[];
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 terrain.groundY.setSurvey(survey);
 const surface=terrain.renderedGroundY;
 const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(x-p.x,z-p.z)};}};
 const road=()=>lanes.map(s=>[track.sample(s).yaw,...[-track.width,0,track.width].map(d=>track.surfaceY(s,d))]);
 const locked=road(),aggregate=new T.Texture();
 const dr=installHarunaDrainage(T,scene,{track,ground:surface,datum,low,wet:true,aggregate});
 assert.deepEqual(road(),locked,'Visual structures preserve the road crown and route');
 assert.equal(dr.plan.drains.length,8);
 assert.equal(dr.plan.walls.length,4);
 for(const {s,path} of dr.plan.drains){
  assert.ok(s<1896||s>2069);
  assert.ok(path.at(-1)[1]-path[0][1]>3.5,'Each chute feeds a lower catch box');
  assert.ok(path.every((p,i)=>!i||p[1]>path[i-1][1]),'The graded invert has no backfall');
 }
 for(const {first,last,panels,section} of dr.plan.walls){
  assert.ok(last<1896||first>2069);
  assert.equal(section(first).height,0);
  assert.ok(panels.length>=5,'Each panelled wall has independently fitted movement joints');
 }
 const meshes=dr.root.children;
 for(const mesh of meshes.filter(m=>m.material===dr.stone)){
  const p=mesh.geometry.attributes.position;
  let outside=0,inside=0;
  for(let i=0;i<p.count;i+=7){
   const gap=p.getY(i)-surface(p.getX(i),p.getZ(i));
   if(gap>.02)outside++;
   if(gap<-.02)inside++;
   assert.ok(gap<.16,'The stones stay keyed to the bank');
  }
  assert.ok(outside&&inside,'Each course has visible and buried surfaces');
 }
 assert.equal(meshes.filter(m=>m.material===dr.stone).length,dr.plan.drains.length);
 assert.ok(meshes.some(m=>m.name.includes('open iron grating')));
 assert.ok(meshes.some(m=>m.name.includes('weep pipe collars')));
 assert.ok(meshes.some(m=>m.material.map===aggregate),'Reuse the selected Haruna aggregate');
 for(const {geometry} of meshes){
  const a=geometry.attributes.position;
  assert.equal(a.count,geometry.attributes.uv.count);
  for(let i=0;i<a.count;i++)assert.ok(datum.near(a.getX(i),a.getZ(i)).d>track.width+3.9,'Every vertex clears road, rail and original gutter');
 }
 budgets.push(meshes.reduce((triangles,m)=>triangles+m.geometry.index.count/3,0));
 const {x,y,z}=track.sample(1034);
 dr.update({position:new T.Vector3(x,y+4,z)});
 assert.ok(meshes.some(m=>m.visible)&&meshes.some(m=>!m.visible),'Cull other stretches on a moving camera');
 dr.update({position:new T.Vector3(8000,40,8000)});
 assert.ok(meshes.every(m=>!m.visible));
 const noWork=planHarunaDrainage({circuitId:'bayin'},surface,datum);
 assert.deepEqual(noWork,{drains:[],walls:[]});
}
assert.ok(budgets[1]<budgets[0]*.62,'The low tier reduces chute and wall samples without moving the sites');

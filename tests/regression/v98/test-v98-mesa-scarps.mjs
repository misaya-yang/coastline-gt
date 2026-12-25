import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeScarps} from '../../../assets/terrain/mesa-survey/scarps.mjs';
import {mountScarps} from '../../../src/world/mesa/scarps.mjs';
import {canyonAir} from '../../../src/weather/canyon-air.mjs';

function read(suffix){
 const data=gunzipSync(readFileSync(new URL('../../../assets/terrain/mesa-survey/fruita-scarps'+suffix+'.bin.gz',import.meta.url)));
 const buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
 assert.throws(()=>decodeScarps(buffer.slice(0,-1)),/grid/);
 assert.throws(()=>decodeScarps(new ArrayBuffer(8)),/Invalid/);
 return decodeScarps(buffer);
}
const full=read(''),compact=read('-low');
for(let i=0;i<2;i++){
 const a=full[i],b=compact[i];
 assert.equal(b.stride,2);
 assert.equal(a.stride,1);
 assert.equal(b.u0,a.u0);
 assert.equal(b.v0,a.v0);
 // Every retained lower-tier sample comes from precisely the same survey.
 let reversals=0;
 for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++){
  const k=y*b.width+x,q=y*2*a.width+x*2;
  assert.equal(b.depth[k],a.depth[q]);
  if(!y||b.depth[k]===-32768||b.depth[k-b.width]===-32768)continue;
  if(b.depth[k-b.width]-b.depth[k]>=6)reversals++;
 }
 assert(reversals>500,'the measured face can double back with elevation');
}
const field={ground:()=>10,near:()=>null,lightBoundary:()=>45};
for(const sections of [compact,full]){
 const parent=new T.Group();
 mountScarps(T,parent,new T.MeshStandardMaterial(),field,sections);
 assert.equal(parent.children.length,2);
 for(const {geometry:g,name} of parent.children){
  const {position:p,normal:n,mesaRange,mesaLight}=g.attributes;
  assert.deepEqual([mesaLight.itemSize,mesaLight.count],[3,p.count]);
  // Check orientation, including undercuts, in the two different local frames.
  let back=0,front=0;
  for(let i=0;i<p.count;i++){
   assert(mesaRange.getX(i)>=128);
   const facing=name.includes('east')?n.getX(i):n.getZ(i);
   if(facing<-.5)front++;
   if(n.getY(i)<-.1)back++;
   assert(Number.isFinite(p.getY(i)));
  }
  assert(front>p.count*.25);
  assert(back>p.count*.018,'a single-valued height grid cannot supply the undercuts');
  assert(g.index.count%3===0);
  for(const i of g.index.array)assert(i<p.count);
 }
}
const wet=canyonAir('rain',false),dry=canyonAir('clear',false);
wet.update(7.5);
const body='float f=1.-exp(-clamp(tau,0.,12.));return mix(surface,air,f);';
assert.equal(wet.uniforms.mesaWeatherClock.value,7.5);
const regional=canyonAir('rain',false,{regional:true});
assert(regional.code(body).includes('mistLayer(q+.87*ray)'));
for(const low of [false,true]){
 const output=(low?canyonAir('rain',true):wet).code(body);
 assert(output.includes('#define FRUITA_RAIN_SAMPLES '+(low?4:12)+'\n'));
 assert(output.includes('float end=min(range,1500.);'),'stop at the first opaque canyon surface');
 assert(output.includes('vec3 cell=fruitaRainField(p,time)'));
 assert(output.includes('scattered+=transmitted*(1.-through)*light'));
 assert(output.includes('return fruitaRainThrough(mix(surface,air,f),cameraPosition,ray,air,mesaWeatherClock);'));
}
assert.equal(dry.code(body),body);
console.log('PASS Fruita double-valued EPT faces, paired sampling, winding and rain depth');

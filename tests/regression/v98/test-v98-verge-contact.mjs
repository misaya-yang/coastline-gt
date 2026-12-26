import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {alderBridge} from '../../../assets/track/grand-crossings.mjs';
import {installShoulderGrit} from '../../../assets/track/asphalt/shoulder-grit.mjs';

// The fill must respond to the ground underneath it, not just the last row.
// The two sites have identical outer toes and a different grade in the middle.
const build=raised=>{
 const track=createTrack(T,new T.Scene(),{circuitId:'forest',layout:'grand',quickArt:true});
 const bank=track.root.children.find(o=>o.userData.verge);
 const attrs=bank.geometry.attributes,initial=attrs.position.array.slice();
 const toeHeights=new Map();
 const height=(x,z)=>{
  const p=track.project(x,z);
  const offset=Math.abs(p.lateral)-track.width;
  return p.y-.89+(raised&&offset>2.31&&offset<3.54?.32:0);
 };
 const terrain={groundVertexAt(x,z,site){
  site.r=.15;site.g=.19;site.b=.08;
  site.y=height(x,z);
  toeHeights.set(x+','+z,site.y);
 }};
 assert(track.conformShoulderToGround(height,terrain));
 return {track,bank,attrs,initial,toeHeights};
};

const plain=build(false);
const {track,bank,attrs,initial,toeHeights}=build(true);
const {position,vergeBand,vergeContact}=attrs;
assert(vergeContact?.normalized,'store a terrain-contact weight per shoulder knot');
assert.equal(vergeContact.array.byteLength,position.count,'one byte per knot');
assert.deepEqual(plain.toeHeights,toeHeights);
let fitted=0,partial=0,suspended=0;
for(let i=0;i<position.count;i++){
 const offset=vergeBand.getX(i),contact=vergeContact.getX(i);
 if(offset<=1.951){
  assert.equal(position.getY(i),initial[3*i+1]);
  assert.equal(contact,0,'no ground showing through the driveable shoulder');
 }else{
  const p=track.project(position.getX(i),position.getZ(i));
  if(Math.abs(p.s-alderBridge.centre)<alderBridge.halfSpan-6){
   assert.equal(contact,0,'the river must never show through the elevated bridge');
   suspended++;
  }
  if(contact>0&&contact<1)partial++;
  if(position.getY(i)-plain.attrs.position.getY(i)>.04)fitted++;
 }
}
assert(fitted>1000&&partial>1000&&suspended>100,'local grade response, partial coverage and bridge exclusion');
const tiles=track.root.children.filter(o=>o.userData.vergeSector);
assert(tiles.every(o=>o.renderOrder>0&&o.material===bank.material&&o.geometry.attributes.vergeContact===vergeContact));
assert(bank.material.depthWrite&&!bank.material.transparent);
assert.equal(bank.material.blendSrcAlpha,T.ZeroFactor);
assert.equal(bank.material.blendDstAlpha,T.OneFactor,'do not put the contact weight in the reflection mask');

// Exercise the actual generated clusters. Sample vertices in world space after
// decoding the local signed coordinates and applying the LOD parent transform.
const forms=await readFile(new URL('../../../assets/track/asphalt/gravel-shapes.bin',import.meta.url));
const oldFetch=globalThis.fetch;
try{
 globalThis.fetch=async()=>new Response(forms);
 const jobs=[];
 globalThis.requestAnimationFrame=callback=>jobs.push(callback);
 await installShoulderGrit(T,track,bank);
 while(jobs.length)jobs.shift()();
 const group=track.root.getObjectByName('Shoulder / stone fragments at the swept verge');
 group.updateMatrixWorld(true);
 let bytes=0,clasts=0,behind=0;
 const point=new T.Vector3();
 for(const lod of group.children){
  const chips=lod.levels[0].object,g=chips.geometry,a=g.attributes.position;
  assert(a.normalized&&a.array instanceof Int16Array);
  bytes+=Object.values(g.attributes).reduce((n,v)=>n+v.array.byteLength,g.index.array.byteLength);
  for(let j=0;j<a.count;j+=53){
   point.fromBufferAttribute(a,j).applyMatrix4(chips.matrixWorld);
   const p=track.project(point.x,point.z),offset=Math.abs(p.lateral)-track.width;
   assert(offset>.02&&offset<3.92,'no deposits in the lane or outside the bank');
   assert(Math.abs(p.s-alderBridge.centre)>alderBridge.halfSpan);
   if(offset>1.95)behind++;
   clasts++;
  }
 }
 assert(clasts>400&&behind>clasts*.08&&bytes<10*1024*1024);
 console.log('Fitted bank', {fitted,partial,suspended,clasts,behind,bytes});
}finally{
 globalThis.fetch=oldFetch;
 delete globalThis.requestAnimationFrame;
}

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderClassicRelief,alderClassicField,growAlderClassicRegrowth} from '../../../assets/terrain/alder-classic-regrowth.mjs';
import {bakeBranchSky} from '../../../assets/terrain/woodland-v98/branch-sky.mjs';
import {alderRidgeCrown} from '../../../assets/terrain/alder-ridge.mjs';
import {decodeAlderHemlocks} from '../../../assets/terrain/woodland-v98/alder-hemlocks.mjs';
import {decodeVineMaple} from '../../../assets/terrain/woodland-v98/vine-maple.mjs';
import {alderSkirtSites,alderSuccession,alderSedgeSites,alderSedgeMesh} from '../../../assets/terrain/woodland-v98/forest-skirts.mjs';
import {alderWithin} from '../../../assets/terrain/woodland-v98/alder-spacing.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';

async function mesh(name){
 const b=gunzipSync(await readFile(new URL('../../../assets/terrain/woodland-v98/'+name+'.bin.gz',import.meta.url)));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
for(const tier of ['near','far']){
 const forms=decodeAlderHemlocks(T,await mesh('hemlock-'+tier));
 const [young,old]=forms.map(([,leaf])=>leaf.boundingBox);
 assert(old.min.y>.15&&young.min.y<.09,'mature hemlock has a clear bole while the sheltered sapling retains its basal skirt');
 for(const [,leaf] of forms){
  const p=leaf.attributes.position;
  let upper=0;
  for(let i=0;i<p.count;i++){
   const radius=Math.hypot(p.getX(i),p.getZ(i));
   if(radius>.16&&p.getY(i)>.62&&p.getY(i)<.87)upper++;
  }
  assert(upper>p.count*.011,'surviving upper laterals form an envelope around the hemlock leader');
 }
}
for(const kind of [0,1,2])for(const [far,divide] of [[false,false],[true,false],[true,true]]){
 const g=alderRidgeCrown(T,kind,far,divide),{position,uv}=g.attributes;
 for(let i=0;i<position.count;i++){
  if(uv.getY(i)===-1)continue; // bole and snapped wood
  assert(position.getY(i)>.04,'the shelf ends turn out above the ground plane');
  assert(Math.hypot(position.getX(i),position.getZ(i))<.541,'upland sprays stay within the active crown envelope');
 }
}
for(const tier of ['near','mid','far']){
 const forms=decodeAlderHemlocks(T,await mesh('east-fork-conifers-'+tier));
 for(const [wood,leaf] of forms){
  assert(leaf.boundingBox.min.y>.025,'hanging hemlock shoots stop above the root plane');
  bakeBranchSky(T,leaf);
  const sky=leaf.attributes.branchSky,points=leaf.attributes.position;
  assert(sky.normalized&&sky.array instanceof Uint8Array&&sky.itemSize===4);
  let core=0,edge=0,n=0,m=0;
  for(let i=0;i<points.count;i++){
   const r=Math.hypot(points.getX(i),points.getZ(i)),y=points.getY(i);
   if(r<.08&&y<.56){core+=sky.getW(i);n++;}
   if(r>.22&&y>.20){edge+=sky.getW(i);m++;}
  }
  assert(edge/m>core/n+.35,'outer sprays see substantially more sky than the branch crotch');
  bakeBranchSky(T,leaf);
  assert.equal(leaf.attributes.branchSky,sky,'sky is reused per model, never allocated per instance or frame');
  const p=wood.attributes.position;
  for(let i=0;i<p.count;i++)if(p.getY(i)<.096){
   assert.ok(Math.hypot(p.getX(i),p.getZ(i))<.058,'no stilt roots protruding past the continuous trunk flare');
  }
  const uv=leaf.attributes.uv,idx=leaf.index.array;
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2];
   const area=(uv.getX(a)-uv.getX(b))*(uv.getY(c)-uv.getY(b))-
    (uv.getX(c)-uv.getX(b))*(uv.getY(a)-uv.getY(b));
   assert.ok(Math.abs(area)>.0001,'a solid bough may not sample one green pixel');
  }
 }
}
for(const name of ['cedar-creek-maple','vine-maple'])for(const tier of ['high','low']){
 const [wood,leaf]=decodeVineMaple(T,await mesh(name+'-'+tier));
 const grain=wood.attributes.uv;
 assert.ok(grain.count===wood.attributes.position.count&&grain.array.some(v=>v>60000));
 const indices=wood.index.array;
 for(let i=0;i<indices.length;i+=3){
  const [a,b,c]=indices.subarray(i,i+3);
  const ratio=(grain.getX(a)-grain.getX(b))*(grain.getY(c)-grain.getY(b))-
   (grain.getY(a)-grain.getY(b))*(grain.getX(c)-grain.getX(b));
  assert(Math.abs(ratio)>.00001,'bark has real UV area instead of a constant brown texel');
 }
 const {uv}=leaf.attributes;
 assert.equal(new Set(Array.from({length:uv.count},(_,i)=>Math.floor(uv.getX(i)*4))).size,4);
}
const track=createTrack(T,null,{circuitId:'forest',layout:'classic',quickArt:true});
const terrain=createTerrain(T,new T.Scene(),track,{quickArt:true});
await terrain.scansReady;
const ground=terrain.renderedGroundY;
const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
assert.equal(alderClassicRelief(124,-295,24),0);
assert.ok(alderClassicRelief(124,-295,55)>5);
assert.ok(alderClassicField(154,-312).wash>.85&&alderClassicRelief(154,-312,55)===0);
for(const low of [false,true]){
 const trees={conifers:[],riparian:[],ridge:[]};
 growAlderClassicRegrowth(track,trees,ground,low);
 const stems=Object.values(trees).flat();
 assert.ok(stems.some(p=>p.height>24)&&stems.some(p=>p.height<8));
 assert.ok(stems.every(p=>p.y<ground(p.x,p.z)&&Math.abs(p.lateral)>track.width+6));
 const growth=alderSuccession(track,ground,datum,terrain.landmarks,stems,low);
 const reserve=Object.values(growth).flat();
 assert.ok(reserve.every(p=>p.y<ground(p.x,p.z)&&p.distance>track.width+5.9));
 assert.ok(growth.ridge.some(p=>p.distance>122&&p.height>16));
 for(let section=0;section<4;section++){
  const edge=reserve.filter(p=>p.distance<44&&Math.floor(4*p.s/track.length)===section);
  assert.ok(edge.some(p=>p.height<8)&&edge.some(p=>p.height>11));
 }
 const {timberLookout, timberTrestle}=terrain.landmarks;
 assert.ok(reserve.every(p=>Math.hypot(p.x-timberLookout.x,p.z-timberLookout.z)>8&&
  Math.hypot(p.x-timberTrestle.x,p.z-timberTrestle.z)>18));
 const beds=alderSkirtSites(track,ground,datum,null,stems,low);
 for(const plants of Object.values(beds)){
  assert.ok(plants.length>0);
  assert.ok(plants.every(p=>p.d>track.width+3.5+p.scale&&p.y<ground(p.x,p.z)));
 }
}
const rushes=alderSedgeSites(track,ground,datum,terrain.landmarks);
assert.ok(rushes.length&&rushes.every(p=>p.y<ground(p.x,p.z)&&p.d>track.width+3.5+p.scale));
const patch=alderSedgeMesh(T),span=patch.boundingBox.getSize(new T.Vector3());
assert.ok(span.x>1&&span.z>1&&span.y>.75);
const blade=patch.attributes.position;
for(let i=0;i<blade.count;i+=5){
 const width=(a,b)=>Math.hypot(blade.getX(a)-blade.getX(b),blade.getZ(a)-blade.getZ(b));
 assert.ok(width(i,i+1)<.095&&width(i+2,i+3)<width(i,i+1),'each shoot narrows towards its tip');
 assert.ok(blade.getY(i+4)>blade.getY(i+2),'individual tips rise above the bend');
}
const rows=[],near=alderWithin(rows);
for(let i=-27;i<=27;i++){
 rows.push({x:i*2.93,z:Math.sin(i)*9.1});
 for(const r of [.47,1.03,8.,10.7]){
  const x=Math.floor(i/3)*8,z=-Math.cos(i*2.1)*11;
  assert.equal(near(x,z,r),rows.some(p=>(x-p.x)**2+(z-p.z)**2<r*r));
 }
}
console.log('Alder tiered stem contact, crown atlas area and classic shoulder clearance PASS.');

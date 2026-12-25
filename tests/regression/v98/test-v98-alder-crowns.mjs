// Package-level art contract, not a GPU frame-time or overall "realism" score.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderConifer,alderStandConifer,dressAlderNeedles} from '../../../assets/terrain/alder-conifers.mjs';
import {alderRidgeCrown} from '../../../assets/terrain/alder-ridge.mjs';
import {createFoliage} from '../../../src/world/foliage.mjs';
const tol=(a,b,e)=>assert(Math.abs(a-b)<=e,`${a} / ${b} outside ${e}`);
const names=['mature cedar','young cedar','mature fir','young fir'];
for(let v=0;v<4;v++){
 const [bark,near]=alderConifer(T,v),[twigs,far]=alderConifer(T,v,true);
 assert.equal(alderConifer(T,v)[1],near,'immutable per-engine cache');
 assert(near.getAttribute('position').count<3000);const hw=near.boundingBox.getSize(new T.Vector3()),lw=far.boundingBox.getSize(new T.Vector3());
 assert(hw.y>.70&&hw.y<1.24&&hw.x>.42&&hw.x<.90&&hw.z>.42&&hw.z<.90,'real crown occupies a substantial part of trunk height and spread');
 assert(hw.x/hw.y>.52,'do not return to skinny upper twigs');
 for(const k of ['x','y','z'])tol(hw[k],lw[k],.070);
 const nearT=(near.index.count+bark.index.count)/3,farT=(far.index.count+twigs.index.count)/3;
 assert(nearT<3000&&farT/nearT<.34,'visible LOD removes real work');
 for(const g of [bark,near,twigs,far]){const p=g.getAttribute('position'),uv=g.getAttribute('uv'),n=g.getAttribute('normal');assert(uv.count===p.count&&n.count===p.count&&g.getAttribute('color').count===p.count);assert([...g.index.array].every(k=>k<p.count));assert([...p.array,...n.array,...uv.array].every(Number.isFinite));}
 console.log(names[v],{nearT,farT,span:hw.toArray().map(n=>+n.toFixed(2))});
}
for(const v of [0,2,3]){
 const [wood,near]=alderStandConifer(T,v),[farWood,far]=alderStandConifer(T,v,true);
 const lo=far.boundingBox.min,hi=far.boundingBox.max;
 const a=near.boundingBox.getSize(new T.Vector3()),b=far.boundingBox.getSize(new T.Vector3());
 assert(lo.y<.15&&hi.y>.99,'the far crown reaches from the lower boughs to the leader');
 assert(b.x>.61&&b.z>.61,'no loss of the broad crown in the distant tier');
 for(const axis of ['x','y','z'])tol(a[axis],b[axis],.08);
 const primary=alderConifer(T,v,true)[1].index.count;
 const nearTriangles=(wood.index.count+near.index.count)/3;
 const farTriangles=(farWood.index.count+far.index.count)/3;
 assert(far.index.count/primary>1.35,'far stands retain the inner sprays between the major branches');
 assert(farTriangles<1080&&farTriangles/nearTriangles<.46,'full crowns stay within the distant geometry budget');
 assert(nearTriangles<8000,'the new needle volume replaces hidden twig polygons');
 for(const tier of [near,far]){
  const positions=tier.getAttribute('position'),uv=tier.getAttribute('uv'),indices=tier.index.array;
  let needleHeight=0,needleTriangles=0;
  for(let i=0;i<indices.length;i+=3){
   const corners=indices.subarray(i,i+3);
   if(!corners.every(index=>uv.getY(index)<0))continue;
   const heights=Array.from(corners,index=>positions.getY(index));
   needleHeight+=Math.max(...heights)-Math.min(...heights);
   needleTriangles++;
  }
  assert(needleTriangles>160&&needleHeight/needleTriangles>.011,
   'both tiers retain three-dimensional needle sheaths behind the cutout tips');
 }
 assert(farWood.boundingBox.min.y<-.025,'opaque trunk feet extend below grade');
 for(const bole of [wood,farWood]){
  const p=bole.attributes.position,base=new Map(),index=bole.index.array;
  for(let i=0;i<p.count;i++){
   if(p.getY(i)<.05&&Math.hypot(p.getX(i),p.getZ(i))<.11)base.set(i,[]);
  }
  for(let i=0;i<index.length;i+=3){
   const face=index.subarray(i,i+3);
   for(let j=0;j<3;j++){
    const a=face[j],b=face[(j+1)%3];
    if(!base.has(a)||!base.has(b))continue;
    base.get(a).push(b);base.get(b).push(a);
   }
  }
  const open=[base.keys().next().value],seen=new Set(open);
  while(open.length){
   for(const i of base.get(open.pop())){
    if(seen.has(i))continue;
    seen.add(i);open.push(i);
   }
  }
  assert(base.size>0&&seen.size===base.size,'roots and collar share a continuous bark surface');
  assert(bole.boundingBox.min.y<-.06,'the downhill edge of the collar remains buried');
 }
}
const im=await fs.readFile(new URL('../../../assets/terrain/woodland-v98/bough.webp',import.meta.url));assert.equal(im.toString('ascii',8,12),'WEBP');assert(im.length<100000);
for(const kind of [0,1,2]){
 const near=alderRidgeCrown(T,kind),far=alderRidgeCrown(T,kind,true);
 for(const tier of [near,far]){
  const {min,max}=tier.boundingBox;
  assert(min.y<0&&max.y>.96,'upland tree retains bole, crown and grounded foot');
  assert(min.x<-.32&&max.x>.32&&min.z<-.32&&max.z>.32,'crown branches span three dimensions');
  const positions=tier.attributes.position,triangles=tier.index.array;
  let branchArea=0;
  for(let i=0;i<triangles.length;i+=3){
   const [a,b,c]=triangles.subarray(i,i+3);
   if(tier.attributes.uv.getY(a)<0)continue;
   const ux=positions.getX(b)-positions.getX(a),uz=positions.getZ(b)-positions.getZ(a);
   const vx=positions.getX(c)-positions.getX(a),vz=positions.getZ(c)-positions.getZ(a);
   branchArea+=Math.abs(ux*vz-uz*vx)*.5;
  }
  assert(branchArea>1.4,'boughs have horizontal projected area beyond a standing card');
 }
 assert(near.boundingBox.getSize(new T.Vector3()).distanceTo(far.boundingBox.getSize(new T.Vector3()))<.14);
 assert(far.index.count<near.index.count*.34,'distant geometry keeps a full crown with fewer boughs');
}
const fallback=new T.MeshStandardMaterial();await dressAlderNeedles(T,fallback);assert(fallback.map.isDataTexture&&fallback.alphaTest>0,'networkless preview');
const data=fallback.map.image.data,A=data.filter((_x,k)=>k%4===3);assert(A.some(x=>x===0)&&A.some(x=>x>200),'cutout keeps leaf edge without a rectangular fallback');
const group=new T.Group(),wood=createFoliage(T,group,{quickArt:true,woodland:true});wood.plant(0,0,-12,'pine',12,16,12,1,new T.Color(0xe3efdb),0);wood.seal();wood.update({position:new T.Vector3()});await wood.photoReady;
const canopies=group.children.filter(c=>c.name?.includes('canopy sprays'));assert(canopies.some(c=>c.geometry===alderConifer(T,0)[1]));assert(canopies.some(c=>c.geometry===alderConifer(T,0,true)[1]));
console.log('Alder material, near/far mesh bounds, geometry budget and woodland integration PASS.');

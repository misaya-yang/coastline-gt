import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderTrees,decodeAlderPines} from '../../../assets/terrain/woodland-v98/alder-pines.mjs';
import {alderGround} from '../../../assets/terrain/alder-ground.mjs';

const assets=new URL('../../../assets/terrain/woodland-v98/',import.meta.url);
async function readMesh(name,tiers,budget){
 const compressed=await readFile(new URL(name,assets));
 assert(compressed.length<budget,`${name} remains within the forest transfer budget`);
 const {buffer,byteOffset,byteLength}=gunzipSync(compressed);
 return decodeAlderPines(T,buffer.slice(byteOffset,byteOffset+byteLength),tiers);
}

const near=await readMesh('pine-detail.bin.gz',2,340*1024);
const distant=await readMesh('pine-far.bin.gz',1,65*1024);
assert.equal(alderTrees.length,6);
for(const [i,form] of alderTrees.entries()){
 let previous=Infinity;
 for(const [tier,[bole,leaves]] of [...near[i],...distant[i]].entries()){
  const triangles=(bole.index.count+leaves.index.count)/3;
  assert(triangles<previous&&triangles<[3400,1750,1200][tier],`${form} LOD ${tier} reduces real geometry`);
  assert(bole.boundingBox.min.y<-.012,`${form} trunk seats beneath the forest floor`);
  const span=leaves.boundingBox.getSize(new T.Vector3());
  assert(span.x>.21&&span.y>.36&&span.z>.21,`${form} retains a volumetric canopy in tier ${tier}`);
  for(const geometry of [bole,leaves]){
   const {position,color,normal}=geometry.attributes;
   assert.equal(color.count,position.count,'the instancing shader receives authored per-vertex tones');
   assert(color.array.every(value=>value>.60&&value<=1));
   assert.equal(normal.count,position.count);
   assert(geometry.index.array.every(index=>index<position.count));
  }
  previous=triangles;
 }
}
// Pine Sapling Medium C used to retain three upper wood shells separated
// from the bole. Check the packed, indexed triangles rather than bounding
// boxes: overlapping shells could still leave an open fork in side view.
const shelter=alderTrees.indexOf('shelter pine');
assert.notEqual(shelter,-1);
for(const [body,shoots] of [...near[shelter],...distant[shelter]]){
 const p=body.attributes.position,idx=body.index.array,leaves=shoots.attributes.position;
 const connected=Array.from({length:p.count},()=>[]);
 const point=i=>new T.Vector3().fromBufferAttribute(p,i);
 const seams=new Map();
 let minArea=Infinity;
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2];
  connected[a].push(b,c);connected[b].push(a,c);connected[c].push(a,b);
  if(Math.max(p.getY(a),p.getY(b),p.getY(c))<=.78)continue;
  minArea=Math.min(minArea,new T.Triangle(point(a),point(b),point(c)).getArea());
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const k=Math.min(u,v)*65536+Math.max(u,v);
   seams.set(k,(seams.get(k)??0)+1);
  }
 }
 const root=idx.find(i=>p.getY(i)<0);
 const stack=[root],stem=new Set(stack);
 while(stack.length){
  for(const next of connected[stack.pop()])if(!stem.has(next)){stem.add(next);stack.push(next);}
 }
 for(const i of idx)if(p.getY(i)>.78)assert(stem.has(i),'all upper wood must be continuous to the buried stem');
 assert(minArea>1e-9,'the upper fork has physical area');
 assert([...seams.values()].every(count=>count<=2),'a tip ring cannot carry duplicate overlapping caps');
 const joints=Array.from(stem,point);
 for(const anchor of [[.022,.718,-.003],[.027,.769,-.007],[.029,.805,-.006]]){
  const root=new T.Vector3(...anchor);
  assert(joints.some(v=>v.distanceTo(root)<1e-5),'the same fork seat survives every LOD');
 }
 // The retained and new photographed tips are each a folded 3 x 3 spray.
 // The centre vertex of the basal row must coincide with a connected ring.
 assert.equal(leaves.count%9,0);
 let terminal=0;
 for(let i=0;i<leaves.count;i+=9){
  if(leaves.getY(i+4)<=.80)continue;
  const butt=new T.Vector3().fromBufferAttribute(leaves,i+1);
  assert(joints.some(v=>v.distanceTo(butt)<1e-5),'an upper needle spray lost its woody attachment');
  terminal++;
 }
 assert(terminal>=6,'the upper crown survives the distance reduction');
}

const surface=new T.MeshStandardMaterial();
alderGround(T,surface);
const source={uniforms:{},fragmentShader:`
 #include <common>
 diffuseColor.rgb=terrainBase*(.90+.17*broadN+.043*fineN);
 #include <lights_physical_fragment>
`};
surface.onBeforeCompile(source);
assert(source.uniforms.alderFloorMap);
assert.equal((source.fragmentShader.match(/uniform sampler2D alderFloorMap/g)??[]).length,1);
assert(!source.fragmentShader.includes('uniform sampler2D alderLitterColor'));
assert(source.fragmentShader.includes('roughnessFactor=mix(roughnessFactor,clamp(surface.b'));
assert(source.fragmentShader.includes('mudNormal'));
console.log('Alder pine and broadleaf LOD, ground contact, vertex tones and soil atlas budgets PASS.');

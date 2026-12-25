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

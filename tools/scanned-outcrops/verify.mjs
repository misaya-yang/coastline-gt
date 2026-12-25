#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../../vendor/three/build/three.module.js';
import {loadScannedOutcrop} from '../../assets/terrain/scanned-outcrops/loader.mjs';
import {coastalSections} from '../../assets/terrain/scanned-outcrops/catalog.mjs';
import {mountGinestreEarlyCliff} from '../../assets/terrain/ginestre-early-cliff.mjs';
import * as coastArt from '../../assets/terrain/ginestre-outcoast.mjs';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';

const fetches=[];
const photos=[];
const T={...THREE,TextureLoader:class{
 async loadAsync(url){
  photos.push(url);
  const bytes=await readFile(new URL(url));
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  return new THREE.Texture();
 }
}};
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async url=>{
  fetches.push(url.pathname);
  return new Response(await readFile(url));
 };
 for(const low of [false,true]){
  const parts=await Promise.all(coastalSections.map(({id})=>loadScannedOutcrop(T,id,{low})));
  assert.equal(new Set(parts.map(part=>part.material)).size,1);
  for(const [index, part] of parts.entries()){
   const pointSize=new THREE.Vector3();
   const {id,geometry,size,triangles,material}=part;
   geometry.boundingBox.getSize(pointSize);
   assert.ok(Math.abs(geometry.boundingBox.min.y)<.05,`${id} metre origin`);
   for(const [axis, span] of pointSize.toArray().entries()){
    assert.ok(Math.abs(span-size[axis])<.12,`${id} dimension ${axis}`);
   }
   assert.equal(geometry.index.count,triangles*3);
   assert.ok(triangles<=(low?1700:6500));
   const position=geometry.getAttribute('position'), normal=geometry.getAttribute('normal');
   const uv=geometry.getAttribute('uv');
   assert.equal(position.count,normal.count);
   assert.equal(position.count,uv.count);
   const v=new THREE.Vector3();
   let meaningfulNormals=0;
   for(let i=0;i<normal.count;i++){
    const u=uv.getX(i), w=uv.getY(i);
    assert.ok(u>=0&&u<=1&&w>=0&&w<=1,`${id} captured UV range`);
    if(v.fromBufferAttribute(normal,i).lengthSq()>.8)meaningfulNormals++;
   }
   assert.ok(meaningfulNormals/normal.count>.995,`${id} normals`);
   assert.ok(material.map&&material.normalMap&&material.roughnessMap===material.aoMap);
   assert.equal(material.map.colorSpace,THREE.SRGBColorSpace);
   assert.equal(material.normalMap.colorSpace,THREE.NoColorSpace);
   assert.equal(material.normalMap.flipY,false);
   const tier=low?'far':'near';
   assert.ok(fetches.some(path=>path.endsWith('/'+coastalSections[index][tier])));
   const worst=Math.max(...Object.values(coastalSections[index][tier+'Error']).map(e=>e.maxM));
   assert.ok(worst<(low ? .18 : .12),`${id} collapse deviates ${worst} m from scan`);
   const repeat=await loadScannedOutcrop(T,id,{low});
   assert.equal(repeat.geometry,geometry);
  }
 }
 assert.equal(fetches.length,6);
 assert.equal(photos.length,6);
 assert.equal((await loadScannedOutcrop(T,'headland')).id,'headland');
 assert.equal((await loadScannedOutcrop(T,'rib')).id,'rib');
 await assert.rejects(()=>loadScannedOutcrop(T,'missing'),RangeError);

 for(const low of [false,true]){
  const scene=new THREE.Scene();
  const track=createTrack(THREE,scene,{circuitId:'ginestre',layout:'grand',quickArt:true});
  const world=createTerrain(THREE,scene,track,{coastArt,quickArt:true,photographicSky:true,low});
  const cape=world.group.children.find(mesh=>mesh.userData.geography==='survey-coastal-chain-levante');
  const kit={track,capes:[cape],groundVertexAt:world.groundVertexAt,low};
  const originalCount=cape.geometry.index.count;
  assert.equal(await mountGinestreEarlyCliff(T,world.group,{...kit,track:{layout:'classic'}}),undefined);
  assert.equal(cape.geometry.index.count,originalCount);

  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),start=new THREE.Vector3();
  const ground=world.group.children.filter(mesh=>mesh.name==='Stratified coastal escarpment / green terraces');
  const path=[];
  for(let station=753;station<=1263;station+=5){
   const {x,y,z}=track.sample(station);
   ray.set(start.set(x,y+18,z),down);
   path.push([x,z,y,ray.intersectObjects([cape,...ground],false)[0]?.point.y]);
  }
  const root=await mountGinestreEarlyCliff(T,world.group,kit);
  const slope=root.children.find(mesh=>mesh.name==='Ginestre / carved Levante flysch and talus');
  const aprons=root.children.filter(mesh=>mesh.name==='Ginestre / Levante talus apron');
  assert.ok(slope&&aprons.length>0);
  const triangles=root.children.reduce((total,mesh)=>total+mesh.geometry.index.count/3,0);
  assert.ok(triangles<(low?5200:70000));
  for(const apron of aprons){
   const {position,uv,coastalHabitat}=apron.geometry.attributes;
   assert.equal(position.count,uv.count);
   assert.equal(position.count,coastalHabitat.count);
  }
  assert.equal(slope.material,cape.material);
  assert.ok(cape.geometry.index.count<originalCount);
  const {position,levanteScan}=slope.geometry.attributes;
  assert.ok(slope.geometry.getAttribute('coastalApronUV').count===position.count);
  assert.ok(levanteScan.array.filter(weight=>weight>.20).length>(low?30:300));
  assert.ok(position.array.every(Number.isFinite));
  for(const [x,z,y,before] of path){
   ray.set(start.set(x,y+18,z),down);
   const after=ray.intersectObjects([cape,slope,...ground,...aprons],false)[0]?.point.y;
   assert.ok(before===undefined&&after===undefined||Math.abs(before-after)<.0001,`lane clearance ${x}, ${z}`);
  }
 }
}finally{globalThis.fetch=originalFetch;}
console.log('Three coastal scan sections, six metre-space meshes, shared PBR maps and tier cache verified. Levante source relief, triangle budget and classic/long-line lane clearance verified.');

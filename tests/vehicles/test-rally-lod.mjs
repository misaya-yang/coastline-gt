import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../../vendor/three/build/three.module.js';
import {createRivalCars} from '../../src/vehicles/rival-cars.mjs';
const real=globalThis.fetch;const fetched=[];const loadImage=[];
class OfflineTexture extends THREE.TextureLoader{async loadAsync(url){loadImage.push(url);const bytes=await readFile(new URL(url));assert.equal(bytes.subarray(8,12).toString(),'WEBP');return new THREE.Texture()}}
const T={...THREE,TextureLoader:OfflineTexture};let failure=false;
globalThis.fetch=async(url)=>{const u=new URL(url);assert.equal(u.protocol,'file:');fetched.push(u.pathname);return failure?new Response('',{status:404}):new Response(await readFile(u))};
try{
 const scene=new T.Scene(),cars=[{id:0},{id:1},{id:2}],rig=createRivalCars(T,scene,cars);
 assert.equal(await rig.setRallyCourse('akina'),false);assert.equal(fetched.length,0);assert.equal(loadImage.length,0);
 failure=true;assert.equal(await rig.setRallyCourse('bayin'),false);assert.equal(scene.getObjectByName('Bayin grid | coupe_basalto'),undefined);
 failure=false;const pending=rig.setRallyCourse('bayin');assert.equal(await rig.setRallyCourse('coast'),false);
 assert.equal(await pending,true);const ids=['coupe_basalto','hatchback_agata','wagon_chapada'];
 assert.ok(ids.every(id=>!scene.getObjectByName('Bayin grid | '+id).visible));
 const count=fetched.length;assert.equal(await rig.setRallyCourse('bayin'),true);assert.equal(fetched.length,count);rig.setVisible(true);
 let ps=cars.map(({id})=>({id,state:{x:id*3,y:0,z:0,yaw:0,speed:10,steer:.25,brake:0}}));rig.update(ps,1/60);
 ps.forEach(s=>{s.state.z+=.16;s.state.brake=1;});rig.update(ps,1/60);
 for(const [i,id] of ids.entries()){
  const g=scene.getObjectByName('Bayin grid | '+id);assert.equal(g.visible,true);g.updateMatrixWorld(true);
  assert.equal(g.children.length,5);const [skin,...wheels]=g.children;assert.equal(skin.children.length,2);assert.ok(skin.children[1].material.emissiveIntensity>1);
  assert.ok(wheels.every(w=>Math.abs(w.children[0].rotation.x)>.1));assert.ok(wheels.filter(w=>w.position.z>0).every(w=>Math.abs(w.rotation.y)>.2));assert.ok(wheels.filter(w=>w.position.z<0).every(w=>w.rotation.y===0));
  const plane=g.parent;assert.equal(plane.children.find(o=>o.isInstancedMesh).visible,false);assert.equal(plane.children[1].visible,false);
  for(const w of wheels){w.rotation.set(0,0,0);w.children[0].rotation.set(0,0,0)}
  g.updateWorldMatrix(true,true);const dim=new T.Box3().setFromObject(g).getSize(new T.Vector3());
  assert.ok(Math.abs(dim.x-1.7)<.003&&Math.abs(dim.z-4.06)<.003,JSON.stringify([id,dim.toArray()]));
 }
 await rig.setRallyCourse('forest');assert.ok(ids.every(id=>!scene.getObjectByName('Bayin grid | '+id).visible));
 assert.ok(scene.getObjectByName('Rival | 1').children[0].children[1].visible);console.log('PASS: zero non-Bayin requests; failure keeps fallback; late fetch cannot re-enable an inactive course; distinct 3× sprung bodies/4 steer-spin wheel pivots/brakes; 4.06×1.70 m fits; all other maps restore existing opponents.');
}finally{globalThis.fetch=real}

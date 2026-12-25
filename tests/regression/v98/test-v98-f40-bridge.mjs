import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadF40} from '../../../assets/cars/f40/loader.mjs';
import {loadPanels} from '../../../assets/cars/f40/coachwork.mjs';
import {decodeAero} from '../../../src/workshop/aero.mjs';

const TAIL=8;
const material=new T.MeshBasicMaterial({side:T.DoubleSide});
const rig=await loadF40(T);
const base=new T.Group(), high=new T.Group();
rig.mount('body',base);
rig.mount('body',high);
(await loadPanels(T))({model:'f40',root:high});

function shell(root){
 const meshes=root.children.filter(mesh=>mesh.geometry?.userData.f40Panel===TAIL);
 assert.equal(meshes.length,1,'the wing replaces the old painted section without a second draw');
 return new T.Mesh(meshes[0].geometry,material);
}

function section(mesh,x,z){
 const ray=new T.Raycaster(new T.Vector3(x,1.35,z),new T.Vector3(0,-1,0),0,.30);
 return ray.intersectObject(mesh,true).map(hit=>hit.point.y);
}

for(const [low,root] of [[true,base],[false,high]]){
 const clip=shell(root);
 const [top,bottom]=section(clip,.011,-2.018);
 assert(top-bottom>.039&&top-bottom<.052,'the crossbar has a full rounded airfoil section');
 assert.equal(section(clip,.011,-1.902).length,2,'the forward nose has an upper and lower surface');
 const [trailingTop,trailingBottom]=section(clip,.011,-2.155);
 assert(trailingTop-trailingBottom>.014&&trailingTop-trailingBottom<.024,'the molded section tapers to a small return');
 for(const sign of [-1,1]){
  for(const x of [.698,.7077,.7083,.717]){
   const hits=section(clip,x*sign,-1.981);
   assert.equal(hits.length,2,'the two skins meet across each bridge joint');
  }
 }
 const opening=new T.Raycaster(new T.Vector3(0,.975,-2.50),new T.Vector3(0,0,1),0,.55);
 assert.equal(opening.intersectObject(clip).length,0,'the air gap over the engine cover remains open');

 const file=new URL(`../../../assets/workshop/aero/f40${low?'-low':''}.bin.gz`,import.meta.url);
 const fileBytes=gunzipSync(await readFile(file));
 const {decoded}=decodeAero(T,fileBytes.buffer.slice(fileBytes.byteOffset,fileBytes.byteOffset+fileBytes.byteLength));
 for(const variant of ['street','track','drift','rally']){
  const parts=new T.Group();
  for(const {geometry} of decoded.get(variant))parts.add(new T.Mesh(geometry,material));
  for(const x of [-.62,.011,.62]){
   const [upper,lower]=section(clip,x,-2.091);
   const [tip,foot]=section(parts,x,-2.091);
   assert(tip>upper+.005&&foot<upper-.003&&foot>lower-.001,`${variant}: the rear lip embeds in the molded wing`);
  }
 }
}
console.log('F40 dual-LOD molded bridge maintains its continuous joints, open aperture and four fitted add-ons.');

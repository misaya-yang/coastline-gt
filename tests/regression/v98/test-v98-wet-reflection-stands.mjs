import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {filmStands} from '../../../src/render/film-stands.mjs';
import {terrainTile} from '../../../assets/terrain/coastal-scans.mjs';
import {loadAerialTerrain} from '../../../assets/terrain/aerial-terrain.mjs';

// These are live LOD bins. Never render trees that the driver has retired,
// or disturb the shared buffers the shadow and main camera still need.
const scene=new T.Scene(),parent=new T.Group(),layer=26;
const tree=new T.InstancedMesh(new T.BoxGeometry(1,6,1),new T.MeshStandardMaterial(),6);
parent.position.set(0,0,-10);
scene.add(parent);
parent.add(tree);
const view=new T.PerspectiveCamera(65,1.6,.1,3000);
for(const [i,[x,z]] of [[0,-300],[1,-27],[230,-2],[0,-132],[0,80],[0,-4]].entries()){
 tree.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,z));
 tree.setColorAt(i,new T.Color(i/10,.12,.45));
}
tree.count=5;
scene.updateMatrixWorld();
const matrix=tree.instanceMatrix.array.slice(),color=tree.instanceColor.array.slice();
const live=filmStands(T,scene,layer);
live.register(tree);
live.mount();
const secondary=scene.children.find(m=>m.isInstancedMesh);
assert.ok(secondary&&!secondary.visible&&!secondary.layers.test(view.layers));
assert.ok(secondary.layers.isEnabled(layer)&&!tree.layers.isEnabled(layer));
live.update(view);
assert.equal(secondary.count,2);
assert.deepEqual(secondary.matrixWorld,parent.matrixWorld);
const kept=new T.Matrix4();
secondary.getMatrixAt(0,kept);
assert.equal(kept.elements[14],-27);
assert.equal(secondary.instanceColor.array[3],color[9]);
live.hide();
assert.equal(secondary.visible,false);
view.rotateY(Math.PI);
view.updateMatrixWorld();
live.update(view);
assert.equal(secondary.count,1);
secondary.getMatrixAt(0,kept);
assert.equal(kept.elements[14],80);
parent.visible=false;
live.update(view);
assert.equal(secondary.visible,false);
assert.deepEqual(tree.instanceMatrix.array,matrix);
assert.deepEqual(tree.instanceColor.array,color);
assert.equal(tree.count,5);
live.dispose();
assert.deepEqual(scene.children,[parent]);

// Test orientation and colour conversion on a repeating geologic tile.
// A fresh texture is needed if a disposed atlas is later remounted.
const prior=new Map(['Image','location','document','fetch','createImageBitmap'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
try{
 let closed=0,loaded=0;
 const bitmap=()=>({width:32,height:32,close(){closed++;}});
 Object.assign(globalThis,{
  Image:class {},document:{createElementNS(){}},location:{protocol:'http:'},
  async fetch(url){assert.ok(url.href.includes('/assets/terrain/regions/'));loaded++;return new Response(new Blob());},
  async createImageBitmap(blob,opts){
   assert.deepEqual(opts,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
   return bitmap();
  }
 });
 const a=await loadAerialTerrain(T,'alpine');
 assert.equal(a,await loadAerialTerrain(T,'alpine'));
 assert.equal(loaded,1);
 assert.equal(a.wrapT,T.RepeatWrapping);
 assert.equal(a.colorSpace,T.SRGBColorSpace);
 a.dispose();a.dispose();
 assert.equal(closed,1);
 const b=await loadAerialTerrain(T,'alpine');
 assert.notEqual(a,b);
 const relief=await terrainTile(T,'regions/alpine-relief.webp',false);
 assert.equal(relief.colorSpace,T.NoColorSpace);
 b.dispose();relief.dispose();
 assert.equal(closed,3);
 globalThis.createImageBitmap=async()=>{throw Error('Bitmap options unavailable');};
 const fallback=await terrainTile({...T,TextureLoader:class{load(_url,ok){ok(new T.Texture());}}},'regions/alpine-relief.webp',false);
 assert.equal(fallback.wrapS,T.RepeatWrapping);
 assert.equal(fallback.flipY,true);
}finally{
 for(const [k,value] of prior)if(value)Object.defineProperty(globalThis,k,value);else delete globalThis[k];
}
console.log('Wet-road stand culling, terrain decode orientation, fallback and lifetime verified.');

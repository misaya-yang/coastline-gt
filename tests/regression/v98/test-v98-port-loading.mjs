import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../../../vendor/three/build/three.module.js';
import {paintRegion} from '../../../assets/terrain/region-light.mjs';
import {applyEstuaryGround} from '../../../assets/terrain/estuary-landform.mjs';
import {startHeadlandSurvey} from '../../../assets/terrain/estuary-extension.mjs';
import {lightWorkingQuays} from '../../../assets/terrain/port-industrial/quay-light.mjs';

const T={...THREE,TextureLoader:class {
 load(url,done){queueMicrotask(()=>done(new THREE.Texture()));}
}};
const material=()=>new T.MeshStandardMaterial();
async function apron(docksFirst){
 const ground=material(),glass=material(),concrete=material();
 let finish;
 function docks(){
  finish=lightWorkingQuays(T,new T.Group(),{glass,concrete});
  assert(glass.quayRoofs?.isTexture&&glass.quayRoofs===concrete.quayRoofs);
  assert.equal(ground.quayRoofs,undefined);
 }
 if(docksFirst)docks();
 await paintRegion(T,'city',ground,{});
 if(!docksFirst)docks();
 applyEstuaryGround(ground);
 finish(ground);
 finish(ground);
 const shader={...T.ShaderLib.standard,uniforms:{}};
 ground.onBeforeCompile(shader);
 assert.equal(shader.uniforms.quayRoofs.value,glass.quayRoofs);
 assert.equal(shader.fragmentShader.match(/uniform sampler2D quayRoofs;/g)?.length,1);
 assert.match(shader.fragmentShader,/vec3 portColor=/);
 assert.match(shader.fragmentShader,/outgoingLight\*=1\.-contact/);
 assert.match(ground.customProgramCacheKey(),/shipway\/quay-contact$/);
 glass.quayRoofs.dispose();
 return [ground.customProgramCacheKey(),shader.fragmentShader];
}
assert.deepEqual(await apron(true),await apron(false),'The same ground program survives both arrival orders');

// A busy harbour may take longer to start than the optional survey grace
// period. Only start that grace clock when the working parcels have settled.
const original={fetch:globalThis.fetch,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
try{
 let pending,signal;
 globalThis.fetch=async(url,options)=>{
  assert(url.pathname.endsWith('/bayin-survey95.bin.gz'));
  signal=options.signal;
  return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 };
 globalThis.setTimeout=(fn,ms)=>pending={fn,ms};
 globalThis.clearTimeout=id=>{if(id===pending)pending=undefined;};
 const finish=startHeadlandSurvey();
 assert.equal(pending,undefined);
 assert.equal(signal.aborted,false);
 const waiting=finish();
 assert(pending.ms>0&&pending.ms<=300,'A delayed view cannot consume the main terrain deadline');
 pending.fn();
 assert.equal(await waiting,null);
 assert(signal.aborted,'The late request is cancelled');
 assert.equal(pending,undefined);
 globalThis.fetch=async url=>new Response(await readFile(url));
 const fast=startHeadlandSurvey();
 assert.equal(typeof await fast(),'function','An available relief grid still wins');
 assert.equal(pending,undefined);
}finally{Object.assign(globalThis,original);}
console.log('Port material order and independently bounded headland survey verified');

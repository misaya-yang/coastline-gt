import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installUnsealedFinish} from '../../../assets/track/asphalt/unsealed.mjs';
import {installRegionalAsphalt} from '../../../assets/track/asphalt/regional.mjs';

const track=createTrack(T,new T.Scene(),{circuitId:'bayin',quickArt:true});
globalThis.Image=class {};
// The browser condition enables the real high-detail scan path. The loader
// resolves local fixture textures without downloading or rendering anything.
const runtime={...T,TextureLoader:class {
 load(url,ready){queueMicrotask(()=>ready(new T.Texture()));}
}};
try{
 const shoulder=track.root.children.find(o=>o.userData.verge).material;
 shoulder.map=new T.Texture();shoulder.map.name='shoulder-gravel.webp';
 await installRegionalAsphalt(runtime,track).ready;
 const compactionTerms=[];
 for(const compact of [false,true]){
  const material=new T.MeshStandardMaterial();
  material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor=.8;');};
  installUnsealedFinish(T,material,track,compact);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader,null);
  const code=shader.fragmentShader;
  assert.equal(shader.uniforms.edgeMeasured.value,1);
  const sample=code.indexOf('diffuseColor.rgb=gradedRoadEdge(');
  const use=code.indexOf('roughnessFactor=mix(roughnessFactor,edgeRelief.b');
  assert(sample>0&&use>sample&&use>code.indexOf('roughnessFactor=mix(roughnessFactor,.88-.087*wetSediment'),
   'the measured edge roughness must follow the gravel survey and the last packing adjustment');
  const rut=code.indexOf('rutWater=wetSediment*');
  const wet=code.indexOf('if(wetSediment>0.)');
  assert(wet>use&&rut>wet,
   'rut water is conditional on rain and follows the final gravel scan');
  assert(code.indexOf('mix(packing,')>rut&&code.includes(',rutWater)));'),
   'pooled water smooths the normal after compaction');
  compactionTerms.push(Number(code.match(/float level=seep-voids\+([\d.]+)\*wheelPath/)?.[1]));
 }
 assert(compactionTerms[0]>0&&compactionTerms[0]<compactionTerms[1],
  'a compacted wheel rut should retain more water than loose gravel');
}finally{delete globalThis.Image;}

import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import * as Three from '../../../vendor/three/build/three.module.js';
import {surfaceMaterial} from '../../../src/world/mesa/surface.mjs';

class LocalTextures {
 async loadAsync(url){
  assert(existsSync(new URL(url)),url);
  const map=new Three.Texture();
  map.userData.source=url;
  return map;
 }
}
const T={...Three,TextureLoader:LocalTextures};
for(const low of [false,true]){
 const wet=low;
 const contact={map:new T.Texture(),rect:new T.Vector4()};
 const mat=await surfaceMaterial(T,contact,{low,wet});
 const shader={
  uniforms:{},
  vertexShader:'#include <begin_vertex>',
  fragmentShader: ['color_fragment','roughnessmap_fragment','normal_fragment_maps','aomap_fragment']
   .map(chunk=>'#include <'+chunk+'>').join('\n')
 };
 mat.onBeforeCompile(shader);
 const colour=shader.uniforms.mesaRock.value,relief=shader.uniforms.mesaRockNR.value;
 const suffix=low?'-lo.webp':'.webp';
 assert(colour.userData.source.endsWith('cliff-side-colour'+suffix));
 assert(relief.userData.source.endsWith('cliff-side-relief'+suffix));
 assert.equal(colour.colorSpace,T.SRGBColorSpace);
 assert.equal(relief.colorSpace,T.NoColorSpace);
 assert.equal(relief.wrapS,T.RepeatWrapping);
 assert(shader.fragmentShader.includes('mesaP/1.8'));
 assert(shader.fragmentShader.includes('transpose(rockTurn)*(rx.rg'));
 assert(shader.fragmentShader.includes('texture2D(mesaScree,transpose(roll)*fans/13.7'));
 assert(!shader.fragmentShader.includes('fineRock'));
 assert(!shader.fragmentShader.includes('dFdx(h)*u+dFdy(h)*v'),'no per-quad screen derivative emboss on the cliff');
 assert(shader.fragmentShader.includes('beddingSlope(mesaCavities')&&shader.fragmentShader.includes('bedSlope*landUse'));
 assert(shader.fragmentShader.includes('mesaLuma(meanJoint)'),'local erosion contrast survives an overcast sky');
 assert.equal(!!mat.defines.MESA_COMPACT,low);
 assert.equal(!!mat.defines.MESA_WET,wet);
}
console.log('Mesa wall and apron surfaces use registered photo material channels on both quality tiers.');

import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {localReflections} from '../../../src/render/reflections.mjs';

const renderer={coordinateSystem:T.WebGLCoordinateSystem,extensions:{has:name=>name==='EXT_color_buffer_float'}};

function compiledProbe(model,name,coat,transparent){
 const scene=new T.Scene(),root=new T.Group();
 const material=new T.MeshPhysicalMaterial({name,clearcoat:coat,transparent});
 root.add(new T.Mesh(new T.BoxGeometry(),material));scene.add(root);
 const probe=localReflections(T,renderer,scene,{root,model},{regional:true});
 const shader={fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 material.onBeforeCompile(shader,renderer);
 const key=material.customProgramCacheKey();
 assert.equal(probe.localSky,shader.uniforms.mesaProbe.value,'the road borrows the moving paint cube');
 probe.dispose();
 assert(shader.uniforms.mesaProbe,'the regional reflection is present');
 return {shader:shader.fragmentShader,key};
}

const {shader,key}=compiledProbe('f40','material',1,false);
const tap=shader.indexOf('vec3 local=textureLod(mesaProbe,reflectVec,blur).rgb;');
const guard=shader.indexOf('if(any(isnan(local))||any(isinf(local)))local=envMapColor.rgb*max(.45,envMapIntensity);');
const blend=shader.indexOf('envMapColor.rgb=mix(envMapColor.rgb,local/max(.45,envMapIntensity),closeLobe);');
assert(tap>=0&&guard>tap&&blend>guard,'discard a non-finite F40 paint tap before mixing with the sky lobe');
assert(key.includes('|f40-finite-paint'));

for(const material of [
 ['f40','F40_Window',0,true],
 ['r8','r8 / coat',1,false],
]){
 const other=compiledProbe(...material);
 assert(!other.shader.includes('isnan(local)')&&!other.key.includes('|f40-finite-paint'));
}
console.log('F40 paint falls back to its sky lobe for an invalid local reflection tap.');

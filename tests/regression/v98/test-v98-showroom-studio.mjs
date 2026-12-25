import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeProbe} from '../../../assets/lighting/automotive-light.mjs';
import {createStudioAreaShadow,studioShadowSamples} from '../../../assets/lighting/studio/area-shadow.mjs';

const panels=[
  {center:[-2,5.7,.7],width:4.16,length:8.35,tilt:.92},
  {center:[3.5,4.3,-2],width:1.9,length:6.52,tilt:-1.14}
];
for(const small of [false,true]){
  const samples=studioShadowSamples(panels,small);
  assert.equal(samples.length,small?10:22);
  assert(Math.abs(samples.reduce((weight,sample)=>weight+sample.weight,0)-1)<1e-12);
  for(const [index,{position}] of samples.entries()){
    const panel=panels[index<samples.length-4?0:1];
    const normalized=(position[0]-panel.center[0])/panel.width;
    assert(Math.abs(normalized)<.5);
    assert(Math.abs(position[2]-panel.center[2])<panel.length/2);
    assert(Math.abs(position[1]-panel.center[1]-panel.tilt*normalized)<1e-12);
  }
}

const framebuffer=new T.WebGLRenderTarget(33,33);
const renderHistory=[],renderer={
  autoClear:true,shadowMap:{enabled:true},target:framebuffer,color:new T.Color(0x222022),alpha:.17,
  clear(){},getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},
  getClearColor(out){return out.copy(this.color);},getClearAlpha(){return this.alpha;},
  setClearColor(color,alpha){this.color.set(color);this.alpha=alpha;},
  render(scene){renderHistory.push(scene.children.length);}
};
const originalColor=renderer.color.getHex();
const occlusion=createStudioAreaShadow(T,renderer,panels,true);
const root=new T.Group(),geometry=new T.BoxGeometry(2,1.33,4.5);
const body=new T.MeshBasicMaterial();
const glass=new T.MeshBasicMaterial({opacity:.29,transparent:true});
root.add(new T.Mesh(geometry,body),new T.Mesh(geometry,glass));
const hidden=new T.Mesh(geometry,body);hidden.visible=false;root.add(hidden);
occlusion.bake(root);
assert.equal(occlusion.active.value,1);
assert.equal(renderHistory.length,20);
assert(renderHistory.every(n=>n===1),'visible opaque geometry in every finite-light pass');
assert.equal(renderer.getRenderTarget(),framebuffer);
assert.equal(renderer.color.getHex(),originalColor);
assert.equal(renderer.getClearAlpha(),.17);
assert.equal(renderer.autoClear,true);
assert.equal(renderer.shadowMap.enabled,true);
occlusion.bake(null);
assert.equal(occlusion.active.value,0);
assert.equal(renderHistory.length,20);
occlusion.dispose();

const hdr=await readFile(new URL('../../../assets/lighting/studio/studio-small-09.rgbe.gz',import.meta.url));
assert.equal(createHash('sha256').update(hdr).digest('hex'),'395d2708af4412db834b395a612e63108d892c3e8e5c1fc5e041ef7c66de5297');
const radiance=decodeProbe(T,gunzipSync(hdr));
assert.equal(radiance.image.width,512);
assert.equal(radiance.image.height,256);
assert.equal(radiance.mapping,T.EquirectangularReflectionMapping);
assert(radiance.image.data.some(value=>value>0x3c00),'bright panels retain values above one');
console.log('Studio: finite panel coverage, opaque geometry projection, renderer state, mobile budget, and complete linear HDR payload.');

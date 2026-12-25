import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadF40} from '../../../assets/cars/f40/loader.mjs';
import {loadPanels,readPanels} from '../../../assets/cars/f40/coachwork.mjs';
import {vehicleStream} from '../../../assets/cars/geometry-stream.mjs';

const kit=await loadF40(T),base=new T.Group(),detail=new T.Group();
kit.mount('body',base);
kit.mount('body',detail);
function panels(root){
 return root.children.filter(o=>o.geometry?.userData.f40Panel!==undefined);
}
const original=panels(base).map(o=>o.geometry);
const install=await loadPanels(T);
assert.equal(original.length,2);
install({root:detail,model:'f40'});
assert.equal(panels(detail).length,2);
const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
panels(detail)[0].material.onBeforeCompile(shader);
assert(shader.vertexShader.includes('normalMatrix*panelDirection'));
assert(shader.fragmentShader.includes('dot(aperture,directionalLights'));
for(const [id,o] of panels(detail).entries()){
 const g=o.geometry,baseGeo=original[id];
 assert.notEqual(g,baseGeo);
 assert.equal(panels(base)[id].geometry,baseGeo,'the existing low mesh stays in the cache');
 const {position,normal,panelAccess,panelDirection}=g.attributes;
 assert(g.index.count>baseGeo.index.count);
 assert.equal(position.count,panelDirection.count);
 assert.equal(position.count,panelAccess.count);
 assert.equal(panelAccess.normalized,true);
 assert.equal(normal.normalized,true);
 assert.equal(g.boundingBox.min.distanceTo(baseGeo.boundingBox.min)<.004,true);
 assert(g.boundingBox.max.distanceTo(baseGeo.boundingBox.max)<.004);
 const v=new T.Vector3();
 let openings=0,hooded=0;
 for(let i=0;i<position.count;i++){
  assert(Math.abs(v.fromBufferAttribute(panelDirection,i).length()-1)<.012);
  assert(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<.001);
  if(panelAccess.getX(i)>.96)openings++;
  if(panelAccess.getX(i)<.46)hooded++;
 }
 assert(hooded>50&&openings>500,'both deep apertures and exposed clearcoat have been sampled');
}
const bytes=await vehicleStream(new URL('../../../assets/cars/f40/coachwork.bin.gz',import.meta.url),2500000);
assert.throws(()=>readPanels(T,bytes.subarray(0,bytes.length-3)),/Incomplete/);
assert.throws(()=>readPanels(T,new Uint8Array(50)),/header/);
console.log('F40 Blender panels retain the low mesh, body extents, directional aperture and chassis interface.');

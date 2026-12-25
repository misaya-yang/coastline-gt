import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {sampleIrradiance} from '../../../src/render/ground-bounce.mjs';
import {projectSurveyClouds} from '../../../src/render/cloud-cover.mjs';
import {banks,showerSource,rainCeiling} from '../../../src/weather/rain-banks.mjs';
import {regionalAir} from '../../../src/weather/regional-rain.mjs';
import {rainfall} from '../../../src/weather/rainfall.mjs';

// The two bands of the volume hold energy and its first directional
// moment. Verify in physical space with two known light fields.
const n=112,slices=18,split=4*slices*n*n;
const table=new Float32Array(2*split);
for(let y=0;y<slices;y++)for(let z=0;z<n;z++)for(let x=0;x<n;x++){
 const k=(y*n*n+z*n+x)*4,level=(x+.5)/n+(z+.5)*2/n+(y+.5)*3/slices;
 table.set([level,level,level,1],k);table.set([0,level*.5,0,1],split+k);
}
const p=new T.Float32BufferAttribute([5,5,5,5,5,5,3,4,7,-12,0,3],3);
const up=new T.Float32BufferAttribute([0,1,0,0,-1,0,0,1,0,0,1,0],3);
const at=sampleIrradiance(table,new T.Vector3(),new T.Vector3(.1,.1,.1),p,up);
assert(Math.abs(at[0]-1.5)<1.e-6);
assert(Math.abs(at[3])<1.e-6,'back of receiving surface');
assert(Math.abs(at[6]-.5*(.3+1.4+1.2))<1.e-6,'trilinear weights in all three directions');
assert.equal(at[9],0,'no edge clamp spill onto the outer horizon');

const root=new T.Group();
for(const key of ['alpineSurveyWeight','basinHorizon']){
 const geometry=new T.BufferGeometry();
 geometry.setAttribute(key,new T.BufferAttribute(new Float32Array(p.count),1));
 geometry.setAttribute('position',p);
 root.add(new T.Mesh(geometry,new T.MeshStandardMaterial()));
}
const projected=projectSurveyClouds(T,root,{
 offset:new T.Vector3(0,0,.1),coordinates:new T.Vector2(0,0),
 texture:new T.DataTexture(Uint8Array.of(0,50,100,150),2,2,T.RedFormat)
});
assert.equal(projected.size,2);
for(const o of root.children)assert.equal(o.geometry.attributes.surveyCloud.array[0],75);
assert.equal(root.children[0].geometry.attributes.surveyCloud,root.children[1].geometry.attributes.surveyCloud);

for(const id of Object.keys(banks))for(const low of [false,true]){
 const system=regionalAir(id,low,{T});
 const track={circuitId:id,length:2000,sample:s=>({x:s,y:12,z:1})};
 const scene=new T.Scene();
 const clock=system.uniforms.mesaWeatherClock;
 rainfall(T,scene,low,track,{bankClock:clock});
 const rain=scene.getObjectByName('Weather / wind-driven rainfall');
 const layers=rain.geometry.getAttribute('midAir');
 assert(layers.array.includes(1)&&layers.array.includes(0)&&rain.material.depthTest);
 assert.deepEqual(rain.material.uniforms.windXZ.value.toArray(),banks[id].wind);
 if(!banks[id].front)continue;
 const source=showerSource(id),sky=rainCeiling(id,low);
 const air=system.code('return mix(surface,air,f);');
 for(const view of [air,sky,rain.material.vertexShader])assert(view.includes(source));
 assert(air.includes('rainPath(mix(surface,air,f),ray)'));
 assert(sky.includes('rainPath(deck,d*reach)'));
 system.update(3.2);
 assert.equal(rain.material.uniforms.mesaWeatherClock.value,3.2);
}
console.log('Shared survey lighting, terrain-space colour return and six regional rainfall fields verified.');

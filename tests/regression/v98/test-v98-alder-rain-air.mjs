import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderAirLayer,alderCloudCeiling,alderHorizon,buildAlderAirField} from '../../../assets/terrain/alder-atmosphere.mjs';
import {regionalAir} from '../../../src/weather/regional-rain.mjs';
import {installHeightAtmosphere} from '../../../src/render/height-atmosphere.mjs';

const track={circuitId:'forest',length:890,sample(s){return {x:s-445,z:.22*(s-445)+12,y:14};}};
function ground(x,z){
 const creek=12+.22*x+36*Math.sin(.0091*x);
 const distance=(z-creek)/100;
 return 12+59*(1-Math.exp(-distance*distance));
}
const trees=[{x:0,z:42,height:26,width:24},{x:10,z:49,height:24,width:21}];
const basin=buildAlderAirField(track,ground,trees);
const empty=buildAlderAirField(track,ground,[]);
const wet=basin.sample(0,12),drained=basin.sample(0,162);
const stand=basin.sample(0,42),bare=empty.sample(0,42);
assert(basin.data.byteLength===96*96*4);
assert(buildAlderAirField(track,ground,trees,{low:true}).data.byteLength===64*64*4);
assert(wet.drainage>drained.drainage+.45,'low valley retains moisture after rain');
assert(stand.cover>bare.cover+.25&&stand.open<bare.open-.12,'trees alter local exposure');
assert(Math.abs(wet.ground-ground(0,12))<2.2&&Math.abs(drained.ground-ground(0,162))<2.2);
const puddleMist=alderAirLayer(wet,wet.ground+2,.5);
assert(puddleMist.extinction>alderAirLayer(drained,drained.ground+2,.5).extinction*1.8);
assert(puddleMist.bank>alderAirLayer(wet,wet.ground+33,.5).bank*3.6);
assert(alderAirLayer(stand,stand.ground+2,.5).light<alderAirLayer(bare,bare.ground+2,.5).light);
assert(alderAirLayer(drained,134,.8).cloud>alderAirLayer(drained,38,.8).cloud+.3);

for(const low of [false,true]){
 const scene=new T.Scene(),terrain={air:regionalAir('forest',low,{T,track})};
 const material=new T.MeshStandardMaterial();
 scene.add(new T.Mesh(new T.BoxGeometry(),material));
 const air=installHeightAtmosphere(T,scene,terrain,track,{weather:'rain'});
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const compiled={vertexShader,fragmentShader,uniforms:{}};
 material.onBeforeCompile(compiled,null);
 assert.equal(compiled.uniforms.alderFieldReady.value,0);
 assert(compiled.uniforms.alderField.value.isDataTexture);
 assert(compiled.fragmentShader.includes('texture2D(alderField'));
 assert(!compiled.fragmentShader.includes('p.y-=cameraPosition.y'));
 assert(compiled.fragmentShader.includes('air=toneMapping(air)'));
 assert(compiled.fragmentShader.includes(low?'if(range>64.)':'if(range>52.)'));
 const sky=compiled.uniforms.coastAirSky.value;
 assert.deepEqual(sky.toArray(),alderHorizon);
 terrain.air.configure(T,basin);
 terrain.air.update(9.4);
 assert(compiled.uniforms.alderField.value.image.data===basin.data);
 assert.equal(compiled.uniforms.alderFrontClock.value,9.4);
 assert.equal(compiled.uniforms.alderFieldReady.value,1);
 assert.equal(air.inspect().drawsAdded,0);
 assert(alderCloudCeiling.includes('alderFront')&&alderCloudCeiling.includes('alderSkyHorizon'));
 air.dispose();compiled.uniforms.alderField.value.dispose();
}
const alpine=regionalAir('alpine',false);
assert(!Object.hasOwn(alpine.uniforms,'alderField'));
// The mountain column used to rise with the route. Its cloud base now
// stays in the valley coordinate frame, independently of Alder's canopy.
const mountain=alpine.code('float f=1.-exp(-clamp(tau,0.,12.));return mix(surface,air,f);');
assert(mountain.includes('float bottom=showerBase+')&&mountain.includes('rainPath(mix(surface,air,f),ray)'));
assert(!mountain.includes('p.y-=cameraPosition.y')&&!mountain.includes('alderVolume'));
console.log('PASS Alder watershed air field, canopy exposure, late GLSL uniforms, and regional isolation');

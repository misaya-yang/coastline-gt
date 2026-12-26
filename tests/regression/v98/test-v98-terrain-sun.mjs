import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bakeSkyVisibility} from '../../../src/render/sky-visibility.mjs';
import {installHeightAtmosphere} from '../../../src/render/height-atmosphere.mjs';
import {celestialDirection} from '../../../assets/lighting/sky/registered-light.mjs';
import {regionalPlateFile,solarRegistration} from '../../../assets/lighting/sky/regional-sky.mjs';

// A ridge more than a kilometre away can clip out of the local chart in
// either depth or elevation. Test memory layout and actual projection,
// including the low-angle port sun, rather than counting shader strings.
for(const weather of ['clear','rain','fog']){
 const scene=new T.Scene(),group=new T.Group(),sun=new T.DirectionalLight();
 const terrain={group,sun,sky:{material:{uniforms:{}},userData:{photographicSky:true}}};
 const track=createTrack(T,null,{circuitId:'city',layout:'grand',quickArt:true});
 track.root=new T.Group();
 scene.add(group,track.root);
 sun.position.fromArray(celestialDirection('city')).multiplyScalar(124);
 const wall=new T.Mesh(new T.BoxGeometry(260,150,60),new T.MeshStandardMaterial());
 const sign=new T.Mesh(new T.BoxGeometry(1,2,.08),new T.MeshStandardMaterial());
 wall.position.set(1200,140,400);
 group.add(wall,sign);
 const passes=[],cells=new Set(),before=new T.WebGLRenderTarget(1,1);
 let target=before;
 const renderer={capabilities:{maxTextureSize:4096},autoClear:true,
  getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},clear(){},
  render(s,cam){
   const v=target.viewport.toArray().map(x=>x/1024);
   for(let i=v[0];i<v[0]+v[2];i++)for(let j=v[1];j<v[1]+v[3];j++){
    assert.ok(!cells.has(i+4*j),'disjoint shadow tiles');
    cells.add(i+4*j);
   }
   passes.push({v,cam,count:s.children.filter(o=>cam.layers.test(o.layers)).length});
  }};
 scene.fog=new T.FogExp2(0x8699aa,.00077);
 const air=installHeightAtmosphere(T,scene,terrain,track,{weather});
 // A projected cloud must attenuate both charts, even on the far-only
 // branch. Exercise the same combined material as under a measured sky.
 const doc=globalThis.document;
 if(weather==='clear'){
  terrain.climate=true;
  terrain.sky.userData.cloudLayer=[420,.56];
  terrain.sky.material.uniforms={plate:{value:{image:{}}},plateSolar:{value:new T.Vector3(0,.42,.45)}};
  const ctx={drawImage(){},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(115)})};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
 }
 let field;
 try{field=bakeSkyVisibility(T,renderer,scene,terrain,track,weather);}
 finally{if(doc===undefined)delete globalThis.document;else globalThis.document=doc;}
 field.capture();
 const shader={...T.ShaderLib.standard,uniforms:{}};
 wall.material.onBeforeCompile(shader,renderer);
 assert.equal(target,before);
 assert.equal(renderer.autoClear,true);
 assert.equal(wall.layers.mask,1);
 assert.equal(field.depth.image.width,4096);
 assert.equal(shader.uniforms.siteDepth.value,field.depth);
 assert.equal(shader.fragmentShader.match(/sampler2DShadow siteDepth/g).length,1);
 if(weather==='clear'){
  assert.equal(passes.length,10,'the high clear route needs its outer terrain sun view');
  assert.equal(cells.size,16);
  assert.equal(passes[9].count,1,'the distant depth pass omits street-sized props');
  assert.equal(field.depth.image.height,4096);
  assert.equal(shader.defines.TERRAIN_SUN,1);
  const glsl=shader.fragmentShader;
  assert(shader.uniforms.cloudOpacity.value.isDataTexture);
  assert.match(glsl,/directLight\.color\*=siteSunlight\([^;]+\)\*cloudLight;/,
   'apply cloud attenuation at the directional light, including the outer chart');
  const leaf=glsl.indexOf('solar+=.44*max(0.,edge-solar);');
  assert(leaf>=0&&glsl.indexOf('solar=min(solar,deep);')>leaf,
   'nearby leaf transmission cannot restore a beam blocked by the ridge');
  assert(shader.uniforms.coastMixedAir.value.y>0);
  const far=shader.uniforms.terrainClip.value;
  assert(far.equals(new T.Matrix4().multiplyMatrices(passes[9].cam.projectionMatrix,passes[9].cam.matrixWorldInverse)));
  const x=new T.Vector3(),rim=v=>Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z));
  let outside=0;
  for(let s=0;s<track.length;s+=13){
   const q=track.sample(s);
   x.set(q.x+1200*Math.sin(q.yaw),q.y+290,q.z+1200*Math.cos(q.yaw));
   if(rim(x.clone().applyMatrix4(field.clip))>1)outside++;
   assert(rim(x.applyMatrix4(far))<.87,'far terrain has full depth coverage');
  }
  assert(outside>100,'the fixture must exercise off-chart ridges');
 }else{
  assert.equal(passes.length,9);
  assert.equal(field.depth.image.height,3072);
  assert.equal(cells.size,12);
  assert.equal(shader.uniforms.coastMixedAir.value.y,0);
  assert(!shader.defines?.TERRAIN_SUN);
  assert(!shader.fragmentShader.includes('cloudLight'));
 }
 air.dispose();field.dispose();before.dispose();
 for(const item of [sign,wall]){item.geometry.dispose();item.material.dispose();}
}

const base=new URL('../../../assets/lighting/sky/',import.meta.url);
const {alder}=JSON.parse(await readFile(new URL('alder.sky.json',base)));
const beam=new T.Vector3(...celestialDirection('forest'));
assert(Math.abs(Math.asin(beam.y)*180/Math.PI-alder.sourceElevationDeg)<1.e-7);
assert(Math.abs(Math.atan2(beam.z,beam.x)*180/Math.PI-alder.worldAzimuthDeg)<1.e-7);
for(const [key,source] of [['alder',alder],['alderLow',alder.low]]){
 const plate=solarRegistration(T,key,beam);
 assert(Math.abs(plate.x)<1e-8&&Math.abs(plate.y-plate.z)<1e-8);
 assert.equal(regionalPlateFile(key),source.file);
 const payload=await readFile(new URL(source.file,base));
 assert.equal(payload.length,source.bytes);
 assert.equal(createHash('sha256').update(payload).digest('hex'),source.sha256);
 assert.equal(payload.toString('ascii',12,16),'VP8L');
}
console.log('Watershed shadow coverage, unmodified storm atlas and dual-resolution daylight registration pass.');

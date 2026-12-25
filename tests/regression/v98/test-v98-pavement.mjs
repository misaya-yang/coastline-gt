import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as Three from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';

const requests=new Map();
const T={
 ...Three,
 TextureLoader:class {
  load(url,ready){
   const name=new URL(url).pathname.split('/').pop();
   requests.set(name,(requests.get(name)??0)+1);
   queueMicrotask(()=>ready(new Three.Texture()));
  }
 }
};
const shaderFor=material=>{
 const {vertexShader,fragmentShader}=Three.ShaderLib.standard;
 const shader={uniforms:{},vertexShader,fragmentShader};
 material.onBeforeCompile(shader,null);
 return shader;
};

const wearFile='aerial-asphalt-wear.webp';
let sharedWear;
const furniture=[];
globalThis.Image=class {};
globalThis.document={createElementNS(){},createElement(){return {getContext:()=>null};}};
globalThis.requestAnimationFrame=callback=>setImmediate(callback);
try {
 for(const circuitId of ['city','bayin']){
  const track=createTrack(T,new Three.Scene(),{quickArt:true,circuitId});
  furniture.push(track.furnitureReady);
  const road=key=>track.root.children.find(item=>item.userData.drivingSurface===key);
  // In the port, a separate drainage mesh covered 5.62 m of reflective road
  // at station 1588.04. It blocked the water BRDF and left a moving black wedge.
  assert(!track.root.children.some(o=>o.name.startsWith('Rain-slick drainage pockets')),
    'drainage must be part of the asphalt, without a raised opaque decal');
  const asphalt=road('asphalt').material;
  const fallbackKey=asphalt.customProgramCacheKey();
  assert.equal(shaderFor(asphalt).uniforms.pavementWearMap,undefined,'before scans arrive the road uses its offline fallback');
  assert((await track.scansReady).every(Boolean),'mock texture requests all settled');

  const rail=track.root.getObjectByName('W-beam / formed galvanized roadside barriers').material;
  const railShader=shaderFor(rail);
  assert.equal(railShader.uniforms.railSheet.value.name,'galvanized-wear.webp');
  assert.equal(railShader.uniforms.railSheet.value.colorSpace,Three.SRGBColorSpace);
  assert.ok(railShader.fragmentShader.includes('textureGrad(railSheet')&&railShader.fragmentShader.includes('scan.a'));
  const wearingCourse=asphalt.userData.pavementWear;
  assert.equal(wearingCourse?.name,wearFile,'game asphalt must use the 30 m scan');
  assert.equal(wearingCourse.colorSpace,Three.NoColorSpace,'packed wear and roughness channels are linear');
  assert.equal(wearingCourse.wrapS,Three.RepeatWrapping);
  assert(wearingCourse.generateMipmaps,'photographic wear filters with distance');
  assert.notEqual(asphalt.customProgramCacheKey(),fallbackKey,'ready shader must compile a new program');
  assert.equal(asphalt.map.name,'basalt-albedo.webp','near aggregate remains independently sampled');
  assert.equal(asphalt.normalMap.name,'basalt-normal.webp');
  if(sharedWear){
   assert.equal(wearingCourse,sharedWear);
  }
  sharedWear=wearingCourse;

  const shader=shaderFor(asphalt);
  assert.equal(shader.uniforms.pavementWearMap.value,sharedWear);
  assert(shader.fragmentShader.includes('#include <roughnessmap_fragment>'),'retain the rainy-road injection point');
  assert(shader.fragmentShader.includes('#include <opaque_fragment>'),'retain the headlamp injection point');
  if(circuitId==='city'){
   assert(shader.fragmentShader.includes('saltFilm'),'port drainage shading composes with pavement weathering');
  }else{
   assert.equal(road('wornAsphalt').material.userData.pavementWear,sharedWear);
   assert.equal(road('chipSeal').material.userData.pavementWear,sharedWear);
   assert.equal(road('gravel').material.userData.pavementWear,undefined,'unsealed Bayin sectors keep their own PBR material');
  }
  const marking=track.root.children.find(item=>item.name.startsWith('Reflective gypsum-white paint')).material;
  const alpha=marking.map.image.data.filter((value,index)=>index%4===3);
  const wear=alpha.filter(value=>value<255*marking.alphaTest).length/alpha.length;
  assert(wear>.03&&wear<.15,'asphalt exposed within worn stripe while retaining far-field legibility');
 }
} finally {
 delete globalThis.Image;
 delete globalThis.document;
 await Promise.all(furniture);
 delete globalThis.requestAnimationFrame;
}

assert.equal(requests.get('galvanized-wear.webp'),1,'shared weathered metal scan');
assert.equal(requests.get(wearFile),1,'one decode across routes and pavement types');
const roadDir=new URL('../../../assets/road/',import.meta.url);
const credits=JSON.parse(await readFile(new URL('credits.json',roadDir),'utf8'));
const file=await readFile(new URL(wearFile,roadDir));
const sources=credits.assets.find(({title})=>title==='Aerial Asphalt 01')?.files??[];
assert.equal(sources.length,2,'record both source scans');
assert(file.length<128*1024,'shared pavement wear map fits the startup budget');
assert.equal(file.toString('ascii',12,16),'VP8X');
assert(file[20]&0x10,'roughness data needs the alpha channel');
assert.equal(file.readUIntLE(24,3)+1,512);
assert.equal(file.readUIntLE(27,3)+1,512);
const hash=createHash('sha256').update(file).digest('hex');
for(const source of sources){
 assert.equal(source.game,wearFile);
 assert.equal(source.bytes,file.length);
 assert.equal(source.gameSHA256,hash);
}
console.log('PASS pavement scan replaces fallback, preserves weather hooks and shares the packed asset');

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {applyWeather} from '../../src/weather/weather.mjs';
import {resurfaceMesa} from '../../assets/track/mesa-pavement/index.mjs';

const folder=new URL('../../assets/track/mesa-pavement/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('SOURCES.json',folder),'utf8'));
for(const [name,info] of Object.entries(manifest.outputs)){
 const img=await readFile(new URL(name,folder));
 assert.equal(img.length,info.bytes);
 assert.equal(createHash('sha256').update(img).digest('hex'),info.sha256);
 assert.equal(img.toString('ascii',8,12),'WEBP');
}
const requested=[],Three={...T,TextureLoader:class{
 load(url,done){requested.push(new URL(url).pathname);done(new T.Texture());}
}};
const staticStub={circuitId:'city',root:new T.Group()};
assert.equal(await resurfaceMesa(Three,staticStub),false);
assert.equal(requested.length,0);
for(const initial of ['clear','rain']){
 const scene=new T.Scene(),track=createTrack(T,scene,{quickArt:true,circuitId:'desert'});
 const terrain=createTerrain(T,scene,track,{quickArt:true});
 const weather=applyWeather(T,scene,terrain,track,{weather:initial});
 await terrain.scansReady;
 const nodes=track.root.children.map(o=>({o,geometry:o.geometry,material:o.material,renderOrder:o.renderOrder}));
 assert.equal(await resurfaceMesa(Three,track,{range:650}),true);
 assert.equal(await resurfaceMesa(Three,track,{range:650}),true);
 const road=track.root.children.find(o=>o.userData.drivingSurface==='asphalt');
 const shoulder=track.root.children.find(o=>o.name.startsWith('Sealed road shoulder /'));
 for(const node of nodes){
  assert.ok(track.root.children.includes(node.o));
  assert.equal(node.o.geometry,node.geometry);
  assert.equal(node.o.material,node.material);
  assert.equal(node.o.renderOrder,node.renderOrder);
 }
 assert.equal(road.material.userData.mesaPavement.metres,650);
 assert.ok(shoulder.material.userData.mesaPavement.shoulder);
 const get=m=>{
  const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
  m.onBeforeCompile(s);return s;
 };
 for(const state of ['clear','rain','fog','clear']){
  weather.setWeather(state);
  const shader=get(road.material);
  assert.equal(shader.uniforms.mesaField.value.colorSpace,T.SRGBColorSpace);
  assert.equal(shader.uniforms.mesaAggregate.value.colorSpace,T.NoColorSpace);
  assert.ok(shader.fragmentShader.includes('smoothstep(mesaPavementRange-40.,mesaPavementRange,mesaRoadPoint.w)'));
  assert.equal(shader.uniforms.mesaPavementRange.value,650);
  assert.ok(shader.fragmentShader.includes('weathered*weather'));
  const wet=shader.fragmentShader.indexOf('float wxPool=');
  assert.equal(wet>=0,state==='rain');
  if(wet>=0)assert.ok(wet>shader.fragmentShader.indexOf('float mesaMix ='));
  assert.equal(get(shoulder.material).uniforms.mesaUVMetres.value.x,2);
  assert.equal(shader.uniforms.mesaUVMetres.value.x,2.1);
 }
 weather.dispose();
}
assert.equal(requested.length,6,'exactly three shared texture requests per desert scene');
assert.equal(new Set(requested).size,3);
assert.equal(requested.filter(url=>url.endsWith('/asphalt/weathered-course.webp')).length,2);
console.log('PASS three shared scans, road and verge geometry identity, 0–650m range, and both wet hook orders');

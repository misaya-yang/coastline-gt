import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildWaterField,installWaterFilm} from '../../../src/weather/water-film.mjs';
import {applyWeather} from '../../../src/weather/weather.mjs';
import {roadCourses} from '../../../assets/track/asphalt/regional-course.mjs';
import {installRegionalAsphalt} from '../../../assets/track/asphalt/regional.mjs';
import {regionalAir} from '../../../src/weather/regional-rain.mjs';
import {installHeightAtmosphere} from '../../../src/render/height-atmosphere.mjs';
import {localReflections} from '../../../src/render/reflections.mjs';

for(const circuitId of ['forest','alpine']){
const scene=new T.Scene();
scene.fog=new T.FogExp2(0x89959c,.001);
const track=createTrack(T,scene,{circuitId,quickArt:true});
const terrain={group:new T.Group(),air:regionalAir(circuitId,false,{T,track})};
scene.add(terrain.group);
const weather=applyWeather(T,scene,terrain,track,{weather:'rain',physicalRain:true});
const asphalt=track.root.children.find(o=>o.userData.drivingSurface==='asphalt').material;
await installRegionalAsphalt(T,track,{low:true}).ready;
const air=installHeightAtmosphere(T,scene,terrain,track,{weather:'rain'});
const film=installWaterFilm(T,track,{low:false});
air.refresh();
const program={...T.ShaderLib.standard,uniforms:{}};
asphalt.onBeforeCompile(program,null);
const shader=program.fragmentShader;
assert(!shader.includes('#define REGIONAL_GRAIN_SAMPLE')&&shader.includes('float poreFloor=mesaPebble;')&&
 shader.includes('float meniscus=')&&shader.includes('glancingSheet'),
 'the fallback rain film must not require the optional high-detail scan');
assert(!program.uniforms.wxFilmicNoise,'the old wet highlight cannot run on a drainage road');
if(circuitId==='forest'){
 assert(program.uniforms.mesaDrainage&&program.uniforms.regionalBinder&&program.uniforms.alderFrontClock);
 assert(program.uniforms.alderField.value.isDataTexture);
 assert.equal((shader.match(/vec2 alderVolume\(/g)||[]).length,1);
 assert(!program.uniforms.mesaWeatherClock);
}else{
 assert(program.uniforms.mesaDrainage && program.uniforms.regionalBinder && program.uniforms.mesaWeatherClock);
assert.equal((shader.match(/float mistLayer\(/g)||[]).length,1);
}
assert.equal((shader.match(/float mesaPool=/g)||[]).length,1);
assert(shader.includes('mesaMarginal') && shader.includes('mesaTraceConfidence'));
assert(program.uniforms.wetPoreProfile && program.uniforms.wetLobeProfile);
assert(shader.includes('regionalWaterRill')&&shader.includes('mesaTraceConfidence=min(wetLobeProfile.z'));
assert(shader.includes('mesaTraceConfidence=max(mesaTraceConfidence,min(.56,localizedReturn))'),
 'a connected near-tyre water patch can pass the ray threshold while the scattered film stays below it');
assert(!scene.getObjectByName('Weather / rainfall'),'there is only one precipitation provider');
if(circuitId==='forest')for(const low of [false,true]){
 const f=buildWaterField(track,{low});
 const [inner,outer]=roadCourses.forest.wheelPaths;
 const wheelTracks=[-outer,-inner,inner,outer];
 let all=0,isolated=0;
 for(let s=0;s<track.length;s+=.5){
  const wet=wheelTracks.filter(d=>f.sample(s,d,[])[0]>.38).length;
  if(wet===4)all++;
  if(wet===1)isolated++;
 }
 assert(isolated>15 && all===0,'water should collect in individual depressions, not four matching strips');
}
const port=createTrack(T,null,{circuitId:'city',quickArt:true});
for(const low of [false,true]){
 const field=buildWaterField(port,{low});
 const water=[];
 // The inner wheel recess moved with the freight lanes. The centre
 // between the two tyres is raised and should carry much less water.
 const [inner,outer]=roadCourses.city.wheelPaths;
 const centre=[];
 for(let station=36;station<=57;station++){
  water.push(field.sample(station,-inner,[])[0]);
  centre.push(field.sample(station,-(inner+outer)/2,[])[0]);
 }
 assert(Math.max(...centre)<.15,'the strip between the wheels drains');
 assert(Math.max(...water)>.36&&Math.min(...water)<.22,'flat quay still drains across the wheel recess');
 assert(field.pondFraction<.06&&field.pondFraction>.01,'leave distinct water pockets at the port');
}
const root=new T.Group(),paint=new T.MeshPhysicalMaterial({name:'Carrera jade metallic',clearcoat:.8});
const tyre=new T.MeshStandardMaterial({roughness:.38});
root.add(new T.Mesh(new T.BoxGeometry(),paint),new T.Mesh(new T.BoxGeometry(),tyre));
scene.add(root);
const rail=new T.Mesh(new T.BoxGeometry(5,1,1),new T.MeshStandardMaterial());
scene.add(rail);
const renderer={coordinateSystem:T.WebGLCoordinateSystem,extensions:{has:()=>true}};
localReflections(T,renderer,scene,{root,model:'gt3'},{regional:true});
const carShader={...T.ShaderLib.physical,uniforms:{}};
paint.onBeforeCompile(carShader,null);
assert.equal(carShader.uniforms.mesaProbe.value.image[0].width,128);
assert(carShader.fragmentShader.includes('textureLod(mesaProbe'));
assert(!tyre.customProgramCacheKey().includes('moving-probe'));
assert(scene.getObjectByName('Weather / cloud ceiling').layers.isEnabled(27));
assert(rail.layers.isEnabled(27)&&rail.layers.isEnabled(0));
film.dispose();air.dispose();weather.dispose();
}
for(const low of [false,true]){
 const scene=new T.Scene();
 const port=createTrack(T,scene,{circuitId:'city',quickArt:true});
 const film=installWaterFilm(T,port,{low});
 const material=port.root.children.find(o=>o.userData.drivingSurface==='asphalt').material;
 const shader={...T.ShaderLib.standard,uniforms:{}};
 material.onBeforeCompile(shader,null);
 const source=shader.fragmentShader;
 assert.equal(source.includes('float portStanding=max(0.,.020*mesaWater.r-portRims);'),!low);
 if(!low)assert(source.includes('gl_FragColor.a=1.-mesaTraceConfidence;')&&
   source.includes('clamp(.66*mesaPool+.26*portInterior*portCrests+portSeep,0.,.82)'),
   'only measured, connected water sends a strong signal to the port reflection layer');
 film.dispose();
}
console.log('PASS single wet surface, independent wheel tracks, overcast probe and exterior reflections');

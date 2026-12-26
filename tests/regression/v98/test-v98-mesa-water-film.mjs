import assert from 'node:assert/strict';
import * as Three from '../../../vendor/three/build/three.module.js';
import {resurfaceMesa} from '../../../assets/track/mesa-pavement/index.mjs';
import {buildWaterField,installWaterFilm} from '../../../src/weather/water-film.mjs';
import {createTrack} from '../../../src/world/track.mjs';

const T={...Three,TextureLoader:class {
 load(_url,ready){queueMicrotask(()=>ready(new Three.Texture()));}
}};

const scene=new T.Scene();
scene.fog=new T.FogExp2(0x939399,.0004);
const track=createTrack(T,scene,{circuitId:'desert',quickArt:true});
assert(await resurfaceMesa(T,track));
const road=track.root.children.find(o=>o.userData.drivingSurface==='asphalt').material;
const shoulder=track.root.getObjectByName('Sealed road shoulder / camber to limestone gravel').material;
const key=road.customProgramCacheKey();
const altitude=track.surfaceY(151,2);

const shaderFor=material=>{
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const shader={vertexShader,fragmentShader,uniforms:{}};
 material.onBeforeCompile(shader,null);
 return shader;
};

for(const low of [false,true]){
 const controller=installWaterFilm(T,track,{low});
 const info=controller.inspect();
 assert(info.pondFraction>.004&&info.pondFraction<.04,'selective ponding on the sampled old pavement');
 assert.equal(info.SSR,!low);
 assert.equal(installWaterFilm(T,track,{low}),controller,'reuse the active drainage texture');
 assert.notEqual(road.customProgramCacheKey(),key);

 let gradual=0,pool=0;
 for(let station=0;station<650;station+=2){
  for(let lateral=-5.8;lateral<5.8;lateral+=.4){
   const wet=track.roadWetness(station,lateral);
   assert(wet>=0&&wet<=1);
   if(wet>.12&&wet<.36)gradual++;
   if(wet>.52)pool++;
  }
 }
 assert(gradual>9000&&pool>20&&pool<200,'wheel spray sees both damp aggregate and isolated pockets early in the drive');
 const start=track.sample(0),point=track.project(start.x,start.z);
 assert.equal(track.roadWetness(NaN,NaN,start.x,start.z),track.roadWetness(point.s,point.lateral));
 assert.equal(track.roadWetness(0,0),track.roadWetness(track.length,0));
 assert.equal(track.roadWetness(0,12),0);
 assert.equal(track.surfaceY(151,2),altitude,'standing rain does not change tyre contact height');

 controller.update(8.2,{x:37.5,z:-12.8});
 const roadShader=shaderFor(road),shoulderShader=shaderFor(shoulder);
 for(const shader of [roadShader,shoulderShader]){
  assert(shader.vertexShader.includes('mesaWaterPoint = vec4'));
  assert(shader.fragmentShader.includes('vec2 mesaDetail = mesaRoadPoint.xy;'),'keep the scan anchored to the world across road and shoulder');
  assert(shader.fragmentShader.includes('float mesaWaterDetail='),'use an independent edge mask symbol');
  assert(!shader.fragmentShader.includes('mesaWaterHash(floor(mesaXY'),'no square water cells in the fixed-resolution frame');
  assert(shader.fragmentShader.includes('vec2 mesaRut=mesaWaterPoint.zw;')&&
   shader.fragmentShader.includes('mesaPool*=1.-.33*mesaSubpixel;'),
   'shallow longitudinal crowns break the meniscus at both quality tiers');
  assert(shader.fragmentShader.includes('mesaDepth-mesaCrest')&&shader.fragmentShader.includes('outgoingLight-mesaCoating'),
   'shallow ruts retain exposed stone and suppress the extra directional glint');
  assert(shader.fragmentShader.indexOf('normal = normalize(mix(normal,scan')<shader.fragmentShader.indexOf('vec3 mesaLevel='),
   'water levels the final textured normal');
  assert.equal(shader.fragmentShader.includes('gl_FragColor.a=1.-mesaTraceConfidence;'),!low);
  assert.equal(shader.fragmentShader.includes('mesaReflectedSky*=1.-.78*mesaInterface'),!low,
   'screen reflections displace the broad cloud lobe on continuous water');
  assert.equal(shader.fragmentShader.includes('mesaNearCar*mesaBridge*mesaSideReflection'),!low);
  assert(shader.fragmentShader.includes('textureCubeUV(envMap,envMapRotation*mesaWorldRay,mesaFilmRoughness)'));
  assert(shader.fragmentShader.includes('mesaWaterNoise(mesaVeins*vec2(.71,.48)'),'wet canopy follows mottled pavement in world space');
  assert(shader.fragmentShader.includes('mesaCloudLuma-mesaHorizonLuma'),'keep bright cloud openings within the wet road exposure');
  assert.equal(shader.fragmentShader.includes('length(mesaWaterRings))'),!low,'near reflections break up with rain ripples');
  assert.deepEqual(shader.uniforms.mesaWetCar?.value.toArray(),low?undefined:[37.5,-12.8,1]);
  assert.equal(shader.uniforms.mesaRainClock.value,8.2);
  assert(shader.uniforms.mesaWaterSky.value.equals(scene.fog.color));
 }
 assert.equal(roadShader.uniforms.mesaDrainage.value,shoulderShader.uniforms.mesaDrainage.value);
 assert(roadShader.uniforms.mesaDrainage.value.image.data.byteLength<(low?240:450)*1024);
 controller.dispose();
 assert.equal(track.roadWetness,undefined);
 assert.equal(road.customProgramCacheKey(),key);
}

const field=buildWaterField(track,{low:true});
let wheelFilm=0,crownFilm=0,withClearPores=0,withGlaze=0,observations=0;
for(let station=0;station<650;station+=3){
 for(const side of [-1,1]){
  const wheel=field.sample(station,side*1.68,[])[3];
  const crown=field.sample(station,side*.48,[])[3];
  wheelFilm+=wheel;crownFilm+=crown;
  if(wheel<.36)withClearPores++;
  if(wheel>.65)withGlaze++;
  observations++;
 }
}
assert(wheelFilm>1.9*crownFilm,'longitudinal film follows worn wheel paths');
assert(withClearPores>observations*.08&&withGlaze>observations*.12,
 'longitudinal film breaks up within each wheel path');
const gridCell=field.length/field.stationCount;
const seam=field.sample(-gridCell,.29,[]);
for(const [channel,value] of field.sample(field.length-gridCell,.29,[]).entries()){
 assert(Math.abs(value-seam[channel])<1e-9,'water repeats continuously at start/finish');
}

const grand=createTrack(T,new T.Scene(),{circuitId:'desert',layout:'grand',quickArt:true});
assert.equal(grand.layout,'grand');
const grandRoad=grand.root.children.find(o=>o.userData.drivingSurface==='asphalt').material;
for(const low of [false,true]){
 const film=installWaterFilm(T,grand,{low,regional:true});
 const {fragmentShader}=shaderFor(grandRoad);
 assert.equal(fragmentShader.includes('mesaVisibleStanding,mesaContact'),!low,
  'Red Mesa Grand traces connected standing water and wet contact near the car');
 assert(!fragmentShader.includes('mesaLocalGrade*mesaCarriageway'),
  'broad damp asphalt should scatter cloud light without an image of the rim');
 assert.equal(grandRoad.customProgramCacheKey().includes('/joined-mesa-film'),!low);
 assert.equal(fragmentShader.includes('groundReturn*=1.-smoothstep(14.,37.,length(vViewPosition))'),!low,
  'the rough lobe cannot restore the distant image after the canyon contact fades');
 film.dispose();
}
console.log('PASS Mesa drainage, contact, wetness ABI, scan composition and low-quality branch');

import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {rainLighting} from '../../../src/weather/regional-rain.mjs';
import {applyWeather} from '../../../src/weather/weather.mjs';
import {createWheelSpray} from '../../../src/weather/wheel-spray.mjs';

for(const id of ['forest','city','desert','ginestre','alpine','bayin','haruna','akina']){
 const stormLight=rainLighting(id),scene=new T.Scene();
 const sun=new T.DirectionalLight(0xffecbe,3.2);
 const fill=new T.HemisphereLight(0xffeeee,0x817067,.9),soil=fill.groundColor.clone();
 const group=new T.Group();group.add(sun,fill);scene.add(group);
 const circuitId=id==='haruna'?'akina':id;
 const track={root:new T.Group(),circuitId,day:id==='haruna'};
 const terrain={group,sun};
 const dry=new T.Texture();
 scene.environment=dry;scene.environmentIntensity=1.05;
 const wx=applyWeather(T,scene,terrain,track,{weather:'rain',physicalRain:true,stormLight});
 assert(scene.environmentIntensity<1.05,'an existing dry environment must dim while rain loads');
 assert(Math.abs(Math.hypot(...stormLight.direction)-1)<2e-6&&stormLight.direction[1]>.4);
 assert.equal(sun.intensity,stormLight.key);
 assert.equal(fill.intensity,stormLight.fill);
 assert.deepEqual(fill.groundColor.toArray(),stormLight.soil);
 // Async replacement can happen after the first paint or after restoring GL.
 for(let pass=0;pass<2;pass++){
  const wet=new T.Texture();
  terrain.rainProbe={texture:wet};scene.environment=wet;
  scene.environmentIntensity=stormLight.intensity;
  for(let i=0;i<5;i++)wx.refresh();
  assert.equal(scene.environmentIntensity,stormLight.intensity,'no second weather darkening of the wet PMREM');
  wet.dispose();
 }
 wx.dispose();
 assert.equal(sun.intensity,3.2);assert.equal(fill.intensity,.9);
 assert(fill.groundColor.equals(soil));
 // An RGBA8 device must not assume a PMREM capture that cannot run.
 scene.environment=dry;scene.environmentIntensity=.73;terrain.rainProbe=null;
 const byteWx=applyWeather(T,scene,terrain,track,{weather:'rain',physicalRain:true,stormLight,byteSky:true});
 assert.notEqual(scene.environment,dry);
 const {data}=scene.environment.image;
 let measured=0;
 for(const x of [311,312])for(const y of [71,72]){
  const i=4*(336*y+x);
  measured+=(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/1020;
 }
 for(let i=0;i<4;i++)byteWx.refresh();
 assert(Math.abs(measured*scene.environmentIntensity-stormLight.probeY)<1e-6);
 byteWx.dispose();
 assert.equal(scene.environment,dry);assert.equal(scene.environmentIntensity,.73);
 dry.dispose();
}
const mountain=rainLighting('haruna'),night=rainLighting('akina');
assert.deepEqual(mountain.direction,night.direction);
assert(mountain.key>night.key&&mountain.diffuse[2]>night.diffuse[2]*3);
const forest=rainLighting('forest'),desert=rainLighting('desert');
assert.notDeepEqual(forest.direction,desert.direction,'the same source rotated to a different azimuth must rotate the key');
const scene=new T.Scene(),camera=new T.PerspectiveCamera();
const track={circuitId:'desert',roadWetness:()=>.9};
const wake=createWheelSpray(T,scene,track,null,{stormLight:desert});
for(let i=0;i<20;i++){
 const z=i*.4;camera.position.set(0,2,z-7);wake.update(camera,{x:0,y:0,z,yaw:0,speed:24},1/60);
}
const uniforms=scene.getObjectByName('Weather / tyre wake and splash').material.uniforms;
assert.deepEqual(uniforms.toLight.value.toArray(),desert.direction);
assert.deepEqual(uniforms.skyIrradiance.value.toArray(),desert.diffuse);
wake.dispose();
console.log('PASS: registered overcast, asynchronous sky replacement, restoration and droplet lighting');

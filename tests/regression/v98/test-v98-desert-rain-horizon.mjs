import assert from 'node:assert/strict';
import * as Three from '../../../vendor/three/build/three.module.js';
import {lightRain,regionalAir} from '../../../src/weather/regional-rain.mjs';

const T={...Three,TextureLoader:class {
 load(url,loaded){loaded(new Three.Texture());}
}};
const renderer={extensions:{has:()=>false}};
async function configure(low){
 const scene=new T.Scene();
 const dome=new T.Mesh(new T.SphereGeometry(1),new T.ShaderMaterial());
 dome.name='Weather / cloud ceiling';
 scene.add(dome);
 await lightRain(T,renderer,scene,{},'desert',low);
 const blend=dome.material.fragmentShader.match(/mix\(wxGround,shell,smoothstep\(([-.\d]+),([-.\d]+),d\.y\)\)/);
 assert.ok(blend,'Read the actual angular limits used by the sky shader');
 const {wxSun,wxGround}=dome.material.uniforms;
 return {shellAmount:y=>T.MathUtils.smoothstep(y,Number(blend[1]),Number(blend[2])),wxSun,wxGround};
}

for(const low of [false,true]){
 const {shellAmount,wxSun,wxGround}=await configure(low);
 assert.equal(shellAmount(-.045),1,'The down-gorge skyline shares the overcast shell radiance');
 assert.equal(shellAmount(-.3),0,'Steep downward rays pick up the warm ground');
 assert.ok(wxGround.value.r>wxGround.value.g&&wxGround.value.g>wxGround.value.b);
 const farSky=new T.Color().setRGB(.2,.3,.4);
 const skyReference=farSky.clone().multiplyScalar(wxSun.value.z);
 const uniforms={coastAirSky:{value:farSky},coastAirLight:{value:new T.Color()},
  coastAirRho:{},coastAirLayer:{value:new T.Vector3()},coastWxIBL:{value:new T.Vector2()},coastAirSunK:{}};
 regionalAir('desert',low).tune(uniforms);
 assert.deepEqual(farSky.toArray(),skyReference.toArray(),'Extinct terrain and the sky share the same radiance');
}

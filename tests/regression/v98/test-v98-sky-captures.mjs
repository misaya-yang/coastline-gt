import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {captureRegion} from '../../../assets/terrain/region-light.mjs';

const skyAssets=new URL('../../../assets/lighting/sky/',import.meta.url);
const sources=JSON.parse(await readFile(new URL('SOURCES.json',skyAssets),'utf8'));
const seen=[];
let failForest=false;
const fake={...T,TextureLoader:class{
 load(url,onLoad,onProgress,onError){
  const loc=new URL(url);
  seen.push(loc.pathname);
  if(failForest&&loc.pathname.endsWith('/forest.sky.webp'))return onError(new Error('sky unavailable'));
  const t=new T.Texture();t.needsUpdate=true;
  onLoad(t);
 }
}};
const fetchOriginal=globalThis.fetch;
// The PMREM decoder receives the actual local probe payload. Only image
// decoding is stubbed, since this harness has no browser image element.
globalThis.fetch=async url=>new Response(await readFile(url));
const sky=visible=>{
 const s=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
  uniforms:{sdir:{value:new T.Vector3(-.76,.31,.53).normalize()}}
 }));
 s.visible=visible;return s;
};
const checkNear=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
try {
 for(const [id,s] of Object.entries(sources)){
  const payload=await readFile(new URL(s.file,skyAssets));
  assert.equal(s.license,'CC0-1.0');
  assert.equal(s.bytes,payload.length);
  assert.equal(createHash('sha256').update(payload).digest('hex'),s.sha256);
  assert.equal(payload.toString('ascii',8,12),'WEBP');
  assert.ok(payload.length<400000&&s.width>=2048&&s.height===s.width/4,id+' holds the regional sky budget');
  const hidden=sky(false),scene=new T.Scene();
  const before=seen.length,[wetEnv,wetPlate]=await captureRegion(fake,scene,hidden,id);
  assert.equal(seen.length,before,'rain/fog does not request the daytime capture');
  assert.equal(wetPlate,null);
  assert.equal(scene.environment,wetEnv,'regional PMREM remains active in rain/fog');
  const clear=sky(true),[env,plate]=await captureRegion(fake,scene,clear,id);
  assert.equal(scene.environment,env);
  assert.equal(seen.length,before+1,'one plate request per selected route');
  assert.ok(seen.at(-1).endsWith('/lighting/sky/'+s.file));
  assert.equal(clear.material.defines.HAS_LINEAR_SKY,1);
  assert.equal(clear.material.uniforms.plate.value,plate);
  assert.equal(plate.colorSpace,T.NoColorSpace);
  assert.equal(plate.wrapS,T.RepeatWrapping);
  assert.equal(clear.userData.photographicSky,true);
  const {x,y,z}=clear.material.uniforms.plateSolar.value,sun=clear.material.uniforms.sdir.value;
  checkNear(x+Math.atan2(sun.z,sun.x)/(2*Math.PI)+.5,s.sourceAzimuthUV);
  checkNear(y*90,s.sourceElevationDeg);
  checkNear(z,Math.asin(sun.y)/(Math.PI/2));
 }
 assert.equal(new Set(Object.values(sources).map(s=>s.sha256)).size,4,'each course has a distinct capture');
 const night=sky(true),n=seen.length;
 const [,nightPlate]=await captureRegion(fake,new T.Scene(),night,'akina');
 assert.equal(seen.length,n);assert.equal(nightPlate,null);
 const city=sky(true);
 await captureRegion(fake,new T.Scene(),city,'city');
 assert.equal(city.material.defines.HAS_SKY_PLATE,1);
 assert.equal(city.material.defines.HAS_LINEAR_SKY,undefined);
 assert.ok(seen.at(-1).endsWith('/regions/city-sky.webp'));

 // Separate fixture engine avoids reusing the regional photo cache.
 failForest=true;
 const failing={...fake},fallback=sky(true),scene=new T.Scene();
 const [env,plate]=await captureRegion(failing,scene,fallback,'forest');
 assert.equal(scene.environment,env);assert.equal(plate,null);
 assert.equal(fallback.material.defines.HAS_LINEAR_SKY,undefined);
} finally {globalThis.fetch=fetchOriginal;}

console.log('PASS four distinct budgeted CC0 sky captures, sun registration, weather isolation and fallback');

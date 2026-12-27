import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {fadeStandShadow,followSun,softenSunBoundary} from '../../../src/render/sun-shadow.mjs';
import {installHeightAtmosphere} from '../../../src/render/height-atmosphere.mjs';
import {bakeSkyVisibility} from '../../../src/render/sky-visibility.mjs';

const shader=name=>({...T.ShaderLib[name],uniforms:{}});
const scene=new T.Scene(),group=new T.Group(),sun=new T.DirectionalLight();
const track={root:new T.Group(),circuitId:'forest',sample:s=>({x:s,y:5,z:3}),length:160};
const bed=new T.Mesh(new T.BoxGeometry(10,.2,40),new T.MeshStandardMaterial());
sun.position.set(62,80,-42);
group.add(sun,bed);scene.add(group,track.root);
scene.fog=new T.FogExp2(0x8d9fa8,.001);
const terrain={sun,group};
const air=installHeightAtmosphere(T,scene,terrain,track);
const low=shader('standard');
bed.material.onBeforeCompile(low,{});
assert.match(low.fragmentShader,/shadowIntensity\*localShadowWeight/,'direct path also feathers the moving key');
assert.equal(softenSunBoundary(T,low.fragmentShader),low.fragmentShader,'no second attenuation on survey attachment');
assert.ok(low.fragmentShader.includes('spotLightShadow.shadowIntensity,'),'headlight strength stays independent');

let passes=0;
const renderer={capabilities:{maxTextureSize:4096},autoClear:true,
 getRenderTarget:()=>null,setRenderTarget(){},clear(){},render(){passes++;}};
const site=bakeSkyVisibility(T,renderer,scene,terrain,track,'clear');
site.capture();
const count=air.inspect().count,watchCount=air.inspect().watchCount;
const key=bed.material.customProgramCacheKey(),version=bed.material.version;
for(let i=0;i<12;i++){
 const car=new T.Group(),paint=new T.MeshPhysicalMaterial({clearcoat:1});
 car.add(new T.Mesh(bed.geometry,[paint,paint]),new T.Mesh(bed.geometry,paint));
 scene.add(car);
 // A moving paint probe wraps the atmosphere hook on the new car.
 const prev=paint.onBeforeCompile,orig=paint.customProgramCacheKey();
 paint.onBeforeCompile=function(s,r){prev.call(this,s,r);s.uniforms.probe={value:i};};
 paint.customProgramCacheKey=()=>orig+'|moving-probe';
 site.attachCar(car);
 const carVersion=paint.version;
 scene.remove(car);scene.add(car);
 air.refresh();site.attachCar(car);
 assert.equal(paint.version,carVersion,'refresh and reparent preserve compiled material');
 const physical=shader('physical');paint.onBeforeCompile(physical,renderer);
 assert.equal(physical.uniforms.probe.value,i);
 assert.equal(physical.uniforms.siteDepth.value,site.depth);
 assert.equal(physical.uniforms.coastAirRho,air.mainDensity);
 for(const fn of ['float localShadowWeight','vec3 coastAirBlend','float siteSunlight'])
  assert.equal(physical.fragmentShader.split(fn).length,2,fn+' is installed once');
 assert.equal(air.inspect().count,count+1,'a shared material is registered once');
 scene.remove(car);paint.dispose();
 assert.equal(air.inspect().count,count,'retired paints leave the live registry');
 assert.equal(air.inspect().watchCount,watchCount);
}
assert.equal(passes,9,'a car change never re-renders the static lighting atlas');
assert.equal(bed.material.customProgramCacheKey(),key);
assert.equal(bed.material.version,version);
site.dispose();air.dispose();bed.material.dispose();bed.geometry.dispose();

// The same physical lit texel must receive the same partial-coverage test
// as the eye moves. Otherwise several layers of a tree sparkle or pop back.
const geometry=new T.BoxGeometry(3,12,4);
geometry.setAttribute('standBand',new T.InstancedBufferAttribute(new Float32Array([0,0,35,51]),4));
const tree=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(),1);
tree.castShadow=true;
const source=tree.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,alphaTest:.37});
source.onBeforeCompile=s=>{s.uniforms.needleCutout={value:1};};
fadeStandShadow(T,tree);
const depth=tree.customDepthMaterial;
assert.notEqual(depth,source,'the far representative can still share the unmodified cutout');
fadeStandShadow(T,tree);
assert.equal(tree.customDepthMaterial,depth);
const s=shader('depth');
depth.onBeforeCompile(s,{});
assert.equal(s.uniforms.needleCutout.value,1);
assert.equal(depth.alphaTest,.37);
assert.match(s.vertexShader,/smoothstep\(standBand.z,standBand.w,/);
assert.match(s.fragmentShader,/standCoverage<=threshold/);
const proxy=depth.clone(),surveyShader=shader('depth');
proxy.onBeforeCompile=depth.onBeforeCompile;
proxy.customProgramCacheKey=depth.customProgramCacheKey;
proxy.onBeforeCompile(surveyShader,{});
assert.equal(surveyShader.uniforms.needleCutout.value,1,'static survey keeps the needle mask');
assert.equal(surveyShader.uniforms.standShadowEye,undefined,'static survey is independent of the moving buffer');
assert.notEqual(proxy.customProgramCacheKey(),depth.customProgramCacheKey());
const camera=new T.PerspectiveCamera(),follow=followSun(T,sun,sun.position);
Object.assign(sun.shadow.camera,{left:-38,right:38,top:38,bottom:-38,near:.1,far:280});
sun.shadow.camera.updateProjectionMatrix();
const fixed=new T.Vector3(14,5,7);
for(const size of [768,2048,4096]){
 sun.shadow.mapSize.set(size,size);
 const target={width:size,height:size},gpu={getRenderTarget:()=>target};
 let phase;
 for(let i=0;i<120;i++){
  camera.position.set(-19+i*.43,6+Math.sin(i*.11),13-i*.23);
  camera.rotation.y=i*.017;
  follow(camera);
  sun.shadow.updateMatrices(sun);
  tree.onBeforeShadow(gpu,tree,camera,sun.shadow.camera,geometry,depth,null);
  const {x,y,z,w}=s.uniforms.standShadowEye.value;
  assert.equal(x,camera.position.x);assert.equal(y,camera.position.z);
  const at=fixed.clone().applyMatrix4(sun.shadow.matrix).multiplyScalar(size);
  const pixel=[(Math.floor(at.x)+z)%48,(Math.floor(at.y)+w)%48];
  phase??=pixel;
  assert.deepEqual(pixel,phase,'light-space coverage locked across camera pitch, turn and travel');
 }
}
console.log('PASS moving shadow boundary, stand coverage, shared sunlight and retired car materials');

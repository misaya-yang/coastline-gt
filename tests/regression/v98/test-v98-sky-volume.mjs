import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {cloudOptics,pairSky} from '../../../assets/lighting/sky/cloud-sheet.mjs';
import {cloudCover,skySectors} from '../../../src/render/cloud-cover.mjs';
import {bakeSkyVisibility,skyViews} from '../../../src/render/sky-visibility.mjs';
import {installHeightAtmosphere} from '../../../src/render/height-atmosphere.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';

// A stalled optional photograph must not own the launch gate.
let finishOptional,wasLate;
const pending=pairSky(Promise.resolve('primary'),async accept=>{
 await new Promise(resolve=>{finishOptional=resolve;});
 wasLate=!accept();
},1);
assert.deepEqual(await pending,['primary',undefined]);finishOptional();await Promise.resolve();
assert(wasLate,'a late image must be released before the large canvas conversion');
assert.deepEqual(await pairSky(Promise.resolve('primary'),async()=>42),['primary',42]);
let disposed=false;
await assert.rejects(pairSky(Promise.reject(Error('missing primary')),async()=>({
 dayCondensate:{value:{dispose(){disposed=true;}}}
})),/missing primary/);
assert(disposed,'release the secondary cloud field after failed primary illumination');

// A neutral cloud covers the eastern half of the sky. The raw image has
// its zenith at the top, while the RG data texture has the horizon at y=0.
const w=256,h=64,rgba=new Uint8Array(4*w*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const k=4*((h-1-y)*w+x);
 rgba.set(x>=w/2?[91,91,91,255]:[15,36,86,255],k);
}
const data=cloudOptics(rgba,w,h,{x:.89,y:.52},false);
const opacity=(x,y)=>data[2*(x+y*w)];
assert.equal(opacity(145,29),255);
assert.equal(opacity(78,29),0);
assert.equal(opacity(227,33),0,'an imported solar disc cannot become a second key');
assert.equal(opacity(145,0),0,'haze below cloud base is not an occluder');
const root=new T.Group(),track={root,circuitId:'ginestre',length:80,sample:x=>({x,y:0,z:12})};
const sun=new T.DirectionalLight();
sun.position.set(1,1,0).normalize();
const sheet={height:h,width:w,data,profile:new T.Vector4(0,1,1000,.8),
 light:new T.Vector4(1,.86,.75,.6),level:1,sun:sun.position};
const sky={sheet,rgba:new Uint8Array(w*h*4),w,h,decode:[.1]};
const fields=cloudCover(T,track,null,sun.position,sky);
const projected=fields.texture.image.data;
assert.equal(projected[128+256*92],128,'an opening cannot amplify the direct sun');
assert.equal(projected[128+256*164],230,'cloud on the solar ray reduces sunlight at the receiver');
const sectors=skySectors(sky,skyViews(T,track,sun));
assert(sectors.incident[0]>sectors.incident[2]&&sectors.incident[2]>Math.PI*.1);
assert(Math.abs(sectors.weights.reduce((sum,x)=>sum+x,0)-8)<1e-8);
fields.texture.dispose();

// The static survey must use the same alpha discard as the live shadow,
// even for a procedural canopy that does not populate material.map.
const scene=new T.Scene(),group=new T.Group(),leaf=new T.MeshStandardMaterial({alphaTest:.36});
lightFoliage(T,leaf);
const tree=new T.Mesh(new T.PlaneGeometry(),leaf);
const shadow=tree.customDepthMaterial=new T.MeshDepthMaterial({alphaTest:.36});
shadow.onBeforeCompile=s=>{s.uniforms.sprigCoverage={value:.43};};
shadow.customProgramCacheKey=()=>'test-needle-depth';
group.add(tree,sun);scene.add(group,root);
scene.fog=new T.FogExp2(0xacbdd1,.00065);
const terrain={sun,group,sky:{material:{uniforms:{radiance:{value:new T.Texture({})}}}}};
const atmosphere=installHeightAtmosphere(T,scene,terrain,track);
const renderer={capabilities:{maxTextureSize:4096},getRenderTarget:()=>null,setRenderTarget(){},clear(){},
 render(s){
  const m=s.children[0].material;
  assert.notEqual(m,shadow);assert.equal(m.colorWrite,false);
  assert.equal(m.customProgramCacheKey(),'test-needle-depth');
  const shader={uniforms:{}};
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.sprigCoverage.value,.43);
 }};
let lights;
const original=globalThis.document;
try{
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},
  getImageData:(_x,_y,width,height)=>({data:new Uint8Array(4*width*height).fill(79)})})})};
 lights=bakeSkyVisibility(T,renderer,scene,terrain,track,'clear');
}finally{
 if(original===undefined)delete globalThis.document;
 else globalThis.document=original;
}
lights.capture();
const shader={...T.ShaderLib.standard,uniforms:{}};
leaf.onBeforeCompile(shader,renderer);
assert.equal(shader.defines.SITE_LEAF,1,'back lighting is not restricted to one woodland');
assert.equal(shadow.colorWrite,true);
assert(shader.uniforms.coastAirBeam.value>0);
assert.equal(shader.fragmentShader.match(/sampler2DShadow siteDepth/g).length,1);
assert.match(shader.fragmentShader,/direct=columnSun\(ray,range\)/);
atmosphere.setWeather('rain');
assert.equal(shader.uniforms.coastAirBeam.value,0,'the wet column retains its own scattering');
lights.dispose();atmosphere.dispose();leaf.dispose();tree.geometry.dispose();shadow.dispose();
console.log('PASS sky volume, calibrated cloud transmission, procedural depth and daylight scattering');

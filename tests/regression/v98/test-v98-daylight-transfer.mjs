import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {installCelestial} from '../../../assets/lighting/sky/registered-light.mjs';
import {skySectors} from '../../../src/render/cloud-cover.mjs';
import {skyViews,bakeSkyVisibility} from '../../../src/render/sky-visibility.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {bakeGroundCover,noteCanopy} from '../../../src/render/ground-cover.mjs';

// Measured horizontal integral of the two bundled sunset plates, with
// the solar disc removed. Check the receiver before tone mapping.
for(const low of [false,true]){
 const scene=new T.Scene(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
 const group=new T.Group(),terrain={group,sun},renderer={toneMappingExposure:1};
 scene.fog=new T.FogExp2();group.add(sun,hemi);scene.add(group);
 const fake={...T,TextureLoader:class{load(url,done){done(new T.Texture());}},
  PMREMGenerator:class{fromScene(){return new T.WebGLRenderTarget(1,1);}dispose(){}}};
 await installCelestial(fake,renderer,scene,terrain,'city',low,'grand');
 const {level,radiance}=terrain.sky.material.uniforms;
 const y=hemi.color.r*.2126+hemi.color.g*.7152+hemi.color.b*.0722;
 const e=(low?.66631:.66639)*level.value*scene.environmentIntensity+y*hemi.intensity;
 assert(e*.18/Math.PI>.14&&e*.18/Math.PI<.16,'sunset pavement stays readable in open shade');
 assert.equal(renderer.toneMappingExposure,1);
 assert.equal(radiance.value.generateMipmaps,!low);
 terrain.disposeSky();
}

const group=new T.Group(),scene=new T.Scene(),sun=new T.DirectionalLight();
sun.position.set(-5,7,4);group.add(sun);scene.add(group);
const track={circuitId:'forest',root:new T.Group(),length:80,sample:x=>({x,y:0,z:10})};
const views=skyViews(T,track,sun),w=64,h=16;
const sample={w,h,decode:[0,1,2],rgba:new Uint8Array(4*w*h).fill(1)};
const uniform=skySectors(sample,views);
assert(uniform.weights.every(k=>Math.abs(k-1)<1e-8));
assert(uniform.incident.every(k=>Math.abs(k-Math.PI)<1e-8),'unit hemisphere integrates to pi');
for(let y=0;y<h;y++)sample.rgba.fill(2,4*w*y,4*w*(y+.5));
const left=skySectors(sample,views);
const right=skySectors({...sample,solar:new T.Vector3(.5,.5,.5)},views);
assert(left.weights.some(k=>k>1.15),'a brighter sky opening gets a larger share');
for(let i=0;i<8;i++)assert(Math.abs(left.weights[i]-right.weights[(i+4)%8])<1e-7);
assert(Math.abs(left.weights.reduce((a,b)=>a+b)-8)<1e-7,'rotation conserves energy');

// Compile the three distinct receivers and the static emitters with
// the actual hooks. The camera and foreground can move after the bake.
const geometry=new T.BoxGeometry(4,6,8),slope=new T.MeshStandardMaterial();
const foliage=new T.MeshStandardMaterial(),steel=new T.MeshStandardMaterial();
lightFoliage(T,foliage);
const rack=new T.InstancedMesh(geometry,steel,1);
rack.setColorAt(0,new T.Color(.31,.22,.12));
group.add(new T.Mesh(geometry,slope),new T.Mesh(geometry,foliage),rack);
noteCanopy(group,20,10,'pine',8,15);
bakeGroundCover(T,group,slope,()=>0,track);
const sky={material:{uniforms:{radiance:{value:new T.Texture({})},
 plateSolar:{value:new T.Vector3(.5,.5,.5)}}}};
let measured=0,emitter;
const renderer={isWebGLRenderer:true,capabilities:{maxTextureSize:4096},extensions:{has:()=>true},
 getRenderTarget:()=>null,setRenderTarget(){},clear(){},render(world){
  const instance=world.children.find(o=>o.isInstancedMesh);
  if(instance?.material.isShaderMaterial)emitter=instance.material;
 }};
const old=globalThis.document;
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData(x,y,w,h){
 measured++;return {data:new Uint8Array(w*h*4).fill(80)};
}})})};
let light;
try{light=bakeSkyVisibility(T,renderer,scene,{group,sun,sky,climate:'forest'},track,'clear');}
finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
light.capture();
const [hill,leaf,metal]=[slope,foliage,steel].map(m=>{
 const s={...T.ShaderLib.standard,uniforms:{}};
 m.onBeforeCompile(s,renderer);return s;
});
assert.equal(measured,1,'cloud projection and sky visibility share one decoded dome');
assert.equal(hill.defines.SITE_HEIGHTFIELD,1);
assert(!metal.defines.SITE_HEIGHTFIELD&&!leaf.defines.SITE_HEIGHTFIELD);
const {cam}=views[0];
const step=Math.max(cam.right-cam.left,cam.top-cam.bottom)/2048;
assert(Math.abs(hill.uniforms.siteDir.value[0].w-step)<1e-8,'receiver bias scales with the shadow texel');
assert.match(hill.fragmentShader,/incidence\/\(incidence\*incidence\+\.0049\)/);
assert.match(hill.fragmentShader,/siteDir\[0\]\.w\*\([^;]*grazing[^;]*spread/,'guard both broad slopes and grazing ridges');
assert.match(metal.fragmentShader,/surface=cross\(dFdx\(p\),dFdy\(p\)\)/);
assert(leaf.uniforms.crownIrradiance.value.y>0&&!metal.uniforms.crownIrradiance);
assert.equal(emitter.uniforms.cloudOpacity.value,hill.uniforms.cloudOpacity.value);
assert.equal(emitter.uniforms.pigment.value.g,1,'do not multiply a painted instance by fallback grey');
light.dispose();
console.log('PASS dusk metering, directional sky energy, leaf transmission, grazing terrain and first return.');

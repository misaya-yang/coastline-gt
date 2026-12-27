import assert from 'node:assert/strict';
import {readSelection,selectionHref} from '../../../src/app/selection.mjs';
import {GAME_CATALOG as catalog} from '../../../src/catalog/game-catalog.mjs';
import {drivingRenderer,profileClock,renderProfile} from '../../../src/render/targets.mjs';
import {createOptics} from '../../../src/render/optics.mjs';
import * as T from '../../../vendor/three/build/three.module.js';

function driver(name='ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max)',msaa=[4,2],limit=16384){
 const gl={
  MAX_RENDERBUFFER_SIZE:1,MAX_VIEWPORT_DIMS:2,RENDERER:3,
  getParameter:key=>[null,limit,[limit,limit],'WebKit WebGL',name][key],
  getExtension:key=>key==='EXT_color_buffer_float'||(key==='WEBGL_debug_renderer_info'&&name?{UNMASKED_RENDERER_WEBGL:4}:null),
  getInternalformatParameter:()=>new Int32Array(msaa)
 };
 return {capabilities:{maxTextureSize:limit,maxCubemapSize:limit},getContext:()=>gl};
}
// Preserve one canvas on native GPUs and after a rejected fallback. On a
// software renderer retire the empty multisample buffer before world setup.
for(const [name,fail] of [['Apple M4 Max',false],[null,false],['SwiftShader',true],['SwiftShader',false]]){
 const retired=[],lost=[],made=[];
 const original={cloneNode:()=>({}),replaceWith:c=>visible=c};
 let visible=original;
 class Renderer {
  constructor({canvas,antialias}){
   made.push(antialias);
   if(!antialias&&fail)throw Error('driver refused a second context');
   const gl=driver(name).getContext();
   gl.getContextAttributes=()=>({antialias});
   this.getContext=()=>gl;
   this.domElement=canvas;
  }
  dispose(){retired.push(this.domElement);}
  forceContextLoss(){lost.push(this.domElement);}
 }
 const active=drivingRenderer({WebGLRenderer:Renderer},original,'default');
 const swap=name==='SwiftShader'&&!fail;
 assert.equal(active.domElement,visible);
 assert.equal(visible!==original,swap);
 assert.deepEqual(made,name==='SwiftShader'?[true,false]:[true]);
 assert.deepEqual(retired,swap?[original]:[]);
 assert.deepEqual(lost,retired);
}
const desktop=driver();
for(const quality of ['eco','low','standard','high']){
 const query='?car=930&circuit=ginestre&quality='+quality+'&resolution=720p';
 const choice=readSelection(catalog,query);
 assert.equal(selectionHref(catalog,choice,'garage'),'./garage.html'+query);
 assert.deepEqual(renderProfile(desktop,choice).fixed,[1280,720]);
}
assert.deepEqual(readSelection(catalog,'?quality=fake&resolution=9999p'),readSelection(catalog));
const standard=renderProfile(desktop,{});
assert.equal(standard.quality,'standard');
assert.equal(standard.low,false);
assert.equal(standard.samples,2);
assert.equal(standard.fullOptics,false);
assert.equal(renderProfile(driver(null),{}).software,false,'masked renderer is not a software signal');
assert.equal(renderProfile(desktop,{},true).quality,'low');
assert.equal(renderProfile(driver(undefined,[4],2048),{}).quality,'eco');
const high=renderProfile(desktop,{quality:'high'});
assert.equal(high.samples,4);
assert.equal(high.fullOptics,true);
assert.equal(profileClock(high),null);
assert.equal(profileClock(renderProfile(desktop,{quality:'low'})),null);
const max={quality:'standard',resolution:'2160p',lighting:'ultra'};
const fixed=renderProfile(desktop,max,true);
assert.equal(fixed.ultra,true);
assert.equal(fixed.fullOptics,true);
assert.deepEqual(fixed.fixed,[3840,2160]);
assert.equal(renderProfile(desktop,{quality:'eco',resolution:'1440p'}).limited,true);
assert.deepEqual(renderProfile(desktop,{quality:'eco',resolution:'1080p'}).fixed,[1920,1080]);
for(const mode of [{resolution:'native'},max,{quality:'eco',resolution:'720p'}]){
 const clock=profileClock(renderProfile(desktop,mode));
 assert.equal(clock.adaptive,false);
 for(let i=0;i<720;i++)assert.equal(clock.observe(.06),false,'never resize a fixed buffer while pacing');
}

// A software driver can have higher attachment limits than a real GPU.
for(const name of ['ANGLE (Google, Vulkan 1.3 (SwiftShader Device (LLVM 10.0.0)))',
                   'llvmpipe (LLVM 15.0, 256 bits)','Mesa softpipe','Microsoft Basic Render Driver']){
 const p=renderProfile(driver(name,[4],8192),max);
 assert.ok(p.software&&p.low&&p.compact&&p.limited);
 assert.equal(p.quality,'eco');
 assert.equal(p.targetHz,30);
 assert.equal(p.samples,0);
 assert.equal(p.ultra,false);
 assert.equal(p.fixed,null);
 const c=profileClock(p);
 assert.deepEqual(c.raster(1920,1080,2),[480,270]);
 for(let i=0;i<180;i++)assert.equal(c.observe(.088),false,'avoid repeated CPU buffer reallocation on launch');
 for(let i=0;i<1080;i++)c.observe(1/30);
 assert.deepEqual(c.raster(1920,1080,2),[640,360],'a faster CPU driver may earn back detail');
 for(let i=0;i<12;i++)c.observe(.08);
 assert.deepEqual(c.raster(1920,1080,2),[576,324]);
 for(let i=0;i<180;i++)c.observe(.09);
 assert.deepEqual(c.raster(1920,1080,2),[480,270]);
}

for(const hz of [60,75,90,120,144,165]){
 const c=profileClock(standard);
 let last=0,frames=0;
 for(let n=0;n<20*hz;n++){
  const now=201+n*1000/hz;
  if(!c.due(now))continue;
  if(last)c.observe((now-last)/1000);
  last=now;frames++;
 }
 assert.ok(Math.abs(frames-1200)<=1,'standard must not run faster on high-refresh panels');
 assert.equal(c.level,3,'non-integral refresh must not trigger spurious resize');
}
const c=profileClock(standard);
assert.deepEqual(c.raster(1920,1080,2),[1600,900]);
assert.deepEqual(c.raster(1280,720,1),[1280,720]);
for(let i=0;i<180;i++)c.observe(i===50?.40:1/60);
assert.equal(c.level,3,'a camera cut is not sustained overload');
for(let i=0;i<180;i++)c.observe(.025);
assert.deepEqual(c.raster(1280,720,1),[1152,648]);
for(let i=0;i<6*180;i++)c.observe(1/60);
assert.equal(c.level,3);

// Inspect the actual target and resolve variant, not just the menu label.
let target,material;
const renderer={...desktop,info:{render:{calls:1,triangles:3}},
 getDrawingBufferSize:v=>v.set(1600,900),getRenderTarget:()=>null,
 setRenderTarget(t){if(t)target=t;},render(s){if(s.children.length)material=s.children[0].material;}};
const optics=createOptics(T,renderer,{weather:'rain',samples:standard.samples,balanced:true,
 vehicleReturn:()=>assert.fail('standard does not need a second mirror geometry pass')});
optics.resize();
optics.render(new T.Scene(),new T.PerspectiveCamera(),false);
assert.equal(target.samples,2);
assert.equal(target.texture.type,T.HalfFloatType);
for(const key of ['ROAD_RAIN','BALANCED_OPTICS','LANDSCAPE_CONTACT'])assert.equal(material.defines[key],1);
optics.dispose();
console.log('Device classes, software fallback, independent targets, frame pacing and balanced wet optics PASS');

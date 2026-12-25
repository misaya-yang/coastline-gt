import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeProbe} from '../../../assets/lighting/automotive-light.mjs';
import {createStudioAreaShadow,studioShadowSamples} from '../../../assets/lighting/studio/area-shadow.mjs';
import {createStudioFloorReflection} from '../../../assets/lighting/studio/floor-reflection.mjs';
import {createShowroomStudio} from '../../../assets/lighting/studio/showroom.mjs';
import {createStudioSpecular} from '../../../assets/lighting/studio/specular-panels.mjs';

const panels=[
  {center:[-2,5.7,.7],width:4.16,length:8.35,tilt:.92},
  {center:[3.5,4.3,-2],width:1.9,length:6.52,tilt:-1.14}
];
for(const small of [false,true]){
  const samples=studioShadowSamples(panels,small);
  assert.equal(samples.length,small?10:22);
  assert(Math.abs(samples.reduce((weight,sample)=>weight+sample.weight,0)-1)<1e-12);
  for(const [index,{position}] of samples.entries()){
    const panel=panels[index<samples.length-4?0:1];
    const normalized=(position[0]-panel.center[0])/panel.width;
    assert(Math.abs(normalized)<.5);
    assert(Math.abs(position[2]-panel.center[2])<panel.length/2);
    assert(Math.abs(position[1]-panel.center[1]-panel.tilt*normalized)<1e-12);
  }
}

const framebuffer=new T.WebGLRenderTarget(33,33);
const renderHistory=[],renderer={
  autoClear:true,shadowMap:{enabled:true},target:framebuffer,color:new T.Color(0x222022),alpha:.17,
  clear(){},getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},
  getClearColor(out){return out.copy(this.color);},getClearAlpha(){return this.alpha;},
  setClearColor(color,alpha){this.color.set(color);this.alpha=alpha;},
  render(scene){renderHistory.push(scene.children.length);}
};
const originalColor=renderer.color.getHex();
const occlusion=createStudioAreaShadow(T,renderer,panels,true);
const root=new T.Group(),geometry=new T.BoxGeometry(2,1.33,4.5);
const body=new T.MeshBasicMaterial();
const glass=new T.MeshBasicMaterial({opacity:.29,transparent:true});
root.add(new T.Mesh(geometry,body),new T.Mesh(geometry,glass));
const hidden=new T.Mesh(geometry,body);hidden.visible=false;root.add(hidden);
occlusion.bake(root);
assert.equal(occlusion.active.value,1);
assert.equal(renderHistory.length,20);
assert(renderHistory.every(n=>n===1),'visible opaque geometry in every finite-light pass');
assert.equal(renderer.getRenderTarget(),framebuffer);
assert.equal(renderer.color.getHex(),originalColor);
assert.equal(renderer.getClearAlpha(),.17);
assert.equal(renderer.autoClear,true);
assert.equal(renderer.shadowMap.enabled,true);
occlusion.bake(null);
assert.equal(occlusion.active.value,0);
assert.equal(renderHistory.length,20);
occlusion.dispose();

const room=new T.Scene(),floor=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial());
const camera=new T.PerspectiveCamera(35,1920/1080,.1,140);
camera.position.set(7,1.35,5);camera.lookAt(0,.7,0);camera.updateMatrixWorld();
let captures=0,removed=0;
const reflectionRenderer={...renderer,extensions:{has:()=>true},xr:{enabled:true},
  shadowMap:{enabled:true,autoUpdate:true},state:{buffers:{depth:{setMask(){}}}},
  render(_,virtual){
    captures++;
    assert.equal(floor.visible,false,'the planar floor is excluded from its reflection');
    assert(Math.abs(virtual.position.y+camera.position.y)<1e-9);
    assert(virtual.projectionMatrix.elements.every(Number.isFinite));
  }
};
const tile=createStudioFloorReflection(T,reflectionRenderer,{small:true});
assert.equal(tile.texture.image.width,320);
tile.update(room,camera,floor);
assert.equal(captures,0,'an empty or retired stage does not render a reflection');
tile.invalidate(true);
tile.update(room,camera,floor);tile.update(room,camera,floor);
assert.equal(captures,1,'static camera frames reuse the reflection');
camera.position.x+=.009;camera.updateMatrixWorld();tile.update(room,camera,floor);
assert.equal(captures,1,'blurred reflection ignores subpixel camera movement');
tile.invalidate();tile.update(room,camera,floor);
assert.equal(captures,2,'paint changes invalidate a stationary reflection');
camera.position.x+=.1;camera.updateMatrixWorld();tile.update(room,camera,floor);
assert.equal(captures,3,'a moving camera refreshes the reflection');
assert(floor.visible&&reflectionRenderer.xr.enabled&&reflectionRenderer.shadowMap.autoUpdate);
assert.equal(reflectionRenderer.getRenderTarget(),framebuffer);
const secondRenderer={...reflectionRenderer,shadowMap:{enabled:false},getContext:()=>({isContextLost:()=>false})};
const previousEnvironment=new T.Texture();room.environment=previousEnvironment;
const studio=createShowroomStudio(T,secondRenderer,room,()=>({
  fromScene:()=>({texture:new T.Texture(),dispose(){removed++;}}),dispose(){}
}),{small:true});
assert.notEqual(room.environment,previousEnvironment);
const compiled=[],reflectedUniforms=[],materialPrograms=new WeakMap();
secondRenderer.properties={get:material=>materialPrograms.get(material)};
secondRenderer.compile=(subject,view,target)=>{
  assert.equal(target,room,'both passes use the lit showroom');
  const visible=[];subject.traverse(mesh=>visible.push(mesh));
  assert(!visible.includes(hidden),'hidden trim is excluded from precompilation');
  const mirror=view!==camera;
  assert.equal(visible.some(mesh=>mesh.name.includes('polished concrete')),!mirror);
  assert.equal(secondRenderer.getRenderTarget()===framebuffer,!mirror);
  if(mirror)assert(Math.abs(view.position.y+camera.position.y)<1e-9);
  const materials=new Set(visible.flatMap(mesh=>mesh.material));
  for(const material of materials){
    if(!materialPrograms.has(material))materialPrograms.set(material,{programs:new Map()});
    materialPrograms.get(material).programs.set(mirror?'mirror':'main',{
      program:{},isReady:()=>true,getUniforms:()=>reflectedUniforms.push(mirror?'mirror':'main')
    });
  }
  compiled.push(mirror?'mirror':'main');
  return materials;
};
room.add(root);
studio.setCar(root);
await studio.compileAsync(camera,()=>true);
assert.deepEqual(compiled,['main','mirror']);
assert(reflectedUniforms.includes('main')&&reflectedUniforms.includes('mirror'));
assert.equal(secondRenderer.getRenderTarget(),framebuffer,'shader warm-up does not strand the render target');
assert.equal(captures,3,'shader warm-up does not submit a visible or mirror draw');
const settled=reflectedUniforms.length;
await studio.compileAsync(camera,()=>false);
assert.equal(compiled.length,2,'superseded warm-up cannot submit shader work');
assert.equal(reflectedUniforms.length,settled,'superseded warm-up cannot reflect program uniforms');
room.remove(root);
studio.loseContext();studio.loseContext();
assert.equal(room.environment,previousEnvironment,'lost context detaches its PMREM before a new context can exist');
assert.equal(removed,1,'a lost context retires its probe once');
studio.restore(false);
assert.equal(room.environment,previousEnvironment,'late HDR callbacks cannot recreate a probe during loss');
studio.restore();
assert.notEqual(room.environment,previousEnvironment,'the restored context receives a fresh PMREM');
assert.equal(removed,1,'restore must not dispose any target created by the lost context');
studio.dispose();studio.dispose();
assert.equal(room.environment,previousEnvironment);
assert.equal(room.children.length,0,'unmount detaches the complete studio');
assert.equal(removed,2,'unmount retires the restored PMREM only once');
tile.dispose();tile.update(room,camera,floor);
assert.equal(captures,3,'retired reflections cannot submit GPU work');

const paint=new T.MeshPhysicalMaterial({clearcoat:.89});
const painter=shader=>{shader.fragmentShader+='\n// car-specific coat';};
paint.onBeforeCompile=painter;
const parked=new T.Mesh(geometry,paint);
const finite=createStudioSpecular(T);
finite.mount(parked);
const installed=paint.onBeforeCompile;
finite.mount(parked);
assert.equal(paint.onBeforeCompile,installed,'paint edits reuse the studio shader adapter');
const shader={vertexShader:'#include <common>\n#include <worldpos_vertex>',
  fragmentShader:'#include <envmap_physical_pars_fragment>'};
paint.onBeforeCompile(shader);
assert(shader.vertexShader.includes('studioSurfacePoint=(modelMatrix*studioPoint).xyz'));
assert(shader.fragmentShader.includes('studioNearRadiance(studioSurfacePoint,reflectVec,roughness)'));
assert(shader.fragmentShader.includes('car-specific coat'));
assert.equal(paint.clearcoat,.89,'the studio changes incident light without touching paint properties');
const edited=paint.clone(),stockKey=paint.customProgramCacheKey();
edited.customProgramCacheKey=()=>stockKey+'|paint-editor';
edited.onBeforeCompile=function(shader,renderer){installed.call(this,shader,renderer);};
parked.material=edited;
finite.mount(parked);
assert.equal(edited.customProgramCacheKey(),stockKey+'|paint-editor','an editing shader that incorporates the studio adapter is not wrapped again');
edited.customProgramCacheKey=()=>"an-editing-shader-with-unlabelled-adapter";
finite.mount(parked);
const editedShader={vertexShader:'#include <common>\n#include <worldpos_vertex>',
 fragmentShader:'#include <envmap_physical_pars_fragment>'};
edited.onBeforeCompile(editedShader);
assert.equal(editedShader.vertexShader.match(/varying vec3 studioSurfacePoint;/g).length,1,'chained material hooks cannot duplicate vertex declarations');
finite.dispose();
assert.equal(paint.onBeforeCompile,painter,'unmount preserves the original vehicle shader');

const hdr=await readFile(new URL('../../../assets/lighting/studio/studio-small-09.rgbe.gz',import.meta.url));
assert.equal(createHash('sha256').update(hdr).digest('hex'),'395d2708af4412db834b395a612e63108d892c3e8e5c1fc5e041ef7c66de5297');
const radiance=decodeProbe(T,gunzipSync(hdr));
assert.equal(radiance.image.width,512);
assert.equal(radiance.image.height,256);
assert.equal(radiance.mapping,T.EquirectangularReflectionMapping);
assert(radiance.image.data.some(value=>value>0x3c00),'bright panels retain values above one');
console.log('Studio: finite panel coverage, reflection invalidation, renderer and stage lifecycle, low-tier budget and linear HDR payload.');

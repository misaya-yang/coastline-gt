import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createOptics,drawingPixelRatio,nativePixelRatio,drivingDetail} from '../../../src/render/optics.mjs';
import {chaseDistance,drivingFov} from '../../../src/render/pursuit-lens.mjs';
import {makeTimingPosts} from '../../../src/render/timing-posts.mjs';
import {applyWeather} from '../../../src/weather/weather.mjs';
import {createTrack} from '../../../src/world/track.mjs';

// Approximate angular width at the rear bumper, not the origin under the front seats.
function tailWidth(speed,boost){
 const distance=chaseDistance(1,speed,boost)-2.12;
 return 1/(distance*Math.tan(Math.PI/360*drivingFov(1,speed,boost,false,false)));
}
for(const v of [14,21,30,35])assert.ok(tailWidth(v,1)/tailWidth(14,0)>.86);
assert.ok(drivingFov(0,28,1,false,false)>2+drivingFov(0,28,0,false,false));
assert.equal(chaseDistance(0,0,0),7.38);
for(const mesa of [false,true]){
 const high=drivingDetail(false,false,mesa);
 assert.equal(high.canDropShadow,false,'high detail must retain moving shadows');
 assert.equal(drawingPixelRatio(1440,810,1,high.floor,false,true)*1440,1224);
 assert.deepEqual(drivingDetail(true,false,mesa),{floor:.55,canDropShadow:!mesa});
 assert.deepEqual(drivingDetail(true,true,mesa),{floor:.55,canDropShadow:false});
}
assert.equal(drawingPixelRatio(1280,720,1,1,false,true),1);
assert.equal(drawingPixelRatio(1920,1080,1,1,false,true),1);
assert.equal(drawingPixelRatio(3840,2160,1,1,false,true)*3840,1920);
assert.equal(drawingPixelRatio(1280,720,2,1,true,false),1.12);
for(const [w,h] of [[393,852],[844,390],[430,932]]){
 const touch=drawingPixelRatio(w,h,3,1,true,false);
 assert(w*h*touch*touch<=880001 && touch>1.45 && touch<=1.6);
 assert.equal(drawingPixelRatio(w,h,3,.82,true,false),touch*.82);
 assert.equal(drawingPixelRatio(w,h,1,1,true,false),1);
}
assert.ok(drawingPixelRatio(5120,2880,2,.8,false,true)<.4);
const panel=drawingPixelRatio(1512,982,2,1,false,true);
assert.deepEqual([Math.floor(1512*panel),Math.floor(982*panel)],[2184,1418]);
assert.equal(nativePixelRatio(1512,982,2),2);
assert(nativePixelRatio(3840,2160,2)===1,'opt-in native target preserves the UHD attachment limit');
const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const gate=makeTimingPosts(T,track);
for(const part of gate.children){
 assert.ok(Math.abs(part.position.x)>track.width);
 assert.ok(!part.material.transparent&&part.material.depthWrite,'solid rather than floating light columns');
}
const weather=applyWeather(T,scene,{},track,{weather:'rain'});
const spray=scene.getObjectByName('Weather / rear tyre water fans');
const pos=track.sample(8),camera=new T.PerspectiveCamera();
const strength=spray.geometry.attributes.wxThrow;
const throwAt=speed=>{
 const version=strength.version;
 for(let i=0;i<10;i++)weather.update(camera,{...pos,speed,surface:'asphalt'},1/30);
 assert.ok(strength.version>version,'particle intensity must actually upload on subsequent frames');
 return Math.max(...strength.array);
};
const slow=throwAt(6),fast=throwAt(26);
assert.ok(slow<.09&&fast>slow*5&&fast<.7);
weather.dispose();

// A shell standing in for the renderer checks resource routing only. Pixel
// correctness and frame times need the actual browser replays.
let renderTarget=null;
const draws=[],gl={getExtension:()=>true,getInternalformatParameter:()=>[4]};
const renderer={
 getDrawingBufferSize(v){v.set(1280,720);},getContext:()=>gl,
 setRenderTarget(v){renderTarget=v;},getRenderTarget:()=>renderTarget,
 info:{render:{calls:1,triangles:3}},
 render(s){draws.push([s,renderTarget]);},
 compileAsync(){return Promise.resolve();}
};
assert.equal(createOptics(T,renderer,{coarse:true}),null);
assert.equal(createOptics(T,{getContext:()=>({getExtension:()=>false})},{}),null);
const post=createOptics(T,renderer,{weather:'rain'});
const wetSky=new T.WebGLCubeRenderTarget(128);
post.setWetSky(wetSky.texture);
post.resize();
await post.compile(scene,camera);
assert.equal(renderTarget,null);
post.render(scene,camera,false);
assert.equal(draws.length,2);
assert.equal(draws[0][1].texture.type,T.HalfFloatType);
assert.equal(draws[0][1].samples,4);
assert.ok(draws[0][1].depthTexture.isDepthTexture);
assert.equal(draws[1][1],null);
assert.equal(draws[1][0].children[0].material.uniforms.depthMap.value,draws[0][1].depthTexture);
assert.equal(post.stats.calls,2);
const resolve=draws[1][0].children[0].material;
assert.equal(resolve.defines.LANDSCAPE_CONTACT,1);
assert.match(resolve.fragmentShader,/if\(coverage>horizon\)/,'repeated occluders cover only a single horizon');
assert.match(resolve.fragmentShader,/textureLod\(radiance,hit,0\.\)/,'the shaded surface gathers neighbouring diffuse light');
assert.match(resolve.fragmentShader,/src.a<.99&&-point.z<98./,'distant crevices cannot extend the wet reflection march');
assert.equal(resolve.uniforms.wetSky.value,wetSky.texture);
assert.equal(resolve.uniforms.wetSkyWidth.value,128);
assert.equal(resolve.defines.LOCAL_WET_SKY,1,'the sky tap is in the existing resolve');
assert(resolve.fragmentShader.indexOf('col=mix(col,unresolved,smoothstep(70.,98.,-point.z))')>
 resolve.fragmentShader.indexOf('col=rainReflection('),'fade the full reflection at the far depth cutoff');
renderer.getDrawingBufferSize=v=>v.set(3840,2160);
post.resize();
assert.equal(post.active,false);
post.render(scene,camera,false);
assert.equal(draws.length,3);
assert.equal(draws[2][1],null);
post.dispose();
for(const options of [{weather:'clear'},{low:true,weather:'rain'},{mesa:true,weather:'rain'}]){
 const independent=createOptics(T,renderer,options);
 renderer.getDrawingBufferSize=v=>v.set(1280,720);
 independent.setWetSky(wetSky.texture);
 independent.resize();independent.render(scene,camera,false);
 assert.equal(!!draws.at(-1)[0].children[0].material.defines.LANDSCAPE_CONTACT,!options.low&&!options.mesa);
 assert(!draws.at(-1)[0].children[0].material.uniforms.wetSky,'no unused sampler on alternate paths');
 independent.dispose();
}
wetSky.dispose();
const panelPass=createOptics(T,renderer,{native:true});
renderer.getDrawingBufferSize=v=>v.set(3024,1964);
panelPass.resize();assert(panelPass.active,'native still includes HDR depth, wet optics and resolve');
panelPass.dispose();
console.log('PASS: wet film, spray upload, lens, timing posts, HDR depth resolve and fallback paths.');

// Exercise the real rig. A hard camera cut must invalidate the exposure,
// including cuts behind the car and transitions to an unobstructed hood.
const {quarterPose}=await import('../../../src/render/pursuit-lens.mjs');
const {createCar}=await import('../../../src/vehicles/car.mjs');
const car=await createCar(T,new T.Scene(),{model:'amggt'});
const q={x:0,y:0,z:0,yaw:0,speed:38,steer:0};
const look=new T.Vector3(),want=new T.Vector3(),forward=new T.Vector3(0,0,1);
quarterPose(want,look,q,forward,1,()=>.46);
assert.ok(want.x < -3 && want.z < -4 && want.y>.9 && look.z>0);
const glTest=createOptics(T,renderer,{weather:'clear'});
renderer.getDrawingBufferSize=v=>v.set(1280,720);
glTest.resize();
camera.position.copy(want);
camera.lookAt(look);
camera.updateMatrixWorld();
for(let i=0;i<4;i++){
 q.z+=38/60;
 car.update(q,1/60);car.root.updateMatrixWorld(true);
 glTest.render(scene,camera,false,q,1/60,true,car);
}
const u=draws.at(-1)[0].children[0].material.uniforms;
assert.ok(u.exposureTime.value>0&&u.exposureTime.value<.004);
for(const w of u.spin.value)assert.ok(Math.abs(w.w-38/.33561)<1,'exposure uses actual live AMG wheel rates');
glTest.resetMotion();
glTest.render(scene,camera,false,q,1/60,true,car);
assert.equal(u.shutter.value,0);
car.root.visible=false;
glTest.render(scene,camera,false,q,1/60,true,car);
assert.ok(u.carEye.value.z>camera.near,'hidden shell cannot mask the road');
glTest.render(scene,camera,false,q,1/60,false,car);
assert.equal(u.exposureTime.value,0);
glTest.dispose();
console.log('PASS: real AMG steering pivots, shutter limits, view cuts, hood and calm mode.');

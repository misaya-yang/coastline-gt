import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createWheelSpray} from '../../../src/weather/wheel-spray.mjs';
import {rainfall} from '../../../src/weather/rainfall.mjs';
import {wetBodywork,setCanyonPaintRain} from '../../../src/weather/rain-on-paint.mjs';
import {installLensRain} from '../../../src/render/lens-rain.mjs';
import {canyonAir} from '../../../src/weather/canyon-air.mjs';

function drive({depth,speed,low=false,lateralAccel=0}){
 const track={circuitId:'desert',width:6.2,
  project:(x,z)=>({s:z,lateral:x}),surfaceY:()=>0,roadWetness:()=>depth};
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const spray=createWheelSpray(T,scene,track,null,{low,canyon:true});
 const state={x:0,y:0,z:0,yaw:0,speed,vx:0,vz:speed,lateralAccel};
 for(let i=0;i<120;i++){
  state.z+=speed/60;
  camera.position.set(0,2.2,state.z-7);
  spray.update(camera,state,1/60);
 }
 const mesh=scene.getObjectByName('Weather / tyre wake and splash');
 const sheets=scene.getObjectByName('Weather / tyre water sheets');
 const {birthPosition,ejection,sprayState,sprayShape}=mesh.geometry.attributes;
 const clock=mesh.material.uniforms.sprayClock.value;
 const drops=[],mist=[];
 for(let i=0;i<sprayState.count;i++){
  const age=clock-sprayState.getX(i);
  if(age<0||age>=sprayState.getY(i))continue;
  const entry={x:birthPosition.getX(i),z:birthPosition.getZ(i),radius:sprayShape.getX(i),v:ejection.getZ(i)};
  (sprayState.getZ(i)>0?mist:drops).push(entry);
 }
 const originalTimes=sprayState.array.filter((x,i)=>i%4===0);
 const wake=sheets.geometry.attributes.waterSheet.array.filter((x,i)=>i%3===2&&x<0);
 state.airborne=true;
 spray.update(camera,state,1/60);
 assert.deepEqual(sprayState.array.filter((x,i)=>i%4===0),originalTimes,'no emission above the road');
 assert(!sheets.visible,'connected sheet only renders when the tyre meets surface water');
 spray.reset();
 assert(!mesh.visible);
 assert(sprayState.array.every(value=>value<0));
 spray.dispose();
 assert.equal(scene.children.length,0);
 return {drops,mist,wake};
}
const damp=drive({depth:.20,speed:32}),wet=drive({depth:.89,speed:32}),slow=drive({depth:.89,speed:12});
assert(wet.mist.length>damp.mist.length&&wet.drops.length>damp.drops.length);
assert(wet.mist.length>slow.mist.length*1.7&&wet.drops.length>slow.drops.length*1.4);
assert(wet.mist.length>68,'the faster rear wake must have enough volume samples to stay connected');
assert(wet.drops.every(p=>p.radius<=.0083));
assert(wet.mist.every(p=>p.v<30&&p.radius>.075));
assert(Math.min(...wet.wake)<Math.min(...damp.wake),'deeper water feeds a denser near-wheel curtain');
const loaded=drive({depth:.89,speed:32,lateralAccel:10});
assert(loaded.mist.filter(p=>p.x<0).length>loaded.mist.filter(p=>p.x>0).length);
const low=drive({depth:.89,speed:32,low:true});
assert(low.mist.length<wet.mist.length&&low.drops.length<wet.drops.length);
assert(low.wake.length<wet.wake.length&&low.wake.length>0);

const clear=new T.Scene(),canyon=new T.Scene();
const sky=new T.Mesh(new T.BoxGeometry(),new T.ShaderMaterial({
 defines:{MESA_STORM:1},fragmentShader:'void main(){gl_FragColor=vec4(color,1.);}'
}));
sky.name='Atmosphere / layered cirrus and directional sun';
canyon.add(sky);
rainfall(T,clear,true,{circuitId:'desert'});
const rainStep=rainfall(T,canyon,true,{circuitId:'desert'},{canyon:true});
const rain=canyon.getObjectByName('Weather / wind-driven rainfall');
assert.equal(clear.children[0].material.defines.CANYON_DROPS,undefined);
assert.equal(rain.material.defines.CANYON_DROPS,1);
const bands=rain.geometry.attributes.midAir.array;
assert(bands.includes(0)&&bands.includes(1)&&!clear.children[0].geometry.attributes.midAir);
assert.equal(sky.material.uniforms.fruitaSkyRainTime,rain.material.uniforms.rainTime);
rainStep(new T.PerspectiveCamera(),{x:0,y:0,z:0,yaw:0,speed:0},3.7,false);
assert.equal(sky.material.uniforms.fruitaSkyRainTime.value,3.7);

const airProgram='float f=1.-exp(-clamp(tau,0.,12.));\nreturn mix(surface,air,f);';
assert.match(canyonAir('rain',false).code(airProgram),/fruitaRainThrough\(mix\(surface,air,f\),cameraPosition,ray,air,mesaWeatherClock\)/);
assert(!canyonAir('rain',false,{regional:true}).code(airProgram).includes('fruitaRainThrough'));
assert.equal(canyonAir('clear',false).code(airProgram),airProgram);

const body=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshPhysicalMaterial({clearcoat:1}));
const car={model:'f40',root:new T.Group()};
car.root.add(body);
wetBodywork(car,'rain',()=> 'paint');
assert(!body.material.customProgramCacheKey().includes('canyon'));
setCanyonPaintRain(car,true);
assert(body.material.customProgramCacheKey().includes('canyon'));
wetBodywork(car,'clear',()=> 'paint');
assert(!body.material.customProgramCacheKey().includes('canyon'));

const screen={defines:{MESA_LENS:1},fragmentShader:'void main(){gl_FragColor=vec4(col,1.);}'};
const uniforms={},glass=installLensRain(T,screen,uniforms);
const eye={position:{x:0,z:-5}},state={x:0,z:0,yaw:0,speed:30,lateralAccel:5};
for(let i=0;i<450;i++){
 glass(1/60,state,eye,true);
 for(const d of uniforms.mesaLensDrops.value)if(d.w>.08)assert(d.x<.28||d.x>.72||d.y>.81);
}
glass(1/60,state,eye,false);
assert(uniforms.mesaLensDrops.value.every(d=>d.w===0));
console.log('Canyon rainfall validates shallow/deep wetness, speed, loaded axle, resets and clear lens corridor.');

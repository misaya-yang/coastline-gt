import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createOptics} from '../../../src/render/optics.mjs';
import {createSpeedFX} from '../../../src/render/speed-fx.mjs';
import {createWheelSpray} from '../../../src/weather/wheel-spray.mjs';

const simpleRoad={width:6.2,project:(x,z)=>({s:z,lateral:x}),surfaceY:()=>0};

function gravelWake(circuitId,weather,roadGravelRatio=1,branches){
 const scene=new T.Scene();
 const fx=createSpeedFX(T,scene,{track:{...simpleRoad,circuitId,branches}});
 const s={x:0,y:0,z:0,yaw:0,speed:17,surface:'packedGravel',weather,roadGravelRatio};
 for(let i=0;i<108;i++){
  s.z+=s.speed/60;
  fx.update(s,1/60,true);
 }
 const geometry=scene.getObjectByName('Contact wakes / local moving debris').geometry;
 const {position,styleData,pigment}=geometry.attributes,particles=[];
 for(let i=0;i<geometry.drawRange.count/6;i++){
  const k=4*i;
  particles.push({kind:styleData.getW(k),width:styleData.getX(k),y:position.getY(k),red:pigment.getX(k)});
 }
 fx.dispose();
 return particles;
}

const dry=gravelWake('bayin','clear'),wet=gravelWake('bayin','rain');
assert(dry.some(p=>p.kind===-1&&p.width>.55),'the dry mineral eddies remain active');
assert(dry.some(p=>p.kind===2),'dry gravel still ejects from rolling tyres');
assert(wet.every(p=>p.kind===5||p.kind===6),'rain on Bayin gravel emits no dry sediment');
assert(wet.some(p=>p.kind===5)&&wet.some(p=>p.kind===6),'wet gravel keeps both fine mist and coarse ejecta');
assert(wet.every(p=>p.y<.36),'wet contact stays below the bumper');
assert(wet.filter(p=>p.kind===6).every(p=>p.width<.017&&p.red<.20),'wet grains are small and mud-coloured');
const mountainSpur=gravelWake('akina','rain',.9,[{surface:'gravel'}]);
assert(mountainSpur.length>0&&mountainSpur.every(p=>p.kind===5||p.kind===6),'a wet mountain spur ejects mud instead of dry dust');
assert.deepEqual(gravelWake('akina','rain',0,[{surface:'gravel'}]),[],'main asphalt stays free of mud');
const wetSpur=gravelWake('yunling','rain');
assert(wetSpur.some(p=>p.kind===5)&&wetSpur.some(p=>p.kind===6));
assert(wetSpur.every(p=>(p.kind===5||p.kind===6)&&p.y<.36),'a wet Yunling track must not kick up dry powder');
assert(gravelWake('yunling','clear').some(p=>p.kind===-1),'the same dry road still produces dust');
assert(gravelWake('desert','rain').some(p=>p.kind===-1),'other circuits retain their existing contact presets');
assert.deepEqual(gravelWake('bayin','rain',0),[],'centred asphalt leaves wet spray to the water pass');

function wheelWake(low){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const track={...simpleRoad,circuitId:'forest',roadWetness:(_,x)=>x<0?.18:.72};
 const fx=createWheelSpray(T,scene,track,null,{low});
 const s={x:0,y:0,z:0,yaw:0,speed:25};
 for(let i=0;i<120;i++){
  s.z+=s.speed/60;
  camera.position.set(0,2.3,s.z-7);
  fx.update(camera,s,1/60);
 }
 const mesh=scene.getObjectByName('Weather / tyre wake and splash');
 const crown=scene.getObjectByName('Weather / tyre water sheets');
 const {birthPosition,sprayState,sprayShape}=mesh.geometry.attributes;
 const time=mesh.material.uniforms.sprayClock.value;
 const drops=[],mist=[];
 for(let i=0;i<sprayState.count;i++){
  const age=time-sprayState.getX(i);
  if(age<0||age>=sprayState.getY(i))continue;
  const p={x:birthPosition.getX(i),height:birthPosition.getY(i),launch:sprayShape.getW(i)};
  (sprayState.getZ(i)>0?mist:drops).push(p);
 }
 assert(Math.abs(fx.pickup-.45)<.0001);
 const result={capacity:sprayState.count,retainsLip:crown.material.defines.ALDER_WAKE,drops,mist};
 fx.update(camera,{...s,wheels:[1,0,1,0].map(n=>({normalLoad:n*1800}))},1/60);
 assert(Math.abs(fx.pickup-.36)<.0001,'The grounded driver side runs through water');
 fx.update(camera,{...s,airborne:true},1/60);
 assert.equal(fx.pickup,0);
 fx.dispose();
 return result;
}

const high=wheelWake(false),low=wheelWake(true);
assert.equal(high.retainsLip,1);
assert.equal(low.retainsLip,undefined);
assert.equal(low.capacity,94);
assert.equal(high.capacity,336);
assert(high.mist.length>0&&high.mist.every(p=>p.height<.20),'fine wake leaves the tyre low under the canopy');
const dropsOn=(side)=>high.drops.filter(p=>p.x*side>0);
const meanLift=(drops)=>drops.reduce((total,p)=>total+p.launch,0)/drops.length;
assert(dropsOn(1).length>dropsOn(-1).length*1.3&&meanLift(dropsOn(1))>meanLift(dropsOn(-1))+.20,
 'deeper water yields more and higher drops on the wheel that entered it');

const renderer={getContext:()=>({getExtension:()=>true,getInternalformatParameter:()=>[4]})};
let program;
const optics=createOptics(T,renderer,{circuit:'desert',weather:'rain',vehicleReturn:(_T,_renderer,material)=>{
 program=material;
}});
assert.equal(program.defines.ROAD_RAIN,1);
assert.match(program.fragmentShader,/!any\(isnan\(light\)\)&&!any\(isinf\(light\)\)/);
assert.match(program.fragmentShader,/if\(!finiteReturn\(distant\)\)return base;/);
assert.match(program.fragmentShader,/if\(!finiteReturn\(light\)\)break;/);
program.dispose();
assert(optics);

console.log('PASS Bayin wet-gravel contact, Alder per-wheel film and rain return fallbacks');

import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {loadCabin} from '../../../src/vehicles/cabin-fit.mjs';
import {createCockpit} from '../../../src/render/cockpit.mjs';
import {alignPursuit} from '../../../src/render/pursuit-lens.mjs';
import {defaultRaceFov,raceFov} from '../../../src/render/race-seat.mjs';
import {driverControls} from '../../../src/presentation/cockpit-control.mjs';
import {padEdges} from '../../../src/presentation/menu-pad.mjs';

assert.deepEqual([NaN,90,40,56.8].map(raceFov),[defaultRaceFov,66,44,57]);
const poll=padEdges(),buttons=Array.from({length:17},()=>({value:0}));
for(const i of [10,11]){
 buttons[i].value=1;
 assert.equal(poll({buttons},0),i);
 assert.equal(poll({buttons},1000),-1,'held sticks must not repeatedly change the seat');
 buttons[i].value=0;poll({buttons},1050);
}
const ui=new Map();
class Element extends EventTarget{setAttribute(key,value){this[key]=value;}}
const doc={getElementById(key){if(!ui.has(key))ui.set(key,new Element());return ui.get(key);}};
const values=new Map([['coast-gt-driver-view','{broken'],['coast-gt-steer','sharp']]);
const store={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
let selected;
const prefs=driverControls(doc,store,id=>{selected=id;});
assert.deepEqual(prefs.options,{preferred:3,fov:defaultRaceFov});
ui.get('viewDriver').dispatchEvent(new Event('click'));
assert.equal(selected,4);
prefs.show(selected);
assert.equal(ui.get('driverAngle').hidden,false);
const slider=ui.get('driverFov');
slider.valueAsNumber=48;
slider.dispatchEvent(new Event('input'));
const fresh={getElementById(){return new Element();}};
assert.deepEqual(driverControls(fresh,store,()=>{}).options,{preferred:4,fov:48});
ui.get('driverDefault').dispatchEvent(new Event('click'));
ui.get('viewStandard').dispatchEvent(new Event('click'));
assert.equal(selected,3);
assert.deepEqual(driverControls(fresh,store,()=>{}).options,{preferred:3,fov:defaultRaceFov});
assert.equal(values.get('coast-gt-steer'),'sharp');
assert.equal(values.size,2);

for(const yaw of [0,1.12,-2.1]){
 const x=Math.sin(yaw),z=Math.cos(yaw);
 const pitches=[];
 for(const grade of [-.14,0,.14]){
  const state={x:52,y:31,z:75,yaw,roadPitch:Math.atan(grade)};
  const eye=new T.Vector3(52-7.5*x,33.58,75-7.5*z);
  const aim=new T.Vector3(52+7*x,31.43,75+7*z);
  alignPursuit(eye,aim,state,0);
  assert.equal(eye.y,33.58,'stationary restart preserves the grid height on any grade');
  assert.equal(aim.y,31.43);
  alignPursuit(eye,aim,state,18);
  assert.ok(eye.y-(31-7.5*grade)>2.2,'boom stays above the inclined road');
  pitches.push(Math.atan2(aim.y-eye.y,14.5));
 }
 const response=(pitches[2]-pitches[0])/(2*Math.atan(.14));
 assert.ok(response>.75&&response<.93,'the pursuit camera follows most of a slope without pinning the road');
}

const openness={};
for(const model of ['930','f40','gt3','r8','chiron','svj','amggt','gtr']){
 const car=await createCar(T,new T.Scene(),{model});
 await car.visualsReady;
 const fitting=await loadCabin(model),camera=new T.PerspectiveCamera(57,16/9,.12,4000);
 const skin=car.root.getObjectByName(model+' | coachwork');
 const pane=skin.getObjectByName(fitting.config.glass);
 const view=createCockpit(T,car,camera,true,false,false,fitting);
 await view.fitted;
 const state={x:0,y:0,z:0,yaw:0,steer:0,speed:20,gear:3,rpm:5500,normalLoad:1,roadPitch:0,
  lateralAccel:0,longitudinalAccel:0,precipitation:0};
 const ray=new T.Raycaster(),meshes=[];
 function render(driver,fov,calm=false){
  car.update(state,0);
  view.update(state,1/60,true,calm,driver,fov);
  car.root.updateMatrixWorld(true);camera.updateMatrixWorld();
  meshes.length=0;
  skin.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
  return view.snapshot();
 }
 function hit(x,y){
  ray.setFromCamera({x,y},camera);
  return ray.intersectObjects(meshes,false)[0];
 }
 // First-hit coverage on the actual shells catches visors, trim and steering
 // intrusions. No image-space masks, invisible body or widened lens can pass.
 function coverage(){
  let n=0;
  for(let y=-2;y<=2;y++)for(let x=-3;x<=3;x++)if(hit(x/4,y/4)?.object===pane)n++;
  return n;
 }
 const stock=render(false),before=coverage();
 const race=render(true),after=coverage();
 openness[model]=[before,after];
 assert.deepEqual(stock.eye,fitting.config.eye);
 assert.equal(race.seat,'race');
 assert.ok(race.eye[1]>stock.eye[1]+.04&&race.eye[2]>stock.eye[2]+.12);
 assert.ok(camera.fov<fitting.config.fov);
 assert.equal(camera.near,.045);
 assert.ok(after>before&&after>=24,model+' windshield visibility '+before+' -> '+after);
 assert.equal(race.wiper,null,'a dry spell does not animate the dormant rig');
 assert.equal(race.turn,0);
 const wheel=skin.getObjectByName('driver-steering-wheel');
 assert.ok(wheel.visible&&race.driver);
 const tip=new T.Vector3(0,wheel.userData.gripRadius,0).applyMatrix4(wheel.matrixWorld).project(camera);
 assert.ok(tip.y<-.69,model+' steering rim clears the sight corridor');
 const slopes=[];
 for(const sign of [-1,1]){
  state.roadPitch=sign*.14;
  render(true);
  slopes.push(Math.asin(camera.getWorldDirection(new T.Vector3()).y));
  assert.equal(hit(0,0)?.object,pane);
  assert.ok(hit(0,0).distance>.18);
  assert.equal(render(false).seat,'standard');
 }
 assert.ok(slopes[1]-slopes[0]>.18&&slopes[1]-slopes[0]<.24,model+' measured head stabilization');
 for(const direction of [-1,1]){
  state.steer=-direction*.18;
  state.yawRate=direction*.65;
  state.lateralAccel=direction*12;
  state.longitudinalAccel=-12;
  state.roadPitch=.13*direction;
  for(const fov of [44,66]){
   const snap=render(true,fov);
   assert.equal(camera.fov,fov);
   assert.ok(snap.glance*direction>.07&&Math.abs(snap.glance)<.135);
   assert.equal(hit(0,0)?.object,pane,model+' glass remains ahead of the camera');
   for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const first=hit(x,y);
    assert.ok(!first||first.distance>camera.near,model+' no near-plane cut at full load');
   }
  }
 }
 assert.equal(render(true,60,true).glance,0);
 state.precipitation=.35;
 if(model==='930'){
  // At the old low seat the original chrome mirror read as a floating
  // rectangle against the sky. The bracket must actually reach the header.
  skin.updateWorldMatrix(true,true);
  const bracket=skin.getObjectByName('930 cockpit / Satin black cockpit hardware');
  for(const y of [1.154,1.175,1.20]){
   ray.set(skin.localToWorld(new T.Vector3(0,y,0)),new T.Vector3(0,0,1).transformDirection(skin.matrixWorld));
   assert.ok(ray.intersectObject(bracket).some(hit=>hit.distance>.08&&hit.distance<.24));
  }
 }
 const wet=render(true);
 const links=skin.getObjectByName('Front glass | weather').children.filter(o=>o.name==='Rain | articulated wiper');
 const beforeSweep=links.map(m=>m.geometry.attributes.position.array.slice());
 assert.ok(wet.wiper&&wet.wiper.rain>0&&wet.wiper.rain<1);
 for(let i=0;i<18;i++)view.update(state,1/60,false,false,true);
 const moving=view.snapshot().wiper;
 assert.notEqual(moving.angle,wet.wiper.angle);
 assert.equal(links.length,wet.wiper.blades);
 for(const [i,m] of links.entries()){
  const points=m.geometry.attributes.position.array;
  assert.notEqual(points[0],beforeSweep[i][0]);
  assert.deepEqual(points.slice(-30),beforeSweep[i].slice(-30),'spindle is stationary while the blade sweeps');
 }
 state.precipitation=0;
 view.update(state,1/60,false,false,true);
 assert.ok(view.snapshot().wiper,'finish the current sweep before parking');
 for(let i=0;i<120;i++)view.update(state,1/60,false,false,true);
 assert.equal(view.snapshot().wiper,null);
 assert.equal(render(false).seat,'standard');
 assert.equal(camera.fov,fitting.config.fov);
 view.hide();
 assert.equal(view.snapshot(),null);
 assert.equal(camera.near,.12);
 view.dispose();
}
console.log('V98 driver eye, fitted windshields, grade response, intermittent wipers and saved field of view',openness);

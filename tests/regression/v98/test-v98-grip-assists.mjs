import assert from 'node:assert/strict';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {createGripAssists,resolveAssists} from '../../../src/driving/grip-assists.mjs';
import {preset} from '../../../src/workshop/build.mjs';

const dt=1/120;
const dry={length:1e6,width:160,sample:s=>({x:0,y:0,z:s,yaw:0}),
 project:(x,z)=>({s:z,lateral:x,yaw:0}),hasRail:()=>false};
const gravel={...dry,circuitId:'bayin',surfaceType:()=> 'gravel',surfaceY:()=>0};
const trackKit={...preset('track'),intake:'turbo'};
const advance=(car,input,ticks)=>{
 for(let i=0;i<ticks;i++)car.update(dt,input);
 return car.state;
};
function reach(car,kmh){
 for(let i=0;i<2400;i++){
  const q=car.update(dt,{throttle:1});
  if(q.speed*3.6>=kmh)return;
 }
 throw Error(`Fixture never reached ${kmh} km/h`);
}

assert.equal(resolveAssists(undefined),null);
assert.deepEqual(resolveAssists({abs:false,tcs:false,manual:true}),{abs:false,tcs:false,esp:true,manual:true});
const options=resolveAssists({});
const assists=createGripAssists(options,{wheelbase:2.45,trackWidth:1.63,cg:.41,diffLock:.5});
const drive=(brake,lat,steer,axle)=>({...assists.step(dt,22,0,brake,brake/12,.64,.0,axle,.42,1,11,12,
 steer,lat,0,0,0,0,0,0,false,true,true)});
const straight=drive(13,0,0,.60);
const onTurn=drive(13,7,-.07,.60);
assert(onTurn.brake<straight.brake-1.4,'lateral demand must leave less service force');
assert(drive(6,7,-.07,.60).entryMoment>0,'front load on trail brake provides a moment into the signed turn');
assert.equal(drive(6,7,-.07,.42).entryMoment,0);
assert(drive(6,3,-.04,.56).lateralShare>onTurn.lateralShare,'releasing the brake frees lateral capacity');

function stop(surface,weather,abs){
 const car=createVehicle(surface,{model:'f40',weather,build:trackKit,assists:{abs}});
 reach(car,100);
 const at=car.state.z;
 let lock=0,reserve=1,active=0;
 for(let i=0;i<840&&car.state.speed>.03;i++){
  const q=car.update(dt,{brake:1});
  lock=Math.max(lock,q.frontBrakeLock,q.rearBrakeLock);
  reserve=Math.min(reserve,q.lateralGripReserve);
  active+=Number(q.absActive);
 }
 assert(car.state.speed<.04);
 return {distance:car.state.z-at,lock,reserve,active};
}
const brakeDry=stop(dry,'clear',true);
const brakeWet=stop(dry,'rain',true);
const brakeNoABS=stop(dry,'rain',false);
assert(brakeWet.distance>brakeDry.distance+8);
assert(brakeNoABS.distance>brakeWet.distance+2.6);
assert(brakeWet.active>90&&brakeWet.lock===0&&brakeNoABS.active===0&&brakeNoABS.lock>.65);
assert(brakeNoABS.reserve<brakeWet.reserve);

function launch(surface,weather,tcs){
 const car=createVehicle(surface,{model:'f40',weather,build:trackKit,assists:{tcs}});
 let active=0,spin=0;
 for(let i=0;i<560;i++){
  const q=car.update(dt,{throttle:1});
  active+=Number(q.tcsActive);
  spin=Math.max(spin,q.driveWheelspin);
 }
 return {speed:car.state.speed*3.6,active,spin};
}
const coastDry=launch(dry,'clear',true);
const coastWet=launch(dry,'rain',true);
const loose=launch(gravel,'rain',true);
const looseOff=launch(gravel,'rain',false);
assert(coastDry.speed>coastWet.speed+30&&coastWet.speed>loose.speed+20);
assert(loose.active>80&&looseOff.active===0&&looseOff.spin>loose.spin+.28);
assert(loose.speed>looseOff.speed+8);

function catchSlide(esp){
 const car=createVehicle(dry,{model:'amggt',weather:'rain',build:preset('drift'),assists:{esp,tcs:false,abs:false}});
 reach(car,80);
 let peak=0,atOneSecond=0,active=0;
 for(let i=0;i<380;i++){
  const q=car.update(dt,{steer:i<63?.37:i<113?-.23:0,
   throttle:i<110?.50:.09,handbrake:i<28?1:0});
  const angle=Math.abs(q.driftAngle)*180/Math.PI;
  peak=Math.max(peak,angle);active+=Number(q.espActive);
  if(i===120)atOneSecond=angle;
 }
 assert(Math.abs(car.state.driftAngle)*180/Math.PI<1.5);
 return {peak,active,atOneSecond,departure:Math.abs(car.state.lateral)};
}
const controlled=catchSlide(true),raw=catchSlide(false);
assert(controlled.peak<raw.peak-1.0);
assert(controlled.atOneSecond<raw.atOneSecond-1.8);
assert(controlled.departure<raw.departure-2);
assert(controlled.active>25&&raw.active===0);

// Derive transverse acceleration from the actual velocity vector. A
// dashboard clamp alone can leave an over-limit turn through the road.
function actualPathForce(settings){
 const car=createVehicle(dry,{model:'f40',assists:settings});
 reach(car,100.8);
 let prior=Math.atan2(car.state.vx,car.state.vz),peak=0;
 for(let i=0;i<250;i++){
  const q=car.update(dt,{throttle:i<47?.40:.24,steer:i<150?.74:-.63,handbrake:i<19?1:0});
  const heading=Math.atan2(q.vx,q.vz),change=heading-prior;
  peak=Math.max(peak,Math.abs(Math.atan2(Math.sin(change),Math.cos(change)))*q.speed/dt);
  prior=heading;
 }
 return peak;
}
const traditionalForce=actualPathForce(undefined),advancedForce=actualPathForce({});
assert(advancedForce>8&&advancedForce<14.4,
 'the actual velocity-vector force stays within the loaded tyre envelope');
assert(traditionalForce>advancedForce+12,'the original arcade snap remains in its own mode');

const manual=createVehicle(dry,{model:'f40',assists:{manual:true}});
const automatic=createVehicle(dry,{model:'f40',assists:{manual:false}});
advance(manual,{throttle:1},910);
advance(automatic,{throttle:1},910);
assert(manual.state.manualTransmission&&manual.state.gear===1&&automatic.state.gear>=3);
assert(manual.state.rpm>7200&&manual.state.rpm<manual.state.redline+55);
const beforeShift=manual.state.gear;
manual.update(dt*.5,{throttle:1,shiftUp:true});
assert.equal(manual.state.gear,beforeShift);
manual.update(dt*.5,{throttle:1});
assert.equal(manual.state.gear,2,'an input between fixed steps is consumed exactly once');
assert(manual.state.shifting&&manual.state.shiftDirection===1);
advance(manual,{throttle:1},400);
advance(manual,{throttle:1,shiftDown:true},1);
assert.equal(manual.state.gear,2,'the previous gear would mechanically over-rev');
while(manual.state.speed*3.6>70)manual.update(dt,{brake:.77});
advance(manual,{shiftDown:true},1);
assert(manual.state.gear===1&&manual.state.shiftDirection===-1);
manual.reset();
assert(!manual.state.shifting&&manual.state.gear===1&&!manual.state.absActive);
console.log('Grip assists: combined corner/stop force, braking and wet gravel launch, selective ESP recovery and manual over-rev/edge guards.');

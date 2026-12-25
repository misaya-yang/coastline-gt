import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {preset} from '../../../src/workshop/build.mjs';

const dt=1/120;
const track={
  length:100000,width:100,
  sample:s=>({x:0,y:0,z:s,yaw:0}),
  project:(x,z)=>({s:z,lateral:x,yaw:0}),hasRail:()=>false,
};
const gravel={...track,surfaceType:()=> 'gravel',surfaceY:()=>0};
const wheelIds=['FL','FR','RL','RR'];
const make=(surface=track,opts={})=>createVehicle(surface,{model:'f40',assists:{},wheelDynamics:true,...opts});
const advance=(car,input,ticks)=>{
  for(let i=0;i<ticks;i++)car.update(dt,input);
  return car.state;
};
function reach(car,speed){
  for(let i=0;i<2400;i++){
    if(car.update(dt,{throttle:1}).speed>=speed)return;
  }
  assert.fail('Vehicle never reached '+speed+' m/s');
}
function checkWheels(q){
  assert.deepEqual(q.wheels.map(w=>w.id),wheelIds);
  for(const w of q.wheels){
    assert(w.normalLoad>=0&&w.compression>=0);
    for(const key of ['normalLoad','compression','slipRatio','slipAngle','omega','forceLong','forceLat','longLimit','latLimit','steerAngle']){
      assert(Number.isFinite(w[key]),w.id+' has invalid '+key);
    }
    if(!w.grounded)assert.equal(w.normalLoad+w.forceLong+w.forceLat,0);
    if(w.longLimit>0&&w.latLimit>0){
      assert((w.forceLong/w.longLimit)**2+(w.forceLat/w.latLimit)**2<=1+1e-12,
        'A loaded tyre may not exceed its combined-slip ellipse');
    }
  }
}
const frontFraction=q=>(q.wheels[0].normalLoad+q.wheels[1].normalLoad)/
  q.wheels.reduce((sum,wheel)=>sum+wheel.normalLoad,0);
const stock=make();
const staticFront=frontFraction(stock.state);
assert(Math.abs(staticFront-.42)<1e-12);
assert(Math.abs(stock.state.wheels.reduce((sum,w)=>sum+w.normalLoad,0)-VEHICLE_DYNAMICS.f40.kg*9.81)<1e-9);
reach(stock,23);
assert(frontFraction(stock.state)<staticFront-.045,'Drive acceleration unloads the front axle');
assert(stock.state.wheels[2].forceLong>1200&&stock.state.wheels[0].forceLong<160);
advance(stock,{brake:.62},44);
assert(frontFraction(stock.state)>staticFront+.065,'Braking loads the front axle');
assert(stock.state.wheels[0].forceLong< -1000);
stock.reset();
assert(Math.abs(frontFraction(stock.state)-staticFront)<1e-12);
assert(stock.state.wheels.every(w=>w.slipRatio===0&&w.omega===0));

for(const carId of Object.keys(VEHICLE_DYNAMICS)){
  const car=make(track,{model:carId,weather:'rain'});
  reach(car,23);
  let maximumAngle=0,loadDifference=0;
  for(let i=0;i<360;i++){
    const q=car.update(dt,{steer:i<135?.28:i<207?-.19:0,throttle:i<110?.14:.5,handbrake:i<22});
    checkWheels(q);
    maximumAngle=Math.max(maximumAngle,Math.abs(q.driftAngle));
    loadDifference=Math.max(loadDifference,Math.abs(q.wheels[0].normalLoad-q.wheels[1].normalLoad));
  }
  assert(loadDifference>400,carId+' transfers load onto the outside tyres');
  assert(maximumAngle<.40&&Math.abs(car.state.driftAngle)<.04,carId+' can catch and settle a wet slide');
}

function stop(surface,weather,abs){
  const car=make(surface,{weather,assists:{abs}});
  reach(car,23);
  const station=car.state.s;
  let lock=0,active=0;
  for(let i=0;i<840&&car.state.speed>.04;i++){
    const q=car.update(dt,{brake:1,digitalSteer:false});
    lock=Math.max(lock,q.frontBrakeLock,q.rearBrakeLock);
    active+=Number(q.absActive);
  }
  assert(car.state.speed<.05);
  return {distance:car.state.s-station,lock,active};
}
const clear=stop(track,'clear',true),rain=stop(track,'rain',true);
const loose=stop(gravel,'rain',true),locked=stop(gravel,'rain',false);
assert(rain.distance>clear.distance+2);
assert(loose.distance>rain.distance*1.08);
assert(loose.active>90&&locked.active===0&&locked.lock>.75&&loose.lock<locked.lock-.4);
assert(loose.distance+1<locked.distance);

function launch(tcs,build){
  const car=make(gravel,{weather:'rain',assists:{tcs},build});
  let active=0,spin=0;
  for(let i=0;i<660;i++){
    const q=car.update(dt,{throttle:1});
    spin=Math.max(spin,q.driveWheelspin);active+=Number(q.tcsActive);
  }
  return {spin,active,speed:car.state.speed};
}
const tuned={...preset('track'),intake:'turbo'};
const regulated=launch(true,tuned),unregulated=launch(false,tuned),rally=launch(true,{...tuned,tires:'rally'});
assert(regulated.active>180&&unregulated.active===0);
assert(unregulated.spin>regulated.spin+.35&&regulated.speed>unregulated.speed+1.5);
assert(rally.speed>regulated.speed+1,'The loose-surface compound changes actual acceleration');

const hand=make(track,{weather:'rain'});
reach(hand,23);
advance(hand,{handbrake:true},82);
assert(hand.state.rearBrakeLock>hand.state.frontBrakeLock+.45&&hand.state.rearBrakeLock>.55);
assert(hand.state.wheels[0].omega>hand.state.wheels[2].omega*2,'Handbrake acts at the rear footprints');

function steadyAfterFlick(esp){
  const car=make(track,{model:'r8',weather:'rain',build:preset('drift'),assists:{esp,tcs:false}});
  reach(car,25);
  let active=0,peak=0;
  for(let i=0;i<300;i++){
    const q=car.update(dt,{steer:i<75?.32:i<123?-.25:0,handbrake:i<41,throttle:i<88?.17:.26});
    active+=Number(q.espActive);
    peak=Math.max(peak,Math.abs(q.driftAngle));
  }
  return {active,peak};
}
const stabilised=steadyAfterFlick(true),rawSlide=steadyAfterFlick(false);
assert(stabilised.active>90&&rawSlide.active===0);
assert(stabilised.peak<.35&&rawSlide.peak>.85,'Selective ESP braking limits the wet slide');

const banked=make({...track,surfaceY:(_s,d)=>.08*d});
advance(banked,{},36);
assert(banked.state.wheels[1].normalLoad>banked.state.wheels[0].normalLoad+180);
assert(banked.state.wheels[3].normalLoad>banked.state.wheels[2].normalLoad+180);

const mixed=make({...track,surfaceType:s=>s>8?'packedGravel':'asphalt'});
assert.deepEqual(mixed.state.wheels.map(w=>w.surface),['packedGravel','packedGravel','asphalt','asphalt']);
const offroad=make({...track,width:2},{autoRecover:false});
reach(offroad,12);
let straddled=false;
for(let i=0;i<210;i++){
  const q=offroad.update(dt,{steer:.35,throttle:.24});
  const surfaces=q.wheels.map(w=>w.surface);
  straddled||=surfaces.includes('grass')&&surfaces.includes('asphalt');
}
assert(straddled,'Individual tyres reach the grass while another patch remains on usable road');

const crest=s=>7*Math.exp(-((s-95)**2)/120);
const airborne=make({...track,crestPhysics:true,sample:s=>({x:0,y:crest(s),z:s,yaw:0}),surfaceY:crest},{model:'r8'});
let hops=0;
for(let i=0;i<1450;i++){
  const q=airborne.update(dt,{throttle:1});
  if(q.airborne){
    hops++;
    assert(q.wheels.every(w=>!w.grounded&&w.normalLoad===0&&w.forceLong===0&&w.forceLat===0));
  }
}
assert(hops>12&&airborne.state.lastAirTime>.1&&airborne.state.wheels.every(w=>w.grounded));

for(const assists of [undefined,{}]){
  const standard=createVehicle(track,{model:'f40',assists});
  const disabled=createVehicle(track,{model:'f40',assists,wheelDynamics:false});
  assert(!Object.hasOwn(standard.state,'wheels'));
  for(let i=0;i<960;i++){
    const input={throttle:i<710?.69:0,brake:i>=710?.85:0,steer:.39*Math.sin(i*.04)};
    assert.deepEqual(disabled.update(dt,input),standard.update(dt,input));
  }
}
console.log('Four-wheel dynamics: 8 wet chassis recoveries, combined grip, ABS/TCS, rear handbrake, tyre compounds, bank and airborne contact.');

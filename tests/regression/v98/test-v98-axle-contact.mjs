import assert from 'node:assert/strict';
import {createVehicle, VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';

const step=1/120;
const flat={
  length:1e6,width:1000,
  sample:s=>({s,x:0,y:0,z:s,yaw:0}),
  project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),
  hasRail:()=>false
};
const rainEntry=createVehicle(flat,{model:'f40',weather:'rain'}),wetState=rainEntry.state;
for(let i=0;i<2000&&wetState.speed<29;i++)rainEntry.update(step,{throttle:1});
assert.ok(wetState.speed>=29&&wetState.speed<29.16);
for(let i=0;i<70;i++)rainEntry.update(step,{steer:.9,brake:.9});
const rainTurn=Math.abs(Math.atan2(wetState.vx,wetState.vz));
assert.ok(rainTurn>.10&&rainTurn<.13&&Math.abs(wetState.lateralAccel)<9.6,
  'hard wet braking allows a measured turn while the front tyres run near combined-slip saturation');

function rolling(model,weather){
  const car=createVehicle(flat,{model,weather}),q=car.state;
  for(let i=0;i<2000&&q.speed<22;i++)car.update(step,{throttle:1});
  assert.ok(q.speed>=22&&q.speed<22.15);
  assert.equal(q.frontSlipAngle,0);
  assert.equal(q.rearSlipAngle,0);
  return car;
}
function bend(model,weather,brake,sign){
  const car=rolling(model,weather),s=car.state;
  for(let i=0;i<49;i++)car.update(step,{steer:sign*.88,brake});
  return {
    front:s.frontSlipAngle*sign,rear:s.rearSlipAngle*sign,
    frontReserve:s.frontLateralReserve,rearReserve:s.rearLateralReserve,
    load:s.frontLoad,lateral:s.lateralAccel*sign
  };
}
const deck={};
for(const model of Object.keys(VEHICLE_DYNAMICS)){
  const coast=bend(model,'clear',0,1),trail=bend(model,'clear',.5,1),wet=bend(model,'rain',.5,1);
  assert.deepEqual(trail,bend(model,'clear',.5,-1));
  assert.ok(trail.load>coast.load+.065,model+' trail braking transfers load onto the front axle');
  assert.ok(trail.frontReserve<.90&&trail.rearReserve>.90,
    model+' combined braking uses more lateral reserve at the front axle');
  assert.ok(trail.front<trail.rear-.055&&trail.rear<0,
    model+' front wheel orientation and local axle velocities resolve into two different signed slip angles');
  assert.ok(Math.abs(trail.lateral)+.20<Math.abs(coast.lateral)&&
    Math.abs(wet.lateral)+.80<Math.abs(trail.lateral),model+' combined braking and wet grip affect the actual path');
  deck[model]=trail;
}

function poweredExit(model){
  const car=rolling(model,'clear'),s=car.state;
  for(let i=0;i<49;i++)car.update(step,{steer:.88,throttle:1,digitalSteer:true});
  return {...s};
}
const f40=poweredExit('f40'),chiron=poweredExit('chiron');
assert.equal(f40.frontLateralReserve,1,'rear drive leaves front tyres free of drive torque');
assert.ok(chiron.frontDriveShare>.30&&chiron.frontLateralReserve<.60,
  'AWD shares propulsion with the steering tyres and consumes some of their lateral reserve');
assert.ok(chiron.rearLateralReserve>f40.rearLateralReserve+.06,
  'sharing power with the front protects rear lateral reserve');

const car=rolling('f40','clear'),s=car.state;
for(let i=0;i<44;i++)car.update(step,{steer:1,handbrake:1,digitalSteer:true,throttle:.7});
assert.ok(Math.abs(s.rearSlipAngle)>Math.PI/18&&s.rearLateralReserve<.82,
  'a rear lock uses tyre reserve and creates real rear axle sideslip');
const rearBefore=s.rearSlipAngle;
car.update(step,{steer:-1,digitalSteer:true,throttle:.22});
assert.equal(Math.sign(s.rearSlipAngle),Math.sign(rearBefore),'a catch does not instantly reverse tyre shear');
for(let i=0;i<110;i++)car.update(step,{steer:i<62?-1:0,throttle:.22,digitalSteer:true});
assert.ok(Math.abs(s.driftAngle)<.12&&s.rearLateralReserve>.94,'opposite lock and lift allow the rear to reattach');
car.reset();
assert.equal(s.frontSlipAngle,0);
assert.equal(s.rearSlipAngle,0);
assert.equal(s.frontLateralReserve,1);
assert.equal(s.rearLateralReserve,1);
console.log('PASS all eight axle load transfers, signed slip, combined braking, driven axle reserve and relaxed drift recovery',
  JSON.stringify(deck,(_,v)=>typeof v==='number'?Number(v.toFixed(3)):v));

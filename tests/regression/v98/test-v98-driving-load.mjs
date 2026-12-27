import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {preset} from '../../../src/workshop/build.mjs';

const dt=1/120;
const fleet=Object.keys(VEHICLE_DYNAMICS);
const flat={
  length:1e6,width:1000,hasRail:()=>false,
  sample:s=>({x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,y:0,yaw:0,lateral:x}),
};
function reach(car,kmh,tick=dt){
  for(let i=0;i<4200&&car.state.speed*3.6<kmh;i++)car.update(tick,{throttle:1,digitalSteer:true});
  assert.ok(car.state.speed*3.6>=kmh,'entry speed under engine power');
}

// Match the browser stick replay on the coastal start straight. A single
// 60 Hz handbrake sample used to arm the powered slide for 1.75 seconds.
const coast=createTrack(T,null,{circuitId:'ginestre'});
for(const [model,weather] of [['f40','clear'],['930','rain'],['svj','rain']]){
  const car=createVehicle(coast,{model,weather,roadsidePosts:true});
  reach(car,80,2*dt);
  let peak=0;
  for(let i=0;i<88;i++){
    const q=car.update(2*dt,{steer:i<30?.65:i<60?-.55:0,throttle:i<30?.57:.28,
      handbrake:i===4,digitalSteer:i>=60});
    peak=Math.max(peak,Math.abs(q.driftAngle)*180/Math.PI);
    assert.ok(!q.drifting&&q.onCourse&&!q.impact&&!q.postHits,model+' short pull and countersteer');
  }
  assert.ok(peak>2&&peak<6,model+' a tap unsettles the rear without latching a slide');
}

// Accelerate through a loaded bend without touching the handbrake. Both
// original chassis should now react to their own driven-axle capacity.
function powerExit(model){
  const car=createVehicle(flat,{model});
  reach(car,95);
  let peak=0;
  for(let i=0;i<140;i++){
    const q=car.update(dt,{digitalSteer:true,steer:1,throttle:i<42?.27:1});
    peak=Math.max(peak,q.driveWheelspin);
    assert.ok(!q.drifting,'ordinary acceleration must remain controllable');
  }
  return {peak,drive:car.state.frontDriveShare};
}
const rear=powerExit('930'),all=powerExit('svj');
assert.ok(rear.peak>all.peak+.1&&all.peak>.12&&rear.drive===0&&all.drive>.2);

function stop(car,from,to=0){
  reach(car,from);
  const q=car.state,start=q.z;
  for(let i=0;i<1200&&q.speed*3.6>to+.06;i++)car.update(dt,{brake:1});
  assert.ok(q.speed*3.6<=to+.06);
  return q.z-start;
}
for(const model of fleet){
  const car=createVehicle(flat,{model}),cold=stop(car,100);
  assert.ok(car.state.brakeHeat>0&&car.state.brakeFade===0,model+' cold stop');
  for(const brakes of ['sport','race']){
    const upgraded=stop(createVehicle(flat,{model,build:{brakes}}),100);
    assert.ok(upgraded<cold,model+' brake hardware retains the factory pressure distribution');
  }
  car.reset();
  const first=stop(car,185,70);
  for(let i=0;i<2;i++)stop(car,185,70);
  const last=stop(car,185,70),heat=car.state.brakeHeat;
  assert.ok(last>first*1.012&&last<first*1.11,model+' repeated braking has bounded, progressive fade');
  assert.ok(car.state.brakeFade>.04&&car.state.brakeFade<=.10);
  car.reset(8,{refillBoost:false});
  assert.equal(car.state.brakeHeat,heat,'recovery cannot give cold brakes');
  for(let i=0;i<2400;i++)car.update(dt);
  assert.ok(car.state.brakeHeat<heat*.5,'cooling while parked');
  car.reset();
  assert.equal(car.state.brakeHeat,0);
}
for(const settings of [{assists:{}},{wheelDynamics:true}]){
  const car=createVehicle(flat,{model:'f40',...settings});
  stop(car,100);
  assert.ok(car.state.brakeHeat>.12&&car.state.brakeFade===0);
  const initial=car.state.brakeHeat;
  for(let i=0;i<60;i++)car.update(dt,{brake:.45});
  assert.ok(car.state.brakeHeat<initial,'stationary brake pressure does no work');
}

function charge(input,options={},surface='asphalt'){
  const car=createVehicle({...flat,surfaceType:()=>surface},{model:'svj',...options});
  reach(car,135);
  for(let i=0;i<185;i++)car.update(dt,{throttle:1,boost:1});
  const remaining=car.state.boostReserve;
  for(let i=0;i<360;i++)car.update(dt,{digitalSteer:true,...input});
  return car.state.boostReserve-remaining;
}
const cruise=charge({throttle:.33}),bend=charge({throttle:.33,steer:.7});
assert.ok(cruise>.10&&bend>1.6*cruise,'rolling through a loaded corner recharges faster than cruising');
assert.ok(charge({throttle:.33,steer:.7},{weather:'rain'},'gravel')>cruise,'a designated gravel road still counts');
assert.equal(charge({brake:1}),0);
assert.equal(charge({handbrake:1,steer:.5}),0);

for(const wheelDynamics of [false,true]){
  const car=createVehicle(flat,{model:'f40',wheelDynamics,assists:{manual:true}});
  const top=VEHICLE_DYNAMICS.f40.tops[1];
  reach(car,top*3.6*.99);
  for(let i=0;i<360;i++)car.update(dt,{throttle:1,boost:1});
  assert.ok(car.state.gear===1&&car.state.speed<=top*1.012,'nitrous must respect the selected ratio');
  assert.equal(car.state.boostReserve,1,'the rev limiter closes the injection valve');
  for(let i=0;i<80;i++)car.update(dt,{throttle:1,boost:1,shiftUp:i===0});
  assert.ok(car.state.gear===2&&car.state.speed>top&&car.state.boostReserve<.95);

  const tuned=createVehicle(flat,{model:'chiron',weather:'rain',build:preset('track'),wheelDynamics,assists:{}});
  let withheld=0;
  for(let i=0;i<420;i++){
    const before=tuned.state.boostReserve;
    const q=tuned.update(dt,{throttle:1,boost:1});
    if(q.speed>6&&!q.boostActive){
      withheld++;
      assert.equal(q.boostReserve,before,'zero available torque must not deplete the bottle');
    }
  }
  assert.ok(withheld>40&&tuned.state.boostReserve<1);
}

// Steel, stone and car contacts can overlap the decay of an impact pulse.
// The audio contact follows physical steel and never the last pulse label.
for(const [station,side,kind] of [[73,1,'rail'],[190,-1,'rail'],[0,-1,'wall']]){
  const car=createVehicle(coast,{model:'930'}),q=car.reset(station);
  for(let i=0;i<420&&q.impact<.06;i++)car.update(dt,{digitalSteer:true,steer:i>30?-side:0,throttle:1});
  assert.equal(q.impactMaterial,kind);
  assert.equal(q.railContact,kind==='rail'?side:0);
  if(station===73){
    let away=0;
    for(let i=0;i<160&&q.railContact;i++){
      car.update(dt,{digitalSteer:true,steer:side,throttle:1});
      away=q.railContact===1?0:away+1;
    }
    assert.equal(away,6);
    assert.equal(q.railContact,0);
  }
  car.reset();
  car.trafficContact(1,0,0,2);
  assert.equal(q.railContact,0);
}
console.log('Driving load: stock and upgraded stopping work, two axle layouts, pad flick, recharge and signed steel contact.');

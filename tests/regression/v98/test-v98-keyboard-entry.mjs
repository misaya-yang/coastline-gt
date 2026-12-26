import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';

const step=1/120;
function approach(kmh,{model='f40',grade=0,weather='clear'}={}){
  const track={length:100000,width:1000,hasRail:()=>false,
    sample:s=>({x:0,y:s*grade,z:s,yaw:0}),
    project:(x,z)=>({x:0,y:z*grade,z,s:z,lateral:x,yaw:0})};
  const car=createVehicle(track,{model,weather});
  for(let i=0;i<3600&&car.state.speed*3.6<kmh;i++)car.update(step,{digitalSteer:true,throttle:1});
  assert.ok(car.state.speed*3.6>=kmh,model+' reached entry speed');
  return car;
}
function run(car,frames,steer=0,throttle=0){
  for(let i=0;i<frames;i++)car.update(step,{digitalSteer:true,steer,throttle});
  return car.state;
}
const bearing=q=>-Math.atan2(q.vx,q.vz)*180/Math.PI;

// Turn-in is a change in travel direction. Body yaw alone can also be slip.
for(const [speed,minTurn,minCoast,maxCoast] of [[60,2.9,28,37],[100,1.65,58,68],[160,.98,98,108]]){
  const dry=bearing(run(approach(speed),30,1));
  const wet=bearing(run(approach(speed,{weather:'rain'}),30,1));
  assert.ok(dry>minTurn&&wet>0&&wet<dry*.90,`${speed} km/h entry: ${dry}° dry, ${wet}° wet`);
  const coast=run(approach(speed),1200);
  assert.ok(coast.speed*3.6>minCoast&&coast.speed*3.6<maxCoast&&coast.brake===0,
    `${speed} km/h lift should slow progressively without service brakes`);
}
for(const [speed,min,max] of [[60,1,1.7],[160,.3,.75]]){
  const tap=approach(speed);
  run(tap,12,1);
  const angle=bearing(run(tap,108));
  assert.ok(angle>min&&angle<max,`100 ms tap at ${speed} km/h: ${angle}° after recentering`);
}

for(const model of Object.keys(VEHICLE_DYNAMICS)){
  const car=approach(60,{model}),gear=car.state.gear;
  const lifted=run(car,30);
  assert.ok(lifted.throttle<.01&&lifted.gear===gear,model+' stays in gear on key-up');
  assert.equal(run(car,30,0,1).gear,gear,model+' avoids a light-load shift on reapplication');
}
const downhill=run(approach(60,{grade:-.12}),240);
assert.ok(downhill.speed*3.6>60,'gravity can still accelerate a coasting car');
const descent=approach(60,{grade:-.28});
for(let i=0;i<960&&descent.state.gear===1;i++)run(descent,1);
assert.ok(descent.state.gear===2&&descent.state.speed*3.6>83,'overrun still allows a protective upshift');
console.log('Keyboard entry, precision tap, automatic lift/reapplication and coast on grades passed.');

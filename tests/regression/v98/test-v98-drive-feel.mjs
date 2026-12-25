import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {createGripCamera,gripFoley} from '../../../src/driving/grip-feedback.mjs';

const step=1/120;
const flat={
  length:100000,width:3000,
  sample:s=>({x:0,y:0,z:s,yaw:0}),
  project:(x,z)=>({x:0,y:0,z,s:z,lateral:x,yaw:0}),hasRail:()=>false
};

// All eight cars, dry and wet. A handbrake entry followed by countersteer
// creates a large difference between shell yaw and the actual motion path.
const errors=[];
for(const model of Object.keys(VEHICLE_DYNAMICS)){
  for(const weather of ['clear','rain']){
    const car=createVehicle(flat,{model,weather}),s=car.state;
    for(let n=0;n<1800&&s.speed<25;n++)car.update(step,{throttle:1});
    assert.ok(s.speed>=25,model+' reached the 90 km/h entry');
    let count=0,error=0,spinError=0;
    for(let i=0;i<130;i++){
      const oldVx=s.vx,oldVz=s.vz;
      car.update(step,{steer:i<68?1:-1,digitalSteer:true,handbrake:i<68?1:0,throttle:1});
      if(Math.abs(s.driftAngle)<.13)continue;
      const a=((s.vx-oldVx)*Math.cos(s.yaw)-(s.vz-oldVz)*Math.sin(s.yaw))/step;
      count++;
      error+=Math.abs(a-s.lateralAccel);
      spinError+=Math.abs(a-s.yawRate*s.speed);
    }
    assert.ok(count>=60,model+' completed a sustained slide');
    assert.ok(error/count<3.8&&error/spinError<.29,
      model+' '+weather+' lateral feedback tracks the changing velocity during a slide');
    car.reset();
    assert.equal(s.lateralAccel,0);
    assert.equal(s.longitudinalAccel,0);
    errors.push({model,weather,frames:count,legacy:Number((spinError/count).toFixed(2)),current:Number((error/count).toFixed(2))});
  }
}

const car=createVehicle(flat,{model:'930'}),s=car.state;
for(let n=0;n<1200&&s.speed<23;n++)car.update(step,{throttle:1});
assert.ok(s.longitudinalAccel>2,'vehicle accelerates along its body axis');
const bearing=createGripCamera();
for(let i=0;i<48;i++){
  car.update(step,{brake:1});
  bearing.step(s,step,true,true);
}
assert.ok(s.longitudinalAccel<-8&&Math.abs(s.lateralAccel)<.1,'hard straight-line braking supplies a longitudinal cue');
const hood=bearing.step(s,step,true,true);
assert.ok(hood.pitch<-.009&&hood.pitch>-.019,'braking dips the hood camera by less than 1.1°');
assert.ok(Math.abs(hood.roll)<.001,'straight-line braking does not lean the camera sideways');
const afterPause=bearing.step(s,step,false,true);
assert.deepEqual(afterPause,{yawBias:0,elevation:0,roll:0,pitch:0});

const landing=createGripCamera(),jump={speed:26,airborne:true,landingImpact:4,longitudinalAccel:-11};
for(let i=0;i<18;i++)landing.step(jump,step,true,true);
assert.equal(landing.step(jump,step,true,true).pitch,0,'an airborne car does not dip under a brake command');
jump.airborne=false;jump.longitudinalAccel=0;
for(let i=0;i<10;i++)landing.step(jump,step,true,true);
assert.ok(landing.step(jump,step,true,true).elevation<-.03,'wheel contact compresses the camera mount');
jump.landingImpact=0;
for(let i=0;i<84;i++)landing.step(jump,step,true,true);
assert.ok(Math.abs(landing.step(jump,step,true,true).elevation)<.001,'landing cue gives way to the normal view');

// The 930/SVJ expose aggregate tyre use, whereas the other cars also
// report per-axle use. Both can sound like cornering near the limit.
const loaded={speed:24,surface:'asphalt',lateralAccel:9,frontTyreWork:0,tireUsage:.96};
assert.ok(gripFoley(loaded,'clear',{}).front>.6);
assert.equal(gripFoley({...loaded,lateralAccel:0,steer:.4},'clear',{}).front,0,'straight brake load cannot sound like cornering');
assert.equal(gripFoley({...loaded,airborne:true},'clear',{}).front,0);

console.log('PASS driving feedback relative to body-axis velocity changes (m/s²):',JSON.stringify(errors));

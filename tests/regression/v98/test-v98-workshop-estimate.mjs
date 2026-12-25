import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {preset,stockBuild} from '../../../src/workshop/build.mjs';
import {estimate} from '../../../src/workshop/estimate.mjs';

const stock = {};
for(const id of Object.keys(VEHICLE_DYNAMICS)){
  const result=await estimate(id,stockBuild());
  assert(Object.isFrozen(result));
  assert(result.zeroTo100>1.5&&result.zeroTo100<7.5);
  assert(result.topSpeed>185&&result.topSpeed<460);
  assert(result.braking>20&&result.braking<48);
  assert(result.grip>.8&&result.grip<1.95);
  stock[id]=result;
}

for(const model of ['f40','gt3','gtr']){
  const track=await estimate(model,preset('track'));
  const drift=await estimate(model,preset('drift'));
  assert(track.zeroTo100<stock[model].zeroTo100-.3);
  assert(track.braking<stock[model].braking-2.0);
  assert(track.grip>stock[model].grip+.08&&track.grip>drift.grip+.08);
  assert(Math.abs(stock[model].topSpeed-drift.topSpeed)>8,'Short final drive changes the reached top speed');
}

// Direct use of the production chassis with a different probe measures
// essentially the same dry straight start and stopping distance.
const dt=1/120;
const road={length:1e6,width:6,
  hasRail:()=>false,
  sample:s=>({x:0,y:0,z:s,yaw:0}),
  project:(x,z)=>({s:z,y:0,yaw:0,lateral:x})
};
const run=createVehicle(road,{model:'f40',handling:'grip-v96',weather:'clear',build:stockBuild()});
let time=0;
while(run.state.speed<100/3.6&&time<10){run.update(dt,{throttle:1});time+=dt;}
assert(Math.abs(time-stock.f40.zeroTo100)<dt);
const at=run.state.z;
for(let i=0;i<1200&&run.state.speed>.03;i++)run.update(dt,{brake:1});
assert(Math.abs(run.state.z-at-stock.f40.braking)<.008);

const livery=stockBuild();
livery.paint.body={color:'#80aa99',finish:'matte'};
livery.rims='track';
assert.equal(await estimate('f40',livery),stock.f40,'Cosmetic edits reuse the physical estimate');
await assert.rejects(estimate('unknown',stockBuild()),RangeError);
const interrupted=preset('rally');
interrupted.tune.finalDrive=1.073;
const controller=new AbortController();
const pending=estimate('f40',interrupted,{signal:controller.signal});
controller.abort();
await assert.rejects(pending,{name:'AbortError'});
await assert.rejects(estimate('f40',interrupted,{signal:controller.signal}),{name:'AbortError'});
assert.ok(Number.isFinite((await estimate('f40',interrupted)).topSpeed),'Cancellation leaves a fresh estimate available');
console.log('Workshop: dry 120 Hz estimates, full original fleet, three chassis A/B, and cosmetic cache reuse');

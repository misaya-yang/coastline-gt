import assert from 'node:assert/strict';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {availableThrust} from '../../../src/driving/workshop-drive.mjs';
import {donorsFor,performanceFor,torqueAt} from '../../../src/workshop/performance.mjs';
import {preset,stockBuild,cleanBuild,hasTuning} from '../../../src/workshop/build.mjs';

const dt=1/120;
const road={
 length:1e6,width:18,sample:s=>({x:0,y:0,z:s,yaw:0}),
 project:(x,z)=>({s:z,y:0,yaw:0,lateral:x}),hasRail:()=>false,
};
const gravel={...road,circuitId:'bayin',surfaceType:()=> 'gravel',surfaceY:()=>0};
const run=(car,input,ticks)=>{
 for(let i=0;i<ticks;i++)car.update(dt,input);
 return car.state;
};
function accelerateTo(car,kmh){
 for(let i=1;i<=1800;i++){
  const q=car.update(dt,{throttle:1});
  if(q.speed*3.6>=kmh)return i*dt;
 }
 throw new Error(`Vehicle failed to reach ${kmh} km/h`);
}
const finiteState=(state)=>
 ['x','y','z','s','rpm','speed','frontLoad','frontDriveShare','accel'].every(field=>Number.isFinite(state[field]));

for(const model of Object.keys(VEHICLE_DYNAMICS)){
 const stock=performanceFor(model);
 assert(stock.stock&&stock.donorId===model);
 const legacy=cleanBuild({tune:{brakeBias:.61}});
 assert(performanceFor(model,legacy).stock,'a V1 factory value must stay in its original record slot');
 const explicit=cleanBuild({tune:{brakeBias:.61,explicitBrakeBias:true}});
 assert.equal(performanceFor(model,explicit).setup.brakeBias,.61,'an explicit 61% must not retrieve the stock split');
 const {setBrakeBias}=await import('../../../src/workshop/build.mjs');
 const factory=stock.setup.brakeBias;
 assert.equal(factory,stock.setup.factoryBrakeBias);
 for(const value of [.60,.61,.62]){
  setBrakeBias(legacy.tune,value,factory);
  const restored=cleanBuild(JSON.parse(JSON.stringify(legacy)));
  const perf=performanceFor(model,restored);
  assert(Math.abs(perf.setup.brakeBias-value)<1e-7,model+' requested front brake split');
  assert.equal(perf.stock,Math.abs(value-factory)<1e-7);
  assert.equal(hasTuning(restored),!perf.stock);
 }
 setBrakeBias(legacy.tune,factory,factory);
 assert.deepEqual(legacy,stockBuild());
 const factoryDrive=stock.layout.toLowerCase();
 const sameDrive=performanceFor(model,{drive:factoryDrive});
 assert(sameDrive.stock&&!sameDrive.setup.powertrain,model+' cannot change ghost class by reselecting its own drive');
 assert(!performanceFor(model,{drive:factoryDrive,tires:'track'}).stock);
 assert(!performanceFor(model,{drive:factoryDrive==='awd'?'rwd':'awd'}).stock);
 assert.equal(stock.maxGear,VEHICLE_DYNAMICS[model].tops.length-1);
 assert.equal(stock.redline,VEHICLE_DYNAMICS[model].red);
 assert.equal(stock.mass,VEHICLE_DYNAMICS[model].kg);
 assert(stock.peakNm>280&&stock.peakNm<1650);
 assert(stock.peakHp>215&&stock.peakHp<1500);
 assert(stock.curve.every(({rpm,nm,hp},i,curve)=>
  hp===rpm*(Math.PI/30)*nm/745.699872&&(!i||rpm>curve[i-1].rpm)));
 assert.equal(stock.curve.at(-1).rpm,stock.redline);
 const donors=donorsFor(model);
 assert(donors.length>0&&!donors.includes(model)&&!donors.includes('chiron'));
 for(const donor of donors){
  const build={engine:donor,gearbox:'sport',tune:{finalDrive:1.13}};
  const fitted=performanceFor(model,build);
  assert.equal(fitted.donorId,donor);
  assert.equal(fitted.redline,VEHICLE_DYNAMICS[donor].red);
  assert.equal(fitted.maxGear,VEHICLE_DYNAMICS[donor].tops.length-1);
  const installed=createVehicle(road,{model,build});
  assert.equal(installed.state.donorId,donor);
  assert.equal(installed.state.maxGear,fitted.maxGear);
  assert(finiteState(run(installed,{throttle:1},370)));
  assert(installed.state.speed>10);
 }
 const original=createVehicle(gravel,{model,weather:'rain'});
 const explicitlyStock=createVehicle(gravel,{model,weather:'rain',build:stockBuild(),performance:stock});
 for(const input of [{throttle:.6},{throttle:.9,steer:.08},
  {throttle:.6,steer:-.12,handbrake:.5},{brake:.70},{throttle:.7,boost:.9}]){
  for(let i=0;i<90;i++){
   original.update(dt,input);
   explicitlyStock.update(dt,input);
   assert.deepEqual(explicitlyStock.state,original.state);
  }
 }
}

const bad=performanceFor('930',{engine:'chiron',intake:'jet',tune:{brakeBias:1,finalDrive:NaN,gears:[99,0,.8,1.2,1.1]}});
assert.equal(bad.donorId,'930');
assert.equal(bad.intake,'stock');
assert.equal(bad.tune.finalDrive,1);
assert.equal(bad.tune.brakeBias,.75);
assert.deepEqual(bad.tune.gears,[1.2,.8,.8,1.2]);
assert(bad.ratios.every((ratio,i,a)=>!i||ratio<a[i-1]));
assert(bad.gearTops.every((speed,i,a)=>!i||speed>a[i-1]));

const reference=performanceFor('r8');
const turbo=performanceFor('r8',{intake:'turbo'});
const blower=performanceFor('r8',{intake:'supercharger'});
assert(turbo.peakHp>reference.peakHp+100);
assert(torqueAt(blower.curve,2500)>torqueAt(turbo.curve,2500)*1.15);
assert(torqueAt(turbo.curve,8200)>torqueAt(blower.curve,8200));
assert(blower.boost.rise>turbo.boost.rise*4);
const twin=performanceFor('f40');
assert(torqueAt(twin.curve,4000)>torqueAt(twin.curve,2500)*2);
const tuned=performanceFor('f40',{...preset('track'),intake:'turbo'});
assert(tuned.mass<twin.mass-85&&tuned.redline>twin.redline&&tuned.shiftDuration<twin.shiftDuration);
assert(tuned.peakHp>twin.peakHp*1.25);

const short=performanceFor('f40',{tune:{finalDrive:1.26}});
const tall=performanceFor('f40',{tune:{finalDrive:.82}});
assert(short.gearTops[0]<tall.gearTops[0]*.68);
assert.equal(short.peakHp,tall.peakHp);
const shortCar=createVehicle(road,{model:'f40',performance:short});
const tallCar=createVehicle(road,{model:'f40',performance:tall});
const firstShift=car=>{
 for(let i=1;i<1400;i++)if(car.update(dt,{throttle:1}).gear>1)return car.state.speed;
 throw new Error('Never reached second gear');
};
assert(firstShift(shortCar)<firstShift(tallCar)*.73);

const awd=createVehicle(road,{model:'amggt',build:{drive:'awd'}});
const rwd=createVehicle(road,{model:'amggt'});
run(awd,{throttle:1},360);
run(rwd,{throttle:1},360);
assert.equal(awd.state.driveLayout,'AWD');
assert(awd.state.mass>VEHICLE_DYNAMICS.amggt.kg&&awd.state.frontDriveShare>.13);
assert.equal(rwd.state.frontDriveShare,0);

const gripProbe=(layout,weather,tires)=>run(createVehicle(layout,{model:'gt3',weather,
 build:{intake:'turbo',tires}}),{throttle:1},500).speed;
assert(gripProbe(road,'clear','track')>gripProbe(road,'clear','rally'));
assert(gripProbe(gravel,'rain','rally')>gripProbe(gravel,'rain','track')+2);
assert(gripProbe(road,'rain','street')>gripProbe(road,'rain','track'));
assert(availableThrust(15,10,.42,0,8,10,1,.8,.49,1.63)>
 availableThrust(15,10,.42,0,8,10,1,.10,.49,1.63));

// Measure the loaded wheel forces, not just the slider. Only the new
// version of an explicit 61% selection should fall between 60% and 62%.
function activeBrakeShare(brakeBias){
 const car=createVehicle(road,{model:'gtr',wheelDynamics:true,
  build:{tune:{brakeBias,explicitBrakeBias:brakeBias===.61}}});
 accelerateTo(car,88);run(car,{},45);
 const q=run(car,{brake:.56},72);
 assert(!q.absActive);
 const [fl,fr,rl,rr]=q.wheels.map(w=>w.forceLong);
 return (fl+fr)/(fl+fr+rl+rr);
}
const [front60,front61,front62]=[.60,.61,.62].map(activeBrakeShare);
assert(front60<front61&&front61<front62,'GT-R front brake settings must remain monotone');
const brakeDistance=brakes=>{
 const car=createVehicle(road,{model:'gtr',build:{brakes}});
 accelerateTo(car,100);
 const z=car.state.z;
 for(let i=0;i<400&&car.state.speed>.03;i++)car.update(dt,{brake:1});
 return car.state.z-z;
};
assert(brakeDistance('race')<brakeDistance('sport'));
const trackTrim=createVehicle(road,{model:'f40',build:preset('track')});
const driftTrim=createVehicle(road,{model:'f40',build:preset('drift')});
assert(accelerateTo(trackTrim,100)<accelerateTo(driftTrim,100));
assert(trackTrim.state.rideHeight<driftTrim.state.rideHeight);
console.log('Workshop / 8 stock replays, all approved swaps, measured gear steps, drive conversion, compound response, brake and ride geometry verified.');

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {platform,cpus} from 'node:os';
import {performance} from 'node:perf_hooks';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {preset} from '../../../src/workshop/build.mjs';

const dt=1/120;
const steps=[1,2,4];
const flat={
  length:1e6,width:160,
  sample:s=>({x:0,y:0,z:s,yaw:0}),
  project:(x,z)=>({s:z,lateral:x,yaw:0}),
  hasRail:()=>false,
};
const banked={
  ...flat,
  surfaceY:(s,d)=>.055*d+.008*d*Math.sin(s/4),
  surfaceType:s=>s>105?'packedGravel':'asphalt',
};
const loose={...flat,surfaceType:()=> 'packedGravel'};
const digest=()=>createHash('sha256');
const numeric=(key,value)=>typeof value==='number'&&Object.is(value,-0)?'-0':value;

function drive(wheelSubsteps,surface,options){
  let heightReads=0,materialReads=0;
  const track={
    ...surface,
    surfaceY(s,d){heightReads++;return surface.surfaceY?.(s,d)??0;},
    surfaceType(s){materialReads++;return surface.surfaceType?.(s)??'asphalt';},
  };
  const car=createVehicle(track,{...options,wheelDynamics:true,wheelSubsteps});
  const hash=digest(),trace=[];
  heightReads=materialReads=0;
  for(let i=0;i<1040;i++){
    const q=car.update(dt,{
      throttle:i<480?.96:i<700?.08:i<870?.33:0,
      brake:i>=480&&i<663?.7:i>=870?1:0,
      steer:i>=480&&i<770?.27:i>=770&&i<870?-.18:0,
      handbrake:i>=704&&i<730,
    });
    hash.update(JSON.stringify(q,numeric));
    const [fl,fr,rl,rr]=q.wheels;
    trace.push({
      speed:q.speed,frontLoad:fl.normalLoad+fr.normalLoad,leftLoad:fl.normalLoad+rl.normalLoad,
      longForce:q.wheels.reduce((sum,w)=>sum+w.forceLong,0),
      latForce:q.wheels.reduce((sum,w)=>sum+w.forceLat,0),
      rearSlip:rr.slipRatio,
    });
    for(const wheel of q.wheels){
      assert(wheel.normalLoad>=0&&Number.isFinite(wheel.omega)&&Number.isFinite(wheel.slipRatio));
      assert(Number.isFinite(wheel.forceLong)&&Number.isFinite(wheel.forceLat)&&Number.isFinite(wheel.slipAngle));
      if(wheel.longLimit>0&&wheel.latLimit>0){
        const utilisation=(wheel.forceLong/wheel.longLimit)**2+(wheel.forceLat/wheel.latLimit)**2;
        assert(utilisation<=1+1e-12,'Averaged impulse must respect the loaded contact ellipse');
      }
    }
  }
  return {hash:hash.digest('hex'),trace,heightReads,materialReads,
    speed:car.state.speed,position:[car.state.x,car.state.z]};
}

function rms(a,b,field){
  return Math.sqrt(a.reduce((sum,x,i)=>sum+(x[field]-b[i][field])**2,0)/a.length);
}
function compare(surface,model,build){
  const options={model,build,weather:'rain'};
  const runs=steps.map(count=>drive(count,surface,options));
  assert.deepEqual(runs.map(run=>run.heightReads),steps.map(()=>runs[0].heightReads));
  assert.deepEqual(runs.map(run=>run.materialReads),steps.map(()=>runs[0].materialReads));
  for(let i=0;i<steps.length;i++){
    assert.equal(drive(steps[i],surface,options).hash,runs[i].hash,'Identical input and substeps must replay exactly');
  }
  assert.equal(drive(undefined,surface,options).hash,runs[0].hash,'The default is exactly one wheel step');
  const errors={};
  for(const field of ['speed','frontLoad','leftLoad','longForce','latForce','rearSlip']){
    const [low,mid,high]=runs.map(run=>run.trace.slice(480,870));
    const first=rms(low,mid,field),second=rms(mid,high,field);
    assert(second<first*.80,field+' RMS differences should shrink when the wheel step is halved');
    errors[field]=[first,second];
  }
  return {runs:runs.map(({trace,...aggregate})=>aggregate),errors};
}
function stop(wheelSubsteps,abs){
  const car=createVehicle(loose,{model:'f40',weather:'rain',wheelDynamics:true,wheelSubsteps,assists:{abs},
    build:{...preset('track'),intake:'turbo'}});
  for(let n=0;car.state.speed<19&&n<1800;n++)car.update(dt,{throttle:1});
  const s=car.state.s,startSpeed=car.state.speed;
  assert(startSpeed>=19&&startSpeed<19.05);
  let ticks=0,brakeUse=0,lockAtSpeed=0;
  while(car.state.speed>.08&&ticks<840){
    const q=car.update(dt,{brake:1});
    if(q.speed>3)lockAtSpeed=Math.max(lockAtSpeed,q.frontBrakeLock,q.rearBrakeLock);
    brakeUse+=Number(q.absActive);
    ticks++;
  }
  assert(car.state.gear===1&&car.state.speed>=0&&car.state.speed<=.08);
  return {startSpeed,distance:car.state.s-s,ticks,brakeUse,lockAtSpeed};
}

assert.throws(()=>createVehicle(flat,{wheelDynamics:true,wheelSubsteps:3}),RangeError);
const bank=compare(banked,'r8',preset('rally'));
const compacted=compare(loose,'f40',{...preset('track'),intake:'turbo'});
const stops=steps.map(count=>{
  const active=stop(count,true),disabled=stop(count,false);
  assert(active.brakeUse>100&&disabled.brakeUse===0);
  assert(active.lockAtSpeed<.45&&disabled.lockAtSpeed>.75);
  assert(disabled.distance-active.distance>1.5);
  return {active,disabled};
});
assert(Math.abs(stops[2].active.distance-stops[1].active.distance)<.07);
assert(Math.abs(stops[2].active.distance-stops[1].active.distance)<
  Math.abs(stops[1].active.distance-stops[0].active.distance));
if(process.argv.includes('--report')){
  console.log(JSON.stringify({substeps:steps,bank,compacted,stops},null,2));
}else if(!process.argv.includes('--benchmark')){
  console.log('Wheel substeps: 120/240/480 Hz contact convergence, exact replay, fixed terrain sampling and wet gravel ABS.');
}

if(process.argv.includes('--benchmark')){
  const [T,{createTrack}]=await Promise.all([
    import('../../../vendor/three/build/three.module.js'),import('../../../src/world/track.mjs'),
  ]);
  const routes=[
    ['ginestre','classic','f40','rain'],
    ['bayin','grand','r8','clear'],
    ['akina','classic','gtr','rain'],
    ['city','grand','gt3','clear'],
    ['desert','classic','amggt','rain'],
  ];
  const courses=routes.map(([circuitId,layout,model,weather])=>({
    track:createTrack(T,null,{circuitId,layout}),model,weather,
  }));
  const fixtures=new Map(steps.map(wheelSubsteps=>[wheelSubsteps,courses.map(({track,model,weather})=>({
    track,vehicle:createVehicle(track,{model,weather,wheelDynamics:true,wheelSubsteps}),
  }))]));
  function run(count,ticks){
    for(const {track,vehicle} of fixtures.get(count)){
      const q=vehicle.state;
      for(let i=0;i<ticks;i++){
        if(i%1536===0)vehicle.reset((i*37)%track.length);
        const aim=track.sample(q.s+10+Math.max(0,q.speed)*.42);
        const error=Math.atan2(aim.x-q.x,aim.z-q.z)-q.yaw;
        const steer=Math.max(-1,Math.min(1,-1.4*Math.atan2(Math.sin(error),Math.cos(error))));
        const target=17+6*Math.cos(i/181);
        vehicle.update(dt,{steer,throttle:q.speed<target?.85:.13,brake:q.speed>target+1.5?.65:0});
      }
    }
  }
  for(const count of steps)run(count,20000);
  const ticks=42000, samples={1:[],2:[],4:[]};
  for(let i=0;i<3;i++)for(const count of [1,2,4,4,2,1]){
    const before=performance.now();
    run(count,ticks);
    samples[count].push((performance.now()-before)*1000/(ticks*routes.length));
  }
  const medianUs=Object.fromEntries(steps.map(key=>{
    const sorted=[...samples[key]].sort((a,b)=>a-b);
    return [key,(sorted[2]+sorted[3])*.5];
  }));
  console.log(JSON.stringify({cpu:cpus()[0]?.model,platform:platform(),node:process.version,
    routes,stepsPerSample:ticks*routes.length,samplesUs:samples,medianUs},null,2));
}

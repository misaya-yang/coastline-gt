import {createVehicle} from '../driving/physics.mjs';

const HZ=120,dt=1/HZ,until100=100/3.6,gravity=9.81;
const benchSeconds=120,slabSize=1e6,entry=8,radius=39;
const ticksPerBatch=96;
const wraps=(n,period)=>(n%period+period)%period;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(n,low,high)=>Math.min(high,Math.max(low,n));
const noRail=()=>false;
const straight={
  length:slabSize,width:6.2,hasRail:noRail,
  sample:s=>({s,x:0,y:0,z:s,yaw:0}),
  project:(x,z)=>({s:wraps(z,slabSize),x:0,z,y:0,lateral:x,yaw:0})
};
const skidpad={
  length:2*Math.PI*radius,width:6.2,hasRail:noRail,
  sample(s){
    const a=s/radius;
    return {s,x:radius*(1-Math.cos(a)),y:0,z:radius*Math.sin(a),yaw:angle(a)};
  },
  project(x,z){
    const a=Math.atan2(z,radius-x);
    return {s:wraps(a*radius,this.length),lateral:radius-Math.hypot(radius-x,z),y:0,yaw:a};
  }
};
function configure(model,build,track){
  const car=createVehicle(track,{model,handling:'grip-v96',weather:'clear',autoRecover:false,build});
  car.reset(entry);
  return car;
}

function* measureStraight(model,build){
  const accelerate=configure(model,build,straight),brake=configure(model,build,straight);
  const driving={throttle:1},stop={brake:1};
  let launch=null,topSpeed=0,priorWindow=0,steady=0;
  for(let i=0;i<benchSeconds*HZ;i++){
    const prior=accelerate.state.speed;
    accelerate.update(dt,driving);
    if(launch===null)brake.update(dt,driving);
    const speed=accelerate.state.speed;
    if(launch===null&&speed>=until100){
      const fraction=(until100-prior)/Math.max(Number.EPSILON,speed-prior);
      launch=(i+fraction)*dt;
      // Both subjects arrive at 100 with the same drivetrain load and tyre state.
    }
    topSpeed=Math.max(topSpeed,speed);
    if(i%HZ===0){
      const gain=speed-priorWindow;priorWindow=speed;
      steady=speed>until100&&Math.abs(gain)<.012&&!accelerate.state.shifting?steady+1:0;
      if(steady>=4)break;
    }
    if(i%ticksPerBatch===0)yield;
  }
  if(launch===null)return {zeroTo100:null,topSpeed:topSpeed*3.6,braking:null};

  const start=brake.state.z;
  for(let i=0;i<10*HZ;i++){
    brake.update(dt,stop);
    if(brake.state.speed<=.025)return {zeroTo100:launch,topSpeed:topSpeed*3.6,braking:brake.state.z-start};
    if(i%ticksPerBatch===0)yield;
  }
  return {zeroTo100:launch,topSpeed:topSpeed*3.6,braking:null};
}

function steerAround(state){
  const look=5+state.speed*.30;
  const aim=skidpad.sample(state.s+look);
  const error=angle(Math.atan2(aim.x-state.x,aim.z-state.z)-state.yaw);
  return clamp(-error*3.45,-1,1);
}

function* measureGrip(model,build){
  const car=configure(model,build,skidpad),q=car.state;
  const input={steer:0,throttle:0,brake:0};
  let result=0,misses=0,tick=0;
  // Hold each speed on an actual circular track. Count only the final
  // second of a stage if it holds the radius and reaches the commanded speed.
  const stage=3.0*HZ,steady=HZ;
  for(let target=15;target<=30;target+=.67){
    let yawTravel=0,speedTotal=0,maximumOffset=0,missingCourse=false,samples=0;
    for(let i=0;i<stage;i++){
      input.steer=steerAround(q);
      const error=target-q.speed;
      input.throttle=clamp(.13+.31*error,0,1);
      input.brake=clamp(-.45*(error+.45),0,.47);
      const before=Math.atan2(q.vx,q.vz);
      car.update(dt,input);
      if(i>=stage-steady){
        yawTravel+=angle(Math.atan2(q.vx,q.vz)-before);
        speedTotal+=q.speed;
        maximumOffset=Math.max(maximumOffset,Math.abs(q.lateral));
        missingCourse ||= !q.onCourse;
        samples++;
      }
      tick++;
      if(tick%ticksPerBatch===0)yield;
    }
    const mean=speedTotal/samples;
    if(missingCourse||maximumOffset>2.2||mean<target-.9){
      if(++misses>=2)break;
      continue;
    }
    misses=0;
    result=Math.max(result,mean*yawTravel/(samples*dt)/gravity);
  }
  return result||null;
}

export function* simulate(carId,build){
  const straight=yield* measureStraight(carId,build);
  const grip=yield* measureGrip(carId,build);
  return Object.freeze({...straight,grip});
}

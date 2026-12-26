import {createTraversal} from './route-traversal.mjs';
export const wrap=(n,l)=>((n%l)+l)%l;
export function formatTime(sec){if(!Number.isFinite(sec)||sec<0)return '—';const ms=Math.floor(sec*1000+.0001);return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');}
// Signed longitudinal projection in metres/second. Per-tick distances make
// the same maneuver look "correct" at 120 Hz and wrong-way at 30 Hz.
export const movingWrongWay=(ds,dt,speed)=>Number.isFinite(speed)&&Math.abs(speed)>3&&
 ds< -2.5*dt&&Math.abs(ds)<Math.max(4,Math.abs(speed)*dt*2.5+.5);
const yawMix=(a,b,t)=>a+(wrap(b-a+Math.PI,2*Math.PI)-Math.PI)*t;
function lerpPose(p,q,t) {
 return {x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t,yaw:yawMix(p.yaw,q.yaw,t),driftAngle:(p.driftAngle??0)+((q.driftAngle??0)-(p.driftAngle??0))*t};
}
export function createRace(track, storage, key='coast-gt-lap-v1'){
 const length=track.length, start=8, MAX_FRAMES=12000;
 const marks=(track.checkpoints||[.18,.36,.55,.73,.91].map(x=>x*length)).filter(x=>x>start&&x<length).sort((a,b)=>a-b);
 const traversal=track.branches?createTraversal(track,start):null;
 let saved;
 try {saved=JSON.parse(storage?.getItem(key)||'null');if(!Number.isFinite(saved?.time)||saved.time<=0||!Array.isArray(saved.frames)||!saved.frames.length||saved.frames.length>MAX_FRAMES||!saved.frames.every((f,i,a)=>Array.isArray(f)&&(f.length===5||f.length===6)&&f.every(Number.isFinite)&&f[0]>=0&&f[0]<=saved.time+.002&&(!i||f[0]>a[i-1][0])))saved=null;} catch{saved=null;}
 let bestGhost=saved??null;
 const validSplits=(values,time)=>Array.isArray(values)&&values.length===marks.length&&
  values.every((v,i)=>Number.isFinite(v)&&v>0&&v<time&&(!i||v>values[i-1]));
 let bestSplits=validSplits(saved?.splits,saved?.time)?saved.splits:null;
 let splits=[];
 const state={time:0,best:bestGhost?.time??null,done:false,next:0,progress:0,lapProgress:0,newBest:false,resetS:start,wrongWay:false,splitDelta:null,splitTime:null};
 let last=start,progress=start,frames=[],nextFrame=0,lastPose=null;
 const capture=(t,p)=>{
   // Millisecond-rounded timestamps remain compatible with previous ghosts.
   const ms=Number(t.toFixed(3)),frame=[ms,+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3),+p.yaw.toFixed(5),+(p.driftAngle??0).toFixed(4)];
   if(frames.length&&ms===frames[frames.length-1][0])frames[frames.length-1]=frame;
   else if(frames.length<MAX_FRAMES)frames.push(frame);
 };
 function reset(s=start){if(traversal){traversal.reset(s);state.routeBlocked=false;}Object.assign(state,{time:0,done:false,next:0,progress:0,lapProgress:0,newBest:false,resetS:start,wrongWay:false,splitDelta:null,splitTime:null});splits=[];last=s;progress=s;frames=[];nextFrame=0;lastPose=null;}
 function relocate(s){
  if(traversal){
   if(!traversal.canRecover(s,state.resetS)){state.routeBlocked=true;return false;}
   traversal.reset(s);state.routeBlocked=false;
  }
  last=wrap(s,length);progress=last;state.wrongWay=false;lastPose=null;
  if(traversal){
   state.progress=progress;
   state.lapProgress=Math.max(0,Math.min(1,(progress-start)/(length-start)));
  }
 }
 function update(dt,car){
  if(state.done||!Number.isFinite(dt)||dt<=0)return null;
  const oldTime=state.time,cur=wrap(car.s,length),d=wrap(cur-last+length/2,length)-length/2;
  if(traversal){
   state.routeBlocked=!traversal.advance(car,dt);
   // Preserve the last valid physical edge on a cut. The driver must
   // rejoin it or reset to a confirmed common checkpoint. Clock keeps running.
   if(state.routeBlocked){state.time+=dt;lastPose=null;return null;}
  }
  const valid=traversal?Math.abs(car.lateral)<(car.roadWidth??track.width)+3:
    Math.abs(d)<Math.max(10,Math.abs(car.speed||0)*dt*2.5+2)&&Math.abs(car.lateral||0)<track.width+3;
  const gateEligible=valid&&(!traversal||(!car.branchId&&Math.abs(car.lateral)<=track.width+.35));
  if(valid)progress+=d;
  const prev=last;last=cur;
  state.progress=progress;
  // A signed spur is travelled in both directions to reach the junction.
  state.wrongWay=!(car.branchId&&track.branchById?.get(car.branchId)?.deadEnd)&&movingWrongWay(d,dt,car.speed);
  state.lapProgress=Math.max(0,Math.min(1,(progress-start)/(length-start)));
  let event=null;
  if(gateEligible&&d>0&&state.next<marks.length&&prev<=marks[state.next]&&prev+d>=marks[state.next]){
    const i=state.next, gate=marks[i],at=oldTime+dt*Math.max(0,Math.min(1,(gate-prev)/d));
    splits[i]=at;state.splitTime=at;state.splitDelta=bestSplits ? at-bestSplits[i] : null;
    state.resetS=gate+2;state.next++;event='checkpoint';
  }
  // Time the tracked position crossing the gate, not the end of the next render frame.
  const finish=gateEligible&&d>0&&prev+d>=length&&state.next===marks.length&&progress>length*.90;
  const fraction=finish?Math.min(1,Math.max(0,(length-prev)/d)):1;
  state.time=oldTime+dt*fraction;
  // Fixed 10 Hz capture times, using the simulated poses on both sides. A 30 Hz
  // render must not change the ghost cadence or accumulate sampling drift.
  if(nextFrame<=state.time+1e-9&&!state.done&&frames.length<MAX_FRAMES){
    // The curve can be long after a tab pause; there's no reason to fill a
    // suspended gap. No interpolation across manual or terrain recovery.
    if(oldTime-nextFrame>1e-8)nextFrame=Math.ceil(oldTime*10)/10;
    for(;nextFrame<=state.time+1e-9&&frames.length<MAX_FRAMES;nextFrame+=.1){
      const a=Math.max(0,Math.min(1,(nextFrame-oldTime)/dt));
      capture(nextFrame,lastPose&&valid?lerpPose(lastPose,car,a):car);
    }
  }
  if(finish) {
    state.done=true;state.lapProgress=1;state.newBest=state.best==null||state.time<state.best;
    if(state.newBest){
      if(frames.length===MAX_FRAMES&&frames[MAX_FRAMES-1][0]<state.time)frames.pop();
      capture(state.time,lastPose&&valid?lerpPose(lastPose,car,fraction):car);
      state.best=state.time;bestSplits=validSplits(splits,state.time)?splits.slice():null;bestGhost={time:state.time,frames,...(bestSplits?{splits:bestSplits}:{})};try{storage?.setItem(key,JSON.stringify(bestGhost));}catch{}
    }
    event='finish';
  }
  if(!lastPose)lastPose={x:0,y:0,z:0,yaw:0};
  lastPose.x=car.x;lastPose.y=car.y;lastPose.z=car.z;lastPose.yaw=car.yaw;lastPose.driftAngle=car.driftAngle??0;
  return event;
 }
 function ghost(t){const fs=bestGhost?.frames;if(!fs?.length||state.done||t>bestGhost.time)return null;
  let lo=0,hi=fs.length-1;while(hi-lo>1){const m=(hi+lo)>>1;if(fs[m][0]<=t)lo=m;else hi=m}
  const a=fs[lo],b=fs[hi],u=a===b?0:Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0])));
  return {x:a[1]+(b[1]-a[1])*u,y:a[2]+(b[2]-a[2])*u,z:a[3]+(b[3]-a[3])*u,yaw:yawMix(a[4],b[4],u),driftAngle:(a[5]??0)+((b[5]??0)-(a[5]??0))*u};
 }
 return {state,marks,reset,update,relocate,ghost,start,get best(){return bestGhost?.time??null}};
}

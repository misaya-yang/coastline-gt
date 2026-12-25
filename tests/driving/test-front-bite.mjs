import { archiveURL } from '../support/archive-paths.mjs';
// Replay identical, timestamped digital inputs through the real track and 930.
// Never writes a pose, asks the road to turn the vehicle, or moves a checkpoint.
// Usage: node test-front-bite.mjs [dist] [--matrix].
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const directory=process.argv.slice(2).find(v=>!v.startsWith('--'));
const base=directory?pathToFileURL(resolve(directory)+'/'):new URL('../..',import.meta.url);
const [T,{createTrack},{createVehicle}]=await Promise.all([
  import(archiveURL('vendor/three/build/three.module.js',base)), import(archiveURL('src/world/track.mjs',base)), import(archiveURL('src/driving/physics.mjs',base))
]);
const track=createTrack(T),dt=1/120,deg=180/Math.PI;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),lerp=(a,b,t)=>a+(b-a)*t;
const turn=s=>-Math.sign(wrap(track.sample(s+22).yaw-track.sample(s+2).yaw));
const pose=({handling:_,...q})=>({...q});
const old='polished-v1',fresh='polished';
function pair(entry,kmh,model='930',digital=true,hand=true){
  const cars=[old,fresh].map(handling=>createVehicle(track,{model,handling}));const dir=turn(entry);
  for(const car of cars)car.reset(entry-150);
  const q=cars[0].state,sides=cars.map(c=>c.state),keys=(car,input)=>car.update(dt,{digitalSteer:digital,...input});
  const both=input=>cars.forEach(c=>keys(c,input));
  let key=0,prefixClean=true;
  for(let n=0;n<3000&&q.s<entry;n++){
    const p=track.sample(q.s+6.8+.43*Math.max(0,q.speed));const x=p.x+Math.cos(p.yaw)*.3*dir,z=p.z-Math.sin(p.yaw)*.3*dir;
    const err=wrap(q.yaw-Math.atan2(x-q.x,z-q.z)),dv=kmh/3.6-q.speed;
    if(n%9===0)key=Math.abs(err)>.016?Math.sign(err):0;
    both({steer:key,throttle:+(dv>-.25),brake:+(dv<-.85)});
    prefixClean&&=q.impact<.02&&Math.abs(q.lateral)<track.width;
  }
  assert.ok(q.s>=entry);const entrySpeed=q.speed*3.6;
  for(let i=0;i<51;i++){
    both({steer:dir,throttle:1,handbrake:hand&&i>=12});
    prefixClean&&=q.impact<.02&&Math.abs(q.lateral)<track.width;
  }
  assert.deepEqual(pose(sides[0]),pose(sides[1]),'identical onset AND Shift release, including physical yaw/slip/speed');
  return {entry,dir,cars,q:sides,keys,prefixClean,entrySpeed,releaseSpeed:q.speed*3.6};
}
function replay(set,reactive=false,hold=1.05,duration=2.5){
  const {dir,q,cars,keys}=set;
  const results=q.map(s=>({startS:s.s,h0:Math.atan2(s.vx,s.vz),startSlip:dir*-s.driftAngle*deg,snapshot:[],meters:{},peak:0,
    catchAt:null,caught:null,stable:0,oppositeSlip:0,releaseReactive:null,firstEdge:null,hit:false,maxLat:0,previous:null}));
  const read=(s,r,t)=>({t,kmh:s.speed*3.6,unitS:s.s-r.startS,lat:s.lateral*-dir,turn:wrap(Math.atan2(s.vx,s.vz)-r.h0)*-dir*deg,slide:s.driftAngle*-dir*deg});
  const follower=[0,0];
  for(let j=0;j<2;j++)results[j].previous=read(q[j],results[j],0);
  for(let i=1;i<=Math.round(duration*120);i++)for(let j=0;j<2;j++){
    const r=results[j],s=q[j],t=i*dt;let input;
    if(reactive){
      // Independent 15 Hz decisions on the visible line (test driver only).
      // Unlike the fixed script, these keys may differ once a trajectory differs;
      // never use this branch to attribute fixed-input A/B heading differences.
      if(i%8===1){
        const aim=track.sample(s.s+7+.44*s.speed),want=Math.atan2(aim.x-s.x,aim.z-s.z);
        const travel=Math.atan2(s.vx,s.vz),heading=travel+.24*wrap(s.yaw-travel),error=wrap(heading-want);
        if(r.releaseReactive==null&&i>28&&error*dir<.033)r.releaseReactive=t;
        if(r.releaseReactive!=null&&t>r.releaseReactive+.25)follower[j]=Math.abs(error)>.024?Math.sign(error):0;
      }
      if(r.releaseReactive==null)input={steer:dir,throttle:1};
      else if(t<r.releaseReactive+.25)input={steer:-dir,throttle:1};
      else input={steer:follower[j],throttle:+(s.speed<set.target/3.6+.6),brake:+(s.speed>set.target/3.6+2)};
    }else if(t<=hold)input={steer:dir,throttle:1};
    else if(t<=hold+.24)input={steer:-dir,throttle:1};
    else if(t<=hold+.39)input={steer:0,throttle:1};
    else{
      const p=track.sample(s.s+7+.43*Math.max(0,s.speed)),err=wrap(s.yaw-Math.atan2(p.x-s.x,p.z-s.z));
      if(i%12===0)follower[j]=Math.abs(err)>.015?Math.sign(err):0;
      input={steer:follower[j],throttle:+(s.speed<set.target/3.6+.6),brake:+(s.speed>set.target/3.6+2)};
    }
    if(r.catchAt==null&&input.steer===-dir)r.catchAt=t;
    keys(cars[j],input);
    const v=read(s,r,t),last=r.previous;
    if(r.catchAt==null)r.peak=Math.max(r.peak,v.slide);
    else{
      r.stable=Math.abs(v.slide)<3?r.stable+1:0;
      if(r.stable===12&&r.caught==null)r.caught=t-11*dt-r.catchAt;
      if(t<=r.catchAt+.45)r.oppositeSlip=Math.max(r.oppositeSlip,-v.slide);
    }
    if(s.impact>.02)r.hit=true;
    if(r.firstEdge==null&&(r.hit||Math.abs(s.lateral)>track.width))r.firstEdge=t;
    r.maxLat=Math.max(r.maxLat,Math.abs(s.lateral));
    for(const m of [8,12,16,21])if(!r.meters[m]&&last.unitS<m&&v.unitS>=m){
      const w=(m-last.unitS)/(v.unitS-last.unitS);
      r.meters[m]={...Object.fromEntries(Object.keys(v).map(k=>[k,lerp(last[k],v[k],w)])),clean:r.firstEdge==null};
    }
    if(i%6===0)r.snapshot.push(pose(s));
    r.previous=v;
  }
  return results;
}
function test(entry,target,...extra){const c=pair(entry,target,...extra);c.target=target;return c;}
const summary=[],rnd=n=>+(n??0).toFixed(3);
for(const entry of [632,1160])for(const target of [84,95]){
  const c=test(entry,target);assert.ok(c.prefixClean&&Math.abs(c.entrySpeed-target)<2);
  const [a,b]=replay(c);const x=a.meters[21],y=b.meters[21];
  assert.ok(x.clean&&y.clean&&Math.max(x.t,y.t)<1.05,'before contact, in the shared fixed-input interval');
  assert.ok(y.turn-x.turn>3.6&&y.lat-x.lat>.4,'the actual velocity and path, not just shell yaw, turn in');
  assert.ok(x.kmh-y.kmh>1.15&&x.kmh-y.kmh<3.25,'tyre work is perceptible without a discontinuous speed cap');
  assert.ok(a.peak-b.peak>2.6&&b.peak>21&&b.peak<31,'recognisable sustained slide, not 30+ degrees of unproductive spin');
  assert.ok(b.caught>.10&&b.caught<.50&&b.oppositeSlip<4,'the catch is still available and does not kick back');
  if(entry===1160&&target===95)assert.ok(a.firstEdge!==null&&b.firstEdge===null,'same fast, fixed entry: keep the new car on the road');
  summary.push({entry,target,releaseKmh:rnd(c.releaseSpeed),at21m:{travelHeadingDeg:[rnd(x.turn),rnd(y.turn)],lateralGainM:rnd(y.lat-x.lat),speedKmh:[rnd(x.kmh),rnd(y.kmh)]},
    peakSlipDeg:[rnd(a.peak),rnd(b.peak)],catchSec:[rnd(a.caught),rnd(b.caught)],maxAbsOffsetM:[rnd(a.maxLat),rnd(b.maxLat)],firstExitOrContactSec:[a.firstEdge,b.firstEdge]});
}
for(const [model,digital,shift] of [['930',true,false],['930',false,true],['svj',true,true]]){
  const c=test(632,84,model,digital,shift);const [a,b]=replay(c);
  assert.deepEqual(a.snapshot,b.snapshot,'no change to non-Shift, analogue or V12 driving');
}
const reactive=test(1160,84);const [a,b]=replay(reactive,true);
assert.ok(a.firstEdge!==null&&b.firstEdge===null&&b.maxLat<a.maxLat-1.5,'same sightline policy can catch and return to the racing line');
const reactiveSummary={station:1160,kmh:84,steerDecisionHz:15,catchCommandSec:[a.releaseReactive,b.releaseReactive],maxAbsOffsetM:[rnd(a.maxLat),rnd(b.maxLat)],exitOrContactSec:[a.firstEdge,b.firstEdge]};
console.log(JSON.stringify({fixedInput:summary,closedLoop:reactiveSummary,controls:'SVJ, analog and no-Shift controls stayed identical'},null,2));
if(process.argv.includes('--matrix')){
  const rows=[];let starts=0,wasClean=0,nowClean=0,skipped=0;
  for(const s of [632,1014,1030,1036,1160])for(const v of [62,68,74,78,84,90,95]){
    const c=test(s,v);if(!c.prefixClean){skipped++;continue;}
    const [a,b]=replay(c);starts++;wasClean+=+(a.firstEdge===null);nowClean+=+(b.firstEdge===null);
    assert.ok(a.firstEdge!==null||b.firstEdge===null,'no clean baseline replay regresses: '+[s,v,b.firstEdge]);
    rows.push({entry:s,target:v,old:a.firstEdge,new:b.firstEdge});
  }
  assert.ok(starts>=30&&nowClean>wasClean);
  console.log(JSON.stringify({challengingMatrix:{totalScheduled:35,cleanStarts:starts,omittedDirtyApproaches:skipped,oldCompletedCleanly:wasClean,newCompletedCleanly:nowClean,rows}},null,2));
}

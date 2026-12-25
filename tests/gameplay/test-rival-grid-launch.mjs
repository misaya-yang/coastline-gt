import { archiveURL } from '../support/archive-paths.mjs';
// Actual Coastline GT centreline, live integrators and rotated vehicle footprints.
// Standstill is measured on the ground, before separation impulses could mask an
// overlap. Optional directory points at an assembled build for release testing.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [T,{createTrack},{createRivals,RIVAL_PACES},{createVehicle},{settleGrid}]=await Promise.all([
 'vendor/three/build/three.module.js','src/world/track.mjs','src/race/rivals.mjs','src/driving/physics.mjs','src/driving/grid-contact.mjs'].map(f=>import(archiveURL(f,root))));
const track=createTrack(T),h=1/120,start=8,round=n=>+n.toFixed(3);

// Positive means there is a separating axis; negative means the metal rectangles
// overlap. The shortest centreline-to-centreline distance cannot establish this.
function margin(a,b){
 const dx=a.x-b.x,dz=a.z-b.z;if(dx*dx+dz*dz>225)return 10;
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),d=Math.cos(b.yaw),t=Math.sin(b.yaw);
 const parallel=Math.abs(c*d+s*t),cross=Math.abs(s*d-c*t),w=.85,l=2.03;
 return Math.max(Math.abs(dx*c-dz*s)-w-(parallel*w+cross*l),
  Math.abs(dx*s+dz*c)-l-(parallel*l+cross*w),Math.abs(dx*d-dz*t)-w-(parallel*w+cross*l),
  Math.abs(dx*t+dz*d)-l-(parallel*l+cross*w));
}

function run({pace='sport',model='930',lat=0,angle=0,seconds=16,leave=Infinity,continueLap=false}={}){
 const grid=createRivals(track,{model,pace,handling:'polished'}),player=createVehicle(track,{model,handling:'polished'});
 player.reset(start);
 const p=player.state,sample=track.sample(start);
 Object.assign(p,{x:sample.x+Math.cos(sample.yaw)*lat,z:sample.z-Math.sin(sample.yaw)*lat,
  y:track.surfaceY(start,lat),lateral:lat,yaw:sample.yaw+angle});
 const poses=grid.rivals.map(r=>({x:r.state.x,z:r.state.z,yaw:r.state.yaw})),clear=[null,null,null],finish=[null,null,null];
 let playerClear=10,packClear=10,maxStep=0,maxTurn=0,projectedImpacts=0,railHits=0;
 const cars=[player,...grid.rivals.map(r=>r.vehicle)];
 for(let step=1;step<=seconds*120;step++){
  const now=step*h;
  if(now>=leave)player.update(h,{throttle:1});
  grid.update(h,p);
  for(const [k,r] of grid.rivals.entries()){
   const q=r.state,old=poses[k];
   maxStep=Math.max(maxStep,Math.hypot(q.x-old.x,q.z-old.z));
   maxTurn=Math.max(maxTurn,Math.abs(Math.atan2(Math.sin(q.yaw-old.yaw),Math.cos(q.yaw-old.yaw))));
   old.x=q.x;old.z=q.z;old.yaw=q.yaw;
   if(clear[k]===null&&r.race.state.progress>=start+8)clear[k]=step;
   if(finish[k]===null&&r.race.state.done){assert.equal(r.race.state.next,5);finish[k]=r.race.state.time;}
   if(!continueLap||now<16){
    playerClear=Math.min(playerClear,margin(q,p));
    for(let j=k+1;j<grid.rivals.length;j++)packClear=Math.min(packClear,margin(q,grid.rivals[j].state));
   }
   if(q.impactMaterial==='rail'&&q.impact>.10)railHits++;
  }
  // Exercise the game's normal collision integration. A collision correction may
  // not be used as a substitute for driving a safe line around the stationary car.
  if(!continueLap&&settleGrid(cars)?.impulse>.55)projectedImpacts++;
  if(continueLap&&finish.every(v=>v!==null))break;
 }
 return {clear,finish,playerClear,packClear,maxStep,maxTurn,projectedImpacts,railHits,
  end:grid.rivals.map(r=>r.race.state.progress)};
}

let cases=0,stuck=0,collisions=0,last=0,minPlayer=10,minPack=10,worstStep=0,worstTurn=0;
const failures=[];
for(const pace of RIVAL_PACES)for(const model of ['930','svj'])for(const lat of [-3,-1.5,-.75,0,.75,1.5,3])for(const angle of [-.16,0,.16]){
 const r=run({pace,model,lat,angle});cases++;
 if(r.clear.some(t=>!t))stuck++;
 if(r.playerClear<-.001||r.packClear<-.001||r.projectedImpacts)collisions++;
 last=Math.max(last,...r.clear.map(v=>v||0));minPlayer=Math.min(minPlayer,r.playerClear);minPack=Math.min(minPack,r.packClear);
 worstStep=Math.max(worstStep,r.maxStep);worstTurn=Math.max(worstTurn,r.maxTurn);
 if(r.clear.some(t=>!t||t>12*120)||r.end.some(s=>s<125)||r.playerClear<=.02||r.packClear<-.001||r.projectedImpacts||r.railHits||r.maxStep>.65||r.maxTurn>.025)
  failures.push({pace,model,lat,angle,...r});
}
console.log('Stationary launch matrix:',JSON.stringify({cases,stuck,collisions,latestClearS:round(last*h),
 minimumParkedCarClearanceM:round(minPlayer),minimumBotClearanceM:round(minPack),maxTranslationPerTickM:round(worstStep),maxRotationPerTickRad:round(worstTurn)}));
assert.equal(failures.length,0,JSON.stringify(failures.slice(0,2)));

// Park, then release the brake while the pass is already developing. The
// human controls only the human car (no held artificial stationary collider).
let movingCases=0,minMoving=10;
for(const lat of [-2.5,-1.25,0,1.25,2.5])for(const leave of [.5,1.5,2.5,4,5.3,7.1]){
 const r=run({lat,leave,seconds:Math.max(11,leave+4)});movingCases++;
 minMoving=Math.min(minMoving,r.playerClear);assert.ok(r.clear.every(Boolean)&&r.playerClear>=0&&r.packClear>=0&&r.projectedImpacts===0,
  'release during the launch: '+JSON.stringify({lat,leave,...r}));
}
const same={pace:'sport',model:'930',lat:.75,angle:.16};
assert.deepEqual(run(same),run(same),'identical trajectory and clearance from identical input');
// The held-out no-traffic lap exercises gating and tier separation on the
// actual game driving profile, not an authored racing spline or moving player.
const laps=[];
for(const pace of RIVAL_PACES){
 const r=run({pace,lat:22,seconds:118,continueLap:true});
 assert.ok(r.finish.every(t=>t>70&&t<115)&&r.maxStep<.67&&r.railHits===0,JSON.stringify({pace,...r}));
 laps.push(r.finish.sort((a,b)=>a-b));
}
assert.ok(laps[0][0]>laps[1][2]+3&&laps[1][0]>laps[2][2]+1,'pace tiers overlap: '+JSON.stringify(laps));
console.log('Moving restart cases:',movingCases,'minimum player clearance (m):',round(minMoving),'deterministic replay; 930 full laps (s):',JSON.stringify(Object.fromEntries(RIVAL_PACES.map((p,i)=>[p,laps[i].map(round)]))));

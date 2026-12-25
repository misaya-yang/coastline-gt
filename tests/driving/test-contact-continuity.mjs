import { archiveURL } from '../support/archive-paths.mjs';
// End-cap impacts on the real circuit. No injecting a car pose/velocity.
// node test-contact-continuity.mjs [source-or-dist-directory]
// --report also prints baseline failures without making it necessary to copy this test.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const path=process.argv.slice(2).find(a=>!a.startsWith('--'));
const base=path?pathToFileURL(resolve(path)+'/'):new URL('../../',import.meta.url);
const [T,{createTrack},{createVehicle}]=await Promise.all(['vendor/three/build/three.module.js','src/world/track.mjs','src/driving/physics.mjs'].map(f=>import(archiveURL(f,base))));
const tr=createTrack(T),dt=1/120,nearby=[];
const round=n=>+n.toFixed(4);
const stations=[-25,-10,-4,0,8,13,20,22,24,26,27,30,42,63,68,74,76,80,85,264,276,278,281,283,421,425,433,437,440,443,447,451,457,460,461,463,464,465,466,486,490,496,498,500,503,1070,1088,1102,1150,1160,1210,1300,1500,1750,2200,2310];
function overlap(v,m){
 const s=Math.sin(v.yaw),c=Math.cos(v.yaw),hw=m==='930'?1.01:1.075,hl=m==='930'?2.22:2.51;
 const bounds={minX:v.x-2.8,minZ:v.z-2.8,maxX:v.x+2.8,maxZ:v.z+2.8};
 tr.barrierSegmentsIn(bounds,nearby);
 let depth=0;
 for (const p of nearby){
  let o=Infinity;
  for(const n of [{nx:s,nz:c},{nx:c,nz:-s},...p.edges]){
   const ax=n.nx,az=n.nz,center=ax*v.x+az*v.z,extent=hw*Math.abs(ax*c-az*s)+hl*Math.abs(ax*s+az*c);
   const projected=p.vertices.map(k=>k.x*ax+k.z*az);
   o=Math.min(o,center+extent-Math.min(...projected),Math.max(...projected)-center+extent);
   if(o<=0)break;
  }
  depth=Math.max(depth,o);
 }
 return depth;
}

let runs=0,rideTicks=0,jumpTicks=0,maxJump=0,failReverse=[],wallTouchRuns=0;
for (const s of stations)for(const model of ['930','svj'])for(const side of [-1,1]){
 const c=createVehicle(tr,{model,autoRecover:false}),q=c.state;c.reset(s);
 let hit=false;
 for(let i=0;i<720;i++){
  const {x,z,speed}=q;
  c.update(dt,{digitalSteer:true,throttle:1,steer:i<31?0:i<480?-side:side});
  // Forward progress expected from speed is not a teleport. Count only
  // positive *excess* over both old/new speed on a fixed simulation tick.
  const excess=Math.max(0,Math.hypot(q.x-x,q.z-z)-Math.max(Math.abs(q.speed),Math.abs(speed))*dt);
  if(i<480){maxJump=Math.max(maxJump,excess);jumpTicks+=Number(excess>.19);}
  if(i>31&&Math.abs(q.speed)>4&&tr.barrierFaces(q.s).some(f=>q.lateral*f.side>f.inner&&q.lateral*f.side<f.outer))rideTicks++;
  hit||=q.impact>.06&&(q.impactMaterial==='wall'||q.impactMaterial==='rail');
 }
 wallTouchRuns+=Number(hit);runs++;
}
// Independently evaluate the complete 2D oriented footprint against the
// actual rendered support polygons, not just a centre or graph offset.
const chosen=[['svj',443,-1],['svj',451,-1],['svj',447,-1],['svj',20,-1],['930',433,-1],['930',281,1],['930',500,1]];
let hits=0,intersections=0,maxOverlap=0,ghostSpeedRun=0,driveOut=null;
for(const [m,s,side] of chosen){
 const c=createVehicle(tr,{model:m,autoRecover:false}),q=c.state;c.reset(s);
 let cleared=null,inconsistent=0;
 for(let i=0;i<1080;i++){
  const {x,z}=q;c.update(dt,{digitalSteer:true,throttle:i<840?1:0,brake:i>=840?1:0,steer:i<31?0:i<480?-side:side});
  if(q.impact>.06)hits++;
  const depth=overlap(q,m);
  maxOverlap=Math.max(maxOverlap,depth);intersections+=Number(depth>.01);
  const measured=Math.hypot(q.x-x,q.z-z)/dt;
  inconsistent=q.speed>3&&measured<1.5?inconsistent+1:0;ghostSpeedRun=Math.max(ghostSpeedRun,inconsistent);
  if(i>=480&&cleared===null&&Math.abs(q.lateral)<tr.width-.30)cleared=(i-479)*dt;
 }
 if(m==='svj'&&s===443&&side===-1)driveOut=cleared;
}
// Independently verify brake-then-reverse immediately after a compound
// impact. A true nose-first stop must be escapable without a respawn.
for(const [model,s,side] of [['svj',443,-1],['svj',447,-1],['930',433,-1],['930',281,1]]){
 const c=createVehicle(tr,{model,autoRecover:false}),q=c.state;c.reset(s);
 for(let i=0;i<480;i++)c.update(dt,{digitalSteer:true,throttle:1,steer:i>30?-side:0});
 let min=0,reverseTravel=0;
 for(let i=0;i<540;i++){const {x,z}=q;c.update(dt,{digitalSteer:true,brake:1});if(q.speed<-.15)reverseTravel+=Math.hypot(q.x-x,q.z-z);min=Math.min(min,q.speed);}
 if(reverseTravel<1||min>-.7)failReverse.push({model,s,side,reverseTravel:round(reverseTravel),min:round(min)});
}
const data={pairs:runs,wallTouchRuns,framesPerSecond:120,severeSnapTicks:jumpTicks,maxExtraM:round(maxJump),movingCenterInRailTicks:rideTicks,
  measuredOBBReplays:chosen.length,ticksEach:1080,maxSolidOverlapM:round(maxOverlap),over1cmTicks:intersections,
  maxConsecutiveGhostSpeedTicks:ghostSpeedRun,compoundTurnOutSeconds:driveOut===null?null:round(driveOut),reverseFailures:failReverse};
console.log(JSON.stringify(data,null,2));
if(!process.argv.includes('--report')){
 assert(wallTouchRuns>100&&hits>100,'replay must actually reach barriers');
 assert(maxJump<.16&&jumpTicks===0,'no large corrections at open ends/tapers');
 assert.equal(rideTicks,0,'centre never drives along an actual wall');
 assert(intersections===0&&maxOverlap<.01,'full physical hull must not overlap the seven worst walls');
 assert(ghostSpeedRun<12,'never stay stopped while HUD or drivetrain reports motion');
 assert(driveOut!==null&&driveOut<3,'driver can leave the actual steel/stone seam under own throttle');
 assert.deepEqual(failReverse,[],'driver can back out without an R reset');
}

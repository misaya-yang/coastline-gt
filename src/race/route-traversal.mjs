// Validate physical continuity separately from race progress. Two roads can
// have the same equivalent station yet be hundreds of metres apart. A new
// edge is legal only where its deck actually meets the road just travelled.
export function createTraversal(track,start){
 let prior=null,station=start;
 const delta=(a,b)=>{const v=Math.abs(a-b)%track.length;return Math.min(v,track.length-v);};
 function reset(s){prior=null;station=s;}
 // A flared rail end leaves a triangular opening beyond the joined decks.
 // Only on an actual edge change, locate the crossing between samples. A
 // shared gravel shoulder is driveable, bare ground between two fills is
 // not a junction. A rejected step must stay rejected as the car moves on.
 function crossesDeck(car,branchId){
  let lo=0,hi=1;
  for(let i=0;i<6;i++){
   const t=(lo+hi)*.5;
   const p=track.project(prior.x+(car.x-prior.x)*t,prior.z+(car.z-prior.z)*t);
   if(Math.abs(p.lateral)>p.width+1.95)return false;
   if(p.branchId===branchId)hi=t;else lo=t;
  }
  return true;
 }
 function advance(car,dt){
  if(![car.x,car.z,car.s,car.lateral].every(Number.isFinite))return false;
  const hit=track.project(car.x,car.z);
  if((car.branchId??null)!==hit.branchId||delta(car.s,hit.s)>.1||
    Math.abs(car.lateral-hit.lateral)>.1)return false;
  const road=hit.branchId&&track.branchById.get(hit.branchId);
  if(road&&(!Number.isFinite(car.branchS)||Math.abs(car.branchS-hit.branchS)>.1))return false;
  const travel=Math.min(Math.abs(car.speed||0),165)*dt,step=Math.max(3,1.65*travel+.85);
  if(!prior){
   if(road||delta(station,hit.s)>step)return false;
  }else{
   if(Math.hypot(car.x-prior.x,car.z-prior.z)>step)return false;
   if(road!==prior.road){
    if(road&&prior.road)return false;
    const edge=road||prior.road,d=road?hit.branchS:prior.d,m=road?station:hit.s;
    if(!edge.mouths.some(q=>m>=q.lo-step&&m<=q.hi+step&&
       (q.atEnd?edge.length-d:d)<=q.d+step))return false;
    if(track.retainMainDynamics&&!crossesDeck(car,hit.branchId))return false;
   }else if((road?Math.abs(hit.branchS-prior.d):delta(station,hit.s))>2*step)return false;
  }
  station=hit.s;
  prior={road,d:hit.branchS,x:car.x,z:car.z};
  return true;
 }
 function canRecover(s,gate){
  // Pressing R can backtrack, or cross the narrow gate timing margin.
  // It cannot exchange a partial shortcut for the faster main-road exit.
  const limit=prior?.road?prior.road.start:station;
  return Number.isFinite(s)&&s>=0&&s<track.length&&s<=Math.max(gate,limit)+.01;
 }
 return {advance,reset,canRecover};
}

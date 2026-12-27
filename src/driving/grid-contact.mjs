import {roadAhead} from '../world/road-network.mjs';

// Arena-style compliant 2D contact for the optional four-car race.
// Four oriented axes test the actual rectangular vehicle footprints; never
// use one fat circle, which would penalize clean side-by-side passes.
function boxContact(a,b) {
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),d=Math.cos(b.yaw),t=Math.sin(b.yaw);
 const av=[c,-s],aw=[s,c],bv=[d,-t],bw=[t,d],axis=[av,aw,bv,bw];
 const dx=a.x-b.x,dz=a.z-b.z;
 const size=q=>({width:Number.isFinite(q.halfWidth)?q.halfWidth:.85,length:Number.isFinite(q.halfLength)?q.halfLength:2.03});
 const sa=size(a),sb=size(b),radius=Math.hypot(sa.width,sa.length)+Math.hypot(sb.width,sb.length);
 if(dx*dx+dz*dz>radius*radius)return null;
 const dot=(u,w)=>u[0]*w[0]+u[1]*w[1];
 let best=null;
 for(const n of axis){
  const along=n[0]*dx+n[1]*dz;
  const ra=Math.abs(dot(n,av))*sa.width+Math.abs(dot(n,aw))*sa.length;
  const rb=Math.abs(dot(n,bv))*sb.width+Math.abs(dot(n,bw))*sb.length;
  const overlap=ra+rb-Math.abs(along);
  if(overlap<=.01)return null;
  if(!best||overlap<best.depth){const sign=along<0?-1:1;best={nx:n[0]*sign,nz:n[1]*sign,depth:overlap};}
 }
 return best;
}
export function settleGrid(vehicles) {
 let impact=null;
 for(let i=0;i<vehicles.length;i++) for(let j=i+1;j<vehicles.length;j++){
  const A=vehicles[i],B=vehicles[j];if(!A||!B)continue;
  const a=A.state,b=B.state;if(Math.abs(a.y-b.y)>.9)continue;
  const h=boxContact(a,b);if(!h)continue;
  const {nx,nz,depth}=h;
  const separating=((a.vx||0)-(b.vx||0))*nx+((a.vz||0)-(b.vz||0))*nz;
  const impulse=Math.max(0,Math.min(6.5,-.43*separating));
  A.trafficContact(nx,nz,depth*.32,impulse);
  B.trafficContact(-nx,-nz,depth*.32,impulse);
  if(i===0&&impulse>.55&&(!impact||impulse>impact.impulse))impact={impulse,side:-(nx*Math.cos(a.yaw)-nz*Math.sin(a.yaw))};
 }
 return impact;
}
// Reserve an arc ahead of every nearby moving car, including across the lap seam.
// A reset starts at rest. Never pick an unsafe fallback just to move the player.
export function freeRecovery(track,s,lo,hi,states,{horizon=.86,halfWidth=.85,halfLength=2.03}={}){
 const wrap=(v,l)=>((v%l)+l)%l;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const deltas=[0,-6,6,-12,12,-18,18,-26,26,-34,34,-44,44,-56,56];
 const length=track.length;
 const active=states.filter(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.z)&&Number.isFinite(q.yaw));
 const sweeps=active.map(q=>{
  // Equal standings on different roads need not imply overlapping cars.
  // Trace the occupied carriageway up to and through the actual merge.
  const route=track.project(q.x,q.z),base=roadAhead(track,route,0);
  const yawDiff=q.yaw-base.yaw;
  const vx=Number.isFinite(q.vx)?q.vx:Math.sin(q.yaw)*(Number(q.speed)||0);
  const vz=Number.isFinite(q.vz)?q.vz:Math.cos(q.yaw)*(Number(q.speed)||0);
  const along=vx*Math.sin(base.yaw)+vz*Math.cos(base.yaw);
  const lateralV=vx*Math.cos(base.yaw)-vz*Math.sin(base.yaw);
  return Array.from({length:Math.max(1,Math.ceil(horizon/.06))+1},(_,i)=>{
   if(!i)return q;
   const t=horizon*i/(Math.max(1,Math.ceil(horizon/.06)));
   const a=route.branchId?roadAhead(track,route,along*t):track.sample(wrap(route.s+along*t,length));
   const side=route.lateral+clamp(lateralV*t,-2.8,2.8);
   return {x:a.x+Math.cos(a.yaw)*side,z:a.z-Math.sin(a.yaw)*side,yaw:a.yaw+yawDiff,halfWidth:q.halfWidth,halfLength:q.halfLength};
  });
 });
 for(const ss of new Set(deltas.map(d=>clamp(s+d,lo,hi)))){
  const p={...track.sample(wrap(ss,length)),halfWidth,halfLength};
  if(!sweeps.some(segment=>segment.some(q=>boxContact(p,q))))return ss;
 }
 return null;
}

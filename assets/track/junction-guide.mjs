// Shared by the road signs, pre-race survey and HUD. Positive track lateral
// points left when looking forwards along +Z. Recompute the side at the merge
// because a side road can cross a ridge and rejoin on the opposite bank.
const labels={asphalt:'柏油',wornAsphalt:'旧柏油',chipSeal:'封层',gravel:'松砂石',packedGravel:'压实砂石'};
// Road-book instructions, not a promised time saving. The numerical gain
// below is the difference between the lengths of the two driveable paths.
const technique={
 'alpine-kept-road':'上坡保速',
 'alpine-melt-shelf':'砂石下坡',
 'painted-shelf':'砂石急弯',
 'bonded-scale':'连续反向弯'
};
const cache=new WeakMap();
const empty=Object.freeze([]);
export const routeInk={through:'#75e6c8',closed:'#ff8975'};
export const MAIN_JOIN_LEAD=72;
// Pull each numbered callout inwards, clear of the pin and the spur cap.
export function insetMarker([x,y],cx,cy,offset,roadPoints){
 const bearing=Math.atan2(cy-y,cx-x);
 // Keep the badge off the white main route and its checkpoint ticks.
 // The search runs once per static map, never during the frame loop.
 let best=null,clearance=-Infinity;
 for(const angle of [0,-.61,.61,-1.22,1.22,-1.57,1.57]){
  const u=x+offset*Math.cos(bearing+angle),v=y+offset*Math.sin(bearing+angle);
  let gap=offset*offset;
  for(const [a,b] of roadPoints)gap=Math.min(gap,(a-u)**2+(b-v)**2);
  if(gap>clearance){best=[u,v];clearance=gap;}
  if(gap>.65*offset*offset)break;
 }
 return best;
}
export function junctions(track){
 if(!track.branches?.length)return empty;
 if(cache.has(track))return cache.get(track);
 const entries=track.branches.map(road=>{
  const {id,name,start,end,length,surface,width,deadEnd=false}=road;
  function lateral(exit){
   const at=exit?end:start,delta=Math.min(28,length*.22);
   const p=track.sample(at),q=track.sample(at+(exit?-delta:delta));
   const r=road.sample(exit?length-delta:delta);
   return Math.sign((r.x-q.x)*Math.cos(p.yaw)-(r.z-q.z)*Math.sin(p.yaw))||road.side;
  }
  // A shallow fork can share the main lane for another 15–25 metres.
  // Hold the cue until the branch centre clears the main lane, using the
  // same two splines that determine the active road in the contact solver.
  let decision=0;
  for(;decision<length*.4;decision+=1){
   const p=road.sample(decision),q=track.sample(start+decision);
   const distance=Math.abs((p.x-q.x)*Math.cos(q.yaw)-(p.z-q.z)*Math.sin(q.yaw));
   if(distance>=track.width+2)break;
  }
  const saved=deadEnd?0:Math.round(end-start-length);
  const side=lateral(false),joinSide=deadEnd?null:lateral(true);
  const material=labels[surface]??'支路';
  const elevationChange=deadEnd?0:Math.round(road.sample(length).y-road.sample(0).y);
  return {road,id,name,start,end,length,deadEnd,saved,side,joinSide,decision,elevationChange,
   material,width,technique:technique[id],colour:deadEnd?routeInk.closed:routeInk.through,
   gain:deadEnd?'不通':saved>0?'短 '+saved+' m':saved<0?'多 '+(-saved)+' m':'等长'};
 }).sort((a,b)=>a.start-b.start);
 cache.set(track,entries);
 return entries;
}

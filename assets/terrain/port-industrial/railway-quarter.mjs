import {meridianRoadsideArt,railwayBuilding} from './works.mjs';
import {buildStationGardens} from './station-gardens.mjs';
import {cableBerth} from './cable-berth.mjs';
import {surveyPortBounds} from './renewal.mjs';

// Measured gaps in the feeder's inland circulation. The west pier ends at
// x=-266.5. Keep the survey landward, with a separate service road for lorries.
export const railwayInfill=Object.freeze([
 {id:'maltings',kind:'quarter-maltings',x:-230.30,z:65.92,yaw:0,range:570},
 {id:'elevator-dispatch',kind:'inner-market-hall',x:-195.68,z:54.88,yaw:-Math.PI/2},
 {id:'harbour-bond',kind:'inner-wool-bond',x:-244.7,z:212.6,yaw:Math.PI,range:633},
 {id:'harbour-machinery',kind:'inner-open-workshop',x:-206.50,z:264.60,yaw:Math.PI},
 {id:'flour-unloading',kind:'quarter-maltings',x:-221.18,z:316.6,yaw:Math.PI/2,range:611},
 {id:'brokerage-hall',kind:'quarter-arcade',x:-85.50,z:230.0,yaw:-Math.PI/2},
 {id:'rail-cooperative',kind:'inner-worker-street',x:-51.43,z:264.4,yaw:0},
 {id:'tram-shed',kind:'inner-ropeworks',x:16.90,z:360.2,yaw:Math.PI}
]);

export async function installRailwayQuarter(T,parent,track,ground,{wet=false,low=false,scan=true}={}){
 const art=meridianRoadsideArt(T,wet,{low,scan});
 const group=new T.Group();
 group.name='Meridian / Rail Gate to Produce Exchange';
 const garden=buildStationGardens(T,track,ground,{low,scan});
 const berth=cableBerth(T,art,track,ground,low)
  .catch(error=>{console.warn('Meridian cable berth unavailable',error);return [];});
 const bounds=new T.Box3();
 const parcels=await Promise.allSettled(railwayInfill.map(async site=>{
  const {x,z,yaw}=site;
  const block=await railwayBuilding(T,art,site,[x,ground(x,z),z],track,low);
  bounds.makeEmpty();
  for(const {object} of block.levels)for(const part of object.children)bounds.union(part.geometry.boundingBox);
  const {clearance,min,max}=surveyPortBounds(track,ground,bounds,x,z,yaw);
  if(!(clearance>track.width+4.5&&min>1&&max-min<1.07))
   throw Error('Invalid railway foundation '+site.id);
  block.position.y=max-.059;
  block.userData.railwayFooting={clearance,min,max};
  return block;
 }));
 for(const node of await berth)group.add(node);
 group.add(await garden);
 await art.ready;
 for(const parcel of parcels){
  if(parcel.status==='fulfilled')group.add(parcel.value);
  else console.warn('Meridian railway parcel unavailable',parcel.reason);
 }
 parent.add(group);
 return group;
}

import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {alderDrainageAt,alderHillsideRelief} from '../../../assets/terrain/alder-relief.mjs';
import {alderRidgeCrown} from '../../../assets/terrain/alder-ridge.mjs';
import {alderWindfallGeometry,alderWindfallSites} from '../../../assets/terrain/alder-windfall.mjs';

const channel=alderDrainageAt(390,580);
const fan=alderDrainageAt(391,650);
assert(channel.relief<-7&&channel.moist>.43,'the middle of the cut has a modeled channel and moist floor');
assert(fan.toe>.07&&fan.relief>3,'the lower alluvial apron has raised ground beyond the incision');
assert(alderHillsideRelief(521,212)>6,'the northern vista has a separate outwash shoulder');
assert.equal(alderHillsideRelief(0,0),0,'the central settlement keeps its original ground');

const open=alderRidgeCrown(T,0,false,false,0);
const broken=alderRidgeCrown(T,0,false,false,1);
const distant=alderRidgeCrown(T,0,true,true,0);
const mature=alderRidgeCrown(T,0,true,false,0);
function verticesAbove(mesh,filter) {
 const p=mesh.attributes.position,uv=mesh.attributes.uv;
 let size=0;
 for(let i=0;i<p.count;i++)if(filter(p.getY(i),uv.getY(i)))size++;
 return size;
}
assert(verticesAbove(broken,(y,v)=>y>.87&&v>=0)<verticesAbove(open,(y,v)=>y>.87&&v>=0)*.15,
 'a broken leader has actual missing upper bough geometry');
assert(verticesAbove(broken,(y,v)=>y>.9&&v===-1)>5,'a damaged crown includes opaque splinter geometry above the last needles');
assert(verticesAbove(distant,(y,v)=>y>.25&&v< -1.2)>30,'reduced needle masses have solid silhouette geometry');
assert(distant.index.count<mature.index.count*.54,'the distant viewport still uses a smaller mesh');

for(const layout of ['classic','grand']){
 const track=createTrack(T,null,{circuitId:'forest',layout,quickArt:true});
 const land=createTerrain(T,new T.Scene(),track,{quickArt:true});
 await land.scansReady;
 const site=alderWindfallSites(track,land.renderedGroundY,null,[]).find(o=>o.s===(layout==='classic'?662:1961));
 assert(site,'visible road sector has weathered windthrow');
 const detailed=alderWindfallGeometry(T,site,land.renderedGroundY);
 const low=alderWindfallGeometry(T,site,land.renderedGroundY,true);
 assert(low.index.count<detailed.index.count*.44,'low quality simplifies the modeled roots and branches');
 const p=detailed.attributes.position;
 let above=0,embedded=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  assert(Math.abs(track.project(x,z).lateral)>track.width+1.7,'the exposed root and resting bole clear the roadward shoulder');
  const lift=y-land.renderedGroundY(x,z);
  if(lift>.96)above++;
  if(lift<0)embedded++;
 }
 assert(above>30&&embedded>15,'the overturned plate is sculpted above ground and anchors below the litter');
 for(let s=0;s<track.length;s+=7.5){
  const {x,yaw,z}=track.sample(s),c=Math.cos(yaw),d=Math.sin(yaw);
  for(const lateral of [-5.95,0,5.95]){
   const floor=land.renderedGroundY(x+c*lateral,z-d*lateral);
   assert(floor<track.surfaceY(s,lateral)+.008,'drainage geometry stays outside the asphalt ribbon');
  }
 }
}
console.log('PASS Alder eroded channels, outwash fans, broken crown geometry, distance budget and road clearance.');

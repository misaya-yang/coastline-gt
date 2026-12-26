import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
const {start,end}=track.practiceSections.find(section=>section.id==='ridge');
const paint=scene.getObjectByName('Reflective gypsum-white paint and dotted grit').geometry;
const {uv,paintEdge}=paint.attributes;

// Paint UVs follow metres along the route. Inspect the submitted triangles,
// since a continuous range in the course data alone does not paint a stripe.
const stripes=[[],[]];
for(let i=0;i<paint.index.count;i+=3){
 const ids=[paint.index.getX(i),paint.index.getX(i+1),paint.index.getX(i+2)];
 const lateral=uv.getX(ids[0])/1.5;
 if(Math.abs(lateral)<3.48||Math.abs(lateral)>3.60)continue;
 const along=ids.map(id=>uv.getY(id)/1.5);
 stripes[Number(lateral>0)].push({start:Math.min(...along),end:Math.max(...along),width:paintEdge.getY(ids[0])});
}
const at=(side,s)=>side.find(strip=>strip.start<=s+.0004&&strip.end>=s-.0004);
for(const side of stripes){
 assert(side.length>250,'the 3.54 m lane alignment runs through the full freight and bridge route');
 for(let s=start-12;s<start+1;s+=.25){
  assert(Math.abs((at(side,s)?.width??0)-.11)<.0001,
   `The final approach joins the repaint at full width at ${s} m`);
 }
 assert(at(side,start-40),'the earlier dash extends before the approach becomes continuous');
 assert(at(side,end+10),'the first departure stripe continues past the old short dash');
 assert(!at(side,4148)&&!at(side,4546)&&!at(side,4609),'the forestry-road dash phase survives outside the join');
}
console.log('Alder through-truss markings: the dashed edges join both ends of the existing continuous paint.');

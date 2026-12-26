// Export the exact centre, grade and pavement width of every lane, including
// the widened turning apron. The game remains the sole source of chainage.
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';

const track=createTrack(T,null,{circuitId:'yunling'});
const lines=[track,...track.branches].map(edge=>{
 const n=Math.ceil(edge.length/.75);
 return Array.from({length:n+1},(_,i)=>{
  const d=edge.length*i/n,p=edge.sample(d);
  return [p.x,p.z,p.y,edge.halfWidthAt?.(d)??track.width];
 });
});
console.log(JSON.stringify(lines));

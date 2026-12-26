// Export all lanes, including widened alternatives, before cutting the grade.
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
const route=createTrack(T,null,{circuitId:'akina',layout:'grand'});
if(route.layout!=='grand'||route.branches?.length!==2)throw Error('Expected the Haruna traverse and two access roads');
const lines=[route,...route.branches].map(edge=>{
 const n=Math.ceil(edge.length/.75);
 return Array.from({length:n+1},(_,i)=>{
  const s=edge.length*i/n,p=edge.sample(s);
  return [p.x,p.z,p.y,edge.halfWidthAt?.(s)??route.width];
 });
});
console.log(JSON.stringify(lines));

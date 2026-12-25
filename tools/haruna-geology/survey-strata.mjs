// Sample the actual Haruna terrain triangles for the Blender build.
// Usage: node tools/haruna-geology/survey-strata.mjs /tmp/haruna-strata.json
import { readFileSync,writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import { createTrack } from '../../src/world/track.mjs';
import { createTerrain } from '../../src/world/terrain.mjs';
import { decodeHarunaElevation } from '../../assets/terrain/haruna-geology/elevation.mjs';
import { harunaStrataBeds } from '../../assets/terrain/haruna-geology/strata-plan.mjs';
import { watershedChannels,watershedExtent } from '../../assets/terrain/haruna-geology/watershed-plan.mjs';

const output=process.argv[2];
if (!output) throw new Error('Give the destination for the Blender survey JSON.');
const data=gunzipSync(readFileSync(new URL('../../assets/terrain/haruna-geology/haruna-elevation.bin.gz',import.meta.url)));
const field=decodeHarunaElevation(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
const terrain=createTerrain(T,scene,track);
terrain.groundY.setSurvey(field);
const surface=terrain.renderedGroundY;
const stations=[];
for(let s=0;s<track.length;s+=2.5) {
 const {x,y,z}=track.sample(s);
 stations.push([x,z,y,s]);
}
function probe(x,z) {
 let d2=Infinity,shoulder=0,chainage=0;
 for (const [px,pz,y,s] of stations) {
  const sq=(x-px)**2+(z-pz)**2;
  if(sq<d2){d2=sq;shoulder=y;chainage=s;}
 }
 return [surface(x,z),Math.sqrt(d2),shoulder,chainage];
}
const packs=harunaStrataBeds.map(([name,beds])=>{
 const left=Math.floor(Math.min(...beds.map(([x,, ,w])=>x-w-15)));
 const right=Math.ceil(Math.max(...beds.map(([x,, ,w])=>x+w+15)));
 const front=Math.floor(Math.min(...beds.map(([,z,,w])=>z-w-15)));
 const back=Math.ceil(Math.max(...beds.map(([,z,,w])=>z+w+15)));
 const step=1.2, cols=Math.ceil((right-left)/step)+1,rows=Math.ceil((back-front)/step)+1;
 const samples=Array.from({length:rows*cols},(_,i)=>{
  const x=left+step*(i%cols),z=front+step*Math.floor(i/cols);
  const y=probe(x,z);
  return y.map(v=>+v.toFixed(3));
 });
 console.log(name,beds.map(([x,z])=>probe(x,z).map(v=>v.toFixed(1)).join('/')).join(' '));
 return {name,left,front,step,cols,rows,beds,samples};
});
const {left,right,front,back}=watershedExtent;
const step=1,cols=Math.ceil((right-left)/step)+1,rows=Math.ceil((back-front)/step)+1;
const samples=Array.from({length:rows*cols},(_,i)=>probe(left+step*(i%cols),front+step*Math.floor(i/cols))
 .map(value=>+value.toFixed(3)));
const watershed={name:'Haruna / shared watershed',left,right,front,back,step,cols,rows,
 channels:watershedChannels,samples};
writeFileSync(output,JSON.stringify({roadWidth:track.width,packs,watershed}));

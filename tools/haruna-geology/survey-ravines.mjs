// Record the foothill grid and the closest true road leg for the Blender cut.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {registerHooks} from 'node:module';
import {gorgeChannels} from '../../assets/terrain/haruna-geology/gorge-plan.mjs';
import {westChannels,stoneWeirs} from '../../assets/terrain/haruna-geology/forest-ravine-plan.mjs';
import {eastChannels,eastRibs} from '../../assets/terrain/haruna-geology/east-basin-plan.mjs';
import {hairpinChannels,hairpinRibs} from '../../assets/terrain/haruna-geology/upper-hairpin-plan.mjs';
import {pineValleyRuns,pineValleyRibs} from '../../assets/terrain/haruna-geology/pine-valley-plan.mjs';

const [destination,reach]=process.argv.slice(2);
const shapedFiles={upper:'upper-ravine-field.mjs',gorge:'gorge-field.mjs',west:'west-ravine-field.mjs',east:'east-basin-field.mjs',hairpin:'upper-hairpin-field.mjs',pines:'pine-valley-field.mjs'};
if(!destination||reach&&!shapedFiles[reach])throw Error('Give the terrain JSON path and an optional upper, gorge, east, west, hairpin or pines reach.');
// Sample the underlying survey before applying the sculpt, including on rebuild.
registerHooks({
 resolve(specifier,context,next){
  // The bench between successive legs is the last sculpt. Earlier
  // passes must remain reproducible after that sculpt is installed.
  if(reach&&context.parentURL?.endsWith('/haruna-geology/ravines.mjs')&&
      (specifier==='./'+shapedFiles[reach]||specifier==='./'+shapedFiles.pines)){
   const message="export const ravineGrid={left:0,front:0,step:1,nx:2,nz:2}; export const ravineData='\\x83';";
   return {url:'data:text/javascript,'+encodeURIComponent(message),shortCircuit:true};
  }
  return next(specifier,context);
 },
 load(url,context,next){
  if(!reach&&url.endsWith('/haruna-geology/ravines.mjs')){
   return {format:'module',source:'export const harunaRavineRelief=()=>0;',shortCircuit:true};
  }
  return next(url,context);
 },
});
const {createTerrain}=await import('../../src/world/terrain.mjs');
const {decodeHarunaElevation}=await import('../../assets/terrain/haruna-geology/elevation.mjs');
const data=gunzipSync(readFileSync(new URL('../../assets/terrain/haruna-geology/haruna-elevation.bin.gz',import.meta.url)));
const survey=decodeHarunaElevation(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
const world=createTerrain(T,scene,track);
world.groundY.setSurvey(survey);
// Four metre controls keep the oblique headwalls in place on both terrain tiers.
const grids={upper:[-315,-14,3,195,157],gorge:[-280,-460,3,254,197],west:[-465,190,3,279,117],east:[193,-156,3,117,211],hairpin:[-309,-38,2.5,143,83],pines:[-161,12,2.5,157,86]};
const [left,front,step,nx,nz]=grids[reach]||[-272,-432,4,197,139];
const protectedRoad=[];
if(reach)for(let s=0;s<track.length;s+=2){
 const within={upper:s<1660,gorge:s>=1540&&s<2820,west:s>=3345,east:s>=2760&&s<3420,hairpin:s>=1220&&s<1546,pines:s>=877&&s<1257};
 if(within[reach])continue;
 const {x,z}=track.sample(s);
 protectedRoad.push([x,z]);
}
const samples=[];
for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
 const x=left+i*step,z=front+j*step;
 const {s,lateral,y}=track.project(x,z);
 const row=[world.renderedGroundY(x,z),s,lateral,y];
 if(protectedRoad.length){
  let distance2=Infinity;
  for(const [px,pz] of protectedRoad)distance2=Math.min(distance2,(x-px)**2+(z-pz)**2);
  row.push(Math.sqrt(distance2));
 }
 samples.push(row.map(v=>+v.toFixed(3)));
}
const grid={left,front,step,nx,nz,samples};
if(reach)grid.reach=reach;
if(reach==='gorge')grid.gorgeChannels=gorgeChannels;
if(reach==='west')Object.assign(grid,{westChannels,stoneWeirs});
if(reach==='east')Object.assign(grid,{eastChannels,eastRibs});
if(reach==='hairpin')Object.assign(grid,{hairpinChannels,eastRibs:hairpinRibs});
if(reach==='pines')Object.assign(grid,{pineValleyRuns,eastRibs:pineValleyRibs});
writeFileSync(destination,JSON.stringify(grid));

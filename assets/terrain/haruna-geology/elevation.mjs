import {decodeSurvey95} from '../survey-relief.mjs';
import {gradeHarunaCut} from './grade.mjs';
import {harunaRavineRelief} from './ravines.mjs';

export function decodeHarunaElevation(buffer){
 const sample=decodeSurvey95(buffer);
 sample.haruna=true;
 sample.nearCut=(x,z,d,width,road,height,hollow,protectedWidth)=>{
  const cut=gradeHarunaCut(x,z,d,width,road,height,hollow,protectedWidth);
  const blend=Math.max(0,Math.min(1,(d-59)/95));
  // Preserve the local landform as the base mesh is replaced by the DEM.
  // The source elevations remain the same underneath this authored incision.
  return cut+blend*blend*(3-2*blend)*harunaRavineRelief(x,z,d);
 };
 return sample;
}

export async function loadHarunaElevation(){
 const tiles=new URL('./haruna-elevation.bin.gz',import.meta.url);
 const response=await fetch(tiles,{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Haruna elevation HTTP '+response.status);
 let buffer=await response.arrayBuffer();
 const header=new Uint8Array(buffer,0,2);
 if(header[0]===31&&header[1]===139){
  buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 return decodeHarunaElevation(buffer);
}

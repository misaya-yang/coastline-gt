// Offline only. Trace a continuous direction of fall through the measured
// hillside. Split runoff across the two downslope cells of the exit edge.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {buildField} from '../../src/world/mesa/field.mjs';
import {decodeSurvey} from '../../assets/terrain/mesa-survey/survey.mjs';

const [left,start,width,height]=process.argv.slice(2,6).map(Number);
const total=width*height;
function collect(){
 const track=createTrack(T,new T.Scene(),{quickArt:true,circuitId:'desert'});
 const raw=gunzipSync(readFileSync(new URL('../../assets/terrain/mesa-survey/fruita-dem.bin.gz',import.meta.url)));
 const survey=decodeSurvey(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 const field=buildField(T,track,survey,new T.Vector3(.707,.48,.707).normalize(),[]);
 const output=new Float32Array(3*total);
 for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++){
  const x=left+i,z=start+j;
  output[k++]=survey(x,z);
  output[k++]=field.ground(x,z);
  output[k++]=field.near(x,z)?.d??122;
 }
 return output;
}
function trace(){
 const input=readFileSync(0);
 if(input.length!==total*4)throw Error('Incorrect slope grid size');
 const h=new Float32Array(input.buffer,input.byteOffset,total);
 const area=new Float32Array(total).fill(1),order=new Uint32Array(total);
 for(let i=0;i<total;i++)order[i]=i;
 order.sort((a,b)=>h[b]-h[a]);
 for(const i of order){
  if(i<width||i>=total-width||i%width===0||i%width===width-1)continue;
  const x=h[i-1]-h[i+1],z=h[i-width]-h[i+width];
  const u=Math.sign(x),v=Math.sign(z)*width,w=Math.max(Math.abs(x),Math.abs(z));
  if(w<.02)continue;
  const along=i+(Math.abs(x)>Math.abs(z)?u:v),across=i+u+v;
  const a=h[along]<h[i],b=h[across]<h[i];
  if(!a&&!b)continue;
  const t=!a?1:!b?0:Math.min(Math.abs(x),Math.abs(z))/w;
  area[along]+=area[i]*(1-t);
  area[across]+=area[i]*t;
 }
 return area;
}
process.stdout.write(Buffer.from((process.argv[6]==='trace'?trace():collect()).buffer));

// Sample the actual road grade for the two walls. Run only during the
// offline EPT bake. This keeps the section returns buried in the 3DEP mesh
// where the driving course cuts across the foot of a natural cliff.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {decodeSurvey} from '../../assets/terrain/mesa-survey/survey.mjs';
import {buildField} from '../../src/world/mesa/field.mjs';

const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
const raw=gunzipSync(readFileSync(new URL('../../assets/terrain/mesa-survey/fruita-dem.bin.gz',import.meta.url)));
const survey=decodeSurvey(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const data=buildField(T,track,survey,new T.Vector3(.707,.48,.707).normalize(),[]);
const left=process.argv[2]==='left';
const [u0,u1,a,b]=left?[32,650,-184,149]:[-782,14,513,1139];
const output=new Float32Array((b-a+1)*(u1-u0+1)*2);
let k=0;
for(let u=u0;u<=u1;u++){
 for(let d=a;d<=b;d++){
  const x=left?d:u,z=left?u:d;
  output[k++]=data.ground(x,z);
  output[k++]=data.near(x,z)?.d??122;
 }
}
process.stdout.write(Buffer.from(output.buffer));

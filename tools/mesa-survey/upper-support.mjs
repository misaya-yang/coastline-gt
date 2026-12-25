import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {buildField} from '../../src/world/mesa/field.mjs';
import {decodeSurvey} from '../../assets/terrain/mesa-survey/survey.mjs';

const track=createTrack(T,new T.Scene(),{quickArt:true,circuitId:'desert'});
const raw=gunzipSync(readFileSync(new URL('../../assets/terrain/mesa-survey/fruita-dem.bin.gz',import.meta.url)));
const survey=decodeSurvey(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const field=buildField(T,track,survey,new T.Vector3(.707,.48,.707).normalize(),[]);
const left=20,start=126,width=430,height=222;
const fieldData=new Float32Array(4+3*width*height);
fieldData.set([left,start,width,height]);
for(let j=0,k=4;j<height;j++)for(let i=0;i<width;i++){
 const x=left+i,z=start+j;
 fieldData[k++]=field.ground(x,z);
 fieldData[k++]=field.near(x,z)?.d??122;
 fieldData[k++]=survey(x,z);
}
process.stdout.write(Buffer.from(fieldData.buffer));

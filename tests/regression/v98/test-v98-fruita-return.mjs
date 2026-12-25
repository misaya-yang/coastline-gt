import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildField} from '../../../src/world/mesa/field.mjs';
import {mesaRunoff} from '../../../src/world/mesa/drainage.mjs';
import {decodeSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';

const source=gunzipSync(readFileSync(new URL('../../../assets/terrain/mesa-survey/fruita-dem.bin.gz',import.meta.url)));
const survey=decodeSurvey(source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength));
assert(survey.returnCorrection(41,-655)>5.9,'observed bare-earth rib');
assert(survey.returnCorrection(-4,-655)<-4,'observed bare-earth recess');
assert.equal(survey.returnCorrection(-43,430),0,'southern points have no bearing on the existing canyon lip');

const x=[0,2,5,9,11],z=[0,3,7];
const bowl=Float32Array.from(z.flatMap(v=>x.map(u=>(v-3)**2+(u-5)**2)));
const {area}=mesaRunoff(x.length,z.length,1,bowl,{x,z});
assert(Math.abs(area[7]-136.5)<.001,'irregular cells contribute their actual area into the depression');

const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
const field=buildField(T,track,survey,new T.Vector3(.707,.48,.707).normalize(),[]);
const {ground}=field;
assert(ground(83.95,-277)<24,'the narrow pinnacle in the 1790 m sight line loses its unsupported peak');
assert(ground(-59,-411)+3<Math.min(ground(-48,-410),ground(-71,-410)),'both flanks of the 2050 m gully rise above its drainage');
assert(ground(-514,-220)+2<Math.min(ground(-500,-220),ground(-532,-220)),'the lower wash remains open beneath the finishing ridge');
console.log('Fruita return LiDAR relief, contribution area, and incised slopes verified');

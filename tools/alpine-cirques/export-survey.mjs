/** Export the selected terrain and road envelope for the Blender pass. */
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {alpineCuts,alpineHeadwall,decodeAlpineSurvey} from '../../assets/terrain/alpine-survey.mjs';
import {decodeGalibierGrade} from '../../assets/terrain/alpine-schist/loader.mjs';

const [output,layout='grand']=process.argv.slice(2);
if(!output||!['grand','classic'].includes(layout)) throw new Error('Usage: node tools/alpine-cirques/export-survey.mjs survey.bin [grand|classic]');
const terrainFile=file=>Uint8Array.from(gunzipSync(readFileSync(new URL(`../../assets/terrain/${file}`,import.meta.url)))).buffer;
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'alpine',layout});
const ground=createTerrain(T,scene,track).groundY;
const survey=decodeAlpineSurvey(terrainFile('alpine-galibier.elev.gz'));
const grade=decodeGalibierGrade(terrainFile('alpine-schist/galibier-grading-full.bin.gz'));
// ACR6 stores relief relative to the inner 22 km survey. The outer ring
// is already applied to each tile's rendered foundation at load time.
ground.setAlpineSurvey(survey,(...args)=>alpineCuts(...args,false),alpineHeadwall,grade.elevation);
const step=4,low=layout==='grand'?-1312:-640,side=layout==='grand'?737:321;
const buffer=Buffer.alloc(12+side*side*12);
buffer.write(layout==='grand'?'ACS1':'ACC1');
buffer.writeInt16LE(low,4);buffer.writeUInt16LE(side,6);buffer.writeFloatLE(step,8);
for(let row=0;row<side;row++)for(let col=0;col<side;col++){
  const x=low+step*col,z=low+step*row,road=track.project(x,z);
  const at=12+12*(row*side+col);
  buffer.writeFloatLE(ground.rendered(x,z),at);
  buffer.writeFloatLE(road.s,at+4);
  buffer.writeFloatLE(-Math.sign(road.lateral)*Math.hypot(road.x-x,road.z-z),at+8);
}
writeFileSync(output,buffer);

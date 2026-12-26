import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {decodeBasinField} from '../../assets/terrain/desert-survey/mid-basin/index.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../assets/terrain/desert-survey/index.mjs';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
const root=new URL('../../assets/terrain/desert-survey/',import.meta.url);
function raw(id){
 const bytes=gunzipSync(readFileSync(new URL(id+'.bin.gz',root)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const trackScene=new T.Scene(),track=createTrack(T,trackScene,{circuitId:'desert',layout:'grand',quickArt:true});
const terrain=createTerrain(T,trackScene,track,{low:false});
await terrain.scansReady;
const fields=['mid-basin/fan-field','mine-basin/copper-cut','early-basin/juniper-valley','water-tower/relief'].map(f=>decodeBasinField(raw(f)));
const basin={shoulder:fields[0].shoulder,sculpt(x,z,y,d){for(const field of fields)y=field.sculpt(x,z,y,d);return y;},tint(){}};
terrain.groundY.setRedCanyon(decodeRedCanyon(raw('red-canyon-height')),surveyedRedCanyonHeight,weatherBeds,basin);
let rows=[];
for(const [start,end] of [[40,390],[1640,2020],[6880,7260]])for(let s=start;s<=end;s+=2){
 const {x,y,z,yaw}=track.sample(s),normalX=Math.cos(yaw),normalZ=-Math.sin(yaw),top=[];
 for(let d=-96;d<=96;d+=2){
   top.push(Math.round(100*(terrain.renderedGroundY(x+normalX*d,z+normalZ*d)-y)));
 }
 rows.push([s,Math.round(100*y),top]);
}
process.stdout.write(JSON.stringify(rows));

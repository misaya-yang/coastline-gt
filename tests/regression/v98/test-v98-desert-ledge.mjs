import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {desertLedgeSeat} from '../../../assets/terrain/region-detail-v9.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';

function asset(name){
 const file=readFileSync(new URL('../../../assets/terrain/'+name,import.meta.url));
 const bytes=name.endsWith('.gz')?gunzipSync(file):file;
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const rock=decodeCoastalGeometry(T,asset('coastal-shelf-lo.geo'));
const survey=decodeRedCanyon(asset('desert-survey/red-canyon-height.bin.gz'));
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
const terrain=createTerrain(T,scene,track,{low:false});
await terrain.scansReady;
const field=decodeBasinField(asset('desert-survey/early-basin/juniper-valley.bin.gz'));
terrain.groundY.setRedCanyon(survey,surveyedRedCanyonHeight,weatherBeds,field);
const ground=terrain.renderedGroundY;

// Original transform of Red Mesa shelf 3, instance 2. From 1745 m the
// right-hand component floats above station 1776.67 despite a buried pivot.
const original=new T.Matrix4().fromArray([
 -.59483689,-.17641738,-.85317266,0, .05276945,1.31945777,-.30962607,0,
 .95632315,-.18569748,-.6283558,0, -49.60935211,76.66675568,646.54693604,1
]);
const p=rock.attributes.position,indices=rock.index.array;
const pieces=[];
const adjacent=Array.from({length:p.count},()=>new Set());
const seams=new Map();
for(let i=0;i<p.count;i++){
 const key=[p.getX(i),p.getY(i),p.getZ(i)].join(',');
 const first=seams.get(key);
 if(first===undefined)seams.set(key,i);
 else {adjacent[first].add(i);adjacent[i].add(first);}
}
for(let i=0;i<indices.length;i+=3){
 const vertices=indices.slice(i,i+3);
 for(const a of vertices)for(const b of vertices)adjacent[a].add(b);
}
const visited=new Set();
for(const start of indices){
 if(visited.has(start))continue;
 const piece=new Set([start]);
 for(const v of piece){
  visited.add(v);
  for(const n of adjacent[v])piece.add(n);
 }
 pieces.push([...piece]);
}
const clearance=(matrix,i)=>{
 const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(matrix);
 return v.y-ground(v.x,v.z);
};
const minimum=(m,part)=>Math.min(...Array.from(part,i=>clearance(m,i)));
const shard=pieces.find(c=>c.length===6&&Math.abs(minimum(original,c)-.96034)<.003);
assert(shard,'the original six-vertex island is present');
assert(minimum(original,indices)<-1&&minimum(original,shard)>.9,'reproduce the disconnected airborne shard');
const fitted=original.clone();
desertLedgeSeat(T,rock,ground)(fitted);
assert(pieces.every(c=>minimum(fitted,c)<0),'every rock island must touch its own visible surface');
assert(Math.max(...shard.map(i=>clearance(fitted,i)))>.60,'the repaired fragment stays exposed');
for(let i=0;i<16;i++)if(i!==13)assert.equal(fitted.elements[i],original.elements[i]);
console.log('Red Mesa 1745 m ledge retains the original shape and seats each independent fragment.');

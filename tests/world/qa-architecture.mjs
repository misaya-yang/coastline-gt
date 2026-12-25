import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import assert from 'node:assert/strict';
const sc=new T.Scene();const track=createTrack(T), env=createTerrain(T,sc,track);
let stats={}; env.group.traverse(x=>{if(x.isInstancedMesh)stats[x.name]=(stats[x.name]??0)+x.count;});
for(const n of ['Lime plaster wall panels','Terracotta barrel tile seams','Recessed window glass','Pencilled steel balcony ironwork','Slatted painted shutters and cypress doors'])assert.ok(stats[n]>20,n);
let nt=0;env.group.traverse(x=>{if(x.isMesh){const points=x.geometry.attributes.position;assert.ok(points.array.every(Number.isFinite),x.name);if(x.isInstancedMesh){assert.ok(x.instanceMatrix.array.every(Number.isFinite),x.name);nt+=x.count;}}});
console.log('Geometry and placement valid',Object.fromEntries(Object.entries(stats).filter(([k])=>/plaster|tile|balcony|window|shutter/.test(k))),nt);

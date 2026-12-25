// Offline validation: not imported by the app. `node tests/world/test-coastal-assets.mjs`
import fs from 'node:fs/promises';import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';import {decodeCoastalGeometry} from '../../assets/terrain/coastal-scans.mjs';
for(const [name,tris] of [['coastal-shelf-hi',1700],['coastal-shelf-lo',159],['grass-tall',310],['grass-small',40],['grass-spire',340]]){
 const b=await fs.readFile(new URL('../../assets/terrain/'+name+'.geo',import.meta.url));const g=decodeCoastalGeometry(T,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 assert.equal(g.index.count,tris*3);assert.ok(Array.from(g.index.array).every(i=>i<g.attributes.position.count));assert.ok([g.boundingSphere.radius,g.boundingBox.min.y,g.boundingBox.max.y].every(Number.isFinite));assert.ok(g.attributes.uv.normalized&&g.attributes.normal.normalized);}
console.log('Validated five native derivatives: exact triangles, all indices, normal/UV encodings and bounds.');

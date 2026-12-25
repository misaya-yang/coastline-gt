import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {buildLigurianParapets,stoneMaterial} from '../../../assets/track/ginestre-masonry.mjs';

const seen=[];
const library={...T,TextureLoader:class{load(url,onLoad){seen.push(new URL(url).pathname.split('/').pop());onLoad(new T.Texture());}}};
globalThis.Image=class{};
globalThis.document={createElementNS(){}};
globalThis.location={protocol:'http:'};

const group=new T.Group();
buildLigurianParapets(library,group,s=>({x:0,y:0,z:s,yaw:0}),[[0,18,-8.89,-.76,.67,.48]]);
const face=group.getObjectByName('Clifftop parapet / dry-stacked Ligurian limestone joints');
const cap=group.getObjectByName('Rounded rain-stained coping stones');
const fill=group.getObjectByName('Recessed lime mortar behind cut stonework');
const terrace=stoneMaterial(library);
await new Promise(setImmediate);
assert.deepEqual(seen,['bedrock-albedo.webp','bedrock-normal.webp']);
assert.equal(face.material,cap.material);
assert.equal(face.material.map,terrace.map);
assert.equal(face.material.normalMap,terrace.normalMap);
assert.equal(face.material.map.colorSpace,T.SRGBColorSpace);
assert.equal(face.material.normalMap.colorSpace,T.NoColorSpace);

const cells=face.geometry.userData.rubbleCells;
assert(cells.length>250&&new Set(cells.map(c=>c.vertices)).size>=5);
assert(cells.some(c=>c.height<.15)&&cells.some(c=>c.height>.43));
assert(fill.geometry.boundingSphere.radius>8);
for(const mesh of [face,cap,fill])assert(mesh.geometry.index.count>100);
console.log('PASS Ligurian masonry face relief, original solid backing, and one shared photographic colour/normal pair.');

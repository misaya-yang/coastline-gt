import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {decodeOutcrop,loadOutcrops,outcropCatalog} from '../../assets/terrain/mesa-outcrops/loader.mjs';

const path=new URL('../../assets/terrain/mesa-outcrops/',import.meta.url);
const json=JSON.parse(await readFile(new URL('sources.json',path),'utf8'));
assert.equal(json.license,'CC0-1.0');
let bytes=0,parts=0;
for(const a of json.assets){
 const catalog=outcropCatalog.find(o=>a.id===o.id);
 assert.deepEqual(catalog.parts,a.parts);
 for(const f of [...a.outputs,...(a.lowOutputs??[])]){
  const data=await readFile(new URL(f.file,path));
  assert.equal(data.length,f.bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'),f.sha256);
  bytes+=data.length;
 }
 for(const item of a.parts){
  parts++;
  for(const [ref,faces] of [[item.near,item.triangles],[item.far,item.farTriangles]]){
   const data=gunzipSync(await readFile(new URL(ref,path)));
   const b=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
   const g=decodeOutcrop(T,b);
   assert.equal(g.index.count/3,faces);
   assert(g.boundingBox.min.y===0);
   const size=g.boundingBox.getSize(new T.Vector3());
   assert(Math.abs(Math.max(size.x,size.z)-1)<.00011);
   assert(g.attributes.normal.normalized&&g.attributes.uv.normalized);
   assert(g.attributes.uv.count===g.attributes.position.count&&g.attributes.normal.count===g.attributes.position.count);
  }
  assert(item.triangles>item.farTriangles&&item.triangles<=item.sourceTriangles);
 }
}

const fetch0=globalThis.fetch,requests=[],textures=[];
globalThis.fetch=async url=>{
 requests.push(url.pathname);
 return new Response(await readFile(url));
};
const mock={...T,TextureLoader:class{
 async loadAsync(uri){
  assert((await readFile(new URL(uri))).toString('ascii',8,12)==='WEBP');
  textures.push(uri);
  return new T.Texture();
 }
}};
try {
 const [cliff]=await loadOutcrops(mock,{ids:['cliff-02'],far:false});
 assert.equal(requests.length,1);
 assert.equal(cliff.farGeometry,null);
 assert.equal(cliff.geometry.index.count/3,cliff.triangles);
 assert.equal(cliff.material.map.colorSpace,T.SRGBColorSpace);
 assert.equal(cliff.material.normalMap.colorSpace,T.NoColorSpace);
 assert.equal(cliff.material.map.flipY,false);
 assert.equal(cliff.material.roughnessMap,cliff.material.aoMap);
 const [full]=await loadOutcrops(mock,{ids:['cliff-02']});
 assert.equal(requests.length,2);
 assert.equal(full.material,cliff.material);
 assert.equal(full.farGeometry.index.count/3,full.farTriangles);
 const rocks=await loadOutcrops(mock,{ids:['rocks-01']});
 assert.equal(rocks.length,4);
 assert(rocks.every(x=>x.material===rocks[0].material));
 const requestsBeforeLow=requests.length,texturesBeforeLow=textures.length;
 const [low]=await loadOutcrops(mock,{ids:['cliff-01'],low:true});
 assert.equal(low.geometry,low.farGeometry);
 assert.equal(low.geometry.index.count/3,low.farTriangles);
 assert.deepEqual(requests.slice(requestsBeforeLow).map(uri=>uri.split('/').pop()),['cliff-01-far.geo.gz']);
 assert.equal(textures.slice(texturesBeforeLow).length,3);
 assert(textures.slice(texturesBeforeLow).every(uri=>uri.endsWith('-low.webp')));
}finally{
 globalThis.fetch=fetch0;
}
console.log(`Verified ${parts} real scan parts at two distance tiers, ${bytes} material and geometry bytes.`);

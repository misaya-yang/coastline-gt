import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadTerrainKtx,readNativeAstc} from '../../../assets/terrain/compressed/native.mjs';

const base=new URL('../../../assets/terrain/compressed/',import.meta.url);
const cases=[
 ['alpine-headwall',false,'rd',1216,1216,882096],
 ['ginestre-upland-crowns',true,'ru',1024,512,314992],
];
const headers={COMPRESSED_RGBA_ASTC_6x6_KHR:0x93b4,COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:0x93d4};
const savedFetch=globalThis.fetch;
const loaded=[];
globalThis.fetch=async(url)=>{loaded.push(url);return new Response(await readFile(url));};
try{
 assert.equal(await loadTerrainKtx(T,'alpine-headwall.webp',false,false,{getExtension:()=>null}),null);
 assert.equal(loaded.length,0,'unsupported contexts do not request compressed assets');
 for(const [name,color,orientation,width,height,bytes] of cases){
  const file=await readFile(new URL(`${name}.ktx2${color?'.gz':''}`,base));
  const decoded=color?gunzipSync(file):file;
  const copy=Uint8Array.from(decoded).buffer;
  const map=readNativeAstc(copy,{color,orientation});
  assert.equal(map.width,width);assert.equal(map.height,height);
  assert.equal(map.used,bytes);
  assert(map.mipmaps.every(({data,width:w,height:h})=>data.byteLength===16*Math.ceil(w/6)*Math.ceil(h/6)));
  assert.deepEqual([map.mipmaps.at(-1).width,map.mipmaps.at(-1).height],[1,1]);
  assert.throws(()=>readNativeAstc(copy,{color:!color,orientation}),/layout/);
  assert.throws(()=>readNativeAstc(copy,{color,orientation:orientation==='rd'?'ru':'rd'}),/orientation/);
  const damaged=copy.slice(0);
  new DataView(damaged).setBigUint64(80,1n,true);
  assert.throws(()=>readNativeAstc(damaged,{color,orientation}),/mip/);
  const tex=await loadTerrainKtx(T,name+'.webp',color,false,{getExtension:()=>headers});
  assert(tex.isCompressedTexture&&!tex.generateMipmaps&&!tex.flipY);
  assert.equal(tex.colorSpace,color?T.SRGBColorSpace:T.NoColorSpace);
  assert.equal(tex.userData.nativeTerrain.bytes,bytes);
  tex.dispose();
 }
 assert.equal(loaded.length,2,'only the individually requested texture files are read');
}finally{globalThis.fetch=savedFetch;}
console.log('Native ASTC terrain verifies full mips, format, orientation, demand loading and unsupported-context fallback.');

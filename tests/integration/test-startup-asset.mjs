// Guard the gate that determines when the start controls become usable. Test
// binary equivalence instead of assuming an unchanged polygon count = same art.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import meta from '../../assets/cars/930/meta.mjs';
import {decode930} from '../../assets/cars/930/loader.mjs';
import {encode930} from '../../tools/pack-930.mjs';
const root=new URL('../../',import.meta.url);
const [oldFile,newFile,entry,loader]=await Promise.all(['assets/cars/930/body.bin.gz','assets/cars/930/body-cgt2.bin.gz','index.html','assets/cars/930/loader.mjs'].map(s=>readFile(new URL(s,root))));
const ref=gunzipSync(oldFile),packed=gunzipSync(newFile),rehydrated=Buffer.from(decode930(packed,meta));
assert.deepEqual(rehydrated,ref,'quantized positions, normals, UVs, indices and padding must roundtrip bit for bit');
assert.equal(createHash('sha256').update(ref).digest('hex'),'cc547a58e5075f44525a94a3808d9109a375603702e578ea44d05f79093f476d','independent original reference fingerprint');
assert.deepEqual(encode930(ref),packed,'retained package was built with the documented encoder');
assert.ok(newFile.length<.58*oldFile.length,'critical body fetch unexpectedly grew');
assert.match(entry.toString(),/<link [^>]*rel="preload"[^>]*href="\.\/assets\/cars\/930\/body-cgt2\.bin\.gz"/);assert.match(loader.toString(),/new URL\('body-cgt2\.bin\.gz',BASE\)/);
assert.throws(()=>decode930(ref,meta));assert.throws(()=>decode930(packed.subarray(1),meta));
const invalid=Buffer.from(packed);invalid[0]^=255;assert.throws(()=>decode930(invalid,meta));
// The present mesh is index16; exercise index32 wraparound rather than leaving
// that decoder path untested when a later artist uses a larger mesh group.
const desc={raw:48,groups:[{v:0,n:2,i:32,l:4,w:true}]},fixture=Buffer.alloc(48);
for(let i=0;i<16;i++)fixture.writeUInt16LE((65535-i*12345)&65535,i*2);
for(const [i,x] of [0xffffffff,0x80000000,7,65010].entries())fixture.writeUInt32LE(x,32+i*4);
assert.deepEqual(Buffer.from(decode930(encode930(fixture,desc),desc)),fixture);
const timings=[];for(let i=0;i<15;i++){const t=performance.now();decode930(packed,meta);timings.push(performance.now()-t);}timings.sort((a,b)=>a-b);
console.log(JSON.stringify({legacyBytes:oldFile.length,packedBytes:newFile.length,savedBytes:oldFile.length-newFile.length,identicalDecodedBytes:ref.length,nodeDecodeMedianMs:+timings[7].toFixed(2),note:'local CPU: transform only; not browser FPS or load time'}));

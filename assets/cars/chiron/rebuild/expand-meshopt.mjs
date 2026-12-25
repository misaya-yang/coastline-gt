// Offline build helper: local official meshoptimizer JS decoder, not a runtime dependency.
// node expand-meshopt.mjs source.glb uncompressed.glb /absolute/path/meshopt_decoder.module.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const [source,out,dep]=process.argv.slice(2);const b=readFileSync(source);
const L=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+L)),src=b.subarray(28+L);
let head=0,parts=[];const four=n=>(n+3)&~3;let decoder=null;
for(const v of j.bufferViews){let bytes;
const e=v.extensions?.EXT_meshopt_compression??v.extensions?.KHR_meshopt_compression;
if(e){if(!decoder){decoder=(await import(pathToFileURL(dep))).MeshoptDecoder;await decoder.ready};
bytes=Buffer.alloc(e.count*e.byteStride);decoder.decodeGltfBuffer(bytes,e.count,e.byteStride,src.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter??'NONE');delete v.extensions.EXT_meshopt_compression;delete v.extensions.KHR_meshopt_compression;
}else {if(v.buffer!==0)throw Error('Invalid binary data');bytes=src.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength)}
v.buffer=0;v.byteOffset=head;v.byteLength=bytes.length;head+=four(bytes.length);parts.push(bytes,Buffer.alloc(four(bytes.length)-bytes.length));}
j.buffers=[{byteLength:head}];for(const key of ['extensionsUsed','extensionsRequired'])if(j[key])j[key]=j[key].filter(s=>!s.includes('meshopt_compression'));
const txt=Buffer.from(JSON.stringify(j)),jt=Buffer.alloc(four(txt.length),32);txt.copy(jt);const h=Buffer.alloc(20);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(head+28+jt.length,8);h.writeUInt32LE(jt.length,12);h.write('JSON',16);const bh=Buffer.alloc(8);bh.writeUInt32LE(head);bh.write('BIN\0',4);writeFileSync(out,Buffer.concat([h,jt,bh,...parts]));

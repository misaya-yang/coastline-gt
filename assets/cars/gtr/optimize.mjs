// Offline only. Run after pack.py, passing meshoptimizer 0.24's MIT build:
// node assets/cars/gtr/optimize.mjs /absolute/path/to/meshopt_simplifier.js
import fs from 'node:fs';import {pathToFileURL} from 'node:url';import {gzipSync} from 'node:zlib';import {createHash} from 'node:crypto';
import {unpackStream} from '../geometry-stream.mjs';import meta from './meta.mjs';
const mod=await import(pathToFileURL(process.argv[2]));const S=mod.MeshoptSimplifier??mod.default;await S.ready;
const url=new URL('./model.bin.gz',import.meta.url);
const buf=await unpackStream(url, meta.entries.flatMap(([,,v,n,i,l])=>[[v,n,6,2],[i,l,1,2]]),meta.rawBytes);
let size=0,total=0;const chunks=[],rawChunks=[],entries=[],rows=[],report=[];
function push(arr,count,stride){const bytes=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),lanes=new Uint8Array(count*stride*2);for(let c=0;c<stride;c++){let last=0;for(let i=0;i<count;i++){let v=arr[i*stride+c]&65535;const d=(v-last)<<16>>16,u=(d<<1)^(d>>15);lanes[c*count*2+i]=u;lanes[c*count*2+count+i]=u>>8;last=v;}}const pos=size;size+=lanes.length;chunks.push(lanes);rawChunks.push(bytes);return pos;}
for(const [kind,m,v,n,i,l] of meta.entries){
 const vert=new Int16Array(buf,v,n*6),ix32=Uint32Array.from(new Uint16Array(buf,i,l));const pos=new Float32Array(n*3),nor=new Float32Array(n*3);
 for(let k=0;k<n;k++)for(let c=0;c<3;c++){pos[3*k+c]=vert[k*6+c]*.0001;nor[3*k+c]=vert[k*6+3+c]/32767;}
 // Per-part silhouette/normal budget. Small light optics untouched; buried
 // fittings and the tread are far denser than racing-camera resolution.
 const settings=kind==='brake'?[.29,.004]:m===48?[.23,.009]:m===21?[.49,.003]:m===0?[.69,.0015]:[2,3,10,11,12,13,15,16,18,28,43].includes(m)?[.3,.005]:[.66,.002];
 let ix=ix32,err=0;if(l>720){[ix,err]=S.simplifyWithAttributes(ix32,pos,3,nor,3,[.2,.2,.2],null,Math.max(3,Math.ceil(l*settings[0]/3)*3),settings[1]);}
 const map=new Int32Array(n).fill(-1),vv=[],newIx=new Uint16Array(ix.length);let nv=0;
 for(let k=0;k<ix.length;k++){const idx=ix[k];if(map[idx]<0){map[idx]=nv++;for(let c=0;c<6;c++)vv.push(vert[idx*6+c]);}newIx[k]=map[idx];}
 const off=push(Int16Array.from(vv),nv,6),off2=push(newIx,newIx.length,1);entries.push([kind,m,off,nv,off2,newIx.length]);total+=(kind==='body'?1:4)*newIx.length/3;report.push({kind,m,before:l/3,after:ix.length/3,err:+err.toFixed(6)});
}
const flat=Buffer.concat(chunks),packed=gzipSync(flat,{level:8});if(total<40000)throw Error('lost silhouette');meta.entries=entries;meta.rawBytes=flat.length;meta.sha256=createHash('sha256').update(Buffer.concat(rawChunks)).digest('hex');fs.writeFileSync(url,packed);fs.writeFileSync(new URL('./meta.mjs',import.meta.url),'export default '+JSON.stringify(meta)+';\n');console.log(JSON.stringify({total,bytes:packed.length,raw:size,report},null,2));

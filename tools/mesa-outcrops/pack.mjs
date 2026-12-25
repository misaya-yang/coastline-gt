#!/usr/bin/env node
/**
 * Offline preparation of source Poly Haven glTF downloads.
 * Usage: node tools/mesa-outcrops/pack.mjs CACHE ABSOLUTE_MESHOPTIMIZER_MODULE [--alpine]
 * Keep CACHE outside the repository. Requires curl and cwebp on PATH.
 */
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {readFile,mkdir,rename,writeFile} from 'node:fs/promises';
import {dirname,join,basename,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {gzipSync} from 'node:zlib';

const run=promisify(execFile);
const alpine=process.argv[4]==='--alpine';
if(process.argv.length!==(alpine?5:4))throw Error('usage: pack.mjs CACHE ABSOLUTE_MESHOPTIMIZER_MODULE [--alpine]');
const cache=resolve(process.argv[2]);
const {MeshoptSimplifier}=await import(pathToFileURL(resolve(process.argv[3])).href);
await MeshoptSimplifier.ready;
const output=fileURLToPath(new URL(alpine?'../../assets/terrain/alpine-outcrops':'../../assets/terrain/mesa-outcrops',import.meta.url));
await mkdir(output,{recursive:true});
const origin='https://dl.polyhaven.org/file/ph-assets/Models';
const jobs=alpine?[
 {id:'mountainside',source:'mountainside',resolution:'1k',near:18000,far:3900,kind:'cliff',author:'Dario Barresi (photography), Rico Cilliers (processing)'}
]:[
 {id:'cliff-02',source:'namaqualand_cliff_02',resolution:'2k',near:56000,far:11000,kind:'cliff',author:'Dario Barresi (photography), Rico Cilliers (modeling)'},
 {id:'cliff-01',source:'namaqualand_cliff_01',resolution:'2k',near:42000,far:7800,kind:'cliff',author:'Jenelle van Heerden (photography), Rico Cilliers (modeling)'},
 {id:'sandstone-face',source:'rock_face_02',resolution:'2k',near:30000,far:7300,kind:'face',author:'Dario Barresi (capture and asset), Rico Cilliers (processing)'},
 {id:'boulder-02',source:'namaqualand_boulder_02',resolution:'1k',near:12000,far:2300,kind:'boulder',author:'Greg Zaal (photography), Rico Cilliers (modeling)'},
 {id:'boulder-05',source:'namaqualand_boulder_05',resolution:'1k',near:12000,far:2300,kind:'boulder',author:'Dario Barresi (photography), Jenelle van Heerden (modeling)'},
 {id:'rocks-01',source:'namaqualand_rocks_01',resolution:'1k',near:4200,far:900,kind:'scree',author:'Greg Zaal (photography), Jenelle van Heerden (modeling)'}
];
const only=process.env.MESA_OUTCROP_IDS?.split(',').filter(Boolean);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const arrays={5126:Float32Array,5125:Uint32Array,5123:Uint16Array};
const components={SCALAR:1,VEC2:2,VEC3:3};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

async function download(url,dst){
 try{return await readFile(dst);}catch(e){if(e.code!=='ENOENT')throw e;}
 await mkdir(dirname(dst),{recursive:true});
 const part=dst+'.part';
 await run('curl',['--fail','--location','--silent','--show-error','--retry','2','--max-time','100','--remove-on-error',url,'-o',part]);
 const bytes=await readFile(part);
 await rename(part,dst);
 return bytes;
}
function readAccessor(gl,buffers,n){
 const a=gl.accessors[n],v=gl.bufferViews[a.bufferView];
 const type=arrays[a.componentType],size=components[a.type],buf=buffers[v.buffer];
 if(!type||!size||v.byteStride||a.sparse)throw Error('Unexpected source accessor');
 const byteOffset=(a.byteOffset??0)+(v.byteOffset??0);
 const b=buf.buffer.slice(buf.byteOffset+byteOffset,buf.byteOffset+byteOffset+a.count*size*type.BYTES_PER_ELEMENT);
 return new type(b);
}
function geometry(srcP,srcN,srcUV,srcI,target,error){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<srcP.length;i++) {
  const k=i%3;min[k]=Math.min(min[k],srcP[i]);max[k]=Math.max(max[k],srcP[i]);
 }
 const sourceSize=max.map((x,i)=>+(x-min[i]).toFixed(5));
 const scale=Math.max(max[0]-min[0],max[2]-min[2]);
 const center=[(min[0]+max[0])/2,min[1],(min[2]+max[2])/2];
 const positions=srcP.map((p,i)=>(p-center[i%3])/scale);
 const attrs=new Float32Array(srcP.length/3*5);
 const limits=new Uint8Array(srcP.length/3);
 for(let i=0;i<srcP.length/3;i++){
  attrs.set(srcN.subarray(i*3,i*3+3),i*5);
  attrs.set(srcUV.subarray(i*2,i*2+2),i*5+3);
  for(let axis=0;axis<3;axis++){
   const value=srcP[i*3+axis];
   if(value===min[axis]||value===max[axis])limits[i]=1;
  }
 }
 const [kept,actualError]=srcI.length/3<target?[srcI,0]:MeshoptSimplifier.simplifyWithAttributes(
  srcI,positions,3,attrs,5,[.15,.15,.15,.65,.65],limits,target*3,error,['LockBorder']
 );
 const lookup=new Int32Array(positions.length/3).fill(-1),vertices=[],indices=new Uint32Array(kept.length);
 for(let i=0;i<indices.length;i++){
  const n=kept[i];
  if(lookup[n]<0){lookup[n]=vertices.length;vertices.push(n);}
  indices[i]=lookup[n];
 }
 const indexWidth=vertices.length>65535?4:2;
 const extent=Math.max(1,(max[1]-min[1])/scale);
 const packed=Buffer.alloc(20+vertices.length*13+indexWidth*indices.length);
 packed.write('MSO1',0);
 packed.writeUInt32LE(vertices.length,4);
 packed.writeUInt32LE(indices.length,8);
 packed.writeUInt32LE(indexWidth,12);
 packed.writeFloatLE(extent,16);
 let at=20;
 for(const i of vertices){
  for(let k=0;k<3;k++,at+=2)packed.writeInt16LE(Math.round(clamp(positions[i*3+k]/extent,-1,1)*32767),at);
  for(let k=0;k<3;k++,at++)packed.writeInt8(Math.round(clamp(srcN[i*3+k],-1,1)*127),at);
  for(let k=0;k<2;k++,at+=2)packed.writeUInt16LE(Math.round(clamp(srcUV[i*2+k],0,1)*65535),at);
 }
 for(const i of indices){if(indexWidth===2)packed.writeUInt16LE(i,at);else packed.writeUInt32LE(i,at);at+=indexWidth;}
 return {blob:gzipSync(packed,{level:9}),sourceSize,triangles:indices.length/3,error:+actualError.toFixed(6)};
}
async function pack(job){
 const prefix=join(cache,job.source),baseName=job.source+'_'+job.resolution+'.gltf';
 const gltfURL=origin+'/gltf/'+job.resolution+'/'+job.source+'/'+baseName;
 const source=[];
 const record=(url,bytes)=>{source.push({url,bytes:bytes.length,sha256:sha(bytes)});return bytes;};
 const gl=JSON.parse(record(gltfURL,await download(gltfURL,join(prefix,baseName))));
 const buffers=await Promise.all(gl.buffers.map(async b=>{
  const url=origin+'/gltf/8k/'+job.source+'/'+basename(b.uri);
  const bytes=record(url,await download(url,join(prefix,b.uri)));
  if(bytes.length!==b.byteLength)throw Error('Source geometry byte count differs: '+job.id);
  return bytes;
 }));
 const channels=['baseColorTexture','normalTexture','metallicRoughnessTexture'];
 const outputs=[];
 async function out(file,bytes){
  await writeFile(join(output,file),bytes);
  outputs.push({file,bytes:bytes.length,sha256:sha(bytes)});
  return file;
 }
 const maps=await Promise.all(channels.map(async (channel,i)=>{
  const mat=gl.materials[0],tex=mat[channel]??mat.pbrMetallicRoughness[channel];
  const uri=gl.images[gl.textures[tex.index].source].uri;
  const url=origin+'/jpg/'+job.resolution+'/'+job.source+'/'+basename(uri);
  const f=join(prefix,uri);
  record(url,await download(url,f));
  const local=job.id+'-'+['albedo','normal','arm'][i]+'.webp';
  const dst=join(output,local);
  await run('cwebp',['-quiet','-q',['84','89','77'][i],'-m','5',f,'-o',dst]);
  if(alpine){
   const lo=local.replace(/\.webp$/,'-low.webp'),lod=join(output,lo);
   await run('cwebp',['-quiet','-resize','512','512','-q',['82','84','78'][i],'-m','5',f,'-o',lod]);
   const bytes=await readFile(lod);
   outputs.push({file:lo,bytes:bytes.length,sha256:sha(bytes)});
  }
  const bytes=await readFile(dst);
  outputs.push({file:local,bytes:bytes.length,sha256:sha(bytes)});
  return local;
 }));
 const parts=[];
 for(const [n,mesh] of gl.meshes.entries()){
  if(mesh.primitives.length!==1)throw Error('Expected one surface per scan mesh');
  const p=mesh.primitives[0];
  if(p.material!==0)throw Error('Expected one material map set');
  const a=p.attributes,read=index=>readAccessor(gl,buffers,index);
  const args=[read(a.POSITION),read(a.NORMAL),read(a.TEXCOORD_0),read(p.indices)];
  const high=geometry(...args,job.near,.0035),low=geometry(...args,job.far,.011);
  const id=gl.meshes.length===1?job.id:job.id+'-'+String.fromCharCode(97+n);
  const near=await out(id+'-near.geo.gz',high.blob),far=await out(id+'-far.geo.gz',low.blob);
  parts.push({id,near,far,sourceSize:high.sourceSize,triangles:high.triangles,farTriangles:low.triangles,
   sourceTriangles:args[3].length/3,maxReductionError:high.error,farReductionError:low.error});
 }
 return {id:job.id,kind:job.kind,page:'https://polyhaven.com/a/'+job.source,authors:job.author,maps,parts,
  source:source.sort((a,b)=>a.url.localeCompare(b.url)),outputs:outputs.sort((a,b)=>a.file.localeCompare(b.file))};
}
const assets=await Promise.all(jobs.filter(job=>!only||only.includes(job.id)).map(async job=>{
 const x=await pack(job);console.log(job.id,x.parts.map(p=>[p.sourceSize,p.triangles,p.farTriangles]),x.outputs.reduce((n,f)=>n+f.bytes,0));return x;
}));
const data={license:'CC0-1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',assets};
await writeFile(join(output,'sources.json'),JSON.stringify(data,null,2)+'\n');
await writeFile(join(output,'catalog.mjs'),'// Generated by tools/mesa-outcrops/pack.mjs\nexport const outcropCatalog='+JSON.stringify(assets.map(({id,kind,maps,parts})=>({id,kind,maps,parts})),null,1)+';\n');

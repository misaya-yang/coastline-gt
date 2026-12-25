// Offline conversion only. Rebuild the road-racing LOD skin from the
// corresponding CC-BY coachwork with locked geometric borders.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync,gzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createCar} from '../../src/vehicles/car.mjs';
import {exteriorSurface} from '../../src/vehicles/exterior.mjs';

const [decoder,out,donor]=process.argv.slice(2);
if(!decoder||!out||!donor)throw Error('Usage: node tools/fleet/repack-rival-coachwork.mjs /path/to/meshopt_simplifier.module.mjs output-directory donor-assets/rivals');
const {MeshoptSimplifier:solver}=await import(pathToFileURL(resolve(decoder)));
await solver.ready;
const dir=resolve(donor);
const {default:META}=await import(pathToFileURL(resolve(dir,'manifest.mjs')));
const result={...META};

function encodeLane(values,count,stride,bytes){
 const out=Buffer.alloc(count*stride*bytes),bits=bytes*8;
 for(let c=0;c<stride;c++){
  let before=0;
  for(let i=0;i<count;i++){
   const val=values[i*stride+c],delta=(val-before)<<(32-bits)>>(32-bits),zig=(delta<<1)^(delta>>31);
   for(let j=0;j<bytes;j++)out[(c*bytes+j)*count+i]=(zig>>>(8*j))&255;
   before=val;
  }
 }
 return out;
}

function reducedSkin(parts,modelId,car){
 const previous=parts.skin,target=previous[1]-84;
 const body=car.root.getObjectByName(modelId+' | coachwork');
 const [front,rear]=car.footprint.axles,[f,r]=META[modelId].axle;
 const sx=(f[0]/front.halfTrack+r[0]/rear.halfTrack)*.5,sy=(f[1]/front.r+r[1]/rear.r)*.5;
 const sz=(f[2]-r[2])/(front.z-rear.z),dz=f[2]-sz*front.z;
 const outPositions=[],outNormals=[],outColours=[],outMaterial=[],indices=[];
 const welded=new Map(),seen=new Set(),vertex=new T.Vector3();
 const v=new T.Vector3();
 for(const mesh of body.children){
  if(!mesh.isMesh||!mesh.geometry.index)continue;
  if(exteriorSurface(modelId,mesh.material)!=='paint')continue;
  const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
  const remap=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++){
   vertex.fromBufferAttribute(p,i);
   v.fromBufferAttribute(n,i).divide(new T.Vector3(sx,sy,sz)).normalize();
   const code=[
    Math.round(vertex.x*sx*1300),Math.round(vertex.y*sy*1300),Math.round((vertex.z*sz+dz)*1300),
    Math.round(v.x*31),Math.round(v.y*31),Math.round(v.z*31)
   ].join(',');
   if(!welded.has(code)){
    welded.set(code,outPositions.length/3);
    outPositions.push(vertex.x*sx,vertex.y*sy,vertex.z*sz+dz);
    outNormals.push(v.x,v.y,v.z);
    outColours.push(255,255,255);
    outMaterial.push(255*mesh.material.metalness,255*mesh.material.roughness);
   }
   remap[i]=welded.get(code);
  }
  const src=mesh.geometry.index.array;
  for(let i=0;i<src.length;i+=3){
   const a=remap[src[i]],b=remap[src[i+1]],c=remap[src[i+2]];
   if(a===b||a===c||b===c)continue;
   const tile=[a,b,c].sort((j,k)=>j-k).join(',');
   if(seen.has(tile))continue;
   seen.add(tile);indices.push(a,b,c);
  }
 }
 const pos=Float32Array.from(outPositions),normals=Float32Array.from(outNormals),f0=Uint32Array.from(indices);
 if(!f0.length)throw Error('No original paint surface for '+modelId);
 const weight=.097,tolerance=.021;
 const [tri,error]=solver.simplifyWithAttributes(f0,pos,3,normals,3,[weight,weight,weight],null,target,tolerance,[]);
 const [remap,count]=solver.compactMesh(tri);
 if(count>65535)throw Error('Rival LOD exceeds uint16 vertex index');
 const np=new Int16Array(count*3),nn=new Int8Array(count*3),nc=new Uint8Array(count*3),nm=new Uint8Array(count*2);
 for(let i=0;i<remap.length;i++){
  const at=remap[i];
  if(at>=count)continue;
  for(let c=0;c<3;c++){
   np[at*3+c]=Math.round(pos[i*3+c]*6000);
   nn[at*3+c]=Math.round(normals[i*3+c]*127);
   nc[at*3+c]=Math.round(outColours[i*3+c]);
  }
  for(let c=0;c<2;c++)nm[at*2+c]=Math.round(outMaterial[i*2+c]);
 }
 console.log(modelId,'paint source',f0.length/3,'budget',target/3,'result',tri.length/3,'vertices',count,'error',error.toFixed(5));
 return {count,length:tri.length,lanes:[
  encodeLane(np,count,3,2),encodeLane(nn,count,3,1),encodeLane(nc,count,3,1),
  encodeLane(nm,count,2,1),encodeLane(tri,tri.length,1,2)
 ]};
}

function decodeLane(source,offset,count,stride,bytes){
 const field=[];
 for(let c=0;c<stride;c++){
  let h=0;
  for(let i=0;i<count;i++){
   let zz=source[offset+(c*bytes)*count+i];
   if(bytes===2)zz|=source[offset+(c*bytes+1)*count+i]<<8;
   h+=(zz>>>1)^-(zz&1);field[i*stride+c]=h;
  }
 }
 return field;
}

// The donor's undertray was omitted from the old F40 LOD. The low
// painted valance and the three exhaust mouths are retained. Fit a dark
// rear backing just inside their silhouette so the road can't show through.
function f40RearLiner(raw,part){
 const [n,j,p,n0,c,m,i]=part;
 const positions=decodeLane(raw,p,n,3,2),normals=decodeLane(raw,n0,n,3,1);
 const color=decodeLane(raw,c,n,3,1),mr=decodeLane(raw,m,n,2,1),index=decodeLane(raw,i,j,1,2);
 const section=[
  [-.795,.182,.404,-1.814],[-.735,.155,.420,-1.840],[-.595,.151,.436,-1.869],
  [-.370,.166,.426,-1.875],[0,.147,.404,-1.869],
  [.370,.166,.426,-1.875],[.595,.151,.436,-1.869],[.735,.155,.420,-1.840],[.795,.182,.404,-1.814]
 ];
 for(const [k,[x,bottom,top,z]] of section.entries()){
  for(const [y,offset] of [[bottom,.037],[top,0]]){
   positions.push(Math.round(x*6000),Math.round(y*6000),Math.round((z+offset)*6000));
   normals.push(Math.round(15*x),-16,-124);
   color.push(30,28,28);mr.push(29,196);
  }
  if(k){
   const v=n+k*2;
   index.push(v-2,v-1,v,v,v-1,v+1);
  }
 }
 const count=positions.length/3;
 return {count,length:index.length,lanes:[
  encodeLane(positions,count,3,2),encodeLane(normals,count,3,1),encodeLane(color,count,3,1),
  encodeLane(mr,count,2,1),encodeLane(index,index.length,1,2)
 ]};
}

{
 const id='f40';
 const meta=META[id];
 if(!meta)throw Error('Unknown rival '+id);
 const car=await createCar(T,new T.Scene(),{model:id});
 const raw=gunzipSync(await readFile(resolve(dir,id+'.bin.gz')));
 const index={},payload=[];
 let cursor=0;
 for(const [key,part] of Object.entries(meta.parts)){
  let count,length,lanes;
  if(key==='skin'){
   ({count,length,lanes}=reducedSkin(meta.parts,id,car));
  }else if(key==='trim'&&id==='f40'){
   ({count,length,lanes}=f40RearLiner(raw,part));
  }else{
   const [n,j,p,normal,c,material,i]=part;count=n;length=j;
   lanes=[raw.subarray(p,normal),raw.subarray(normal,c),raw.subarray(c,material),raw.subarray(material,i),raw.subarray(i,i+2*j)];
  }
  const offsets=lanes.map(bytes=>{
   const start=cursor;payload.push(bytes);cursor+=bytes.length;return start;
  });
  index[key]=[count,length,...offsets];
 }
 const data=Buffer.concat(payload),z=gzipSync(data,{level:9});
 await mkdir(out,{recursive:true});await writeFile(resolve(out,id+'.bin.gz'),z);
 const info={...meta,bytes:data.length,parts:index};
 await writeFile(resolve(out,id+'.json'),JSON.stringify(info)+'\n');
 result[id]=info;
}
await writeFile(resolve(out,'manifest.mjs'),'export default '+JSON.stringify(result)+';\n');

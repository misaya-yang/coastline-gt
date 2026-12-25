// Offline only. npm install --prefix /tmp/mesa-optimizer meshoptimizer@0.25.0
// node tools/mesa-flora/repack.mjs /tmp/mesa-originals /tmp/mesa-optimizer
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';

const [source,optDir,scope]=process.argv.slice(2);
if(!source||!optDir)throw Error('Pass downloaded sources and installed meshoptimizer prefix');
const require=createRequire(join(resolve(optDir),'package.json'));
const {MeshoptSimplifier:opt}=require('meshoptimizer');
await opt.ready;
const out=resolve(dirname(fileURLToPath(import.meta.url)),'../../assets/terrain/mesa-flora');
mkdirSync(out,{recursive:true});

const recipes=(scope==='river'?[
 {key:'river',id:'searsia_burchellii',variants:[0,1,2],limits:[25000,7000],err:[.017,.046],
  crown:[{leaves:19000,twigs:1450,bark:4800,maxScale:3.1,area:.81},
   {leaves:5300,twigs:420,bark:1270,maxScale:5.2,area:.82}]}
]:[
 {key:'scrub',id:'wild_rooibos_bush',variants:[0,1,2],limits:[4500,1120],err:[.015,.044],
  crown:[null,{leaves:680,twigs:200,bark:240,maxScale:2.95,area:.79}]},
 {key:'grass',id:'grass_medium_02',variants:[1,3,4],limits:[1450,420],err:[.018,.056]},
 {key:'wood',id:'dead_quiver_branch_02',variants:[0],limits:[3000,610],err:[.022,.062],lay:true},
]);
function parseModel(path,id){
 const doc=JSON.parse(readFileSync(join(path,id+'.gltf'))),data=readFileSync(join(path,doc.buffers[0].uri));
 const reader=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const component={5121:['getUint8',1],5123:['getUint16',2],5125:['getUint32',4],5126:['getFloat32',4]};
 function get(i){
  const a=doc.accessors[i],b=doc.bufferViews[a.bufferView],num={SCALAR:1,VEC2:2,VEC3:3}[a.type],[method,size]=component[a.componentType];
  const stride=b.byteStride??num*size,start=(b.byteOffset??0)+(a.byteOffset??0);
  return Array.from({length:a.count*num},(_,n)=>reader[method](start+Math.floor(n/num)*stride+(n%num)*size,true));
 }
 return {doc,get};
}
function simplify(part,limit,error){
 const {p,n,u,idx}=part;
 if(idx.length<=limit*3)return part;
 const attr=new Float32Array(p.length/3*5);
 for(let i=0;i<p.length/3;i++){
  attr[i*5]=u[i*2];attr[i*5+1]=u[i*2+1];
  attr[i*5+2]=n[i*3];attr[i*5+3]=n[i*3+1];attr[i*5+4]=n[i*3+2];
 }
 const [ix]=opt.simplifyWithAttributes(Uint32Array.from(idx),Float32Array.from(p),3,attr,5,
  [.30,.30,.025,.025,.025],null,Math.round(limit)*3,error,['Prune']);
 return {...part,idx:ix};
}
function emptyPart(){return {p:[],n:[],u:[],idx:[]};}
function combine(parts,center){
 const out=emptyPart();
 for(const part of parts){
  const offset=out.p.length/3;
  for(let i=0;i<part.p.length;i++)out.p.push(part.p[i]-center[i%3]);
  for(const value of part.n)out.n.push(value);
  for(const value of part.u)out.u.push(value);
  for(const i of part.idx)out.idx.push(i+offset);
 }
 return out;
}
// The atlas maps each disconnected source surface to a complete leaf or leaf
// pair. Removing or re-triangulating arbitrary small components loses most
// of the crown. Group nearby surfaces in 3D, retain representative original
// surfaces and give each the projected area of the leaves it replaces.
function leafClusters(part,budget,height,maxScale,coverage){
 const {p,n,u,idx}=part;
 if(idx.length<=budget*3)return part;
 const parent=Uint32Array.from({length:p.length/3},(_,i)=>i);
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
  return i;
 }
 for(let i=0;i<idx.length;i+=3){
  const a=root(idx[i]),b=root(idx[i+1]),c=root(idx[i+2]);
  parent[b]=a;parent[c]=a;
 }
 const cards=new Map();
 for(let i=0;i<idx.length;i+=3){
  const ia=idx[i],ib=idx[i+1],ic=idx[i+2],key=root(ia);
  if(!cards.has(key))cards.set(key,{points:new Set(),tris:[],area:0});
  const card=cards.get(key),a=ia*3,b=ib*3,c=ic*3;
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
  const xx=p[c]-p[a],yy=p[c+1]-p[a+1],zz=p[c+2]-p[a+2];
  card.points.add(ia).add(ib).add(ic);
  card.tris.push(ia,ib,ic);
  card.area+=.5*Math.hypot(y*zz-z*yy,z*xx-x*zz,x*yy-y*xx);
 }
 const positions=Array.from(cards.values()).filter(card=>card.area>0);
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.length;i++){
  const k=i%3;
  low[k]=Math.min(low[k],p[i]);high[k]=Math.max(high[k],p[i]);
 }
 let largest=2;
 for(const card of positions){
  const c=[0,0,0];
  for(const i of card.points)for(let axis=0;axis<3;axis++)c[axis]+=p[i*3+axis];
  card.center=c.map(value=>value/card.points.size);
  largest=Math.max(largest,card.tris.length/3);
 }
 function spatialKey(c){
  const q=c.map((value,axis)=>Math.min(255,Math.floor((value-low[axis])/height*70)));
  let key=0;
  for(let bit=0;bit<8;bit++)for(let axis=0;axis<3;axis++)key|=((q[axis]>>bit)&1)<<(bit*3+axis);
  return key;
 }
 for(const card of positions)card.key=spatialKey(card.center);
 positions.sort((a,b)=>a.key-b.key);
 const count=Math.min(positions.length,Math.floor(budget/largest)),out=emptyPart();
 for(let i=0;i<count;i++){
  const first=Math.floor(i*positions.length/count),last=Math.floor((i+1)*positions.length/count);
  const centroid=[0,0,0];
  let total=0;
  for(let j=first;j<last;j++){
   const {area,center}=positions[j];
   total+=area;
   for(let k=0;k<3;k++)centroid[k]+=area*center[k];
  }
  for(let k=0;k<3;k++)centroid[k]/=total;
  let chosen,loss=Infinity;
  for(let j=first;j<last;j++){
   const option=positions[j];
   const distance=option.center.reduce((sum,c,k)=>sum+(c-centroid[k])**2,0);
   const missing=Math.max(0,1-option.area*maxScale**2/(total*coverage));
   const score=distance+(height*.035*missing)**2;
   if(score<loss){chosen=option;loss=score;}
  }
  let scale=Math.max(1,Math.min(maxScale,Math.sqrt(total*coverage/chosen.area)));
  // Keep the same silhouette scale across the change of distance tier.
  // Selectively reduce edge representatives rather than trimming leaf UVs.
  for(const j of chosen.points)for(let k=0;k<3;k++){
   const c=chosen.center[k],d=p[j*3+k]-c;
   if(Math.abs(d)>1e-7)scale=Math.min(scale,((d>0?high[k]:low[k])-c)/d);
  }
  const ids=new Map();
  for(const j of chosen.points){
   ids.set(j,out.p.length/3);
   for(let k=0;k<3;k++)out.p.push(chosen.center[k]+(p[j*3+k]-chosen.center[k])*scale);
   out.n.push(n[j*3],n[j*3+1],n[j*3+2]);
   out.u.push(u[j*2],u[j*2+1]);
  }
  for(const j of chosen.tris)out.idx.push(ids.get(j));
 }
 return out;
}
function repack({p,n,u,idx:ix}){
 const moved=new Map(),raw=[];
 for(const old of ix)if(!moved.has(old)){moved.set(old,raw.length);raw.push(old);}
 const data=Buffer.alloc(12+14*raw.length+2*ix.length);
 data.write('CLDG');data.writeUInt32LE(raw.length,4);data.writeUInt32LE(ix.length,8);
 if(raw.length>=65536)throw Error('Geometry exceeds 16-bit limit');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 for(const [i,k] of raw.entries()){
  const b=12+i*14;
  for(let j=0;j<3;j++){
   data.writeInt16LE(Math.round(p[k*3+j]*3000),b+j*2);
   data.writeInt8(Math.round(clamp(n[k*3+j],-1,1)*127),b+6+j);
  }
  data.writeUInt16LE(Math.round(clamp(u[k*2],0,1)*65535),b+10);
  data.writeUInt16LE(Math.round(clamp(1-u[k*2+1],0,1)*65535),b+12);
 }
 for(let i=0;i<ix.length;i++)data.writeUInt16LE(moved.get(ix[i]),12+14*raw.length+i*2);
 return [gzipSync(data,{level:9}),ix.length/3];
}

const inventory={};
for(const recipe of recipes){
 const {id,key,variants,limits,err,lay,crown}=recipe;
 const {doc,get}=parseModel(join(source,id),id);
 const forms=[];
 for(const [variant,meshIndex] of variants.entries()){
  const prims=doc.meshes[meshIndex].primitives.map(pr=>({
   p:get(pr.attributes.POSITION),n:get(pr.attributes.NORMAL),u:get(pr.attributes.TEXCOORD_0),idx:get(pr.indices),
   cutout:!!doc.materials[pr.material]?.alphaMode,
   leaf:doc.materials[pr.material]?.name.endsWith('_leaves')
  }));
  if(lay)for(const part of prims)for(const v of [part.p,part.n])for(let i=0;i<v.length;i+=3){
   const y=v[i+1],z=v[i+2],a=1.27;
   v[i+1]=Math.cos(a)*y-Math.sin(a)*z;v[i+2]=Math.sin(a)*y+Math.cos(a)*z;
  }
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(const {p} of prims)for(let i=0;i<p.length;i++) {
   const j=i%3;low[j]=Math.min(low[j],p[i]);high[j]=Math.max(high[j],p[i]);
  }
  const height=high[1]-low[1];
  const center=[(low[0]+high[0])*.5,low[1],(low[2]+high[2])*.5];
  const packs=[];
  for(const [mat,cutout] of [['solid',false],['leaves',true]]){
   const parts=prims.filter(pr=>pr.cutout===cutout);
   if(!parts.length)continue;
   const combined=combine(parts,center);
   const ratio=combined.idx.length/3/prims.reduce((n,p)=>n+p.idx.length/3,0);
   const pair=[];
   for(let lod=0;lod<2;lod++){
    const tuning=crown?.[lod];
    let simplified;
    if(tuning&&cutout){
     const leaves=combine(parts.filter(part=>part.leaf),center);
     const twigs=combine(parts.filter(part=>!part.leaf),center);
     simplified=combine([
      leafClusters(leaves,tuning.leaves,height,tuning.maxScale,tuning.area),
      simplify(twigs,tuning.twigs,err[lod])
     ],[0,0,0]);
    }else{
     simplified=simplify(combined,tuning?.bark??Math.max(56,limits[lod]*ratio),err[lod]);
    }
    const [data,tri]=repack(simplified);
    const file=key+'-'+variant+'-'+mat+'-'+lod+'.geo.gz';
    writeFileSync(join(out,file),data);
    pair.push({file,tri});
   }
   packs.push({cutout,lod:pair});
  }
  forms.push({height,radius:.5*Math.hypot(high[0]-low[0],high[2]-low[2]),parts:packs});
 }
 inventory[key]=forms;
}
writeFileSync(join(out,scope==='river'?'geometry-river.json':'geometry.json'),JSON.stringify(inventory,null,2)+'\n');
console.log(Object.fromEntries(Object.entries(inventory).map(([k,a])=>[k,a.map(f=>f.parts.map(p=>p.lod.map(l=>l.tri)))])));

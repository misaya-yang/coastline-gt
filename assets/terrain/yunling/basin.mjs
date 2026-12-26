// One continuous editable Blender surface. Share attributes across patches;
// patch-local indices provide culling without seams in normals or colour.
export async function readGzip(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(22000)});
 if(!r.ok||!r.body)throw new Error('Yunling asset HTTP '+r.status+' '+url.pathname);
 return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function elevationGrid(points,triangles,habitat){
 // Only the road basin needs a lookup structure. Use a compact, stationary
 // index; queries use the same three actual vertices rendered by WebGL.
 const bins=new Map(),pitch=18,inv=1/pitch;
 for(let i=0;i<triangles.length;i+=3){
  const a=triangles[i]*3,b=triangles[i+1]*3,c=triangles[i+2]*3;
  const x=points[a],z=points[a+2];
  if(Math.abs(x)>1340||Math.abs(z)>1340)continue;
  const left=Math.floor(Math.min(x,points[b],points[c])*inv);
  const right=Math.floor(Math.max(x,points[b],points[c])*inv);
  const bottom=Math.floor(Math.min(z,points[b+2],points[c+2])*inv);
  const top=Math.floor(Math.max(z,points[b+2],points[c+2])*inv);
  for(let k=left;k<=right;k++)for(let j=bottom;j<=top;j++){
   const key=k+512*j;
   let bucket=bins.get(key);
   if(!bucket)bins.set(key,bucket=[]);
   bucket.push(i);
  }
 }
 function height(x,z,out){
  const key=Math.floor(x*inv)+Math.floor(z*inv)*512;
  const bin=bins.get(key);
  if(bin)for(let k=0;k<bin.length;k++){
   const i=bin[k],a=triangles[i]*3,b=triangles[i+1]*3,c=triangles[i+2]*3;
   const ax=points[a],az=points[a+2],dx=x-ax,dz=z-az;
   const ux=points[b]-ax,uz=points[b+2]-az,vx=points[c]-ax,vz=points[c+2]-az;
   const det=ux*vz-uz*vx;
   const u=(dx*vz-dz*vx)/det;
   if(u<-.00001||u>1.00001)continue;
   const v=(dz*ux-dx*uz)/det;
   if(v<-.00001||u+v>1.00001)continue;
   const h=points[a+1]*(1-u-v)+points[b+1]*u+points[c+1]*v;
   if(!out)return h;
   const cover=(habitat[4*triangles[i]]*(1-u-v)+habitat[4*triangles[i+1]]*u+habitat[4*triangles[i+2]]*v)/255;
   const dh=points[b+1]-points[a+1],dk=points[c+1]-points[a+1];
   out.y=h;out.dx=(dh*vz-dk*uz)/det;out.dz=(dk*ux-dh*vx)/det;
   out.hab=cover;out.r=.145+.115*cover;out.g=.155+.071*cover;out.b=.091+.04*cover;
   return out;
  }
  return out?Object.assign(out,{y:0,dx:0,dz:0,hab:0}):0;
 }
 return {groundY:(x,z)=>height(x,z),vertexAt:(x,z,out={})=>height(x,z,out)};
}

export function decodeBasin(T,buffer,group,material){
 const data=new DataView(buffer);
 if(buffer.byteLength<20||data.getUint32(0)!==0x594c4e31)throw Error('Invalid Yunling terrain');
 const n=data.getUint32(4,true),nf=data.getUint32(8,true);
 const count=data.getUint32(12,true),flow=data.getUint32(16,true);
 if(!n||n>500000||nf<2||nf>2*n||!count||count>512||flow<3||
   buffer.byteLength!==20+13*n+12*nf+4*count+16*flow)throw Error('Corrupt Yunling terrain channels');
 const pos=new Float32Array(3*n),nor=new Int8Array(3*n),hab=new Uint8Array(4*n);
 let k=20;
 for(let j=0;j<3;j++)for(let i=j;i<pos.length;i+=3,k+=2)
  pos[i]=j===1?data.getUint16(k,true)/64:data.getInt16(k,true)/8;
 for(let j=0;j<3;j++)for(let i=j;i<nor.length;i+=3)nor[i]=data.getInt8(k++);
 for(let j=0;j<4;j++)for(let i=j;i<hab.length;i+=4)hab[i]=data.getUint8(k++);
 const indices=new Uint32Array(nf*3);
 let root=0;
 for(let i=0;i<indices.length;i+=3,k+=4){
  root+=data.getInt32(k,true);
  const b=root+data.getUint32(k+4*nf,true),c=root+data.getUint32(k+8*nf,true);
  if(root<0||root>=n||b>=n||c>=n)throw Error('Yunling index outside terrain');
  indices[i]=root;indices[i+1]=b;indices[i+2]=c;
 }
 k+=8*nf;
 const attrs={
  position:new T.BufferAttribute(pos,3),
  normal:new T.BufferAttribute(nor,3,true),
  watershed:new T.BufferAttribute(hab,4,true)
 };
 let first=0;
 const point=new T.Vector3(),tiles=[];
 for(let id=0;id<count;id++,k+=4){
  const end=first+data.getUint32(k,true)*3;
  if(end>indices.length||end===first)throw Error('Invalid Yunling patch');
  const g=new T.BufferGeometry();
  for(const [key,a] of Object.entries(attrs))g.setAttribute(key,a);
  g.setIndex(new T.BufferAttribute(indices.subarray(first,end),1));
  g.boundingBox=new T.Box3();
  for(let j=first;j<end;j++)g.boundingBox.expandByPoint(point.fromArray(pos,indices[j]*3));
  g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
  const mesh=new T.Mesh(g,material);
  mesh.name='Yunling / glacier basin '+id;
  mesh.receiveShadow=true;
  tiles.push(mesh);
  group.add(mesh);
  first=end;
 }
 if(first!==indices.length)throw Error('Incomplete Yunling surface');
 const river=new Float32Array(flow*4);
 for(let j=0;j<river.length;j++,k+=4)river[j]=data.getFloat32(k,true);
 return {...elevationGrid(pos,indices,hab),river,tiles};
}

export async function loadBasin(T,group,low,material){
 const url=low?new URL('./basin-low.bin.gz',import.meta.url):new URL('./basin.bin.gz',import.meta.url);
 return decodeBasin(T,await readGzip(url),group,material);
}

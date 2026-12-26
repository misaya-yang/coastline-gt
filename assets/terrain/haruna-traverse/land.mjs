// Height, interpolated gradient and humidity come from the same triangle
// used by the renderer for either choice of ground detail.
import {vehicleStream} from '../../cars/geometry-stream.mjs';

const full=new URL('./ridge.bin.gz',import.meta.url);
const light=new URL('./ridge-low.bin.gz',import.meta.url);
function cell(q,v){
 let a=0,b=q.length-1;
 while(b-a>1){const m=(a+b)>>1;if(q[m]<=v)a=m;else b=m;}
 return a;
}

export function decodeTraverse(T,data){
 const d=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const w=d.getUint16(4,true),h=d.getUint16(6,true),n=w*h;
 if(d.getUint32(0)!==0x48475431||n>750000||Math.min(w,h)<100||8+2*(w+h)+5*n!==data.byteLength)
  throw new Error('Invalid Haruna traverse');
 const a=new Int16Array(data.buffer,data.byteOffset+8,w+h);
 const axis=a.subarray(0,w),row=a.subarray(w);
 for(const q of [axis,row])if(q.some((v,k)=>k>0&&v<=q[k-1]))throw new Error('Invalid Haruna survey axis');
 const pos=new Float32Array(n*3),normal=new Int8Array(n*3);
 const moisture=new Uint8Array(n*2),color=new Uint8Array(n*3);
 const offset=8+2*(w+h);
 let y=0;
 for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
  const ix=offset+k,raw=data[ix]|data[ix+n]<<8;
  y=i?y+((raw<<16)>>16):raw;
  if(y>65535||y<0)throw new Error('Invalid Haruna profile');
  pos[3*k]=axis[i];pos[3*k+1]=y/64;pos[3*k+2]=row[j];
  const dx=d.getInt8(ix+2*n),dz=d.getInt8(ix+3*n),wet=data[ix+4*n];
  const up=Math.round(Math.sqrt(Math.max(0,16129-dx*dx-dz*dz)));
  normal[3*k]=dx;normal[3*k+1]=up;normal[3*k+2]=dz;
  moisture[k*2]=208;moisture[k*2+1]=wet;
  color[3*k]=25-.053*wet;color[3*k+1]=20+.075*up;color[3*k+2]=13+.025*wet;
 }
 const attributes={position:new T.BufferAttribute(pos,3),normal:new T.BufferAttribute(normal,3,true),
  color:new T.BufferAttribute(color,3,true),survey95:new T.BufferAttribute(moisture,2,true)};
 function sample(x,z,out){
  const i=cell(axis,x),j=cell(row,z),dx=axis[i+1]-axis[i],dz=row[j+1]-row[j];
  let u=Math.max(0,Math.min(1,(x-axis[i])/dx)),v=Math.max(0,Math.min(1,(z-row[j])/dz));
  const flip=u+v>1,dir=flip?-1:1,k=i+w*j+(flip?w+1:0);
  if(flip){u=1-u;v=1-v;}
  const a=k*3+1,base=pos[a],bx=pos[a+3*dir]-base,bz=pos[a+3*w*dir]-base;
  const level=base+u*bx+v*bz;
  if(!out)return level;
  out.y=level;out.dx=dir*bx/dx;out.dz=dir*bz/dz;
  out.r=color[a-1]/255;out.g=color[a]/255;out.b=color[a+1]/255;
  out.hab=moisture[k*2+1]/255;
  return out;
 }
 function mount(group,mat){
  const size=w<520?59:82;
  for(let j=0;j<h-1;j+=size)for(let i=0;i<w-1;i+=size){
   const endX=Math.min(i+size,w-1),endZ=Math.min(j+size,h-1);
   const indices=new Uint32Array((endX-i)*(endZ-j)*6);
   let min=Infinity,max=-Infinity,ix=0;
   for(let z=j;z<=endZ;z++)for(let x=i;x<=endX;x++){
    const p=z*w+x,level=pos[p*3+1];
    min=Math.min(min,level);max=Math.max(max,level);
    if(z===endZ||x===endX)continue;
    indices[ix++]=p;indices[ix++]=p+w;indices[ix++]=p+1;
    indices[ix++]=p+1;indices[ix++]=p+w;indices[ix++]=p+w+1;
   }
   const g=new T.BufferGeometry();
   for(const attr in attributes)g.setAttribute(attr,attributes[attr]);
   g.setIndex(new T.BufferAttribute(indices,1));
   g.boundingBox=new T.Box3(new T.Vector3(axis[i],min,row[j]),new T.Vector3(axis[endX],max,row[endZ]));
   g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
   const o=new T.Mesh(g,mat);
   o.name='Haruna / Twin Ridges caldera and road cuts';o.receiveShadow=true;
   group.add(o);
  }
 }
 return {ground:(x,z)=>sample(x,z),vertexAt:(x,z,r={})=>sample(x,z,r),mount,w,h};
}

export async function loadTraverse(T,low){
 return decodeTraverse(T,await vehicleStream(low?light:full,3000000));
}

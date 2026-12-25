// Shop jig for the small stop-light lenses. Use actual active optical
// triangles, not the vehicle bounding box or photographs of another car.
import * as T from '../../vendor/three/build/three.module.js';
import {createCar} from '../../src/vehicles/car.mjs';
import {writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const styles={
 '930':put=>{for(let i=0;i<24;i++)for(let row=0;row<6;row++)put(.469+.0097*i,.504+row*.0124,.0048,.0059,1);},
 chiron:put=>{for(let i=0;i<41;i++){
  const x=(i+.5)*.0195;
  put(x,.686,.00865,.0058,0);
 }},
 gtr:put=>{for(const [x,y,r] of [[.48,.815,.064],[.686,.835,.086]])for(let i=0;i<30;i++){
  const a=i*Math.PI/15;
  // Follow the annulus on the curved quarter panels, including the sparse
  // outer arc. The projected ellipse narrows as the body turns away.
  put(x+Math.cos(a)*r,y+Math.sin(a)*r,.0039,.0039,0,[x,y,a,r]);
 }},
 gt3:put=>{for(let i=0;i<25;i++){
  const x=.43+i*.014;put(x,.76-.072*(x-.52),.006,.0044,0);
 }},
 r8:put=>{for(const mid of [.495,.627])for(let i=0;i<18;i++){
  const a=i*Math.PI/9,x=mid+Math.cos(a)*.044;
  put(x,.75+Math.sin(a)*.035-.082*(x-.48),.0042,.0042,0);
 }},
 amggt:put=>{for(let i=0;i<33;i++){
  const x=.38+i*.012;put(x,.744+.075*(x-.51),.0053,.0042,0);
 }},
 svj:put=>{for(let i=0;i<27;i++){
  const x=.55+i*.0105;put(x,.81-(x-.55)*.089,.0046,.0039,0);
 }},
 f40:put=>{for(const [r,n] of [[.036,48],[.056,76]])for(let i=0;i<n;i++){
  const a=i*Math.PI*2/n;put(.56+Math.cos(a)*r,.671+Math.sin(a)*r,.00232,.00232,1);
 }}
};
const rows=[];
for(const [id,build] of Object.entries(styles)){
 const scene=new T.Scene(),car=await createCar(T,scene,{model:id});
 car.update({x:0,y:0,z:0,yaw:0,gear:1,speed:0},0);scene.updateMatrixWorld(true);
 const lenses=[],cast=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,1));
 car.root.traverse(m=>{
  const e=m.material?.emissive;
  if(m.isMesh&&e?.r>.12&&e.r>e.b*2&&!m.name.includes('bead'))lenses.push(m);
 });
 const a=rows.length;
 const seat=(x,y)=>{
  cast.ray.origin.set(x,y,-3);
  const hit=cast.intersectObjects(lenses,false)[0];
  return hit?.point.z< -1.58?hit.point.z:null;
 };
 build((px,py,w,h,type,ring)=>{
  for(const side of [-1,1]){
   let x=side*px,y=py,z=seat(x,y);
   if(ring){
    const [cx,cy,a,r]=ring,samples=[];
    for(let i=-24;i<=24;i++){
     const radius=r+i*.001,u=side*(cx+Math.cos(a)*radius),v=cy+Math.sin(a)*radius;
     const d=seat(u,v);
     if(d!==null)samples.push([u,v,d]);
    }
    if(samples.length)[x,y,z]=samples[Math.floor(samples.length*.5)];
   }
   if(z===null)continue;
   const u=seat(x+w*.65,y),v=seat(x-w*.65,y),b=seat(x,y+h*.65),c=seat(x,y-h*.65);
   const slope=(hi,lo,width)=>hi!==null&&lo!==null?T.MathUtils.clamp((hi-lo)/(1.3*width),-1.6,1.6):0;
   const dx=slope(u,v,w),dy=slope(b,c,h);
   rows.push([id,x,y,z,w,h,dx,dy,type]);
  }
 });
 console.log(id,rows.length-a,'seats');
}
const order=Object.keys(styles);
const bytes=Buffer.alloc(4+rows.length*16);
bytes.write('LNS1',0);
for(const [j,[id,x,y,z,w,h,dx,dy,type]] of rows.entries()){
 const k=4+j*16;
 bytes[k]=order.indexOf(id);bytes[k+1]=type;
 [x,y,z,w,h,dx,dy].forEach((n,i)=>bytes.writeInt16LE(Math.round(n*10000),k+2+i*2));
}
await writeFile(new URL('../../assets/cars/light-prisms.bin.gz',import.meta.url),gzipSync(bytes));

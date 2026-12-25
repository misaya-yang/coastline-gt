// The inner housing is attached to the sprung shell. The forged links span the
// actual hub and subframe pivots, in the same metre coordinates as the body.
import {vehicleStream} from '../geometry-stream.mjs';

const files={
 f40:new URL('./f40.bin.gz',import.meta.url),
 '930':new URL('./930.bin.gz',import.meta.url)
};
const shells=new WeakMap();
export async function loadWheelhouse(T,model){
 const file=files[model];
 if(!file)return null;
 if(!shells.has(T))shells.set(T,new Map());
 const cached=shells.get(T);
 if(cached.has(model))return cached.get(model);
 const data=await vehicleStream(file,150000);
 const bytes=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const vertices=bytes.getUint32(4,true),indices=bytes.getUint32(8,true);
 if(bytes.getUint32(0)!==0x57454c31||vertices*10+12+indices*2!==data.byteLength||vertices>65535||indices%3)
  throw new Error('Invalid wheelhouse');
 const g=new T.BufferGeometry(),p=new Float32Array(3*vertices);
 const n=new Int8Array(p.length),colour=new Uint8Array(p.length);
 const palette=[[4,5,6],[7,8,8],[9,10,11],[64,62,58]];
 for(let i=0;i<vertices;i++){
  const base=12+i*10;
  for(let k=0;k<3;k++){
   p[3*i+k]=bytes.getInt16(base+2*k,true)*.0001;
   n[3*i+k]=bytes.getInt8(base+6+k);
  }
  colour.set(palette[bytes.getUint8(base+9)],i*3);
 }
 const list=new Uint16Array(indices);
 for(let j=0;j<indices;j++)list[j]=bytes.getUint16(12+vertices*10+2*j,true);
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(n,3,true));
 g.setAttribute('color',new T.BufferAttribute(colour,3,true));
 g.setIndex(new T.BufferAttribute(list,1));
 g.computeBoundingBox();g.computeBoundingSphere();
 cached.set(model,g);
 return g;
}

export function mountWheelhouse(T,skin,geometry){
 if(!geometry)return;
 const surface=new T.MeshStandardMaterial({name:'Formed arch liner',vertexColors:true,
  metalness:.12,roughness:.86,envMapIntensity:.30,side:T.DoubleSide});
 const o=new T.Mesh(geometry,surface);
 o.name='Chassis / return flanges and wheel tubs';
 o.castShadow=true;o.receiveShadow=true;
 skin.add(o);
}

// Each link has one outboard and one inboard attachment. Transport the
// original local cross sections along the travel, retaining the hub and
// bearing orientation. One mesh and one upload for the entire car.
export function createAxleLinks(T,model,plane,body,skin,hubs){
 const positions=[],colours=[],faces=[],bars=[];
 const axis=new T.Vector3(),up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3();
 const normal=new T.Vector3(),tangent=new T.Vector3();
 const sides=8;
 function link(hub,start,end,r0,r1,grey){
  const first=positions.length/3,colour=new T.Color(grey);
  for(let j=0;j<2;j++)for(let i=0;i<sides;i++){
   positions.push(0,0,0);colours.push(colour.r,colour.g,colour.b);
   if(!j)continue;
   const v=first+i,w=first+(i+1)%sides;
   faces.push(v,w,v+sides,w,w+sides,v+sides);
  }
  bars.push({hub,first,start:new T.Vector3(...start),end:new T.Vector3(...end),r0,r1});
 }
 for(const {c,loc} of hubs){
  const front=c.axle==='front',sign=c.sign,[x,r,z]=c.xyz;
  const outer=-sign*.092,mount=x-sign*(front?.375:.39);
  const vintage=model==='930';
  const mountSide=front?.205:.213;
  for(const offset of [-mountSide,mountSide]){
   const station=vintage&&!front?z+.253+offset*.48:z+offset;
   link(loc,[mount,r-.077,station],[outer,-.090,0],.019,.015,0x4a4e53);
   if(!vintage)link(loc,[mount+sign*.055,r+.108,z+offset*.73],[outer,.098,.008],.015,.012,0x34383b);
  }
  if(!front||['chiron','gtr','svj','r8'].includes(model))
   link(loc,[sign*.109,r+.013,z],[outer*.34,0,0],.025,.018,0x272a2e);
  link(loc,[x-sign*.276,r+.239,z-.029],[outer*1.83,-.050,.013],.032,.021,0x505155);
  link(loc,[x-sign*.280,r+.224,z-.027],[outer*2.12,.062,.007],.044,.034,0x25282b);
 }
 const geo=new T.BufferGeometry(),p=new T.Float32BufferAttribute(positions,3);
 geo.setAttribute('position',p.setUsage(T.DynamicDrawUsage));
 geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));geo.setIndex(faces);
 const mat=new T.MeshStandardMaterial({name:'Forged links and damper bodies',metalness:.54,roughness:.55,
    vertexColors:true,envMapIntensity:.37,side:T.DoubleSide});
 const mesh=new T.Mesh(geo,mat);
 mesh.name='Chassis / suspension links';mesh.receiveShadow=true;
 plane.add(mesh);
 const co=[],si=[];
 for(let i=0;i<sides;i++){co.push(Math.cos(i*Math.PI*2/sides));si.push(Math.sin(i*Math.PI*2/sides));}
 const shell=new T.Matrix4();
 const previous=new Float64Array(4+2*hubs.length).fill(Infinity);
 function changed(slot,value){
  if(Math.abs(previous[slot]-value)<1e-6)return 0;
  previous[slot]=value;
  return 1;
 }
 function update(){
  // Travel changes in height, roll, pitch, ride tune, steering or ground
  // contact update the joints. Translation on a flat straight costs nothing.
  let dirty=changed(0,skin.position.y)|changed(1,body.position.y)|
    changed(2,body.rotation.x)|changed(3,body.rotation.z);
  for(let k=0;k<hubs.length;k++){
   const {loc}=hubs[k];
   dirty|=changed(4+k*2,loc.position.y)|changed(5+k*2,loc.rotation.y);
  }
  if(!dirty)return;
  body.updateMatrix();skin.updateMatrix();shell.multiplyMatrices(body.matrix,skin.matrix);
  for(const {loc} of hubs)loc.updateMatrix();
  for(const bar of bars){
   a.copy(bar.start).applyMatrix4(shell);
   b.copy(bar.end).applyMatrix4(bar.hub.matrix);
   axis.subVectors(b,a).normalize();
   tangent.crossVectors(axis,up).normalize();normal.crossVectors(axis,tangent);
   for(let i=0;i<sides;i++){
    const x=tangent.x*co[i]+normal.x*si[i],y=tangent.y*co[i]+normal.y*si[i],z=tangent.z*co[i]+normal.z*si[i];
    p.setXYZ(bar.first+i,a.x+x*bar.r0,a.y+y*bar.r0,a.z+z*bar.r0);
    p.setXYZ(bar.first+i+sides,b.x+x*bar.r1,b.y+y*bar.r1,b.z+z*bar.r1);
   }
  }
  p.needsUpdate=true;geo.computeVertexNormals();
  if(!geo.boundingSphere){geo.computeBoundingSphere();geo.boundingSphere.radius+=.22;}
 }
 return update;
}

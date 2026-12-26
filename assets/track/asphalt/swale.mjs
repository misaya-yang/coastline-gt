import {alderBridge} from '../grand-crossings.mjs';

export function swaleMesh(T,bytes){
 const header=new DataView(bytes);
 const n=header.getUint16(4,true),faces=header.getUint16(6,true);
 if(header.getUint32(0)!==0x41535731||!n||!faces||bytes.byteLength!==8+8*n+6*faces)
  throw Error('Invalid Alder drainage plants');
 const p=new Float32Array(n*3),c=new Uint8Array(n*3);
 const dyes=[[.116,.18,.044],[.283,.179,.069],[.052,.145,.025]];
 for(let i=0,a=8;i<n;i++,a+=8){
  const dye=dyes[header.getUint8(a+6)],light=header.getUint8(a+7)/192;
  for(let k=0;k<3;k++){
   p[3*i+k]=header.getInt16(a+2*k,true)/1000;
   c[3*i+k]=Math.round(dye[k]*light*255);
  }
 }
 const shape=new T.BufferGeometry();
 shape.setAttribute('position',new T.BufferAttribute(p,3));
 shape.setAttribute('color',new T.BufferAttribute(c,3,true));
 const ix=new Uint16Array(bytes,8+n*8,3*faces);
 if(ix.some(v=>v>=n))throw Error('Invalid Alder leaf index');
 shape.setIndex(new T.BufferAttribute(ix,1));
 shape.computeVertexNormals();
 shape.computeBoundingSphere();
 return shape;
}

export async function bankPlants(T,track){
 const response=await fetch(new URL('./alder-swale.bin',import.meta.url));
 if(!response.ok)return null;
 const shape=swaleMesh(T,await response.arrayBuffer());
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89,envMapIntensity:.47});
 mat.userData.subpixelShadow=true;
 mat.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 root=(modelMatrix*instanceMatrix[3]).xyz;
   float retire=smoothstep(30.,48.,distance(root,cameraPosition));
   transformed.y-=.56*retire;`);
 };
 mat.customProgramCacheKey=()=>'mill-bank-forbs';
 const dummy=new T.Object3D(),tone=new T.Color();
 return function patch(root,start,end,centre,elevation){
  const plants=[];
  let seed=780303+start*23;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(const side of [-1,1])for(let s=start+.19;s<end;s+=.31+.64*random()){
   if(track.layout==='grand'&&Math.abs(s-alderBridge.centre)<alderBridge.halfSpan+9)continue;
   // Regrowth occurs along a drainage swale on the cut side. Leave
   // exposed quarry, mill gates and the outside of high fills open.
   const t=track.sample(s);
   const north=.45*Math.cos(.049*t.x+side)+.42*Math.sin(.066*t.z)+.26*Math.cos(.23*t.x-.13*t.z);
   const verge=Math.max(0,Math.min(1,.56+.63*north));
   if(random()>verge||s<126||!track.hasRail(s,side)&&random()>.20)continue;
   const offset=side*(track.width+.80+1.15*random());
   const x=t.x+Math.cos(t.yaw)*offset,z=t.z-Math.sin(t.yaw)*offset;
   const y=elevation(s,side,x,z);
   if(!Number.isFinite(y))continue;
   const size=.39+(.32+.57*verge)*random();
   plants.push([x-centre.x,y-centre.y-.025,z-centre.z,size,verge,random()]);
  }
  if(!plants.length)return;
  const sprouts=new T.InstancedMesh(shape,mat,plants.length);
  sprouts.name='Alder / rushes in the catch drain';
  for(const [i,[x,y,z,r,health,v]] of plants.entries()){
   dummy.position.set(x,y,z);
   dummy.rotation.set(.08*(v-.5),v*6.283,-.12*(.75-health));
   dummy.scale.set(r,r*(.74+.52*health),r);
   dummy.updateMatrix();
   sprouts.setMatrixAt(i,dummy.matrix);
   sprouts.setColorAt(i,tone.setRGB(.68+.55*v,.74+.29*health,.79+.17*health).multiplyScalar(.58+.33*health));
  }
  sprouts.receiveShadow=true;
  const block=new T.LOD();
  block.position.set(centre.x,centre.y,centre.z);
  block.addLevel(sprouts,0);block.addLevel(new T.Group(),84,.05);
  root.add(block);
 };
}

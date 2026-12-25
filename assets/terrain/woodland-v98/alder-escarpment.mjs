import {alderCedarCreekRockFaces} from '../alder-cedar-creek.mjs';
import {alderOutwashRockFaces} from '../alder-outwash-basin.mjs';
import {escarpmentForms} from './escarpment-forms.mjs';

const faces=[
 // World x/z, survey strike, lateral extent, bed thickness, exposed relief.
 [745,-715,.347,35,18,3.2,0,0x909283],
 [705,-749,.408,46,23,3.8,1,0x909187],
 [674,-771,.360,35,16,2.8,2,0x949586],
 [645,-785,.335,58,26,4.7,0,0x95968a],
 [610,-809,.481,43,16,3.4,1,0x899183],
 [565,-832,.418,52,22,3.65,1,0x8b8d83],
 [568,-431,-.643,26,10,1.25,2,0x8a897a],
 [545,-399,-.315,33,12,1.70,2,0x908f7d],
 [409,-551,-1.07,41,13,1.92,2,0x878b7c],
 [371,-614,-.99,39,17,2.38,0,0x8c9082]
];

function unpack(index,low){
 const [count,triangles,encoded]=escarpmentForms[index][Number(low)];
 const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 const raw=new DataView(bytes.buffer),vertices=[];
 for(let i=0;i<count;i++){
  const offset=i*7;
  const x=raw.getInt16(offset,true)/14000,y=raw.getInt16(offset+2,true)/14000,z=raw.getInt16(offset+4,true)/14000;
  vertices.push([x,y,z,raw.getUint8(offset+6)*1.2/255]);
 }
 const indices=Array.from({length:3*triangles},(_,i)=>raw.getUint16(count*7+i*2,true));
 return {vertices,indices};
}

export function alderEscarpmentMeshes(T,track,surface,low,selected=faces){
 const forms=escarpmentForms.map((_,i)=>unpack(i,low)),tint=new T.Color();
 return selected.flatMap(([cx,cz,strike,width,depth,height,kind,color],id)=>{
  const dx=surface(cx+11,cz)-surface(cx-11,cz),dz=surface(cx,cz+11)-surface(cx,cz-11);
  let heading=strike;
  if(Math.hypot(dx,dz)>2.4){
   const contour=Math.atan2(dx,-dz);
   const d=contour-strike;
   heading+=.83*.5*Math.atan2(Math.sin(2*d),Math.cos(2*d));
  }
  const c=Math.cos(heading),s=Math.sin(heading),{vertices,indices}=forms[kind];
  const positions=[],colors=[],uv=[],index=[],safe=[];
  tint.setHex(color);
  for(const [u,y,v,shade] of vertices){
   const a=u*width,b=v*depth,x=cx+a*c-b*s,z=cz+a*s+b*c;
   const ground=surface(x,z),top=ground+(y-.20)*height;
   safe.push(Math.abs(track.project(x,z).lateral)>track.width+13.5);
   positions.push(x,top,z);
   uv.push((x*c+z*s)*.196,(top-y*.28+(-x*s+z*c)*.33)*.175);
   colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
  }
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   if(safe[a]&&safe[b]&&safe[c])index.push(a,c,b);
  }
  if(!index.length)return [];
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(index);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  return [{geometry,id}];
 });
}

export function mountAlderEscarpment(T,parent,track,surface,yard,low){
 if(track.layout!=='grand')return {ready:Promise.resolve(),update(){},dispose(){}};
 const material=new T.MeshStandardMaterial({color:0xdad6c7,vertexColors:true,roughness:.96,
  envMapIntensity:.24,normalScale:new T.Vector2(.42,.42)});
 const objects=alderEscarpmentMeshes(T,track,surface,low,[...faces,...alderOutwashRockFaces,...alderCedarCreekRockFaces]).map(({geometry,id})=>{
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Alder south reach / exposed till and bedrock '+(id+1);
  mesh.receiveShadow=true;mesh.castShadow=false;mesh.visible=false;
  parent.add(mesh);return mesh;
 });
 let disposed=false;
 const ready=yard.ready.then(()=>{
  if(disposed)return;
  material.map=yard.rockFinish.map;
  material.normalMap=low?null:yard.rockFinish.normalMap;
  material.needsUpdate=true;
 });
 return {ready,update(camera){
  for(const object of objects){
   object.visible=object.geometry.boundingSphere.center.distanceToSquared(camera.position)<(low?235:347)**2;
  }
 },dispose(){
  disposed=true;
  for(const object of objects){parent.remove(object);object.geometry.dispose();}
  material.dispose();
 }};
}

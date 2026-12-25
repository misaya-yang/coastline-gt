import plate from './plate-data.mjs';

const cache=new WeakMap();
const assemblyName='F40 / detachable Fruita display registration';

// The small Blender export is self-contained and loaded by the scene only
// after it selects the high-detail Fruita F40.
function unpack(encoded,bytes){
 const stream=atob(encoded),out=new Uint8Array(bytes);
 let read=0,write=0;
 while(read<stream.length){
  const token=stream.charCodeAt(read++);
  if(token<128){
   for(let i=0;i<=token;i++)out[write++]=stream.charCodeAt(read++);
  }else{
   const distance=stream.charCodeAt(read++)|(stream.charCodeAt(read++)<<8);
   let from=write-distance;
   for(let i=0;i<(token&127)+3;i++)out[write++]=out[from++];
  }
 }
 if(write!==bytes)throw Error('F40 registration asset length differs');
 return new DataView(out.buffer);
}

function prepare(T){
 const [assemblies,[width,height,image]]=plate;
 const bytes=unpack(image,width*height*4);
 const texture=new T.DataTexture(new Uint8Array(bytes.buffer),width,height,T.RGBAFormat);
 texture.name='F40 / baked Utah plate print';
 texture.colorSpace=T.SRGBColorSpace;
 texture.magFilter=T.LinearFilter;
 texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;
 texture.anisotropy=4;
 texture.needsUpdate=true;
 return assemblies.map(([name,metalness,roughness,clearcoat,count,indices,packed,index])=>{
  const vertices=unpack(packed,count*12),triangles=unpack(index,indices*2);
  const position=new Float32Array(count*3),normal=new Int8Array(count*3),color=new Uint8Array(count*3);
  const faces=new Uint16Array(indices);
  for(let i=0;i<count;i++){
   for(let c=0;c<3;c++){
    position[i*3+c]=vertices.getInt16(i*12+c*2,true)*.00001;
    normal[i*3+c]=vertices.getInt8(i*12+6+c);
    color[i*3+c]=vertices.getUint8(i*12+9+c);
   }
  }
  for(let i=0;i<indices;i++)faces[i]=triangles.getUint16(i*2,true);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new T.BufferAttribute(color,3,true));
  geometry.setIndex(new T.BufferAttribute(faces,1));
  geometry.computeBoundingSphere();
  const printed=name==='Thin screened and reflective face';
  if(printed){
   const uv=new Float32Array(count*2);
   for(let i=0;i<count;i++){
    uv[i*2]=.5-position[i*3]/.2888;
    uv[i*2+1]=.5+position[i*3+1]/.1364;
   }
   geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  }
  const material=new T.MeshPhysicalMaterial({
   name,metalness,roughness,clearcoat,clearcoatRoughness:.29,
   vertexColors:true,envMapIntensity:.74,map:printed?texture:null
  });
  return {geometry,material};
 });
}

export function mountFruitaPlate(T,car){
 if(car?.model!=='f40')return null;
 const coachwork=car.root.getObjectByName('f40 | coachwork');
 if(!coachwork)return null;
 const installed=coachwork.getObjectByName(assemblyName);
 if(installed)return installed;
 if(!cache.has(T))cache.set(T,prepare(T));
 const mount=new T.Group();
 mount.name=assemblyName;
 mount.position.set(0,.654,-2.124);
 mount.rotation.x=-.022;
 for(const {geometry,material} of cache.get(T)){
  const mesh=new T.Mesh(geometry,material);
  mesh.name=material.name;
  mesh.receiveShadow=true;
  mount.add(mesh);
 }
 coachwork.add(mount);
 return mount;
}

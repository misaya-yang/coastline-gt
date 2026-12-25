// Metre-scale assembly for fixed works. Local X points across the road and
// Z along it. All offsets go through the same curve as the collision model.
import {terrainTile,canLoadCoastal} from '../coastal-scans.mjs';

export function station(track,s,d=0){
 const {x,y,z,yaw}=track.sample(s);
 return [x+d*Math.cos(yaw),y,z-d*Math.sin(yaw)];
}
export function frame([x,y,z],yaw){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return (u,v,w)=>[x+c*u+s*w,y+v,z+c*w-s*u];
}
export function seeded(n){
 return ()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296);
}

const surfaces={
 steel:['haruna-architecture/oxide-color.webp',1.86,.82],
 masonry:['haruna-masonry/volcanic-color.webp',2.75,.65],
 wood:['bayin/shelter-timber.webp',3.67,.68],
 base:['regions/bedrock-albedo.webp',2.45,.72],
};
function finish(T,kind,wet,low,loads){
 const satin=kind==='steel'||kind==='zinc',glass=kind==='glass';
 const material=new T.MeshStandardMaterial({
  name:'Civil engineering / '+kind,
  roughness:glass?.16:satin?(wet?.39:.64):(wet?.73:.92),
  metalness:glass?.35:satin?.39:.02,envMapIntensity:glass?1.25:satin?.68:.45
 });
 if(!canLoadCoastal()||!surfaces[kind])return material;
 const [file,metres,amount]=surfaces[kind];
 const oxide=kind==='steel'&&!low;
 loads.push(Promise.all([terrainTile(T,file),
  oxide?terrainTile(T,'haruna-architecture/oxide-rough.webp',false):null,
  oxide?terrainTile(T,'haruna-architecture/oxide-normal.webp',false):null
 ]).then(([map,rough,bump])=>{
  if(oxide){
   material.roughnessMap=rough;material.roughness=wet?.62:.93;
   material.normalMap=bump;material.normalScale.setScalar(.39);
  }
  material.map=map;
  material.customProgramCacheKey=()=> 'regional-infrastructure/'+kind;
  material.onBeforeCompile=sh=>{
   // A 14 m girder and a 28 cm flange must not stretch a single 0..1 UV
   // sheet over their whole span. Recover individual lengths from the basis.
   sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   #if defined(USE_INSTANCING) && defined(USE_MAP)
    vec3 lengths=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec2 sheet=abs(normal.x)>.7?lengths.zy:(abs(normal.y)>.7?lengths.xz:lengths.xy);
    vMapUv=uv*sheet/${metres.toFixed(3)}+instanceMatrix[3].xz*.13;
    #ifdef USE_ROUGHNESSMAP
     vRoughnessMapUv=vMapUv;
    #endif
    #ifdef USE_NORMALMAP
     vNormalMapUv=vMapUv;
    #endif
   #endif`);
   sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`
    vec3 scannedWork=texture2D(map,vMapUv).rgb;
    float wearLuma=dot(scannedWork,vec3(.2126,.7152,.0722));
    vec3 patina=mix(vec3(1.),scannedWork/max(.031,wearLuma),.39);
    diffuseColor.rgb*=mix(vec3(1.),patina*clamp(.32+wearLuma*3.04,.42,1.52),${amount.toFixed(3)});`);
  };
  material.needsUpdate=true;
 }).catch(()=>{console.warn('Weathering unavailable for '+kind);}));
 return material;
}

export function workshop(T,root,{track,ground,low,wet}){
 const pose=new T.Object3D(),yAxis=new T.Vector3(0,1,0),vec=new T.Vector3();
 const cross=new T.Vector3(),up=new T.Vector3(),basis=new T.Matrix4();
 const batches=new Map(),materials=new Map(),forms=new Map(),loads=[];
 const paint=new T.Color();
 function stamp(kind,tint,form){
  const key=kind+'/'+form;
  if(!batches.has(key))batches.set(key,{kind,form,pieces:[]});
  pose.updateMatrix();
  batches.get(key).pieces.push([pose.matrix.clone(),tint]);
 }
 function block(kind,tint,p,w,h,d,yaw=0,roll=0,pitch=0){
  pose.position.fromArray(p);pose.scale.set(w,h,d);pose.rotation.set(pitch,yaw,roll,'YXZ');
  stamp(kind,tint,'plate');
 }
 function beam(kind,tint,a,b,size,depth=size,round=false){
  vec.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const len=vec.length();if(len<.00001)return;
  pose.position.fromArray(a).addScaledVector(vec,.5);
  pose.scale.set(size,len,depth);
  vec.normalize();cross.crossVectors(yAxis,vec);
  if(cross.lengthSq()<1e-8)pose.quaternion.setFromUnitVectors(yAxis,vec);
  else {
   cross.normalize();up.crossVectors(cross,vec);
   pose.quaternion.setFromRotationMatrix(basis.makeBasis(cross,vec,up));
  }
  stamp(kind,tint,round?'round':'plate');
 }
 function pad([x,y,z],width,depth,yaw,colour=0x908d82){
  const F=frame([x,y,z],yaw);
  let bottom=y;
  for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
   const q=F(u*width,0,v*depth);
   bottom=Math.min(bottom,ground(q[0],q[2])-.32);
  }
  // Foundations wholly inside the hillside have no exposed volume. A zero
  // scale is singular for instance normals and glTF TRS decomposition.
  if(y-bottom>.0001)block('base',colour,[x,(y+bottom)/2,z],width,y-bottom,depth,yaw);
 }
 function complete(){
  for(const [key,{kind,form,pieces}] of batches){
   if(!materials.has(kind))materials.set(kind,finish(T,kind,wet,low,loads));
   if(!forms.has(form))forms.set(form,form==='round'?new T.CylinderGeometry(.5,.5,1,low?6:10):new T.BoxGeometry());
   const mesh=new T.InstancedMesh(forms.get(form),materials.get(kind),pieces.length);
   mesh.name=root.name+' / '+key;
   for(const [i,[matrix,colour]] of pieces.entries()){
    mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,paint.setHex(colour));
   }
   mesh.castShadow=kind!=='wire'&&kind!=='glass';
   mesh.receiveShadow=true;
   mesh.computeBoundingSphere();
   root.add(mesh);
  }
  return Promise.all(loads);
 }
 return {T,root,track,ground,low,wet,block,beam,pad,complete};
}

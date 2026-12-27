import {fadeStandShadow} from '../render/sun-shadow.mjs';

// Some asset packs reuse the same material for several independent draws.
// Bind its program once, even when a second stand consumes that pack.
const boundMaterials=new WeakMap();
const drawViews=new WeakMap();

// The driver, not a reflection camera, owns the live instance lists. Distance
// is measured at the root in metres, so the stem, every leaf and the cast
// shadow agree. Adjacent tiers use the same two distances and complementary
// coverage tests. Never alpha-blend the crowns or write transparent depth.
function coverMaterial(material,eye){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 const sprays=material.alphaTest>0;
 material.customProgramCacheKey=()=>key+(sprays?'|stand-shoots':'|stand-band');
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.standEye=eye;
  shader.vertexShader=`uniform vec3 standEye;
   attribute vec4 standBand;
   flat out vec2 standScreen;
   ${sprays?'out float standLeaf;':''}
  `+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   standScreen=vec2(0.,1.);
   ${sprays?`// A continuous rank on each leaf surface moves with the branch.
    // Screen stippling on a black silhouette against sky looks like static.
    uint leafVertex=uint(gl_VertexID)*1597334677u;
    leafVertex=(leafVertex^(leafVertex>>16u))*2246822519u;
    standLeaf=float(leafVertex>>8u)*(1./16777216.);`:''}
   // Mirror and wet-film passes repack matrices in a different order.
   // They retain the actual silhouette without indexing the driver's list.
   if(standBand.z>0. && distance(cameraPosition,standEye)<.01){
    #ifdef USE_INSTANCING
     float rangeToRoot=distance((modelMatrix*instanceMatrix[3]).xz,standEye.xz);
    #else
     float rangeToRoot=distance(modelMatrix[3].xz,standEye.xz);
    #endif
     if(standBand.y>0.)standScreen.x=1.-smoothstep(standBand.x,standBand.y,rangeToRoot);
     standScreen.y=1.-smoothstep(standBand.z,standBand.w,rangeToRoot);
     if(standScreen.x>=standScreen.y)gl_Position=vec4(2.,2.,2.,1.);
   }`);
  shader.fragmentShader=(sprays?'in float standLeaf;\n':'')+'flat in vec2 standScreen;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   if(standScreen.x>0.||standScreen.y<1.){
    ${sprays?'float screenThreshold=smoothstep(0.,1.,standLeaf);':`
    // Solid trunks and buildings share a complementary, stable pixel mask.
    uvec2 xy=uvec2(gl_FragCoord.xy);
    uint index=xy.x*1597334677u+xy.y*3812015801u;
    index=(index^(index>>16u))*2246822519u;
    float screenThreshold=float(index>>8u)*(1./16777216.);`}
    if(screenThreshold<standScreen.x||screenThreshold>=standScreen.y)discard;
   }`);
 };
 material.needsUpdate=true;
}

// A packaged geometry can be shared between species, tiers or tiled passes.
// Keep differently ordered instance lists separate without copying vertex data.
function bindGeometry(T,mesh,bands,privateView){
 const source=mesh.geometry;
 if(source.attributes.standBand===bands)return;
 if(privateView||source.hasAttribute('standBand')){
  // Repeated habitats with the same window keep a single geometry and
  // binding state per family, including when the source is also used bare.
  if(!drawViews.has(bands))drawViews.set(bands,new WeakMap());
  const group=drawViews.get(bands);
  let view=group.get(source);
  if(!view){
   view=new T.BufferGeometry();
   view.name=source.name;
   view.setIndex(source.index);
   for(const [name,attribute] of Object.entries(source.attributes))view.setAttribute(name,attribute);
   view.boundingBox=source.boundingBox;
   view.boundingSphere=source.boundingSphere;
   view.setDrawRange(source.drawRange.start,source.drawRange.count);
   view.groups=source.groups;
   view.userData=source.userData;
   group.set(source,view);
  }
  mesh.geometry=view;
 }
 mesh.geometry.setAttribute('standBand',bands);
 mesh.userData.standBand=true;
 if(mesh.castShadow)fadeStandShadow(T,mesh);
}

export function standTransitions(T){
 const eye={value:new T.Vector3()},eyes=new Set([eye]),constants=new Map();
 let forwardX=0,forwardZ=0,lead=0;
 function prepare(camera,pose){
  for(const target of eyes)target.value.copy(camera.position??camera);
  const speed=pose?.speed||0,yaw=pose?.yaw||0;
  // Prime the next buckets up to 90 ms early. This changes residency only,
  // never the visible switch point or the rear-view/off-road envelope.
  forwardX=Math.sin(yaw)*speed;
  forwardZ=Math.cos(yaw)*speed;
  lead=Math.min(6,Math.abs(speed)*.09);
 }
 function ahead(x,z){
  return (x-eye.value.x)*forwardX+(z-eye.value.z)*forwardZ>0?lead:0;
 }
 function bind(draws,existing,privateView=false){
  const bands=existing??new T.InstancedBufferAttribute(new Float32Array(draws[0].instanceMatrix.count*4),4).setUsage(T.DynamicDrawUsage);
  for(const mesh of draws){
   const attached=boundMaterials.get(mesh.material);
   if(attached)eyes.add(attached);
   else{
    coverMaterial(mesh.material,eye);
    boundMaterials.set(mesh.material,eye);
   }
   bindGeometry(T,mesh,bands,privateView);
  }
  return bands;
 }
 function fixed(draws,x,y,z,w,privateView=false){
  // One divisor covers an entire homogeneous species/lod. No per-frame
  // allocation, copying or attribute upload is needed for these windows.
  const key=[x,y,z,w].join('/');
  if(!constants.has(key))constants.set(key,new T.InstancedBufferAttribute(new Float32Array([x,y,z,w]),4,false,65535));
  return bind(draws,constants.get(key),privateView);
 }
 return {prepare,ahead,bind,fixed};
}

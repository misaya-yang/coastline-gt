import {reflectionTiles} from './reflector-terrain.mjs';
import {exteriorSurface} from '../vehicles/exterior.mjs';
// A moving, linear HDR reflection for enamel and glazing. Keep the diffuse
// irradiance and high-roughness PMREM lobes of the photographic sky. Render
// one cube face at a time and only after moving, with the vehicle excluded.
export function localReflections(T,renderer,scene,car,{regional=false,woodland=false,ultra=false}={}){
 const size=ultra?256:regional&&!woodland?128:192;
 const rt=new T.WebGLCubeRenderTarget(size,{
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
  generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
 });
 rt.texture.name=regional?'Local environment / enamel and glass':'Moving canyon reflection';
 const cube=new T.CubeCamera(.35,4450,rt);
 cube.coordinateSystem=renderer.coordinateSystem;
 cube.updateCoordinateSystem();
 const materials=new Set();
 // Reuse the cube, terrain visibility set and layer registrations across
 // car switches. A new driver changes only which surfaces sample this cube.
 const linked=new WeakSet();
 function bind(next,materials){
  next.root.traverse(o=>{
   if(!o.isMesh)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(m?.isMeshStandardMaterial&&(regional?exteriorSurface(next.model,m):m.clearcoat>.08||m.roughness<.45))materials.add(m);
   }
  });
  for(const m of materials){
   if(linked.has(m))continue;
   linked.add(m);
   const old=m.onBeforeCompile,key=m.customProgramCacheKey();
   const guardPaint=next.model==='f40'&&exteriorSurface(next.model,m)==='paint';
   // Fall back to the sky lobe for a non-finite half-float probe tap.
   const probeFallback=guardPaint?'if(any(isnan(local))||any(isinf(local)))local=envMapColor.rgb*max(.45,envMapIntensity);':'';
   m.onBeforeCompile=function(s,r){
    old.call(this,s,r);
    s.uniforms.mesaProbe={value:rt.texture};
    // Height atmosphere may already have expanded the envmap chunk.
    s.fragmentShader='uniform highp samplerCube mesaProbe;\n'+s.fragmentShader
     .replace('#include <envmap_physical_pars_fragment>',T.ShaderChunk.envmap_physical_pars_fragment)
     .replace('return envMapColor.rgb * envMapIntensity;',`
        float blur=clamp(log2(1.+roughness*roughness*${ultra?'150.':'75.'}),0.,7.);
        vec3 local=textureLod(mesaProbe,reflectVec,blur).rgb;
        ${probeFallback}
        float closeLobe=${regional?'.79*(1.-smoothstep(.18,.48,roughness))':'1.-smoothstep(.22,.60,roughness)'};
        // The live capture is scene-linear. Only the diffuse probe carries
        // the global skylight intensity adjustment.
        envMapColor.rgb=mix(envMapColor.rgb,local/max(.45,envMapIntensity),closeLobe);
        return envMapColor.rgb * envMapIntensity;`);
   };
   m.customProgramCacheKey=()=>key+'|mesa-moving-probe'+(guardPaint?'|f40-finite-paint':'');m.needsUpdate=true;
  }
 }
 function setCar(next){car=next;materials.clear();bind(next,materials);}
 function prepareCar(next){bind(next,new Set());}
 setCar(car);
 // The observer keeps the upright cliff sections. The 192px probe
 // resolves the co-located height field and nearby scans in their place.
 const detail=[],hidden=[];
 const terrain=regional?null:reflectionTiles(scene);
 if(regional){
  // One extra visibility bit limits the reflected world to surfaces large
  // enough to read on a 128-pixel face. Preserve layer 0 and its LOD flags.
  const probeLayer=27;
  cube.layers.set(probeLayer);
  for(const camera of cube.children)camera.layers.set(probeLayer);
  scene.traverse(o=>{
   if(o.isLight){o.layers.enable(probeLayer);return;}
   if(!o.isMesh||!o.layers.isEnabled(0)||o.isSprite||o.isPoints||o.material?.transparent)return;
   const m=o.material;
   if(materials.has(m)||Array.isArray(m)&&m.some(item=>materials.has(item)))return;
   if(o.isInstancedMesh&&o.geometry.attributes.position?.count>(ultra?6400:3600)&&
      !o.name.startsWith('Alder canopy /')&&!(woodland&&m?.userData?.harunaCanopy))return;
   if(!o.isInstancedMesh&&o.renderOrder>-9800){
    const g=o.geometry;
    if(!g.boundingSphere)g.computeBoundingSphere();
    if(g.boundingSphere.radius<(ultra?.95:1.8))return;
   }
   o.layers.enable(probeLayer);
  });
 }else scene.traverse(o=>{if(o.userData.mesaDetail)detail.push(o);});
 let face=0,lastCover=0,refreshFaces=0;
 const order=[0,1,4,5,0,1,2,4,5,3];
 const last=new T.Vector3(Infinity,Infinity,Infinity);
 function reset(){last.set(Infinity,Infinity,Infinity);}
 function update(pose,scale){
  const root=car.root;
  if(!root.visible||!materials.size)return;
  const delta=(last.x-pose.x)**2+(last.z-pose.z)**2;
  const step=ultra?.74:regional?(scale<.88?3.8:1.58):(scale<.8?2.2:.94);
  // Passing cloud can change the reflection even at a standstill.
  // Cycle single faces instead of recapturing the whole cube at once.
  if(Math.abs((pose.cloudCover??0)-lastCover)>.058||lastCover&&pose.cloudCover===0){
   lastCover=pose.cloudCover??0;refreshFaces=order.length;
  }
  if(delta<step*step&&!refreshFaces)return;
  if(refreshFaces)refreshFaces--;
  last.set(pose.x,pose.y+1.12,pose.z);
  cube.position.copy(last);cube.updateMatrixWorld(true);
  const current=renderer.getRenderTarget(),shadow=renderer.shadowMap;
  const auto=shadow.autoUpdate,due=shadow.needsUpdate;
  try{
   shadow.autoUpdate=false;shadow.needsUpdate=false;
   root.visible=false;
   terrain?.begin();
   for(const part of detail)if(part.visible){part.visible=false;hidden.push(part);}
   if(delta>22**2)cube.update(renderer,scene);
   else{
    const index=order[face];face=(face+1)%order.length;
    renderer.setRenderTarget(rt,index);renderer.render(scene,cube.children[index]);
   }
  }finally{
   terrain?.end();
   for(const part of hidden)part.visible=true;
   hidden.length=0;
   root.visible=true;shadow.autoUpdate=auto;shadow.needsUpdate=due;
   renderer.setRenderTarget(current);
  }
 }
 // The wet-road resolve borrows this texture after the cube update.
 // Its ownership and render budget stay with the car.
 return {reset,update,setCar,prepareCar,size,get localSky(){return materials.size?rt.texture:null;},dispose(){rt.dispose();materials.clear();}};
}

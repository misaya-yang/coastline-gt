/** Keep the directional light's projected texel grid stationary as the car moves.
 * Snap in the light's right/up plane. Snapping world X/Z shears on graded roads.
 * The small forward lead covers the next bend without dropping the player's tail. */
export function followSun(T,sun,direction){
 const key=direction.clone().normalize();
 const right=new T.Vector3(0,1,0).cross(key).normalize();
 const up=new T.Vector3().crossVectors(key,right).normalize();
 const focus=new T.Vector3(),last=new T.Vector3(Infinity,Infinity,Infinity);
 return camera=>{
  const {camera:ortho,mapSize}=sun.shadow;
  const dx=(ortho.right-ortho.left)/mapSize.x,dy=(ortho.top-ortho.bottom)/mapSize.y;
  if(camera.getWorldDirection)camera.getWorldDirection(focus).multiplyScalar(13);
  else focus.set(0,0,0);
  focus.add(camera.position);
  const x=Math.round(focus.dot(right)/dx)*dx,y=Math.round(focus.dot(up)/dy)*dy;
  const z=Math.round(focus.dot(key)/4)*4;
  if(last.x===x&&last.y===y&&last.z===z)return;
  last.set(x,y,z);
  sun.target.position.copy(right).multiplyScalar(x).addScaledVector(up,y).addScaledVector(key,z);
  sun.position.copy(sun.target.position).addScaledVector(key,124);
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
 };
}

// The site survey covers distant structures. Reserve the moving depth pass
// for the wheel arches, posts and individual branches nearest the observer.
export function focusSun(terrain,track,weather,ultra=false){
 const shadow=terrain.sun.shadow;
 const clear=weather==='clear',night=track.circuitId==='akina'&&!track.day;
 const size=ultra?(clear&&!night?4096:3072):clear&&!night?2048:1536,extent=clear?38:44;
 shadow.mapSize.set(size,size);
 Object.assign(shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent});
 shadow.camera.updateProjectionMatrix();
 shadow.normalBias=1.05*(2*extent/size);
 shadow.bias=-.000152;
 shadow.intensity=clear?1:.49;
 shadow.needsUpdate=true;
}

// Direct rendering has no baked sky atlas. Keep its moving shadow footprint
// as soft as the surveyed path, including the depth cut on a low sun. The
// rounded overlap spans ~14 m on the 76 m key, ending inside the PCF border.
// A foliage shader may already have expanded Three's lighting loop.
export function softenSunBoundary(T,source){
 const intensity='directionalLightShadow.shadowIntensity,';
 const expanded=source.replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin);
 if(!expanded.includes(intensity))return source;
 return `
 float localShadowWeight(vec4 coord){
   vec3 d=abs(coord.xyz/coord.w-.5);
   float edge=max(max(d.x,d.y),.82*length(d.xy));
   return (1.-smoothstep(.312,.491,edge))*(1.-smoothstep(.409,.493,d.z));
 }
 `+expanded.replace(intensity,
  'directionalLightShadow.shadowIntensity*localShadowWeight(vDirectionalShadowCoord[ i ]),');
}

// The production cars have single-skin fenders, grilles and roofs. Back-face
// only depth rendering opens holes in their silhouettes when viewed from above.
export function closeCoachwork(T,car){
 car.root.traverse(part=>{
  if(!part.isMesh||!part.castShadow)return;
  for(const material of Array.isArray(part.material)?part.material:[part.material]){
   if(material&&!material.transparent)material.shadowSide=T.DoubleSide;
  }
 });
}

// A tree can be outside the eye's near LOD while its long shadow is already
// across the bonnet. Resolve the same approach band in the *caster* pass.
// All leaves in one light texel share a threshold: multiple layers of needles
// should not turn a partly arriving crown into a fully opaque shadow.
export function fadeStandShadow(T,mesh){
 if(!mesh.castShadow||!mesh.isInstancedMesh||!mesh.geometry.hasAttribute('standBand'))return;
 const original=mesh.customDepthMaterial;
 if(original?.userData.standShadow)return;
 const depth=original?original.clone():new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
 const previous=original?.onBeforeCompile,oldKey=(original??depth).customProgramCacheKey();
 const eye={value:new T.Vector4()};
 depth.userData.standShadow=true;
 depth.customProgramCacheKey=function(){return this===depth?oldKey+'|stand-shadow':oldKey;};
 depth.onBeforeCompile=function(shader,renderer){
  previous?.call(this,shader,renderer);
  // The all-course sky survey clones custom cutouts for a different list
  // of instances. It has neither the live stand order nor a driving eye.
  if(this!==depth)return;
  shader.uniforms.standShadowEye=eye;
  const common='uniform vec4 standShadowEye;\n';
  shader.vertexShader=common+'flat out float standCoverage;\nattribute vec4 standBand;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   vec2 trunk=(modelMatrix*instanceMatrix[3]).xz;
   standCoverage=standBand.z>0.?1.-smoothstep(standBand.z,standBand.w,distance(trunk,standShadowEye.xy)):1.;
   if(standCoverage<=0.)gl_Position=vec4(2.,2.,2.,1.);`);
  shader.fragmentShader=common+'flat in float standCoverage;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   if(standCoverage<1.){
    // Three's soft-PCF kernel interpolates adjacent 3x3 windows. Give
    // each window all nine ranks and stagger arrivals inside each ninth.
    vec2 cell=mod(floor(gl_FragCoord.xy)+standShadowEye.zw,48.);
    float rank=mod(dot(mod(cell,3.),vec2(5.,15.)),9.);
    float phase=fract(52.982*fract(dot(cell,vec2(.06711056,.00583715))));
    float threshold=(rank+phase)/9.;
    if(standCoverage<=threshold)discard;
   }`);
 };
 const before=mesh.onBeforeShadow;
 mesh.onBeforeShadow=function(renderer,object,camera,light,geometry,material,group){
  before.call(this,renderer,object,camera,light,geometry,material,group);
  // Translate the dither by the same signed whole-texel motion as followSun.
  // Without this offset a fixed branch sparkles on every moving frame.
  const view=light.matrixWorldInverse.elements,projection=light.projectionMatrix.elements;
  const target=renderer.getRenderTarget(),at=camera.matrixWorld.elements;
  eye.value.set(at[12],at[14],
   Math.round(-.5*target.width*(projection[0]*view[12]+projection[12]))%48,
   Math.round(-.5*target.height*(projection[5]*view[13]+projection[13]))%48);
 };
 mesh.customDepthMaterial=depth;
}

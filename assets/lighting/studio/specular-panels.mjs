// Finite radiance cards for the photography rig, in metres. The distant
// probe keeps the room bounce. Only the close strip lights need parallax.
const cards=[
 {center:[-.37,4.62,.82],across:[1,0,0],along:[0,0,1],half:[3.64,.45],light:[2.56,2.70,2.79]},
 {center:[4.72,1.47,-1.30],across:[0,-.066,.99782],along:[0,.99782,.066],half:[5.43,.375],light:[1.92,1.83,1.69]},
 {center:[-4.94,1.55,.86],across:[0,-.044,-.99903],along:[0,.99903,-.044],half:[5.09,.365],light:[1.52,1.58,1.66]},
];

const glsl=values=>`vec${values.length}(${values.map(n=>n.toFixed(5)).join(',')})`;
const emitters=cards.map(card=>`studioCard(P,R,roughness,${glsl(card.center)},${glsl(card.across)},${glsl(card.along)},${glsl(card.half)})*${glsl(card.light)}`);
const finiteLights=`
 varying vec3 studioSurfacePoint;
 float studioCard(vec3 p,vec3 r,float roughness,vec3 center,vec3 u,vec3 v,vec2 radius){
   vec3 axis=cross(u,v);
   float ray=dot(r,axis);
   // Match the fabric diffuser on the actual overhead rig. Integrate the
   // finite angular width of the light and the projected pixel footprint
   // before the clearcoat BRDF. No temporal dither or screen-space decal.
   float t=dot(center-p,axis)/min(-.035,ray);
   vec3 hit=p+clamp(t,0.,18.)*r-center;
   vec2 coords=vec2(dot(hit,u),dot(hit,v));
   vec2 pixel=min(fwidth(coords)*.66,radius*.72);
   if(ray>=-.035||t<=0.||t>18.)return 0.;
   float width=.042+t*(.009+.54*roughness*roughness);
   vec2 blur=sqrt(pixel*pixel+width*width);
   vec2 d=abs(coords)/radius;
   vec2 k=blur/radius;
   // The side scrims are feathered toward the floor. Long edges taper
   // with the distance to the nearer lamp instead of a uniform rectangle.
   float position=coords.y/radius.y;
   float fade=mix(.92,.45,smoothstep(-1.,.78,position));
   vec2 overlap=1.-smoothstep(max(vec2(0.),vec2(.76,1.-fade)-k),1.+k,d);
   float softCentre=.56+.44*exp(-2.8*d.y*d.y);
   float barn=.74+.26*(1.-min(1.,d.x*d.x));
   float energy=radius.y/(radius.y+blur.y*1.18);
   return overlap.x*overlap.y*energy*softCentre*barn*smoothstep(.034,.27,-ray);
 }
 vec3 studioNearRadiance(vec3 P,vec3 R,float roughness){
   if(roughness>.68)return vec3(0.);
   return (${emitters.join('+')})*(1.-smoothstep(.51,.68,roughness));
 }`;

export function studioCeilingStrip(T) {
 const {center,half,light}=cards[0];
 const diffuser=new T.ShaderMaterial({
  uniforms:{radiance:{value:new T.Color(...light).multiplyScalar(.72)}},
  vertexShader:`varying vec2 panelUV;
   void main(){panelUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 panelUV;
   uniform vec3 radiance;
   void main(){
    vec2 edge=1.-abs(panelUV*2.-1.);
    float scrim=.05+.95*smoothstep(0.,.44,edge.y)*smoothstep(0.,.15,edge.x);
    gl_FragColor=vec4(radiance*scrim,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
 });
 const plane=new T.Mesh(new T.PlaneGeometry(half[0]*2,half[1]*2).rotateX(Math.PI*.5),diffuser);
 plane.position.fromArray(center);
 plane.name='Showroom / transverse strip diffuser';
 return plane;
}

export function createStudioSpecular(T) {
 const materials=new Map();
 const probeShader=T.ShaderChunk.envmap_physical_pars_fragment.replace(
  'return envMapColor.rgb * envMapIntensity;',
  'return (envMapColor.rgb+studioNearRadiance(studioSurfacePoint,reflectVec,roughness))*envMapIntensity;');
 // Directional fixtures still expose forms and cast shadows. Their punctual
 // reflection is reduced so the resolved diffuser carries the highlight.
 const physicalShader=T.ShaderChunk.lights_physical_pars_fragment
  .replace('clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat',
   'clearcoatSpecularDirect += .24 * ccIrradiance * BRDF_GGX_Clearcoat')
  .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX',
   'reflectedLight.directSpecular += .42 * irradiance * BRDF_GGX');

 function retire(material) {
  const entry=materials.get(material);
  if(!entry)return;
  if(material.onBeforeCompile===entry.compile){
   material.onBeforeCompile=entry.previous;
   material.customProgramCacheKey=entry.key;
   material.needsUpdate=true;
  }
  material.removeEventListener('dispose',entry.release);
  materials.delete(material);
 }
 function install(material) {
  if(!material?.isMeshStandardMaterial)return;
  if(materials.get(material)?.compile===material.onBeforeCompile)return;
  retire(material);
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey,baseKey=material.customProgramCacheKey();
  if(baseKey.includes('|studio-finite-radiance'))return;
  function compile(shader,renderer) {
   previous.call(this,shader,renderer);
   if(shader.vertexShader.includes('varying vec3 studioSurfacePoint;'))return;
   shader.vertexShader=shader.vertexShader.replace('#include <common>',
     '#include <common>\nvarying vec3 studioSurfacePoint;')
    .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
     vec4 studioPoint=vec4(transformed,1.);
     #ifdef USE_BATCHING
       studioPoint=batchingMatrix*studioPoint;
     #endif
     #ifdef USE_INSTANCING
       studioPoint=instanceMatrix*studioPoint;
     #endif
     studioSurfacePoint=(modelMatrix*studioPoint).xyz;`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',`${finiteLights}\n${probeShader}`)
    .replace('#include <lights_physical_pars_fragment>',physicalShader);
  }
  const release=()=>retire(material);
  materials.set(material,{compile,release,previous,key});
  material.addEventListener('dispose',release);
  material.onBeforeCompile=compile;
  material.customProgramCacheKey=()=>baseKey+'|studio-finite-radiance';
  material.needsUpdate=true;
 }
 function mount(root) {
  root?.traverse(object=>{
   if(!object.isMesh)return;
   if(Array.isArray(object.material))for(const material of object.material)install(material);
   else install(object.material);
  });
 }
 function dispose(){for(const material of materials.keys())retire(material);}
 return {mount,dispose};
}

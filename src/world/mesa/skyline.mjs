// The car's short-range shadow camera follows the driver. This texture carries
// the height of the distant canyon's shadow at each XZ, even for a moving
// receiver. One vertex lookup. Do not darken skylight in the rock's umbra.
export function skylineMask(T,level,low=false){
 const n=low?512:1024,step=1024/n,data=new Uint16Array(n*n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  data[j*n+i]=T.DataUtils.toHalfFloat(level((i+.5)*step-512,(j+.5)*step-512));
 }
 const map=new T.DataTexture(data,n,n,T.RedFormat,T.HalfFloatType);
 map.name='Fruita / elevation of the sunlit boundary';
 map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
 const installed=new WeakSet();
 return (scene,fieldMaterial)=>{
  function apply(m){
   if(!m?.isMeshStandardMaterial||m===fieldMaterial||installed.has(m))return;
   installed.add(m);
   const key=m.customProgramCacheKey(),compile=m.onBeforeCompile;
   m.customProgramCacheKey=()=>key+'|mesa-sun-visibility';
   m.onBeforeCompile=function(s,r){
    compile.call(this,s,r);
    s.uniforms.mesaHorizon={value:map};
    s.vertexShader='uniform highp sampler2D mesaHorizon;varying float mesaClearance;\n'+
     s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec3 mesaWorld=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
      vec2 mesaHorizonUV=mesaWorld.xz/1024.+.5;
      mesaClearance=mesaWorld.y-texture2D(mesaHorizon,mesaHorizonUV).r;`);
    s.fragmentShader='varying float mesaClearance;\n'+
     s.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
      float incoming=mix(.016,1.,smoothstep(-1.8,-.07,mesaClearance));
      reflectedLight.directDiffuse*=incoming;
      reflectedLight.directSpecular*=incoming;
      #ifdef USE_CLEARCOAT
       clearcoatSpecularDirect*=incoming;
      #endif`);
   };
   m.needsUpdate=true;
  }
  scene.traverse(o=>{
   if(Array.isArray(o.material))o.material.forEach(apply);
   else apply(o.material);
  });
 };
}

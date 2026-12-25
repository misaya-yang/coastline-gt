// Mortar, splash and damp carbonate stains use the actual scupper and
// downpipe spacing. Units are metres. Rain saturates the lower courses first.
export function watercourseMasonry(T,{width,yaw,wet,origin}){
 const stone=new T.MeshStandardMaterial({color:0xc2bea9,roughness:.92});
 stone.customProgramCacheKey=()=> 'liguria-culvert-water-v1';
 stone.onBeforeCompile=shader=>{
  shader.uniforms.bridgeCentre={value:new T.Vector3(...origin)};
  shader.uniforms.bridgeBasis={value:new T.Vector2(Math.cos(yaw),-Math.sin(yaw))};
  shader.uniforms.bridgeWet={value:wet?1:0};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
    uniform vec3 bridgeCentre;
    uniform vec2 bridgeBasis;
    varying vec2 ashlarPoint;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 localSpan=(modelMatrix*vec4(position,1.)).xyz-bridgeCentre;
    ashlarPoint=vec2(dot(localSpan.xz,bridgeBasis),localSpan.y);`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
   uniform float bridgeWet;
   varying vec2 ashlarPoint;`)
   .replace('#include <map_fragment>',`#include <map_fragment>
    float y=ashlarPoint.y;
    float x=ashlarPoint.x;
    float bay=mod(x+${(width/2).toFixed(3)},${width.toFixed(3)})-${(width/2).toFixed(3)};
    float roughBed=clamp(.5+dot(diffuseColor.rgb-vec3(.21),vec3(.6,.9,.21)),0.,1.);
    float stains=abs(mod(bay+.14*(roughBed-.5)+.029*sin(y*.91+x),5.88)-2.94);
    float pipe=abs(abs(bay)-${(width/2).toFixed(3)})+.19*(roughBed-.6);
    float discharge=1.-smoothstep(.05,.34,stains);
    discharge*=smoothstep(8.3,14.56,y+1.36*sin(7.42*floor(.5+x/5.88)));
    float damp=max(.68*discharge,.54*(1.-smoothstep(.03,.73,pipe)));
    float toe=1.-smoothstep(.24,2.85,y+.35*sin(3.1*x)+.79*(roughBed-.5));
    float shelter=smoothstep(14.35,15.09,y);
    float mineral=sin(.67*x+.41*y)+.69*sin(1.58*y-.14*x);
    diffuseColor.rgb*=vec3(.87,.925,.96)*(1.+.074*mineral)*(1.-.29*shelter);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.48,.50,.39),clamp(damp+.73*toe+.16*bridgeWet,0.,1.));`);
 };
 return stone;
}

// Vehicle-local optical layers. Each caller describes its own finish and
// millimetre dimensions. Rain and reflection probes keep their existing hooks.
const paintGrain=`
float opticalHash(vec3 p){
 p=fract(p*vec3(.1071,.1131,.0973));
 p+=dot(p,p.zyx+21.79);
 return fract((p.x+p.y)*p.z);
}
float opticalGrain(vec3 p){
 vec3 grid=floor(p),t=fract(p);
 t=t*t*(3.-2.*t);
 float s=mix(
  mix(mix(opticalHash(grid),opticalHash(grid+vec3(1,0,0)),t.x),
      mix(opticalHash(grid+vec3(0,1,0)),opticalHash(grid+vec3(1,1,0)),t.x),t.y),
  mix(mix(opticalHash(grid+vec3(0,0,1)),opticalHash(grid+vec3(1,0,1)),t.x),
      mix(opticalHash(grid+vec3(0,1,1)),opticalHash(grid+vec3(1,1,1)),t.x),t.y),t.z);
 vec3 w=fwidth(p);
 return mix(s,.5,smoothstep(.42,1.35,max(w.x,max(w.y,w.z))));
}
vec3 opticalBump(vec3 n,float height){
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 u=cross(dy,n),v=cross(n,dx);
 float det=dot(dx,u);
 return normalize(n*max(abs(det),1.e-10)-sign(det)*(dFdx(height)*u+dFdy(height)*v));
}
`;
export function opticalMaterial(material,key,parts,library=''){
 const previous=material.onBeforeCompile,cache=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>cache+'|vehicle-optics/'+key;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  const point='\nvarying vec3 opticPoint;';
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>'+point)
   .replace('#include <begin_vertex>','#include <begin_vertex>\nopticPoint=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>'+point+'\n'+library);
  for(const [chunk,addition] of Object.entries(parts)){
   const include='#include <'+chunk+'>';
   shader.fragmentShader=shader.fragmentShader.replace(include,chunk==='opaque_fragment'?
    addition+'\n'+include:include+'\n'+addition);
  }
 };
 return material;
}

export function layeredEnamel(material,key,{metal,rough,gloss,coat,flop,peel,skyKnee,skySpread,sillDust=0,solarSpread=0}){
 material.metalness=metal;
 material.roughness=rough;
 material.clearcoat=coat;
 material.clearcoatRoughness=gloss;
 // Pigment buried within the spray binder contributes a weaker, broad lobe.
 material.specularIntensity=.31;
 return opticalMaterial(material,key,{
  map_fragment:`
   float paintFilm=opticalGrain(opticPoint*vec3(18.1,24.5,11.4));
   float flakeDensity=opticalGrain(opticPoint*vec3(238.,243.,218.));
   float upwardPanel=smoothstep(.67,1.02,opticPoint.y);
   ${sillDust? `float sill=exp(-3.7*pow(opticPoint.z+.88,2.))*
     (1.-smoothstep(.202,.49,opticPoint.y))*smoothstep(.54,.91,abs(opticPoint.x));
   float deposits=${sillDust}*sill*(.43+.57*paintFilm);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.153,.114,.072),deposits);`:''}
  `,
  roughnessmap_fragment:`roughnessFactor+=(paintFilm-.5)*.04+(flakeDensity-.5)*.026;`,
  clearcoat_normal_fragment_maps:`
   #ifdef USE_CLEARCOAT
    float lacquer=opticalGrain(opticPoint*vec3(137.,165.,152.))-.5;
    clearcoatNormal=opticalBump(clearcoatNormal,lacquer*${peel}+
      (paintFilm-.5)*.00024*upwardPanel);
   #endif`,
  lights_physical_fragment:`
   float filmGlance=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.);
   material.diffuseColor*=mix(vec3(1.),vec3(${flop.join(',')}),filmGlance);
   #ifdef USE_CLEARCOAT
    material.clearcoatRoughness=clamp(material.clearcoatRoughness+
      (paintFilm-.49)*.053+.012*upwardPanel,.072,.34);
   #endif`,
  lights_fragment_maps:`
   #if defined(USE_ENVMAP) && defined(USE_CLEARCOAT)
    // The polished dielectric still sees the actual sky. Limit the footprint
    // of very bright broad reflections and keep the direct specular lobe.
    vec3 coatRay=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    float coatSky=smoothstep(-.056,.21,coatRay.y);
    float coatLevel=dot(clearcoatRadiance,vec3(.2126,.7152,.0722));
    float coatHigh=max(0.,coatLevel-${skyKnee});
    float coatResponse=min(coatLevel,${skyKnee})+coatHigh/(1.+${skySpread}*coatHigh);
    clearcoatRadiance*=mix(1.,coatResponse/max(.00001,coatLevel),coatSky);
   #endif`,
  ...(solarSpread?{lights_fragment_end:`
   #ifdef USE_CLEARCOAT
    // The grazing response of the polished film integrates a finite sun.
    float enamelSun=dot(clearcoatSpecularDirect,vec3(.2126,.7152,.0722));
    float enamelCrest=max(0.,enamelSun-.34);
    float filmSun=min(enamelSun,.34)+enamelCrest/(1.+${solarSpread}*enamelCrest);
    clearcoatSpecularDirect*=filmSun/max(.00001,enamelSun);
   #endif`
  }:{})
 },paintGrain);
}

export function laminatedGlazing(material,key,{
 color,opacity,rough,ior=1.52,weathering=.00012,rearDiffusion=0,solarSpread=0
}){
 material.color.setHex(color);
 material.metalness=0;
 material.clearcoat=0;
 material.ior=ior;
 material.opacity=opacity;
 material.roughness=rough;
 material.specularIntensity=.92;
 return opticalMaterial(material,key,{
  ...(rearDiffusion||solarSpread?{
   roughnessmap_fragment:`
   // The curved, heat-formed backlight is slightly less optically polished.
   float bentRear=(1.-smoothstep(-.63,-.34,opticPoint.z))*
     (1.-smoothstep(.44,.68,abs(opticPoint.x)));
   roughnessFactor+=bentRear*${rearDiffusion};`,
   lights_fragment_maps:`
   #ifdef USE_ENVMAP
    float paneL=dot(radiance,vec3(.2126,.7152,.0722));
    float panePeak=max(0.,paneL-.76);
    float roughPane=min(paneL,.76)+panePeak/(1.+1.22*panePeak);
    radiance*=mix(1.,roughPane/max(.00001,paneL),bentRear);
   #endif`
  }:{}),
  ...(solarSpread?{lights_fragment_end:`
   float paneSun=dot(reflectedLight.directSpecular,vec3(.2126,.7152,.0722));
   float glassCrest=max(0.,paneSun-.17);
   float diffusedSun=min(paneSun,.17)+glassCrest/(1.+${solarSpread}*glassCrest);
   reflectedLight.directSpecular*=mix(1.,diffusedSun/max(.00001,paneSun),bentRear);`
  } : {}),
  normal_fragment_maps:`
   float paneThickness=opticalGrain(opticPoint*vec3(14.7,13.2,21.8))-.5;
   normal=opticalBump(normal,paneThickness*${weathering});`,
  opaque_fragment:`
   // Normal transmission through the tint and the unpolarised Fresnel term
   // of a dielectric pane. Grazing rays obscure more of the cockpit.
   float paneCos=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   float innerCos=sqrt(1.-(1.-paneCos*paneCos)/(ior*ior));
   float reflectS=(paneCos-ior*innerCos)/(paneCos+ior*innerCos);
   float reflectP=(ior*paneCos-innerCos)/(ior*paneCos+innerCos);
   float paneReflectance=.5*(reflectS*reflectS+reflectP*reflectP);
   diffuseColor.a=min(.94,opacity+(1.-opacity)*paneReflectance);`
 },paintGrain);
}

export function forgedWheel(material,key,{radius,shoulder,color,finish,satin}){
 material.color.setHex(color);
 material.roughness=finish;
 material.envMapIntensity=.78;
 return opticalMaterial(material,key,{
  map_fragment:`
   float billetRadius=length(opticPoint.yz)/${radius};
   float xRim=abs(opticPoint.x);
   float machined=smoothstep(${shoulder},${shoulder+.062},billetRadius)*smoothstep(.067,.128,xRim);
   float barrel=smoothstep(.38,.72,billetRadius)*(1.-smoothstep(.033,.117,xRim));
   float cut=cos(billetRadius*2040.)*(1.-smoothstep(.27,2.5,fwidth(billetRadius)*2040.));
   diffuseColor.rgb*=.88+.15*machined-.34*barrel;`,
  roughnessmap_fragment:`roughnessFactor+=.17*barrel-${satin}*machined+.027*cut*machined;`,
  lights_fragment_end:`reflectedLight.indirectSpecular*=1.-.38*barrel;`
 });
}

export function tyreRubber(material,key,radius,{dust,sidewall,patchWidth}){
 return opticalMaterial(material,key,{
  map_fragment:`
   float tyreRadius=length(opticPoint.yz)/${radius};
   float tread=smoothstep(.872,.970,tyreRadius);
   float sideEdge=smoothstep(.065,.113,abs(opticPoint.x));
   float surfaceGrain=opticalGrain(opticPoint*vec3(167.,194.,182.));
   float molding=smoothstep(.854,.866,tyreRadius)*(1.-smoothstep(.872,.880,tyreRadius))*sideEdge;
   float treadAge=opticalGrain(opticPoint*vec3(53.,84.,69.));
   diffuseColor.rgb*=.82+.27*surfaceGrain+.105*molding;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${dust.join(',')}),
      tread*${sidewall}*(1.-${patchWidth}*sideEdge)*(.58+.42*treadAge));`,
  roughnessmap_fragment:`roughnessFactor+=.060*tread-.072*molding+.034*(surfaceGrain-.5);`,
  normal_fragment_maps:`normal=opticalBump(normal,(surfaceGrain-.5)*.00011+.00013*molding);`
 },paintGrain);
}

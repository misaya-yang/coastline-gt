import {portConcreteTextures,portSheetTextures,portEnamelTextures} from './region-light.mjs';

const industrialNoise=`
float eHash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float eNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(eHash(i),eHash(i+vec2(1,0)),f.x),
    mix(eHash(i+vec2(0,1)),eHash(i+1.),f.x),f.y);
}`;

// Project the measured 2 m finishes in the local axes of each building.
// The former world-space sum (x + z) squashed every diagonal span or turned
// it into a single stripe. Painted steel instead uses a blended seam on
// neighbouring faces so a vertical tank has no change at an axial boundary.
function weathering(T,name,{roughness,metalness=0,enamel=false,sheet=false,wet=false}){
  const mat=new T.MeshStandardMaterial({name,vertexColors:true,roughness,metalness,envMapIntensity:.69});
  let maps;
  mat.userData.scans=value=>{maps=value;mat.needsUpdate=true;};
  mat.customProgramCacheKey=()=>`estuary-coat-${Number(!!maps)}-${Number(enamel)}-${Number(sheet)}-${Number(wet)}`;
  mat.onBeforeCompile=shader=>{
    if(maps){
      shader.uniforms.estuaryAlbedo={value:maps[0]};
      shader.uniforms.estuaryFinish={value:maps[1]};
    }
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vEstuaryM, vEstuaryFace;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vEstuaryM=position;
      vEstuaryFace=normal;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec3 vEstuaryM, vEstuaryFace;
${maps?'uniform sampler2D estuaryAlbedo,estuaryFinish;':''}
${industrialNoise}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec3 em=vEstuaryM,ef=normalize(vEstuaryFace);
vec2 wall=vec2(abs(ef.x)>abs(ef.z)?em.z:em.x,em.y);
float upper=smoothstep(.50,.96,ef.y);
vec2 euv=abs(ef.y)>.67?em.xz:wall;
float wetting=eNoise(em.xz*.097+vec2(31.4,27.));
float heel=(1.-smoothstep(.02,2.6,em.y))*(1.-upper);
float filth=.80+.33*wetting;
${maps?`vec2 metalUV=euv*.5;
${enamel?`
vec2 broad=euv*.116;
metalUV+=vec2(eNoise(broad),eNoise(broad+12.5))*.89;`:''}
vec3 chip=texture2D(estuaryAlbedo,metalUV).rgb;
vec3 microE=texture2D(estuaryFinish,metalUV).rgb;
float scanLum=dot(chip,vec3(.2126,.7152,.0722));
${enamel?`// Bleach from cap to base, independent of heading. Two local
// projections merge under the runoff on round tank walls.
float cylinder=1.-smoothstep(.1,.65,abs(ef.y));
float blend=1.-smoothstep(.09,.51,abs(abs(ef.x)-abs(ef.z)));
vec2 other=vec2(abs(ef.x)>abs(ef.z)?em.x:em.z,em.y);
vec2 altUV=metalUV+vec2((other.x-wall.x)*.5,0.);
scanLum=mix(scanLum,dot(texture2D(estuaryAlbedo,altUV).rgb,vec3(.21,.72,.07)),.5*blend*cylinder);
float run=eNoise(em.xz*1.28+vec2(.094,.062)*em.y);
float needle=eNoise(em.xz*4.7+vec2(.16,.11)*em.y);
float salt=smoothstep(.47,.84,run*.69+needle*.31)*(.22+.69*wetting);
float oxide=smoothstep(.47,.82,.63*run+.33*needle+.15*heel-.5*scanLum);
float plate=floor((em.y+.1)*.373);
float weld=abs(fract((em.y+.1)*.373+.5)-.5);
float seam=(1.-smoothstep(.003,.027+.38*fwidth(em.y),weld))*(1.-smoothstep(.05,.32,fwidth(em.y)));
float age=.95+.082*eNoise(vec2(plate,12.8));
filth=mix(filth,.88+.16*wetting,.77)*age*(.90+clamp(scanLum*1.28,.02,.23))*
 (1.-.12*cylinder*seam-.30*salt-.28*heel);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.201,.085,.035),oxide*.46);`
:sheet?`float streak=eNoise(euv*vec2(1.70,.13));
float wear=smoothstep(.19,.83,eNoise(euv*vec2(.61,.127)));
filth*=clamp(.57+scanLum*10.,.63,1.28)*(.75+.31*streak+.13*wear-.24*heel);
diffuseColor.rgb=mix(diffuseColor.rgb,chip*.98,smoothstep(.54,.82,.59*streak+.39*wear+.26*heel)*.63);`
:`float sand=eNoise(euv*.42+12.);
float stain=smoothstep(.51,.83,.49*wetting+.25*sand+.26*eNoise(euv*vec2(.13,.38)));
vec2 panel=euv/vec2(4.52,5.63), joint=abs(fract(panel+.5)-.5), dr=fwidth(panel);
vec2 saw=(1.-smoothstep(vec2(.004),vec2(.009)+dr*.48,joint))*(1.-smoothstep(vec2(.03),vec2(.19),dr));
float slab=eHash(floor(panel+.5));
filth*=clamp(.31+2.73*scanLum,.48,1.37)*(.83+.20*sand+.12*slab-.34*stain-.26*max(saw.x,saw.y)*upper-.37*heel);
diffuseColor.rgb*=mix(vec3(1.),vec3(1.10,.87,.73),stain*.67);`}
`:''}
// Truck aprons and open roofs share the substrate but have different wear.
${maps&&!enamel&&!sheet?`
float lane=upper*(1.-smoothstep(.10,.21,dot(diffuseColor.rgb,vec3(.21,.72,.07))));
float turning=eNoise(euv*vec2(.062,.193)+.72*wetting);
float oilLift=eNoise(euv*.69+turning);
float stainPatch=smoothstep(.46,.77,.63*turning+.37*oilLift);
filth*=1.-lane*(.05+.31*stainPatch);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.74,.80,.79),lane*stainPatch);
wetting=clamp(wetting+.16*stainPatch,0.,1.);`:''}
float pooled=${wet?'smoothstep(.41,.79,wetting)*upper':'0.'};
diffuseColor.rgb*=filth*(1.-.22*pooled);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${maps?'roughnessFactor=mix(roughnessFactor,.30+.61*microE.b,.57);':''}
roughnessFactor=mix(roughnessFactor,.23,pooled*.78);`);
    if(maps)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec3 aE=dFdx(-vViewPosition),bE=dFdy(-vViewPosition);
vec2 uE=dFdx(metalUV),vE=dFdy(metalUV);
vec3 tE=cross(bE,normal)*uE.x+cross(normal,aE)*vE.x;
vec3 sE=cross(bE,normal)*uE.y+cross(normal,aE)*vE.y;
float hE=sign(uE.x*vE.y-uE.y*vE.x);
float ampE=${sheet?'.69':enamel?'.63':'1.08'}*(1.-smoothstep(46.,125.,length(vViewPosition)))*(1.-.79*pooled);
vec2 nE=(microE.rg*2.-1.)*ampE*hE;
normal=normalize(normal+(tE*nE.x+sE*nE.y)*inversesqrt(max(1e-12,max(dot(tE,tE),dot(sE,sE)))));`);
  };
  return mat;
}

// Local rolled panes in control rooms and cranes. Use the same metre
// basis as the cladding under each rotated roof, including in the rain.
function controlRoomGlass(material){
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
varying vec3 vShopEye;
varying vec2 vShopPane;`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
vec3 localShopEye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-position;
vShopEye=abs(normal.x)>.72?localShopEye.zyx:localShopEye;
vShopPane=vec2(abs(normal.x)>.72?position.z:position.x,position.y);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vShopEye;
varying vec2 vShopPane;
${industrialNoise}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
vec2 shopCell=vShopPane*vec2(.92,1.31);
vec2 pixel=fwidth(shopCell);
vec2 edge=abs(fract(shopCell+.5)-.5);
vec2 bars=(1.-smoothstep(vec2(.009),vec2(.028)+.47*pixel,edge))*(1.-smoothstep(vec2(.06),vec2(.28),pixel));
float guard=max(bars.x,bars.y);
float hazing=eHash(floor(shopCell));
vec2 behind=vShopPane-vShopEye.xy/max(.34,abs(vShopEye.z))*2.56;
float lit=eNoise(behind*vec2(.49,.33));
float screen=smoothstep(.24,.39,abs(fract(behind.x*.23)-.5));
diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.074,.105,.112)*(.65+.51*hazing),vec3(.039,.044,.043),guard);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor+.119*hazing,.75,guard);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
totalEmissiveRadiance+=mix(vec3(.005,.012,.018),vec3(.063,.051,.032),lit*lit)*(.45+.53*screen)*(1.-guard);`);
 };
 return material;
}

export function estuaryMaterials(T,wet,wind,low=false){
  const solid=(name,roughness,metalness=0,extras={})=>new T.MeshStandardMaterial({
    name,vertexColors:true,roughness,metalness,envMapIntensity:.59,...extras
  });
  const materials={
    concrete:weathering(T,'Estuary / cast apron and spillway', {roughness:.87,wet}),
    enamel:weathering(T,'Estuary / chalked industrial paint', {roughness:.70,metalness:.31,enamel:true,wet}),
    sheet:weathering(T,'Estuary / profiled and weathered sheet', {roughness:.75,metalness:.18,sheet:true,wet}),
    vessel:weathering(T,'Estuary / welded storage shell',{roughness:.62,metalness:.34,enamel:true,wet}),
    iron:weathering(T,'Estuary / oxidised and galvanized parts',{roughness:.60,metalness:.44,enamel:true,wet}),
    rail:solid('Estuary / polished rail crown',wet?.42:.36,.63),
    rubber:solid('Estuary / seals, hose and tyres',.90,.01),
    glass:solid('Estuary / enclosure glazing',wet?.16:.21,.023,{envMapIntensity:1.12}),
    paint:solid('Estuary / worn pavement paint',.85),
    reeds:solid('Estuary / reed and salt grass blades',.95,0,{side:T.DoubleSide}),
    water:estuaryWater(T,wet,wind)
  };
  if(!low)controlRoomGlass(materials.glass);
  return materials;
}

export function loadEstuarySurfaces(T,materials){
  return Promise.allSettled([
    portConcreteTextures(T).then(m=>materials.concrete.userData.scans(m)),
    portSheetTextures(T).then(m=>materials.sheet.userData.scans(m)),
    portEnamelTextures(T).then(m=>{
      for(const target of [materials.enamel,materials.vessel,materials.iron])target.userData.scans(m);
    })
  ]);
}

function estuaryWater(T,wet,wind={value:0}){
  const m=new T.MeshStandardMaterial({
    name:'Estuary / shallow tidal channels',color:0x293f37,roughness:wet?.33:.27,
    metalness:0,envMapIntensity:.65
  });
  m.customProgramCacheKey=()=>`estuary-water-${wet}`;
  m.onBeforeCompile=s=>{
    s.uniforms.eWind=wind;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vEstuarySurface;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvEstuarySurface=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vEstuarySurface;
uniform float eWind;
// Finite riverfront structures have parallax. Trace the upward lobe against
// coarse vertical sections of the hull, transfer gallery and silo battery.
// Keep the HDR lighting outside the sections and blur at grazing incidence.
float quayProfile(vec3 source, vec3 ray, float z, vec2 centre, vec2 radius){
  float d=(z-source.z)/max(.05,ray.z);
  vec2 gap=abs(source.xy+ray.xy*d-centre)-radius;
  return (1.-smoothstep(-.55,1.4+.004*max(0.,d),max(gap.x,gap.y)))*step(.0,d)*step(.03,ray.z);
}
${industrialNoise}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
float stain=eNoise(vEstuarySurface*.089);
diffuseColor.rgb*=.77+.48*stain;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
float d=length(vViewPosition),distanceFalloff=1.-smoothstep(125.,590.,d);
vec2 p=vEstuarySurface;
float wide=cos(dot(p,vec2(.41,.74))+stain*6.99+.72*eWind);
float shortWave=cos(dot(p,vec2(1.92,-1.19))+eNoise(p*.31)*7.2-1.52*eWind);
float windcap=(eNoise(p*vec2(.2,1.55)+eWind*.19)-.5)*(.38+.62*stain);
vec3 perturb=vec3(.012*wide+.017*shortWave+.025*windcap,0.,.021*wide-.014*shortWave+.086*windcap);
perturb*=distanceFalloff*(.39+.98*stain);
// Cross-chop on the exposed slips. Low-amplitude ripples break up reflected
// structures at the shoreline without adding a normal texture or a render pass.
float exposed=1.-smoothstep(-650.,-510.,p.y);
float ripple=eNoise(p*vec2(1.49,3.82)+vec2(.61,-.85)*eWind)-.5;
float gust=eNoise(p*vec2(.089,.36)+vec2(-.06,.13)*eWind);
perturb.xz+=exposed*distanceFalloff*(.56+.65*gust)*vec2(windcap+.35*ripple,ripple)*${wet?'.165':'.102'};
normal=normalize(normal+mat3(viewMatrix)*perturb);`)
      .replace('#include <opaque_fragment>',`
if(p.y< -714. && p.y> -982. && p.x>536. && p.x<810. && cameraPosition.z>p.y){
  // Reflect the finite, stationary quay profiles at chart datum. Reverse
  // the south-facing Z axis so the same metric section test works at both
  // ends of the harbour. The moving normal only affects the reflected ray.
  vec3 surface=vec3(p.x,-.55,-p.y);
  vec3 southEye=vec3(cameraPosition.xy,-cameraPosition.z);
  vec3 ray=reflect(normalize(surface-southEye),normalize(vec3(perturb.x,1.,-perturb.z)));
  float berth=quayProfile(surface,ray,794.,vec2(648.,1.15),vec2(22.2,1.34));
  berth=max(berth,quayProfile(surface,ray,806.,vec2(666.,1.08),vec2(11.91,1.48)));
  berth=max(berth,quayProfile(surface,ray,848.,vec2(626.,1.16),vec2(24.,1.49)));
  float wall=quayProfile(surface,ray,811.,vec2(666.,7.36),vec2(4.81,5.46));
  wall=max(wall,quayProfile(surface,ray,830.,vec2(660.,5.67),vec2(7.66,4.12)));
  wall=max(wall,quayProfile(surface,ray,842.,vec2(594.,11.55),vec2(19.1,5.26)));
  float beam=quayProfile(surface,ray,902.,vec2(613.,41.38),vec2(37.8,2.73));
  float reach=(1.-smoothstep(116.,211.,d))*smoothstep(.02,.15,ray.z);
  vec3 reflected=vec3(.024,.036,.038)+diffuseColor.rgb*.43;
  reflected=mix(reflected,vec3(.118,.099,.078),wall*(1.-berth));
  reflected=mix(reflected,vec3(.208,.109,.032),beam*(1.-max(berth,wall)));
  outgoingLight=mix(outgoingLight,reflected,max(max(berth,wall),beam)*reach*(.63+.26*gust));
}
if(p.y>817. && p.x<471. && cameraPosition.z<p.y){
  vec3 surface=vec3(p.x,-.55,p.y);
  vec3 eyeRay=reflect(normalize(surface-cameraPosition),normalize(vec3(0.,1.,0.)+perturb*.55));
  float basin=quayProfile(surface,eyeRay,1131.,vec2(274.,19.),vec2(40.,19.));
  basin=max(basin,quayProfile(surface,eyeRay,1131.,vec2(230.,22.),vec2(6.35,22.)));
  basin=max(basin,quayProfile(surface,eyeRay,1019.,vec2(230.,1.2),vec2(46.6,1.95)));
  basin=max(basin,quayProfile(surface,eyeRay,1019.,vec2(258.4,6.),vec2(8.5,4.)));
  basin=max(basin,quayProfile(surface,eyeRay,1034.,vec2(230.,14.1),vec2(37.,1.2)));
  basin=max(basin,quayProfile(surface,eyeRay,1042.,vec2(156.,2.1),vec2(11.,3.)));
  basin=max(basin,quayProfile(surface,eyeRay,970.,vec2(354.,2.5),vec2(2.,.41)));
  float tank=quayProfile(surface,eyeRay,1151.,vec2(403.,11.4),vec2(17.,10.3));
  tank=max(tank,quayProfile(surface,eyeRay,1148.,vec2(444.,12.1),vec2(13.,11.4)));
  tank=max(tank,quayProfile(surface,eyeRay,1156.,vec2(478.,10.8),vec2(14.8,8.4)));
  tank=max(tank,quayProfile(surface,eyeRay,1165.,vec2(86.,9.3),vec2(29.,9.2)));
  outgoingLight=mix(outgoingLight,vec3(.028,.044,.047)+diffuseColor.rgb*.33,max(basin*.75,tank*.57));
}
#include <opaque_fragment>`);
  };
  return m;
}

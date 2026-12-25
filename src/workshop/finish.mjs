import {finishProfile,finishRole} from './finish-zones.mjs';
import {createDecalSheet,decalInset,finishDecals,hexColor} from './finish-decals.mjs';

const channels=['body','hood','mirrors','rims','calipers','wing'];
// Base roughness, metallic flake fraction, lacquer strength and lacquer
// roughness. The last two entries describe flake amplitude and pearlescence.
export const COAT_FINISHES=Object.freeze({
 gloss:Object.freeze([.227,.075,.98,.088,.006,0]),
 metallic:Object.freeze([.311,.54,.94,.108,.021,0]),
 pearl:Object.freeze([.268,.21,.94,.122,.014,.30]),
 satin:Object.freeze([.485,.14,.32,.276,.008,0]),
 matte:Object.freeze([.728,.025,.035,.642,.003,0])
});

const spatialRoles=new Set(['shell','trim','aero','roof']);
const roles={
 shell:0,trim:1,rims:2,calipers:3,wing:4,aero:5,roof:6
};

// Keep panel assignments and film coordinates in the same native model frame.
const spatialShader=`
varying vec3 workshopPoint, workshopNormal;
uniform vec4 workshopHood, workshopRoof, workshopMirrors, workshopWing, workshopSide, workshopClamshell;
uniform vec2 workshopHoodHeight, workshopWingSides;
uniform float workshopSideDepth;
float workshopBetween(float value,float near,float far,float feather){
 return smoothstep(near-feather,near+feather,value)*(1.-smoothstep(far-feather,far+feather,value));
}
float workshopHoodMask(vec3 p,vec3 n){
 float t=clamp((p.z-workshopHood.x)/(workshopHood.y-workshopHood.x),0.,1.);
 float width=mix(workshopHood.z,workshopHood.w,t);
 float floorY=mix(workshopHoodHeight.x,workshopHoodHeight.y,t);
 return workshopBetween(p.z,workshopHood.x,workshopHood.y,.011)*
  (1.-smoothstep(width-.013,width+.014,abs(p.x)))*smoothstep(floorY-.061,floorY-.036,p.y)*
  smoothstep(.27,.60,n.y);
}
float workshopHoodPaint(vec3 p,vec3 n){
 // The F40 front clam includes the nose and fenders. Its decal uses
 // only the upper service surface and follows the donor duct openings.
 if(workshopClamshell.x==0.)return workshopHoodMask(p,n);
 float edge=mix(workshopClamshell.x,workshopClamshell.y,
  smoothstep(workshopClamshell.z,workshopClamshell.w,abs(p.x)));
 return smoothstep(edge-.010,edge+.010,p.z);
}
float workshopMirrorMask(vec3 p){
 return smoothstep(workshopMirrors.x-.015,workshopMirrors.x+.009,abs(p.x))*
  smoothstep(workshopMirrors.y-.012,workshopMirrors.y+.014,p.y)*
  workshopBetween(p.z,workshopMirrors.z,workshopMirrors.w,.012);
}
float workshopWingMask(vec3 p){
 if(workshopWing.z<=0.)return 0.;
 float floorY=workshopWing.w;
 if(workshopWingSides.x>0.){
  float tip=smoothstep(workshopWingSides.x,workshopWingSides.x+.065,abs(p.x));
  floorY=mix(floorY,workshopWingSides.y,tip);
 }
 return workshopBetween(p.z,workshopWing.x,workshopWing.y,.012)*
  (1.-smoothstep(workshopWing.z-.016,workshopWing.z+.016,abs(p.x)))*
  smoothstep(floorY-.014,floorY+.010,p.y);
}
`;
const coatShader=`
uniform vec4 workshopTint[6],workshopPbr[6];
uniform vec2 workshopEffect[6];
struct WorkshopCoat {
 vec4 tint;
 vec4 pbr;
 vec2 effect;
};
WorkshopCoat workshopLayer(int index){
 return WorkshopCoat(workshopTint[index],workshopPbr[index],workshopEffect[index]);
}
void workshopBlend(inout WorkshopCoat current,int index,float mask){
 float w=workshopTint[index].a*mask;
 if(w>.001){
  float base=current.tint.a*(1.-w);
  float a=base+w;
  current.tint=vec4((current.tint.rgb*base+workshopTint[index].rgb*w)/a,a);
  current.pbr=(current.pbr*base+workshopPbr[index]*w)/a;
  current.effect=(current.effect*base+workshopEffect[index]*w)/a;
 }
}
float workshopGrain(vec2 p){
 vec2 q=floor(p),r=fract(p);
 r=r*r*(3.-2.*r);
 vec4 a=fract(sin(vec4(dot(q,vec2(89.7,41.1)))+vec4(0.,89.7,41.1,130.8))*4625.428);
 float resolved=1.-smoothstep(.28,1.10,max(fwidth(p.x),fwidth(p.y)));
 return (mix(mix(a.x,a.y,r.x),mix(a.z,a.w,r.x),r.y)-.5)*resolved;
}
#if defined(WORKSHOP_AUTOPAINT) && !defined(WORKSHOP_REUSE_LACQUER)
vec3 workshopCoatNormal(vec3 n,float height){
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 u=cross(dy,n),v=cross(n,dx);
 float det=dot(dx,u);
 return normalize(n*max(abs(det),1.e-10)-sign(det)*(dFdx(height)*u+dFdy(height)*v));
}
#endif
`;
const filmShader=`
uniform sampler2D workshopDecals;
uniform vec4 workshopDecalZones;
vec4 workshopFilmAt(vec3 p,vec3 n){
 float halfHood=max(workshopHood.z,workshopHood.w);
 vec2 topHood=vec2(p.x/(2.*halfHood)+.5,(p.z-workshopHood.x)/(workshopHood.y-workshopHood.x));
 vec2 topRoof=vec2(p.x/(2.*workshopRoof.z)+.5,(p.z-workshopRoof.x)/(workshopRoof.y-workshopRoof.x));
 vec2 side=vec2((p.z-workshopSide.x)/(workshopSide.y-workshopSide.x),
                (p.y-workshopSide.z)/(workshopSide.w-workshopSide.z));
 vec2 hoodX=dFdx(topHood),hoodY=dFdy(topHood);
 vec2 roofX=dFdx(topRoof),roofY=dFdy(topRoof);
 vec2 sideX=dFdx(side),sideY=dFdy(side);
 const float inkPad=${decalInset.toFixed(9)};
 const float inkSpan=(1.-2.*inkPad)*.5;
 vec2 uv,tx,ty;
 float mask=0.;
 #if WORKSHOP_SURFACE == 0
 float hood=workshopHoodMask(p,n)*workshopDecalZones.x;
 if(hood>.005){
  uv=vec2(0.,.5)+inkPad*.5+topHood*inkSpan;tx=hoodX;ty=hoodY;mask=hood;
 }else{
 #endif
  float roof=workshopBetween(p.z,workshopRoof.x,workshopRoof.y,.009)*
   (1.-smoothstep(workshopRoof.z-.013,workshopRoof.z+.013,abs(p.x)))*
   smoothstep(workshopRoof.w-.020,workshopRoof.w+.004,p.y)*smoothstep(.48,.73,n.y);
  if(roof*workshopDecalZones.y>.005){
   uv=vec2(.5,.5)+inkPad*.5+topRoof*inkSpan;tx=roofX;ty=roofY;mask=roof;
  }
 #if WORKSHOP_SURFACE == 0
  else {
   bool left=p.x>0.;
   float outer=smoothstep(workshopSideDepth-.023,workshopSideDepth+.047,abs(p.x));
   float facing=smoothstep(.38,.70,n.x*(left?1.:-1.));
   mask=workshopBetween(p.z,workshopSide.x,workshopSide.y,.011)*
    workshopBetween(p.y,workshopSide.z,workshopSide.w,.010)*outer*facing*
    (left?workshopDecalZones.z:workshopDecalZones.w)*(1.-workshopMirrorMask(p));
   if(left){side.x=1.-side.x;sideX.x=-sideX.x;sideY.x=-sideY.x;}
   uv=vec2(left?0.:.5,0.)+inkPad*.5+side*inkSpan;tx=sideX;ty=sideY;
  }
 }
 #endif
 if(mask<.004)return vec4(0.);
 vec4 film=textureGrad(workshopDecals,uv,tx*inkSpan,ty*inkSpan);
 film.a*=mask;
 return film;
}
`;
const editColor=`
 WorkshopCoat workshopCoating=workshopLayer(0);
 #if WORKSHOP_SURFACE == 0 || WORKSHOP_SURFACE == 1
  vec3 filmNormal=normalize(workshopNormal);
 #endif
 #if WORKSHOP_SURFACE == 0
  workshopBlend(workshopCoating,1,workshopHoodPaint(workshopPoint,filmNormal));
  workshopBlend(workshopCoating,5,workshopWingMask(workshopPoint));
  workshopBlend(workshopCoating,2,workshopMirrorMask(workshopPoint));
 #elif WORKSHOP_SURFACE == 1
  workshopCoating.tint.a=0.;
  workshopBlend(workshopCoating,5,workshopWingMask(workshopPoint));
  workshopBlend(workshopCoating,2,workshopMirrorMask(workshopPoint));
 #elif WORKSHOP_SURFACE == 2
  workshopCoating=workshopLayer(3);
 #elif WORKSHOP_SURFACE == 3
  workshopCoating=workshopLayer(4);
 #elif WORKSHOP_SURFACE == 4
  workshopCoating=workshopLayer(5);
 #elif WORKSHOP_SURFACE == 5
  // The aero archive batches its painted wing tips, sills and forward
  // canards together. Only the elevated rear pieces take the wing finish.
  float aeroWing=step(.72,workshopPoint.y)*(1.-step(-1.46,workshopPoint.z));
  workshopBlend(workshopCoating,5,aeroWing);
 #elif WORKSHOP_SURFACE == 6
  workshopCoating.tint.a=0.;
 #endif
 float workshopMix=workshopCoating.tint.a;
 float workshopFleck=0.;
 if(workshopMix>.001){
  float solid=max(dot(diffuse,vec3(.2126,.7152,.0722)),.003);
  float relief=clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))/solid,.18,1.48);
  workshopFleck=workshopGrain(workshopPoint.zy*211.+workshopPoint.x*vec2(97.3,71.6));
  vec3 fresh=workshopCoating.tint.rgb*mix(1.,relief,.62);
  #ifndef WORKSHOP_AUTOPAINT
  fresh*=1.+workshopFleck*workshopCoating.effect.x;
  #endif
  diffuseColor.rgb=mix(diffuseColor.rgb,fresh,workshopMix);
 }
 vec4 workshopVinyl=vec4(0.);
 #ifdef WORKSHOP_HAS_VINYL
   workshopVinyl=workshopFilmAt(workshopPoint,normalize(workshopNormal));
 #endif
`;
function prepareMaterial(T,source,role,withFilm,uniforms){
 const m=source.isMeshPhysicalMaterial?source.clone():new T.MeshPhysicalMaterial();
 if(!source.isMeshPhysicalMaterial){
  T.MeshStandardMaterial.prototype.copy.call(m,source);
  m.defines={STANDARD:'',PHYSICAL:''};
 }
 if(role!=='roof'&&m.clearcoat===0)m.clearcoat=.0001;
 const before=source.onBeforeCompile,cacheKey=source.customProgramCacheKey();
 const autoPaint=role==='shell'||role==='trim'||role==='wing'||role==='aero';
 m.customProgramCacheKey=()=>cacheKey+'|workshop-coat-v2:'+role+':'+Number(withFilm);
 m.onBeforeCompile=function(shader,renderer){
  before.call(this,shader,renderer);
  Object.assign(shader.uniforms,uniforms);
  const normal=spatialRoles.has(role)?'varying vec3 workshopNormal;':'';
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>\nvarying vec3 workshopPoint;\n${normal}`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>\nworkshopPoint=position;${normal?'workshopNormal=normal;':''}`);
  const spatial=spatialRoles.has(role)?spatialShader:'varying vec3 workshopPoint;';
  const declarations=`#define WORKSHOP_SURFACE ${roles[role]}\n${autoPaint?'#define WORKSHOP_AUTOPAINT\n':''}${
   source.userData.coastLacquerNormal?'#define WORKSHOP_REUSE_LACQUER\n':''}${spatial}\n${coatShader}${
   withFilm?'\n#define WORKSHOP_HAS_VINYL\n'+filmShader:''}`;
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>\n${declarations}`)
   .replace('#include <map_fragment>',`#include <map_fragment>\n${editColor}`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     float workshopTexture=clamp(roughnessFactor-roughness,-.38,.38);
     roughnessFactor=mix(roughnessFactor,workshopCoating.pbr.x+
      .27*workshopTexture+workshopFleck*workshopCoating.effect.x,workshopMix);
     roughnessFactor=mix(roughnessFactor,.43,workshopVinyl.a*.82);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     float workshopMetal=workshopCoating.pbr.y;
     #ifdef WORKSHOP_AUTOPAINT
      // The pigment binder remains dielectric. A sparse flake layer
      // underneath the lacquer supplies the colored specular return.
      workshopMetal*=.37;
     #endif
     metalnessFactor=mix(metalnessFactor,workshopMetal,workshopMix);
     metalnessFactor=mix(metalnessFactor,.015,workshopVinyl.a);`)
   .replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
     #if defined(USE_CLEARCOAT) && defined(WORKSHOP_AUTOPAINT) && !defined(WORKSHOP_REUSE_LACQUER)
      vec2 workshopPeelPoint=vec2(workshopPoint.z+.329*workshopPoint.x,
        workshopPoint.y+.666*workshopPoint.x-.381*workshopPoint.z);
      float workshopPeel=workshopGrain(workshopPeelPoint*53.+4.2);
      clearcoatNormal=workshopCoatNormal(clearcoatNormal,
        .000076*workshopPeel*workshopCoating.pbr.z*workshopMix*(1.-workshopVinyl.a));
     #endif`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     diffuseColor.rgb=mix(diffuseColor.rgb,workshopVinyl.rgb,workshopVinyl.a);`)
   .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
     #ifdef WORKSHOP_AUTOPAINT
      float workshopPaint=workshopMix*(1.-workshopVinyl.a);
      float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float travelling=pow(1.-facing,1.25);
      float silver=(.018+.081*workshopCoating.pbr.y)*(1.+.25*travelling);
      vec3 flake=vec3(silver)*mix(vec3(1.),vec3(.86,1.03,1.18),
        workshopCoating.effect.y*travelling*2.5);
      flake*=1.+workshopFleck*workshopCoating.effect.x;
      material.specularColor=mix(material.specularColor,max(material.specularColor,flake),workshopPaint*.78);
     #endif
     #ifdef USE_CLEARCOAT
      material.clearcoat=mix(material.clearcoat,workshopCoating.pbr.z,workshopMix);
      material.clearcoatRoughness=mix(material.clearcoatRoughness,workshopCoating.pbr.w,workshopMix);
      material.clearcoat=mix(material.clearcoat,.38,workshopVinyl.a);
      material.clearcoatRoughness=mix(material.clearcoatRoughness,.224,workshopVinyl.a);
     #endif`)
   .replace('#include <opaque_fragment>',`
     #if WORKSHOP_SURFACE == 6
      // The stock laminated glass computes its final transmission here.
      diffuseColor.a=mix(diffuseColor.a,1.,workshopVinyl.a);
     #endif
     #include <opaque_fragment>`);
 };
 return m;
}

function createUniforms(T,profile){
 const colors=channels.map(()=>new T.Vector4()),pbr=channels.map(()=>new T.Vector4());
 const effects=channels.map(()=>new T.Vector2());
 return {
  workshopHood:{value:new T.Vector4(...profile.hood)},workshopRoof:{value:new T.Vector4(...profile.roof)},
  workshopMirrors:{value:new T.Vector4(...profile.mirrors)},
  workshopWing:{value:new T.Vector4(...(profile.wing??[0,0,0,0]))},
  workshopWingSides:{value:new T.Vector2(...(profile.wingSides??[0,0]))},
  workshopSide:{value:new T.Vector4(...profile.side)},workshopSideDepth:{value:profile.sideDepth},
  workshopClamshell:{value:new T.Vector4(...(profile.frontClam??[0,0,0,0]))},
  workshopHoodHeight:{value:new T.Vector2(...profile.hoodHeight)},
  workshopTint:{value:colors},workshopPbr:{value:pbr},workshopEffect:{value:effects},
  workshopDecals:{value:null},workshopDecalZones:{value:new T.Vector4()}
 };
}

function coatSlots(T,uniforms,paint){
 const pigment=new T.Color();
 return channels.map((key,i)=>{
  const value=paint?.[key],finish=value&&Object.hasOwn(COAT_FINISHES,value.finish)?COAT_FINISHES[value.finish]:null;
  const enabled=!!finish&&hexColor(value.color);
  if(!enabled)uniforms.workshopTint.value[i].set(0,0,0,0);
  else{
   pigment.set(value.color);
   uniforms.workshopTint.value[i].set(pigment.r,pigment.g,pigment.b,1);
   uniforms.workshopPbr.value[i].set(...finish.slice(0,4));
   uniforms.workshopEffect.value[i].set(...finish.slice(4));
  }
  return enabled;
 });
}

function paintActive(role,[body,hood,mirrors,rims,calipers,wing],factoryWing){
 switch(role){
  case 'shell': return body||hood||mirrors||wing&&factoryWing;
  case 'trim': return mirrors||wing&&factoryWing;
  case 'rims': return rims;
  case 'calipers': return calipers;
  case 'wing': return wing;
  case 'aero': return wing||body;
  default: return false;
 }
}

export function createFinish(T,car,carId){
 const model=car.model||carId;
 const profile=finishProfile(model);
 if(!profile||!car.root)return {update(){},dispose(){}};
 const uniforms=createUniforms(T,profile),mounted=new Map(),cache=new Map();
 let sheet=null,last,disposed=false;
 function restore(mesh,record){
  if(mesh.material===record.assigned)mesh.material=record.original;
 }
 function update(build={}){
  if(disposed)return;
  last=build;
  const paints=coatSlots(T,uniforms,build?.paint),layers=finishDecals(build?.decals);
  if(layers.length)sheet??=createDecalSheet(T,profile);
  const decals=!!sheet&&layers.length>0;
  if(decals)sheet.update(layers);
  else if(sheet){sheet.map.dispose();sheet=null;}
  uniforms.workshopDecals.value=sheet?.map??null;
  const zones=uniforms.workshopDecalZones.value.set(0,0,0,0);
  for(const {zone,mirror} of layers){
   if(zone==='hood')zones.x=1;
   if(zone==='roof')zones.y=1;
   if(zone==='left'||zone==='right'&&mirror)zones.z=1;
   if(zone==='right'||zone==='left'&&mirror)zones.w=1;
  }
  const used=new Set(),visited=new Set();
  if(decals||paints.some(Boolean))car.root.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const state=mounted.get(mesh);
   const original=state&&state.assigned===mesh.material?state.original:mesh.material;
   const split=Array.isArray(original),surfaces=split?original:[original];
   const custom=surfaces.map(material=>{
    const role=finishRole(model,mesh,material),filmed=decals&&(role==='shell'||role==='roof'&&zones.y>0);
    if(!filmed&&!paintActive(role,paints,!!profile.wing))return material;
    const key=material.uuid+':'+material.version+':'+role+':'+Number(filmed);
    if(!cache.has(key))cache.set(key,prepareMaterial(T,material,role,filmed,uniforms));
    used.add(key);
    return cache.get(key);
   });
   if(custom.every((m,i)=>m===surfaces[i]))return;
   const assigned=split?custom:custom[0];
   if(mesh.material!==assigned)mesh.material=assigned;
   mounted.set(mesh,{original,assigned});
   visited.add(mesh);
  });
  for(const [mesh,state] of mounted)if(!visited.has(mesh)){restore(mesh,state);mounted.delete(mesh);}
  for(const [key,material] of cache)if(!used.has(key)){material.dispose();cache.delete(key);}
 }
 car.visualsReady?.then?.(()=>{if(last&&!disposed)update(last);},()=>{});
 return {
  update,
  dispose(){
   if(disposed)return;
   disposed=true;
   for(const [mesh,state] of mounted)restore(mesh,state);
   for(const material of cache.values())material.dispose();
   sheet?.map.dispose();
   mounted.clear();cache.clear();sheet=null;last=null;
  }
 };
}

// A single physical surface on the original road and verge meshes.
// See CREDITS.md. Loaded only for the Red Mesa scene sample.
import {mesaRepairs} from './repairs.mjs';
import {ASPHALT_DETAIL_GLSL,withAsphaltCoordinates} from '../asphalt/detail.mjs';

const pending=new WeakMap();
const MAPS=['aged-asphalt.webp','aggregate.webp','../asphalt/weathered-course.webp'];
// Small chainage lookup, shared by the two surfaced passes. Each cell points
// at a real patch footprint from the same plan used by shallow water.
function repairIndex(T,length){
 const count=Math.ceil(length/8),pitch=length/count,data=new Float32Array(count*8);
 for(const repair of mesaRepairs){
  const radius=repair.halfLength+.9;
  const start=Math.max(0,Math.floor((repair.station-radius)/pitch));
  const end=Math.min(count-1,Math.floor((repair.station+radius)/pitch));
  for(let i=start;i<=end;i++){
   const row=i*4,style=(i+count)*4;
   data.set([repair.lateral,repair.station,repair.halfWidth,repair.halfLength],row);
   data.set([repair.skew,repair.blend,repair.depth,1],style);
  }
 }
 const texture=new T.DataTexture(data,count,2,T.RGBAFormat,T.FloatType);
 texture.name='Red Mesa / wearing course maintenance plan';
 texture.needsUpdate=true;
 return {mesaRepairMap:{value:texture},mesaRepairUnit:{value:new T.Vector2(pitch,count)}};
}

// The same scan directions, blend and slopes used by asphaltGrains. In the
// clamped blend tails only one orientation can change the fragment. Keep both
// explicit gradients in the transition and preserve the roughness channel at
// every distance, even when the fine normal has already faded out.
const COURSE_GRAINS_GLSL=`
vec4 mesaGrains(sampler2D scan,vec2 p,vec2 dx,vec2 dy){
 const mat2 a=mat2(.936,.352,-.352,.936);
 const mat2 b=mat2(.556,-.831,.831,.556);
 vec2 u=a*p/2.2,v=b*p/2.2+vec2(.13,.73);
 float blend=smoothstep(.30,.70,asphaltNoise(p*.62+vec2(4.2,11.4)));
 vec4 first=vec4(0.),second=vec4(0.);
 if(blend<1.){
  first=textureGrad(scan,u,a*dx/2.2,a*dy/2.2);
  first.rg=transpose(a)*(first.rg*2.-1.);
 }
 if(blend>0.){
  second=textureGrad(scan,v,b*dx/2.2,b*dy/2.2);
  second.rg=transpose(b)*(second.rg*2.-1.);
 }
 return mix(first,second,blend);
}`;

// The line filter has compact support. Before paying for high-frequency
// crack displacement, bound it using the same amplitudes as the final line.
// Bounds include the projected pixel widths, so distant repairs never vanish
// along a camera-dependent cut.
const REPAIR_GLSL=`
   uniform sampler2D mesaRepairMap;
   uniform vec2 mesaRepairUnit;
   vec2 mesaWearRepair(vec2 chainage,vec2 px,vec2 world){
    int cell=int(floor(chainage.y/mesaRepairUnit.x));
    if(cell<0||cell>=int(mesaRepairUnit.y))return vec2(0.);
    vec4 type=texelFetch(mesaRepairMap,ivec2(cell,1),0);
    if(type.w<.5)return vec2(0.);
    vec4 form=texelFetch(mesaRepairMap,ivec2(cell,0),0);
    vec2 p=chainage-form.xy;
    p.x+=p.y*type.x;
    vec2 boundary=abs(p)-form.zw+.14;
    float lateralPixel=px.x+.15*px.y;
    float width=.005+.57*type.z;
    float blendWidth=.062+.19*(1.-type.y)+.62*px.x+.14*px.y;
    if(max(boundary.x,boundary.y)-.14>=max(blendWidth,width+max(.0007,lateralPixel))+.04751)
     return vec2(0.);
    float edge=length(max(boundary,0.))+min(max(boundary.x,boundary.y),0.)-.14;
    edge+=(asphaltNoise(world*4.9)-.5)*.095;
    float fillAmount=(1.-smoothstep(-blendWidth,blendWidth,edge))*type.y;
    float seam=asphaltLine(edge,width,lateralPixel)*(.62+.28*type.y);
    return vec2(fillAmount,seam);
   }`;

const COURSE_CRACK_GLSL=`
float mesaCracks(vec2 road,float roughEdge,vec2 pixelSpan){
 float station=road.y,across=road.x;
 float cell=floor((station+across*.32)/24.);
 float seed=asphaltHash(vec2(cell,2.71));
 float side=asphaltHash(vec2(cell,8.15))*2.-1.;
 float seam=cell*24.+3.7+10.1*seed+across*(.051+.25*side);
 float width=mix(.003,.021,seed),pixel=pixelSpan.y+.27*pixelSpan.x;
 float span=(1.-smoothstep(1.05,4.1,abs(across-side*3.3)))*smoothstep(.18,.61,seed);
 float transverse=0.;
 if(span>0.&&abs(station-seam)<width+max(.0007,pixel)+.1813){
  seam+=(asphaltNoise(vec2(across*1.91,cell))-.5)*.31;
  seam+=(asphaltNoise(vec2(across*10.6,cell+21.))-.5)*.052;
  transverse=asphaltLine(station-seam,width,pixel)*span;
 }
 float bay=floor((station+6.4)/19.);
 float run=1.-smoothstep(2.2,7.4,abs(station-(bay*19.+3.7)));
 if(run<=0.)return transverse;
 float baySeed=asphaltHash(vec2(bay,7.13));
 float exposed=smoothstep(.4,.76,baySeed);
 if(exposed<=0.)return transverse;
 float base=(baySeed-.5)*9.8;
 float halfWidth=mix(.003,.014,baySeed),footprint=pixelSpan.x+.18*pixelSpan.y;
 if(abs(across-base-.056*(roughEdge-.5))>=halfWidth+max(.0007,footprint)+.1303)
  return transverse;
 float drift=.26*(asphaltNoise(vec2(station*.68,bay))-.5)+.056*(roughEdge-.5);
 float joint=asphaltLine(across-base-drift,halfWidth,footprint)*run*exposed;
 return max(transverse,joint);
}`;

const WEARING_COURSE_GLSL=`
vec4 mesaLayCourses(vec2 road,vec2 loopMetres,vec2 footprint,float field,float grain){
 float offset=road.x;
 // A cutter crosses at a slight angle. Measured edge waviness is local,
 // while the resurfaced interiors cover the full lane.
 float station=road.y+.084*offset+.33*(grain-.5);
 float cutoff=max(.34,.82*footprint.y);
 // Overlays by lane. The stops and starts are transverse roll-down joins,
 // with separate thin chip-seal sections that have opened under traffic.
 float newNorth=mesaCourseBand(station,vec2(119.,173.),cutoff)*.92+
                mesaCourseBand(station,vec2(838.,960.),cutoff)*.83+
                mesaCourseBand(station,vec2(2161.,2227.),cutoff)*.76;
 float newSouth=mesaCourseBand(station,vec2(298.,352.),cutoff)*.73+
                mesaCourseBand(station,vec2(1064.,1199.),cutoff)*.85+
                mesaCourseBand(station,vec2(1866.,1947.),cutoff)*.79;
 float opening=mesaCourseBand(station,vec2(178.,281.),12.)*.67+
               mesaCourseBand(station,vec2(422.,777.),30.)*.87+
               mesaCourseBand(station,vec2(1354.,1640.),26.)*.85+
               mesaCourseBand(station,vec2(1984.,2060.),11.)*.63+
               mesaCourseBand(station,vec2(2264.,2358.),14.)*.62;
 float drift=asphaltNoise(loopMetres*.093+vec2(25.7,55.1));
 float stationJitter=.031*(grain-.5)+.073*(drift-.5);
 float lateral=offset+.014+stationJitter;
 float north=smoothstep(-.105-footprint.x,.118+footprint.x,lateral);
 float addedLift=mix(newSouth,newNorth,north);
 opening=clamp(opening+.22*field+.23*drift-.51*addedLift,0.,1.);
 float crackCoverage=smoothstep(.31,.70,.45*drift+.28*grain+.45*opening);
 float narrow=footprint.x+.19*footprint.y;
 // Kerf and ravel lip are separate and together remain below 0.16 m.
 float tar=asphaltLine(lateral,.009+.016*crackCoverage,narrow)*crackCoverage;
 float lip=asphaltLine(lateral-.037,.011+.013*opening,narrow)*crackCoverage;
 return vec4(.16+.84*addedLift,opening,tar,lip);
}
float mesaRubber(vec2 road,vec2 loopMetres,vec2 footprint,float traffic,float fill){
 float side=sign(road.x);
 vec2 station=loopMetres*.039+vec2(side*10.3,side*15.1);
 float drift=(asphaltNoise(station)-.5)*.54+(traffic-.5)*.23;
 float sweep=abs(road.x)-drift;
 float swath=smoothstep(.25,.78,asphaltNoise(station*1.93+vec2(8.9,21.5)));
 float innerWidth=.19+.105*swath,outerWidth=.23+.142*traffic;
 // One vehicle's separated tyre paths within wider polished aggregate.
 float innerDistance=abs(sweep-1.64),outerDistance=abs(sweep-3.64-.09*swath);
 float inner=exp(-1.35*pow(innerDistance/(innerWidth+footprint.x*.38),2.));
 float outer=exp(-1.35*pow(outerDistance/(outerWidth+footprint.x*.38),2.));
 float centre=exp(-.82*pow((sweep-2.62)/(.53+footprint.x*.24),2.));
 float discern=1.-smoothstep(.17,.97,footprint.x);
 float rubber=max(inner*(.49+.51*traffic),outer*(.57+.43*swath))*discern+
              centre*(.11+.13*traffic)*(1.-.55*fill);
 return clamp(rubber,0.,1.);
}
float mesaFatigue(vec2 road,vec2 footprint,float repairFill){
 float station=road.y,across=road.x;
 // This distress occurs where rough drainage and wheel loads have broken
 // a few old lifts. The centre of each already-repaired area is excluded.
 float extent=mesaCourseBand(station,vec2(67.,86.),1.9)*step(0.,across)+
              mesaCourseBand(station,vec2(199.,219.),2.9)*step(0.,across)+
              mesaCourseBand(station,vec2(565.,589.),4.4)*step(across,0.)+
              mesaCourseBand(station,vec2(1510.,1530.),3.4)*step(0.,across)+
              mesaCourseBand(station,vec2(1829.,1850.),1.5)*step(across,0.)+
              mesaCourseBand(station,vec2(2296.,2308.),2.5)*step(across,0.);
 float position=abs(across)-3.58;
 float span=extent*(1.-smoothstep(.12,.7,abs(position)));
 float pix=footprint.x+.33*footprint.y;
 span*=1.-smoothstep(.028,.122,pix);
 if(span<.001||repairFill>.55)return 0.;

 // Nearest pair of scattered centres. Their bisector estimates a broken
 // plate edge. A long wheel-path crack only joins the pieces in older spots.
 vec2 unit=vec2(.28,.48);
 vec2 plate=road/unit,cell=floor(plate),local=fract(plate);
 float first=4.,second=4.;
 vec2 firstPoint=vec2(0.),secondPoint=vec2(0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 neighbour=vec2(i,j);
  vec2 key=cell+neighbour;
  vec2 jitter=vec2(asphaltHash(key),asphaltHash(key+vec2(47.,21.)));
  vec2 point=(neighbour+.25+.5*jitter-local)*unit;
  float d=dot(point,point);
  if(d<first){
   second=first;
   secondPoint=firstPoint;
   first=d;
   firstPoint=point;
  }else if(d<second){
   second=d;
   secondPoint=point;
  }
 }
 float fracture=(second-first)/(2.*max(.01,distance(firstPoint,secondPoint)));
 float grain=asphaltNoise(road*vec2(24.,19.));
 float offset=.19*(asphaltNoise(road*vec2(2.7,.7))-.5);
 float connector=asphaltLine(position+offset,.005+.007*grain,pix);
 float ravel=asphaltLine(fracture+.007*(grain-.5),.003+.006*grain,pix);
 return span*(1.-1.64*repairFill)*max(ravel,connector*.81);
}`;

function openTexture(T,name,color){
 return new Promise((resolve,reject)=>{
  let closed=false;
  const timer=setTimeout(()=>{closed=true;reject(new Error('Mesa pavement texture deadline: '+name));},7500);
  new T.TextureLoader().load(new URL(name,import.meta.url).href,texture=>{
   if(closed){texture.dispose();return;}
   closed=true;clearTimeout(timer);
   texture.name='Red Mesa / '+name;
   texture.wrapS=texture.wrapT=T.RepeatWrapping;
   texture.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
   texture.minFilter=T.LinearMipmapLinearFilter;
   texture.magFilter=T.LinearFilter;
   texture.anisotropy=8;
   texture.generateMipmaps=true;
   resolve(texture);
  },undefined,err=>{
   if(closed)return;
   closed=true;clearTimeout(timer);reject(err);
  });
 });
}

// Perform the blend after map and vertex colour processing and before wet-film
// roughness/ripples. The existing weather wrapper sees and adjusts this binder.
function railUniforms(T,track){
 const encode=(side,i)=>new T.Vector4(...Array.from({length:4},(_,j)=>(track.railRanges?.[side]?.[j]?.[i]??0)*track.length));
 return {mesaRailLeftStart:{value:encode('-1',0)},mesaRailLeftEnd:{value:encode('-1',1)},
  mesaRailRightStart:{value:encode('1',0)},mesaRailRightEnd:{value:encode('1',1)}};
}

const RAIL_CONTACT_GLSL=`
uniform vec4 mesaRailLeftStart,mesaRailLeftEnd,mesaRailRightStart,mesaRailRightEnd;
float mesaRailContact(vec2 road){
 float lateral=abs(road.x),station=road.y;
 if(lateral<7.51||lateral>9.15)return 0.;
 vec4 starts=road.x<0.?mesaRailLeftStart:mesaRailRightStart;
 vec4 ends=road.x<0.?mesaRailLeftEnd:mesaRailRightEnd;
 for(int i=0;i<4;i++){
  float elapsed=station-starts[i],remaining=ends[i]-station;
  if(elapsed<0.||remaining<=0.)continue;
  float taper=smoothstep(0.,4.6,min(elapsed,remaining));
  float phase=mod(elapsed,4.2)-2.1;
  float base=8.13+.75*(1.-taper),span=lateral-base;
  float beam=.16*exp(-18.*span*span)*taper;
  float post=.47*exp(-40.*span*span-26.*phase*phase)*step(1.3,remaining+phase);
  return beam+post;
 }
 return 0.;
}`;

function overlayPavement(T,mat,{maps,track,range,shoulder,repairs}){
 const previousCompile=mat.onBeforeCompile,previousKey=mat.customProgramCacheKey;
 const {width,length}=track;
 const uvUnit=shoulder?2:2.1,along=length/Math.round(length/uvUnit);
 const dryTone=new T.Color(shoulder?0xfffdf7:0xb9a08a);
 mat.onBeforeCompile=function(s,renderer){
  previousCompile.call(this,s,renderer);
  Object.assign(s.uniforms,{
   mesaField:{value:maps[0]},mesaAggregate:{value:maps[1]},mesaUVMetres:{value:new T.Vector2(uvUnit,along)},
   mesaRoadEdge:{value:width},mesaRoadLength:{value:length},mesaDryTone:{value:dryTone},mesaPavementRange:{value:range},
   ...(shoulder?railUniforms(T,track):{...repairs,mesaRavelling:{value:maps[2]}})
  });
  withAsphaltCoordinates(s,'mesaRoadPoint','mesaUVMetres');
  // The outer 2 m share the same alluvial gravel and depth of colour as
  // the neighbouring triangle field, right up to the edge of the road bench.
  const transition=shoulder?`
   float soilEdge=abs(mesaRoadPoint.z)-mesaRoadEdge;
   float seamNoise=asphaltNoise(mesaRoadPoint.xy*vec2(.46,.35));
   float coarseChip=asphaltNoise(mesaRoadPoint.xy*8.1);
   float sediment=smoothstep(.02,1.25,soilEdge+1.06*(seamNoise-.52)+.37*(coarseChip-.5));
   vec2 vergeUV=mat2(.894,.448,-.448,.894)*mesaRoadPoint.xy*.5;
   vec3 vergeRock=textureGrad(vgScan,vergeUV,dFdx(vergeUV),dFdy(vergeUV)).rgb;
   float sedimentValue=clamp(dot(vergeRock,vec3(.21,.72,.07))/vgNeutral,.30,1.72);
   float drainGrit=smoothstep(.35,.82,.61*seamNoise+.39*coarseChip)*(1.-smoothstep(.73,1.67,soilEdge));
   vec3 wetSilt=mix(vec3(.143,.114,.081),vec3(.226,.151,.093),seamNoise);
   vec3 bank=wetSilt*(.37+.67*sedimentValue)*(.68+.43*seamNoise+.27*drainGrit);
   float blendBank=sediment*mesaMix*vgSource;
   diffuseColor.rgb=mix(diffuseColor.rgb,bank*diffuse/mesaDryTone,blendBank);
   float bearing=mesaRailContact(mesaRoadPoint.zw)*mesaMix;
   diffuseColor.rgb*=1.-bearing;`:'';
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec4 mesaRoadPoint;
   uniform sampler2D mesaField,mesaAggregate;
   uniform float mesaRoadEdge,mesaRoadLength,mesaPavementRange;
   uniform vec3 mesaDryTone;
   ${ASPHALT_DETAIL_GLSL}
   ${COURSE_GRAINS_GLSL}
   ${COURSE_CRACK_GLSL}
   ${shoulder?RAIL_CONTACT_GLSL:`uniform sampler2D mesaRavelling;
   ${REPAIR_GLSL}`}
   float mesaSampleWeight(){
    float stations = mesaPavementRange<0.?1.:1.-smoothstep(mesaPavementRange-40.,mesaPavementRange,mesaRoadPoint.w);
    float verge = 1.-smoothstep(1.80,3.23,abs(mesaRoadPoint.z)-mesaRoadEdge);
    return stations*verge;
   }
   // The first and final stations are the same road. Repeated traffic and
   // surface dressings vary between authored passes without an atlas seam.
   float mesaCourseBand(float s,vec2 limits,float feather){
    return smoothstep(limits.x-feather,limits.x+feather,s)*
      (1.-smoothstep(limits.y-feather,limits.y+feather,s));
   }
   ${shoulder?'':WEARING_COURSE_GLSL}`)
   .replace('#include <alphahash_fragment>',`#include <alphahash_fragment>
   const mat2 routeFacing=mat2(.872,.489,-.489,.872);
   float mesaMix = mesaSampleWeight();
   vec2 mesaDetail = mesaRoadPoint.xy;
   vec2 mesaRelief = vec2(0.);
   vec2 mesaDX = dFdx(mesaDetail), mesaDY = dFdy(mesaDetail);
   vec2 mesaRoadPixel=fwidth(mesaRoadPoint.zw);
   vec2 gritUV=routeFacing*mesaDetail/30.;
   vec2 gritDx=routeFacing*mesaDX/30.,gritDy=routeFacing*mesaDY/30.;
   float mesaFinish = 1.;
   float mesaPavedPolish=0.;
   if(mesaMix>.001){
    vec2 roadLocal=mesaRoadPoint.zw;
    float chainage=roadLocal.y,across=abs(roadLocal.x),side=sign(roadLocal.x);
    float shoulderDistance=across-mesaRoadEdge;
    float phase=fract(chainage/mesaRoadLength)*6.283185307;
    vec2 stationCircle=vec2(cos(phase),sin(phase))*(mesaRoadLength/6.283185307);
    vec2 macro = mesaDetail/30.;
    const mat2 facingA=mat2(.937,.350,-.350,.937);
    const mat2 facingB=mat2(.586,-.810,.810,.586);
    vec4 a = textureGrad(mesaField,facingA*macro+vec2(.21,.53),facingA*mesaDX/30.,facingA*mesaDY/30.);
    vec4 b = textureGrad(mesaField,facingB*macro+vec2(.79,.18),facingB*mesaDX/30.,facingB*mesaDY/30.);
    float course = smoothstep(.21,.76,asphaltNoise(mesaDetail*.041));
    vec4 field = mix(a,b,course);
    // Measured granules remain the same size across both lanes. Using the
    // true two-axis pixel footprint leaves mip selection unbiased as the
    // camera follows the road near the horizon.
    vec4 detail = mesaGrains(mesaAggregate,mesaDetail,mesaDX,mesaDY);
    float longArea=sqrt(abs(mesaDX.x*mesaDY.y-mesaDX.y*mesaDY.x));
    float granule=1.-smoothstep(.028,.102,longArea);
    float oxide=mesaCourseBand(chainage,vec2(388.,812.),56.)*.74+
                mesaCourseBand(chainage,vec2(1291.,1664.),83.)*.61+
                mesaCourseBand(chainage,vec2(1772.,2113.),74.)*.47;
    float fresh=mesaCourseBand(chainage,vec2(852.,1167.),42.)*.77+
                mesaCourseBand(chainage,vec2(2140.,2270.),37.)*.48;
    float stoneExposed=clamp(.29+.62*oxide-.33*fresh+.22*(course-.5),0.,1.);

    float laneBend=(a.a-b.a)*1.30+(asphaltNoise(stationCircle*.028+vec2(3.08,side+4.1))-.5)*.48;
    float wheelDistance=min(abs(across-1.66-laneBend),abs(across-4.05-laneBend*.66));
    float trafficVariation=asphaltNoise(stationCircle*.049+vec2(side*.80,side+59.2));
    float motorTraffic=.55+.45*smoothstep(.20,.74,.48*course+.52*trafficVariation);
    float wearing=(1.-smoothstep(.16,.65+.13*trafficVariation,wheelDistance))*motorTraffic;
    float marginal=asphaltNoise(mesaDetail*2.12);
    float deposit=asphaltNoise(mesaDetail*vec2(.27,.62)+vec2(16.8,-.77));
    float reliefNoise=(a.r-b.r)*1.29+(a.a-b.a)*1.72+.27*(marginal-.5);
    float apron=smoothstep(-.34,1.23,shoulderDistance+reliefNoise);
    float fan=smoothstep(.40,.79,.43*deposit+.57*course);
    // Two sheltered banks accumulate washed fines. Small lobes end within
    // the margin of the lane and leave long clear intervals between them.
    float sideBank=mesaCourseBand(chainage,vec2(451.,669.),66.)*step(0.,side)+
                   mesaCourseBand(chainage,vec2(1738.,1922.),70.)*step(side,0.);
    float vergePixel=mesaRoadPixel.x+.12*mesaRoadPixel.y;
    float dustDistance=shoulderDistance+.77*(deposit-.5);
    float spillLimit=sideBank*(.226+1.03*fan);
    float braid=0.,spill=0.,ravelledEdge=0.;
    bool edgeVisible=abs(shoulderDistance-.061)<.11601+max(.0007,vergePixel);
    if(edgeVisible||(sideBank>0.&&dustDistance+spillLimit>-1.38)){
     float flow=asphaltNoise(.108*stationCircle+vec2(.96*side*shoulderDistance,2.3*side+.34*shoulderDistance));
     braid=smoothstep(.42,.81,.56*flow+.30*deposit+.14*course);
     spill=sideBank*braid*(.226+1.03*fan);
     ravelledEdge=asphaltLine(shoulderDistance-.061-.092*(flow-.5),.032+.038*braid,vergePixel);
    }
    float finger=smoothstep(-1.38,-.06,dustDistance+spill)*(.16+.84*fan);
    float dusty=mix(.074,.83,fan)*apron+.26*finger*(1.-apron)+.18*sideBank*braid*finger;
    dusty=clamp(dusty,0.,.9);
    float useLane=wearing*(1.-apron);

    vec3 rolling=textureLod(mesaField,gritUV,3.45).rgb;
    vec3 eroded=textureGrad(mesaField,gritUV,gritDx,gritDy).rgb;
    vec3 chips=clamp((eroded-rolling)/max(rolling,vec3(.055)),-.40,.44);
    float mineral=clamp((detail.b-.5)*mix(2.84,1.59,useLane),-.45,.56);
    float closeContrast=(.63+.34*stoneExposed)*granule;
    float slag=1.+mineral*closeContrast;
    vec3 ash=mix(vec3(.071,.071,.070),vec3(.102,.100,.094),stoneExposed);
    vec3 oldBinder=mix(ash,field.rgb*vec3(.91,.915,.909),.37);
    oldBinder*=1.+chips*(.55+.46*stoneExposed)*(1.-.43*useLane);
    vec2 repair=${shoulder?'vec2(0.)':'mesaWearRepair(roadLocal,mesaRoadPixel,mesaDetail)'};
    vec3 replaced=mix(oldBinder*vec3(.70,.739,.785),oldBinder*vec3(.96,.963,.956),deposit);
    vec3 binder=mix(oldBinder,replaced,repair.x*(.46+.30*(1.-useLane)));

    // Narrow awl-filled cracks along paver cuts. Joint shoulders are
    // millimetres to centimetres wide, so use analytical pixel coverage.
    float cut=asphaltNoise(stationCircle*.81+vec2(1.13,3.21));
    float joint=roadLocal.x+.092+.094*(cut-.5)+.034*(marginal-.5);
    float binderAge=smoothstep(.24,.79,asphaltNoise(stationCircle*.052+vec2(18.44,32.))+.19*oxide-.22*fresh);
    float seal=asphaltLine(joint,.006+.013*binderAge,mesaRoadPixel.x+.16*mesaRoadPixel.y);
    float ravel=asphaltLine(joint,.026+.039*cut,mesaRoadPixel.x+.14*mesaRoadPixel.y);
    float crack=mesaCracks(roadLocal,marginal,mesaRoadPixel)*(1.-apron)*(1.-.8*repair.x);
    float jointCoverage=smoothstep(.17,.76,.52*cut+.36*marginal+.12*course);
    binder*=1.-(${shoulder?'.10*ravel+.41*seal':'.055*ravel+.14*seal'})*binderAge*(.30+.70*jointCoverage);
    binder*=1.-.54*crack-.25*repair.y;
    // Weather darkening and the asphalt BRDF are still applied to these
    // same surface points. Mineral exposure is more apparent off the ruts.
    vec3 clean=binder*slag*(1.-useLane*(.215+.102*stoneExposed));
    vec3 mineralFines=mix(vec3(.147,.123,.096),vec3(.196,.134,.085),.31+.51*deposit)*
      (.77+.41*deposit+.35*chips.r)*slag;
    vec3 weathered=mix(clean,mineralFines,dusty);
    weathered*=1.-ravelledEdge*(.053+.093*fan);
    mesaPavedPolish=useLane;
    mesaFinish=clamp(.49+.247*field.a+.232*detail.a-.073*useLane+.070*dusty-.062*repair.x,.56,1.);
    mesaFinish=clamp(mesaFinish-.13*binderAge*seal+.15*chips.g*granule,.43,1.);
    mesaRelief=detail.rg*granule*(.52+.26*stoneExposed-.18*useLane+.09*dusty)*(1.-.49*seal*binderAge);
    ${shoulder?'':`
    // Aging follows spreading passes, the construction joint and the wheel
    // paths. Local porous sections expose the second photographed mix.
    vec4 paver=mesaLayCourses(roadLocal,stationCircle,mesaRoadPixel,course,marginal);
    float roadFace=(1.-apron)*(1.-smoothstep(-.68,.0,shoulderDistance));
    float rubbing=mesaRubber(roadLocal,stationCircle,mesaRoadPixel,trafficVariation,paver.x);
    float cracking=mesaFatigue(roadLocal,mesaRoadPixel,repair.x);
    float shouldersOfRuts=smoothstep(.06,.66,1.-rubbing)*(.60+.40*stoneExposed);
    float separation=roadFace*clamp(.18+.34*oxide+.26*paver.y+.18*paver.z,0.,.92);
    float pinholes=smoothstep(.46,.73,.39*deposit+.19*course+.42*marginal);
    float breakdown=max(pinholes*paver.y*(1.-.71*rubbing),repair.x*.67);
    float openStone=breakdown*roadFace;
    if(openStone>.001){
     vec4 pits=mesaGrains(mesaRavelling,mesaDetail+vec2(3.21,7.16),mesaDX,mesaDY);
     float clustered=clamp((pits.b-.47)*2.6,-.34,.38);
     weathered*=1.+clustered*openStone*(.45+.55*shouldersOfRuts);
     mesaRelief=mix(mesaRelief,pits.rg*granule*.98,openStone*.86);
     mesaFinish=mix(mesaFinish,clamp(.59+.36*pits.a,.58,.93),openStone*.59);
    }
    // Dense black binder on a fresh paving pass, bleached stone on the
    // adjoining old lift. The existing water level uses the same footprint.
    vec3 freshTone=vec3(.639,.665,.691),oldTone=vec3(1.073,1.062,1.042);
    weathered*=mix(vec3(1.),mix(oldTone,freshTone,paver.x),roadFace*(.64+.36*paver.y));
    float trafficFilm=rubbing*separation*(1.-.77*dusty);
    float tyreCentre=trafficFilm*(.76+.24*smoothstep(.20,.69,deposit));
    weathered*=1.-tyreCentre*(1.-.38*useLane);
    weathered+=weathered*chips*(.08+.21*shouldersOfRuts)*roadFace*(1.-.75*paver.x);
    weathered+=weathered*mineral*(.13+.22*shouldersOfRuts)*granule*roadFace*(1.-.54*rubbing);
    // The seal occupies the cut, the lighter lip is fractured aggregate,
    // with depletion alongside the compacted edge. Keep paint dirt separate.
    weathered*=1.+roadFace*(.27*paver.w-.31*paver.z-.32*repair.y-.49*cracking);
    mesaPavedPolish=max(useLane*.84,rubbing*roadFace);
    mesaFinish=clamp(mesaFinish-.087*trafficFilm+roadFace*(.037-.070*paver.z+.030*paver.w+.09*cracking),.43,1.);
    mesaRelief*=1.-.38*trafficFilm-.39*paver.z*roadFace;
    `}
    vec3 weather=diffuse/max(vec3(.035),mesaDryTone);
    diffuseColor.rgb=mix(diffuseColor.rgb,weathered*weather,mesaMix);
   }`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   ${transition}
   // The finish describes dry aggregate. Both hook orders leave glossy
   // patches to the weather shader once the surface is wet.
   roughnessFactor*=mix(1.,mesaFinish,mesaMix*smoothstep(.48,.78,roughness));`)
   .replace('#include <opaque_fragment>',`float mesaDryChips=mesaMix*smoothstep(.76,.94,roughnessFactor);
   outgoingLight=max(vec3(0.),outgoingLight-mesaDryChips*(.23-.12*mesaPavedPolish)*reflectedLight.directSpecular);
   #include <opaque_fragment>`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   // Keep the tangent frame valid where the shoulder fades within a quad.
   vec3 mesaFaceDx=dFdx(-vViewPosition),mesaFaceDy=dFdy(-vViewPosition);
   if(mesaMix>.001){
    vec3 n = nonPerturbedNormal;
    vec3 scan=normalize(n);
    if(any(notEqual(mesaRelief,vec2(0.)))){
     vec3 p=cross(mesaFaceDy,n),q=cross(n,mesaFaceDx);
     vec3 tangent=p*mesaDX.x+q*mesaDY.x,bitangent=p*mesaDX.y+q*mesaDY.y;
     float basis=inversesqrt(max(1e-10,max(dot(tangent,tangent),dot(bitangent,bitangent))));
     scan=normalize(n+basis*(tangent*mesaRelief.x+bitangent*mesaRelief.y));
    }
    normal = normalize(mix(normal,scan,mesaMix*mix(.62,.94,smoothstep(.46,.75,roughness))));
   }`);
 };
 mat.customProgramCacheKey=function(){return previousKey.call(this)+'|mesa-pavement-wearing-course-5-'+Number(shoulder);};
 mat.userData.mesaPavement={metres:range<0?length:range,macro:30,aggregate:2.2,shoulder};
 mat.needsUpdate=true;
}

function overlayPaint(T,material,map,range,roadWidth){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.uniforms.mesaPaintMetres={value:new T.Vector2(2/3,2/3)};
  shader.uniforms.mesaPaintAggregate={value:map};
  shader.uniforms.mesaPaintExtent={value:range};
  shader.uniforms.mesaPaintRoadWidth={value:roadWidth};
  withAsphaltCoordinates(shader,'mesaPaintPoint','mesaPaintMetres');
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec2 paintEdge; varying vec2 mesaPaintEdge;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nmesaPaintEdge=paintEdge;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
   varying vec4 mesaPaintPoint;
   varying vec2 mesaPaintEdge;
   uniform sampler2D mesaPaintAggregate;
   uniform float mesaPaintExtent,mesaPaintRoadWidth;
   ${ASPHALT_DETAIL_GLSL}
   ${COURSE_GRAINS_GLSL}`)
   .replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
   vec2 mesaPaintWorld=mesaPaintPoint.xy;
   vec2 px=dFdx(mesaPaintWorld),py=dFdy(mesaPaintWorld);
   float envelope=mesaPaintExtent<0.?1.:1.-smoothstep(mesaPaintExtent-40.,mesaPaintExtent,mesaPaintPoint.w);
   float chipMap=0.;
   float paintAge=smoothstep(.26,.77,asphaltNoise(mesaPaintWorld*.124+vec2(0.,52.)));
   if(envelope>.001){
    // Fade pigment losses by pixel footprint. The (station, offset) texture
    // does not determine how many pixels a millimetre chip occupies.
    float pixel=sqrt(abs(px.x*py.y-px.y*py.x));
    float scale=1.-smoothstep(.011,.057,pixel);
    float loss=0.;
    if(scale>0.){
     vec4 bed=mesaGrains(mesaPaintAggregate,mesaPaintWorld,px,py);
     loss=(1.-smoothstep(.32,.469,bed.b))*(.36+.64*paintAge);
    }
    float distress=asphaltNoise(mesaPaintPoint.zw*vec2(7.1,12.9));
    float edge=min(mesaPaintEdge.x,mesaPaintEdge.y-mesaPaintEdge.x);
    float damagedEdge=(.002+.024*distress*distress*distress)*(.41+.59*paintAge);
    float farEdge=mesaPaintEdge.y-mesaPaintEdge.x;
    float sandSide=smoothstep(mesaPaintRoadWidth-1.65,mesaPaintRoadWidth-.35,abs(mesaPaintPoint.z));
    float crumble=.007*paintAge*distress*mix(.5,1.,sandSide);
    float visiblePaint=smoothstep(damagedEdge-.002,damagedEdge+max(.002,pixel*.36),edge);
    visiblePaint*=smoothstep(crumble-.003,crumble+max(.005,pixel*.33),farEdge);
    float repaint=smoothstep(.33,.69,asphaltNoise(mesaPaintPoint.zw*vec2(.19,.086)+vec2(14.6,73.)));
    float oldCoat=clamp(diffuseColor.a+.20+.19*repaint+.23*(1.-scale),0.,1.);
    chipMap=loss*scale*envelope;
    diffuseColor.a=mix(diffuseColor.a,oldCoat*(1.-.55*chipMap)*mix(1.,visiblePaint,scale*.97),envelope);
    float gravelDust=sandSide*
      smoothstep(.40,.78,asphaltNoise(mesaPaintWorld*vec2(.85,.41))+.16*distress);
    float dirt=paintAge*(.09+.12*(1.-repaint))+.12*(1.-smoothstep(.004,.027,edge))+.21*gravelDust;
    diffuseColor.rgb*=1.-envelope*dirt-chipMap*.37;
   }`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.073*paintAge+.13*chipMap,.03,1.);`);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|mesa-marking-wear-5';};
 material.needsUpdate=true;
}

/** Install the local finish. Returns false outside Red Mesa or if a scan fails. */
export async function resurfaceMesa(T,track,{range=track?.length}={}){
 if(track?.circuitId!=='desert'||!track.root)return false;
 if(pending.has(track))return pending.get(track);
 const run=(async()=>{
  let asphalt=null,shoulder=null;
  const paint=new Set();
  track.root.traverse(o=>{
   if(o.isMesh&&o.userData.drivingSurface==='asphalt')asphalt=o.material;
   if(o.isMesh&&o.name.startsWith('Sealed road shoulder /'))shoulder=o.material;
   if(o.isMesh&&/central road paint|Reflective gypsum-white paint/.test(o.name))paint.add(o.material);
  });
  if(!asphalt||!shoulder)return false;
  // Request the scans alongside the stock materials. The
  // finished shader still attaches only after every input has settled.
  const [base,...loaded]=await Promise.allSettled([
   track.scansReady,...MAPS.map((name,i)=>openTexture(T,name,i===0))
  ]);
  if(base.status==='rejected'||loaded.some(t=>t.status==='rejected')){
   for(const t of loaded)if(t.status==='fulfilled')t.value.dispose();
   return false;
  }
  const limit=Number.isFinite(range)&&range>0&&range<track.length?range:-1;
  const maps=loaded.map(t=>t.value),config={maps,track,range:limit,repairs:repairIndex(T,track.length)};
  overlayPavement(T,asphalt,{...config,shoulder:false});
  overlayPavement(T,shoulder,{...config,shoulder:true});
  for(const material of paint)overlayPaint(T,material,maps[1],limit,track.width);
  return true;
 })();
 pending.set(track,run);
 const ok=await run.catch(()=>false);
 if(!ok)pending.delete(track);
 return ok;
}

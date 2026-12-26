// One rain surface, in road coordinates. The carriageway still shares its
// original triangles and contacts with the dry route. Heights below describe
// patch-scale drainage wear and surface water within those triangles.
// Runoff and rut profile reference: FHWA-SA-09-024, section II.
import {mesaRepairs} from '../../assets/track/mesa-pavement/repairs.mjs';
import {pavementRepairSettlement,surveyPavementRepairs} from '../../assets/track/asphalt/repairs.mjs';
import {rimRock} from '../../assets/track/asphalt/rim-rock.mjs';
import {roadCourses} from '../../assets/track/asphalt/regional-course.mjs';

const controllers=new WeakMap();
const MAX_DEPTH=.020;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){
 const t=clamp((x-a)/(b-a));
 return t*t*(3-2*t);
}
function hash(i,j,seed=0){
 let n=Math.imul(i+seed*19,0x45d9f3b)^Math.imul(j-seed*11,0x27d4eb2d);
 n=Math.imul(n^(n>>>16),0x7feb352d);
 return ((n^(n>>>15))>>>0)/4294967295;
}
function noise(x,y,seed){
 const i=Math.floor(x),j=Math.floor(y),u=smooth(0,1,x-i),v=smooth(0,1,y-j);
 return mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v);
}

// Priority flood with open drainage at the two unpaved edges. It gives the
// first spill elevation for each depression on the continuous closed route.
// The pond volume is then capped at a single cloudburst's shallow supply.
function spillDepth(heights,lanes,stations){
 const count=heights.length,seen=new Uint8Array(count),depth=new Float32Array(count);
 const keys=new Uint32Array(count),levels=new Float32Array(count);
 let size=0;
 function push(index,level){
  let i=size++;
  while(i>0){
   const p=(i-1)>>1;
   if(levels[p]<=level)break;
   keys[i]=keys[p];levels[i]=levels[p];i=p;
  }
  keys[i]=index;levels[i]=level;seen[index]=1;
 }
 for(let i=0;i<stations;i++){
  const a=i*lanes,b=a+lanes-1;
  push(a,heights[a]);push(b,heights[b]);
 }
 function visit(i,spill){
  if(seen[i])return;
  const floor=heights[i],level=Math.max(spill,floor);
  depth[i]=level-floor;
  push(i,level);
 }
 while(size){
  const i=keys[0],level=levels[0],key=keys[--size],value=levels[size];
  let p=0;
  while(p*2+1<size){
   let next=p*2+1;
   if(next+1<size&&levels[next+1]<levels[next])next++;
   if(levels[next]>=value)break;
   keys[p]=keys[next];levels[p]=levels[next];p=next;
  }
  if(size){keys[p]=key;levels[p]=value;}
  const across=i%lanes;
  if(across>0)visit(i-1,level);
  if(across<lanes-1)visit(i+1,level);
  const a=i>=lanes?i-lanes:i+count-lanes,b=i+lanes<count?i+lanes:i+lanes-count;
  visit(a,level);visit(b,level);
  // Permit diagonal runout from ruts and the ends of repaired patches.
  if(across>0){visit(a-1,level);visit(b-1,level);}
  if(across<lanes-1){visit(a+1,level);visit(b+1,level);}
 }
 return depth;
}

export function buildWaterField(track,{low=false,regional=track.circuitId!=='desert'}={}){
 // The six outlying courses have independently resurfaced travel lanes.
 // Do not copy the same age / rut depth to all four paths across a chainage.
 const independent=regional;
 const port=track.circuitId==='city';
 // Use the same lateral survey as the dry binder on resurfaced lanes.
 const wheelPaths=regional&&track.circuitId==='desert'?rimRock.wheelPaths:roadCourses[track.circuitId]?.wheelPaths;
 const [innerWheel,outerWheel]=wheelPaths??[1.66,4.03];
 const split=wheelPaths?(innerWheel+outerWheel)*.5:2.91;
 const pass=track.circuitId==='akina'&&Array.isArray(track.gutterRanges);
 const stationCount=low?1024:1536,lanes=low?57:73;
 const length=track.length,width=track.width,reach=width+1.84,ds=length/stationCount;
 const cross=2*reach/(lanes-1),height=new Float32Array(lanes*stationCount);
 const runoff=new Float32Array(height.length),wear=new Float32Array(height.length),grades=new Float32Array(stationCount);
 const onCourse=(d)=>1-smooth(width-.09,width+.48,Math.abs(d));
 const phase=(s)=>((s%length)+length)%length;
 const sections=Math.round(length/32),span=length/sections;
 const surveyed=independent?surveyPavementRepairs(track):null;
 const continuousRepairs=independent&&Object.hasOwn(roadCourses,track.circuitId);
 const packed=new Uint8Array(height.length*4);
 for(let i=0;i<stationCount;i++){
  const s=i*ds,row=i*lanes,station=s/span,sector=Math.floor(station);
  const grade=(track.sample(s+4).y-track.sample(s-4).y)/8;
  grades[i]=grade;
  const channel=pass?track.gutterAt(s):null;
  const oldSeat=noise(s/44,.61,3),sealAge=noise(s/19,.77,13);
  const rutDepth=.007+.032*smooth(.15,.80,oldSeat);
  const gutterSump=.032*smooth(.33,.78,noise(s/16,.81,8))*(1-.55*smooth(.01,.07,Math.abs(grade)));
  const repairCell=surveyed?Math.floor(s/surveyed.pitch):-1;
  const localRepair=surveyed?.repairs[repairCell];
  let adjoiningRepair=null;
  if(continuousRepairs){
   const along=s-repairCell*surveyed.pitch;
   if(along<3.1)adjoiningRepair=surveyed.repairs[repairCell-1];
   if(along>surveyed.pitch-3.1)adjoiningRepair=surveyed.repairs[repairCell+1];
  }
  const repairs=!independent&&track.circuitId==='desert'?mesaRepairs.filter(patch=>Math.abs(s-patch.station)<patch.halfLength+.48):[];
  const pits=[];
  for(let k=sector-1;k<=sector+1;k++){
   const q=(k+sections)%sections;
   for(let j=0;j<3;j++){
    const offset=(.10+.75*hash(q,j,11))*span,station=k*span+offset;
    if(Math.abs(s-station)>7.9)continue;
    const lateral=(hash(q,j,29)*2-1)*(width-.48);
    pits.push({
     d:lateral,
     fraction:(s-station)/(2.03+5.69*hash(q,j,12)**1.5),
     reach:.31+1.15*hash(q,j,9),
     depth:.013+.043*hash(q,j,52)**.75,
     yaw:.10*(hash(q,j,14)-.5),
    });
   }
  }
  for(let j=0;j<lanes;j++){
   const d=-reach+j*cross,abs=Math.abs(d),index=row+j,paved=onCourse(d);
   const side=Math.sign(d),drift=noise(s/31,side*.74,7),wornSide=noise(s/10.7,d*.44,27);
   const wheelShift=.50*(drift-.5)+.25*(noise(s/15,side*1.13,4)-.5);
   const rel=abs+wheelShift,nearLine=Math.min(Math.abs(rel-innerWheel),Math.abs(rel-outerWheel-.33*(drift-.5)));
   const rut=(1-smooth(.095,.45+wornSide*.30,nearLine))*paved*(.67+.33*wornSide);
   const gutterCenter=width-.28-.33*noise(s/21,side,16);
   const drain=pass?0:1-smooth(.05,.44,Math.abs(abs-gutterCenter));
   const cut=channel?.side===side?(1-smooth(.079,.31,Math.abs(d-channel.center)))*smooth(.015,.082,channel.depth):0;
   const lowBand=1-smooth(.31,.98,Math.abs(abs-gutterCenter+.23));
   let pocket=pavementRepairSettlement(localRepair,s,d);
   if(adjoiningRepair?.active)pocket=Math.max(pocket,pavementRepairSettlement(adjoiningRepair,s,d));
   for(const q of pits){
    const dd=(d-q.d-q.fraction*q.yaw)/q.reach;
    const k=q.fraction*q.fraction+dd*dd+(noise(s*.69,d*1.95,32)-.5)*.32;
    pocket=Math.max(pocket,q.depth*(1-smooth(.12,1.12,k)));
   }
   for(const patch of repairs){
    const along=s-patch.station,across=d-patch.lateral+along*patch.skew;
    const limit=Math.max(Math.abs(across)/patch.halfWidth,Math.abs(along)/patch.halfLength);
    const irregular=(noise(s*.93,d*2.2,16)-.5)*.16;
    pocket=Math.max(pocket,patch.depth*(1-smooth(.38,1.08,limit+irregular)));
   }
   // About 1–3 cm of locally aged wearing course without changing geometry,
   // and millimetric irregularity between drains and around the seal edge.
   const macro=noise(s/8.4,d*.71,10),grain=noise(s*.94,d*2.2,16);
   const wearing=(macro-.5)*.010+(grain-.5)*.004;
   let localRut=rutDepth;
   if(independent){
    const strip=side*(rel<split?1:2);
    const traffic=noise(s/13.4,strip*1.82,27);
    const consolidation=noise(s/5.3,strip*4.81,31);
    localRut*=.16+.82*smooth(.31,.72,.64*traffic+.36*consolidation);
    // The port has almost no longitudinal fall. Water drains laterally out
    // of shallow wheel depressions between the deeper settlement pockets.
    if(port)localRut*=.19+.41*smooth(.31,.75,noise(s/3.8,strip*1.73,77));
   }
   if(pass)localRut*=mix(.92,.40,smooth(.027,.11,Math.abs(grade)));
   height[index]=track.surfaceY(s,d)+wearing-rut*localRut-paved*pocket-drain*gutterSump;
   const toEdge=smooth(width-1.85,reach-.26,abs);
   const feeder=smooth(.015,.093,Math.abs(grade))*(.20+.8*toEdge);
   const interruptions=smooth(.24,.74,.57*noise(s/30,d*.76,46)+.43*noise(s/8.7,d*1.3,37));
   // Anisotropic patches of glossy binder remain between the shoulders and
   // between the four main wheel paths. Water streaks follow the road grade.
   const satin=.09+.22*noise(s/27,d*.78,59);
   const shoulderFlow=pass?(.09+.26*drift)*interruptions:(.16+.37*drift);
   runoff[index]=clamp((satin+(.112+.64*interruptions)*rut+shoulderFlow*lowBand+.09*feeder)*paved+.58*cut);
   wear[index]=clamp(.63*sealAge+.24*grain+.22*rut);
  }
 }
 const retained=spillDepth(height,lanes,stationCount);
 let coreCount=0,poolCount=0,sum=0;
 for(let i=0;i<stationCount;i++){
  const s=i*ds,grade=Math.abs(grades[i]);
  for(let j=0;j<lanes;j++){
   const q=i*lanes+j,d=-reach+j*cross,abs=Math.abs(d);
   const shoulder=smooth(width-.26,width+1.48,abs);
   const feed=runoff[q],old=wear[q];
   const wetPatch=noise(s/23,d*.39,30);
   const rimDry=1-.76*shoulder;
   // Depth is measured in metres. Large closed basins never turn the entire
   // track into a lake. Inclined ruts carry a thinner, rougher moving film.
   const supply=(.009+wetPatch*.015)*mix(1,pass?.43:.65,smooth(.027,.11,grade))*rimDry;
   const head=Math.min(retained[q],supply);
   const moving=(.0007+.0028*smooth(.32,.87,feed))*feed*rimDry;
   const localDepth=Math.max(0,head+moving-.0015*(1-rimDry));
   const wetness=clamp((.25+.49*wetPatch+.22*feed+.13*old-.19*smooth(.07,.13,grade))*(1-.21*shoulder));
   const base=q*4;
   packed[base]=Math.round(255*clamp(localDepth/MAX_DEPTH));
   packed[base+1]=Math.round(255*wetness);
   packed[base+2]=Math.round(255*old);
   packed[base+3]=Math.round(255*feed);
   if(abs<=width){coreCount++;if(localDepth>.004)poolCount++;sum+=wetness;}
  }
 }
 function sample(s,d,out){
  const f=phase(s)/ds,r=Math.min(stationCount-1,Math.floor(f)),v=f-r;
  const row0=r*lanes,row1=((r+1)%stationCount)*lanes;
  const shift=clamp((d+reach)/cross,0,lanes-1),x=Math.floor(shift),x1=Math.min(lanes-1,x+1),u=shift-x;
  for(let c=0;c<4;c++){
   const a=mix(packed[(row0+x)*4+c],packed[(row0+x1)*4+c],u);
   const b=mix(packed[(row1+x)*4+c],packed[(row1+x1)*4+c],u);
   out[c]=mix(a,b,v)/255;
  }
  return out;
 }
 return {data:packed,lanes,stationCount,reach,length,sample,independent,port,pass,
  surveyed,pondFraction:poolCount/coreCount,meanPorousWetness:sum/coreCount};
}

const HEADER=`
varying vec4 mesaWaterPoint;
uniform sampler2D mesaDrainage;
uniform vec4 mesaDrainageDimensions;
uniform float mesaRainClock;
uniform vec3 roadSupply; // pore moisture, pooled volume, falling rain
uniform vec3 mesaWaterSky;
float mesaWaterHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float mesaWaterNoise(vec2 p){
 vec2 cell=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
 vec2 a=vec2(mesaWaterHash(cell),mesaWaterHash(cell+vec2(1.,0.)));
 vec2 b=vec2(mesaWaterHash(cell+vec2(0.,1.)),mesaWaterHash(cell+vec2(1.,1.)));
 return mix(mix(a.x,a.y,f.x),mix(b.x,b.y,f.x),f.y);
}
vec2 mesaRainRing(vec2 p,float time,float spacing,float rate,vec2 phase,float pixelSize){
 vec2 uv=p/spacing+phase,cell=floor(uv);
 float k=mesaWaterHash(cell+phase),j=mesaWaterHash(cell+vec2(16.1,-18.7));
 vec2 anchor=vec2(.23)+vec2(k,j)*.54;
 vec2 rel=(fract(uv)-anchor)*spacing;
 float r=max(.003,length(rel)),age=fract(time*rate*(.66+j*.54)+k);
 float wave=.015+.195*age;
 float delta=r-wave;
 float env=(1.-smoothstep(.010,.031+pixelSize,abs(delta)))* (1.-age);
 env*=smoothstep(.10,.75,k)*(1.-smoothstep(.007,.043,pixelSize));
 return rel/r*env*sin(delta*186.)*.081;
}`;

function attach(T,material,field,uniforms,{low,shoulder,channel,grandDesert}){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
 const unit=shoulder?2:2.1,along=field.length/Math.round(field.length/unit);
 const air=uniforms.sky;
 const waterCourse=field.independent&&!channel?uniforms.wearingCourse:null;
 const portFilm=field.port&&waterCourse&&!low&&!shoulder;
 const onSeal=field.independent&&!shoulder&&!channel;
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  Object.assign(shader.uniforms,{
   mesaDrainage:{value:uniforms.texture},mesaRainClock:uniforms.clock,mesaWaterSky:air,roadSupply:uniforms.supply,
   ...(!low?{mesaWetCar:uniforms.car}:{}),
   ...(waterCourse?{wetPoreProfile:waterCourse.rain,wetLobeProfile:waterCourse.lobes}:{}),
   mesaDrainageDimensions:{value:new T.Vector4(field.reach,field.length,field.lanes,field.stationCount)},
   mesaWaterMetres:{value:new T.Vector2(unit,along)}
  });
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
uniform vec2 mesaWaterMetres;
varying vec4 mesaWaterPoint;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
mesaWaterPoint = vec4((modelMatrix*vec4(position,1.)).xz,uv*mesaWaterMetres);`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\n'+HEADER+(!low?'\nuniform vec3 mesaWetCar;':'')+
    (waterCourse?'\nuniform vec4 wetPoreProfile;\nuniform vec3 wetLobeProfile;':''))
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
vec2 mesaXY=mesaWaterPoint.xy;
float mesaU=(mesaWaterPoint.z/(2.*mesaDrainageDimensions.x)+.5)*(1.-1./mesaDrainageDimensions.z)+.5/mesaDrainageDimensions.z;
float mesaV=mesaWaterPoint.w/mesaDrainageDimensions.y+.5/mesaDrainageDimensions.w;
vec4 mesaWater=texture2D(mesaDrainage,vec2(mesaU,mesaV));
// Scaling the measured depth before the threshold shrinks a receding
// puddle along its perimeter. A single opacity would fade a fixed shape.
mesaWater.r*=roadSupply.y;
float mesaFine=mesaWaterNoise(mesaXY*12.4+vec2(.89,12.44));
float mesaWidth=max(length(dFdx(mesaXY)),length(dFdy(mesaXY)));
float mesaWaterDetail=1.-smoothstep(.045,.22,mesaWidth);
float mesaDepth=max(0.,mesaWater.r*.020+(mesaFine-.5)*.0024*mesaWaterDetail);
${field.independent?`// Resolved aggregate breaks the meniscus across a rut. Beyond the
// pixel footprint of the stones the mixed surface stays rougher than a pool.
float mesaMarginal=mesaWaterNoise(mesaXY*vec2(2.41,1.73));
mesaDepth=max(0.,mesaDepth-${field.pass?'.0017':'.0044'}*(1.-mesaMarginal)*smoothstep(0.,.004,mesaDepth));
float mesaPool=smoothstep(.0027,.0125,mesaDepth)*(.70+.17*mesaMarginal+.13*mesaWaterDetail);
${waterCourse?`// Rills occupy gaps between aggregate in the wearing course.
vec2 regionalWaterRoad=mesaWaterPoint.zw;
float regionalWaterDrift=mesaWaterNoise(regionalWaterRoad*vec2(1.9,.24)+vec2(19.6,31.));
float regionalWaterRill=mesaWaterNoise(regionalWaterRoad*vec2(3.8,.84)+vec2(.6,regionalWaterDrift*1.43));
float regionalWaterBraid=mix(regionalWaterDrift,regionalWaterRill,.51*mesaWaterDetail);
float regionalWaterStone=${field.pass?'.00060+.0025':'.0013+.0051'}*wetPoreProfile.x*regionalWaterBraid;
mesaDepth=max(0.,mesaDepth-regionalWaterStone*smoothstep(.0,.006,mesaDepth));
float regionalWaterLip=1.-smoothstep(.30,.83,.60*regionalWaterBraid+.4*mesaMarginal);
mesaPool=smoothstep(${field.pass?'.00155,.0061':'.0037,.0137'},mesaDepth)*mix(.48,.93,regionalWaterLip)*
 (1.-.25*smoothstep(.19,1.42,max(abs(dFdx(regionalWaterRoad.y)),abs(dFdy(regionalWaterRoad.y)))));
`:''}
${portFilm?`// Millimetres of water above the compacted aggregate join into a
// shallow reflective sheet. The unsmoothed peaks remain separate.
vec2 portPixel=fwidth(mesaWaterPoint.zw);
float portGrain=mesaWaterNoise(mesaXY*vec2(3.1,2.2)+vec2(7.1,15.6));
float portRims=.00072+.0026*(.66*regionalWaterBraid+.34*mix(.46,portGrain,mesaWaterDetail));
float portStanding=max(0.,.020*mesaWater.r-portRims);
float portConcentration=smoothstep(.00067,.0069,portStanding);
float portFringe=smoothstep(.34,.82,.58*portGrain+.42*regionalWaterRill);
float portUnbroken=mix(.33,.86,regionalWaterLip)*mix(.81,1.,portFringe)*
 (1.-.29*smoothstep(.23,1.92,portPixel.y));
mesaPool=portConcentration*portUnbroken;
`:field.port?`// Punctures in the film from coarse aggregate and tyre stirring.
float portShear=mesaWaterNoise((mat2(.63,.78,-.78,.63)*mesaXY)*vec2(1.75,.91));
mesaPool*=.26+.50*smoothstep(.29,.86,.66*portShear+.34*mesaMarginal);`:''}`:
`// Water sits below the crown of the coarse chips. Break the meniscus
// on their exposed edges, with a smoother transition as the footprint grows.
float mesaChip=mesaWaterNoise(mat2(.91,.414,-.414,.91)*mesaXY*vec2(2.3,3.7));
// Shallow water strands between the longitudinal lips of the wearing
// course. Use chainage and crossfall, keeping patch widths in road metres.
// The second sample bends and interrupts these rims over a few metres.
vec2 mesaRut=mesaWaterPoint.zw;
float mesaFurrow=mesaWaterNoise(mesaRut*vec2(1.31,.43)+vec2(.76,-2.5));
float mesaRidge=mesaWaterNoise(mesaRut*vec2(5.8,1.12)+vec2(mesaFurrow*2.91,.8));
vec2 mesaPitch=max(abs(dFdx(mesaRut)),abs(dFdy(mesaRut)));
float mesaNarrow=1.-smoothstep(.079,.30,mesaPitch.x);
float mesaSkim=mix(mesaFurrow,mesaRidge,.61*mesaNarrow);
float mesaCrest=(.00081+.0033*mix(.52,mesaChip,mesaWaterDetail)+
 .0068*smoothstep(.37,.80,mesaSkim))*(.73+.27*mesaWaterDetail);
mesaDepth=max(0.,mesaDepth-mesaCrest*smoothstep(.0,.005,mesaDepth));
float mesaPool=smoothstep(.00176,.0136,mesaDepth)*mix(.48,.96,
 smoothstep(.08,.85,1.-mesaSkim))*(1.+.23*(mesaFine-.5)*mesaWaterDetail);
// At grazing angles a projected pixel spans several metres of crown and
// pool. Retain a broken, diffuse reflection across the unresolved water.
float mesaSubpixel=smoothstep(.22,2.25,mesaPitch.y);
mesaPool*=1.-.33*mesaSubpixel;`}
float mesaFlow=smoothstep(.16,.78,mesaWater.a)*roadSupply.x;
float mesaPore=smoothstep(.21,.82,mesaWater.g)*roadSupply.x;
// Road direction guides the water supply, while the binder retains a patchy
// film through its pores, aggregate and the edges of old repairs.
vec2 mesaVeins=mat2(.86,.51,-.51,.86)*mesaXY;
float mesaPatch=mesaWaterNoise(mesaVeins*vec2(.71,.48)+vec2(23.7,-5.8));
mesaPatch=mix(mesaPatch,mesaWaterNoise(mesaVeins*vec2(3.1,2.3)),.37*mesaWaterDetail);
float mesaPebble=mix(.5,mesaFine,mesaWaterDetail);
float mesaPoreFilm=smoothstep(.35,.71,.57*mesaWater.g+.34*mesaPatch+.09*mesaWater.b);
float mesaBrokenFilm=mesaPoreFilm*roadSupply.x*mix(.61,1.,smoothstep(.19,.81,mesaPatch*.72+mesaPebble*.28));
${waterCourse?`mesaBrokenFilm*=mix(.63,1.,regionalWaterLip)*wetPoreProfile.y;`:''}
float mesaSheet=max(${field.independent?'.27':'.39'}*mesaBrokenFilm+.065*mesaFlow*mesaBrokenFilm,mesaPool*.85);
float mesaWet=max(mesaPore*.72,mesaSheet);
${onSeal?`// The stone sample encodes light exposed grains in B and roughness
// in A. The film first bridges the shallow pockets between crests.
float poreFloor=mesaPebble;
#ifdef REGIONAL_GRAIN_SAMPLE
 float crests=clamp(.5+3.34*(regionalClose.b-.5)+.63*(regionalClose.a-.86),.04,.96);
 poreFloor=mix(mesaPebble,1.-crests,regionalScanNear*.78);
#endif
float surfaceSupply=.42*mesaPore+.30*mesaBrokenFilm+.28*smoothstep(.0005,.005,mesaWater.r*.020);
float meniscus=smoothstep(.26,.76,surfaceSupply+.31*(poreFloor-.48))*
  mix(.51,1.,smoothstep(.26,.73,mesaPatch))*(1.-.56*mesaPool);
mesaSheet=max(mesaSheet,.56*meniscus);
mesaWet=max(mesaWet,.83*meniscus);`:''}
${field.pass&&waterCourse?`// Water above the road binder remains below the aggregate crests
// on a grade. It catches lamps even when there is no deep pool.
float harunaFilm=roadSupply.x*smoothstep(.32,.78,.59*mesaWater.g+.24*regionalWaterLip+
 .25*mesaPatch+.12*mesaFlow)*(.42+.58*regionalWaterLip)*(.76+.24*mesaPebble);
// Blend unresolved patches to their average. The high-contrast
// return uses reflected foliage, not a white copy of the sky dome.
float binderFootprint=smoothstep(.04,.46,mesaWidth);
// The packed asphalt sample carries the actual exposed chips and their
// roughness. Retention follows the pores between those chips. At grazing
// angles, blend back to the coverage of the coarser drainage field.
float harunaCrevices=mesaPebble;
#ifdef HARUNA_CHIP_SCAN
 float harunaChips=clamp(.57+2.6*(.5-regionalClose.b)+1.34*(.78-regionalClose.a),0.,1.);
 harunaCrevices=mix(mesaPebble,harunaChips,regionalScanNear*.82);
#endif
harunaFilm*=mix(.43,1.19,smoothstep(.24,.78,harunaCrevices))*(1.-.39*binderFootprint);
harunaFilm=mix(harunaFilm,.32*mesaPore,binderFootprint);
harunaFilm=min(harunaFilm,1.);
mesaSheet=max(mesaSheet,.28*harunaFilm);
mesaWet=max(mesaWet,.86*harunaFilm);`:''}
#ifdef FREIGHT_PAVEMENT
// Dark capillary fill between the brushed ridges of the loading aprons.
// A joint retains water after the swept concrete has lost its coherent film.
float quayWater=roadSupply.x*setConcrete*smoothstep(.18,.77,.49*mesaWater.g+.28*regionalWaterLip+
 .29*mesaPatch+.32*binderSeam+.095*mesaBrokenFilm);
float apronSheet=quayWater*(.44+.41*mesaPebble);
mesaWet=max(mesaWet,quayWater);
mesaSheet=max(mesaSheet,apronSheet*.74);
diffuseColor.rgb*=1.-.38*quayWater;
#endif
float mesaDryRgh=roughnessFactor;
float mesaDampRgh=clamp(${waterCourse?'wetPoreProfile.w':field.independent?'.64':'.57'}+.15*(1.-mesaWater.b)-.13*mesaBrokenFilm-.030*mesaFlow,.44,.82);
roughnessFactor=mix(mesaDryRgh,mesaDampRgh,mesaWet);
#ifdef FREIGHT_PAVEMENT
roughnessFactor=mix(roughnessFactor,.347+.115*(1.-mesaFine),apronSheet);
#endif
${onSeal?`roughnessFactor=mix(roughnessFactor,.47+.11*(1.-poreFloor),meniscus*.78);`:''}
${field.pass&&waterCourse?`roughnessFactor=mix(roughnessFactor,.457-.139*harunaCrevices,harunaFilm);`:''}
roughnessFactor=mix(roughnessFactor,${waterCourse?'.205+.04*wetPoreProfile.z':'.131'}+.19*(1.-mesaPool)+.027*(1.-mesaWater.b),mesaPool*.95);
diffuseColor.rgb*=mix(1.,${waterCourse?'.63+.13*wetPoreProfile.z':'.61'},mesaPore)*
 mix(1.,${waterCourse?'.77':'.72'},max(.25*mesaBrokenFilm,mesaPool));
${channel?`// A flowing, nonuniform film remains in the moulded bed.
float drainWater=roadSupply.x*(1.-smoothstep(.055,.138,abs(abs(mesaWaterPoint.z)-5.91)))*
                  smoothstep(.08,.84,.76*mesaFlow+.24*mesaFine);
roughnessFactor=mix(roughnessFactor,.27+.09*(1.-mesaFine),.64*drainWater);
diffuseColor.rgb*=1.-.28*drainWater;
mesaSheet=max(mesaSheet,drainWater*.42);`:''}`)
   .replace('#include <clearcoat_normal_fragment_begin>',`
vec3 mesaBaseNormal=nonPerturbedNormal;
// The analytic plane on a deep pool becomes slightly more level than the
// underlying chip-seal, but edge and moving sheets retain grade and crown.
vec3 mesaLevel=normalize(mix(mesaBaseNormal,mat3(viewMatrix)*vec3(0.,1.,0.),mesaPool*.42));
normal=normalize(mix(normal,mesaLevel,.12*mesaPore+.12*mesaBrokenFilm+.62*mesaPool));
float mesaRippleRange=1.-smoothstep(8.,21.,length(vViewPosition));
vec2 mesaWaterRings=vec2(0.);
float mesaRippleSurface=max(mesaPool,.53*mesaBrokenFilm);
if(mesaRippleSurface>.24 && mesaRippleRange>0.){
 vec2 wind=vec2(sin(dot(mesaXY,vec2(8.1,3.4))+mesaRainClock*.81),
                cos(dot(mesaXY,vec2(-3.2,6.1))-mesaRainClock*.58))*.007;
 mesaWaterRings=mesaRainRing(mesaXY,mesaRainClock,.69,1.21,vec2(.31,.71),mesaWidth);
 ${low?'':'mesaWaterRings+=mesaRainRing(mesaXY,mesaRainClock,.93,.83,vec2(8.17,4.83),mesaWidth)*.58;'}
 mesaWaterRings*=roadSupply.z;
 vec2 mesaDisturbance=(wind+mesaWaterRings)*mesaRippleSurface*mesaRippleRange;
 normal=normalize(normal+mat3(viewMatrix)*vec3(mesaDisturbance.x,0.,mesaDisturbance.y));
 mesaWaterRings*=mesaRippleRange;
}
#include <clearcoat_normal_fragment_begin>`)
   .replace('#include <opaque_fragment>',`
vec3 mesaView=normalize(vViewPosition);
vec3 mesaFilmNormal=normalize(mix(normal,mesaLevel,.43*mesaSheet));
float mesaCos=max(0.,dot(mesaFilmNormal,mesaView));
float mesaWaterFresnel=.0204+.9796*pow(1.-mesaCos,5.);
// Keep the integrated sky for sub-pixel grain. When a depth resolve is
// available, let its ray see the actual cliff rather than the sky behind it.
float mesaWetted=mesaSheet*mix(.64,1.,mesaPebble)*mix(.74,1.,mesaWater.b);
float mesaReflectedSky=mesaWaterFresnel*mesaWetted*${low?'.43':grandDesert?'.30':'.22'};
${low||field.independent?'':`// Resolve an image only where water joins between chips. Fractional
// coverage replaces part of the diffuse cloud lobe at the same point.
float mesaInterface=smoothstep(.00055,.0043,mesaDepth)*
  smoothstep(.09,.72,mesaBrokenFilm+.47*mesaPool-.15*mesaChip);
mesaInterface=max(mesaPool,mesaInterface);
mesaReflectedSky*=1.-.78*mesaInterface;
// Leave the broad sky lobe to scattered droplets on the exposed chips.
mesaReflectedSky+=mesaWaterFresnel*.071*mesaBrokenFilm*(1.-mesaInterface)*
 (.28+.72*mesaFurrow)*(.51+.49*mesaPebble);`}
vec3 mesaSkyRadiance=mesaWaterSky*.73;
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
 vec3 mesaRay=normalize(reflect(-mesaView,mesaFilmNormal));
 vec3 mesaWorldRay=inverseTransformDirection(mesaRay,viewMatrix);
 float mesaFilmRoughness=mix(.56,.24,mesaPool)+.061*(1.-mesaPebble);
 vec3 mesaLight=textureCubeUV(envMap,envMapRotation*mesaWorldRay,mesaFilmRoughness).rgb;
 // A coarse wet surface distributes incident highlights over its lobe.
 // Compress the photo's brightest cloud openings before the film blend.
 const vec3 mesaLum=vec3(.2126,.7152,.0722);
 float mesaCloudLuma=dot(mesaLight,mesaLum);
 float mesaHorizonLuma=max(.16,dot(mesaWaterSky,mesaLum)*1.35);
 mesaLight/=1.+.95*max(0.,mesaCloudLuma-mesaHorizonLuma)/mesaHorizonLuma;
 mesaSkyRadiance=mix(mesaSkyRadiance,mesaLight,.72);
#endif
${field.independent?`// The carriageway is covered by overcast sky. Preserve the integrated
// sky lobe but replace the extra hard glint of the collimated key with a
// broad wet response. Water's normal-incidence reflectance is 2%, versus
// the standard dielectric's 4%. Keep the uncovered asphalt unchanged.
float layeredWater=clamp(.32*mesaBrokenFilm+.20*mesaPore+mesaPool,0.,1.);
outgoingLight-=layeredWater*(${field.port?(waterCourse?
 '.89*reflectedLight.directSpecular+.46*reflectedLight.indirectSpecular':
 '.95*reflectedLight.directSpecular+.68*reflectedLight.indirectSpecular'):
 field.pass?'.41*reflectedLight.directSpecular+.30*reflectedLight.indirectSpecular':
 '.79*reflectedLight.directSpecular+.31*reflectedLight.indirectSpecular'});
outgoingLight=max(outgoingLight,vec3(0.));`:`// In the gorge a shallow rut sees the cloud vault and the cliffs.
// Avoid duplicating the overcast highlight as a sharp directional glint.
float mesaCoating=clamp(.31*mesaPore+.46*mesaBrokenFilm+.77*mesaPool,0.,1.);
outgoingLight=max(vec3(0.),outgoingLight-mesaCoating*(
  .83*reflectedLight.directSpecular+.43*reflectedLight.indirectSpecular));`}
${waterCourse?`
// Most cloud light arrives through the broad lobe on exposed wet aggregate.
// The saturated pores retain part of that light before surface water joins
// up into a continuous reflection. Reduce it around the small settled pools.
float wetCloudLobe=wetPoreProfile.z*mesaPore*(.050+.095*mesaWaterFresnel)*
 (.46+.38*regionalWaterLip+.16*mesaPebble)*(1.-.46*mesaPool);
mesaReflectedSky+=wetCloudLobe;
`:''}
${field.pass&&waterCourse?`
// The unresolved sky is a broad lobe on the exposed portion of a wet
// chip. Only contiguous, settled water returns a bright grazing glint.
// This affects neither lamp contributions nor resolved screen-space hits.
float harunaGloss=mix(.55,1.,smoothstep(.21,.77,regionalWaterLip*.48+.52*harunaCrevices));
float harunaOpening=.64;
#ifdef PASS_WET_APERTURE
 harunaOpening=passWetAperture;
#endif
float harunaGrazing=smoothstep(.065,.51,mesaCos);
float harunaVault=mix(.23,.96,harunaOpening)*mix(.58,1.,harunaGrazing);
mesaReflectedSky*=(.31+.43*mesaPool+.12*mesaWater.b)*harunaVault*harunaGloss;
`:''}
${onSeal&&!field.pass?`// Couple cloud radiance to actual sky visibility in the reflected
// direction. A valley wall can occupy the same angle as a bright sky.
float skyWindow=.67;
#ifdef PASS_WET_APERTURE
 skyWindow=passWetAperture;
#endif
float reflectedFilm=mesaWaterFresnel*(${low?'.24*meniscus+.19*mesaPool':'.061*meniscus+.048*mesaPool'});
mesaReflectedSky=(mesaReflectedSky+reflectedFilm)*mix(.19,1.,skyWindow);`:''}
outgoingLight=mix(outgoingLight,mesaSkyRadiance,mesaReflectedSky);
#include <opaque_fragment>`)
   .replace('#include <dithering_fragment>',`
#include <dithering_fragment>
${low?'':`// Close glossy films resolve true pixels of the car. The broad filtered
// sky response above handles the rest of the road without tracing every pixel.
float mesaNearCar=(1.-smoothstep(2.9,5.7,distance(mesaXY,mesaWetCar.xy)))*mesaWetCar.z;
float mesaTrace=smoothstep(.0037,.011,mesaDepth)*(1.-smoothstep(17.,42.,length(vViewPosition)));
float mesaTraceWet=max(.22+.40*mesaPore+.33*mesaBrokenFilm+.09*mesaPatch,mesaPool);
float mesaSsrTexture=mix(.60,.97,mesaPatch*.71+mesaPebble*.29)*(1.-.14*smoothstep(.008,.046,length(mesaWaterRings)));
float mesaSideReflection=smoothstep(.12,.70,mesaTraceWet)*(.72+.24*mesaWaterFresnel)*mesaSsrTexture;
// Keep standing water distinct from the thin film left on adjacent
// grain. Angular reflectance is resolved separately at the water interface.
float mesaTraceHorizon=(.15*mesaBrokenFilm+.55*mesaPool)*(.48+.52*mesaPebble);
float mesaTraceConfidence=max(max(.34*mesaTrace,mesaTraceHorizon),mesaNearCar*mesaSideReflection);
${grandDesert?`// Damp chip seal scatters the cloud light in its broad lobe above.
// Joined water returns an image of the bright sky or shaded canyon rim.
float mesaStanding=smoothstep(.0024,.0087,mesaDepth)*(.43+.29*mesaPool);
float mesaVisibleStanding=mesaStanding*(1.-smoothstep(14.,37.,length(vViewPosition)));
float mesaContact=mesaNearCar*(.20+.18*mesaPore+.32*mesaPool)*mesaSideReflection;
mesaTraceConfidence=max(mesaVisibleStanding,mesaContact);
`:field.independent?`// Reflection coverage falls between individual rivulets. Avoid tracing
// a full, equally polished second car on exposed binder.
float mesaCoherent=clamp(.20+.19*mesaMarginal+.28*mesaBrokenFilm+.56*mesaPool,0.,1.);
mesaTraceConfidence*=mesaCoherent;
float mesaSpecularSheet=smoothstep(.15,.88,.58*mesaPore+.36*mesaPatch+.36*mesaMarginal);
float mesaCarriageway=(.12+.14*mesaPore+.34*mesaSpecularSheet)*(.40+.60*mesaPebble);
float mesaLocalGrade=1.-smoothstep(13.,30.,length(vViewPosition));
mesaTraceConfidence=max(mesaTraceConfidence,mesaLocalGrade*mesaCarriageway*mesaSsrTexture);
${waterCourse?`
// A connected water pocket preserves a coherent image. Damp aggregate
// scatters the rest of the incident light in the BRDF above.
float connectedFilm=smoothstep(.13,.80,.73*mesaPool+.27*mesaBrokenFilm+.20*regionalWaterLip);
float containedReflection=mesaPool*wetLobeProfile.y+connectedFilm*regionalWaterLip*wetLobeProfile.x;
float reflectedVehicle=mesaNearCar*mesaSideReflection*mesaLocalGrade;
mesaTraceConfidence=min(wetLobeProfile.z,mesaTraceConfidence*containedReflection+
 reflectedVehicle*(.21+.33*mesaPool)*(.39+.61*regionalWaterLip));
// Optics only resolves a sharp local hit once the thin film is connected.
// Feed its stronger signal from a small segment of water near the tyres.
float waterConnection=smoothstep(.41,.82,.61*regionalWaterLip+.38*mesaPool+.33*mesaPore);
float localizedReturn=mesaNearCar*mesaLocalGrade*waterConnection*
 (.26+.37*mesaPool+.17*regionalWaterLip);
mesaTraceConfidence=max(mesaTraceConfidence,min(.56,localizedReturn));
${field.pass?`float harunaRivulet=smoothstep(.00135,.0047,mesaDepth)*
 smoothstep(.27,.76,.61*regionalWaterLip+.39*mesaMarginal);
float harunaStanding=smoothstep(.0038,.0095,mesaDepth);
mesaTraceConfidence=max(mesaTraceConfidence,
 min(.81,.48*harunaRivulet+.23*harunaStanding+.52*harunaFilm)*mesaSsrTexture*(1.-.81*binderFootprint));
// Thin films also carry a soft image of a nearby tree or barrier. Leave
// the sharp hit for pools and attenuate across sub-pixel chainage bands.
float harunaDampReturn=(.045+.186*harunaFilm)*mesaSsrTexture*harunaGloss;
mesaTraceConfidence=max(mesaTraceConfidence,harunaDampReturn*(1.-.62*binderFootprint));`:''}
`:''}`:`
// Rough, damp asphalt scatters a sky lobe. Where the film bridges the
// aggregate, reflect the local cliff and car with the same surface coverage.
float mesaHorizon=(1.-smoothstep(24.,64.,length(vViewPosition)))*mesaSsrTexture;
mesaHorizon*=mix(1.,.39,mesaSubpixel)*(.54+.46*(1.-mesaSkim));
float mesaWetLobes=.083*mesaBrokenFilm*(.36+.64*mesaPebble)+
 .29*mesaInterface*(.57+.43*mesaWater.b)+.31*mesaPool;
float mesaBridge=max(mesaInterface,smoothstep(.19,.73,mesaBrokenFilm-.16*mesaChip)*.46);
float mesaContactReturn=mesaNearCar*mesaBridge*mesaSideReflection;
mesaTraceConfidence=max(mesaContactReturn,mesaHorizon*mesaWetLobes);
`}
${portFilm?`// The alpha channel sends connected water coverage to the reflected
// camera. Outside it the existing rough sky response remains the only lobe.
float portCrests=smoothstep(.32,.79,.66*regionalWaterLip+.23*mesaPore+.11*portGrain);
float portSeep=portCrests*smoothstep(.42,.78,mesaPore)*(.048+.16*mesaNearCar);
float portInterior=smoothstep(.0027,.0091,portStanding);
mesaTraceConfidence=clamp(.66*mesaPool+.26*portInterior*portCrests+portSeep,0.,.82);
#ifdef FREIGHT_PAVEMENT
mesaTraceConfidence=max(mesaTraceConfidence,apronSheet*(.13+.34*portCrests));
#endif
`:field.port?`mesaTraceConfidence*=.83+.16*mesaPool;`:''}
${onSeal?`// A broken film transmits a blurred silhouette at grazing incidence.
float glancingSheet=meniscus*(.18+.14*mesaWaterFresnel)*(.79+.21*poreFloor);
float joinedPool=mesaPool*mix(.48,.81,mesaWater.g);
float groundReturn=(glancingSheet+joinedPool)*mesaSsrTexture;
${grandDesert?'groundReturn*=1.-smoothstep(14.,37.,length(vViewPosition));':''}
mesaTraceConfidence=max(mesaTraceConfidence,groundReturn);`:''}
mesaTraceConfidence*=roadSupply.x;
gl_FragColor.a=1.-mesaTraceConfidence;`}`);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|mesa-drainage-12/'+Number(field.port)+'/'+Number(field.independent)+'/'+Number(low)+'/'+Number(shoulder)+(waterCourse?'/regional-course':'')+(portFilm?'/quay-pools':'')+(field.pass?'/haruna':'')+(channel?'/U-channel':'')+(grandDesert?'/joined-mesa-film':'');};
 material.needsUpdate=true;
 return ()=>{
  material.onBeforeCompile=compile;material.customProgramCacheKey=key;material.needsUpdate=true;
 };
}

export function installWaterFilm(T,track,{low=false,regional=track?.circuitId!=='desert'}={}){
 if(!track?.root||!track.surfaceY)return {update(){}};
 if(controllers.has(track))return controllers.get(track);
 const targets=new Map();
 track.root.traverse(o=>{
  if(!o.isMesh||!o.material?.isMeshStandardMaterial)return;
  const kind=o.userData.drivingSurface;
  if(['asphalt','wornAsphalt','chipSeal','channel'].includes(kind))targets.set(o.material,kind);
  else if(o.name.startsWith('Sealed road shoulder /'))targets.set(o.material,'shoulder');
 });
 if(!targets.size)return {update(){}};
 const field=buildWaterField(track,{low,regional}),texture=new T.DataTexture(field.data,field.lanes,field.stationCount,T.RGBAFormat);
 texture.name=track.circuitId+' / measured road grades and shallow runoff';
 texture.wrapS=T.ClampToEdgeWrapping;
 texture.wrapT=T.RepeatWrapping;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 const scene=track.root.parent;
 const ceiling=scene?.getObjectByName('Weather / cloud ceiling');
 const skyColor=()=>ceiling?.material?.uniforms?.alderSkyHorizon?.value??ceiling?.material?.uniforms?.wxAir?.value??scene?.fog?.color;
 const supply=new T.Vector3(1,1,1);
 const uniforms={texture,supply:{value:supply},clock:{value:0},sky:{value:skyColor()?.clone()??new T.Color(0x85919b)},car:{value:new T.Vector3()}};
 const course=regional?roadCourses[track.circuitId]:null;
 if(course)uniforms.wearingCourse={rain:{value:new T.Vector4(...course.rain)},lobes:{value:new T.Vector3(...course.wetLobes)}};
 const grandDesert=!low&&regional&&track.circuitId==='desert'&&track.layout==='grand';
 const restores=[];
 const innerShoulder=low?null:track.installShoulderFilm?.();
 if(innerShoulder)targets.set(innerShoulder.material,'shoulder');
 for(const [material,kind] of targets)restores.push(attach(T,material,field,uniforms,{low,shoulder:kind==='shoulder',channel:kind==='channel',grandDesert}));
 const prior=track.roadWetness,tmp=new Float32Array(4);
 function wetness(s,d,x,z,hit){
  if(!Number.isFinite(s)||!Number.isFinite(d)){
   if(!Number.isFinite(x)||!Number.isFinite(z))return 0;
   hit=track.project(x,z);s=hit.s;d=hit.lateral;
  }
  if(!Number.isFinite(s)||!Number.isFinite(d)||Math.abs(d)>field.reach)return 0;
  const edge=hit?.branchId&&track.branchById.get(hit.branchId);
  const substrate=edge?edge.surface:track.surfaceType?.(s);
  if(edge)s=hit.branchS;
  if(substrate==='gravel'||substrate==='packedGravel')return .13*supply.x;
  field.sample(s,d,tmp);
  const mm=tmp[0]*MAX_DEPTH*supply.y,wet=(.09+.25*smooth(.21,.87,tmp[1]))*supply.x;
  return mix(wet,1,smooth(.0015,.011,mm))*
   (1-smooth(track.width+.71,field.reach,Math.abs(d)));
 }
 track.roadWetness=wetness;
 const controller={
  update(clock,state){
   innerShoulder?.update(state);
   if(state?.weather==='dynamic')supply.set(state.roadFilm,state.puddles,state.precipitation);
   if(Number.isFinite(clock))uniforms.clock.value=clock;
   const validCar=Number.isFinite(state?.x)&&Number.isFinite(state?.z);
   if(validCar)uniforms.car.value.set(state.x,state.z,1);else uniforms.car.value.z=0;
   const base=skyColor();
   if(base)uniforms.sky.value.copy(base);
  },
  inspect(){return {pondFraction:field.pondFraction,meanPorousWetness:field.meanPorousWetness,SSR:!low};},
  dispose(){
   for(const stop of restores)stop();
   innerShoulder?.dispose();
   if(track.roadWetness===wetness){if(prior)track.roadWetness=prior;else delete track.roadWetness;}
   texture.dispose();controllers.delete(track);
  }
 };
 controllers.set(track,controller);
 return controller;
}

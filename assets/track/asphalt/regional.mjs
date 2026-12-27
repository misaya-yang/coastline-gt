import {cedarBed} from './cedar.mjs';
import {freightBed,freightFinish} from './freight.mjs';
import {rimRock,rimSurface} from './rim-rock.mjs';
import {pavementField,wideField,vergeField,vergeNormal,courseBed} from './aggregate.mjs';
import {ASPHALT_DETAIL_GLSL,withAsphaltCoordinates} from './detail.mjs';
import {makeRepairTexture,surveyPavementRepairs} from './repairs.mjs';
import {installShoulderGrit} from './shoulder-grit.mjs';
import {roadEdgeGLSL,shareEdgeSurvey} from './road-edge.mjs';
import {installMarkingFinish} from '../road-finish.mjs';
import {BAYIN_JOIN_GLSL,GORGE_JOIN_GLSL,gorgeBars,bayinLaneEdge,ginestreLaneEdge,galibierLaneEdge,gravelBoundary,regionalDistress,REGIONAL_COURSE_GLSL,roadCourses} from './regional-course.mjs';

const courses={
 dense:{url:new URL('./dense-course.webp',import.meta.url).href,metres:2.05},
 weathered:{url:new URL('./weathered-course.webp',import.meta.url).href,metres:2.20},
 woodland:{url:new URL('./woodland-course.webp',import.meta.url).href,metres:2.00}
};

// Local binder tint, stone contrast, crack severity, rubber, and shoulder gravel.
// The existing road material still supplies its scanned albedo and base climate.
const profiles={
 yunling:{binder:[1.016,1.031,.994],stone:.72,crack:.62,rubber:.086,edge:.77,seed:89.7,course:'weathered',surface:.086},
 ginestre:{binder:[.978,1.005,1.048],stone:.52,crack:.57,rubber:.101,edge:.76,seed:13.1,course:'weathered',surface:.084},
 desert:{binder:[1.032,1.014,.988],stone:.48,crack:.57,rubber:.055,edge:.78,seed:19.5,course:'weathered',surface:.079},
 alpine:{binder:[1.118,1.11,1.076],stone:.63,crack:.73,rubber:.069,edge:.58,seed:26.2,course:'weathered',surface:.111},
 city:{binder:[1.02,1.035,1.046],stone:.63,crack:.65,rubber:.139,edge:.29,seed:39.3,course:'dense',surface:.076},
 forest:{binder:[.986,1.016,.998],stone:.60,crack:.63,rubber:.078,edge:.68,seed:52.4,course:'woodland',surface:.080},
 akina:{binder:[1.038,1.030,1.017],stone:.56,crack:.48,rubber:.100,edge:.55,seed:65.5,course:'woodland',surface:.080},
 bayin:{binder:[.943,.963,.993],stone:.74,crack:.58,rubber:.087,edge:.86,seed:78.6,course:'weathered',surface:.086}
};
const paved={asphalt:[1,1],wornAsphalt:[1.12,1.23],chipSeal:[1.40,.47]};
const installed=new WeakMap();
const grainLoads=new WeakMap();

function detailedGrain(T,course){
 if(!grainLoads.has(T))grainLoads.set(T,new Map());
 const cache=grainLoads.get(T);
 if(cache.has(course.url))return cache.get(course.url);
 const load=new Promise(resolve=>{
  let closed=false;
  const finish=texture=>{closed=true;clearTimeout(deadline);resolve(texture);};
  const deadline=setTimeout(()=>finish(null),course.metres?3200:9000);
  new T.TextureLoader().load(course.url,texture=>{
   if(closed){texture.dispose();return;}
   texture.name='Pavement scan / '+course.url.split('/').pop();
   texture.wrapS=texture.wrapT=T.RepeatWrapping;
   texture.colorSpace=T.NoColorSpace;
   texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
   texture.anisotropy=8;texture.generateMipmaps=true;
   finish(texture);
  },undefined,()=>{if(!closed)finish(null);});
 });
 cache.set(course.url,load);
 return load;
}

function railRuns(T,track){
 const left=track.railRanges?.['-1']??[],right=track.railRanges?.['1']??[];
 return Array.from({length:Math.max(1,left.length,right.length)},(_,i)=>new T.Vector4(
  ...(left[i]??[0,0]).map(p=>p*track.length),...(right[i]??[0,0]).map(p=>p*track.length)
 ));
}

const CONTACT_GLSL=(count)=>`
uniform vec4 regionalRailRuns[${count}];
float regionalRailContact(vec2 road){
 float lateral=abs(road.x),station=road.y;
 if(lateral<7.58||lateral>9.23)return 0.;
 for(int i=0;i<${count};i++){
  vec2 run=road.x<0.?regionalRailRuns[i].xy:regionalRailRuns[i].zw;
  float fromStart=station-run.x,fromEnd=run.y-station;
  if(fromStart<0.||fromEnd<=0.)continue;
  float taper=smoothstep(0.,4.6,min(fromStart,fromEnd));
  float postPhase=mod(fromStart,4.2)-2.1;
  // Evaluate the foot at the actual post station. The moving taper
  // otherwise shears the contact into a stripe at either rail end.
  float postInset=min(fromStart-postPhase,fromEnd+postPhase);
  float fromPost=lateral-(8.13+.75*(1.-smoothstep(0.,4.6,postInset)));
  float dx=lateral-(7.97+.75*(1.-taper));
  float beam=.057*taper/(1.+7.*dx*dx);
  vec2 footprint=max(vec2(0.),abs(vec2(fromPost,postPhase))-vec2(.0575,.085));
  float post=.53*exp(-39.*dot(footprint,footprint))*step(1.3,fromEnd+postPhase);
  return beam+post;
 }
 return 0.;
}`;

const MAINTENANCE_GLSL=neighbours=>`
uniform sampler2D regionalRepairMap;
uniform vec2 regionalRepairPlan;
vec4 regionalMaintenanceCell(vec2 local,vec2 pixel,float seed,float stationCell){
 if(stationCell<0.||stationCell>=regionalRepairPlan.y)return vec4(0.);
 float cellUV=(stationCell+.5)/regionalRepairPlan.y;
 vec4 form=texture2D(regionalRepairMap,vec2(cellUV,.25));
 vec4 style=texture2D(regionalRepairMap,vec2(cellUV,.75));
 if(style.w<.5)return vec4(0.);
 vec2 offset=local-form.xy;
 offset.y+=offset.x*style.x;
 offset.x+=offset.y*style.y;
 float hand=step(2.5,style.w);
 float lane=step(1.5,style.w)*(1.-hand);
 vec2 extents=abs(offset)-form.zw;
 float nick=asphaltNoise(local*vec2(9.7,6.3)+seed)-.5;
 // Narrow continuous saw cut on a trench. Small hand patches have rounded
 // corners, aggregate exposed around the compacted rim and minor raveling.
 float crosscut=asphaltNoise(local*vec2(3.2,2.3)+seed);
 extents.y+=lane*(.36*(crosscut-.5)+offset.x*.17);
 float edge=mix(max(extents.x,extents.y),
  length(max(extents+.18,vec2(0.)))+min(max(extents.x,extents.y)+.18,0.)-.18,hand);
 edge+=mix(.106,.225,hand)*nick;
 float agedBoundary=style.z*(.042+.11*asphaltNoise(local*vec2(3.10,1.86)+seed));
 float footprint=max(.010,pixel.x+pixel.y*.34);
 float fillBlend=footprint+agedBoundary+lane*.13;
 float interior=(1.-smoothstep(-fillBlend,fillBlend,edge))*mix(1.,.49+.30*crosscut,lane);
 float storedAge=clamp(style.z+.20*(nick-.5*hand),0.,1.);
 float seal=asphaltLine(edge,.006+.008*style.z,footprint)*(1.-.46*hand);
 float chips=smoothstep(-.135,-.020,edge)*(1.-smoothstep(0.,.055,edge))*hand;
 return vec4(interior,seal,storedAge,chips);
}
vec4 regionalMaintenance(vec2 local,vec2 pixel,float seed){
 float stationCell=floor(local.y/regionalRepairPlan.x);
 vec4 here=regionalMaintenanceCell(local,pixel,seed,stationCell);
 ${neighbours?`
 // The end of a saw cut can cross the indexing cell. The texture contains
 // its physical footprint once, so read the adjoining record near a seam.
 float along=local.y-stationCell*regionalRepairPlan.x;
 float support=3.1+.34*pixel.y;
 float atNext=step(regionalRepairPlan.x-support,along);
 if(along<support||atNext>0.){
  vec4 neighbour=regionalMaintenanceCell(local,pixel,seed,stationCell+2.*atNext-1.);
  if(neighbour.x+neighbour.y+neighbour.w>here.x+here.y+here.w)return neighbour;
 }`:''}
 return here;
}`;

function substrateGLSL(detail,low,wearing,region){
 const bayin=region==='bayin',akina=region==='akina',alpine=region==='alpine';
 const ginestre=region==='ginestre',desert=region==='desert';
 const wheelPaths=desert?rimRock.wheelPaths:wearing?.wheelPaths;
 return `
   const mat2 regionalRotation=mat2(.765,-.644,.644,.765);
   const mat2 regionalSecond=mat2(.385,.923,-.923,.385);
   const vec3 regionalLuma=vec3(.2126,.7152,.0722);
   vec2 regionalWorld=regionalRoadPoint.xy;
   vec2 regionalLocal=regionalRoadPoint.zw;
   vec2 regionalPixel=fwidth(regionalLocal);
   vec2 regionalUV=regionalRotation*(regionalWorld/2.1)+vec2(.37,.68);
   vec2 regionalDX=dFdx(regionalUV),regionalDY=dFdy(regionalUV);
   float viewRange=length(vViewPosition);
   float regionalNear=1.-smoothstep(${low?'20.,47.':'32.,86.'},viewRange);
   float regionalWeathering=asphaltNoise(regionalWorld*.137+regionalSeed);
   float regionalPatch=asphaltNoise(regionalWorld*.62+vec2(regionalSeed,7.9));
   float regionalMix=smoothstep(.29,.72,regionalPatch)*.83*regionalNear;
   float travelSide=sign(regionalLocal.x);
   float regionalDrift=(asphaltNoise(vec2(regionalLocal.y*.047,regionalSeed+travelSide))-.5)*.63;
   float trafficPhase=.62*regionalWeathering+.38*(.5+.5*sin(regionalLocal.y*.157+regionalSeed*1.3+travelSide));
   float regionalWheelDistance=min(abs(abs(regionalLocal.x)-${wheelPaths?.[0]??(bayin?'1.20':'1.71')}+regionalDrift),
     abs(abs(regionalLocal.x)-${wheelPaths?.[1]??(bayin?'2.94':'4.08')}-regionalDrift*.71));
   float regionalWear=mix(regionalPatch,regionalWeathering,.43);
   float regionalTracks=(1.-smoothstep(.105,.40+.16*trafficPhase,regionalWheelDistance))*
     smoothstep(.15,.83,.55*regionalWear+.30*trafficPhase+.15*regionalWeathering);
   float edgeNoise=regionalPatch;
   float regionalEdge=smoothstep(regionalRoadWidth-.95,regionalRoadWidth,abs(regionalLocal.x)+.45*(edgeNoise-.5))*
    (.31+.69*smoothstep(.19,.71,regionalWeathering));
   ${akina?'#define HARUNA_CHIP_SCAN':''}
   ${detail?'#define REGIONAL_GRAIN_SAMPLE':''}
   vec4 regionalClose=vec4(0.,0.,.5,.78);
   float aggregateFoot=max(length(dFdx(regionalWorld)),length(dFdy(regionalWorld)));
   float regionalScanNear=(1.-smoothstep(.035,.225,aggregateFoot))${detail?'*regionalGrainReady':''};
   float regionalBinderLuma=.065;
   #ifdef USE_MAP
   vec3 photographed=sampledDiffuseColor.rgb;
   if(regionalMix>.002){
    vec3 alternate=textureGrad(map,regionalUV,regionalDX,regionalDY).rgb;
    photographed=mix(photographed,alternate,regionalMix);
   }
   regionalBinderLuma=clamp(dot(photographed,regionalLuma),.022,.185);
   float stoneColour=clamp((regionalBinderLuma-.065)*7.9,-.44,.74);
   // The course specifies a linear reflectance. Use the dry material for
   // its mineral tint, without multiplying the measured albedo by a second
   // dark base colour. Keep traffic wear and long repairs visible.
   float climateY=dot(diffuse,regionalLuma);
   vec3 chipTint=mix(diffuse,diffuse/max(.20,climateY),.41);
   chipTint=mix(chipTint,vec3(dot(chipTint,regionalLuma)),.47);
   vec3 compactBinder=regionalSurface*chipTint*(1.+stoneColour*(.65+.46*regionalProfile.x));
   #ifdef CGT_PAVING_SCAN
    compactBinder*=clamp(1.+pavingVariation*pavementProfile.x*.29-.27*agedJoint,.65,1.34);
   #endif
   // Keep the subdued 30 m scan visible through the binder. Microtexture does
   // not override wider course changes or contact shadow.
   diffuseColor.rgb=mix(diffuseColor.rgb,compactBinder,.59);
   #endif
   ${detail?`vec2 closeBase=regionalWorld/regionalGrainMetres;
   vec2 closeA=regionalRotation*closeBase,closeB=regionalSecond*closeBase+vec2(.318,.597);
   vec2 closeAX=dFdx(closeA),closeAY=dFdy(closeA),closeBX=dFdx(closeB),closeBY=dFdy(closeB);
   if(regionalScanNear>.002){
    vec4 chipA=textureGrad(regionalGrainMap,closeA,closeAX,closeAY);
    vec4 chipB=textureGrad(regionalGrainMap,closeB,closeBX,closeBY);
    chipA.rg=transpose(regionalRotation)*(chipA.rg*2.-1.);
    chipB.rg=transpose(regionalSecond)*(chipB.rg*2.-1.);
    float mottled=smoothstep(.28,.74,regionalPatch*.72+edgeNoise*.28);
    regionalClose=mix(chipA,chipB,mottled);
    ${ginestre||alpine||desert||region==='forest'||region==='city'?`
    // Recover the contrast of individual basalt grains lost against the
    // old broad tar mottling. Filter each rotated field in its own basis.
    float grainAA=1.-smoothstep(.011,.041,aggregateFoot);
    float coarse=mix(textureGrad(regionalGrainMap,closeA,closeAX*3.,closeAY*3.).b,
                     textureGrad(regionalGrainMap,closeB,closeBX*3.,closeBY*3.).b,mottled);
    regionalClose.b=.5+(coarse-.5)*.33+(regionalClose.b-coarse)*(1.+2.5*grainAA);
    `:''}
    float chips=(regionalClose.b-.5)*${wearing?'(1.68+.55*regionalCompaction.y)*(1.-.49*regionalTracks)':'1.73*(1.-.37*regionalTracks)'};
    diffuseColor.rgb*=1.+clamp(chips,-.29,.42)*regionalScanNear;
   }`:''}
   ${detail?courseBed:''}
   float regionalCrack=0.;
   vec4 regionalRepair=vec4(0.);
   if(regionalNear>.002){
    vec2 jointsAt=regionalLocal+vec2(0.,regionalSeed*3.19);
    regionalRepair=regionalMaintenance(regionalLocal,regionalPixel,regionalSeed)*vec4(regionalNear,regionalNear,1.,regionalNear);
    regionalCrack=asphaltCracks(jointsAt,regionalPatch,regionalPixel)*regionalNear*(1.-regionalEdge*.64)*(1.-regionalRepair.x);
   }
   ${wearing?`
   vec4 courseWear=regionalWearingCourse(regionalLocal,regionalPixel,regionalPatch,trafficPhase,regionalRepair.x,
      vec2(${(wearing.wheelPaths??[1.67,3.79]).join(',')}));
   float actualRubber=courseWear.x;
   float courseLift=courseWear.y;
   float liftedStone=courseWear.z;
   float centralSeam=courseWear.w;
   float pavingLip=asphaltLine(abs(regionalLocal.x)-.041,.008+.011*liftedStone,regionalPixel.x+.17*regionalPixel.y);
   float carriedGrit=regionalCarryout(regionalLocal,regionalWorld,actualRubber);
   vec3 regionalDistressMask=regionalDefects(regionalLocal,regionalPixel,regionalRoadWidth,
     regionalPatch,actualRubber,liftedStone)*(1.-.74*regionalRepair.x);
   `:''}
   float regionalRubber=regionalTracks*regionalProfile.z*(.66+.53*regionalPatch);
   vec3 regionalMineral=mix(vec3(1.),vec3(1.24,1.16,1.01),regionalEdge*regionalProfile.w*.79);
   vec3 regionalPatchColor=mix(vec3(.72,.752,.791),vec3(1.109,1.079,1.045),regionalRepair.z);
   regionalPatchColor*=.90+.23*regionalPatch;
   diffuseColor.rgb*=mix(vec3(1.),regionalPatchColor,regionalRepair.x);
   diffuseColor.rgb*=regionalBinder*regionalMineral*(.94+.116*regionalWeathering+.061*regionalPatch)*
    (1.-regionalRubber)*(1.-.67*regionalCrack*regionalProfile.y)*(1.-.24*regionalRepair.y)*
    (1.+.14*regionalRepair.w*(.40+.60*edgeNoise));
   ${wearing?`
   float shelter=1.-smoothstep(regionalRoadWidth-.88,regionalRoadWidth,abs(regionalLocal.x));
   float consolidated=courseLift*(1.-.40*regionalRepair.x);
   float rubbing=actualRubber*(1.-.62*regionalEdge)*regionalCompaction.x;
   float drySkin=liftedStone*(1.-.53*actualRubber)*(1.-.78*regionalRepair.x);
   vec3 surfaceMineral=mix(vec3(1.),regionalExposedMineral,drySkin*.83);
   float breakup=clamp((regionalClose.b-.5)*(1.25+.93*liftedStone),-.23,.25)*regionalScanNear;
   diffuseColor.rgb*=surfaceMineral*(1.-shelter*(rubbing+regionalCompaction.y*.45*consolidated))*
     (1.+shelter*(.12*pavingLip*centralSeam-.36*centralSeam+.42*breakup*drySkin));
   diffuseColor.rgb*=mix(vec3(1.),regionalExposedMineral,regionalDistressMask.z*.82)*
    (1.-.49*regionalDistressMask.x+.24*regionalDistressMask.y);
   ${region==='forest'?cedarBed:''}
   ${region==='city'?freightBed:''}
   ${ginestre?`
   // Retain the old broad seal out to the wall. A chip-rich, weathered
   // hard shoulder meets the newer lane at a torn longitudinal join.
   float rim=abs(regionalLocal.x)-${ginestreLaneEdge};
   float backfill=asphaltNoise(regionalLocal*vec2(1.57,.18)+vec2(17.,8.));
   float jointX=rim-.31+.105*(backfill-.5)+.077*(regionalPatch-.5);
   float lipAA=max(.014,regionalPixel.x+.08*regionalPixel.y);
   float fascia=smoothstep(-lipAA,lipAA,jointX);
   float jointTar=(1.-smoothstep(.008,.026+lipAA,abs(jointX)))*regionalNear;
   float limestone=smoothstep(-.28,1.89,jointX+1.72*(regionalPatch-.45)+1.4*(backfill-.5));
   vec3 chipsTint=mix(vec3(.87,.864,.84),vec3(1.56,1.47,1.28),limestone);
   diffuseColor.rgb*=mix(vec3(.86,.89,.91),chipsTint,fascia)*(1.-.42*jointTar);
   diffuseColor.rgb+=vec3(.038,.032,.021)*limestone*(.24+.76*backfill)*(.78+1.29*breakup);
   `:''}
   ${akina?`
   // The former shoulder seal is narrower than the physical racing surface.
   // Weathering, paving passes and sweepings give its margins a separate read.
   float harunaApron=abs(regionalLocal.x)-regionalAkinaEdge(regionalLocal);
   float harunaCoarse=smoothstep(-.17,.84,harunaApron+.39*(regionalPatch-.5));
   float harunaSilt=smoothstep(.30,.78,.49*regionalPatch+.51*regionalWeathering);
   vec3 harunaGround=mix(vec3(.73,.77,.72),vec3(1.31,1.26,1.13),harunaSilt);
   diffuseColor.rgb*=mix(vec3(1.),harunaGround,harunaCoarse*.71);
   `:''}
   ${alpine?`
   // On the pass the left lift has been relaid below the winter rockfall
   // zone. Edge seal, transverse saw cuts and crushed chalk have different
   // widths and follow road station even on the tight U bends.
   float galX=regionalLocal.x, galY=regionalLocal.y;
   float frostPocket=asphaltNoise(vec2(galY*.034,travelSide+1.34));
   float winter=1.58*asphaltNoise(vec2(galY*.010,10.41))-.6+.27*regionalWeathering;
   float cutWidth=max(.045,min(.51,regionalPixel.y*.57));
   float passLift=smoothstep(.45-cutWidth,.45+cutWidth,winter)*smoothstep(.14,.31,galX+.14*regionalPatch);
   float tar=1.-smoothstep(.011,.043+regionalPixel.x,abs(galX-.22+.14*regionalPatch));
   float lip=abs(galX)-${galibierLaneEdge}-.29+.24*(edgeNoise-.5)+.29*(frostPocket-.5);
   float valleySeal=smoothstep(-.038-regionalPixel.x,.049+regionalPixel.x,lip);
   float crushed=smoothstep(.06,.97,.35*regionalPatch+.27*regionalWeathering+.38*frostPocket);
   float shoulder=lip+.71*(regionalPatch-.5)+.99*(frostPocket-.5);
   float chalk=smoothstep(-.26,1.08,shoulder)*(.46+.54*crushed);
   float freezeCrack=asphaltLine(lip,.014+.025*regionalWeathering,regionalPixel.x+.05*regionalPixel.y);
   float snowPlow=smoothstep(.23,.89,regionalPatch*.72+.28*regionalWeathering);
   // Two oxidised lifts with different rock fractions meet the original
   // bitumen and crushed-limestone verge outside the marked lanes.
   vec3 paleCourse=mix(vec3(1.29,1.31,1.33),vec3(.91,.94,.95),passLift);
   vec3 apron=mix(vec3(.81,.82,.84),vec3(1.14,1.09,1.06),crushed);
   float granular=(regionalClose.b-.5)*regionalScanNear;
   diffuseColor.rgb*=mix(paleCourse,apron,valleySeal)*
      (1.-.35*tar*regionalNear-.40*freezeCrack*regionalNear)*(1.+.075*regionalWeathering);
   diffuseColor.rgb+=vec3(.084,.077,.067)*chalk*(.63+.39*snowPlow)*clamp(1.+3.6*granular,.52,1.7);
   diffuseColor.rgb+=vec3(.030,.030,.029)*(1.-valleySeal)*(.72+.85*granular);

   `:''}
   // Fines intrude onto a sealed lift near the gravel transition.
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.197,.155,.101),
     carriedGrit*regionalCompaction.z*.71);
   ${region==='yunling'?`
   vec4 gorgeJoin=bayinSealJoin(regionalLocal,regionalWorld,localGorgeBars(regionalLocal.y));
   diffuseColor.rgb=mix(diffuseColor.rgb,gorgeJoin.rgb,gorgeJoin.a);`:''}
   ${bayin?`
   // The outer 2.12 m is the older sealed shoulder. A sawcut and
   // overband follow the levelling pass just outside the edge stripe.
   float apronX=abs(regionalLocal.x)-${bayinLaneEdge};
   float bayinJoint=apronX-.265+.084*(regionalPatch-.5)+.036*(regionalWeathering-.5);
   float cut=asphaltLine(bayinJoint,.018+.016*liftedStone,regionalPixel.x);
   float floodApron=smoothstep(-.025,.063+regionalPixel.x,bayinJoint);
   float salt=smoothstep(.1,1.91,apronX+.87*(regionalWeathering-.5)+.26*(regionalPatch-.5));
   float quarry=smoothstep(.19,.82,.58*edgeNoise+.42*liftedStone);
   vec3 newLift=diffuseColor.rgb*(1.-.22*cut);
   vec3 oldLift=diffuseColor.rgb*mix(vec3(1.04,1.02,.97),vec3(1.52,1.37,1.18),quarry);
   oldLift+=vec3(.059,.043,.025)*salt*(.43+.81*quarry);
   diffuseColor.rgb=mix(newLift,oldLift,floodApron)*(1.-.43*cut);
   vec4 bayinBed=bayinSealJoin(regionalLocal,regionalWorld,regionalGravelBoundary);
   diffuseColor.rgb=mix(diffuseColor.rgb,bayinBed.rgb,bayinBed.a);
   `:''}
   `:''}
   ${desert?rimSurface:''}
   diffuseColor.rgb=gradedRoadEdge(diffuseColor.rgb,regionalWorld,
    abs(regionalLocal.x)-regionalRoadWidth,0.,dFdx(regionalWorld),dFdy(regionalWorld));`;
}

const NORMAL_GLSL=detail=>detail?`
   // The two measured world-space slopes are already rotated back into XZ.
   // The existing measured tangent normal takes over as the detail fades.
   vec2 actualChips=regionalClose.rg*(.43+.37*regionalProfile.x)*(1.-.31*regionalTracks)+wideSlope*.96;
   vec3 measuredNormal=normalize(nonPerturbedNormal+mat3(viewMatrix)*vec3(actualChips.x,0.,actualChips.y));
   normal=normalize(mix(normal,measuredNormal,regionalScanNear*.69));`:`
   #ifdef USE_NORMALMAP_TANGENTSPACE
   if(regionalMix>.002){
    vec2 stone=textureGrad(normalMap,regionalUV,regionalDX,regionalDY).rg*2.-1.;
    stone=transpose(regionalRotation)*stone*(.45+.45*regionalProfile.x)*(1.-.37*regionalTracks);
    vec3 chipNormal=normalize(nonPerturbedNormal+mat3(viewMatrix)*vec3(stone.x,0.,stone.y));
    normal=normalize(mix(normal,chipNormal,regionalMix));
   }
   #endif`;

const VERGE_GLSL=bayin=>`
   vec2 regionalWorld=regionalRoadPoint.xy;
   vec2 regionalLocal=regionalRoadPoint.zw;
   float metresPastEdge=abs(regionalLocal.x)-regionalRoadWidth;
   float regionalFan=asphaltNoise(regionalWorld*vec2(.37,.24)+regionalSeed);
   float raggedLip=asphaltNoise(regionalWorld*5.1);
   float regionalGrit=smoothstep(.06,.85,metresPastEdge+.77*(regionalFan-.5)+.11*(raggedLip-.5))*
    (1.-smoothstep(1.44,2.80,metresPastEdge));
   float regionalNear=1.-smoothstep(19.,55.,length(vViewPosition));
   float exposedGrit=.69+.62*smoothstep(.39,.77,regionalFan);
   float localSpill=smoothstep(.32,.67,regionalFan)*(1.-smoothstep(.29,1.50,metresPastEdge));
   float gritPatch=asphaltNoise(regionalWorld*.95+vec2(regionalSeed,-2.9));
   vec2 gritUV=mat2(.876,.482,-.482,.876)*regionalWorld/2.;
   vec2 gritDx=dFdx(gritUV),gritDy=dFdy(gritUV);
   #ifdef USE_MAP
   if(regionalNear*regionalGrit>.003){
    vec3 chips=textureGrad(map,gritUV,gritDx,gritDy).rgb;
    float stone=dot(chips,vec3(.2126,.7152,.0722));
    float lithology=clamp(.61+1.54*stone,.66,1.32);
    vec3 ledge=mix(vec3(.85,.86,.81),vec3(1.22,1.17,1.07),gritPatch);
    diffuseColor.rgb*=mix(vec3(1.),vec3(lithology)*ledge*mix(vec3(1.),regionalBinder,.62),
      regionalNear*regionalGrit*regionalProfile.w*exposedGrit);
    diffuseColor.rgb*=1.+.16*localSpill*regionalProfile.w*(stone-.20);
    roughnessFactor=mix(roughnessFactor,.98,regionalGrit*regionalNear*regionalProfile.w*.32);
   }
   #endif
   float looseBase=${bayin?'step(regionalGravelBoundary.x,regionalLocal.y)*step(regionalLocal.y,regionalGravelBoundary.y)':'0.'};
   diffuseColor.rgb=gradedRoadEdge(diffuseColor.rgb,regionalWorld,metresPastEdge,looseBase,dFdx(regionalWorld),dFdy(regionalWorld));
   diffuseColor.rgb*=1.-regionalRailContact(regionalLocal);`;

function bind(T,material,track,profile,kind,grain,low,repairs,field){
 const shoulder=kind==='shoulder';
 if(shoulder&&field)field.addShoulder(material);
 const scales=paved[kind]??paved.asphalt;
 const rail=shoulder?railRuns(T,track):null;
 const wearing=shoulder?null:roadCourses[track.circuitId];
 const bayin=track.circuitId==='bayin';
 const bars=shoulder?null:gorgeBars(track);
 const profileValues={
  regionalBinder:{value:new T.Vector3(...profile.binder)},
  regionalSeed:{value:profile.seed},regionalRoadWidth:{value:material.userData.forkHalfWidth??track.width},
  regionalSurface:{value:profile.surface},
  regionalProfile:{value:new T.Vector4(profile.stone*scales[0],profile.crack*scales[1],profile.rubber,profile.edge)}
 };
 const metres=shoulder?2:2.1;
 const coordinates=new T.Vector2(metres,track.length/Math.round(track.length/metres));
 const wearUniforms=wearing?{
  regionalRelays:{value:new T.Vector3(wearing.relaid[0]*track.length,wearing.relaid[1]*track.length,wearing.relaid[2])},
  regionalExposed:{value:new T.Vector2(...wearing.exposed.map(fraction=>fraction*track.length))},
  regionalExposedMineral:{value:new T.Vector3(...wearing.stone)},
  regionalCompaction:{value:new T.Vector4(...wearing.profile)},
  regionalGravelBoundary:{value:new T.Vector2(...(gravelBoundary(track)??[-1,-1]))},
  regionalLength:{value:track.length}
 }:{};
 const drainRuns=wearing&&track.circuitId==='akina'?track.gutterRanges.map(run=>
  new T.Vector4(run.start,run.end,run.side,run.center)):null;
 if(drainRuns)wearUniforms.regionalDrainRuns={value:drainRuns};
 const wearSource=wearing?regionalDistress(track.circuitId,drainRuns?.length??0):'';
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
 const scanAvailable=()=>material.map?.name===(shoulder?'shoulder-gravel.webp':'basalt-albedo.webp');
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  Object.assign(shader.uniforms,profileValues,{regionalMetres:{value:coordinates}});
  if(rail)shader.uniforms.regionalRailRuns={value:rail};
  else Object.assign(shader.uniforms,repairs,wearUniforms);
  const scanned=scanAvailable();
  if(bars&&scanned)shader.uniforms.gorgeBars={value:new T.Vector4(...bars)};
  if(scanned&&field&&!shoulder)field.attach(shader);
  const detail=!shoulder&&!!grain.value;
  const edge=scanned?roadEdgeGLSL(shader,track):'';
  withAsphaltCoordinates(shader,'regionalRoadPoint','regionalMetres');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec4 regionalRoadPoint;
   uniform float regionalSeed,regionalRoadWidth,regionalSurface;
   uniform vec3 regionalBinder;
   uniform vec4 regionalProfile;
   ${ASPHALT_DETAIL_GLSL}
   ${edge}
   ${detail?'uniform sampler2D regionalGrainMap; uniform float regionalGrainMetres,regionalGrainReady;':''}
   ${!shoulder&&scanned?MAINTENANCE_GLSL(wearing):''}
   ${bars&&scanned?GORGE_JOIN_GLSL+BAYIN_JOIN_GLSL:''}
   ${wearing&&scanned?REGIONAL_COURSE_GLSL:''}
   ${scanned?wearSource:''}
   ${bayin&&scanned?shoulder?'uniform vec2 regionalGravelBoundary;':BAYIN_JOIN_GLSL:''}
   ${shoulder?CONTACT_GLSL(rail.length):''}`);
  if(shoulder){
   if(bayin&&scanned)shader.uniforms.regionalGravelBoundary={value:new T.Vector2(...(gravelBoundary(track)??[-1,-1]))};
   const verge=scanned?VERGE_GLSL(bayin):'diffuseColor.rgb*=1.-regionalRailContact(regionalRoadPoint.zw);';
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   ${verge}`);
   if(field&&scanned){
    shader.uniforms.vergeMeasured=field.gravel;
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float vergeMeasured;')
     .replace('#include <normal_fragment_maps>',vergeNormal);
   }
  }else if(scanned){
   if(detail){
    shader.uniforms.regionalGrainMap=grain;
    shader.uniforms.regionalGrainReady=grain.loadState;
    shader.uniforms.regionalGrainMetres={value:courses[profile.course].metres};
   }
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <alphahash_fragment>',`#include <alphahash_fragment>
   ${substrateGLSL(detail,low,wearing,track.circuitId)}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   // The two traffic masks describe the same aggregate. Choose their
   // union once so the older wearing course cannot acquire two parallel
   // strips of wet-looking specular on a dry road.
   float trafficGlaze=${wearing?'max(.70*regionalTracks,regionalCompaction.w*actualRubber)':'.70*regionalTracks'};
   // Scan A is absolute perceptual roughness, not a positive offset.
   // Leave the fallback course and any water film in charge when absent.
   float stoneRoughness=${detail?'mix(roughnessFactor,regionalClose.a,.68*regionalScanNear)':'roughnessFactor'};
   float roughAsphalt=stoneRoughness*(.985+.037*regionalWeathering+.053*regionalEdge)*
     (1.+regionalRepair.x*mix(-.07,.06,regionalRepair.z))${wearing?`+
     .046*liftedStone+.093*carriedGrit-.054*centralSeam+
     .048*regionalDistressMask.z-.029*regionalDistressMask.x`:''};
   float polished=clamp(roughAsphalt-.079*trafficGlaze,.04,1.);
   ${detail?`polished=clamp(polished-.057*polish-.026*stoneExposure+.061*sandEdge+.072*coldJoint,.19,1.);`:''}
   // Average the unresolved cross-slopes of the aggregate at grazing view.
   // This conserves the energy of a rough surface as the normal map mips.
   float subpixelVariance=.035*smoothstep(.020,.116,aggregateFoot)*(1.-.64*trafficGlaze);
   roughnessFactor=min(1.,sqrt(polished*polished+subpixelVariance));
   ${track.circuitId==='forest'&&wearing?'roughnessFactor=mix(clamp(.13+.86*roughnessFactor,.60,.97),.94,gravelWash);':''}
   ${track.circuitId==='city'&&wearing?freightFinish:''}
   ${track.circuitId==='desert'?'roughnessFactor=clamp(roughnessFactor+.074*grit-.082*squeeze,.04,1.);':''}
   ${track.circuitId==='alpine'&&wearing?'roughnessFactor=mix(roughnessFactor,.94,valleySeal*.73);':''}
   ${track.circuitId==='ginestre'&&wearing?'roughnessFactor=clamp(roughnessFactor+.075*limestone-.092*jointTar,.04,1.);':''}
   ${bars?'roughnessFactor=mix(roughnessFactor,.88,gorgeJoin.a);':''}
   ${bayin?'roughnessFactor=mix(mix(roughnessFactor,.91,floodApron*.63),.88,bayinBed.a);':''}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   ${NORMAL_GLSL(detail)}
   ${bars?'normal=normalize(mix(normal,nonPerturbedNormal,.62*gorgeJoin.a));':''}
   ${bayin?'normal=normalize(mix(normal,nonPerturbedNormal,.56*bayinBed.a));':''}`);
  }
 };
 material.customProgramCacheKey=function(){
  return key.call(this)+'|regional-pavement-9/'+track.circuitId+'/'+kind+'/'+Number(scanAvailable())+'/'+Number(!!grain.value&&!shoulder)+'/'+Number(low)+'/'+(rail?.length??0);
 };
 material.needsUpdate=true;
}

function revealScan(grain,texture,neutral){
 if(!texture)return;
 grain.value=texture;
 neutral.dispose();
 if(typeof window==='undefined'||typeof requestAnimationFrame!=='function'){
  grain.loadState.value=1;
  return;
 }
 // Resolved surface relief emerges across a few dozen frames if loading
 // finishes after the menu. The macro course and physical shadows stay fixed.
 return new Promise(resolve=>{
  let started;
  const ease=time=>{
   started??=time;
   const fraction=Math.min(1,(time-started)/360);
   grain.loadState.value=fraction*fraction*(3-2*fraction);
   if(fraction<1)requestAnimationFrame(ease);
   else resolve();
  };
  requestAnimationFrame(ease);
 });
}

// Lower settings reuse only the scan handles already requested by createTrack.
// High quality loads one locally packed close scan per route. Mesh and collision stay shared.
export function installRegionalAsphalt(T,track,{low=false}={}){
 const profile=profiles[track?.circuitId];
 if(!track?.root||!profile)return {ready:Promise.resolve(false)};
 if(installed.has(track))return installed.get(track);
 const targets=new Map();
 let shoulder=null;
 track.root.traverse(o=>{
  if(!o.isMesh||!o.material?.isMeshStandardMaterial)return;
  // The opt-in canyon calls resurfaceMesa instead and retains its own paint
  // response and site-specific measured patches.
  if(track.circuitId==='desert'){
   if(o.geometry.hasAttribute('paintEdge')&&o.material.map)installMarkingFinish(o.material,'desert');
   if(o.name.startsWith('Tar-filled hairline repairs'))o.visible=false;
  }
  const kind=o.userData.drivingSurface;
  if(Object.hasOwn(paved,kind))targets.set(o.material,kind);
  else if(o.userData.verge&&o.name.startsWith('Sealed road shoulder /')){targets.set(o.material,'shoulder');shoulder=o;}
 });
 const closeQuality=!low&&typeof Image==='function';
 // Keep one high-quality program from the first frame onwards. The optional
 // close scan arrives through a uniform and never invalidates that program.
 const neutral=closeQuality?new T.DataTexture(new Uint8Array([128,128,128,199]),1,1,T.RGBAFormat):null;
 if(neutral)neutral.needsUpdate=true;
 const grain={value:neutral,loadState:{value:0}};
 const survey=surveyPavementRepairs(track);
 const repairs={
  regionalRepairMap:{value:makeRepairTexture(T,survey)},
  regionalRepairPlan:{value:new T.Vector2(survey.pitch,survey.count)}
 };
 const field=closeQuality?pavementField():null;
 const showStone=field&&shoulder?shareEdgeSurvey(track,shoulder.material):null;
 // MeshStandardMaterial does not expose custom shader uniforms on
 // material.uniforms. Track ownership on the material so releaseWorld
 // finds these shared maps, deduplicates them and releases each once.
 function own(key,texture){
  if(texture)for(const [m,kind] of targets)if(kind!=='shoulder')m[key]=texture;
 }
 own('courseGrain',neutral);
 own('courseRepairs',repairs.regionalRepairMap.value);
 for(const [material,kind] of targets)bind(T,material,track,profile,kind,grain,low,repairs,field);
 const grainReady=closeQuality?detailedGrain(T,courses[profile.course])
  .then(texture=>{
   own('courseGrain',texture);
   return revealScan(grain,texture,neutral);
  }):null;
 const firstPaint=Promise.resolve(track.scansReady).then(()=>{
  for(const [m,kind] of targets)if(kind!=='shoulder')m.courseBase=m.userData.pavementWear;
  return targets.size>0;
 });
 // Refine the existing low-bandwidth binders after base textures have
 // decoded. These optional reads are not part of start-grid readiness.
 const finish=field?firstPaint.then(()=>Promise.all([
  detailedGrain(T,wideField).then(texture=>{
   own('courseRelief',texture);field.surface(texture);
  }),
  detailedGrain(T,vergeField).then(texture=>{field.stones(texture);showStone?.(texture);})
 ])):null;
 const result={firstPaint,ready:Promise.all([firstPaint,grainReady,finish]).then(([available])=>available)};
 if(!low&&typeof window!=='undefined')installShoulderGrit(T,track,shoulder);
 installed.set(track,result);
 return result;
}

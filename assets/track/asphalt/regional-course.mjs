import {cedarTraffic} from './cedar.mjs';
import {freightWheelPaths} from './freight.mjs';
import {harunaEdgeBase,harunaEdgeBend,harunaEdgeTransition} from '../haruna/road-section.mjs';

// Metres in the shader follow the tyre contact coordinate system. The
// normalized intervals select one resurfaced section and one older exposure
// along each route. They are fictional maintenance history, not map changes.
// relaid: [start, end, lane side]. profile: [tyre rub, fresh lift, grit, polish].
// rain: [grain relief, retained film, diffuse cloud return, damp roughness].
// wetLobes: [connected film, deep water, unresolved reflection limit].
export const roadCourses={
 yunling:{relaid:[.332,.38,1],exposed:[.39,.72],stone:[1.11,1.08,.98],profile:[.21,.43,.56,.46],
  rain:[.67,.76,.55,.72],wetLobes:[.51,.67,.25]},
 ginestre:{wheelPaths:[1.10,2.66],relaid:[.032,.096,1],exposed:[.23,.65],stone:[1.12,1.06,.91],profile:[.19,.39,.62,.36],
  rain:[.68,.82,.66,.72],wetLobes:[.57,.61,.30]},
 alpine:{wheelPaths:[.99,2.51],relaid:[.475,.529,-1],exposed:[.375,.89],stone:[1.11,1.095,1.027],profile:[.105,.41,.21,.40],
  rain:[.62,.67,.48,.75],wetLobes:[.44,.67,.23]},
 forest:{wheelPaths:cedarTraffic,relaid:[.108,.164,-1],exposed:[.27,.82],stone:[1.03,1.08,.986],profile:[.16,.33,.32,.76],
  rain:[.87,.92,.57,.71],wetLobes:[.63,.57,.26]},
 akina:{relaid:[.036,.079,1],exposed:[.39,.85],stone:[1.10,1.105,1.11],profile:[.17,.36,.20,.59],
  rain:[.59,.85,.52,.64],wetLobes:[.56,.77,.29]},
 city:{wheelPaths:freightWheelPaths,relaid:[.018,.112,1],exposed:[.45,.70],stone:[1.05,1.055,1.062],profile:[.26,.62,.24,.23],
  rain:[.73,.93,.77,.65],wetLobes:[.58,.65,.31]},
 bayin:{relaid:[.193,.226,-1],exposed:[.20,.37],stone:[1.24,1.14,.95],profile:[.20,.46,.81,.48],
  rain:[.66,.78,.64,.77],wetLobes:[.43,.65,.24]}
};

// Centre of the painted edge line in metres. The rest of the seal
// remains load-bearing asphalt, with a finer resurfacing on the lane.
export const bayinLaneEdge=4.08;
export const ginestreLaneEdge=3.78;
export const galibierLaneEdge=3.52;

// Lengths are where wheel traffic carries chips out of an adjoining course.
// Compaction and the physics material still change at the original station.
export function gravelBoundary(track){
 if(track.circuitId!=='bayin'||!track.surfaceSegments)return null;
 const first=track.surfaceSegments.find(segment=>segment.type==='gravel');
 const last=track.surfaceSegments.find(segment=>segment.type==='packedGravel');
 if(!first||!last)return null;
 return [first.start,last.end];
}

// One road can leave the seal more than once. Use actual chainage at
// both ends of each bar. The apron position is separate from tyre contact.
export function gorgeBars(track){
 if(track.circuitId!=='yunling')return null;
 const bands=track.surfaceSegments?.filter(b=>b.type==='packedGravel'||b.type==='gravel')??[];
 if(bands.length!==2)return null;
 return bands.flatMap(b=>[b.start,b.end]);
}

export const GORGE_JOIN_GLSL=`
uniform vec4 gorgeBars;
vec2 localGorgeBars(float station){
 float xr=.5*(gorgeBars.y+gorgeBars.z);
 return station<xr?gorgeBars.xy:gorgeBars.zw;
}`;

export const BAYIN_JOIN_GLSL=`
vec4 bayinSealJoin(vec2 local,vec2 world,vec2 edges){
 float fromSeal=min(abs(local.y-edges.x),abs(local.y-edges.y));
 float madeOf=asphaltNoise(world*vec2(3.4,2.2)+vec2(6.7,3.8));
 float raking=asphaltNoise(local*vec2(.72,1.37)+vec2(12.6,-3.4));
 // Both courses converge onto the same gravel and binder at the joined
 // vertices. Worn edges outside that join follow the rake marks and chips.
 float swept=asphaltNoise(vec2(1.37*local.x,.173*local.y));
 float fan=asphaltNoise(vec2(.35*local.x,.095*local.y)+vec2(19.,-2.6));
 float shoulder=smoothstep(3.21,5.4,abs(local.x));
 float overlap=mix(1.5,7.6,.32*swept+.26*fan+.42*shoulder);
 float chips=smoothstep(.24,.80,.42*madeOf+.28*raking+.30*swept);
 float onBed=1.-smoothstep(.18,overlap*(.43+1.36*chips),fromSeal);
 vec3 sharedBed=mix(vec3(.066,.057,.046),vec3(.257,.196,.117),chips);
 sharedBed*=.75+.38*madeOf+.14*fan;
 return vec4(sharedBed,onBed);
}`;

// Each route exposes a different kind of road wear. The return values are
// the dark cut, a narrow fractured mineral lip and the loose surface fines.
const defects={
 yunling:`// Loose river gravel carried onto the margin of the sealed road.
  float sediment=smoothstep(roadWidth-1.57,roadWidth-.02,offset+.62*distress);
  float tear=asphaltLine(local.x+.31*distress-.54,.008+.011*roll,pixel.x)*crust;
  return vec3(tear*.52,tear*.19,sediment*smoothstep(.31,.76,.59*roll+.41*fines));`,
 ginestre:`// Sun-cured binder and pale fines from the roadside masonry.
  float dirtyEdge=smoothstep(roadWidth-1.68,roadWidth-.10,offset+distress*.61);
  float flecks=smoothstep(.37,.79,.57*roll+.43*aggregate);
  float slit=asphaltLine(side-.27-distress*.16,.011+.010*fines,pixel.x);
  return vec3(slit*crust*.42,slit*flecks*.13,dirtyEdge*flecks*.67);`,
 alpine:`// Freeze-thaw fissures repeat only where the exposed pass is oldest.
  float slab=floor((local.y+local.x*.28)/31.);
  float frost=asphaltHash(vec2(slab,71.));
  float joint=local.y-(slab*31.+7.6+11.7*frost)+local.x*(.21-.31*frost);
  float err=.24*(asphaltNoise(vec2(local.x*2.9,slab))-.5);
  float extent=1.-smoothstep(2.3,6.1,abs(local.x-(frost-.5)*4.8));
  float crack=asphaltLine(joint-err,.007+.022*frost,pixel.y+.2*pixel.x)*extent*crust;
  float lip=asphaltLine(joint-err-.061,.014+.012*frost,pixel.y)*extent*crust;
  return vec3(crack,lip,fines*smoothstep(roadWidth-1.25,roadWidth,offset));`,
 forest:`// The measured woodland aggregate carries litter beside the sweep.
  float inside=smoothstep(roadWidth-2.02,roadWidth-.08,offset+distress*.91);
  float lying=inside*smoothstep(.39,.80,.67*roll+.33*fines)*(1.-.81*rubbing);
  float cut=asphaltLine(side-1.13-distress*.19,.006+.008*roll,pixel.x)*crust;
  return vec3(cut*.30,0.,lying*.79);`,
 akina:`// The uphill bank supplies silt and leaves. The open switchbacks
  // gather the strip narrowly against the gutter and keep the lane scuffed.
  float gutter=regionalAkinaDrain(local);
  float lip=regionalAkinaEdge(local);
  float apron=offset-lip;
  float kerf=apron-.17-distress*.088;
  float lengthwise=asphaltLine(kerf,.009+.013*crust,pixel.x);
  float coldJoint=asphaltLine(offset-5.64-.015*distress,.008+.010*crust,pixel.x)*gutter;
  float retained=smoothstep(.04,1.03,apron+.39*(roll-.5))*fines;
  float branches=smoothstep(.29,.68,distress)*lengthwise*(.37+.63*gutter);
  return vec3(max(branches,coldJoint),lengthwise*.18,retained*.69);`,
 city:`// Utility trenches were sawn across the quay and filled at different times.
  float oil=1.-smoothstep(.13,.71,abs(offset-2.02-distress*.32));
  float leftByFreight=smoothstep(.35,.79,roll*.59+aggregate*.41)*oil;
  float seam=asphaltLine(side+.44,.008+.014*distress,pixel.x)*
   smoothstep(.52,.86,.84*roll+.16*crust);
  return vec3(max(seam*.63,leftByFreight*.29),seam*.31,0.);`,
 bayin:`// Dry flood deposits overlap the outer margin of the old seal.
  float alluvium=smoothstep(roadWidth-1.90,roadWidth-.06,offset+.49*distress);
  return vec3(0.,0.,alluvium*smoothstep(.34,.77,.62*roll+.38*fines)*.79);`
};

export function regionalDistress(id,gutters){
 const drain=id==='akina'?`
uniform vec4 regionalDrainRuns[${gutters}];
float regionalAkinaDrain(vec2 local){
 for(int i=0;i<${gutters};i++){
  vec4 run=regionalDrainRuns[i];
  if(local.x*run.z<=0.)continue;
  float reach=regionalBand(local.y,run.xy,6.5);
  if(reach>0.)return reach;
 }
 return 0.;
}
float regionalAkinaEdge(vec2 local){
 float weight=0.;
 for(int i=0;i<${gutters};i++){
  vec4 run=regionalDrainRuns[i];
  if(local.x*run.z<=0.)continue;
  const float transition=${harunaEdgeTransition.toFixed(1)};
  float reach=min(local.y-run.x+transition,run.y-local.y+transition);
  weight=max(weight,smoothstep(0.,transition,reach));
 }
 return mix(${harunaEdgeBase.toFixed(2)},${harunaEdgeBend.toFixed(2)},weight);
}`:'';
 return `${drain}
vec3 regionalDefects(vec2 local,vec2 pixel,float roadWidth,float aggregate,float rubbing,float crust){
 float offset=abs(local.x),side=local.x;
 float roll=asphaltNoise(local*vec2(.53,.264)+vec2(9.5,37.2));
 float distress=asphaltNoise(local*vec2(2.52,.78))-.5;
 float fines=asphaltNoise(local*vec2(3.1,1.8)+vec2(15.9,2.31));
 ${defects[id]}
}`;
}

export const REGIONAL_COURSE_GLSL=`
uniform vec3 regionalRelays,regionalExposedMineral;
uniform vec2 regionalExposed,regionalGravelBoundary;
uniform vec4 regionalCompaction;
uniform float regionalLength;
float regionalBand(float station,vec2 run,float feather){
 return smoothstep(run.x-feather,run.x+feather,station)*
  (1.-smoothstep(run.y-feather,run.y+feather,station));
}
float regionalTrackShape(float metres,float width,float pixel){
 float widened=width+.38*pixel;
 return exp(-1.3*(metres/widened)*(metres/widened))*(1.-smoothstep(.19,1.22,pixel));
}
vec4 regionalWearingCourse(vec2 local,vec2 pixel,float aggregate,float wind,float repairFill,vec2 wheelPaths){
 float station=local.y,d=local.x;
 float lap=fract(station/regionalLength)*6.283185307;
 vec2 loop=vec2(cos(lap),sin(lap))*regionalLength/6.283185307;
 float width=abs(d),signRoad=sign(d);
 float sweep=asphaltNoise(loop*.052+vec2(38.7,25.8*signRoad));
 float turnover=asphaltNoise(loop*.093+vec2(signRoad*12.4,9.7));
 float shoulderWander=.32*(sweep-.5)+.24*(turnover-.5);
 float inside=regionalTrackShape(width-wheelPaths.x-shoulderWander,.225+.12*sweep,pixel.x);
 float outside=regionalTrackShape(width-wheelPaths.y-shoulderWander*.7,.26+.16*wind,pixel.x);
 float rubbed=max(inside*(.58+.42*sweep),outside*(.63+.37*turnover));
 rubbed*=1.-.72*repairFill;
 float renewed=regionalBand(station+.13*d+.2*(aggregate-.5),regionalRelays.xy,max(.39,.58*pixel.y));
 renewed*=smoothstep(-.13-pixel.x,.13+pixel.x,d*regionalRelays.z);
 float flaking=regionalBand(station,regionalExposed,24.);
 float exposed=clamp(.24*turnover+flaking*(.42+.59*aggregate),0.,1.)*(1.-.88*renewed);
 float tarCoverage=smoothstep(.36,.82,.52*aggregate+.43*sweep+.24*exposed);
 float center=d+.037*(sweep-.5)+.065*(aggregate-.5);
 float joint=asphaltLine(center,.009+.016*tarCoverage,pixel.x+.17*pixel.y)*tarCoverage;
 return vec4(rubbed,renewed,exposed,joint);
}
float regionalCarryout(vec2 local,vec2 world,float trackWear){
 if(regionalGravelBoundary.y<0.)return 0.;
 vec2 distances=abs(local.y-regionalGravelBoundary);
 float reach=min(distances.x*.77,distances.y*.87);
 float comb=asphaltNoise(local*vec2(1.24,.49)+vec2(18.,71.));
 float particles=asphaltNoise(world*vec2(18.3,19.6));
 float carried=(1.-smoothstep(.42,5.7,reach+.92*(comb-.5)))*smoothstep(.30,.79,.69*comb+.31*particles);
 return carried*(.58+.73*trackWear);
}`;

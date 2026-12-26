import {appendGinestreWoodland,ginestreWoodlandMaterial} from './ginestre-uplands.mjs';
import {arcadeRidgeHeight} from './ginestre-arcade-ridges.mjs';
import {gradeGinestreRidgeReach,paintGinestreRidgeReach,buildGinestreRidgeReach} from './ginestre-ridge-reach.mjs';
import {ridgeBuildingFootprint} from './ginestre-ridge-plan.mjs';
import {buildGinestreBiomes,ginestreWatershedRelief,paintGinestreWatershed} from './ginestre-biomes.mjs';
import {gradeGinestreTour,paintGinestreTour,tourSiteClear} from './ginestre-tour-plan.mjs';

const clamp=(x)=>Math.max(0,Math.min(1,x));
function smooth(a,b,x) {
 const t=clamp((x-a)/(b-a));
 return t*t*(3-2*t);
}
const mix=(a,b,t)=>a+(b-a)*t;

// The arcade crosses a shallow saddle between two incised hillsides. These
// sections are wide enough to survive the terrain grid and taper at both ends.
function arcadeGround(x,z,d) {
 const extent=smooth(533,564,x)*(1-smooth(752,774,x))*smooth(224,263,z)*(1-smooth(386,424,z));
 if(extent<=0)return 0;
 const seat=smooth(13,32,d)*smooth(25,44,Math.abs(x-(607+.28*(z-323))));
 const westGully=z-(345+.25*(x-620)+10*Math.sin((x-600)*.026));
 const eastGully=z-(270+.20*(x-650)+8*Math.sin((x-670)*.021));
 const hollow=(v,w)=>Math.exp(-((v/w)**2));
 const ridge=5.1*hollow(westGully+16,15)+4.1*hollow(eastGully-18,16);
 const incision=6.4*hollow(westGully,9)+4.9*hollow(eastGully,10);
 const outerBank=smooth(543,564,x)*(1-smooth(584,604,x))*smooth(14,25,d);
 const smallFold=z-(343+.22*(x-570));
 const slopeFoot=outerBank*(3.1*hollow(smallFold+10,7)-2.7*hollow(smallFold,8));
 return (ridge-incision)*extent*seat+slopeFoot;
}

// The eastern road enters three different catchments. Ridge shoulders rise
// gradually out from the road; the steep outer escarpments remain visible
// behind the terrain formed by the watershed's tributaries.
const reaches=[
 // in/out station, outer influence, ordinary crossfall, runnel depth
 [3010,3610,220,.235,3.6],
 [3570,3935,187,.237,3.2],
 [3890,4465,254,.270,5.8],
 [4390,4900,224,.225,4.1],
 [4840,5390,247,.225,5.6],
 [5335,5780,222,.242,4.1],
 [5745,6350,225,.205,4.5],
];
const boundRadius=68;
function surfaceHash(x,z,seed) {
 let h=Math.imul(x+37271,191372519)^Math.imul(z-29713,56774231)^Math.imul(seed,81372613);
 h=Math.imul(h^(h>>>13),1597334677);
 return ((h^(h>>>16))>>>0)/4294967296;
}
function groundVariation(x,z,seed) {
 const u=Math.floor(x),v=Math.floor(z),s=smooth(0,1,x-u),t=smooth(0,1,z-v);
 return mix(mix(surfaceHash(u,v,seed),surfaceHash(u+1,v,seed),s),
  mix(surfaceHash(u,v+1,seed),surfaceHash(u+1,v+1,seed),s),t);
}

export function ginestreInlandRelief(track) {
 const cells=new Map(),width=track.width,bridge=track.sample(3816);
 const index=(i,j)=>i+4096*j;
 for(const [from,to,radius,crossfall,runnel] of reaches){
  for(let s=from;s<to;s+=15){
   const a=track.sample(s),b=track.sample(Math.min(to,s+15));
   const dx=b.x-a.x,dz=b.z-a.z;
   const taper=smooth(from,from+86,s+7.5)*(1-smooth(to-77,to,s+7.5));
   const profile={a,dx,dz,dy:b.y-a.y,inverse:1/(dx*dx+dz*dz),radius,crossfall,runnel,taper};
   for(let j=Math.floor((a.z-radius-15)/boundRadius);j<=Math.floor((a.z+radius+15)/boundRadius);j++){
    for(let i=Math.floor((a.x-radius-15)/boundRadius);i<=Math.floor((a.x+radius+15)/boundRadius);i++){
     const k=index(i,j);
     if(!cells.has(k))cells.set(k,[]);
     cells.get(k).push(profile);
    }
   }
  }
 }
 const inland=(x,z,height,roadDistance)=>{
  height=gradeGinestreRidgeReach(x,z,height,roadDistance,width);
  if(roadDistance<=width+7||x<85||z>720||z<-980)return height;
  const candidates=cells.get(index(Math.floor(x/boundRadius),Math.floor(z/boundRadius)));
  if(!candidates)return height;
  const access=smooth(width+7,width+17,roadDistance);
  const transition=smooth(100,220,x)*smooth(-970,-754,z);
  // Keep the immediate bearing shoulders under the aqueduct approaches.
  const distanceToBridge=Math.hypot(x-bridge.x,z-bridge.z);
  const abutments=.24+.76*smooth(14,58,distanceToBridge);
  const wash=groundVariation((x+.47*z)*.031,(z-.44*x)*.019,21);
  const tributary=groundVariation((x-z*.21)*.017,(z+x*.36)*.034,87);
  let cut=0;
  for(const r of candidates){
   const dx=x-r.a.x,dz=z-r.a.z,t=clamp((dx*r.dx+dz*r.dz)*r.inverse);
   const d2=(dx-r.dx*t)**2+(dz-r.dz*t)**2;
   if(d2>=r.radius*r.radius)continue;
   const d=Math.sqrt(d2),cross=Math.max(0,d-width-8);
   const spread=1-smooth(r.radius*.63,r.radius,d);
   const relief=cross*r.crossfall*(.88+.34*wash)
    +8.4*smooth(47,118,cross)+14*smooth(106,201,cross);
   const rills=r.runnel*smooth(.51,.81,tributary)*smooth(18,44,cross)*(1-smooth(118,208,cross));
   const ceiling=r.a.y+r.dy*t-.54+relief-rills;
   cut=Math.max(cut,Math.max(0,height-ceiling)*spread*r.taper);
  }
  return height-cut*access*transition*abutments+arcadeGround(x,z,roadDistance)+arcadeRidgeHeight(x,z,roadDistance)+
   ginestreWatershedRelief(x,z,roadDistance,width,true);
 };
 return (x,z,height,d)=>gradeGinestreTour(x,z,inland(x,z,height,d),d,width,false);
}

// Wooded ravines, chestnut slopes and alternating grove clearings. These
// masks provide both the forest floor material and the planting boundaries.
const belts=[
 // centre, along/across radii, rotation, stand density, colour ecotype
 [490,439,143,78,.29,.90,0],[549,535,117,62,-.37,.92,0],
 [575,437,102,55,-.44,.84,1],[431,388,116,52,.53,.94,0],
 [530,297,112,65,.30,.85,0],[650,268,118,76,.42,.92,0],
 [775,281,129,62,-.51,.82,1],[852,196,97,70,-.83,.90,0],
 [891,55,104,68,-.83,.83,1],[798,71,128,65,-.65,.85,0],
 [762,-7,116,70,.38,.91,0],[641,-32,113,69,.57,.92,0],
 [538,-79,124,65,-.15,.84,1],[641,-157,92,72,-.11,.95,0],
 [735,-242,123,63,-.27,.82,1],[790,-325,114,65,.37,.89,0],
 [639,-382,104,71,.41,.96,0],[577,-321,111,64,-.05,.88,1],
 [506,-401,88,63,-.61,.86,0],[566,-485,128,69,-.29,.89,0],
 [448,-565,105,78,.74,.87,0],[531,-642,107,70,.48,.81,1],
 [378,-674,118,72,.19,.86,0],[278,-625,103,66,-.57,.81,1],
 [288,-837,122,84,-.08,.92,0],[376,-898,156,80,-.31,.84,1],[526,-783,119,74,.48,.89,0],
 [197,-560,126,83,.57,.86,0],[264,-461,92,64,-.32,.81,1],
 // Maritime oak occupies the lee side of the Sorgenti ridge.
 [616,-592,102,51,-.84,.96,0],[589,-716,92,47,-1.03,.83,1],
 [524,-748,78,34,.12,.77,1],[544,-678,68,32,-.53,.71,0],
 [456,106,96,38,.30,.90,0],[491,190,74,41,.71,.87,1],
];
const woods=belts.map(([x,z,a,b,yaw,cover,kind])=>({
 x,z,a,b,cos:Math.cos(yaw),sin:Math.sin(yaw),cover,kind
}));
function patch(stand,x,z) {
 const dx=x-stand.x,dz=z-stand.z;
 return (1-smooth(.22,1.03,Math.hypot((dx*stand.cos+dz*stand.sin)/stand.a,
  (dz*stand.cos-dx*stand.sin)/stand.b)))*stand.cover;
}
const farms=[
 // Keep orchard/vineyard parcels open inside the broader forest mask.
 [545,529,43,40],[628,448,39,27],[860,-20,46,44],
 [503,-131,34,34],[640,-113,43,29],[570,-376,50,38],[405,-752,52,40],[203,-419,45,33],
];
function cultivation(x,z) {
 let crop=0;
 for(const [cx,cz,a,b] of farms){
  if(Math.abs(x-cx)>a||Math.abs(z-cz)>b)continue;
  crop=Math.max(crop,1-smooth(.62,1,Math.hypot((x-cx)/a,(z-cz)/b)));
 }
 return crop;
}
function inlandWeight(x,z) {
 const east=smooth(350,462,x)*smooth(-850,-680,z)*(1-smooth(530,674,z));
 const south=.91*smooth(70,175,x)*smooth(-1205,-1015,z)*(1-smooth(-456,-356,z));
 return Math.max(east,south);
}
function woodlandAt(x,z) {
 let amount=0;
 for(const s of woods){
  if(Math.abs(x-s.x)>s.a+8||Math.abs(z-s.z)>s.a+8)continue;
  amount=Math.max(amount,patch(s,x,z));
 }
 const mottling=.53+.47*groundVariation((x+.3*z)/34,(z-.32*x)/62,651);
 return amount*mottling*(1-.97*cultivation(x,z));
}

export function paintGinestreInland(T) {
 const humus=new T.Color(0x62634d),holm=new T.Color(0x43563e),hay=new T.Color(0x847453);
 const shale=new T.Color(0x71675c),sandstone=new T.Color(0x938573),tone=new T.Color(),mineral=new T.Color();
 const paintReach=paintGinestreRidgeReach(T);
 const paintTour=paintGinestreTour(T,false);
 return (color,x,z,y,d,slope,originalRock)=>{
  if(d>14)paintReach(color,x,z);
  // The valley and its upper contact were outside the old eastern
  // catchment mask. Carry the same erosion scale down to the lower slopes.
  const valley=smooth(106,203,x)*smooth(36,101,z)*(1-smooth(305,417,z));
  const w=clamp(Math.max(inlandWeight(x,z),valley));
  if(w<.012||d<8){if(d>14)paintTour(color,x,z);return originalRock;}
  const bank=smooth(9,29,d);
  const cloud=groundVariation((x+.51*z)*.023,(z-.31*x)*.034,718);
  const weak=groundVariation((x-.23*z)*.056,(z+.33*x)*.027,990);
  const seam=groundVariation((x+z*.47)*.014,(z-x*.62)*.046,181);
  const outcrop=smooth(.31,.68,slope)*smooth(.44,.84,cloud*.66+seam*.37+.17*weak);
  const estate=cultivation(x,z);
  const growth=woodlandAt(x,z)*(1-.78*outcrop);
  tone.copy(humus).lerp(hay,smooth(.19,.76,.61*cloud+.39*weak)*.53+.33*estate);
  tone.lerp(holm,clamp(growth*1.67));
  const bed=.5+.5*Math.cos((y+x*.14-z*.19+weak*3.6)*.72);
  mineral.copy(shale).lerp(sandstone,.21+.45*bed+.30*weak);
  const wash=smooth(.29,.82,.42*cloud+.53*weak+.22*seam);
  const bankRock=valley*smooth(.46,.92,slope)*(.46+.51*wash);
  tone.lerp(mineral,Math.max(outcrop*.88,bankRock));
  tone.multiplyScalar(.93+.14*wash);
  const crest=arcadeRidgeHeight(x,z,d);
  const openedBed=Math.max(smooth(1.1,5.0,Math.abs(arcadeGround(x,z,d)))*smooth(.23,.62,slope),
   .58*smooth(8,18,crest)*smooth(.49,.91,slope)*smooth(.37,.74,seam));
  tone.lerp(mineral,.66*openedBed);
  tone.lerp(holm,.43*smooth(3,11,crest)*smooth(.25,.66,cloud)*(1-openedBed));
  tone.multiplyScalar(.85+.23*seam+.15*weak);
  color.lerp(tone,w*bank*(.86+.14*cloud));
  const deposit=paintGinestreWatershed(color,x,z,true);
  if(d>14)paintTour(color,x,z);
  return mix(originalRock,Math.max(bankRock,outcrop*.82,.07+.13*weak*(1-growth),.63*openedBed,.74*deposit),w*bank*.94);
 };
}

export function finishGinestreInlandMaterial(material,low=false) {
 const original=material.onBeforeCompile;
 const previous=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>previous+(low?'-raised-strata-low':'-raised-strata');
 material.onBeforeCompile=shader=>{
  original.call(material,shader);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>', '#include <common>\nattribute vec2 hillsideWater;varying vec2 catchment;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ncatchment=hillsideWater;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec2 catchment;')
   .replace('float cliffs=max(smoothstep(.13,.9,coastHabitat.x),slopeRock);float m=coastHabitat.y-.5;',`
    float basin=smoothstep(350.,462.,landPos.x)*smoothstep(-850.,-680.,landPos.z)*(1.-smoothstep(530.,674.,landPos.z));
    basin=max(basin,.91*smoothstep(70.,175.,landPos.x)*smoothstep(-1205.,-1015.,landPos.z)*(1.-smoothstep(-456.,-356.,landPos.z)));
    float valley=smoothstep(106.,203.,landPos.x)*smoothstep(36.,101.,landPos.z)*(1.-smoothstep(305.,417.,landPos.z));
    basin=max(basin,valley);
    // Transition from cultivated soil into fractured shale on the steep
    // faces. The old basin mask discarded the geometric normal entirely.
    float cliffs=mix(max(smoothstep(.13,.9,coastHabitat.x),slopeRock),
      max(smoothstep(.17,.83,coastHabitat.x),smoothstep(.18,.49,1.-nLand.y)),basin);
    float m=coastHabitat.y-.5;`)
   .replace('diffuseColor.rgb*=mix(vec3(.80),alb*1.36,.9)*mix(.83,1.12,macro);',`
    // A second, rotated metre grid avoids stretching the bedrock detail
    // across a steep dip. Rock weights and UVs use the same rotated basis.
    vec3 fold=vec3(.71*landPos.x+.704*landPos.z,landPos.y-.10*landPos.z,
      .71*landPos.z-.704*landPos.x);
    vec3 foldN=vec3(.71*nLand.x+.704*nLand.z,nLand.y,.71*nLand.z-.704*nLand.x);
    vec3 foldW=pow(abs(foldN),vec3(4.));
    foldW/=max(.001,dot(foldW,vec3(1.)));
    float flow=coastNoise(fold.xz*.038+vec2(7.27,3.41));
    vec3 macroRock=triRock(shoreColor,fold*.039+vec3(.83,.53,.17)*flow,foldW);
    vec2 fieldUV=fold.xz*.062+vec2(.65,.34)*macro;
    vec3 loam=texture2D(pathColor,fieldUV).rgb;
    float grain=dot(alb,vec3(.213,.715,.072));
    float coarse=dot(mix(loam,macroRock,cliffs),vec3(.213,.715,.072));
    float clay=smoothstep(.29,.81,.60*flow+.55*(1.-coarse)+.15*m);
    float crop=smoothstep(.33,.81,coarse*.57+.43*macro);
    vec3 sod=mix(vec3(1.11,1.00,.79),vec3(.74,.87,.76),crop);
    sod*=1.-.22*clay;
    float ochre=coastNoise(vec2(fold.x*.061,(fold.y+fold.z*.22)*.22));
    vec3 band=mix(vec3(.69,.72,.75),vec3(1.03,.99,.91),smoothstep(.18,.83,ochre));
    float distant=smoothstep(66.,320.,length(vViewPosition));
    float fleck=mix(mix(.64,1.23,smoothstep(.23,.88,grain)),.94,distant*.62);
    float edge=mix(.54,1.27,smoothstep(.17,.81,coarse));
    // A joint follows the strike in metres; a second family cuts across
    // the beds. Use the actual scans on the inclined faces, with the
    // same coordinate basis for the roughness and relief below.
    vec3 dip=vec3(fold.x,fold.y+.14*fold.x+.042*fold.z,fold.z);
    vec3 massUV=dip*vec3(.016,.030,.017)+vec3(.32,.16,.88)*.23*flow;
    vec3 outcrop=${low?'macroRock':'triRock(shoreColor,massUV,foldW)'};
    float ledge=dot(outcrop,vec3(.213,.715,.072));
    float seam=coastNoise(vec2(fold.z*.079+flow*.31,dip.y*.27+fold.x*.027));
    float fracture=coastNoise(vec2(.107*fold.x-.026*fold.y,.117*fold.z+.036*fold.y));
    float ravine=smoothstep(.27,.72,.38*flow+.36*fracture+.26*macro);
    float crag=smoothstep(.26,.71,ledge*.53+seam*.29+.18*fracture);
    float maquisCover=smoothstep(.34,.73,.42*ravine+.33*crop+.25*(1.-seam));
    float slope=smoothstep(.04,.40,1.-nLand.y);
    float shoulder=smoothstep(14.,66.,landPos.y);
    float brush=maquisCover*(1.-smoothstep(.18,.43,1.-nLand.y))*(1.-cliffs*.81);
    vec3 scree=mix(vec3(.32,.38,.40),vec3(.95,.92,.87),crag);
    vec3 exposed=mix(band,scree,.48+.41*shoulder);
    vec3 soils=mix(sod,vec3(.35,.58,.37),brush*(.46+.46*shoulder));
    float rock=max(cliffs,slope*smoothstep(.24,.71,crag));
    diffuseColor.rgb*=mix(soils,exposed,rock)*edge*fleck*(.84+.29*macro);
    float split=coastNoise(vec2(.084*fold.x-.032*fold.z,.314*dip.y+.63*seam));
    float bedding=smoothstep(.26,.68,.43*split+.34*ledge+.23*grain);
    diffuseColor.rgb*=mix(1.,.49+.45*crag+.31*bedding,shoulder*rock);
    // Recharge is concentrated in real tributaries and below concave
    // breaks of slope. The stone scan breaks the wet line at ridges.
    float alcove=catchment.y;
    float recharge=clamp(.91*catchment.x+.61*alcove,0.,1.);
    float scarp=smoothstep(.08,.50,1.-nLand.y);
    float soilWater=smoothstep(.15,.72,recharge+(.6*crag+.4*coarse-.5)*.44);
    float pockets=soilWater*(1.-smoothstep(.23,.54,1.-nLand.y));
    vec3 eroded=mix(vec3(.91,.91,.84),vec3(.31,.39,.42),soilWater*scarp);
    vec3 leaves=mix(vec3(.73,.79,.61),vec3(.30,.50,.29),crop);
    vec3 bankTint=mix(eroded,leaves,pockets);
    diffuseColor.rgb*=mix(vec3(1.),bankTint,shoulder)* (1.-.33*alcove);`)
   .replace('float grazingFade=1.-smoothstep(32.,145.,length(vViewPosition));',`
    float grazingFade=1.-smoothstep(35.,190.,length(vViewPosition));`)
   .replace('vec2 pn=(pathNR.rg*2.-1.)*.40*grazingFade;',`
    vec2 pn=(pathNR.rg*2.-1.)*.57*grazingFade;`)
   .replace('normal=normalize(mix(soilN,stoneN,cliffs));',low?'normal=normalize(mix(soilN,stoneN,rock));':`
    normal=normalize(mix(soilN,stoneN,rock));
    // Convert the low-frequency relief of the same formation back to
    // view space. Let it survive beyond the short soil normal fade.
    vec3 mX=texture2D(shoreSurface,massUV.zy).rgb;
    vec3 mY=texture2D(shoreSurface,massUV.xz).rgb;
    vec3 mZ=texture2D(shoreSurface,massUV.xy).rgb;
    vec3 relief=landTangentFrame(normal,-vViewPosition,massUV.zy)*vec3(mX.rg*2.-1.,0.)*foldW.x+
      landTangentFrame(normal,-vViewPosition,massUV.xz)*vec3(mY.rg*2.-1.,0.)*foldW.y+
      landTangentFrame(normal,-vViewPosition,massUV.xy)*vec3(mZ.rg*2.-1.,0.)*foldW.z;
    float sideWeight=rock*(1.-smoothstep(550.,1350.,length(vViewPosition)));
    roughnessFactor=mix(roughnessFactor,.63+.35*dot(foldW,vec3(mX.b,mY.b,mZ.b)),sideWeight);
    normal=normalize(normal+.82*sideWeight*relief);`);
 };
 material.needsUpdate=true;
}

function bridgeOpen(x,z,bridge,reserve=20) {
 const dx=x-bridge.x,dz=z-bridge.z,c=Math.cos(bridge.yaw),s=Math.sin(bridge.yaw);
 return Math.abs(dx*s+dz*c)>reserve||Math.abs(dx*c-dz*s)>81;
}

function dressArcadeSlopes(track,bed,roadDistance,plant,accept,low) {
 const patches=[
  // Maquis occupies the exposed western cut, with deeper rooted trees in
  // the upper gullies. The crossing itself remains a low opening.
  [553,342,19,12,1.4],[572,349,15,12,1.9],[575,285,26,14,1.7],
  [587,338,15,11,2.6],[592,297,13,10,2.8],
  [654,359,20,15,4.1],[677,374,22,17,4.6],[704,350,24,17,4.7],
  [654,283,19,13,4.0],[683,290,24,17,5.0],[719,260,26,16,4.6],
  [751,308,24,16,4.1],[747,244,17,12,4.4],
 ];
 const bridge=track.sample(3816),planted=[];
 for(let p=0;p<patches.length;p++){
  const [cx,cz,rx,rz,height]=patches[p];
  for(let i=0;i<(low?9:18);i++){
   const az=surfaceHash(p,i,684)*Math.PI*2,r=Math.sqrt(surfaceHash(p,i,713));
   const x=cx+rx*r*Math.cos(az),z=cz+rz*r*Math.sin(az);
   const size=height*(.52+.84*surfaceHash(p,i,311));
   const scrub=p<5||size<3.15;
   if(!bridgeOpen(x,z,bridge,scrub?8:20)||roadDistance(x,z)<track.width+6.8||!accept(x,z,2.8))continue;
   const spacing=scrub?1.9:Math.max(3.8,size*1.12);
   if(planted.some(o=>Math.hypot(o.x-x,o.z-z)<Math.max(o.spacing,spacing)))continue;
   const y=bed(x,z),grade=Math.hypot(bed(x+2,z)-y,bed(x,z+2)-y)*.5;
   if(grade>.86)continue;
   const kind=scrub?'scrub':surfaceHash(p,i,414)>.70?'pine':'olive';
   const tint=[0xa6aa8e,0x819679,0xa7aa83][Math.floor(3*surfaceHash(p,i,427))];
   if(plant(x,z,kind,size,az,{sx:1.15+.26*r,sz:.93+.23*r,tint}))planted.push({x,z,spacing});
  }
 }
 return planted.length;
}

export function dressGinestreInland(T,root,track,bed,roadDistance,plantAt,acceptAt,low=false){
 const unbuilt=(x,z,pad)=>!ridgeBuildingFootprint(x,z,pad)&&tourSiteClear(x,z,pad);
 const accept=(x,z,clearance)=>unbuilt(x,z,clearance)&&acceptAt(x,z,clearance);
 const plant=(x,z,kind,size,...options)=>unbuilt(x,z,size*.4)&&plantAt(x,z,kind,size,...options);
 buildGinestreBiomes(T,root,track,bed,accept,low);
 const reach=buildGinestreRidgeReach(T,root,track,bed,plant,accept,low);
 const bridge=track.sample(3816),sectors=new Map();
 let planted=0;
 const {material,ready}=ginestreWoodlandMaterial(T,low);
 const cold=new T.Color(0xb1c09e),warm=new T.Color(0xe3d8b8),leaf=new T.Color();
 const spacing=low?16.3:11.0;
 for(let iz=Math.floor(-755/spacing);iz<Math.ceil(660/spacing);iz++){
  for(let ix=Math.floor(120/spacing);ix<Math.ceil(1000/spacing);ix++){
   const x=(ix+.09+.82*surfaceHash(ix,iz,251))*spacing;
   const z=(iz+.09+.82*surfaceHash(ix,iz,719))*spacing;
   if(!tourSiteClear(x,z,2.9))continue;
   const cover=woodlandAt(x,z)*inlandWeight(x,z);
   if(cover<.77*surfaceHash(ix,iz,329)||cover<.145||!bridgeOpen(x,z,bridge))continue;
   const d=roadDistance(x,z);
   if(d<13||d>304)continue;
   const y=bed(x,z),slope=Math.hypot(bed(x+2.2,z)-y,bed(x,z+2.2)-y)/2.2;
   if(slope>.86||y<5)continue;
   const age=surfaceHash(ix,iz,996),angle=surfaceHash(ix,iz,823)*Math.PI*2;
   const height=3.4+5.6*age,width=height*(1.30+.57*surfaceHash(ix,iz,481));
   const near=d<(low?33:41)&&cover>.31;
   if(near&&accept(x,z,4.1)&&plant(x,z,age>.36?'pine':'olive',height*.98,angle,{sx:1.19,sz:1.1,tint:0x9eac89})){
    planted++;
    continue;
   }
   if(d<29&&!accept(x,z,3.3))continue;
   const key=Math.floor(x/149)+37*Math.floor(z/149);
   if(!sectors.has(key))sectors.set(key,{points:[],colors:[],uv:[],indices:[]});
   leaf.copy(cold).lerp(warm,age*.77).multiplyScalar(.81+.20*age);
   appendGinestreWoodland(sectors.get(key),{x,base:y-.21,z,h:height,width,az:angle,kind:age>.47?0:1,leaf,low});
  }
 }
 for(const {points,colors,uv,indices} of sectors.values()){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const stand=new T.Mesh(geo,material);
  stand.name='Ginestre / eastern catchment oak and chestnut';
  root.add(stand);
 }
 root.userData.ginestreArcadePlanting=dressArcadeSlopes(track,bed,roadDistance,plant,accept,low);
 root.userData.easternWoodlandNear=planted;
 return Promise.all([ready,reach]);
}

const deposits=[
 // Short talus and grass pockets on the outside of the drainage catchments.
 [3190,3430,1,.90],[3314,3462,-1,.57],[3500,3690,-1,.62],
 [3740,3792,-1,.91],[3750,3792,1,.67],[3844,3936,-1,.85],[3870,3982,1,.77],
 [3940,4165,1,.87],[4135,4365,-1,.63],[4410,4585,1,.71],
 [4680,4860,-1,.59],[4940,5145,1,.73],[5170,5330,-1,.91],
 [5420,5570,1,.70],[5590,5795,-1,.83],[5840,6095,1,.72],[6070,6280,-1,.55],
];

export function seatGinestreInlandVerge(track,bed,accept,stone,grass,{low=false}={}){
 const bridge=track.sample(3816);
 for(const [station,side,spread] of [[3756,-1,17],[3767,-1,25],[3775,-1,19],[3785,-1,29],
  [3793,-1,34],[3774,1,17],[3786,1,27],[3860,1,22],[3880,-1,19]]){
  const p=track.sample(station),rx=Math.cos(p.yaw),rz=-Math.sin(p.yaw);
  for(let i=0;i<(low?5:9);i++){
   const across=side*(spread+5*surfaceHash(station,i,356)-1);
   const along=(surfaceHash(station,i,931)-.5)*13;
   const x=p.x+rx*across-rz*along,z=p.z+rz*across+rx*along;
   if(!bridgeOpen(x,z,bridge,8)||!accept(x,z,3.5))continue;
   const size=i===0?1.33:.28+.74*surfaceHash(station,i,167)**2;
   stone(x,bed(x,z)-size*.22,z,size,p.yaw+.4*side,.82);
   if(i%2===1)grass(x+rx*.72,z+rz*.72,.90+size,p.yaw+1.2);
  }
 }
 for(const [begin,end,side,density] of deposits){
  const stride=low?11.8:8.4;
  for(let s=begin;s<end;s+=stride){
   const slot=Math.round(s/stride),h=surfaceHash(slot,side,612);
   if(h>density)continue;
   const p=track.sample(s+(h-.5)*stride*.71),rx=Math.cos(p.yaw),rz=-Math.sin(p.yaw);
   const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
   const offset=(10.5+5.6*surfaceHash(slot,side,117))*side;
   const x=p.x+rx*offset,z=p.z+rz*offset;
   if(!bridgeOpen(x,z,bridge)||!accept(x,z,2.6))continue;
   const count=low?2:2+Math.floor(3*surfaceHash(slot,side,681));
   for(let i=0;i<count;i++){
    const along=(surfaceHash(slot,i,379)-.5)*5.9;
    const across=(surfaceHash(slot,i,963)-.46)*3.3;
    const xx=x+fx*along+rx*across,zz=z+fz*along+rz*across;
    if(!accept(xx,zz,2.4))continue;
    const size=.16+.45*surfaceHash(slot,i,416)**2;
    if(size>.19)stone(xx,bed(xx,zz)-.10*size,zz,size,p.yaw+surfaceHash(slot,i,247)*Math.PI,h);
    if(i%2===0)grass(xx+.24,zz+.27,(.84+.69*h)*(.77+.24*i),p.yaw+h*2.1);
   }
  }
 }
}

import {forkEarthworks} from './choices/earthworks.mjs';
import {twinRidges} from './haruna-traverse/entry.mjs';
import {skyGradation} from '../lighting/sky/gradation.mjs';
import {refineFormation} from './desert-survey/lattice.mjs';
import {hinge} from '../../src/world/roadside-posts.mjs';
import {bakeGroundCover} from '../../src/render/ground-cover.mjs';
import {landscapeGroups} from '../../src/world/landscape-groups.mjs';
import {followSun} from '../../src/render/sun-shadow.mjs';
// Original world-space landscape and roadside architecture for six regional closed courses.
// Roads themselves are track.mjs's crowned, scanned asphalt and paired collision shells.
// Everything needed at runtime is bundled. Matches local Poly Haven CC0 derivatives
// in assets/terrain/SOURCES.md and assets/road/CREDITS.md.
import {pass96Sample} from './pass96-fields.mjs';
import {estuaryHeight,estuaryMeadow,applyEstuaryGround} from './estuary-landform.mjs';
import {harunaWeatheredCut} from './haruna-cut.mjs';
import {alderCreekBed} from './alder-creek-bed.mjs';
import {alderHillsideRelief} from './alder-relief.mjs';
import {alderCutbank} from './alder-cutbank.mjs';
import {alderClassicRelief} from './alder-classic-regrowth.mjs';
import {alpineScree,alpineSouthernRidges,landformCurvature,mesaErosion,tianshanCouloirs,tianshanSkyline} from './landform-surface.mjs';
import {courses,bayinRiverFrame} from '../track/routes.mjs';
import {forestHabitat,forestStemAllowed,forestStemIndex,growWoodlandPatches} from './forest-habitat.mjs';
import {captureRockFootings,placeMesaUnderstory,saguaroGeometry,vergeStoneGeometry} from './arid-verge.mjs';
import {mesaCactusMaterial} from './red-mesa-succulents.mjs';
import {buildMeridianParcel,meridianBuildingMaterials,meridianGableGeometry} from './port-buildings.mjs';
import {meridianWorksAt,meridianWorksFallback} from './port-industrial/works-sites.mjs';
import {alpineBuildingMaterials,buildAlpineLodge} from './alpine-buildings.mjs';
import {buildAlpineGallery} from './alpine-gallery.mjs';
import {buildMesaServiceShed} from './desert-landmarks.mjs';
import {buildMesaDistribution,buildMesaWaterTower} from './red-mesa-utilities.mjs';
import {createFoliage} from '../../src/world/foliage.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
const tau=2*Math.PI, clamp=(n,l=0,h=1)=>Math.max(l,Math.min(h,n)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
function noise(x,z){
 const hash=(a,b)=>{let h=Math.imul(a|0,374761393)+Math.imul(b|0,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;};
 const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v);
}
const fb=(x,z)=>noise(x,z)*.58+noise(x*2.07+11,z*2.07-13)*.29+noise(x*4.18-4,z*4.18+8)*.13;
const harunaDay={day:true,horizon:0xb4c9d8,zenith:0x5483b2,sun:0xffecd5,bounce:0x6d7061,skylight:0xc1d4ed,
 dir:[-.31,.68,-.66],fog:.00082,light:3.73,fill:.68};
const climate={
 alpine:{horizon:0xb7cbd9,zenith:0x476b91,sun:0xffefd8,bounce:0x7c8880,dir:[-.48,.53,.60],fog:.00043,light:2.68,fill:.85},
 desert:{horizon:0xd6cebf,zenith:0x64859f,sun:0xffe1b1,bounce:0xa77a54,dir:[.803,.386,.45],fog:.00044,light:4.66,fill:.46},
 city:{horizon:0xa5b9c1,zenith:0x628597,sun:0xffeed9,bounce:0x736e63,skylight:0xc6d7df,dir:[-.546,.496,-.674],fog:.00115,light:2.03,fill:.87},
 bayin:{horizon:0xa6bbc1,zenith:0x3c7098,sun:0xffebcb,bounce:0x767969,skylight:0xc2d8ed,dir:[-.69,.53,-.27],fog:.00060,light:2.74,fill:.63},
 akina:{horizon:0x304a65,zenith:0x111f38,sun:0xa3c9e7,bounce:0x525c66,skylight:0x9cb8d5,dir:[-.58,.52,-.61],fog:.00113,light:.46,fill:1.08},
 forest:{horizon:0xc4d3df,zenith:0x4f80ad,sun:0xffe4be,bounce:0x807564,dir:[.58,.53,.69],fog:.00078,light:3.08,fill:.61}
};
export function skyDome(T,group,cl,id){
 const sun=new T.Vector3(...cl.dir).normalize();
 const mat=new T.ShaderMaterial({side:T.BackSide,fog:false,depthWrite:false,depthTest:false,blending:T.NoBlending,defines:id==='city'?{MERIDIAN_MARINE:1}:{},uniforms:{night:{value:id==='akina'&&!cl.day?1:0},low:{value:new T.Color(cl.horizon)},high:{value:new T.Color(cl.zenith)},sdir:{value:sun},sunCol:{value:new T.Color(cl.sun)}},
 vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
 fragmentShader:`varying vec3 d;uniform vec3 low,high,sdir,sunCol;uniform float night;
 #if defined(HAS_LINEAR_SKY) || defined(HAS_SKY_PLATE)
 uniform sampler2D plate;
 #endif
 #ifdef HAS_LINEAR_SKY
 uniform vec3 plateSolar;
 ${skyGradation}
 #endif
 float hsh(vec2 p){return fract(sin(dot(p,vec2(17.127,71.381)))*4375.368);}
 float n(vec2 q){vec2 p=floor(q),t=fract(q);t=t*t*(3.-2.*t);return mix(mix(hsh(p),hsh(p+vec2(1,0)),t.x),mix(hsh(p+vec2(0,1)),hsh(p+1.),t.x),t.y);}
 void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 color;
 #ifdef HAS_LINEAR_SKY
 // The horizon and zenith stay fixed while the captured sun is aligned to
 // the directional key. Keep the bottom few degrees continuous with fog.
 float altitude=asin(clamp(v.y,0.,1.))*.6366197724;
 float elevation=altitude<plateSolar.z?altitude*plateSolar.y/plateSolar.z:
   mix(plateSolar.y,1.,(altitude-plateSolar.z)/(1.-plateSolar.z));
 float azimuth=atan(v.z,v.x)*.159154943+.5+plateSolar.x;
 vec3 encoded=skyCode(plate,vec2(azimuth,elevation));
 vec3 radiance=(exp2(encoded*7.6)-1.)*.2;
 #ifdef MESA_STORM
 // At low elevations the same rain column is in front of the cloud base
 // and the distant cliffs. Keep its radiance on both sides of the skyline.
 float scud=n(v.xz*6.1+v.y*3.4)*.075+n(v.zx*20.+v.y*8.)*.027;
 float path=smoothstep(.035,.41+scud,h);
 vec3 overcast=radiance*vec3(.97,1.,1.01)+low*(1.-path)*.44;
 color=mix(low*(.91+scud),overcast,path);
 #else
 color=mix(low,radiance,smoothstep(.006,.122,h));
 #endif
 #else
 color=mix(low,high,pow(h,.62));float face=max(0.,dot(v,sdir));vec2 k=v.xz/(h+.19)*3.1;
 float wisps=.52*n(k)+.26*n(k*2.+17.)+.14*n(k*4.3-7.)+.08*n(k*9.);float ci=smoothstep(.51,.77,wisps)*smoothstep(.01,.15,h);
 color=mix(color,mix(vec3(.72,.73,.76),sunCol,.40*pow(face,5.)),ci*mix(.60,.065,night));
 color+=sunCol*mix(1.,.40,night)*(.17*pow(face,10.)+.62*pow(face,225.)+2.4*smoothstep(.99968,.99991,face));
 if(night>.5){vec2 skyUV=vec2(atan(v.z,v.x)*.159154943+.5,asin(clamp(v.y,-1.,1.))*.3183099+.5)*vec2(770.,385.);vec2 cell=floor(skyUV),dotUV=fract(skyUV)-vec2(.17+.67*hsh(cell+3.),.19+.63*hsh(cell-13.));float R=dot(dotUV,dotUV);float pin=(1.-smoothstep(.0005,.017,R))*step(.984,hsh(cell))*smoothstep(.07,.28,h);color+=vec3(.29,.38,.54)*pin;}
 #ifdef HAS_SKY_PLATE
 // The marine plate contains a photographed skyline, so the procedural
 // atmosphere owns the lower view and its haze. Texture y=1 is up.
 float phi=atan(v.z,v.x)*.159154943+.5;float altitude=asin(clamp(v.y,0.,1.))*.63661977;
 vec3 captured=texture2D(plate,vec2(phi,clamp(altitude,.001,.999))).rgb;
 float az=phi,da=(az-.205)/.118,db=min(az,1.-az)/.116,west1=exp(-da*da),west2=exp(-db*db);
 float minAlt=.405+.27*west1+.20*west2;
 float photoWeight=.95*smoothstep(minAlt,minAlt+.095,altitude);
 // Plate is already exposure-mapped. Undo its packing curve in scene-linear
 // space before the application's single global ACES transform.
 vec3 y=min(captured,vec3(.96)),b=.03-.59*y;
 vec3 radiance=(sqrt(max(vec3(0.),b*b+.56*y*(2.51-2.43*y)))-b)/(2.*(2.51-2.43*y));
 color=mix(color,radiance*.74,photoWeight);
 #endif
 #endif
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const sky=new T.Mesh(new T.BoxGeometry(2,2,2),mat);sky.name='Atmosphere / layered cirrus and directional sun';sky.frustumCulled=false;sky.renderOrder=-10000;group.add(sky);return sky;
}
const alpinePeaks=[[-780,1090,506,617],[-445,650,329,401],[-195,1280,590,640],[245,956,441,473],[880,840,510,560],[925,382,367,398],[760,-311,345,442],[693,-836,389,542],[16,-1125,526,621],[-568,-807,417,450],[-905,-385,370,538],[-679,139,304,392],[-36,59,102,162]];
const dryPeaks=[[-690,553,56,164],[660,780,76,238],[510,275,71,106],[484,136,55,83],[-610,-78,40,157],[365,-544,69,128],[-300,-869,62,195],[98,1,46,81],[-460,312,47,89],[805,-120,52,280]];
// Readable Tianshan foothill silhouettes from the driver's seat. Peaks stay well
// outside the racing envelope; unlike round radial noise they have distinct saddles.
const steppeRidges=[[-880,480,263,390,.67],[ -770,155,201,290,.84],[-880,-324,303,440,.91],[-320,-897,369,520,.64],[70,-940,451,600,.84],[428,-795,344,470,.75],[808,-472,351,470,.68],[916,11,386,490,.70],[741,364,254,340,.72],[570,815,399,500,.78],[-10,962,523,620,.84],[-400,898,336,473,.73],[-654,774,247,350,.80]];
const waterZ=x=>12+.22*x+36*Math.sin(x*.0091);
function baseRelief(x,z,id){
 const f=fb(x*.006,z*.006),r=fb(x*.014+27,z*.014-11),d=Math.hypot(x,z);
 if(id==='alpine'||id==='desert'){
  // Measured valleys, continuous ridgelines and genuine saddles, not radial peaks or level cake layers.
  // Merge nearer original roads independently below. Detail amplitude small compared with genuine terrain.
  const source=pass96Sample(id,x,z);
  const H=id==='alpine'?alpineSouthernRidges(x,z,source,pass96Sample):source;
  return H+(id==='alpine'?3.8:1.2)*(r-.50)+(id==='alpine'?1.7:.9)*(f-.50);
 }
 if(id==='city')return x< -270?-4:1.7+f*.60;
 if(id==='bayin'){
  // Open wetland to the north-west; steep escarpments east of the river.
  const high=smooth(70,350,x),ridge=smooth(340,1030,d)*(104+233*fb(x*.0028,z*.0028));const scarp=smooth(12,53,x*.26+z*.07+9*fb(x*.032,z*.032)-32);
  let crest=0;for(const [px,pz,H,span,skew] of steppeRidges){const dx=x-px,dz=z-pz,u=Math.max(0,1-Math.hypot(dx*skew,dz*(1.45-skew)+.18*dx)/span);if(u)crest=Math.max(crest,H*u**1.18);}
  // The first generation surrounded a 2.8 km road with giant round 28°-high
  // green walls. Keep broad middle-distance pasture open, then give the distant
  // catchments rocky spurs, erosion grooves and jagged, spaced notches. This is
  // real geometry (no mountain image glued into the dome); route datum is unchanged.
  const seam=fb(x*.0053+21,z*.0065-13),fins=1-Math.abs(2*fb(x*.0101+1.6*seam,z*.0162-3.1*seam)-1);
  const aspect=(fb(x*.0029-19,z*.0038+11)-.5)*2,knives=(1-Math.abs(2*noise(x*.015+1.4*aspect,z*.021+2.1*seam)-1))**2;
  const notches=(Math.abs(2*fb(x*.0041+2.1*seam-5,z*.0073-1.7*seam+7)-1)**1.38)*.21;
  const peaks=crest*(.40+.16*seam+.16*fins-notches)+smooth(48,187,crest)*(18*(knives-.40)+16*(fins-.47));
  return 14+f*(9+17*high)+high*scarp*(22+33*r)+smooth(480,825,d)*(ridge*.23+peaks);
 }
 if(id==='akina'){
  const base=14+Math.max(0,Math.min((z+228)*.213,121)),slope=Math.max(0,(d-390)*.25);
  return base+f*16+slope*(.65+.70*r)+smooth(245,620,-x)*(58+87*fb(x*.006,z*.006));
 }
 const hill=22*f+5*r+smooth(325,1000,d)*(87+128*fb(x*.003+9,z*.003));
 return 4+hill-(16+8*f)*(1-smooth(5,34,Math.abs(z-waterZ(x))))+(id==='forest'?alderHillsideRelief(x,z):0);
}
function waterY(x,z,id){return id==='forest'?13+3*Math.sin(x*.005):-.55;}
export function saddle98(x,z,d){
 // Camera-right shoulder of eastbound scenic bend. The wash crosses the land
 // diagonally and rejoins its original survey within 97m of the road.
 const center=436+.46*(x+117),v=(x+114)/72,w=(z-center)/23;
 return 10.4*Math.exp(-1.20*v*v-1.28*w*w)*smooth(17,44,d)*(1-smooth(75,97,d));
}
function makeGround(T,group,track,datum,id,mat,low){
 const grand=track.layout==='grand';
 const southCut=grand&&id==='forest'?alderCutbank(mat):null;
 const river=id==='bayin'?bayinRiverFrame(track):null;
 let alpineSurvey=null,alpineCutRelief=null,alpineHeadwall=null,alpineSculpt=null;
 const alpineWeight=(x,z,d)=>smooth(54,117,d)*
  (1-smooth(1580,1816,Math.max(Math.abs(x),Math.abs(z))));
 const primary=datum.near;
 const sampleHeight=(x,z,h=primary(x,z))=>{
  let raw=baseRelief(x,z,id);
  if(grand&&id==='forest'){
   const distance=Math.abs(z-waterZ(x));
   const extent=smooth(295,493,Math.hypot(x,z));
   const baseline=12+smooth(160,881,Math.hypot(x,z))*(41+44*fb(x*.0042,z*.0041));
   const source=track.divideElevation?.(x,z)??baseline;
   const grade=source+alderHillsideRelief(x,z)+4.3*(fb(x*.032,z*.026)-.5);
   // Keep the authored town intact while replacing the previously circular
   // outer hills. The erosion channel then meets the actual stream bed.
   raw=mix(raw,grade,extent);
   const creek=waterY(x,z,id)-1.7+.014*distance*distance;
   raw=mix(raw,Math.min(creek,raw),extent*(1-smooth(4.1,53,distance)));
  }
  if(grand&&id==='bayin'){
   // The east and north arms run through what used to be background.
   // Don't drag the old atlas of distant peaks into a 40 m roadside cut.
   const valley=smooth(240,491,Math.max(z,x*.83))*(1-smooth(86,365,-z));
   const rise=smooth(330,750,-z);
   const basin=24.4+2.7*(fb(.008*x,.008*z)-.39)+
    10*smooth(406,843,z)*(1-smooth(283,858,x))+3.6*smooth(490,813,-x);
   const floor=basin+rise*(26+38*fb(x*.005,z*.005));
   const original=mix(raw,floor,Math.max(valley,smooth(364,576,Math.max(Math.abs(x),Math.abs(z)))));
   if(h.d<92){
    const maxStep=(.21+.18*rise+.19*fb(x*.011,z*.012))*(h.d-track.width);
    raw=clamp(original,h.y-Math.max(.7,maxStep),h.y+Math.max(.7,maxStep));
   }else raw=original;
  }
  if(alpineSurvey){
   const weight=alpineWeight(x,z,h.d);
   if(weight>0){
    const peak=alpineSurvey(x,z);
    const surveyed=alpineSouthernRidges(x,z,peak,(_id,px,pz)=>alpineSurvey(px,pz));
    const south=-z;
    const distance=Math.max(h.d,Math.hypot(Math.max(0,Math.abs(x)-370),Math.max(0,Math.abs(z)-395)));
    const spur=alpineHeadwall(alpineSurvey,x,z,surveyed,distance);
    const southFront=south>820&&south<1320?alpineHeadwall(alpineSurvey,.78*x+743,z+435,surveyed,distance):0;
    const southRear=south>1210&&south<1700?alpineHeadwall(alpineSurvey,.71*x-418,z+554,surveyed,distance):0;
    const rise=smooth(-183,-23,x)*(1-smooth(470,689,x))*(1-smooth(5,55,peak));
    const front=smooth(820,920,south)*(1-smooth(1140,1320,south));
    const rear=smooth(1210,1490,south)*(1-smooth(1630,1700,south));
    raw=mix(raw,surveyed+spur+.82*rise*(front*southFront+rear*southRear),weight);
   }
  }
  const shoulder=h.y-(id==='akina'?1.75:id==='bayin'?1.0:.56)-.045*clamp(h.d-track.width,0,10);
  // Near the road there is overlap under both verge meshes, never above the
  // crown; hills and waterfront are blended smoothly outside their foundations.
  let height=mix(shoulder,raw,smooth(track.width+8,id==='city'?27:id==='akina'?35:65,h.d));
  if(id==='alpine'||id==='desert'){
   // Do not let a high terrain sample turn the interpolation at the road edge into a cliff.
   // Conservatively grade the apron; open up a saddle on the identified sight line while retaining
   // the surveyed ridges/spurs beyond. Neither road crown nor kerbs/rails are changed.
   const da=Math.max(0,h.d-(track.width+7.2)),known=h.d<111;
   if(known){const limit=shoulder+(id==='alpine'?(.29+.0028*da):(.32+.0032*da))*da;
    if(height>limit){const k=smooth(47,111,h.d);height=mix(Math.min(height,limit),height,k);}
    if(id==='desert'&&x> -265&&x<40&&z>343&&z<539)height-=saddle98(x,z,h.d);}
  }
  if(river){const q=river.at(x,z),dd=Math.abs(q.d),blend=(1-smooth(q.width+1,q.width+21,dd))*(1-smooth(620,710,Math.abs(q.u)));
   if(blend>0){const basin=q.wy-2.65+Math.min(6.45,2.43*(dd/q.width)**1.84);height=mix(height,basin,blend);if(h.d<track.width+15)height=Math.min(height,shoulder);}}
  if(id==='akina')height=harunaWeatheredCut(x,z,h.d,track.width,shoulder,raw,height);
  if(id==='desert')height+=mesaErosion(x,z,height,h.d);
  if(id==='alpine'){
   height+=alpineScree(x,z,height,h.d);
   if(alpineCutRelief)height+=alpineCutRelief(alpineSurvey,x,z,height,h.d);
   if(alpineSculpt&&h.d>18)height+=alpineSculpt(x,z)*smooth(18,29,h.d);
  }
  if(grand&&id==='forest'){
   // Expose the actual creek under the eastern span. Narrow flood benches
   // rise into the cut. Keep the mill crossing and western creek untouched.
   const apron=smooth(557,623,x)*(1-smooth(748,850,x));
   const distance=Math.abs(z-waterZ(x));
   const gorge=apron*(1-smooth(8,42,distance));
   const bed=waterY(x,z,id)-3.35+.22*distance+.028*distance*distance;
   height=mix(height,Math.min(height,bed),gorge);
  }
  if(!grand&&id==='forest')height+=alderClassicRelief(x,z,h.d);
  if(grand&&id==='city')height=estuaryHeight(x,z,h.d,height);
  return height;
 };
 const surveyed=id==='bayin'||id==='akina';const pass=id==='alpine'||id==='desert';const ring=pass?Array.from({length:36},(_,i)=>Math.round(540+(i+1)*19+(i+1)**2*.46)):surveyed?Array.from({length:64},(_,i)=>Math.round(540 + (i+1)*17.8 + (i+1)**2*.088)):[575,625,690,775,890,1030,1210,1480,1800];const axis=ring.slice().reverse().map(n=>-n);
 // Match the authoring lattice in both Bayanbulak layouts. Using quickArt
 // to pick the pitch on desktop moved the tops of narrow drainage ribs
 // between the baked normals and the actual road-side triangle vertices.
 const innerPitch=id==='bayin'&&!low?(grand?9:3):id==='alpine'&&!low?9:track.quickArt?12:9;
 for(let q=-540;q<=540;q+=innerPitch)axis.push(q);
 // Refine the surveyed face above the north switchback instead of adding a duplicate overlaid mesh.
 // The extra strips are sparse, and share all buffers across coarse regional tiles.
 if(id==='alpine'){const inner=axis.filter(q=>q>=-540&&q<=540);for(let i=1;i<inner.length;i++)if((inner[i]>-380&&inner[i]<-84)||(inner[i]>260&&inner[i]<487))axis.push((inner[i]+inner[i-1])/2);axis.sort((a,b)=>a-b);}
 if(id==='akina'){
  const cuts=axis.slice();
  for(let i=1;i<cuts.length;i++){
   const q=(cuts[i-1]+cuts[i])*.5;
   if(q>=184&&q<=432||!low&&q>=-362&&q<=178)axis.push(q);
  }
  axis.sort((a,b)=>a-b);
 }
 axis.push(...ring);
 if(id==='alpine'){
  // The far side of the east and south valleys extends beyond the local
  // 1.82 km survey. Keep every inner cell (and the rail profile) intact.
  const steps=low?14:24;
  for(let i=1;i<=steps;i++){
   const edge=1820+Math.round(840*i/steps);
   axis.unshift(-edge);
   axis.push(edge);
  }
 }
 if(id==='akina'&&!low){
  // Resolve smaller surveyed gullies and ridge shoulders outside the road lattice.
  for(const [i,a] of axis.slice(0,-1).entries()){
   const b=axis[i+1],mid=(a+b)*.5;
   if(Math.abs(mid)>540&&Math.abs(mid)<985)axis.push(mid);
  }
  axis.sort((a,b)=>a-b);
 }
 // The classic interpolator owns a fixed set of axis keys. Sample long
 // alignments directly on the final grid including the outer road cuts.
 const formation=id==='desert'&&!grand&&!low&&track.quickArt?refineFormation(axis,sampleHeight,datum):null;
 if(id==='desert'&&!low&&!track.quickArt){
  const edges=axis.slice();
  for(let i=1;i<edges.length;i++){
   const mid=(edges[i-1]+edges[i])*.5;
   if(Math.abs(mid)<690)axis.push(mid);
  }
  axis.sort((a,b)=>a-b);
 }
 if(id==='alpine'&&!low){
  const outer=axis.slice();
  for(let i=1;i<outer.length;i++){
   const a=outer[i-1],b=outer[i],middle=(a+b)*.5;
   if(Math.abs(middle)>542&&Math.abs(middle)<1160)axis.push(middle);
   if(middle< -690&&middle> -1470&&b-a>31)axis.push(mix(a,b,.25),mix(a,b,.75));
  }
  axis.sort((a,b)=>a-b);
 }
 if(id==='bayin'){
  // Resolve the outer valley walls around the opening straight and the high
  // return, with the existing road/river lattice retained inside ±540 m.
  const edges=axis.slice();
  for(let i=1;i<edges.length;i++){
   const a=edges[i-1],b=edges[i],mid=.5*(a+b);
   // Keep the outer east-basin ridges from collapsing to a 30 m chord
   // across each 12–25 m tributary. Reuse the same shared terrain tiles.
   if(grand&&!low&&mid< -1230&&mid> -1580)axis.push(mid,mix(a,b,.25),mix(a,b,.75));
   const lower=low?-1040:-1230,upper=low?890:1180;
   if((mid< -541&&mid>lower)||(mid>541&&mid<upper)){
    axis.push(mid);
    // The exposed Tian Shan faces run across these map coordinates; pick up
    // the measured incisions with 6–8 m samples on high detail.
    if(!low&&Math.abs(mid)>693&&Math.abs(mid)<1035){
     axis.push(.5*(a+mid),.5*(mid+b));
    }
   }
  }
  axis.sort((a,b)=>a-b);
 }
 if(id==='forest'){
  // A single 270 m chord used to replace entire conifer ridges. Preserve
  // the old shoulder nodes and subdivide only the exposed outer terrain.
  const edges=axis.slice();
  for(let i=1;i<edges.length;i++){
   const a=edges[i-1],b=edges[i],mid=Math.abs((a+b)*.5);
   if(mid<(grand?1130:540))continue;
   const n=Math.ceil((b-a)/(low?34:18));
   for(let j=1;j<n;j++)axis.push(mix(a,b,j/n));
  }
  axis.sort((a,b)=>a-b);
 }
 // Outer legs need the same road/terrain contact as the central grid.
 // Subdivide actual survey intervals so surrounding ridges stay stitched.
 if(grand){
  const edges=axis.slice(),pitch=id==='city'?10:low?8:id==='desert'?4:6.5;
  for(let i=1;i<edges.length;i++){
   const a=edges[i-1],b=edges[i];
   // South pass gullies straddle the outer grid. Subdivide measured spans
   // once, after the ridge stations, so adjacent tiles share their lip.
   const southPass=id==='bayin'&&!low&&a< -808&&b> -1110;
   // In the forest's outer watershed, 270–320 m chords crossed a
   // whole headwater draw. Keep every existing inner vertex and split
   // only the two outermost intervals on each side of the divide.
   const outerForest=id==='forest'&&(a>=1210||b<=-1210);
   if(!outerForest&&(a>1080||b< -1080&&!southPass))continue;
   const count=Math.ceil((b-a)/(outerForest?(low?80:45):southPass?3.25:pitch));
   for(let n=1;n<count;n++)axis.push(mix(a,b,n/count));
  }
  axis.sort((a,b)=>a-b);
 }
 const cuts=track.routeChoices?forkEarthworks(T,track,datum,axis,low):null;
 const count=axis.length,pos=[],col=[],uv=[],idx=[],lo=new T.Color(),hi=new T.Color(),clr=new T.Color(),sand=[new T.Color(0xc89160),new T.Color(0xba744b),new T.Color(0xd89e6c)],s0=new T.Color(0x667079),s1=new T.Color(0x89907e),snow=new T.Color(0xf2f6f5);
 const surveyedField=surveyed?new Float32Array(count*count*2):null;const repairTiles=[];const baked=new Float32Array(count*count),clearance=new Float32Array(count*count);
 const beforeSouthCut=southCut?new Float32Array(baked.length):null;
 const alpineField=id==='alpine'?new Float32Array(count*count):null;
 const curvature=pass||id==='bayin'?new Float32Array(baked.length):null;
 for(let j=0;j<count;j++)for(let i=0;i<count;i++){
  const x=axis[i],z=axis[j],k=i+j*count,hit=surveyed&&!grand&&Math.max(Math.abs(x),Math.abs(z))>700?{d:Math.max(Math.abs(x),Math.abs(z))-430,y:40}:primary(x,z);
  const y=formation?formation(x,z):sampleHeight(x,z,hit);
  baked[k]=y;clearance[k]=hit.d;
  if(southCut){beforeSouthCut[k]=y;baked[k]+=southCut(x,z,hit.d);}
 }
 if(curvature)landformCurvature(axis,baked,curvature);
 for(let j=0;j<count;j++)for(let i=0;i<count;i++){
  const x=axis[i],z=axis[j],y=baked[i+j*count],n=fb(x*.025,z*.025),m=fb(x*.002+17,z*.002-3);
  pos.push(x,y,z);uv.push(x*.112,z*.112);
  if(id==='alpine'){const iw=Math.max(i-1,0),ie=Math.min(i+1,count-1),jn=Math.max(j-1,0),js=Math.min(j+1,count-1);
  const steep=Math.hypot((baked[ie+j*count]-baked[iw+j*count])/(axis[ie]-axis[iw]),(baked[i+js*count]-baked[i+jn*count])/(axis[js]-axis[jn]));
   clr.copy(s1).lerp(s0,clamp(steep*.92)).multiplyScalar(.81+.30*n);
   const aspect=(baked[i+js*count]-baked[i+jn*count])/(axis[js]-axis[jn]),winter=y+15*aspect+12*m,patch=smooth(.44,.75,.60*n+.40*m);
   const bank=smooth(.17,.76,steep);clr.setHex(0x72805e).lerp(s1,.28+.32*n).lerp(s0,bank*.87).multiplyScalar(.85+.31*n);
   const snowLine=smooth(88+29*n+53*clamp(steep),145+33*n+61*clamp(steep),winter);clr.lerp(snow,clamp(snowLine+.21*smooth(46,76,winter)*(1-smooth(.43,1.08,steep))*patch));
  }else if(id==='desert'){clr.copy(sand[0]).lerp(sand[1],smooth(13,30,y)).lerp(sand[2],.56*(.5+.5*Math.sin(y*.89+m*3.7))*smooth(18,36,y)).multiplyScalar(.73+.46*n);}
  else if(id==='bayin'){
   // Greener spring-growth meadow follows real water drainage. Highly visible dunes
   // are wrong for this pasture: colour ripples straddle individual topographic folds.
   const rv=river.at(x,z),wet=(1-smooth(rv.width+12,rv.width+68,Math.abs(rv.d)))*(1-smooth(535,720,Math.abs(rv.u))),gorge=smooth(71,237,x)*(1-smooth(144,281,z)),mow=smooth(.23,.76,n+.12*Math.sin(.013*x-.022*z+6*m));
   lo.setHex(0x2c493d);hi.setHex(0x687246);clr.copy(lo).lerp(hi,mow).lerp(s1.setHex(0x3c6451),.77*wet).lerp(s0.setHex(0x776e60),(.23+.59*smooth(.29,.72,n))*gorge);
   clr.lerp(s1.setHex(0x777d7b),.78*smooth(83,191,y-24*m)).lerp(snow,smooth(159,259,y-34*m)*.83).multiplyScalar(.86+.23*n);
  }
  else if(id==='akina'){lo.setHex(0x344c45);hi.setHex(0x596557);clr.copy(lo).lerp(hi,.23+.54*m).multiplyScalar(.76+.39*n);}
  else if(id==='city'){clr.setHex(0x8e9393);if(grand)clr.lerp(lo.setHex(0x666947),estuaryMeadow(x,z,clearance[i+j*count])*.95);clr.multiplyScalar(.65+.28*n);}
  else{lo.setHex(0x3c5030);hi.setHex(0x827b45);clr.copy(lo).lerp(hi,.14+.58*m).multiplyScalar(.68+.35*n);}
  if(id!=='city')clr.multiplyScalar(.94+.065*smooth(10,28,clearance[i+j*count]));col.push(clr.r,clr.g,clr.b);
  if(i+1<count&&j+1<count){const a=j*count+i;idx.push(a,a+count,a+1,a+1,a+count,a+count+1);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(surveyed)geo.setAttribute('survey95',new T.BufferAttribute(surveyedField,2));if(curvature)geo.setAttribute('landformCurvature',new T.BufferAttribute(curvature,1));geo.setIndex(idx);geo.computeVertexNormals();
 if(alpineField)geo.setAttribute('alpineSurveyWeight',new T.BufferAttribute(alpineField,1));
 // Shared vertices, per-sector integer indices and tight bounds: a rear-facing camera no longer
 // submits the entire height field. Each tile references the same terrain samples.
 const label=({bayin:'Tianshan uplands / gravel fans and golden steppe',akina:'Volcanic cedar ridge / terraced uplands',city:'Harbour apron and dredged basin',forest:'Creek valley and wooded ridgelines',alpine:'Snowline / exposed ridges and scree',desert:'Sedimentary benches / varnished caprock'})[id];
 const chunk=formation||grand?56:pass?36:surveyed?32:26;for(let j=0;j<count-1;j+=chunk)for(let i=0;i<count-1;i+=chunk){const endI=Math.min(i+chunk,count-1),endJ=Math.min(j+chunk,count-1),si=[],tile=new T.BufferGeometry();let low=Infinity,high=-Infinity;
  for(let z=j;z<=endJ;z++)for(let x=i;x<=endI;x++){const ix=x+z*count,v=baked[ix];low=Math.min(low,v);high=Math.max(high,v);if(x<endI&&z<endJ&&!cuts?.has(ix))si.push(ix,ix+count,ix+1,ix+1,ix+count,ix+count+1);}
  if(!si.length)continue;
  for(const k of Object.keys(geo.attributes))tile.setAttribute(k,geo.attributes[k]);tile.setIndex(si);tile.boundingBox=new T.Box3(new T.Vector3(axis[i],low,axis[j]),new T.Vector3(axis[endI],high,axis[endJ]));tile.boundingSphere=tile.boundingBox.getBoundingSphere(new T.Sphere());
  const o=new T.Mesh(tile,mat);o.name=label;o.receiveShadow=true;group.add(o);if(surveyed||alpineField||id==='desert'||id==='forest')repairTiles.push([tile,i,j,endI,endJ]);}

 // Root objects on the *drawn* triangular grid, not its continuous noise source.
 // In particular, outside a cut bank the two heights can differ by an entire tree
 // trunk. A binary search + one affine interpolation replaces expensive re-surveys.
 function cell(x){let a=0,b=count-1;while(b-a>1){const m=(a+b)>>1;if(axis[m]<=x)a=m;else b=m;}return a;}
 const sampleTriangles=(x,z,data)=>{const i=cell(x),j=cell(z),u=clamp((x-axis[i])/(axis[i+1]-axis[i]),0,1),v=clamp((z-axis[j])/(axis[j+1]-axis[j]),0,1),k=j*count+i;
  const a=data[k],b=data[k+1],c=data[k+count],d=data[k+count+1];return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);};
 if(cuts){cuts.update(geo);cuts.mount(group,mat,label);}
 const sampledTriangles=cuts?(x,z)=>cuts.sample(x,z,cell(x),cell(z))??sampleTriangles(x,z,baked):
  (x,z)=>sampleTriangles(x,z,baked);
 const colours=geo.attributes.color.array;
 function groundVertexAt(x,z,out={}){
  const i=cell(x),j=cell(z);
  if(cuts?.sample(x,z,i,j,out))return out;
  const u=clamp((x-axis[i])/(axis[i+1]-axis[i])),v=clamp((z-axis[j])/(axis[j+1]-axis[j])),k=j*count+i,low=u+v<=1;let a,b,c,p,q,r;if(low){a=k;b=k+1;c=k+count;p=1-u-v;q=u;r=v;}else{a=k+count+1;b=k+count;c=k+1;p=u+v-1;q=1-u;r=1-v;}out.y=baked[a]*p+baked[b]*q+baked[c]*r;out.hab=0;a*=3;b*=3;c*=3;out.r=colours[a]*p+colours[b]*q+colours[c]*r;out.g=colours[a+1]*p+colours[b+1]*q+colours[c+1]*r;out.b=colours[a+2]*p+colours[b+2]*q+colours[c+2]*r;return out;}
 const out=id==='akina'||id==='bayin'||id==='desert'?sampledTriangles:
  cuts?(x,z)=>cuts.sample(x,z,cell(x),cell(z))??sampleHeight(x,z):sampleHeight;out.rendered=sampledTriangles;out.vertexAt=groundVertexAt;
 if(beforeSouthCut)out.beforeSouthCut=(x,z)=>sampleTriangles(x,z,beforeSouthCut);
 if(id==='forest')out.setSkagitSurvey=(sample,grade)=>{
  const points=geo.attributes.position;
  for(let k=0;k<baked.length;k++){
   const i=k*3,x=points.array[i],z=points.array[i+2];
   const y=grade(sample,grand,x,z,baked[k],clearance[k]);
   if(beforeSouthCut)beforeSouthCut[k]+=y-baked[k];
   baked[k]=points.array[i+1]=y;
  }
  points.needsUpdate=true;geo.computeVertexNormals();
  for(const [tile,i,j,endI,endJ] of repairTiles){
   let min=Infinity,max=-Infinity;
   for(let z=j;z<=endJ;z++)for(let x=i;x<=endI;x++){
    const y=baked[x+z*count];min=Math.min(min,y);max=Math.max(max,y);
   }
   tile.boundingBox.min.y=min;tile.boundingBox.max.y=max;
   tile.boundingBox.getBoundingSphere(tile.boundingSphere);
  }
 };
 if(id==='desert')out.setRedCanyon=(profile,adapt,erode,basin)=>{
  const points=geo.attributes.position,read={},hit={d:0};
  const minSetback=basin?.shoulder??29;
  let vertices=0;
  for(let k=0;k<baked.length;k++){
   hit.d=clearance[k];
   if(hit.d<=minSetback)continue;
   const i=k*3,x=points.array[i],z=points.array[i+2];
   const surveyed=hit.d>29?adapt(x,z,hit,baked[k],profile(x,z,read)):baked[k];
   const y=basin?.sculpt(x,z,surveyed,hit.d)??surveyed;
   if(y===baked[k])continue;
   baked[k]=points.array[i+1]=y;
   vertices++;
  }
  if(erode){
   const runoff=erode(axis,baked,clearance);
   basin?.tint(axis,clearance,runoff);
   const channels=new T.Uint8BufferAttribute(runoff,2,true);
   for(let k=0;k<baked.length;k++)points.array[k*3+1]=baked[k];
   for(const [tile] of repairTiles)tile.setAttribute('arroyos',channels);
   sampledTriangles.runoff=(x,z)=>{
    const k=cell(x)+count*cell(z);
    return Math.max(channels.getX(k),channels.getY(k));
   };
  }
  points.needsUpdate=true;
  landformCurvature(axis,baked,curvature);
  geo.attributes.landformCurvature.needsUpdate=true;
  geo.computeVertexNormals();
  for(const [tile,i,j,endI,endJ] of repairTiles){
   let min=Infinity,max=-Infinity;
   for(let z=j;z<=endJ;z++)for(let x=i;x<=endI;x++){
    const y=baked[x+z*count];min=Math.min(min,y);max=Math.max(max,y);
   }
   tile.boundingBox.min.y=min;tile.boundingBox.max.y=max;
   tile.boundingBox.getBoundingSphere(tile.boundingSphere);
  }
  group.userData.topographicalSurvey={type:'3DEP Red Canyon resampled terrain',vertices,grid:count,
   juniper:!!basin?.juniper,waterTower:!!basin?.waterTower};
  cuts?.update(geo,repairTiles[0]?.[0].attributes.arroyos);
  out.redCanyonReady=true;
 };
 if(alpineField)out.setAlpineSurvey=(sample,cutRelief,headwall,sculpt)=>{
  alpineSurvey=sample;
  alpineCutRelief=cutRelief;
  alpineHeadwall=headwall;
  alpineSculpt=sculpt;
  out.alpineSample=sample;
  const positions=geo.attributes.position;
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){
   const k=i+j*count,x=axis[i],z=axis[j],weight=alpineWeight(x,z,clearance[k]);
   alpineField[k]=smooth(22,86,clearance[k])*
    (1-smooth(1580,1816,Math.max(Math.abs(x),Math.abs(z))));
   if(weight>0||(clearance[k]>23&&clearance[k]<167)||(sculpt&&clearance[k]>18))baked[k]=positions.array[3*k+1]=sampleHeight(x,z);
  }
  positions.needsUpdate=true;
  geo.attributes.alpineSurveyWeight.needsUpdate=true;
  landformCurvature(axis,baked,curvature);
  geo.attributes.landformCurvature.needsUpdate=true;
  geo.computeVertexNormals();
  for(const [tile,i,j,I,J]of repairTiles){
   let minimum=Infinity,maximum=-Infinity;
   for(let row=j;row<=J;row++)for(let col=i;col<=I;col++){
    const y=baked[col+row*count];minimum=Math.min(minimum,y);maximum=Math.max(maximum,y);
   }
   tile.boundingBox.min.y=minimum;
   tile.boundingBox.max.y=maximum;
   tile.boundingBox.getBoundingSphere(tile.boundingSphere);
  }
  cuts?.update(geo);
  group.userData.alpineSurvey={source:'IGN LiDAR HD / Galibier',grid:count};
 };
 // All authored road verges and the near contact envelope remain exactly as built, including
 // their triangle heights. Beyond that envelope replace analytic hills with measured relief.
 // Use the selected file after first paint; refresh per-tile bounds and shared vertex normals once.
 if(surveyed)out.setSurvey=sample=>{const buf=geo.attributes.position.array,co=geo.attributes.color.array,inp={},adjacent={},c1=new T.Color(),c2=new T.Color(),col0=new T.Color(),splash=new T.Color();let M=0;
 const resettleRocks=captureRockFootings(T,group,sampledTriangles);
 const haruna=id==='akina'&&sample.haruna;
 const longBasin=id==='bayin'&&grand;
 const far0=longBasin?23:id==='bayin'?99:haruna?59:103;
 const far1=longBasin?87:id==='bayin'?221:haruna?154:200;
 // roadDatum's acceleration table returns a sentinel distance of 140 m outside
 // its 3-cell road neighbourhood. Resolve the true closest segment for these
 // middle-distance vertices; treating that sentinel as a real distance makes
 // a hard visible ring at the footprint boundary. Cheap 30 m broad phase.
 const P=datum.pts,L=P.length-1,B=6,realDistance=(x,z,d)=>{if(d<94)return d;if(Math.max(Math.abs(x),Math.abs(z))>680)return Math.max(far1+10,Math.hypot(x,z)-520);let k=0,best=Infinity;for(let a=0;a<L;a+=B){const e=(P[a].x-x)**2+(P[a].z-z)**2;if(e<best){best=e;k=a;}}if(best>(far1+36)**2)return Math.sqrt(best);best=Infinity;for(let a=-B-1;a<=B+1;a++){const q=(k+a+L)%L,A=P[q],E=P[q+1],dx=E.x-A.x,dz=E.z-A.z,v=clamp(((x-A.x)*dx+(z-A.z)*dz)/(dx*dx+dz*dz||1)),D=(A.x+dx*v-x)**2+(A.z+dz*v-z)**2;best=Math.min(D,best);}return Math.sqrt(best);};
 for(let j=0;j<count;j++)for(let i=0;i<count;i++){const k=i+j*count,ix=k*3,x=axis[i],z=axis[j],d=realDistance(x,z,clearance[k]),w=smooth(far0,far1,d);
  if(w<=0&&(!sample.alluvium||d<track.width+17)&&(!haruna||d<track.width+10.4))continue;
  sample(x,z,inp);const measured=sample.measuredDrainage;
  const skyline=id==='bayin'?tianshanSkyline(sample,x,z,inp.y,d,adjacent):inp.y;
  const Y=id==='bayin'?(measured?mix(skyline,inp.y,.36)+.28*tianshanCouloirs(x,z,inp.y):skyline+tianshanCouloirs(x,z,inp.y)):inp.y,r=inp.hollow;
  // Protect the low wet banks. The broad river corridor also crosses old
  // procedural peaks, which must still give way to the measured high ground.
  const localCorrection=id==='bayin'&&sample.alluvium?
    sample.alluvium(x,z,mix(baked[k],Y,w),d,adjacent).delta:0;
  let kMix=w;
  if(haruna){
   // Open the surveyed saddle behind the east return. The original analytic
   // hillside is much taller here than the measured ridges and would remain
   // a steep behind-road berm across the ordinary transition.
   const east=smooth(226,271,x)*(1-smooth(377,437,x))*
    smooth(407,444,z)*(1-smooth(506,565,z));
   const opening=east*smooth(30,68,d)*smooth(6,43,baked[k]-Y);
   kMix=Math.max(w,opening);
  }
  if(river){
   const R=river.at(x,z);
   const wetBank=(1-smooth(R.width+10,R.width+50,Math.abs(R.d)))*
     (1-smooth(620,710,Math.abs(R.u)))*(1-smooth(R.wy+6,R.wy+29,baked[k]));
   kMix*=1-wetBank;
  }
  const bn=fb(x*.013,z*.013);
  // Continue surveyed concave hollows into the softened road cut. The scan
  // supplies valley direction and spacing. Fade before the preserved toe.
  const incision=haruna?2.8*smooth(.48,.89,r)*smooth(59,91,d)*(1-smooth(135,185,d)):0;
  // A triangle touching the paved apron keeps all three original elevations.
  // The protect distance includes the largest neighbour span of this lattice.
  const nearCut=haruna&&d<116?
   sample.nearCut(x,z,d,track.width,datum.near(x,z).y,baked[k],r,
    2.25+Math.hypot(Math.max(axis[i]-axis[i-1],axis[i+1]-axis[i]),
                   Math.max(axis[j]-axis[j-1],axis[j+1]-axis[j]))) :0;
  // Both near-field corrections extend inside the DEM blend, including Bayin oxbows.
  if(kMix<.00001&&!nearCut&&!localCorrection)continue;
  const h=mix(baked[k],Y,kMix)+localCorrection-incision+nearCut;
  baked[k]=buf[ix+1]=h;surveyedField[k*2]=kMix;surveyedField[k*2+1]=r;M++;
  col0.setRGB(co[ix],co[ix+1],co[ix+2]);if(id==='bayin'){c1.setHex(0x657747);c2.setHex(0x838055);c1.lerp(c2,.27+.48*bn).lerp(splash.setHex(0x3e674c),.58*r*smooth(.27,.82,r));c1.lerp(splash.setHex(0x797a70),.78*smooth(95,233,Y)*(1-.30*r));}
  else {c1.setHex(0x445442);c2.setHex(0x647759);c1.lerp(c2,.34+.37*bn).lerp(splash.setHex(0x344638),r*.66);}
  col0.lerp(c1,kMix);co[ix]=col0.r;co[ix+1]=col0.g;co[ix+2]=col0.b;
 }
 if(id==='bayin')sample.fairSaddles?.(axis,baked,buf,clearance);
 if(curvature){landformCurvature(axis,baked,curvature);geo.attributes.landformCurvature.needsUpdate=true;}
 for(const attr of ['position','color','survey95'])geo.attributes[attr].needsUpdate=true;geo.computeVertexNormals();
 for(const [tile,i,j,I,J]of repairTiles){let lo=Infinity,hi=-Infinity;for(let b=j;b<=J;b++)for(let a=i;a<=I;a++){const h=baked[a+b*count];lo=Math.min(h,lo);hi=Math.max(h,hi);}tile.boundingBox.min.y=lo;tile.boundingBox.max.y=hi;tile.boundingBox.getBoundingSphere(tile.boundingSphere);}
 resettleRocks();
 group.userData.topographicalSurvey={type:'sampled terrain grid',vertices:M,zone:[far0,far1],source:id==='bayin'?'Bayanbulak/South Tian Shan SRTM':haruna?'Mount Haruna / Copernicus GLO-30':'Mount Haruna SRTM',grid:count};};
 return out;
}
function envMaterial(T,params){return new T.MeshStandardMaterial({roughness:.88,metalness:.02,...params});}
function structures(T,group,{sectorSize=195,wholeLimit=160}={}){
 const shapes={},batches=new Map(),obj=new T.Object3D(),col=new T.Color(),up=new T.Vector3(0,1,0),v=new T.Vector3(),q=new T.Quaternion();
 const shape=(key)=>key.isBufferGeometry?key:shapes[key]??=(key==='gable'?meridianGableGeometry(T):key==='round'?new T.CylinderGeometry(.5,.5,1,9):key==='slab'?new T.CylinderGeometry(.49,.53,1,14):key==='rock'?new T.DodecahedronGeometry(.5,0):new T.BoxGeometry(1,1,1));
 function inst(key,form,mat,x,y,z,sx,sy,sz,rot=0,color=0xffffff,pitch=0,roll=0,quat=null){
  let b=batches.get(key);if(!b){b={form,mat,items:[]};batches.set(key,b);}
  obj.position.set(x,y,z);if(quat)obj.quaternion.copy(quat);else obj.rotation.set(pitch,rot,roll,'YXZ');obj.scale.set(sx,sy,sz);obj.updateMatrix();
  col.set(color);const item=[obj.matrix.clone(),col.clone()];b.items.push(item);return item;
 }
 function bar(key,mat,a,b,w,c=0xffffff,depth=w,form='box'){
  v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const len=v.length();if(len<.01)return;
  q.setFromUnitVectors(up,v.multiplyScalar(1/len));
  return inst(key,form,mat,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w,len,depth,0,c,0,0,q);
 }
 function seal(){
  for(const [name,b] of batches){
   // Keep heavily repeated harbor windows & structures sector-culled. Small groups
   // share draw calls; no one-material/one-mesh per lamp post or beam.
   const cells=new Map();for(const v of b.items){const a=v[0].elements,k=b.items.length>wholeLimit?Math.floor(a[12]/sectorSize)+':'+Math.floor(a[14]/sectorSize):'all';if(!cells.has(k))cells.set(k,[]);cells.get(k).push(v);}
   for(const vs of cells.values()){const m=new T.InstancedMesh(shape(b.form),b.mat,vs.length);m.name=name;m.receiveShadow=true;m.castShadow=b.mat.type!=='MeshBasicMaterial'&&!b.mat.userData.subpixelShadow;vs.forEach(([m0,c,flex],i)=>{m.setMatrixAt(i,m0);m.setColorAt(i,c);flex?.mount(m,i);});m.computeBoundingSphere();group.add(m);}
  }
 }
 return {inst,bar,seal};
}
function profiledSteelFallback(T){
 const W=64,H=64,r=rng(163),buf=new Uint8Array(W*H*4);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const j=(x+W*y)*4,shade=(y%60<2?.69:1),value=(x%8<2?115:168)+(r()-.5)*5;
  buf[j]=value*shade;buf[j+1]=(value+9)*shade;buf[j+2]=(value+7)*shade;buf[j+3]=255;
 }
 const tex=new T.DataTexture(buf,W,H);tex.name='Steel cladding fallback';tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
export function regionalTerrain(T,scene,track,datum,{low=false,weather='clear',sunDirection=null}={}){
 const id=track.circuitId,meta=courses[id],climateAtStart=id==='akina'&&track.day?harunaDay:climate[id],cl=sunDirection?{...climateAtStart,dir:sunDirection}:climateAtStart,r=rng(meta.seed),rr=(l,h)=>mix(l,h,r()),group=new T.Group();group.name=meta.name+' / regional landscape';scene.add(group);
 const pick=a=>a[Math.min(a.length-1,(r()*a.length)|0)],sky=skyDome(T,group,cl,id);
 scene.background=new T.Color(cl.horizon);scene.fog=new T.FogExp2(cl.horizon,cl.fog);scene.environmentIntensity=id==='city'?.63:.77;
 const sun=new T.DirectionalLight(cl.sun,cl.light),dir=new T.Vector3(...cl.dir).normalize();sun.name=meta.name+' / directional key';sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.near=.1;sun.shadow.camera.far=290;
 Object.assign(sun.shadow.camera,{left:-40,right:40,bottom:-40,top:40});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.022;sun.shadow.bias=-.00024;
 const hemi=new T.HemisphereLight(cl.skylight??0xe2eafa,cl.bounce,cl.fill);hemi.name='Regional skylight';group.add(sun,sun.target,hemi);
 if(id==='akina'&&track.layout==='grand')return twinRidges(T,scene,track,{
  group,sky,sun,dir,low,weather,sunDirection,localArt:canLoadCoastal()
 });
 const tasks=[],groundMat=envMaterial(T,{vertexColors:true,roughness:1,metalness:0}),groundY=makeGround(T,group,track,datum,id,groundMat,low);
 const localArt=canLoadCoastal();
 const alderCanopy=id==='forest'&&localArt;
 let steppe,woodland,port,estuary,floor,redMesaVerge,redMesaProfile;
 async function readRelief(){
  if(id==='forest'&&localArt){
   const mod=await import('./alder-skagit/index.mjs');
   const survey=await mod.loadSkagit(low);
   groundY.setSkagitSurvey(survey.sample,mod.skagitHeight);
   mod.installSkagitCuts(T,group,{track,ground:groundY.rendered,datum,material:groundMat,survey});
   return;
  }
  if(id==='desert'&&localArt){
   const module=await import('./desert-survey/index.mjs');
   const basinTask=track.layout==='grand'
    ?import('./desert-survey/mid-basin/index.mjs').then(m=>m.loadBasinField(low)).catch(error=>{
     console.warn('Chalk Narrows relief unavailable',error);
    }):null;
   const [field,basin]=await Promise.all([module.loadRedCanyon(T,{low}),basinTask]);
   redMesaProfile=field.sample;
   module.regroundRedMesa(T,group,groundY,()=>groundY.setRedCanyon(field.sample,module.surveyedRedCanyonHeight,module.weatherBeds,basin));
   groundMat.userData.juniper=!!basin?.juniper;
   groundMat.userData.waterTower=!!basin?.waterTower;
   return ()=>{
    module.applyRedCanyon(groundMat,field,weather==='rain');
    // The outer shoulder is the same surveyed fan as the adjacent wash.
    const apron=groundMat.userData.vergeScan;
    if(apron){apron.scree=field.scree;apron.wash=field.map;}
   };
  }
  if(id==='alpine'&&localArt){
   const [module,grade]=await Promise.all([import('./alpine-survey.mjs'),import('./alpine-schist/loader.mjs')]);
   const [sample,cover,relief,sculpt,schist]=await Promise.allSettled([
    module.loadAlpineSurvey(),module.loadAlpineCover(T,low),module.loadAlpineRelief(T,low),
    grade.loadGalibierGrade(T,low),grade.loadGalibierSchist(T,low)
   ]);
   if(sample.status==='rejected')throw sample.reason;
   if(sculpt.status==='rejected')console.warn('Galibier sculpt unavailable',sculpt.reason);
   if(schist.status==='rejected')console.warn('Galibier schist unavailable',schist.reason);
   groundY.setAlpineSurvey(sample.value,module.alpineCuts,module.alpineHeadwall,sculpt.value?.elevation);
   if(cover.value&&sculpt.value&&schist.value)groundY.alpineSchist=schist.value;
   if(cover.status==='rejected'){
    console.warn('Galibier land cover unavailable',cover.reason);
    return;
   }
   const headwall=relief.value??module.bakeAlpineHeadwall(T,sample.value,low);
   return ()=>module.applyAlpineCover(groundMat,cover.value,headwall,sculpt.value?.map,sculpt.value&&schist.value);
  }
  if(!groundY.setSurvey||!localArt)return;
  if(id==='akina'){
   try{
    const {loadHarunaElevation}=await import('./haruna-geology/elevation.mjs');
    groundY.setSurvey(await loadHarunaElevation());
    groundY.harunaGround=true;
    return;
   }catch(e){console.warn('Haruna detailed survey unavailable',e);}
  }
  if(id==='bayin'){
   try{
    const module=await import('./bayin-landscape.mjs');
    const field=await module.loadBayinLandscape(T,{low,track});
    groundY.setSurvey(field.sample);
    groundY.bayinWetlands=field.sample.alluvium;
    field.horizon=module.basinVisibility(T,group,groundMat,field.sample,dir,low,datum);
    return ()=>module.applyBayinLandscape(T,groundMat,field);
   }catch(e){console.warn('Tian Shan detailed survey unavailable',e);}
  }
  const mod=await import('./survey-relief.mjs');
  groundY.setSurvey(await mod.readSurvey95(id));
 }
 const surveyTask=readRelief().catch(e=>console.warn('Optional relief survey unavailable',e));
 tasks.push(surveyTask);
 const photoProps={},transferLots=[],meridianWorks=[];
 const obj=structures(T,group),{inst,bar}=obj,stone=envMaterial(T,{}),timber=envMaterial(T,{}),iron=envMaterial(T,{roughness:.64,metalness:.33}),paint=envMaterial(T,{roughness:.59,metalness:.15}),lamp=new T.MeshBasicMaterial({color:0xffe6b0,toneMapped:false}),waterMat=envMaterial(T,{color:id==='forest'?0x497169:0x516678,roughness:.30,metalness:.25}),landmarks={};
 const rockColors=id==='akina'?[0x505b56,0x525b52,0x5b5a53,0x424940]:id==='forest'?[0x68716b,0x595950,0x7a8073]:[0x747e84,0x6a7378,0x9a9c99,0x949389];
 function atS(s,d){const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;return [x,groundY(x,z),z,p.yaw];}
 function clear(x,z,rad){return datum.near(x,z).d>track.width+6.1+rad;}
 function walls(key,m,o,dx,h,dz,yaw=0,color=0xffffff){inst(key,'box',m,o[0],o[1]+h/2,o[2],dx,h,dz,yaw,color);}
 function local(o,u,h,v){const a=o[3]||0;return [o[0]+Math.cos(a)*u+Math.sin(a)*v,o[1]+h,o[2]-Math.sin(a)*u+Math.cos(a)*v];}
 function block(key,mat,o,u,y,v,sx,sy,sz,c,angle=0){const p=local(o,u,y,v);inst(key,'box',mat,...p,sx,sy,sz,(o[3]||0)+angle,c);}
 function pole(key,mat,o,a,b,w,c,d=w,form='box'){return bar(key,mat,local(o,...a),local(o,...b),w,c,d,form);}
 function area(x,z,label){const h=datum.near(x,z);if(label)landmarks[label]={x,y:groundY(x,z),z};return [x,groundY(x,z),z,0];}
 function practicalBuilding(o,w,d,h,color,roof,style='wood'){
  const m=style==='steel'?paint:timber;
  block('Service buildings / '+style,m,o,0,h*.5,0,w,h,d,color);
  const rise=.24*w,R=w*.5+.59,Y=h+rise,sY=y=>h+rise*(1-y/(w/2));
  for(const side of [-1,1]){
   // A real pitched roof with ridge, eave and projected gutter, not a flat box.
   const cen=local(o,side*R*.5,(sY(0)+sY(R))*.5,0);
   const obq=new T.Quaternion().setFromEuler(new T.Euler(0,o[3]||0,-side*Math.atan2(rise,w*.5),'YXZ'));
   inst('Roofs / standing seam','box',iron,...cen,Math.hypot(R,R*rise/(w*.5)),.15,d+1.3,0,roof,0,0,obq);
   pole('Eaves / galvanized channel',iron,o,[side*R,sY(R),-d*.5-.6],[side*R,sY(R),d*.5+.6],.13,0x66676a);
   for(const v of [-d*.26,d*.26]){block('Recessed glazing and bay frames',iron,o,side*(w*.5+.02),h*.59,v,.11,h*.32,d*.17,0xc5bcb1);
    block('Deep blue sash and loading doors',paint,o,side*(w*.5+.10),h*.59,v,.08,h*.275,d*.145,0x405359);}
  }
  for(const side of [-1,1]){for(let g=0;g<9;g++){const u=(g-4)*w/9;
   const gable=Math.max(0,Y-sY(w*.5)-Math.abs(u)*rise/(w*.5));block('Gable boards',m,o,u,h+gable*.5,side*d*.5,w/9+.01,Math.max(.02,gable),.14,color);}
   block('Deep blue sash and loading doors',paint,o,0,h*.39,side*(d*.5+.10),w*.26,h*.77,.16,0x52616a);}
  return o;
 }
 const foliageSites=[];
 if(id==='alpine'){
  landmarks.gallery=buildAlpineGallery(T,group,{track,ground:groundY.rendered,block,pole,local});
  const {start:galleryStart,end:galleryEnd}=landmarks.gallery;
  const lodgeMaterials=alpineBuildingMaterials(T),lodgePlacement={block,inst,local,ground:groundY.rendered};
  const lodgeAt=atS(161,-25);lodgeAt[3]+=.18;
  const refuge=buildAlpineLodge(lodgePlacement,lodgeMaterials,{origin:lodgeAt,w:7.6,d:11.8,h:3.72,bodyColor:0x887560,roofColor:0x768080,kind:'refuge',downslopeAccess:true});
  landmarks.refuge={x:lodgeAt[0],z:lodgeAt[2],y:refuge.foot};
  // The outbuildings sit on the milder part of the verge and use their own
  // swept-height stone plinths. The slope and driving ribbon are unchanged.
  for(const [f,setback,w,d,h,turn,col,roof,kind]of [
   [.742,22,5.8,9,3.1,.17,0x8e8574,0x7a827b,'byre'],
   [.764,22,5.8,6.3,4.45,-.21,0x89694c,0x626568,'chalet'],
   [.801,24,7.7,11.6,3.85,.37,0x8c8072,0x707675,'refuge'],
   [.853,20,4.6,5.5,2.6,-.42,0x797363,0x888b80,'byre']
  ]){
   const o=atS(track.length*f,setback);o[3]+=turn;
   if(!clear(o[0],o[2],Math.hypot(w,d)*.53+4))continue;
   buildAlpineLodge(lodgePlacement,lodgeMaterials,{origin:o,w,d,h,bodyColor:col,roofColor:roof,kind});
  }
  // Ranging poles behind steel and at meadow openings share a single hinge.
  for(let s=5;s<track.length;s+=31){if(s>galleryStart-3&&s<galleryEnd+3)continue;
   for(const side of [-1,1]){if(track.inJunction?.(s,side))continue;const o=atS(s,side*9.8);
    const flex=hinge(T,track,'stake:'+s+':'+side,o,2.06,[[o[0],o[2],.0375]],'stake');
    pole('Snow stakes / bamboo',timber,o,[0,-.30,0],[0,1.96,0],.065,0xa97d48).push(flex);
    pole('Snow stakes / vermilion tops',paint,o,[0,1.51,0],[0,2.06,0],.075,0xdb4836).push(flex);}}
 }
 if(id==='desert'){
  landmarks.buttes={x:510,y:96,z:275};
  const cactusGround=groundY.rendered??groundY;
  tasks.push(surveyTask.then(async()=>{
   // Seat the foundations and poles after the landscape survey has arrived.
   const rig=structures(T,group),o=atS(112,-32);
   o[1]=cactusGround(o[0],o[2]);
   const blockAt=(key,m,o,x,y,z,w,h,d,c)=>
    rig.inst(key,'box',m,...local(o,x,y,z),w,h,d,o[3],c);
   const poleAt=(key,m,o,a,b,width,color,depth=width,shape='box')=>
    rig.bar(key,m,local(o,...a),local(o,...b),width,color,depth,shape);
   const args={group,track,atS,inst:rig.inst,bar:rig.bar,block:blockAt,pole:poleAt,local,ground:cactusGround};
   const tower=buildMesaWaterTower(T,args,o,{low,weather});
   landmarks.waterTower={x:o[0],y:o[1],z:o[2]};
   const wires=buildMesaDistribution(T,args,{low,weather});
   rig.seal();
   await Promise.all([tower,wires]);
  }));
  const cactusRig=structures(T,group,{sectorSize:310,wholeLimit:8});
  const cactus=mesaCactusMaterial(T,low,weather);
  const stemForms=(low?[false]:[false,true]).map(detailed=>Array.from({length:4},(_,i)=>saguaroGeometry(T,i,detailed)));
  const cactusHues=[0x778365,0x838e71,0x717f67,0x818d69],stems=[];
  const cactusPlace=(x,z,h,form,yaw)=>{
   const detail=+(!low&&datum.near(x,z).d<38);
   cactusRig.inst('Saguaro / ribbed stems and curved arms '+detail+':'+form,stemForms[detail][form],cactus,
    x,cactusGround(x,z),z,h*rr(.88,1.13),h,h*rr(.91,1.14),yaw,pick(cactusHues),rr(-.023,.029),rr(-.020,.027));
   stems.push([x,z]);
  };
  const cactusSafe=(x,z,gap)=>datum.near(x,z).d>track.width+8.8&&
   Math.hypot(cactusGround(x+1,z)-cactusGround(x-1,z),cactusGround(x,z+1)-cactusGround(x,z-1))<1.47&&
   stems.every(([a,b])=>(a-x)**2+(b-z)**2>gap*gap);
  for(let i=0;i<430;i++){
   const x=rr(-610,590),z=rr(-700,660);
   if(fb(x*.0086,z*.0093)<.37||!cactusSafe(x,z,4.8))continue;
   const mature=r()>.27;
   cactusPlace(x,z,mature?rr(3.47,6.7):rr(1.03,2.38),mature?pick([1,2,3,3]):0,rr(0,tau));
  }
  // Nurse-plant pockets along the foothills. The tall plant carries staggered
  // arms with a different facing from its younger neighbours.
  for(const [s,offset,h,style] of [[39,-16,4.6,3],[167,22,5.4,2],[409,-18,5.8,3],[470,31,4.7,2],
   [615,23,5.1,3],[1007,-21,4.8,1],[1360,21,4.2,2],[1776,24,5.3,3],[1814,27,5.5,2],[1846,-25,4.6,3],[2095,22,5.6,3]]){
   const [x,,z,yaw]=atS(s,offset);
   if(!cactusSafe(x,z,3.1))continue;
   cactusPlace(x,z,h,style,yaw+.91);
   for(const [localAngle,d,junior] of [[-.9,3.15,.91],[1.87,3.97,1.43],[3.71,4.69,2.14]]){
    const a=yaw+localAngle,xx=x+Math.cos(a)*d,zz=z+Math.sin(a)*d;
    if(cactusSafe(xx,zz,1.55))cactusPlace(xx,zz,junior,0,a);
   }
  }
  cactusRig.seal();
  placeMesaUnderstory(T,track,cactusGround,datum,inst);
  buildMesaServiceShed({block,inst,local,ground:groundY.rendered},{stone,iron,paint,timber},atS(345,30));
 }
 if(id==='city'){
  // Sheltered tidal basin: water is a dark dielectric, not a metallic blue tile. Three's
  // existing port HDR supplies reflected sky and light sources. Capillary wave slopes
  // perturb the normal in world space; distance filtering keeps the horizon from sparkling.
  waterMat.color.setHex(0x25454a);waterMat.metalness=0;waterMat.roughness=.23;waterMat.envMapIntensity=.84;
  const portWind={value:0};waterMat.userData.portWind=portWind;waterMat.customProgramCacheKey=()=>'meridian-tidal-r2';
  waterMat.onBeforeCompile=s=>{s.uniforms.portClock=portWind;
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 portWaterP;').replace('#include <begin_vertex>','#include <begin_vertex>\nportWaterP=(modelMatrix*vec4(position,1.)).xz;');
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   uniform float portClock;varying vec2 portWaterP;
   float portSurfaceBand(float phase){
     return cos(phase)*(1.-smoothstep(.44,2.13,fwidth(phase)));
   }`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float pd=length(vViewPosition),pf=1.-smoothstep(95.,260.,pd),t=portClock;vec2 p=portWaterP;
   float bend=sin(dot(p,vec2(.074,-.124)))*.55+sin(dot(p,vec2(.09,.081))-.14*t)*.96;
   float swell=portSurfaceBand(dot(p,vec2(.58,1.26))+.79*t+bend);
   float ripple=portSurfaceBand(dot(p,vec2(3.4,-.99))-1.09*t+.81*sin(.26*p.y+.14*p.x)+bend*1.61);
   float fine=portSurfaceBand(dot(p,vec2(4.9,8.2))+.98*t+bend*2.27);
   vec2 slope=vec2(.024,.037)*swell*pf+vec2(.061,-.025)*ripple*pf+vec2(.037,.047)*fine*(1.-smoothstep(17.,67.,pd));
   normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));`);};
  // The actual basin and quay lie WEST of the dock straight.
  const quay=-279.2;const basin=new T.Mesh(new T.PlaneGeometry(1260,track.layout==='grand'?2370:1570),waterMat);basin.rotation.x=-Math.PI/2;basin.position.set(quay-630,-.55,0);basin.name='Tidal basin / harbor water';group.add(basin);
  for(let z=-413;z<445;z+=11){
   inst('Quay / concrete seawall','box',stone,quay,.66,z,2.0,3.28,11.03,0,0x9e968e);
   if(Math.round((z+413)/11)%2===0)inst('Wharf fenders / rubber','round',iron,quay-1.18,.82,z,1.05,1.8,.88,0,0x363e42);}
  // Preserve clear lots and their RNG sequence. The silhouette changes from
  // working sheds at the wharf to older workshops and one taller district.
  const sheet=photoProps.sheet=envMaterial(T,{map:profiledSteelFallback(T),roughness:.65,metalness:.22});
  const meridianMaterials={stone,iron,sheet,...meridianBuildingMaterials(T,low)};
  photoProps.workshop=meridianMaterials.workshop;
  const meridianPlacement={block,inst,local};
  const colors=[0xb8c1bd,0xc1beb2,0xb4bab7,0xa7b5bc,0xb9b7a8,0x96a6a7];
  for(let gx=-242;gx<=540;gx+=44)for(let gz=-443;gz<=480;gz+=47){
   if(r()<.20)continue;const x=gx+rr(-6,6),z=gz+rr(-6,6),w=rr(11,25),d=rr(12,26),rad=Math.hypot(w,d)*.55;
   if(!clear(x,z,rad+2))continue;const o=area(x,z),central=smooth(-164,145,x),h=rr(8,19)+central*rr(11,72),color=pick(colors);
   const plantX=rr(-.15,.15)*w,plantWidth=w*rr(.40,.75),aerial=h>50&&r()<.21?rr(6,14):0;
   if(x< -173&&z>-180&&z<329){
    // Keep existing authored silos, workshops and loading courts clear rather than intersecting them with filler buildings.
    if(![[-227,-109,19],[-226,-23,19],[-213,88,19]].some(([cx,cz,R])=>Math.hypot(x-cx,z-cz)<R+rad)){
      transferLots.push([x,(groundY.rendered||groundY)(x,z),z,w,d,(Math.floor((gz+443)/47)+Math.floor((gx+242)/44))%2]);}
    continue;
   }
   o[1]=groundY.rendered(x,z);
   const nearTrack=datum.near(x,z).d;
   const nearestRoad=z<-212&&x>32&&x<185&&nearTrack<106?track.project(x,z):null;
   const site=localArt&&meridianWorksAt(x,z);
   let placement=meridianPlacement;
   if(site){
    const prefix=meridianWorksFallback(site.id);
    meridianWorks.push({site,origin:o,width:w,depth:d});
    placement={local,inst:(key,...a)=>inst(prefix+key,...a),block:(key,...a)=>block(prefix+key,...a)};
   }
   buildMeridianParcel(placement,meridianMaterials,{origin:o,width:w,depth:d,height:h,
    cladding:color,plantX,plantWidth,antenna:aerial,nearTrack,nearestRoad});
  }
  const quayColors=[0x8f4b41,0x5a7881,0x937140,0x40756c,0x787d75];
  for(let z=-180;z<235;z+=15.2){for(let stack=0;stack<1+(Math.abs(Math.round(z))%3===0);stack++){
   inst('Dock / profiled shipping containers','box',sheet,-273,3.18+stack*2.52,z,3.9,2.5,11.7,0,pick(quayColors));}}
  for(const z of [-90,68,206]){
   const o=area(-301,z,'gantry'+z);o[1]=0;
   for(const a of [-1,1])for(const b of [-1,1]){const x=a*9,zz=b*7;
    pole('Harbor cranes / box legs',iron,o,[x,-.3,zz],[a*7.9,23,zz],1.00,0xca8a55);
    block('Piled quay / concrete dolphins',stone,o,x,-.75,zz,3.9,4.5,3.9,0x9d9690);}
   for(const b of [-1,1]){
    pole('Harbor cranes / lattice boom',paint,o,[-24,23,b*7],[24,23,b*7],.89,0xd29b63);
    pole('Harbor cranes / lattice boom',paint,o,[-24,26,b*7],[24,26,b*7],.56,0xd29b63);
    for(let i=-23;i<23;i+=4)pole('Harbor cranes / truss bracing',iron,o,[i,23,b*7],[i+4,26,b*7],.27,0xd69c60);
    pole('Harbor cranes / side bracing',iron,o,[-8.8,8,b*7],[7.9,22.8,b*7],.54,0xbd8051);}
   block('Harbor cranes / operator cab',sheet,o,15,22,6.1,4.1,2.8,3.5,0xbda782);
   for(const a of [-1,1]){pole('Container spreader ropes',iron,o,[-14,23,a*5.1],[-14,8.4,a*5.1],.10,0x45474a);}
   block('Container spreaders',paint,o,-14,8.3,0,2.8,.45,11,0xe8b15c);
  }
  for(let s=7;s<track.length;s+=31){const o=atS(s,-10.8);if(track.layout==='grand'&&(o[0]>290||Math.abs(o[2])>340))continue;pole('Wharf lamps / tapered posts',iron,o,[0,-.2,0],[0,6.95,0],.153,0x728087,.145,'round');
   pole('Wharf lamps / swept arm',iron,o,[0,6.59,0],[1.50,7.0,0],.115,0x809098);block('Wharf lamps / enamel cowls',iron,o,1.44,6.97,0,1.0,.20,.45,0x535f65);block('Wharf lamps / opal luminaires',lamp,o,1.48,6.85,0,.84,.044,.34,0xffe7bf);}
 }
 if(id==='forest'){
  alderCreekBed(T,group,{low,datum,ground:groundY.rendered,waterZ,waterY,waterMat,groundMat});
  const o=atS(109,-38);practicalBuilding(o,13.8,21.5,6.3,0x916948,0x626766);landmarks.sawmill={x:o[0],y:o[1],z:o[2]};
  // Twelve-spoke mill wheel, peripheral paddles, hub and masonry axle base.
  const w=local(o,8.6,3.38,2.9),R=3.1;for(let i=0;i<12;i++){const a=i*tau/12,b=(i+1)*tau/12;
   const hub=[8.6,3.38,2.9],A=[8.6,3.38+R*Math.sin(a),2.9+R*Math.cos(a)],B=[8.6,3.38+R*Math.sin(b),2.9+R*Math.cos(b)];
   pole('Mill wheel / twelve spokes',timber,o,hub,A,.17,0x745a43);for(const dd of [-.48,.48])pole('Mill wheel / bands',timber,o,[A[0]+dd,A[1],A[2]],[B[0]+dd,B[1],B[2]],.21,0x805f48);
   pole('Mill wheel / paddles',timber,o,[A[0]-.65,A[1],A[2]],[A[0]+.65,A[1],A[2]],.31,0x927459);}
  const yard=atS(510,42);if(clear(yard[0],yard[2],8))practicalBuilding(yard,9,14,5,0x9b8a6e,0x707575);
  for(const station of [144,482,723,1235]){const o=atS(station,-19);
   for(let pile=0;pile<4;pile++)for(let k=0;k<4-pile;k++){const x=(k-1.5+pile*.50)*.72;
    pole('Mill yard / stacked peeled logs',timber,o,[x,.26+.55*pile,-3],[x,.26+.55*pile,2.65+r()],.67,pick([0x806349,0x9b7956,0x6d604c]),.67,'round');}}
 }
 if(id==='forest'||id==='akina'){
  const forestStems=id==='forest'?forestStemIndex():null;
  for(let i=0;i<(id==='forest'?1420:700);i++){
   const s=rr(0,track.length),side=r()<.5?-1:1,band=r();
   // Some stands continue past the valley floor into hill pockets. A mapped
   // density and the creek exclusion preserve the distinct gaps by the mill.
   const u=Math.pow(band,1.20),d=side*(id==='forest'?(47+u*123+76*smooth(.52,1,u)):(12+Math.pow(band,1.45)*92)),o=atS(s,d);
   if(!clear(o[0],o[2],1.7))continue;
   const habitat=id==='forest'?forestHabitat(s,track.length,side,o[0],o[2]):null;
   if(id==='forest'&&(!forestStemAllowed(o[0],o[2],landmarks,groundY,s,d)||r()>habitat.density*.92||!forestStems.add(o[0],o[2],rr(3.4,5.3))))continue;
   const h=id==='forest'?rr(10,25)*habitat.height:rr(12,26),aspect=rr(.49,.85),other=r()<(id==='forest'?.10+.28*(1-habitat.density):.16),yaw=rr(0,tau);
   let footing=o[1];
   if(id==='forest'||id==='akina'){
    const surface=groundY.rendered||groundY;
    const rad=id==='forest'?.025*h:.47+.026*h;
    const min=Math.min(footing,surface(o[0],o[2]),surface(o[0]+rad,o[2]),surface(o[0]-rad,o[2]),surface(o[0],o[2]+rad),surface(o[0],o[2]-rad));
    if(id==='akina'&&((footing-min)/rad>1.18||noise(o[0]*.0135,o[2]*.0135)<.21))continue;
    footing=min-.09;
   }
   foliageSites.push([o[0],footing,o[2],h,aspect,other,yaw]);
  }
 }
 if(id==='akina'){
  // Clustered wild woodland on the exterior of actual hairpin cuts, not rows of
  // cloned spruces around the entire map. Saplings arrest soil erosion, and
  // the largest crowns stand back behind the road/utility/mirror envelope.
  const groveRand=rng(481902),occupied=new Map(),key=(x,z)=>Math.floor(x/5)+Math.floor(z/5)*65536;
  for(const e of foliageSites)occupied.set(key(e[0],e[2]),1);let n=0;
  const groves=[...(track.gutterRanges||[]).map(q=>({s:q.apex-65,length:178,side:-q.side,attempts:105,minSlope:.17})),
   {s:7,length:89,side:1,attempts:48,minSlope:0},{s:111,length:127,side:-1,attempts:53,minSlope:0}];
  for(const grove of groves){for(let j=0;j<grove.attempts;j++){const s=grove.s+groveRand()*grove.length,t=track.sample(s),d=grove.side*(15+66*(.35*groveRand()+.65*groveRand()**1.52)),x=t.x+Math.cos(t.yaw)*d,z=t.z-Math.sin(t.yaw)*d,cell=key(x,z);
   if(occupied.has(cell)||!clear(x,z,6.1))continue;const da=datum.near(x,z).d;if(da<14.9||da>83)continue;
   const slope=Math.hypot((groundY(x+1.8,z)-groundY(x-1.8,z))/3.6,(groundY(x,z+1.8)-groundY(x,z-1.8))/3.6);if(slope<grove.minSlope||slope>1.65)continue;
   const H=8+groveRand()*13+(1-smooth(.55,1.55,slope))*3,R=.34+.016*H,foot=Math.min(groundY(x,z),groundY(x+R,z),groundY(x-R,z),groundY(x,z+R),groundY(x,z-R))-.23;
   occupied.set(cell,1);foliageSites.push([x,foot,z,H,.56+.17*groveRand(),groveRand()<.28,groveRand()*tau]);n++;}
  }group.userData.additionalSlopeTrees=n;
 }
 if(id==='desert'||id==='bayin'){
  const arid=id==='desert',boulder=envMaterial(T,{vertexColors:true,roughness:.94,metalness:0});
  const rockForms=[false,true].map(detailed=>Array.from({length:4},(_,i)=>vergeStoneGeometry(T,i,detailed)));
  const ground=groundY.rendered??groundY;
  const hues=arid?[0x8b5034,0x9e6444,0xae7650,0x785744,0x996749]:[0x697168,0x777566,0x666962,0x858473,0x6a766b];
  function setStone(x,z,size,form,detailed){
   const scaleX=size*rr(.84,1.48),scaleY=size*rr(.66,1.13),scaleZ=size*rr(.68,1.19);
   inst('Verge / embedded '+(detailed?'boulder ':'scree ')+form,rockForms[+detailed][form],boulder,
    x,ground(x,z)+size*.034,z,scaleX,scaleY,scaleZ,rr(0,tau),pick(hues),rr(-.12,.12),rr(-.14,.15));
  }
  for(let i=0;i<210;i++){
   const s=rr(0,track.length),d=(r()<.5?-1:1)*rr(12.0,arid?98:75),o=atS(s,d),size=rr(.38,2.65);
   if(clear(o[0],o[2],size))setStone(o[0],o[2],size,i%4,Math.abs(d)<29);
  }
  // Talus aprons form short asymmetric clusters. The driveable shoulder and
  // bridge are outside the cluster footprint even through an inside bend.
  for(let s=9;s<track.length;s+=rr(26,73)){
   if(!arid&&Math.abs(s-.171*track.length)<32)continue;
   const side=r()<.5?-1:1,drift=rr(0,3.3);
   for(let j=0;j<6;j++){
    const o=atS(s+rr(-5,7),side*(track.width+rr(4.85,7.5)+drift));
    const size=rr(.10,1.0)*(j<2?1.35:.71);
    if(datum.near(o[0],o[2]).d<track.width+4.48+size*.75)continue;
    setStone(o[0],o[2],size,j%4,false);
   }
  }
 }else if(id!=='city'&&id!=='alpine'){
  const ground=groundY.rendered,form=vergeStoneGeometry(T,1,false);
  const weathered=envMaterial(T,{vertexColors:true,roughness:.95,envMapIntensity:.38});
  for(let i=0;i<340;i++){
   const s=rr(0,track.length),d=(r()<.5?-1:1)*rr(12.4,id==='akina'?80:110);
   const [x,,z]=atS(s,d),size=rr(.44,3.15);
   if(!clear(x,z,size))continue;
   if(id==='forest'&&Math.hypot(x-landmarks.sawmill.x,z-landmarks.sawmill.z)<15)continue;
   // Consume the same random sequence even for a rejected hillside site.
   const width=size*rr(1,1.7),height=size*rr(.56,.93),depth=size*rr(.8,1.43),yaw=rr(0,tau);
   const color=pick(rockColors),pitch=rr(-.18,.18),roll=rr(-.13,.13);
   const y=ground(x,z),ca=Math.cos(yaw),sa=Math.sin(yaw);
   let lo=y,hi=y;
   // Use the actual triangulated floor across the rotated footprint. On a
   // steep scarp a centre-only test can leave the downhill face in midair.
   for(let j=0;j<8;j++){
    const a=j*tau/8,u=width*.42*Math.cos(a),v=depth*.42*Math.sin(a);
    const h=ground(x+u*ca+v*sa,z+v*ca-u*sa);
    lo=Math.min(lo,h);hi=Math.max(hi,h);
   }
   if(hi-lo>height*.74)continue;
   const foot=Math.min(y+.024*height,lo+.12*height);
   inst('Verge boulders / weathered joints',form,weathered,x,foot,z,width,height,depth,yaw,color,pitch,roll);
  }
 }
 obj.seal();
 const addWhenPainted=fn=>typeof window==='undefined'||typeof requestAnimationFrame!=='function'?Promise.resolve().then(fn):new Promise((ok,no)=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const work=()=>{try{ok(fn());}catch(e){no(e);}};if(typeof requestIdleCallback==='function')requestIdleCallback(work,{timeout:1600});else setTimeout(work,0);})));
 if(transferLots.length)tasks.push(addWhenPainted(()=>import('./port-coast98.mjs').then(({dockLofts})=>{const batch=dockLofts(T,group);for(const lot of transferLots)batch.add(...lot);batch.finish();}).catch(e=>console.warn('Optional dock roofs unavailable',e))));
 if(meridianWorks.length)tasks.push(addWhenPainted(async()=>{
  const {installMeridianWorks}=await import('./port-industrial/works.mjs');
  await installMeridianWorks(T,group,track,meridianWorks,{wet:weather==='rain',low});
 }).catch(e=>console.warn('Optional Meridian works unavailable',e)));
 let updatePOI=null,updateDetail=null,updateArchitecture=null,verge=null,harunaUnderstory=null,bankFrame=null,harunaOutcrops=null;
 if(id==='desert'&&localArt)tasks.push(addWhenPainted(async()=>{
  const [,vergeMod,banks]=await Promise.all([surveyTask,import('./desert-survey/verge.mjs'),import('./desert-survey/banks.mjs')]);
  const environment={track,datum,ground:groundY.rendered,profile:redMesaProfile,low,weather,wet:weather==='rain'};
  await Promise.all([
   vergeMod.installRedMesaVerge(T,group,environment).then(plants=>{redMesaVerge=plants;}),
   banks.installRedMesaBanks(T,group,{...environment,rockMaterial:groundMat}).catch(e=>console.warn('Optional photographed Red Mesa banks unavailable',e))
  ]);
 }).catch(e=>console.warn('Optional Red Mesa arroyo scenery unavailable',e)));
 if(id==='bayin'&&localArt)tasks.push(addWhenPainted(()=>
  import('./bayin-outer-range.mjs').then(m=>m.installOuterRange(T,group,low))
    .catch(e=>console.warn('Outer Tian Shan unavailable',e))));
 if(id==='bayin'&&localArt)tasks.push(addWhenPainted(async()=>{
  const [,mod,edge]=await Promise.all([surveyTask,import('./bayin-steppe.mjs'),import('./bayin-verge.mjs')]);
  steppe=mod.installBayinSteppe(T,group,{track,datum,groundY,low,weather});
  const edgeReady=edge.installBayinVerge(T,group,{
   track,groundY:groundY.rendered||groundY,low,weather,catchment:!!groundY.bayinWetlands,
  }).ready;
  return Promise.all([edgeReady,steppe.ready]);
 }));
 if(id==='akina')tasks.push(addWhenPainted(()=>Promise.all([surveyTask,import('./haruna-slope-frame.mjs')]).then(([,mod])=>{
  bankFrame=mod.buildHarunaSlopeFrame(T,group,{track,groundY,datum,weather}).frame;
 })));
 if(id==='akina'&&canLoadCoastal())tasks.push(addWhenPainted(()=>Promise.all([surveyTask,import('./haruna-understory.mjs')]).then(([,mod])=>{
  harunaUnderstory=mod.installHarunaUnderstory(T,group,{track,groundY,datum,low});
  return harunaUnderstory.ready;
 }).catch(e=>console.warn('Optional east descent scenery unavailable',e))));
 if(id==='akina'&&localArt)tasks.push(addWhenPainted(async()=>{
  const [,{installHarunaOutcrops}]=await Promise.all([surveyTask,import('./haruna-geology/outcrops.mjs')]);
  harunaOutcrops=await installHarunaOutcrops(T,group,{track,groundY,datum,low,weather});
 }).catch(e=>console.warn('Haruna rock exposures unavailable',e)));
 if((id==='forest'||id==='akina')&&canLoadCoastal())tasks.push(addWhenPainted(()=>Promise.all([surveyTask,import('./woodland-verge.mjs')]).then(([,mod])=>{
  verge=mod.installWoodlandVerge(T,group,{id,track,groundY,datum,landmarks});
  return verge.ready;
 }).catch(e=>console.warn('Optional woodland verge unavailable',e))));
 if(id==='forest'&&track.layout==='grand'&&localArt)tasks.push(addWhenPainted(async()=>{
  const [,{installForestRoadside}]=await Promise.all([surveyTask,import('./woodland-v98/forest-roadside.mjs')]);
  await installForestRoadside(T,group,{track,groundY,datum,low,weather});
 }).catch(e=>console.warn('Forest drainage scans unavailable',e)));
 if(canLoadCoastal())tasks.push(addWhenPainted(()=>import('./region-light.mjs').then(async mod=>{
  const settled=await Promise.allSettled([sunDirection?null:mod.captureRegion(T,scene,sky,id),mod.paintRegion(T,id,groundMat,photoProps)]);
  const paintSurvey=await surveyTask;
  if(settled[1].status==='fulfilled')paintSurvey?.();
  group.userData.regionalPhotography=settled.map(x=>x.status==='fulfilled');
  for(const x of settled)if(x.status==='rejected')console.warn('Optional regional photo layer unavailable',x.reason);
 })));
 // Complete any change to the ground lattice BEFORE deriving landmark, pasture,
// far riparian tree or outcrop footing. Joining the two tasks avoids a fast cached
// POI module winning a race against a slow new DEM tile. Fallback is also settled.
 tasks.push(addWhenPainted(()=>Promise.all([surveyTask,import('./region-poi.mjs')]).then(([,mod])=>{const more=mod.installPOI(T,group,{id,track,groundY,datum,landmarks,low,weather});updatePOI=more.update;group.userData.v9Poi=more.stats;return more.detailReady;}).catch(e=>console.warn('Optional regional landmarks unavailable',e))));
 async function regionalStructures(){
  if(id==='desert')await surveyTask;
  const dockModels=id==='city'&&localArt&&!low
   ?import('./port-industrial/works.mjs').then(m=>m.loadDockHouses(T,weather==='rain'))
     .catch(e=>{console.warn('Loading facilities unavailable',e);return {};})
   :{};
  const [{installRegionDetails},{bond,cooler,forge}]=await Promise.all([import('./region-detail-v9.mjs'),dockModels]);
  const d=installRegionDetails(T,group,{id,track,groundY,datum,landmarks,alderCanopy,bond});
  updateDetail=d.update;group.userData.regionDetail=d.stats;
  await d.ready;
  if(!localArt||(id!=='city'&&id!=='forest'))return;
  const {installArchitecturalLandmarks}=await import('./architecture95.mjs');
  const b=installArchitecturalLandmarks(T,group,{id,track,groundY,landmarks,datum,low},{forge});
  updateArchitecture=b.update;group.userData.architecture95=b.stats;
  await b.ready;
  if(id==='city'){
   const {installPortOperations}=await import('./port-industrial.mjs');
   port=installPortOperations(T,group,{track,low,cooler,wet:weather==='rain',elevator:landmarks['v93-Grain transshipment elevator'],groundY:groundY.rendered||groundY,
    quayReady:!!group.getObjectByName('Pile supported working pier')});
   await port.ready;
   if(track.layout==='grand'){
    const {installEstuary}=await import('./estuary-extension.mjs');
    estuary=await installEstuary(T,group,{track,groundY:groundY.rendered||groundY,datum,low,weather,wind:waterMat.userData.portWind});
   }
  }
 }
 if(['city','desert','forest'].includes(id))tasks.push(addWhenPainted(()=>regionalStructures()
  .catch(e=>console.warn('Optional local scenery unavailable',e))));
 const trackSun=followSun(T,sun,dir);
 let flora=null,updateParcels;
 // Initial scene already has a fully playable road, hills, buildings and connected
 // rail collision. Pine sprays/dialog-independent decoration comes AFTER first paint.
 async function finishTrees(){
  if(alderCanopy){
   const {installAlderLandscape}=await import('./alder-landscape.mjs');
   woodland=installAlderLandscape(T,group,{track,groundY,datum,landmarks,groundMaterial:groundMat,low});
   return woodland.ready;
  }
  if(id==='forest'||id==='akina')foliageSites.push(...growWoodlandPatches(id,track,groundY.rendered||groundY,datum,landmarks,foliageSites));
  if(id==='akina'&&localArt){
   const {planHarunaWoods,installHarunaWoods}=await import('./haruna-woods.mjs');
   const plan=planHarunaWoods(track,groundY.rendered||groundY,datum,foliageSites);
   foliageSites.splice(0,foliageSites.length,...plan.stems);
   woodland=installHarunaWoods(T,group,plan.undergrowth,{low,ridgeTrack:track,ground:groundY.rendered||groundY});
  }
  if(id==='alpine'){
   const [{planAlpineTreeline},{alpineCirqueField}]=await Promise.all([
    import('./alpine-treeline.mjs'),import('./alpine-cirques/loader.mjs')]);
   const field=await alpineCirqueField(T,track,groundY.rendered,low)?.catch(()=>null);
   foliageSites.push(...planAlpineTreeline(track,groundY.rendered,datum,landmarks,{low,surface:field?.surface}));
  }
  if(!foliageSites.length)return woodland?.ready;
  flora=createFoliage(T,group,{quickArt:!!track.quickArt,woodland:id==='forest'||id==='alpine',sugi:id==='akina',day:!!track.day,low});
  const shadeStems=[];
  let i=0;for(const [x,y,z,h,s,other,yaw,tint,variant] of foliageSites){
   const k=(id==='akina'||id==='forest')&&other?'olive':'pine';
   const c=new T.Color(tint??(other?0xccccc0:0xcad5c6));
   c.multiplyScalar(.84+.18*noise(x*.127,z*.12));
   const spread=id==='akina'?(k==='pine'?1.25:1.10):(id==='forest'&&k==='pine'?1.37:1);
   const ground=groundY.rendered||groundY;
   const atY=id==='akina'&&group.userData.topographicalSurvey?
    Math.min(ground(x,z)-.09,ground(x+.48,z)-.08,ground(x-.48,z)-.08,ground(x,z+.48)-.08,ground(x,z-.48)-.08):y;
   flora.plant(x,atY,z,k,h*s*spread,h,h*s*spread,yaw,c,variant??(i++&1));
   if(id==='forest')shadeStems.push([x,z,Math.max(2.2,h*s*spread*.43)]);
  }
  flora.seal();
  const shadeReady=shadeStems.length&&canLoadCoastal()?import('./alder-ground.mjs').then(({stampAlder})=>stampAlder(T,groundMat,shadeStems,'background')).catch(()=>0):null;
  return Promise.all([flora.photoReady,shadeReady,woodland?.ready]);
 }
 const treeTask=typeof window!=='undefined'&&typeof requestAnimationFrame==='function'?new Promise(resolve=>{requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(surveyTask.then(finishTrees))));}):surveyTask.then(finishTrees);tasks.push(treeTask);
 function update(time,camera,pose){if(!camera?.position)return;if(id==='city')waterMat.userData.portWind.value=Number.isFinite(time)?time:0;flora?.update(camera,false,pose);verge?.update(camera);harunaUnderstory?.update(camera);redMesaVerge?.update(camera,pose);updatePOI?.(time,camera,pose);updateDetail?.(time,camera);updateArchitecture?.(time,camera);
  port?.update(camera);woodland?.update(camera,pose);floor?.update(camera);steppe?.update(time,camera);harunaOutcrops?.update(camera);
  updateParcels?.(camera,pose);
  trackSun(camera);}
 const spawn=track.sample(0);update(0,{position:new T.Vector3(spawn.x,spawn.y+4,spawn.z)});
 const scansReady=Promise.all(tasks).then(async result=>{
   if(id==='akina'&&localArt){
    const {installHarunaFloor}=await import('./haruna-floor.mjs');
    floor=installHarunaFloor(T,group,{track,groundY,datum,stems:foliageSites,groundMaterial:groundMat,low,wet:weather==='rain'});
    await floor.ready;
   }
   // The same local soil that stains the road shoulder has collected in
   // the pores of the drainage ribs. No additional texture fetch.
   if(bankFrame&&groundMat.userData.vergeScan){
    bankFrame.material.map=groundMat.userData.vergeScan.map;
    bankFrame.material.color.setHex(0xd6d9bf);
    bankFrame.material.needsUpdate=true;
   }
   if(id==='city'&&track.layout==='grand'){
    // paintRegion owns the base shader and may settle after the docks.
    // Wrap its final material once, before baking the common ground cover.
    applyEstuaryGround(groundMat);
    estuary?.bindQuayGround?.(groundMat);
   }
   if(track.branches?.length&&id!=='akina'){
    const area=id==='alpine'?await import('./choices/alpine.mjs'):
     id==='city'?await import('./choices/city.mjs'):
     id==='desert'?await import('./choices/desert.mjs'):null;
    if(area)await area.install(T,group,{track,groundY,datum,low,weather,groundMaterial:groundMat});
   }
   bakeGroundCover(T,group,groundMat,groundY.rendered||groundY,track);
   updateParcels=landscapeGroups(T,group);
   return result;
  });
  return {group,sky,sun,groundY,renderedGroundY:groundY.rendered,groundVertexAt:groundY.vertexAt,landmarks,scansReady,roadSurvey:track.routeChoices?surveyTask:null,update,climate:id};
}

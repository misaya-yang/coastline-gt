// Forestry tracts, working pads and flood basins in the long alignment's
// terrain coordinates. Only the beds beyond the travelled corridor move.
import {alderCedarCreekCourse} from './alder-cedar-creek.mjs';
import {alderOutwashApron,alderOutwashCourses} from './alder-outwash-basin.mjs';
import {alderLandingIsClear,alderLandingRelief,alderLandingStands,alderOnLandingSpur} from './alder-working-landing.mjs';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const tracts=[
 // North slope: an old reserve, an irregular opening, and a younger stand
 // climbing the spoil banks above the return to the valley.
 [-174,604,178,66,-.21,'reserve'],
 [-77,676,124,67,.55,'cut'],
 [-47,752,77,40,.51,'landing'],
 [81,803,61,38,.83,'regen'],
 [150,804,65,33,.29,'reserve'],
 [210,689,72,32,-.25,'reserve'],
 [130,641,157,94,-.33,'regen'],
 [-57,565,147,52,-.49,'regen'],
 [-169,521,137,48,.33,'cut'],
 [-263,566,158,89,.46,'reserve'],
 // Floodplain and retained toe woodland on the long south return.
 [174,-522,127,58,.61,'reserve'],
 [80,-454,160,69,-.48,'marsh'],
 [-55,-410,138,61,-.11,'regen'],
 [-178,-353,156,88,.32,'reserve'],
 [107,-305,117,66,-.59,'marsh'],
 [216,-339,92,42,.45,'marsh'],
 [-51,-240,81,33,-.25,'marsh'],
 [-32,-231,137,63,.39,'regen']
].map(([x,z,along,across,yaw,kind])=>({x,z,along,across,c:Math.cos(yaw),s:Math.sin(yaw),kind}));
const pools=[
 {x:43,z:-502,along:89,across:34,yaw:-.40,level:14.5,depth:5.7},
 {x:-37,z:-414,along:67,across:28,yaw:.25,level:12.9,depth:3.8},
 {x:213,z:-335,along:67,across:24,yaw:.55,level:16.2,depth:4.1},
 {x:-49,z:-239,along:54,across:23,yaw:-.04,level:11.8,depth:3.9},
 {x:-54,z:-510,along:52,across:23,yaw:-.82,level:13.1,depth:.5}
].map(o=>({...o,c:Math.cos(o.yaw),s:Math.sin(o.yaw)}));

// A broken riffle on the interior tributary below the planted hemlock
// benches. Survey levels fall downstream and the last stretch sinks into
// glacial gravel; the existing terrain defines which faces stay visible.
const riffle=[
 [276,343,28.2,5.9],[282,331,26.2,6.5],[286,315,24.5,6.8],
 [294,303,24.0,6.4],[301,291,23.4,6.7],[302,281,22.9,6.2],
 [305,270,22.8,5.7],[301,259,22.65,5.9],[297,245,22.40,6.4],
 [292,228,22.05,4.2]
];

// A narrow snowmelt run on the south spur. Low sections are submerged in
// the original creek terrace and shallow riffles disappear into its gravel.
const southSeep=[
 [604,-467,61.8,2.0],[599,-455,60.65,2.9],[586,-431,59.1,3.13],
 [574,-411,58.02,2.85],[566,-393,54.01,3.25],[558,-380,53.75,2.92],
 [555,-364,51.21,3.14],[538,-342,51.00,2.93],[519,-324,44.62,2.73]
];

// Upper headwater channel in the shelf carved below the retention grove.
// The channel passes beneath the crest of the gravel bar at its lower end.
const northForkRiffle=[
 [153,577,51.53,2.2],[139,561,50.66,3.4],[131,552,49.39,3.6],
 [120,548,48.84,3.1],[105,542,48.37,3.4],[90,536,47.13,3.9],
 [73,530,46.33,3.5],[59,528,45.90,2.8],[44,525,45.31,2.5],
 [30,523,42.28,3.7],[16,519,41.12,2.3]
];

const gravelSwaleRiffle=[
 [66,435,41.81,2.55],[55,438,41.25,3.7],[43,438,40.92,3.0],
 [33,437,40.71,3.2],[22,434,40.55,2.7],[10,428,40.28,2.6],
 [-7,419,38.12,2.4],[-19,408,36.19,2.0],[-32,398,35.73,1.8]
];

const entranceRiffle=[
 [-460,315,59.42,1.5],[-451,314,57.36,2.0],[-443,313,56.82,2.23],
 [-435,312,56.70,2.26],[-426,310,56.48,1.95],[-412,307,54.94,2.30],
 [-397,303,51.68,2.31],[-386,301,50.18,2.19],[-381,300,49.65,1.65]
];

function radius(area,x,z){
 const dx=x-area.x,dz=z-area.z;
 const u=(dx*area.c+dz*area.s)/area.along;
 const v=(-dx*area.s+dz*area.c)/area.across;
 return Math.hypot(u,v+.13*Math.sin(4.9*u+.53)+.05*Math.sin(11.7*u-1.6));
}

function withinReaches(x,z){
 return z>481&&z<874&&x>-452&&x<380||z< -182&&z> -670&&x>-375&&x<369;
}

export function alderReachAt(x,z,out={}){
 out.weight=0;out.kind='';
 if(withinReaches(x,z)){
  for(const area of tracts){
   if(Math.abs(x-area.x)>area.along*1.34||Math.abs(z-area.z)>area.along*1.34)continue;
   const strength=1-smooth(.53,1.16,radius(area,x,z));
   if(strength>out.weight){out.weight=strength;out.kind=area.kind;}
  }
 }
 return out;
}

export function alderReachRelief(x,z,clearance){
 if(clearance<17)return 0;
 let lift=0,levee=0;
 if(x> -320&&x<112&&z>500&&z<663){
  // Narrow headwater draws meet the lower north bench at an angle.
  // Broad, staggered spur shoulders keep the next bend from reading as
  // one planar meadow stretching to the tree line.
  const u=z-506,north=smooth(0,24,u)*(1-smooth(108,154,u));
  const cut=x+161-.56*u-9*Math.sin(u*.041);
  const branch=x+59-.53*u+6*Math.sin(u*.055);
  const lip=smooth(8.4,22.6,cut)*(1-smooth(37,59,cut));
  lift=north*(-9.5*(1-smooth(5.5,29,Math.abs(cut)))-
   6.2*(1-smooth(4,24,Math.abs(branch)))+4.9*lip);
 }
 if(x>-190&&x<319&&z> -602&&z< -189){
  for(const pool of pools){
   const r=radius(pool,x,z);
   if(r>1.64)continue;
   // Wide outwash hollows with shallow terraces, kept away from the
   // existing roads. Sheltered water levels are set in the same frame.
   lift-=pool.depth*(1-smooth(.44,1.26,r));
   lift+=1.37*smooth(.70,1.13,r)*(1-smooth(1.20,1.61,r));
   levee+=2.8*(1-smooth(.73,1.33,r))*smooth(17,21,clearance)*(1-smooth(27,39,clearance));
  }
 }
 return lift*smooth(17,37,clearance)+levee+alderLandingRelief(x,z,clearance);
}

function hash(i,j){
 let n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return ((Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295);
}

export function organiseAlderReaches(track,sites,ground,low){
 if(track.layout!=='grand')return;
 const field={},record=[];
 for(const key of ['conifers','riparian','ridge']){
  for(const p of sites[key]){
   const {x,z}=p;
   if(!withinReaches(x,z)){record.push(p);continue;}
   const {weight,kind}=alderReachAt(x,z,field),current=ground(x,z);
   const roll=hash(Math.round(x),Math.round(z));
   const water=z<0&&pools.some(a=>radius(a,x,z)<1.15&&current<a.level+.48);
   // Preserve established timber islands alongside cutblocks, and clear
   // only the actual maneuvering ground of the production landing.
   if(water||alderLandingIsClear(x,z)||alderOnLandingSpur(x,z,.8)||
      kind==='cut'&&weight>.64&&roll<.56){p.reachClear=true;continue;}
   if(kind==='regen'&&weight>.47&&key!=='riparian'){
    const shrink=.52+.35*roll;
    p.height*=shrink;p.width*=shrink;
    if(p.radius)p.radius*=shrink;
    p.young=true;
   }
   record.push(p);
  }
  sites[key]=sites[key].filter(p=>!p.reachClear);
 }
 // Existing stands supply the older forest; these blocks add staggered
 // understory cohorts where the broad harvested slopes were almost empty.
 const blocks=[
  {x:-93,z:552,l:77,w:35,a:-.43,h:8.7},
  {x:42,z:561,l:73,w:46,a:.56,h:10.0},
  {x:169,z:653,l:91,w:47,a:.71,h:9.5},
  {x:-32,z:-461,l:59,w:27,a:.13,h:7.0},
  {x:52,z:-357,l:57,w:26,a:-.46,h:6.4},
  // Long, irregular retention edges rise above and behind the harvest.
  // Keep taller dark north-facing cohorts and low pioneer banks separate.
  {x:215,z:686,l:116,w:35,a:-.36,h:20,old:true},
  {x:311,z:709,l:91,w:57,a:.11,h:18,old:true},
  {x:-161,z:572,l:96,w:52,a:-.49,h:21,old:true},
  {x:-236,z:467,l:103,w:32,a:.19,h:17,old:true},
  {x:-66,z:-560,l:111,w:34,a:-.14,h:18,old:true},
  {x:184,z:-273,l:85,w:46,a:.32,h:18,old:true},
  {x:-95,z:-205,l:103,w:25,a:-.56,h:17,old:true},
  {x:36,z:816,l:56,w:30,a:.23,h:10},
  ...alderLandingStands()
 ];
 const bins=new Map(),key=(x,z)=>Math.floor(x/12)+2048*Math.floor(z/12);
 function mark(p){
  const id=key(p.x,p.z),bucket=bins.get(id)??[];
  bucket.push(p);bins.set(id,bucket);
 }
 for(const p of record)mark(p);
 function free(x,z){
  const id=key(x,z);
  for(const j of [-2048,0,2048])for(const i of [-1,0,1])for(const p of bins.get(id+i+j)??[]){
   if(Math.hypot(x-p.x,z-p.z)<(p.height>17?7.5:4.4))return false;
  }
  return true;
 }
 for(const [k,b] of blocks.entries()){
  const c=Math.cos(b.a),s=Math.sin(b.a),pitch=b.old?(low?16:12.7):(low?13:10);
  for(let j=-Math.ceil(b.w/pitch);j<=b.w/pitch;j++)for(let i=-Math.ceil(b.l/pitch);i<=b.l/pitch;i++){
   const u=pitch*(i+.66*(hash(i+k*23,j)-.5)),v=pitch*(j+.84*(hash(i,j-k*37)-.5));
   const edge=(u/b.l)**2+(v/b.w+.19*Math.sin(u*.051)+.08*Math.cos(u*.172))**2;
   if(edge>1||hash(i+53+k*3,j)<.12+.27*edge)continue;
   const x=b.x+c*u-s*v,z=b.z+s*u+c*v,y=ground(x,z),hit=track.project(x,z),d=Math.abs(hit.lateral);
   if(d<track.width+10||d>285||!free(x,z)||alderLandingIsClear(x,z)||alderOnLandingSpur(x,z,1.1)||
      pools.some(a=>radius(a,x,z)<1.13&&y<a.level+.52))continue;
   const gx=ground(x+1.8,z)-ground(x-1.8,z),gz=ground(x,z+1.8)-ground(x,z-1.8);
   if(Math.hypot(gx,gz)>3.1)continue;
   const age=hash(42+i+k*18,j-71),kind=b.old?(age<.30?2:0):(age>.74?2:1);
   const height=b.h*(.55+.90*age),width=height*(.68+.26*hash(i-15,j+81));
   const site={x,y:Math.min(y,ground(x-.36,z),ground(x+.36,z),ground(x,z-.36),ground(x,z+.36))-.08,z,
    height,width,type:kind===2?0:kind===1?1:2,kind,ink:age,broken:false,old:!!b.old,stand:b.old?1:2,
    radius:Math.hypot(height*.53,width*.41),distance:d,yaw:hash(i+95,j+12)*Math.PI*2,
    s:hit.s,lateral:hit.lateral,young:!b.old,community:b.old?1:2,color:b.old?0xadbda1:age>.74?0xc5d4b5:0xd1d8ba};
   mark(site);
   (d<120?sites.conifers:sites.ridge).push(site);
  }
 }
}

// The same tract boundaries that place trees control forest duff, exposed
// mineral soil and saturated meadow. Existing dirt/gravel inputs supply
// the microstructure; this field only establishes management-scale edges.
export function alderReachShader(){
 const groups=['reserve','cut','regen','marsh'];
 const f=n=>n.toFixed(5);
 const term=({x,z,c,s,along,across})=>`alderReachTractWeight(vec2(${f(x)},${f(z)}),vec4(${f(c)},${f(s)},${f(along)},${f(across)}),wp.xz)`;
 function variants(north){
  return groups.map(name=>{
   const areas=tracts.filter(b=>b.kind===name&&(b.z>0)===north);
   const weight=areas.map(term).reduce((a,b)=>`max(${a},${b})`,'0.');
   return `reach${name}=${weight};`;
  }).join('\n');
 }
 const shoreline=pools.map(p=>`max(alderSaturated,alderReachTractWeight(vec2(${f(p.x)},${f(p.z)}),
  vec4(${f(p.c)},${f(p.s)},${f(p.along)},${f(p.across)}),wp.xz)*(1.-smoothstep(.14,2.9,abs(wp.y-${f(p.level)}))))`);
 return {helpers:`float alderReachTractWeight(vec2 center,vec4 box,vec2 point){
  vec2 d=point-center;
  vec2 v=vec2(dot(d,box.xy),dot(d,vec2(-box.y,box.x)))/box.zw;
  v.y+=.13*sin(4.9*v.x+.53)+.05*sin(11.7*v.x-1.6);
  return 1.-smoothstep(.53,1.16,length(v));
 }`,ground:`
 if(wp.x> -450. && wp.x<380. && (wp.z>481. && wp.z<875. || wp.z< -181. && wp.z> -670.)){
  float reachreserve,reachcut,reachregen,reachmarsh;
  if(wp.z>0.){${variants(true)}}else{${variants(false)}}
  float nearMarsh=smoothstep(.60,.91,reachmarsh)*(1.-smoothstep(11.,22.,wp.y));
  float margin=rgNoise(wp.xz*.094+vec2(-2.7,4.1));
  float seedbed=smoothstep(.28,.72,.57*margin+.25*alderGravel+.18*smallPatch);
  vec3 kept=woodland*vec3(.68,.76,.62);
  vec3 stubble=mix(vec3(.042,.070,.026),vec3(.113,.123,.046),seedbed)*(.76+alderGravel*.70);
  vec3 slashSoil=mix(alderSward*.72,alderColluvium*vec3(1.16,1.04,.77),seedbed);
  float openToe=(1.-.66*max(alderCover.g,stemCover))*(1.-.78*cliffMix);
  woodland=mix(woodland,kept,reachreserve*.63);
  woodland=mix(woodland,slashSoil,reachcut*openToe*.69);
  woodland=mix(woodland,stubble,reachregen*openToe*.73);
  vec3 wetSedge=mix(vec3(.033,.052,.023),vec3(.142,.136,.057),seedbed);
  wetSedge*=.64+.65*alderGravel;
  woodland=mix(woodland,wetSedge,nearMarsh*openToe*.83);
  wetBank=max(wetBank,nearMarsh*.68);
  if(wp.z< -190.){
   float alderSaturated=0.;
   ${shoreline.map(term=>`alderSaturated=${term};`).join('\n')}
   vec3 bankMud=mix(vec3(.048,.043,.028),vec3(.082,.093,.048),seedbed);
   woodland=mix(woodland,bankMud,alderSaturated*.84*openToe);
   wetBank=max(wetBank,alderSaturated*.76);
  }
 }`};
}

function shallowWaterMaterial(T,riffles=false){
 const mat=new T.MeshStandardMaterial({color:riffles?0x293b39:0x354643,roughness:riffles?.54:.37,
  metalness:.02,envMapIntensity:riffles?.23:.39,side:riffles?T.DoubleSide:T.FrontSide,
  transparent:riffles,vertexColors:riffles,depthWrite:!riffles});
 mat.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n varying vec2 alderPoolXZ;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n alderPoolXZ=position.xz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n varying vec2 alderPoolXZ;')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    {
    vec2 p=alderPoolXZ;
    float drift=sin(dot(p,vec2(.68,.92))*.56);
    float dx=.025*sin(dot(p,vec2(1.91,.43))+drift*1.7)+.009*sin(dot(p,vec2(-1.67,2.41)));
    float dz=.018*sin(dot(p,vec2(.61,-1.38))+drift*1.2);
    normal=normalize(normal+mat3(viewMatrix)*vec3(dx,0.,dz));
    }`);
 };
 return mat;
}

function terrainStrip(T,group,name,position,index,material,colors,uv){
 if(!index.length)return null;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(position,3));geo.setIndex(index);
 if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
 if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.computeVertexNormals();geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,material);mesh.name=name;
 mesh.receiveShadow=true;group.add(mesh);
 return mesh;
}

function soilWater(T,group,pool,surface,track,low,material){
 const position=[],index=[],color=[],height=pool.level;
 const step=low?5.5:3.0,cells=Math.ceil(pool.along*3.0/step),rows=Math.ceil(pool.across*3.0/step);
 const accept=new Uint8Array((cells+1)*(rows+1));
 const flooded=new Uint8Array(accept.length);
 for(let j=0;j<=rows;j++)for(let i=0;i<=cells;i++){
  const a=(i-cells/2)*step,b=(j-rows/2)*step;
  const x=pool.x+a*pool.c-b*pool.s,z=pool.z+a*pool.s+b*pool.c;
  const elem=j*(cells+1)+i;
  const extent=radius(pool,x,z),d=Math.abs(track.project(x,z).lateral)-track.width;
  const land=surface(x,z),depth=height-land;
  // The survey grade falls again beyond the deposited lip. The former
  // wide planar water sheet reappeared on the dry logging apron there.
  const wet=(1-smooth(.78,1.12,extent))*smooth(9.8,17,d)*
    (1-smooth(.015,.22,alderOutwashApron(x,z)))*smooth(-.02,.37,depth);
  color.push(.79,.92,.86,wet*.95);
  position.push(x,Math.min(height,land-.12+wet*(Math.max(0,depth)+.46)),z);
  accept[elem]=Number(extent<1.35&&d>9.1);
  flooded[elem]=Number(wet>.005);
 }
 function triangle(a,b,c){
  // One rim of fully buried faces lets the existing triangle surface set
  // the irregular waterline, even where it crosses this coarse grid.
  if(accept[a]&&accept[b]&&accept[c]&&(flooded[a]||flooded[b]||flooded[c]))index.push(a,b,c);
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cells;i++){
  const a=j*(cells+1)+i,b=a+cells+1;
  triangle(a,b,a+1);triangle(b,b+1,a+1);
 }
 return terrainStrip(T,group,'Alder outwash / shallow impounded water',position,index,material,color);
}

function sideChannel(T,group,surface,track,low,material,sediment,course,name){
 const profiles=[],position=[],index=[],safe=[],inWater=[],color=[];
 const bankPosition=[],bankIndex=[],bankColor=[],bankSafe=[],uv=[];
 for(let i=1;i<course.length;i++){
  const a=course[i-1],b=course[i];
  const count=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/(low?3.2:1.9));
  for(let j=0;j<count;j++)profiles.push(a.map((p,k)=>p+(b[k]-p)*j/count));
 }
 profiles.push(course.at(-1));
 const sections=low?6:10;
 for(const [j,[x,z,level,extent]] of profiles.entries()){
  const a=profiles[Math.max(0,j-1)],b=profiles[Math.min(profiles.length-1,j+1)];
  const dx=b[0]-a[0],dz=b[1]-a[1],run=Math.hypot(dx,dz);
  const end=Math.min(smooth(0,9,j),1-smooth(profiles.length-13,profiles.length-1,j));
  for(let i=0;i<=sections;i++){
   const cross=i/sections*2-1,u=cross*(extent+1.8);
   const px=x+u*dz/run,pz=z-u*dx/run,y=surface(px,pz);
   const h=level-.26;
   const depth=h-y;
   const fade=end*(1-smooth(.52,.99,Math.abs(cross)));
   const visible=smooth(.015,.28,depth)*fade;
   position.push(px,h,pz);
   color.push(.73,.84,.79,visible*.82);
   safe.push(Math.abs(track.project(px,pz).lateral)>track.width+13);
   inWater.push(visible>.011);
   const width=cross*(extent*1.42+2.4+1.2*Math.sin(z*.28));
   const sx=x+width*dz/run,sz=z-width*dx/run;
   const grit=.57+.20*Math.sin(sx*.52+sz*.67)*Math.cos(sz*.48)+.15*Math.abs(cross);
   bankPosition.push(sx,surface(sx,sz)+.043,sz);
   bankSafe.push(Math.abs(track.project(sx,sz).lateral)>track.width+13);
   bankColor.push(grit,grit*.93,grit*.84,fade*.78);
   uv.push(sx*.27,sz*.27);
  }
 }
 function triangle(a,b,c){
  if(safe[a]&&safe[b]&&safe[c]&&(inWater[a]||inWater[b]||inWater[c]))index.push(a,b,c);
 }
 for(let j=1;j<profiles.length;j++)for(let i=0;i<sections;i++){
  const a=(j-1)*(sections+1)+i,b=a+sections+1;
  triangle(a,b,a+1);triangle(b,b+1,a+1);
  if(bankSafe[a]&&bankSafe[b]&&bankSafe[a+1]&&bankSafe[b+1])bankIndex.push(a,b,a+1,b,b+1,a+1);
 }
 return [terrainStrip(T,group,name+' / glacial gravel riffles',position,index,material,color),
  terrainStrip(T,group,name+' / exposed gravel shelf',bankPosition,bankIndex,sediment,bankColor,uv)];
}

function outwashApron(T,group,surface,track,low,material){
 const position=[],index=[],color=[],uv=[],opacityByVertex=[],safe=[],width=low?18:28,span=low?17:24;
 for(let j=0;j<=span;j++)for(let i=0;i<=width;i++){
  const x=114+i*72/width,z=-452+j*80/span;
  const d=Math.abs(track.project(x,z).lateral),opacity=alderOutwashApron(x,z)*smooth(track.width+9,track.width+15,d);
  const value=.83+.16*Math.sin(.89*x+.71*z)**2;
  safe.push(d>track.width+7);opacityByVertex.push(opacity);
  position.push(x,surface(x,z)+.045,z);
  color.push(value,value*.99,value*.98,opacity*.96);
  uv.push(x*.41,z*.41);
 }
 function face(a,b,c){
  if(safe[a]&&safe[b]&&safe[c]&&Math.max(opacityByVertex[a],opacityByVertex[b],opacityByVertex[c])>.01)index.push(a,b,c);
 }
 for(let j=0;j<span;j++)for(let i=0;i<width;i++){
  const a=j*(width+1)+i,b=a+width+1;
  face(a,b,a+1);face(a+1,b,b+1);
 }
 return terrainStrip(T,group,'Alder Mill / settling reach gravel landing',position,index,material,color,uv);
}

export function mountAlderFloodplain(T,group,track,surface,low,aggregate){
 if(track.layout!=='grand')return {update(){},dispose(){}};
 const material=shallowWaterMaterial(T,true),stream=shallowWaterMaterial(T,true);
 material.side=T.FrontSide;material.roughness=.47;material.envMapIntensity=.21;
 const sediment=new T.MeshStandardMaterial({color:0x817a68,roughness:.98,envMapIntensity:.24,
  transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const cedarWater=shallowWaterMaterial(T,true);
 cedarWater.color.setHex(0x314444);
 cedarWater.roughness=.75;cedarWater.envMapIntensity=.076;
 const waterShader=cedarWater.onBeforeCompile;
 cedarWater.onBeforeCompile=s=>{
  waterShader(s);
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
   'outgoingLight *= vec3(.68,.73,.74);\n#include <opaque_fragment>');
 };
 const water=[...pools.map(pool=>soilWater(T,group,pool,surface,track,low,material)),
  ...sideChannel(T,group,surface,track,low,stream,sediment,riffle,'Alder interior tributary'),
  ...sideChannel(T,group,surface,track,low,cedarWater,sediment,alderCedarCreekCourse,'Alder Cedar Creek'),
  ...sideChannel(T,group,surface,track,low,stream,sediment,entranceRiffle,'Alder entrance bench seep'),
  ...sideChannel(T,group,surface,track,low,stream,sediment,northForkRiffle,'Alder North Fork'),
  ...sideChannel(T,group,surface,track,low,stream,sediment,gravelSwaleRiffle,'Alder gravel swale'),
  outwashApron(T,group,surface,track,low,sediment),
  ...alderOutwashCourses.flatMap((course,i)=>sideChannel(T,group,surface,track,low,stream,sediment,course,
   i?'Alder settling basin / side bay':'Alder settling reach')),
  ...sideChannel(T,group,surface,track,low,stream,sediment,southSeep,'Alder south spur seep')].filter(Boolean);
 return {update(camera){
  if(aggregate?.map&&sediment.map!==aggregate.map){
   sediment.map=aggregate.map;
   sediment.normalMap=low?null:aggregate.normalMap;
   sediment.normalScale.setScalar(.65);
   sediment.needsUpdate=true;
  }
  for(const object of water)object.visible=object.geometry.boundingSphere.center.distanceToSquared(camera.position)<(low?270:415)**2;
 },dispose(){
  for(const object of water){group.remove(object);object.geometry.dispose();}
  material.dispose();stream.dispose();cedarWater.dispose();sediment.dispose();
 }};
}

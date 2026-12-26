import {buildGinestreCapeBrush} from './ginestre-biomes.mjs';
import {grid as SURVEY_GRID} from './ginestre-relief.mjs';
import {appendGinestreWoodland,ginestreWoodlandMaterial} from './ginestre-uplands.mjs';
import {gradeFoceCape} from './ginestre-foce.mjs';
import {foceSandstone,mescoSandstone,settleCape} from './ginestre-topography.mjs';

const clamp = x => Math.min(1,Math.max(0,x));
const lerp = (a,b,t) => a + (b-a)*t;
function smooth(a,b,x) {
  const u = clamp((x-a)/(b-a));
  return u*u*(3-2*u);
}
function sample(x,y,seed) {
  let n = Math.imul(x,16777619) ^ Math.imul(y,73856093) ^ Math.imul(seed,19349663);
  n = Math.imul(n ^ (n >>> 15),2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function field(x,y,seed) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(0,1,x-i), v = smooth(0,1,y-j);
  return lerp(lerp(sample(i,j,seed),sample(i+1,j,seed),u),
    lerp(sample(i,j+1,seed),sample(i+1,j+1,seed),u),v);
}

// Relative dip of the distinct survey windows. Sandstone / shale contacts
// intersect the outcrop irregularly and should not line up from cape to cape.
const FACIES = [
 [ .21,-.137,11.6,0x817465,0x5d605b],
 [ .11, .203,13.2,0x8b7969,0x616057],
 [-.18, .173,14.5,0x827e6e,0x5d6461],
 [ .25,-.097,10.7,0x877968,0x676257],
 [-.13,-.196,12.1,0x8f8374,0x65675f],
];

/**
 * Adds metre-scale bedding relief to the exposed DEM faces in place.
 * The survey support, vertex count, and water intersection are retained.
 * Call before extracting the unchanged coastline for the shelf sampler.
 */
export function weatherGinestreCapes(T,capes,level=-17) {
 const pale=new T.Color(),dark=new T.Color(),tone=new T.Color(),base=new T.Color();
 for (const [number,mesh] of capes.entries()) {
  const g=mesh.geometry;
  const {position,normal,color,capeGeology:geo}=g.attributes;
  if (!geo || g.userData.ginestreBedWeathering) continue;
  const [dipX,dipZ,spacing,stone,shale]=FACIES[number%FACIES.length];
  pale.setHex(stone);dark.setHex(shale);
  const tide = new Uint8Array(position.count), indices = g.index.array;
  for (let i=0;i<indices.length;i+=3) {
   const a=indices[i], b=indices[i+1], c=indices[i+2];
   const y0=position.getY(a), y1=position.getY(b), y2=position.getY(c);
   if (Math.min(y0,y1,y2)<=level && Math.max(y0,y1,y2)>level) tide[a]=tide[b]=tide[c]=1;
  }
  for (let i=0;i<position.count;i++) {
   const x=position.getX(i), y=position.getY(i), z=position.getZ(i), rise=y-level;
   const face=clamp(1-Math.abs(normal.getY(i)));
   const exposed=smooth(.24,.85,geo.getX(i)) * smooth(.05,.31,face);
   const above=tide[i]?0:smooth(.55,4.2,rise);
   const weather=smooth(.23,.79,field(x*.028,z*.026,64+number));
   const strike=.84*x-.54*z, cross=.54*x+.84*z;
   const scour=field(strike*.033,cross*.010,41+number);
   const continuity=smooth(.30,.66,field(strike*.022,cross*.012,83+number));
   const fracture=smooth(.48,.79,scour);
   const warped=(rise+x*dipX+z*dipZ+(weather-.50)*9.5)/spacing;
   const cycle=warped-Math.floor(warped);
   const hard=smooth(.06,.18,cycle)*(1-smooth(.53,.84,cycle));
   const recess=(1-smooth(.06,.21,Math.abs(cycle-.10)))*continuity;
   // Finite, pale beds emerge above the lower, darker soft contacts. Retain
   // the vegetated crown and the low water boundary.
   const lift=above*exposed*Math.max(-1.77,(hard-.40)*2.05*continuity - recess*1.23 - fracture*.65);
   position.setY(i,y+lift);
   tone.copy(pale).lerp(dark,.22+.48*recess+.18*fracture).multiplyScalar(.82+.18*weather);
   base.fromBufferAttribute(color,i).lerp(tone,exposed*(.30+.39*continuity));
   color.setXYZ(i,base.r,base.g,base.b);
  }
  position.needsUpdate=true;
  color.needsUpdate=true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.ginestreBedWeathering=true;
 }
}

// These inland spurs join the separately surveyed scale models behind their
// exposed faces. Valleys between the spurs still open onto discrete coves.
const CHAINS=[
 {name:'Levante', start:0, end:3, spine:[
  [-141,608,27,109],[-248,703,43,128],[-343,802,56,138],
  [-447,932,50,133],[-529,1050,74,171],[-632,1222,65,179],
  [-708,1360,86,174],[-797,1512,71,159],[-882,1625,51,140],
 ]},
 {name:'Ponente', start:3, end:5, spine:[
  [-151,-532,27,102],[-267,-635,37,115],[-408,-744,61,151],
  [-495,-893,49,153],[-615,-1034,69,164],[-746,-1187,80,170],
  [-839,-1298,53,127],
 ]},
];

// Intermittent gullies seen from the north-cap road, and one softer cut
// east of the lighthouse. The coordinates lie on the connected terrain.
const coastalIncisions=[
 [-148,601,-215,679,12,6.8,-8],
 [-223,626,-278,711,16,8.4,11],
 [-285,833,-370,931,16,9.1,15],
 [-337,873,-435,970,19,11.8,-13],
 [-412,947,-499,1064,21,10.4,-18],
 [-486,1041,-543,1140,17,8.3,14],
 [-545,1152,-617,1286,24,13.1,18],
];

// Shore-facing headlands are cut into alternating resistant sandstone and
// soft beds. Footprints are taken from the approach sightlines. The tongue at
// Capo Nord has two separate rock ribs with a recessed inlet between them.
const capeScarpPackets=[
 [[-150,576,-.37,57,14,9],[-159,589,.23,40,10,6],
  [-295,848,.72,89,29,16],[-367,912,.58,114,36,14],[-422,973,.71,126,39,18],[-491,1094,.45,134,46,20]],
 [[-298,-636,-.81,96,33,11],[-454,-796,-.65,138,46,14],[-586,-953,-.64,119,37,13]],
].map(arm=>arm.map(([x,z,az,span,depth,relief])=>({x,z,c:Math.cos(az),s:Math.sin(az),span,depth,relief})));

function foldedScarp(x,z,rise,arm){
 let height=0,exposure=0,gully=0;
 if(rise<6||rise>93)return {height,exposure,gully};
 for(const {x:a,z:b,c,s,span,depth,relief} of capeScarpPackets[arm]){
  const dx=x-a,dz=z-b;
  if(Math.abs(dx)>span*.76||Math.abs(dz)>span*.76)continue;
  const u=dx*c+dz*s,v=-dx*s+dz*c;
  const taper=(1-smooth(.28,.51,Math.abs(u)/span))*smooth(6,21,rise)*(1-smooth(58,92,rise));
  if(taper<=0)continue;
  const fork=v/depth+.28*Math.sin(u*.061)+.17*Math.cos(u*.104+1.3);
  const incise=1-smooth(.13,.55,Math.abs(fork+.36));
  const lip=smooth(.23,.49,fork)*(1-smooth(.67,1.22,fork));
  const angle=(rise+.30*u-3.1*Math.sin(u*.029))/(10.1+2.4*Math.cos(.032*u));
  const band=angle-Math.floor(angle);
  const bed=smooth(.13,.32,band)*(1-smooth(.64,.84,band));
  const joint=.68+.32*field(x*.078,z*.053,613+arm);
  height+=relief*taper*(.59*lip+.27*lip*bed-.73*incise+.25*incise*bed);
  exposure=Math.max(exposure,taper*lip*(.24+.76*bed)*joint);
  gully=Math.max(gully,taper*incise*(1-bed*.64));
 }
 return {height,exposure,gully};
}

function coastalIncision(x,z) {
 let rock=0,slope=0,humus=0;
 for(const [tx,tz,hx,hz,width,depth,curve] of coastalIncisions){
  if(Math.abs((tx+hx)*.5-x)>Math.abs(hx-tx)*.5+width*2.4||
     Math.abs((tz+hz)*.5-z)>Math.abs(hz-tz)*.5+width*2.4)continue;
  const dx=hx-tx,dz=hz-tz,dd=dx*dx+dz*dz,t=((x-tx)*dx+(z-tz)*dz)/dd;
  if(t<-.10||t>1.12)continue;
  const roll=((x-tx)*dz-(z-tz)*dx)/Math.sqrt(dd)-curve*Math.sin(t*Math.PI);
  const cross=roll/(width*(1-.32*t));
  const along=smooth(-.10,.27,t)*(1-smooth(.72,1.12,t));
  const channel=along*(1-smooth(.19,.88,Math.abs(cross)));
  const shoulder=along*smooth(.39,1.14,Math.abs(cross))*(1-smooth(1.18,2.19,Math.abs(cross)));
  rock=Math.max(rock,shoulder*.81);
  humus=Math.max(humus,channel*.77+shoulder*.52*(cross<0));
  slope+=depth*(-channel+.37*shoulder);
 }
 return {slope,rock,humus};
}

function surveyWindow(obj) {
 const [w,h]=SURVEY_GRID;
 const p=obj.geometry.attributes.position, sampleColor=obj.geometry.attributes.color;
 const geo=obj.geometry.attributes.capeGeology, a=p.array;
 const firstX=a[0],firstZ=a[2];
 const xx=p.getX(w-1)-firstX,xz=p.getZ(w-1)-firstZ;
 const zx=p.getX((h-1)*w)-firstX,zz=p.getZ((h-1)*w)-firstZ;
 const inverse=1/(xx*zz-xz*zx);
 return {p,sampleColor,geo,w,h,firstX,firstZ,xx,xz,zx,zz,inverse};
}

function readSurvey(win,x,z,out) {
 const dx=x-win.firstX,dz=z-win.firstZ;
 const u=(dx*win.zz-dz*win.zx)*win.inverse,v=(dz*win.xx-dx*win.xz)*win.inverse;
 if(u<0||u>1||v<0||v>1)return false;
 const fi=u*(win.w-1),fj=v*(win.h-1),i=Math.min(win.w-2,Math.floor(fi)),j=Math.min(win.h-2,Math.floor(fj));
 const a=i+j*win.w,bi=a+1,c=a+win.w,d=c+1,s=fi-i,t=fj-j;
 const bilinear=(a,b,c,d)=>lerp(lerp(a,b,s),lerp(c,d,s),t);
 const p=win.p,g=win.geo,k=win.sampleColor;
 out.y=bilinear(p.getY(a),p.getY(bi),p.getY(c),p.getY(d));
 out.rock=bilinear(g.getX(a),g.getX(bi),g.getX(c),g.getX(d));
 out.pelite=bilinear(g.getY(a),g.getY(bi),g.getY(c),g.getY(d));
 out.r=bilinear(k.getX(a),k.getX(bi),k.getX(c),k.getX(d));
 out.g=bilinear(k.getY(a),k.getY(bi),k.getY(c),k.getY(d));
 out.b=bilinear(k.getZ(a),k.getZ(bi),k.getZ(c),k.getZ(d));
 out.weight=smooth(.018,.115,Math.min(u,v,1-u,1-v));
 return true;
}

function spurElevation(chain,x,z,level,joint,branch) {
 let y=level-7;
 for(let i=1;i<chain.length;i++){
  const [ax,az,ah,aw]=chain[i-1],[bx,bz,bh,bw]=chain[i];
  const ex=bx-ax,ez=bz-az,t=clamp(((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez));
  const signed=((x-ax)*ez-(z-az)*ex)/Math.hypot(ex,ez);
  const distance=Math.hypot(x-ax-ex*t,z-az-ez*t)/lerp(aw,bw,t);
  const width=signed>0?.96:1.14;
  const slot=smooth(.57,.83,joint)*.19;
  const flank=distance/width+slot*smooth(.24,.92,distance);
  const crest=(1-smooth(.19,.99,flank))*.73+(1-smooth(.44,1.13,flank))*.27;
  const rise=lerp(ah,bh,t)+(branch-.50)*10.5;
  y=Math.max(y,level-7+(rise-level+7)*crest);
 }
 return y;
}

// Packs of low evergreen holm-oak and maquis crowns. Their footprints are
// anchored to the same terrain samples that make the rock, with substantial
// gaps on the wind-facing outcrops. A single mesh covers each connected arm.
function coastCoppice(T,mesh,{p,width,height,step,level,landCover,chainIndex,low,grand,material}) {
 const buffers={points:[],colors:[],uv:[],indices:[]},tone=new T.Color();
 const dark=new T.Color(0xa8b390),light=new T.Color(0xf1e7be);
 const skip=low||grand&&chainIndex===0?3:4;
 function terrainY(i,j,dx,dz){
  const I=i+Math.floor(dx/step),J=j+Math.floor(dz/step);
  const u=i+dx/step-I,v=j+dz/step-J;
  const a=(I+J*width)*3+1,b=a+3,c=a+width*3,d=c+3;
  if((I+J)&1)return u+v<=1?p[a]+(p[b]-p[a])*u+(p[c]-p[a])*v:
   p[d]+(p[c]-p[d])*(1-u)+(p[b]-p[d])*(1-v);
  return u<=v?p[a]+(p[d]-p[c])*u+(p[c]-p[a])*v:p[a]+(p[b]-p[a])*u+(p[d]-p[b])*v;
 }
 for(let j=skip;j<height-skip;j+=skip)for(let i=skip;i<width-skip;i+=skip){
  const ii=i+(sample(i,j,96)>.58?2:0),jj=j+(sample(i,j,98)>.54?2:0);
  const a=ii+jj*width,k=a*3,x=p[k],y=p[k+1],z=p[k+2];
  if(y<level+16||landCover[a]<.49)continue;
  const gx=(p[k+4]-p[k-2])/(2*step),gz=(p[k+width*3+1]-p[k-width*3+1])/(2*step);
  if(Math.hypot(gx,gz)>.87)continue;
  const patch=field((x+z*.27)/70,(z-x*.19)/62,237+chainIndex);
  if(patch<.36||buffers.indices.length>=11328)continue;
  const count=low?2:patch>.59?3:1;
  for(let b=0;b<count;b++){
   const r=sample(i+b,j,134+chainIndex),angle=sample(i,j+b,143)*Math.PI*2;
   const dx=Math.cos(angle)*(2.1+b*3.4),dz=Math.sin(angle)*(2.1+b*3.4);
   const X=x+dx,Z=z+dz,baseY=terrainY(ii,jj,dx,dz),tree=3.35+r*4.05,span=5.3+r*4.6;
   if(baseY<level+15||Math.abs(baseY-y-gx*dx-gz*dz)>3.6)continue;
   tone.copy(dark).lerp(light,.26+.62*r).multiplyScalar(.72+.23*patch);
   appendGinestreWoodland(buffers,{x:X,base:baseY-.17,z:Z,h:tree,width:span,az:angle,kind:r>.43?1:0,leaf:tone,low});
  }
 }
 const {points,colors,uv,indices}=buffers;
 if(!indices.length)return;
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);
 g.computeVertexNormals();
 g.computeBoundingSphere();
 const woodland=new T.Mesh(g,material);
 woodland.name='Ginestre / '+(chainIndex?'Ponente':'Levante')+' cape evergreen groves';
 mesh.add(woodland);
}

/**
 * Reprojects the existing survey windows onto two joined terrain surfaces.
 * Their low seaward edges and the ridgeline are one heightfield, so the sea,
 * silhouettes and overlapping coastal valleys read as the same geography.
 */
export function composeGinestreCoast(T,capes,{material,level=-17,low=false,grand=false,
 sunlight=[-.797,.119,-.592],weather='clear'}={}) {
 const all=[];
 const {material:canopyMaterial}=ginestreWoodlandMaterial(T,low);
 for (const [chainIndex,chain] of CHAINS.entries()) {
  const step=low?11:4;
  const windows=capes.slice(chain.start,chain.end).map(surveyWindow);
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  const extend=(x,z,r)=>{
   minX=Math.min(minX,x-r);maxX=Math.max(maxX,x+r);
   minZ=Math.min(minZ,z-r);maxZ=Math.max(maxZ,z+r);
  };
  for(const w of windows)for(const u of [0,1])for(const v of [0,1])
   extend(w.firstX+w.xx*u+w.zx*v,w.firstZ+w.xz*u+w.zz*v,0);
  for(const [x,z,,w] of chain.spine)extend(x,z,w*1.06);
  minX=Math.floor(minX/step)*step;maxX=Math.ceil(maxX/step)*step;
  minZ=Math.floor(minZ/step)*step;maxZ=Math.ceil(maxZ/step)*step;
  const width=Math.round((maxX-minX)/step)+1,height=Math.round((maxZ-minZ)/step)+1;
  const p=new Float32Array(width*height*3),g=new Float32Array(p.length),colors=new Float32Array(p.length);
  const landCover=new Float32Array(width*height),cutBrush=new Float32Array(landCover.length);
  const ribExpose=new Float32Array(landCover.length);
  const index=[],uniform=new T.Color(),rock=new T.Color(0x7e7060);
  const deep=new T.Color(0x4e4842),scrub=new T.Color(0x454c32),dry=new T.Color(0xa58b71);
  const woodland=new T.Color(0x35482d),bare=new T.Color(0x847466),freshBed=new T.Color(0xa79b83);
  const s={},source={};
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const x=minX+i*step,z=minZ+j*step,k=(j*width+i)*3;
   const joint=field((x*.68-z*.74)/53,(z*.74+x*.68)/103,35+chainIndex);
   const branch=field(x/112,z/157,13+chainIndex);
   const matrix=field((x+z*.27)/22,(z-x*.17)/37,127+chainIndex);
   const y=spurElevation(chain.spine,x,z,level,joint,branch);
   let surveyY=level-8;
   source.rock=source.pelite=0;
   for(const w of windows){
    if(!readSurvey(w,x,z,s))continue;
    const blend=lerp(level-8,s.y,s.weight);
    if(blend>surveyY){surveyY=blend;Object.assign(source,s);}
   }
   const baseY=Math.max(y,surveyY);
   const measured=smooth(-16,8,surveyY-y);
   const rise=baseY-level;
   const dipX=chainIndex?.21:.18,dipZ=chainIndex?.12:-.19;
   const warp=(rise+dipX*x+dipZ*z+12.3*(joint-.5)+7.8*(branch-.5))/(14.5+3.6*branch);
   const phase=warp-Math.floor(warp);
   const throat=smooth(.48,.84,joint);
   const hard=smooth(.12,.23,phase)*(1-smooth(.43,.61,phase));
   const fault=field((x+z*.48)/62,(z-x*.28)/29,111+chainIndex);
   const lithology=smooth(.16,.74,branch) * (1-.49*throat);
   const walls=smooth(1,9,rise)*(1-smooth(51,91,rise));
   const series=field((x-z*.47)/102,(z+x*.49)/72,317+chainIndex);
   const ledges=(smooth(.10,.29,phase)-phase)*19.2*(.32+.68*series);
   const toe=8.4*smooth(2,13,rise)*(1-smooth(22,46,rise))*lithology;
   const ravine=17.9*smooth(.49,.76,fault)*(.30+.70*throat);
   const spur=field((x+z*.36)/44,(z-x*.43)/133,512+chainIndex);
   const buttress=9.9*smooth(.50,.81,spur)*(1-.81*smooth(.43,.65,fault));
   const lower=walls*(ledges*lithology+toe+buttress-ravine);
   const notch=field((x*.48+z*.88)/13.7,(x*.88-z*.48)/38,256);
   const micro=smooth(3,11,rise)*((matrix-.5)*4.8+walls*(notch-.5)*7.9);
   const incision=chainIndex===0 ? coastalIncision(x,z) : null;
   const riprap=foldedScarp(x,z,rise,chainIndex);
   const aboveWater=smooth(7,22,rise);
   const elevation=baseY+lower+micro+(incision?.slope??0)*aboveWater+riprap.height;
   const arm=chainIndex===1?foceSandstone(x,z,gradeFoceCape(x,z,elevation)):mescoSandstone(x,z,elevation);
   p.set([x,arm,z],k);
   cutBrush[j*width+i]=(incision?.humus??0)*aboveWater;
   ribExpose[j*width+i]=riprap.exposure;
   const strata=smooth(.12,.62,hard)*lithology;
   const sourcePelite=measured*(source.pelite||0);
   const wet=1-smooth(level+.5,level+4.5,p[k+1]);
   const colonies=field((x-z*.21)/84,(z+x*.21)/79,173+chainIndex);
   const inlandShelter=field(x/142,z/127,954+chainIndex);
   const shelter=grand&&chainIndex===0 ? .27*smooth(.26,.63,inlandShelter)*smooth(6,29,rise) : 0;
   const vegetation=smooth(4.8,26,rise)*smooth(.17,.74,colonies+.26*inlandShelter+.11*fault+shelter)*(1-.81*strata);
   landCover[j*width+i]=vegetation;
   uniform.copy(rock).lerp(deep,.29+.29*throat+.14*sourcePelite+.21*smooth(.59,.87,fault))
    .lerp(dry,.49*strata).lerp(scrub,vegetation*.94)
    .lerp(bare,(incision?.rock??0)*aboveWater*.61)
    .lerp(woodland,(incision?.humus??0)*aboveWater*.82)
    .lerp(freshBed,riprap.exposure*.78)
    .lerp(deep,riprap.gully*.33)
    .multiplyScalar((.78+.40*matrix+.10*strata)*(.55+.45*(1-wet)));
   if(surveyY>level-2){
    // Preserve part of the measured ridge's own facies, not the bright
    // flat wall tint that previously overrode the coastal material.
    uniform.r=lerp(uniform.r,source.r*.70,measured*.11);
    uniform.g=lerp(uniform.g,source.g*.65,measured*.11);
    uniform.b=lerp(uniform.b,source.b*.67,measured*.11);
   }
   colors.set([uniform.r,uniform.g,uniform.b],k);
   g.set([clamp((1-vegetation*.81)*.78+(source.rock||0)*measured*.18),clamp(.55*throat+.46*sourcePelite),lithology],k);
  }
  settleCape(p,width,height,step,level,chainIndex===0);
  const connected=new Uint8Array(width*height), frontier=[];
  const [coreX,coreZ]=chain.spine[1];
  const start=Math.round((coreX-minX)/step)+Math.round((coreZ-minZ)/step)*width;
  frontier.push(start);connected[start]=1;
  for(let q=0;q<frontier.length;q++){
   const a=frontier[q],col=a%width;
   for(const b of [col>0?a-1:-1,col<width-1?a+1:-1,a-width,a+width]){
    if(b<0||b>=connected.length||connected[b]||p[b*3+1]<=level-.12)continue;
    connected[b]=1;frontier.push(b);
   }
  }
  for(let n=0;n<connected.length;n++)if(!connected[n]&&p[n*3+1]>level)p[n*3+1]=level-.14;
  // The camera's shadow map stops at the verge. Trace the local horizon
  // along the same azimuth and altitude as the currently registered sky.
  const horizontal=Math.max(.001,Math.hypot(sunlight[0],sunlight[2]));
  const towardSun=weather==='clear'?[12,24,46,79,126,211].map(distance=>{
   const di=Math.round(distance*sunlight[0]/(horizontal*step));
   const dj=Math.round(distance*sunlight[2]/(horizontal*step));
   return [di,dj,step*Math.hypot(di,dj)*sunlight[1]/horizontal];
  }):[];
  const brush=[];
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const j0=j*width+i,n=j0*3,here=p[n+1];
   if(here<level+.15)continue;
   const x0=Math.max(0,i-1),x1=Math.min(width-1,i+1),z0=Math.max(0,j-1),z1=Math.min(height-1,j+1);
   const gx=(p[(j*width+x1)*3+1]-p[(j*width+x0)*3+1])/((x1-x0)*step);
   const gz=(p[(z1*width+i)*3+1]-p[(z0*width+i)*3+1])/((z1-z0)*step);
   const slope=Math.hypot(gx,gz);
   const face=smooth(.45,1.1,slope),cover=landCover[j0]*(1-.86*face);
   const depth=smooth(4,18,here-level);
   if(chainIndex===0&&brush.length<(low?34:61)&&cutBrush[j0]>.33&&slope<.83&&
      sample(Math.floor(p[n]/4),Math.floor(p[n+2]/4),66)>(low?.84:.73)){
    const x=p[n],z=p[n+2],age=sample(i,j,672),spacing=low?12:8.8;
    if(brush.every(b=>(b.x-x)**2+(b.z-z)**2>spacing**2))
     brush.push({x,y:here,z,width:3.8+3.3*age,height:2.2+2.1*age,az:sample(i,j,67)*6.28,tone:.79+.27*age});
   }
   landCover[j0]=cover;
   uniform.fromArray(colors,n).lerp(bare,depth*face*.32).lerp(woodland,cover*.86);
   g[n]=clamp(g[n]+.28*face-.39*cover);
   g[n+2]=clamp(g[n+2]+.28*face);
   let blocker=-1;
   for(const [di,dj,rise] of towardSun) {
    if(i+di<0||j+dj<0||i+di>=width||j+dj>=height)continue;
    const yy=p[((j+dj)*width+i+di)*3+1];
    blocker=Math.max(blocker,yy-here-rise);
   }
   const shadow=smooth(-.42,5.1,blocker);
   const depression=(p[(j*width+x1)*3+1]+p[(j*width+x0)*3+1]+
    p[(z1*width+i)*3+1]+p[(z0*width+i)*3+1]-4*here)/step;
   const contact=1-.28*smooth(.12,2.3,depression);
   const seaBounce=.14*smooth(.14,.66,ribExpose[j0])*(1-smooth(49,78,here-level));
   colors[n]=contact*uniform.r*lerp(.99,.64+seaBounce,shadow);
   colors[n+1]=contact*uniform.g*lerp(1,.68+seaBounce,shadow);
   colors[n+2]=contact*uniform.b*lerp(.99,.71+seaBounce*1.12,shadow);
  }
  for(let j=0;j<height-1;j++)for(let i=0;i<width-1;i++){
   const a=j*width+i,b=a+1,c=a+width,d=c+1;
   if(Math.max(p[a*3+1],p[b*3+1],p[c*3+1],p[d*3+1])<level-4)continue;
   if((i+j)&1)index.push(a,c,b,b,c,d);
   else index.push(a,c,d,a,d,b);
  }
  // Discard the submerged rectangle outside the coast. The connected
  // surface keeps shared vertices, with a tight bound for frustum culling.
  const vertices=[],packed=new Int32Array(width*height).fill(-1);
  for(let q=0;q<index.length;q++){
   const original=index[q];
   if(packed[original]<0){packed[original]=vertices.length;vertices.push(original);}
   index[q]=packed[original];
  }
  const compact=from=>{
   const result=new Float32Array(vertices.length*3);
   for(let i=0;i<vertices.length;i++){
    const k=vertices[i]*3;
    result[i*3]=from[k];result[i*3+1]=from[k+1];result[i*3+2]=from[k+2];
   }
   return result;
  };
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(compact(p),3));
  geometry.setAttribute('capeGeology',new T.BufferAttribute(compact(g),3));
  geometry.setAttribute('color',new T.BufferAttribute(compact(colors),3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Ginestre / '+chain.name+' connected sandstone headlands';
  mesh.userData.geography='survey-coastal-chain-'+chain.name.toLowerCase();
  buildGinestreCapeBrush(T,mesh,brush,low);
  coastCoppice(T,mesh,{p,width,height,step,level,landCover,chainIndex,low,grand,material:canopyMaterial});
  all.push(mesh);
 }
 return all;
}

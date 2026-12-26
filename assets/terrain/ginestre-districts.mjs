import {rubbleFace,sealMasonry,stoneBuffer,stoneMaterial} from '../track/ginestre-masonry.mjs';
import {grid as DEM_GRID,scales as DEM_SCALES,elevation as DEM} from './ginestre-relief.mjs';
import {paintGinestreTour} from './ginestre-tour-plan.mjs';
/* Original game geography inspired by Ligurian maritime maquis, bedded flysch headlands
 * and dry-stone agricultural terraces. This is not a literal survey of this racing route.
 * Five capes read locally baked public survey elevations; plant placement, masonry and paths are authored. No external runtime downloads. */
const TAU=2*Math.PI, clamp=(a,l=0,h=1)=>Math.max(l,Math.min(h,a)),lerp=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u);}
function seed(s){return()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296;};}
function H(x,z){let i=(Math.imul(x,1597334677)^Math.imul(z,3812015801));i=Math.imul(i^(i>>>16),2246822519);return((i^(i>>>13))>>>0)/4294967296;}
function noise(x,z){const i=Math.floor(x),k=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-k);return lerp(lerp(H(i,k),H(i+1,k),u),lerp(H(i,k+1),H(i+1,k+1),u),v);}
const gauss=(x,z,a,b,wx,wz)=>{let q=((x-a)/wx)**2+((z-b)/wz)**2;return q>2.8?0:Math.exp(-2*q);};
// The interior is not a uniform scatter: two working parcels, a dry meadow, and one cooler ravine.
// Deterministic macro field is sampled only when creating geometry, never on a driving frame.
export function coastEcotone(x,z){
 const grove=gauss(x,z,18,385,101,51)+gauss(x,z,212,-231,73,79)+
  .81*gauss(x,z,-175,-71,34,102)+.65*gauss(x,z,-181,142,42,64);
 const valley=gauss(x,z,167,331,111,92)+.51*gauss(x,z,-198,30,32,49);
 const straw=gauss(x,z,23,-356,109,52)+.66*gauss(x,z,-184,-125,37,48);
 const maquis=(1-smooth(-148,-41,x))*(.46+.50*noise(x*.016+4,z*.018));
 const r=noise(x*.025+53,z*.025-31);return {grove:clamp(grove),valley,straw,maquis,r};
}
let coastTour;
export function colourCoastGround(col,x,z,y,cliff,h,edge){
 const v=coastEcotone(x,z);const rows=.5+.5*Math.cos((z*.18+x*.055+1.2*v.r)*1.9);
 const matrix=[1+.18*v.straw+.075*v.grove-.14*v.valley,1-.04*v.straw+.035*v.valley-.015*v.grove,1-.26*v.straw-.09*v.grove-.065*v.valley];
 col.r*=matrix[0];col.g*=matrix[1];col.b*=matrix[2];const s=(1-.14*v.valley-.055*v.maquis-.12*v.grove*(1-rows))*(.97+.055*v.r);
 col.multiplyScalar(s);
 // The eroded soil outside Tornanti breaks along inclined joints and damp
 // runnels. Taller massing is provided by the broken walls and maquis here.
 const scar=gauss(x,z,135,427,81,54)*smooth(.09,.65,cliff);
 if(scar>.001){
  const drain=noise(x*.039+z*.074,z*.025),grain=noise(x*.031,z*.116);
  const dryBand=smooth(.22,.75,grain+.34*drain),deep=scar*(1.-dryBand);
  col.r*=1.+.10*scar*dryBand-.30*deep;
  col.g*=1.+.04*scar*dryBand-.16*deep;
  col.b*=1.-.08*scar*dryBand-.31*deep;
 }
 // Exposed beds at surf line are slightly iron-grey, joint faces green-black below high water.
 if(edge<13&&cliff>.25){const wet=1-smooth(-15,-10,y),bedding=.5+.5*Math.sin(.51*y+.033*z-.012*x+.8*v.r);col.r*=.91-.36*wet+.075*bedding;col.g*=.96-.25*wet+.055*bedding;col.b*=1-.20*wet+.031*bedding;}
 if(y>-14){
  coastTour??=paintGinestreTour({Color:col.constructor},true);
  coastTour(col,x,z);
 }
 return clamp(h+.13*v.valley-.10*v.straw+(.09*rows-.07)*v.grove);
}
// The survey supplies the watershed and the original water boundary. Each
// cape's exposure has its own tilt, hard bed and cutback to match the coastal
// views from the fictional road.
const capeProfiles=[
 // rotation, shore uplift, crest cap, two dip components, weathered stone
 [.37,.11,.84,.22,-.11,0x807665],
 [.09,.22,.69,-.12,-.24,0x857666],
 [-.49,.30,.92,.27,.16,0x74766a],
 [2.74,.15,.87,.14,.25,0x817462],
 [2.93,.20,.76,-.21,.17,0x8a816d]
];

// Short packets of sandstone and pelite. Each has a different thickness,
// position along strike, and reach. An exposed bed dies into more weakly
// cemented rock or is removed by a transverse gully.
const capeBeds=[
 [[.15,.09,.17,.25],[.36,.13,.52,.31],[.59,.067,.78,.14]],
 [[.09,.052,.27,.21],[.28,.11,.58,.35],[.53,.19,.28,.18],[.76,.085,.72,.20]],
 [[.13,.13,.75,.26],[.43,.065,.29,.24],[.61,.14,.49,.22],[.82,.049,.21,.12]],
 [[.14,.06,.34,.26],[.41,.16,.27,.23],[.67,.097,.70,.24]],
 [[.19,.08,.24,.20],[.39,.154,.58,.32],[.63,.059,.40,.17],[.82,.086,.74,.16]]
];

export function makeGinestreCape(T,{cx,cz,w,d,height,id,sea=-17,material}){
 const [W,H]=DEM_GRID,idx=Math.max(0,[2,16,4,5,11].indexOf(id)),start=idx*W*H,scale=DEM_SCALES[idx];
 const [az,shelf,crown,dipX,dipZ,rockColor]=capeProfiles[idx],ct=Math.cos(az),st=Math.sin(az),beds=capeBeds[idx];
 const pos=[],col=[],uv=[],geology=[],ind=[];
 const get=(i,j)=>DEM[start+Math.min(W-1,Math.max(0,i))+W*Math.min(H-1,Math.max(0,j))]*scale;
 let hi=1;for(let j=0;j<H;j++)for(let i=0;i<W;i++)hi=Math.max(hi,get(i,j));
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const u=i/(W-1),v=j/(H-1),dx=(u-.5)*w*2,dz=(v-.5)*d*2,x=cx+ct*dx+st*dz,z=cz-st*dx+ct*dz;
  const raw=get(i,j)/hi,cutoff=smooth(0,.078,Math.min(u,1-u))*smooth(0,.105,Math.min(v,1-v));
  const westernFace=1-smooth(.40,.74,u),approachFace=1-smooth(.42,.83,v);
  const surf=clamp(.69*westernFace+.47*approachFace);
  const weak=noise(dx*.021+id*2,dz*.033+7.4);
  const gorge=1-smooth(.05,.30,Math.abs(.5-noise(dx*.018+id,dz*.0084+weak*.38)));
  const strike=clamp(.17+.39*u+.51*v);
  const fracture=.55*noise(dx*.025+6.2*v,dz*.008+id)+.45*noise(dx*.009-id,dz*.019+weak);
  const cut=smooth(.50,.78,fracture)*(.36+.64*gorge);
  const dip=clamp(raw+(dipX*dx+dipZ*dz)/height*.48+.14*(fracture-.50));
  let recessedBed=0;
  for(const [elevation,thickness,centre,extent] of beds){
   const edge=1-smooth(extent*.48,extent,Math.abs(strike-centre));
   const section=1-smooth(thickness*.22,thickness*.73,Math.abs(dip-elevation));
   recessedBed=Math.max(recessedBed,edge*section);
  }
  // Marine erosion cuts short faces at the foot of the headland while the
  // intervening ledges stand above the inlet. Cross-cutting gullies interrupt
  // the ledge and carry the fallen debris down to the shore.
  const alive=smooth(.012,.098,raw);
  const baseShelf=alive*(1-smooth(.23,.61,raw))*surf*(.44+.56*weak)*(1-.66*cut);
  const wash=alive*(1-smooth(.59,.96,raw))*(.25+.75*surf)*(.57*gorge+.48*cut);
  const debris=alive*(1-smooth(.12,.28,raw))*gorge*.047*surf;
  const eroded=alive*(1-smooth(.61,.89,raw))*recessedBed*surf*(.027+.058*cut);
  const cap=Math.max(0,raw-crown);
  const terrace=raw+shelf*baseShelf-(.084+.017*idx)*wash-cap*smooth(0,.15,cap)*.84+debris-eroded;
  const y=sea-1.7+height*cutoff*Math.max(0,terrace);
  pos.push(x,y,z);uv.push(x*.025+y*.008,z*.026+y*.013);
  const pelite=recessedBed*(.48+.47*cut)*(1-smooth(.64,.90,raw));
  geology.push(0,pelite,clamp(cut*.69+gorge*.28));
  if(i+1<W&&j+1<H&&get(i,j)+get(i+1,j)+get(i,j+1)+get(i+1,j+1)>0){
   const k=j*W+i;
   if((i+j)&1)ind.push(k,k+W,k+1,k+1,k+W,k+W+1);
   else ind.push(k,k+W,k+W+1,k,k+W+1,k+1);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();
 const nor=g.attributes.normal,c=new T.Color(),stone=new T.Color(rockColor),silt=new T.Color(0x5b584c),shadow=new T.Color(0x293c33),scrub=new T.Color(0x435b35),straw=new T.Color(0x847c56);
 for(let i=0;i<nor.count;i++){
  const p=i*3,x=pos[p],y=pos[p+1],z=pos[p+2],slope=1.-Math.abs(nor.getY(i));
  const coast=smooth(sea+.2,sea+6,y)*(1-smooth(sea+12,sea+46,y));
  const canopy=noise(x*.011+id,z*.0097),crannies=noise(x*.024,z*.018+id);
  const scoured=geology[p+2];
  const limestone=smooth(.075,.42,slope+.17*(crannies-.55)+.14*(scoured-.35));
  const rock=Math.max(limestone,coast*(.37+.54*canopy));
  const scrubTone=smooth(.33,.73,.67*canopy+.33*crannies),shelter=smooth(.48,.83,crannies)*(1-rock);
  c.copy(scrub).lerp(straw,scrubTone*.63).lerp(shadow,.48*shelter).lerp(stone,rock);
  c.lerp(silt,rock*clamp(.50*geology[p+1]+.39*scoured));
  c.multiplyScalar(.84+.26*crannies);
  col.push(c.r,c.g,c.b);geology[p]=rock;
 }
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('capeGeology',new T.Float32BufferAttribute(geology,3));g.computeBoundingSphere();
 const mat=material||new T.MeshStandardMaterial({vertexColors:true,roughness:.99,envMapIntensity:.30,side:T.DoubleSide});
 const o=new T.Mesh(g,mat);o.name='Distant limestone headland';o.userData.geography='asymmetric-bedded-cape-'+id;return o;
}

// This 20 m aerial capture spans real ledges. Short exposed beds and recessed
// gullies control colour and shape together.
export function paintGinestreCapes(mat,rockMap,surfaceMap) {
 mat.userData.capeSurfaceSources={albedo:rockMap.name,relief:surfaceMap?.name??null};
 mat.customProgramCacheKey=()=>surfaceMap?'ginestre-macigno-pbr':'ginestre-macigno';
 mat.onBeforeCompile=s=>{
  s.uniforms.capeRock={value:rockMap};
  if(surfaceMap)s.uniforms.capeSurface={value:surfaceMap};
  s.vertexShader=s.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec3 capeGeology;varying vec3 capeBed,capePoint,capeNormal;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ncapePoint=(modelMatrix*vec4(position,1.)).xyz;capeNormal=mat3(modelMatrix)*normal;capeBed=capeGeology;');
  s.fragmentShader=s.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec3 capeBed,capePoint,capeNormal;uniform sampler2D capeRock;
    ${surfaceMap?`uniform sampler2D capeSurface;
    vec3 capeTangentRelief(vec3 normal,vec3 pos,vec2 uv,vec2 relief){
      vec3 x=dFdx(pos),y=dFdy(pos);
      vec2 u=dFdx(uv),v=dFdy(uv);
      vec3 a=cross(y,normal),b=cross(normal,x);
      vec3 t=a*u.x+b*v.x,bt=a*u.y+b*v.y;
      return (t*relief.x+bt*relief.y)*inversesqrt(max(.0000001,max(dot(t,t),dot(bt,bt))));
    }`:''}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 side=normalize(capeNormal),w=pow(abs(side),vec3(4.));
    w/=max(.001,w.x+w.y+w.z);
    vec3 p=capePoint*.045;
    vec2 capeX=p.zy+vec2(.19,.52),capeY=p.xz,capeZ=p.xy+vec2(.51,.81);
    vec3 m=w.x*texture2D(capeRock,capeX).rgb+
      w.y*texture2D(capeRock,capeY).rgb+w.z*texture2D(capeRock,capeZ).rgb;
    float stone=dot(m,vec3(.2126,.7152,.0722));
    float outcrop=max(smoothstep(.19,.85,capeBed.x),smoothstep(.23,.59,1.-side.y));
    float washed=smoothstep(-16.9,-11.2,capePoint.y);
    float wetFoot=outcrop*(1.-smoothstep(-16.4,-13.0+1.7*capeBed.z,capePoint.y));
    // Break up the pale coastal faces with metre-scale grain and the broad
    // recesses of tilted, discontinuous sandstone and shale packages.
    vec2 outcropUV=vec2(.87*capePoint.x-.49*capePoint.z,.49*capePoint.x+.87*capePoint.z);
    // Keep the half-metre crust and the larger tilted unit in register
    // through the vertical sea cliffs. A plan view collapses to a stripe
    // below a projecting bed if its top and bottom share the same XZ.
    vec3 oblique=vec3(outcropUV.x,1.27*capePoint.y+.21*outcropUV.x,outcropUV.y);
    vec3 axis=vec3(.87*side.x-.49*side.z,side.y,.49*side.x+.87*side.z);
    vec3 sw=pow(abs(axis),vec3(4.));
    sw/=max(.001,sw.x+sw.y+sw.z);
    vec3 fracture=sw.x*texture2D(capeRock,oblique.zy/58.).rgb+
      sw.y*texture2D(capeRock,oblique.xz/71.).rgb+
      sw.z*texture2D(capeRock,oblique.xy/51.).rgb;
    float ledge=dot(fracture,vec3(.213,.715,.072));
    // The shore survey contains bright salt and lichen. Normalise in
    // linear colour after the sampler's sRGB conversion. The old upper
    // knee (.29) saturated even an averaged mip on the pale seaward slopes.
    float grains=smoothstep(.26,.69,.61*stone+.39*ledge);
    vec3 matrix=mix(vec3(.63,.56,.50),vec3(1.22,1.13,.97),grains);
    matrix*=mix(.57,1.12,smoothstep(.22,.65,ledge))*(1.-.36*capeBed.y);
    // The vegetation break occurs at ledges, not at a fixed elevation.
    // Use the tilted bedding plane for the broad gullies and preserve the
    // seaward wet rock strip below the first line of maquis.
    vec3 gullies=vec3(oblique.x+oblique.y*.38,oblique.y-.47*oblique.z,oblique.z);
    vec3 capeExposure=sw.x*texture2D(capeRock,gullies.zy/vec2(106.,78.)+vec2(.17,.35)).rgb+
      sw.y*texture2D(capeRock,gullies.xz/vec2(136.,115.)+vec2(.31,.23)).rgb+
      sw.z*texture2D(capeRock,gullies.xy/vec2(153.,93.)+vec2(.83,.12)).rgb;
    float limestone=dot(capeExposure,vec3(.213,.715,.072));
    float colony=.44*limestone+.33*ledge+.23*stone;
    float cover=smoothstep(-11.,14.,capePoint.y)*(1.-smoothstep(.42,.60,colony+.047*outcrop));
    matrix*=.68+.50*smoothstep(.25,.72,limestone);
    vec3 maquis=mix(vec3(.22,.39,.27),vec3(.61,.70,.42),smoothstep(.26,.61,stone));
    matrix=mix(matrix,maquis,cover*(.93-.66*smoothstep(.16,.67,1.-side.y)));
    // Even the crown of a spur has photographed surface variation. The old
    // 100% override by vertex tint left metre-sized triangles of flat colour.
    float parched=smoothstep(.29,.68,.54*stone+.46*ledge);
    vec3 turf=mix(vec3(.27,.39,.28),vec3(1.24,1.23,1.04),parched);
    diffuseColor.rgb*=mix(turf,matrix,outcrop*washed);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.61,.65,.62),wetFoot*(.57+.32*smoothstep(.24,.73,capeBed.y)));
    ${surfaceMap?`vec3 packedX=texture2D(capeSurface,capeX).rgb;
    vec3 packedY=texture2D(capeSurface,capeY).rgb;
    vec3 packedZ=texture2D(capeSurface,capeZ).rgb;`:''}
   `)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    ${surfaceMap?'roughnessFactor=mix(roughnessFactor,.79+.20*dot(w,vec3(packedX.b,packedY.b,packedZ.b)),outcrop);':''}
    roughnessFactor=mix(roughnessFactor,.85,.45*wetFoot);`);
  if(surfaceMap)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 relief=w.x*capeTangentRelief(normal,-vViewPosition,capeX,packedX.rg*2.-1.)
               +w.y*capeTangentRelief(normal,-vViewPosition,capeY,packedY.rg*2.-1.)
               +w.z*capeTangentRelief(normal,-vViewPosition,capeZ,packedZ.rg*2.-1.);
    normal=normalize(normal+(.32+.52*outcrop)*(1.-smoothstep(1020.,2470.,length(vViewPosition)))*relief);`);
 };
 mat.needsUpdate=true;
}
function newData(){return {p:[],c:[],u:[],i:[]};}
function V(g,x,y,z,c,sh=1){let k=g.p.length/3;g.p.push(x,y,z);g.c.push(c.r*sh,c.g*sh,c.b*sh);g.u.push(x*.37+y*.043,z*.32+y*.23);return k;}
function tri(g,a,b,c){g.i.push(a,b,c);}
function quad(g,a,b,c,d){tri(g,a,c,b);tri(g,b,c,d);}
function seal(T,parent,tag,g,mat){
 if(!g.i.length)return;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(g.p,3));geo.setAttribute('color',new T.Float32BufferAttribute(g.c,3));geo.setAttribute('uv',new T.Float32BufferAttribute(g.u,2));geo.setIndex(g.i);geo.computeVertexNormals();geo.computeBoundingSphere();const o=new T.Mesh(geo,mat);o.name='Ginestre / '+tag;o.receiveShadow=true;o.castShadow=false;parent.add(o);return o;
}
const plots=[{name:'Fasce degli Ulivi / west-facing terraces',center:763,side:-1,stationWidth:157,tiers:[15.4,24.2,34.0,45.3],seed:81923},
 {name:'Campo Alto / olive farm and lane',center:1759,side:-1,stationWidth:132,tiers:[14.7,23.6,34.4],seed:49784}];
const rig=(track,s,d)=>{const p=track.sample(s);return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d];};
// Each hillside parcel replaces the mown-looking roadside slope with a different
// land use and a readable low-to-high cross-section. Station zero is the coast start.
const roadsideLots=[
 {name:'Casa dei Pescatori / stone gardens',start:-17,end:116,side:1,tiers:[11.8,22.7,36.8],crop:'olive',seed:216990},
 {name:'Costa della Vigna / vineyard benches',start:113,end:242,side:1,tiers:[12.8,20.5,29.6,42.6],crop:'vine',seed:49183},
 {name:'Balze / olive terraces',start:244,end:390,side:1,tiers:[14.8,26.4,40.8],crop:'olive',seed:50247},
 {name:'Tornanti / abandoned terraces',start:903,end:1042,side:-1,tiers:[12.9,22.4,35.9,50.6],crop:'scrub',seed:533149}
];

export function isCoastalPlantingParcel(s,lateral,length){
 if(s>length-17)s-=length;
 return roadsideLots.some(p=>s>p.start&&s<p.end&&lateral*p.side>p.tiers[0]-1.8&&lateral*p.side<p.tiers.at(-1)+5);
}

function dressRoadsideParcels(T,group,{track,Y,keep,plant,vine,stoneMat,pathMat,blossomMat,terraceSafe}){
 const activities=[],fieldPaint=[0x786e4f,0x7b7a57,0x72694b,0x74664e].map(c=>new T.Color(c));
 const wetLichen=new T.Color(0x585b4f),timber=new T.Color(0x68513a),metal=new T.Color(0x63655b),soil=new T.Color();
 for(const [lotIndex,plot] of roadsideLots.entries()){
  const rd=seed(plot.seed),stone=stoneBuffer(),beds=newData(),access=newData();
  const mid=(plot.start+plot.end)*.5;
  let vines=0,olives=0,wallMetres=0,scrub=0;
  const local=(s,d)=>rig(track,s,plot.side*d);
  const inset=(s,i)=>plot.tiers[i]+1.35*Math.sin((s-mid)*.037+.83*i)+.57*Math.sin((s-mid)*.109+i*.71);
  const gate=i=>plot.start+18+i*8+8*Math.sin(lotIndex*.6+i*.35);
  const breakAt=(s,i)=>Math.abs(s-gate(i))<2.4||lotIndex===0&&s>64&&s<91&&i<2||
   plot.crop==='scrub'&&noise(s*.061,i*1.23)<.28;
  const riseAt=(s,i)=>(.75+.26*(i%2)+.35*noise(s*.055,i*.24+lotIndex*3)+.23*(i>0))*(plot.crop==='scrub'?.84:1);
  const sample=(s,d)=>{const [x,z]=local(s,d);return {x,z,y:Y(x,z)};};
  for(let tier=0;tier<plot.tiers.length;tier++){
   const first=plot.start+4*tier,last=plot.end-3*(tier%3),row=plot.crop==='vine'&&tier<3;
   const ridge=(s)=>inset(s,tier),height=s=>riseAt(s,tier);
   function wallAt(s){
    const [x,z]=local(s,ridge(s));
    return !breakAt(s,tier)&&keep(x,z,1.4)&&(plot.crop!=='scrub'||terraceSafe(x,z));
   }
   // Keep the orchard and path fixtures on the same deterministic random sequence.
   for(let course=0;course<3;course++)for(let s=first+course*.26;s<last;){
    const next=Math.min(last,s+.39+rd()*.62);
    if(wallAt((s+next)*.5)){for(let n=0;n<7;n++)rd();if(course===0)wallMetres+=next-s;}
    s=next;
   }
   rubbleFace(T,stone,{start:first,end:last,pitch:.70,height:1.18,rows:3,seed:plot.seed+tier*239,backed:true,keep:wallAt,heightAt:s=>height(s)+.15,
    point:(s,h,relief)=>{
     const d=ridge(s)+.086+.16*h,face=sample(s,d-relief),back=sample(s,d+.45);
     const seat=Math.min(face.y,back.y)-.15;
     return [face.x,seat+(height(s)+.15)*h,face.z];
    }});
   let previous=null;
   // Weathered soil along each stone edge. The outer sides sink back into the
   // rendered bank and the cropped strips are planted on that same surface.
   for(let s=first;s<=last;s+=1.62){
    const d=ridge(s),[x,z]=local(s,d+.50);
    if(breakAt(s,tier)||!keep(x,z,1.4)){previous=null;continue;}
    const rowVerts=[];
    for(const [k,dx] of [.35,.74,1.58,2.48,3.65,4.40,5.05].entries()){
     const p=sample(s,d+dx),crest=height(s)*.79*(1-smooth(.55,5.07,dx)),bare=smooth(.22,.75,noise(s*.27+dx*.48,tier*2.9+lotIndex));
     soil.copy(fieldPaint[lotIndex]).lerp(wetLichen,.21*(1-bare));
     soil.multiplyScalar(.88+.32*bare-.10*(k===0||k===6));
     rowVerts.push(V(beds,p.x,p.y+.023+crest,p.z,soil));
    }
    if(previous)for(let j=0;j+1<rowVerts.length;j++)quad(beds,previous[j],previous[j+1],rowVerts[j],rowVerts[j+1]);
    previous=rowVerts;
   }
   if(row){
    let stake=null;
    for(let s=first+2;s<last-1.6;s+=2.18+rd()*.12){
     const d=ridge(s)+4.25,p=sample(s,d);
     if(breakAt(s,tier)||!keep(p.x,p.z,1.15)){stake=null;continue;}
     const k=2.18,face=track.sample(s).yaw,leaf=.77+.31*rd();
     if(rd()>.075){vine(p.x,p.y+.067,p.z,.89+rd()*.4,leaf,1.59+rd()*.31,face,.82+rd()*.21);vines++;}
     if((Math.floor((s-first)/k)%3)===0){
      const top=V(access,p.x+.052,p.y+1.26,p.z,timber),low=V(access,p.x-.04,p.y-.11,p.z,timber);
      const top2=V(access,p.x-.053,p.y+1.24,p.z+.069,timber),low2=V(access,p.x+.047,p.y-.10,p.z-.069,timber);
      quad(access,low,low2,top,top2);
      if(stake&&Math.hypot(p.x-stake.x,p.z-stake.z)<8.6){
       const a=V(access,stake.x,stake.y+1.00,stake.z,metal),b=V(access,p.x,p.y+1.00,p.z,metal);
       const a1=V(access,stake.x,stake.y+1.013,stake.z,metal),b1=V(access,p.x,p.y+1.013,p.z,metal);
       quad(access,a,b,a1,b1);
      }
      stake=p;
     }
    }
   }else if(plot.crop==='olive'){
    for(let s=first+2.6+tier%2*3.1;s<last-2;s+=7+rd()*1.55){
     const [x,z]=local(s,ridge(s)+4.7+rd()*1.65);
     if(!breakAt(s,tier)&&rd()>.12&&plant(x,z,'olive',3.13+rd()*1.35,TAU*rd(),{sx:1.18+rd()*.27,sz:1.14+rd()*.20,tint:0x9aaf94}))olives++;
    }
   }else if(plot.crop==='scrub'){
    // The steep high corner has abandoned courses partly consumed by maquis.
    // Clumps follow collapse patches and damp gullies with bare stone between.
    for(let s=first+3;s<last;s+=7.2+rd()*5.8){
     const d=ridge(s)+2+rd()*6,k=(rd()>.46?5:3);
     for(let j=0;j<k;j++){
      const [x,z]=local(s+(rd()-.5)*8,d+(rd()-.5)*4.8),h=.54+rd()*.95;
      if(plant(x,z,'scrub',h,TAU*rd(),{sx:1.23+rd()*.24,sz:1.09+rd()*.32,tint:j%3===0?0xaeb288:0x809776}))scrub++;
     }
    }
   }
   for(let s=first+1.4;s<last;s+=4.8+rd()*2.4){
    if(rd()<.32)continue;const d=ridge(s)-.65-(rd()*.7),[x,z]=local(s,d);
    if(!breakAt(s,tier)&&plant(x,z,'scrub',.30+rd()*(tier===0?.32:.47),TAU*rd(),{sx:1.12+rd()*.42,sz:1.02+rd()*.37,tint:lotIndex===1?0xaab17f:0x8fa281}))scrub++;
   }
  }
  sealMasonry(T,group,'Ginestre / '+plot.name+' / retaining walls',stone,stoneMat);
  seal(T,group,plot.name+' / tended soil',beds,pathMat);
  seal(T,group,plot.name+' / posts and wires',access,blossomMat);
  activities.push({name:plot.name,range:[plot.start,plot.end],tiers:plot.tiers.length,vines,olives,scrub,wallMetres,
   triangles:(stone.i.length+beds.i.length+access.i.length)/3});
 }
 return activities;
}
// A compact, spatially culled injection: existing shared botanical geometry is reused; geology,
// terrace walls, soft-edged wheel-worn lane and seasonal broom flowers are a few batched draws.
export function dressGinestre(T,parent,{track,bed,coast,plant,vine=()=>{},accept,shoreMaterial,outerReefs=false,terraceSafe=()=>true}){
 const group=new T.Group();group.name='Ginestre / individual coastal habitats';parent.add(group);
 const stoneMat=stoneMaterial(T);
 const pathMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.99,side:T.DoubleSide,envMapIntensity:.33});
 const blossomMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide,envMapIntensity:.35});
 const reefMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide,envMapIntensity:.52});
 // Already loaded local CC0 textures, shared pointers. Never trigger another fetch.
 if(shoreMaterial){shoreMaterial.then(m=>{const tx=m?.userData?.shoreTile;if(tx){reefMat.map=tx;reefMat.color.setScalar(1.24);reefMat.needsUpdate=true;}
 if(m?.userData?.vergeScan?.map){pathMat.map=m.userData.vergeScan.map;pathMat.color.setScalar(1.48);pathMat.needsUpdate=true;}}).catch(()=>{});}
 const head=new T.Color(),stats={plots:[],cliffGroups:0,tidalFans:0,grovePlants:0,hedgePlants:0,broomPlants:0,wallsM:0,triangles:0,meshes:0},Y=bed,keep=(x,z,r=1)=>accept(x,z,r);
 stats.roadsideLots=dressRoadsideParcels(T,group,{track,Y,keep,plant,vine,stoneMat,pathMat,blossomMat,terraceSafe});
 const shoreRnd=seed(179043);
 // Salt-pruned vegetation survives in pockets on the open seaward side.
 // Leave long gaps at the belvedere and retain the sightline to the water.
 for(const [station,extent,width] of [[53,41,13.6],[176,58,11.4],[257,44,13.8],[340,32,12.4],[397,38,16.1]]){
  for(let n=0;n<24;n++){
   const s=station+(shoreRnd()-.5)*extent,d=-width+(shoreRnd()-.5)*7+(n%3)*.46;
   const [x,z]=rig(track,s,d);
   if(x<coast(z)+5||!keep(x,z,1.45))continue;
   if(plant(x,z,'scrub',.26+shoreRnd()*.53,TAU*shoreRnd(),{sx:1.67,sz:1.20,tint:n%4===0?0xb9aa70:0x8e9d82}))stats.hedgePlants++;
  }
 }
 const tracksafe=(x,z,r=1)=>{if(!track.project)return true;let p=track.project(x,z);return Math.abs(p.lateral)>track.width+r;};
 for(const plot of plots){
  const rd=seed(plot.seed),reach=plot.stationWidth/2,bf=stoneBuffer(),lane=newData(),side=plot.side;
  const local=(s,d)=>rig(track,s,side*d);const here=(s,ti)=>plot.tiers[ti]+.86*Math.sin((s-plot.center)*.035+ti*.47)+.47*Math.sin((s-plot.center)*.076+ti*.86);
  for(let t=0;t<plot.tiers.length;t++){
   const lo=plot.center-reach+(t%3)*3.6,hi=plot.center+reach-(t%2)*7,slice=(s)=>{const d=here(s,t),[x,z]=local(s,d);let ground=Y(x,z);return{x,z,g:ground,d};};
   const opens=s=>Math.abs(s-(plot.center-reach+19+t*4))>2.1;
   const wallAt=s=>{const q=slice(s);return opens(s)&&keep(q.x,q.z,2.2);};
   const height=s=>{
    const collapsed=(.7+.3*Math.cos(s*.51))*Math.max(0,1-Math.abs(s-(plot.center+24-3*t))/6);
    return .49+.40*noise(s*.077,t*3)+.12*(t%2)-.33*collapsed;
   };
   for(let s=lo;s<hi;){
    const next=Math.min(hi,s+.61+rd()*.78);
    if(wallAt((s+next)*.5)){for(let n=0;n<13;n++)rd();stats.wallsM+=next-s;}
    s=next;
   }
   rubbleFace(T,bf,{start:lo,end:hi,pitch:.82,height:.90,rows:2,seed:plot.seed+t*311,backed:true,keep:wallAt,heightAt:s=>height(s)+.14,
    point:(s,h,relief)=>{
     const [x,z]=local(s,here(s,t)+.076+.18*h-relief);
     return [x,Y(x,z)-.14+(height(s)+.14)*h,z];
    }});
   // Traditional planting has a rough spacing and gaps for foot access; deliberate broad orchard crowns.
   for(let s=lo+3.5+t%2*4;s<hi-2;s+=8.3+rd()*2.7){
    if(rd()<.17||Math.abs(s-(plot.center-reach+19+t*4))<4)continue;const dev=here(s,t)+3+rd()*1.8,[x,z]=local(s+(rd()-.5)*1.9,dev),size=3.3+rd()*1.62;
    if(!keep(x,z,3.6))continue;let v=plant(x,z,'olive',size,rd()*TAU,{sx:1.22+.21*rd(),sz:1.09+.28*rd(),tint:0xb6c7a9});if(v!==false)stats.grovePlants++;
   }
  }
  // A forked, two-rut path crosses rows only through the open gates, disappearing in the grove.
  for(let fork=0;fork<2;fork++){
   const cross=[-1,-.80,-.57,-.29,0,.29,.58,.79,1],cSoil=new T.Color(0x927b59),cWorn=new T.Color(0xb3a07a),cHerb=new T.Color(0x717957),n=fork?42:92;
   let last=null;
   for(let k=0;k<=n;k++){
    const u=k/n,ss=fork?plot.center-reach+33+u*57:plot.center-reach+9+u*(plot.stationWidth-12),dd=fork?24+u*15+3*Math.sin(u*3.8):13.55+9*Math.sin(Math.min(1,u*1.58)*Math.PI*.72)+.9*Math.sin(u*6.4);
    const [cx,cz]=local(ss,dd),br=C=>{let f=smooth(0,.065,u)*(1-smooth(.91,1,u));return Math.max(.04,f*C);};
    if(!keep(cx,cz,.81)){last=null;continue;}const row=[];
    for(let j=0;j<cross.length;j++){
     const u0=cross[j],offset=u0*br(1.46+.22*noise(ss*.29,dd)),[x,z]=local(ss,dd+offset),brow=.018+.016*(1-u0*u0);let w=Math.max(0,1-Math.abs(Math.abs(u0)-.56)*4.6);head.copy(cHerb).lerp(cSoil,.36+.29*(1-Math.abs(u0))).lerp(cWorn,.40+w*.53).multiplyScalar(.91+.14*noise(x*1.23,z*1.7));
     row.push(V(lane,x,Y(x,z)+brow,z,head));
    }if(last)for(let j=0;j+1<row.length;j++)quad(lane,last[j],last[j+1],row[j],row[j+1]);last=row;
   }
  }
  const go=sealMasonry(T,group,'Ginestre / '+plot.name+' / dry-set stone',bf,stoneMat),la=seal(T,group,plot.name+' / forked access lane',lane,pathMat);if(go)stats.meshes++;if(la)stats.meshes++;
  stats.plots.push({name:plot.name,station:plot.center,tiers:plot.tiers.length});stats.triangles+=(bf.i.length+lane.i.length)/3;
 }
 // Interlocking rock beds with true strandline parallax. Only at authored coves, not an even scatter
 // around the racing loop. Dark barnacle/algal wet zone sits at actual sea elevation (-17m).
 const rf=newData(),rd=seed(0x91cee),cA=new T.Color(0x635e58),cB=new T.Color(0xb7a18a),cWet=new T.Color(0x344946),marine=new T.Color();
 const swatches=[[-221,32,4.6],[-113,52,5.9],[33,38,8.2],[112,45,5.2],[233,33,7.3],[392,53,6.5]];
 for(const [zc,along,rise] of swatches){
  if(outerReefs&&(zc===-113||zc===112))continue;
  const count=7+(rd()*5|0);
  for(let m=0;m<count;m++){const cz=zc+(rd()-.5)*along*1.75,cx=coast(cz)-14-rd()*15,len=(5+rd()*10)*(m<3?1.35:1),depth=2.1+rd()*4.2,rh=(2+rd()*rise)*(.8+.2*Math.cos(m*.6));
   if(!tracksafe(cx,cz,11))continue;const angle=.20+.42*rd(),ct=Math.cos(angle),st=Math.sin(angle),start=rf.p.length/3,N=11,Q=4;
   for(let j=0;j<=Q;j++)for(let i=0;i<N;i++){
    const a=i*TAU/N,u=Math.cos(a),v=Math.sin(a),rr=1+.11*Math.sin(i*2.21+.71*m)+.14*noise(m*3.7+i,j*.20),lift=j<=1?1.09:j===2?.96:j===3?.81:.17;
    let xx=depth*u*rr*lift,zz=len*v*rr*lift,x=cx+xx*ct+zz*st,z=cz-xx*st+zz*ct,h=[-3.1,-.5,.52,.83,.91][j],yy=-17+(j<=1?h:rh*h+xx*.15-zz*.051+.24*Math.sin(i*1.71+m));
    marine.copy(cA).lerp(cB,.24+.29*noise(x*.19,z*.13)+.18*(j===4)).lerp(cWet,1-smooth(-17.0,-15.43,yy));V(rf,x,yy,z,marine,(.9+.1*u)*(.94+.085*Math.sin(yy*1.7+.14*x)));
   }for(let j=0;j<Q;j++)for(let i=0;i<N;i++){const k=start+j*N+i,next=start+j*N+(i+1)%N;quad(rf,k,next,k+N,next+N);}for(let i=1;i<N-1;i++)tri(rf,start+Q*N,start+Q*N+i+1,start+Q*N+i);
   stats.tidalFans++;
  }stats.cliffGroups++;
 }
 seal(T,group,'bedded intertidal rock fans',rf,reefMat);stats.meshes++;stats.triangles+=rf.i.length/3;
 // Broom forms windswept irregular thickets in exposed pockets; the bloom is yellow only at tips,
 // never a sheet of coloured lawn or a row of identical bushes.
 const fl=newData(),r3=seed(34987),sw=new T.Color(0x61633a),gold=new T.Color(0xc5a74b),gold2=new T.Color(0xd9bd64);
 for(const [s0,d0,extent,k]of [[123,12.5,28,0],[212,14,47,0],[316,-12.8,27,0],[525,13.4,48,0],[925,16,51,1],[1167,-16.8,48,1],[1924,14.8,32,0],[2276,-12.5,35,0]]){
  for(let n=0;n<(k?16:23);n++){
   const s=s0+(r3()-.5)*extent,side=Math.sign(d0),d=d0+(r3()-.5)*4.8+side*1.0*Math.sin((s-s0)*.20),[x,z]=rig(track,s,d);
   if(x<coast(z)+4.2||!keep(x,z,1.65))continue;const h=(k?.77:.58)+r3()*.59,y=Y(x,z);
   if(plant(x,z,'scrub',h,TAU*r3(),{sx:1.5+.4*r3(),sz:1.15+.3*r3(),tint:k?0x889c6a:0xb3a266})===false)continue;stats.hedgePlants++;if(k||r3()>.78)continue;
   stats.broomPlants++;
   for(let sprig=0;sprig<9;sprig++){
    const a=r3()*TAU,water=r3()*.41+.10,m=h*(.35+.29*r3()),bx=x+Math.cos(a)*water*h*.83,bz=z+Math.sin(a)*water*h*.78,dip=.08+r3()*.15,hh=h*(.60+.31*r3()),tx=bx+Math.cos(a)*dip,tz=bz+Math.sin(a)*dip*.8;
    const b=V(fl,bx,y+hh-.21*h,bz,sw),w=.011+.008*r3(),l=V(fl,bx+w,y+hh-.21*h,bz,sw),t=V(fl,tx,y+hh,tz,sw);tri(fl,b,l,t);
    for(let j=0;j<3;j++){const f=.44+.18*j+ .09*r3(),cf=r3()>.44?gold:gold2,xx=lerp(bx,tx,f),zz=lerp(bz,tz,f),yy=y+hh-.21*h*(1-f),ww=(.021+.016*r3())*h,spin=a+r3();
     const i0=V(fl,xx-ww*.7*Math.cos(spin),yy-.018,zz-ww*.7*Math.sin(spin),cf,.76),i1=V(fl,xx+ww*Math.cos(spin),yy+.007,zz+ww*Math.sin(spin),cf),i2=V(fl,xx-.31*ww,yy+.043*h,zz+.41*ww,cf,1.04);tri(fl,i0,i1,i2);}
   }
  }
 }seal(T,group,'wind-sheltered broom flowers',fl,blossomMat);stats.meshes++;stats.triangles+=fl.i.length/3;
 return stats;
}

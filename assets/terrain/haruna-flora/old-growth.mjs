import {registerTrunks} from '../../../src/world/solid-trunks.mjs';
// Woodland compartments above the eastern cut and along the west return.
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {forestStemIndex} from '../forest-habitat.mjs';
import {shadeHarunaCanopy} from '../haruna-cedar.mjs';
import {noteCanopy} from '../../../src/render/ground-cover.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {standTransitions} from '../../../src/world/stand-transition.mjs';
import {clearHarunaPlanting} from './reserves.mjs';
import {harunaDrainageClear} from '../haruna-drainage.mjs';
import {loadHarunaBroadleaf,loadHarunaNeedles,tintHarunaShoots} from './models.mjs';
import {switchbackChutes,switchbackGroves,switchbackShelves} from './switchback-woods.mjs';
import {gorgeGroves,gorgeShelves} from '../haruna-geology/gorge-plan.mjs';
import {westGroves,westToes} from '../haruna-geology/forest-ravine-plan.mjs';
import {eastWood,eastTalus} from '../haruna-geology/east-basin-plan.mjs';
import {hairpinGroves,hairpinTalus} from '../haruna-geology/upper-hairpin-plan.mjs';
import {pineValleyGroves,pineValleyAprons} from '../haruna-geology/pine-valley-plan.mjs';

const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
// Station, signed distance, along-road extent, transverse spread and two
// crown forms. Model order follows the offline packer.
const groves=[
 [2890,-27,33,11,0,1],[2906,19,25,8,0,3],[2941,-42,38,14,1,0],[3018,30,34,17,2,1],
 [3073,-22,29,8,0,3],[3137,25,31,11,2,3],[3157,-20,21,7,1,3],[3200,34,31,9,1,0],
 [3338,-23,26,7,0,2],[3369,28,24,15,1,2],[3436,-36,36,17,1,0],[3487,-20,30,8,0,3],
 [3529,23,34,15,2,3],[3587,-24,36,13,1,0],[3655,29,31,14,2,1],[3705,22,32,9,0,3],
 [3747,34,35,15,1,2],[3782,-19,31,8,3,2],[3815,39,33,14,1,0],[3884,-23,33,8,2,3],
 [3920,23,36,11,2,3],[3946,-21,25,13,1,0],[3995,20,29,11,0,3],[4032,29,35,13,1,2],
];
// Contact bands back into the native cut. The low toe goes at an adjacent
// silt pocket and never fills the existing roadside drainage channel.
const rockShelves=[
 [2890,-25,5.9,2.4,1.58],[2927,-28,5.7,2.3,2.34],[2954,-38,7.2,3.4,2.9],
 [3035,27,4.6,2.0,1.92],[3146,-18,4.2,2.2,1.43],[3166,-24,7.2,2.9,2.4],[3187,-31,6.4,3.0,2.65],
 [3335,-20,5.4,2.3,1.65],[3364,-29,6.1,2.9,2.8],[3439,-26,6.2,2.7,2.8],[3483,-24,5.7,2.6,2.27],
 [3498,-34,8.2,3.0,3.16],[3505,-44,7.7,3.1,2.83],
 [3533,25,6.0,2.7,2.08],[3686,23,5.9,2.3,2.16],[3719,27,6.6,2.7,2.74],[3748,35,7.3,3.0,2.26],
 [3913,24,5.2,2.2,2.13],[3964,28,5.5,2.85,2.55],[4010,25,6.9,2.6,2.42],
];
// These collars start above the uphill end of each existing chute, with
// rock on the flanks and wet leaves on its protected inside bank.
const chuteHeads=[
 [2875,-1,21.3,3.9],[2919.1,-1,23.1,-4.6],[3779.3,-1,22.8,3.5],
];
const young=[5.3,14.2,8.6,2.2];
const mature=[10.7,22.0,16.9,5.2];
const stemColors=[0xcdb8a1,0xd8c4ae,0xbfb6a7,0xc2b49e];
const sprigColors=[0xc9d5b2,0xb8c9b7,0xd1d9ac,0xd6ddb3];
const tags=['juvenile sugi','older sugi','mizunara oak','shade maple','andesite seam','andesite toe','leaf-litter apron'];

function pointAt(track,s,d){
 const p=track.sample(s);
 return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d,p.y];
}
function gradeAt(ground,x,z,r){
 return [(ground(x+r,z)-ground(x-r,z))/(2*r),(ground(x,z+r)-ground(x,z-r))/(2*r)];
}
function rootAt(ground,x,z,r){
 return Math.min(ground(x,z),ground(x+r,z),ground(x-r,z),ground(x,z+r),ground(x,z-r));
}

export function planHarunaWoodlandCloses(track,ground,datum,stems,low=false){
 const positions=[],stone=[],duff=[],taken=forestStemIndex();
 for(const [x,,z,h] of stems)taken.add(x,z,Math.min(3.3,1.93+.048*h));
 function plantGroves(groups,rng,reach){
  const [start,end]=reach||[];
  for(const [station,offset,span,spread,dominant,mixed] of groups){
   for(let i=0;i<19;i++){
    const s=station+(.62*Math.cos(i*2.39996)+(rng()-.5)*.5)*span;
    const shelter=i%4!==0;
    const d=offset+(.77*Math.sin(i*2.39996)+(rng()-.5)*.46)*spread;
    const k=shelter?dominant:mixed;
    const height=mix(young[k],mature[k],rng()**.87);
    const aspect=mix(.78,1.02,rng()),angle=tau*rng(),tint=mix(.84,1.06,rng());
    if(i>13&&i%4!==1||low&&i%4===3&&k===3)continue;
    if(reach&&(s<start||s>=end))continue;
    const [x,z,roadY]=pointAt(track,s,d);
    const distance=datum.near(x,z).d;
    const near=reach?track.project(x,z).s:s;
    if(reach&&(near<start||near>=end))continue;
    if(distance<track.width+4.7+height*aspect*.31 || !clearHarunaPlanting(s,d,1.9+height*.27))continue;
    const y=ground(x,z),[dx,dz]=gradeAt(ground,x,z,1.2);
    const grade=Math.hypot(dx,dz);
    if(y-roadY<(reach?-27:-4)||y-roadY>(reach?78:55)||grade>(k===3?1.29:.99))continue;
    const concave=(ground(x-2,z)+ground(x+2,z)+ground(x,z-2)+ground(x,z+2))*.25-y;
    if(k===3&&grade>.86&&concave<-.16)continue;
    const root=rootAt(ground,x,z,Math.min(.55,.07*height));
    if(reach&&y-root>.78)continue;
    if(!taken.add(x,z,(k===3?1.45:2.66)+.099*height))continue;
    positions.push({kind:k,x,z,s,y:root-.032,angle,scale:[height*aspect,height,height*aspect],tint});
   }
  }
 }
 function layShelves(groups,rng,upper){
  for(const [i,[s,d,width,depth,height]] of groups.entries()){
   const [x,z,y0]=pointAt(track,s,d);
   const y=ground(x,z),[dx,dz]=gradeAt(ground,x,z,1.8);
   const slope=Math.hypot(dx,dz);
   if(slope<.2||slope>1.94||y<y0-1.0||!clearHarunaPlanting(s,d,width*.53))continue;
   const angle=Math.atan2(dx,dz)+.17*Math.sin(s*.79);
   const side=Math.sign(d),tint=mix(.71,.95,rng());
   stone.push({kind:4+i%2,s,x,y,z,angle,scale:[width,height,depth],tint});
   if(upper?i%3===0:s<2980||s>3670&&s<3755){
    // Smaller angular chips trail from the exposed bed into the bank.
    // A downhill placement keeps the larger contact tied to the colluvium.
    const phase=s*.37,ux=dx/slope,uz=dz/slope;
    for(let j=0;j<4;j++){
     const run=2.25+.96*j,pebble=.60+1.23*(1-j*.19)*Math.abs(Math.cos(phase+j*2.71));
     const scatter=2.4*Math.sin(phase+j*2.39996);
     const px=x-run*ux-scatter*uz,pz=z-run*uz+scatter*ux;
     if(datum.near(px,pz).d<track.width+6.4)continue;
     stone.push({kind:4+(i+j)%2,s,x:px,y:ground(px,pz),z:pz,angle:angle+.46*Math.sin(phase+j),
      scale:[pebble,.36+.34*pebble,.60+pebble*.28],tint:tint*.91});
    }
   }
   // Damp pockets lie downslope of the ribs. Both the rail envelope and
   // the receiving drain stay outside the catchment geometry.
   for(const [n,step] of [4.3,6.2,8.8].entries()){
    const ds=s+(n===0?-2:n===1?3.9:1.4)+3.1*(rng()-.5);
    const dd=d-side*step;
    const [px,pz]=pointAt(track,ds,dd);
    const py=ground(px,pz),[a,b]=gradeAt(ground,px,pz,.8);
    if(Math.hypot(a,b)>1.24||datum.near(px,pz).d<track.width+6.4||!clearHarunaPlanting(ds,dd,2.2))continue;
    duff.push({kind:6,s:ds,x:px,y:py,z:pz,angle:angle+.18*(n-1),scale:[2.3+.6*rng(),.54+n*.18,1.55+.73*rng()],tint:.65+.28*rng()});
   }
  }
 }
 function seatChutes(groups){
  for(const [s,side,head,skew] of groups){
   for(const wing of [-1,1]){
    const ds=s+skew+wing*2.6;
    const d=side*(head+2.15);
    const [x,z]=pointAt(track,ds,d);
    const y=ground(x,z);
    const [dx,dz]=gradeAt(ground,x,z,1.0);
    if(!clearHarunaPlanting(ds,d,1.4)||Math.hypot(dx,dz)>1.68)continue;
    stone.push({kind:wing>0?4:5,s:ds,x,y,z,angle:Math.atan2(dx,dz),
     scale:[2.1,.74,1.65],tint:.83});
    const [ax,az]=pointAt(track,ds+wing*.42,d-side*1.77);
    duff.push({kind:6,s:ds,x:ax,y:ground(ax,az),z:az,angle:Math.atan2(dx,dz),
     scale:[1.3,.63,1.77],tint:.84});
   }
  }
 }
 const rng=random(738303);
 plantGroves(groves,rng);
 layShelves(rockShelves,rng,false);
 seatChutes(chuteHeads);
 const upstream=random(902819);
 plantGroves(switchbackGroves,upstream,[180,1540]);
 layShelves(switchbackShelves,upstream,true);
 seatChutes(switchbackChutes);
 const tributary=random(387129);
 plantGroves(gorgeGroves,tributary,[1572,2795]);
 layShelves(gorgeShelves,tributary,true);
 const west=random(118221);
 plantGroves(westGroves,west,[3400,4126]);
 layShelves(westToes,west,true);
 const eastern=random(821679);
 plantGroves(eastWood,eastern,[2817,3385]);
 layShelves(eastTalus,eastern,true);
 const upperHairpin=random(189313);
 plantGroves(hairpinGroves,upperHairpin,[1265,1543]);
 layShelves(hairpinTalus,upperHairpin,true);
 const pineValley=random(109594);
 plantGroves(pineValleyGroves,pineValley,[897,1251]);
 layShelves(pineValleyAprons,pineValley,true);
 // Sunlit mizunara stands occupy the toe of the lower bank. Cooler draws
 // support young sugi with a second maple layer. The 33 m crest is shared
 // by both road legs. Use actual root slope and clearance on either leg.
 const margins=random(9375531);
 const draws=[
  // begin/end chainage, side, exposed rock fraction, canopy height, cedar fraction
  [194,462,-1,.38,12,.57],[512,568,1,.28,10,.32],[645,806,1,.36,11,.54],
  [833,1020,-1,.16,13,.23],[863,1061,1,.26,12,.64],[1090,1162,-1,.27,12,.41],
  [1189,1362,1,.21,13,.15],[1250,1410,-1,.23,12,.47],[1368,1432,1,.34,13,.20],
  [1464,1524,1,.32,10,.54],[1561,1816,-1,.19,13,.26],[1615,1819,1,.25,10,.72],
  [1851,1911,-1,.35,12,.53],[2041,2174,1,.30,11,.66],[2208,2359,-1,.28,12,.46],
  [2501,2679,1,.42,12,.72],[2728,2845,-1,.37,11,.44],[2928,3187,1,.37,11,.51],
  [3345,3567,-1,.29,12,.57],[3600,3732,1,.26,11,.21],[3850,4100,-1,.38,13,.32],
 ];
 for(const [lo,hi,side,bare,rise,sugi] of draws){
  for(let center=lo+6;center<hi;center+=14+14*margins()){
   const conifer=margins()<sugi;
   const seedHeight=rise*(.78+.37*margins());
   const branch=2.7+3.8*margins(),depth=15.1+3.1*margins();
   const scars=margins()<bare;
   const phase=tau*margins();
   for(let i=0;i<11;i++){
    const radial=branch*Math.sqrt(i/4);
    const age=margins(),mixed=margins(),az=phase+2.39996*i;
    const juvenile=i>4&&age<.77;
    const kind=juvenile?3:(mixed<.74?conifer:!conifer)?0:2;
    const h=juvenile?2.4+3.7*age:seedHeight*(.66+.52*age);
    const aspect=(kind===2?.76:1.)*(.92+.34*margins());
    const s=center+Math.sin(az)*radial*1.43;
    const d=side*(depth+Math.cos(az)*radial*.64+(juvenile?-1.2:0.));
    const angle=tau*margins(),tint=.86+.26*margins();
    if(s<lo||s>=hi||scars&&!juvenile||!clearHarunaPlanting(s,d,h*aspect*.36))continue;
    const [x,z,roadY]=pointAt(track,s,d);
    if(datum.near(x,z).d<=track.width+4.7+h*aspect*.31)continue;
    const y=ground(x,z),[a,b]=gradeAt(ground,x,z,1.15);
    const slope=Math.hypot(a,b);
    if(slope>(juvenile?1.37:.86)||y-roadY>9||y-roadY< -6)continue;
    const root=rootAt(ground,x,z,Math.min(.67,h*.076));
    if(y-root>.74||!taken.add(x,z,juvenile?1.95:2.93+.09*h))continue;
    positions.push({kind,x,z,s,y:root-.054,angle,scale:[h*aspect,h,h*aspect],tint});
   }
  }
 }
 // Deciduous coppice grows out of the soil between the lower boulders.
 // These shaded pockets cannot support a mature bole. The open drain and
 // visitor aprons keep their full service clearance on both terrain grids.
 const scrub=random(560651);
 const pockets=[
  [221,461,-1],[570,657,1],[741,822,1],[875,1142,-1],[920,1058,1],
  [1295,1522,1],[1597,1830,-1],[2047,2219,1],[2112,2362,-1],
  [2318,2379,1],[2515,2610,1],[2728,2795,-1],[2990,3150,1],
  [3376,3620,-1],[3736,3812,-1],[3938,4068,1],
 ];
 for(const [first,last,side] of pockets){
  for(let center=first;center<last;center+=12+16*scrub()){
   const band=13.5+2.7*scrub(),age=scrub(),run=4.9+7.6*scrub(),facing=tau*scrub();
   for(let j=0;j<12;j++){
    const s=center+Math.cos(facing+j*2.4)*run*(.47+.56*scrub());
    const d=side*(band+2.6*Math.sin(facing+j*2.4)+scrub()*1.35);
    const h=1.65+1.64*age+1.42*scrub()**2,angle=tau*scrub();
    const w=h*(.84+.41*scrub()),tint=.90+.25*scrub();
    const [x,z,road]=pointAt(track,s,d),height=ground(x,z);
    if(height<road-2.54||height>road+3.12||datum.near(x,z).d<track.width+4.77+.67*w)continue;
    const q=track.project(x,z),r=.63*w;
    if(!clearHarunaPlanting(q.s,q.lateral,r)||!harunaDrainageClear(q.s,q.lateral,r))continue;
    const [u,v]=gradeAt(ground,x,z,.61);
    if(Math.hypot(u,v)>1.21)continue;
    const y=rootAt(ground,x,z,.067*h)-.046;
    if(height-y>.54||!taken.add(x,z,1.08+.13*h))continue;
    positions.push({x,y,z,s,kind:3,scale:[w,h,w],angle,tint,coppice:true});
   }
  }
 }
 return {positions,stone,duff};
}

export function decodeHarunaWoodlandCloses(T,buffer){
 const view=new DataView(buffer),parts=[];
 let cursor=0;
 for(let i=0;i<11;i++){
  if(cursor+4>view.byteLength)throw Error('Incomplete Haruna woodland close pack');
  const n=view.getUint32(cursor,true);
  cursor+=4;
  if(n<12||cursor+n>view.byteLength)throw Error('Invalid Haruna close mesh');
  parts.push(decodeCoastalGeometry(T,buffer.slice(cursor,cursor+n)));
  if(i<8&&i%2)tintHarunaShoots(T,parts[i],view,cursor,i<4);
  cursor+=n;
 }
 if(cursor!==view.byteLength)throw Error('Unexpected Haruna close pack suffix');
 return parts;
}

async function load(T,url){
 const reply=await fetch(url,{signal:AbortSignal.timeout(15000)});
 if(!reply.ok)throw Error('Haruna woodland HTTP '+reply.status);
 const data=await reply.arrayBuffer();
 const bytes=new Uint8Array(data,0,2);
 const raw=bytes[0]===31&&bytes[1]===139?await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():data;
 return decodeHarunaWoodlandCloses(T,raw);
}

function materials(T,maps,low,day,wet){
 const [bark,grain,oak,needles,leaves,bedrock,bedNormal,mulch,mulchSurface,needleNormal]=maps;
 const cedar=new T.MeshStandardMaterial({map:bark,bumpMap:low?null:grain,bumpScale:.081,color:0xe2ccbb,roughness:wet?.84:.98});
 cedar.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    #ifdef USE_INSTANCING
    float boleLength=length(instanceMatrix[1].xyz);
    float barkRepeats=max(1.0,.37*boleLength);
    vMapUv.y*=barkRepeats;
    #ifdef USE_BUMPMAP
    vBumpMapUv.y*=barkRepeats;
    #endif
    #endif`);
 };
 cedar.customProgramCacheKey=()=>'Haruna / world-scaled cedar bark v1';
 const hardwood=new T.MeshStandardMaterial({map:oak,color:0xc4bfb0,roughness:wet?.87:.97});
 const sprigs=[needles,leaves].map((map,i)=>{
  const m=new T.MeshStandardMaterial({map,vertexColors:true,color:i?0xfffaef:0xd8ddc5,side:T.DoubleSide,
    normalMap:i?null:needleNormal,normalScale:new T.Vector2(.53,.53),roughness:wet?.79:.91,
    alphaTest:i?.27:.35,alphaToCoverage:!low,envMapIntensity:.20});
  lightFoliage(T,m,{center:.53,spread:1.94,transmission:i?.41:.22});
  shadeHarunaCanopy(T,m,false,day);
  return m;
 });
 const rock=new T.MeshStandardMaterial({map:bedrock,normalMap:bedNormal,normalScale:new T.Vector2(.83,.83),
  color:0x9c9b92,roughness:wet?.86:.98,envMapIntensity:.19});
 const duff=new T.MeshStandardMaterial({map:mulch,color:wet?0x796b56:0x878273,roughness:wet?.84:.995,
  envMapIntensity:wet?.23:.16});
 if(mulchSurface){
  duff.normalMap=duff.roughnessMap=mulchSurface;
  duff.normalScale.set(.58,.58);
  duff.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
     T.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g','texelRoughness.b'))
    .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace(
     'mapN.xy *= normalScale;','mapN.xy *= normalScale; mapN.z=sqrt(max(0.0,1.0-dot(mapN.xy,mapN.xy)));'));
  };
  duff.customProgramCacheKey=()=>'Haruna / litter RG normal B roughness';
 }
 for(const w of [cedar,hardwood])shadeHarunaCanopy(T,w,true,day);
 return [cedar,sprigs[0],hardwood,sprigs[1],rock,duff];
}

// A bend can place two lanes only 60 m apart. A single 112 m station
// bucket used to promote both banks to full detail whenever one tree
// approached the car. Bin each tree once by distance to its own crown.
// The paired bark and foliage draws share their instance transforms.
export function drawStand(T,root,sites,forms,mats,low,transitions=standTransitions(T)){
 const kind=sites[0].kind;
 const reach=kind===3?93:(low?134:179);
 const wood=mats[kind<2?0:2],leaf=mats[kind<2?1:3];
 const origin=new T.Object3D();
 const rows=sites.map(({x,y,z,scale,angle,tint})=>{
  origin.position.set(x,y,z);
  origin.rotation.set(0,angle,0);
  origin.scale.set(...scale);
  origin.updateMatrix();
  const h=scale[1];
  return {x,z,y:y+h*.56,small:h<4.8,radius:Math.max(scale[0],h)*.79+2.6,
   matrix:origin.matrix.clone(),stem:new T.Color(stemColors[kind]).multiplyScalar(tint),
   leaves:new T.Color(sprigColors[kind]).multiplyScalar(tint),mask:0};
 });
 const bins=forms.map((parts,tier)=>{
  if(low&&!tier)return null;
  const bole=new T.InstancedMesh(parts[0],wood,rows.length);
  const crown=new T.InstancedMesh(parts[1],leaf,rows.length);
  bole.name='Haruna / '+tags[kind]+' rooted bole';
  if(tier===(low?1:0))registerTrunks(bole,rows);
  crown.name='Haruna / '+tags[kind]+' living crown';
  crown.instanceMatrix=bole.instanceMatrix;
  for(const m of [bole,crown]){
   m.instanceMatrix.setUsage(T.DynamicDrawUsage);
   m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(rows.length*3),3);
   m.instanceColor.setUsage(T.DynamicDrawUsage);
   m.visible=m.frustumCulled=false;
   m.count=0;
   m.receiveShadow=true;
   m.castShadow=!tier;
   root.add(m);
  }
  if(tier&&!low)bole.userData.skyOccluders=crown.userData.skyOccluders=rows.map(r=>r.matrix);
  return {bole,crown,count:0,bands:transitions.bind([bole,crown])};
 });
 const sphere=new T.Sphere();
 return (p,view)=>{
  transitions.prepare(p);
  let dirty=false;
  for(const r of rows){
   const d2=(p.x-r.x)**2+(p.z-r.z)**2;
   let mask=0;
   if(d2<(reach+r.radius)**2){
    sphere.center.set(r.x,r.y,r.z);
    sphere.radius=r.radius+3;
    // Keep nearby shadow casters and glossy reflection surroundings even
    // behind the chase camera. Only farther trees use the view frustum.
    if(d2<43*43||!view||view.intersectsSphere(sphere)){
     if(!low&&d2<(r.small?25:43)**2)mask|=1;
     if(low||d2>(r.small?14:31)**2)mask|=2;
    }
   }
   dirty ||= r.mask!==mask;
   r.mask=mask;
  }
  if(!dirty)return;
  for(const bin of bins)if(bin)bin.count=0;
  for(const r of rows)for(let tier=0;tier<2;tier++){
   if(!(r.mask&(1<<tier)))continue;
   const b=bins[tier],slot=b.count++,a=r.small?16:33,z=r.small?23:41;
   if(tier)b.bands.setXYZW(slot,low?0:a,low?0:z,.87*reach,reach+r.radius-2);
   else b.bands.setXYZW(slot,0,0,a,z);
   b.bole.setMatrixAt(slot,r.matrix);
   b.bole.setColorAt(slot,r.stem);
   b.crown.setColorAt(slot,r.leaves);
  }
  for(const bin of bins){
   if(!bin)continue;
   const {bole,crown,count}=bin;
   for(const m of [bole,crown]){
    m.count=count;
    m.visible=count>0;
    if(!count)continue;
    m.instanceColor.clearUpdateRanges();
    m.instanceColor.addUpdateRange(0,3*count);
    m.instanceColor.needsUpdate=true;
   }
   if(count){
    bin.bands.clearUpdateRanges();
    bin.bands.addUpdateRange(0,4*count);
    bin.bands.needsUpdate=true;
    bole.instanceMatrix.clearUpdateRanges();
    bole.instanceMatrix.addUpdateRange(0,16*count);
    bole.instanceMatrix.needsUpdate=true;
   }
  }
 };
}

export function installHarunaWoodlandCloses(T,parent,{track,ground,datum,stems=[],low,wet}){
 const root=new T.Group();
 root.name='Haruna / mature mixed stands and andesite contacts';
 parent.add(root);
 if(!canLoadCoastal())return {canopy:[],update(){},ready:Promise.resolve()};
 const plan=planHarunaWoodlandCloses(track,ground,datum,stems,low);
 const canopy=plan.positions
  .map(({x,y,z,scale,kind})=>[x,y,z,scale[1],scale[0]/scale[1],kind>=2]);
 const reduced=load(T,new URL('./old-growth-low.bin.gz',import.meta.url));
 const detailed=low?reduced:load(T,new URL('./old-growth-high.bin.gz',import.meta.url)).catch(()=>reduced);
 const local=Promise.all([
  coastalTexture(T,'pine-bark.webp',true,true),coastalTexture(T,'pine-bark-height.webp',false,true),
  coastalTexture(T,'port-industrial/street-tree-bark.webp'),loadHarunaNeedles(T),
  loadHarunaBroadleaf(T,low),coastalTexture(T,'regions/bedrock-albedo.webp',true,true),
  coastalTexture(T,'regions/bedrock-normal.webp',false,true),coastalTexture(T,'woodland-v98/leaf-litter-color.webp',true,true),
  low?null:coastalTexture(T,'woodland-v98/leaf-litter-surface.webp',false,true),
  low?null:coastalTexture(T,'woodland-v98/fir-sprays-normal.webp',false),
 ]);
 const stands=[],batches=[],last=new T.Vector3(Infinity,Infinity,Infinity);
 const transitions=standTransitions(T);
 const view=new T.Frustum(),clip=new T.Matrix4(),look=new T.Quaternion();
 const object=new T.Object3D(),tint=new T.Color(),point=new T.Vector3();
 const up=new T.Vector3(0,1,0),normal=new T.Vector3(),rotation=new T.Quaternion();
 let previous;
 function seat(site,geometry){
  object.position.set(site.x,site.y,site.z);
  object.rotation.set(0,site.angle,0);
  if(site.kind>=4){
   const [dx,dz]=gradeAt(ground,site.x,site.z,1.2);
   const fall=site.kind===6?1:.37;
   normal.set(-dx*fall,1,-dz*fall).normalize();
   object.quaternion.setFromUnitVectors(up,normal).multiply(rotation.setFromAxisAngle(up,site.angle));
  }
  object.scale.set(...site.scale);
  object.updateMatrix();

  const support=[],vertices=geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
   point.fromBufferAttribute(vertices,i).applyMatrix4(object.matrix);
   if(datum.near(point.x,point.z).d<track.width+3.75)return null;
   if(vertices.getY(i)<(site.kind===6?.055:.18))support.push(ground(point.x,point.z)-point.y);
  }
  support.sort((a,b)=>a-b);
  if(!support.length)return null;
  // Put the lowest rim underneath the bed on both sides of the feature.
  const percentile=site.kind===6?.22:.25;
  const correction=support[Math.floor(support.length*percentile)];
  object.position.y+=correction-(site.kind===6?.052:.22);
  object.updateMatrix();
  return object.matrix.clone();
 }
 function update(camera){
  const p=camera?.position;
  if(!p)return;
  transitions.prepare(camera);
  previous=camera;
  if(last.distanceToSquared(p)<4&&(!camera.quaternion||look.angleTo(camera.quaternion)<.042))return;
  last.copy(p);
  if(camera.isPerspectiveCamera){
   look.copy(camera.quaternion);
   camera.updateMatrixWorld();
   view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  for(const updateStand of stands)updateStand(p,camera.isPerspectiveCamera?view:null);
  for(const tile of batches){
   const d=Math.hypot(tile.bounds.center.x-p.x,tile.bounds.center.z-p.z)-tile.bounds.radius;
   const far=low||d>30;
   tile.mesh.visible=d<(tile.kind===6?57:117);
   tile.mesh.geometry=tile.parts[+far];
   tile.mesh.castShadow=!far&&tile.kind<6;
  }
 }
 const ready=Promise.all([detailed,reduced,local]).then(([high,far,maps])=>{
  const mats=materials(T,maps,low,!!track.day,wet),tiles=new Map();
  for(const [x,,z,h,aspect,broad] of canopy)noteCanopy(parent,x,z,broad?'olive':'pine',h*aspect,h);
  for(let k=0;k<4;k++){
   const sites=plan.positions.filter(t=>t.kind===k);
   if(!sites.length)continue;
   const forms=[high,far].map(t=>[t[k*2],t[k*2+1]]);
   stands.push(drawStand(T,root,sites,forms,mats,low,transitions));
  }
  for(const site of [...plan.stone,...plan.duff]){
   const key=Math.floor(site.s/112)*8+site.kind;
   if(!tiles.has(key))tiles.set(key,[]);
   tiles.get(key).push(site);
  }
  for(const sites of tiles.values()){
   const kind=sites[0].kind,parts=[high[kind+4],far[kind+4]];
   const poses=sites.flatMap(site=>{
    const matrix=seat(site,parts[0]);
    return matrix?[{matrix,tint:site.tint}]:[];
   });
   if(!poses.length)continue;
   const mesh=new T.InstancedMesh(parts[1],mats[kind===6?5:4],poses.length);
   mesh.name='Haruna / '+tags[kind];
   mesh.visible=false;
   mesh.receiveShadow=true;
   for(const [i,item] of poses.entries()){
    mesh.setMatrixAt(i,item.matrix);
    mesh.setColorAt(i,tint.setScalar(item.tint));
   }
   mesh.computeBoundingSphere();
   root.add(mesh);
   batches.push({kind,bounds:mesh.boundingSphere,mesh,parts});
  }
  last.set(Infinity,Infinity,Infinity);
  update(previous);
 }).catch(error=>console.warn('Haruna woodland close forms unavailable',error));
 return {canopy,update,ready};
}

import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {mountSward} from './bayin-sward.mjs';
import {bayinRiverFrame} from '../track/routes.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {bayinPools,bayinPoolSpan} from './bayin-alluvium.mjs';
import {bayinPastureSite} from './bayin-pasture.mjs';
import {bayinTerraceCandidates,bayinTerraceDrifts} from './bayin-terraces.mjs';
import {bayinReachPlantBands,bayinFloodWater} from './bayin-reach.mjs';
import {bayinEasternBankSites,bayinOpeningBankSites} from './bayin-bank-lips.mjs';
import {bayinPastureCoverSites,pastureFamilies,pastureHeights} from './bayin-pasture-cover.mjs';

const kinds=['needle','fescue','meadow','sedge','rush','bank'];
const sizes={needle:.48,fescue:.31,meadow:.27,sedge:.71,rush:.62,bank:.22,...pastureHeights};
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const clamp=x=>Math.min(1,Math.max(0,x));
const TAU=Math.PI*2;
const nearAsset=new URL('./bayin/vegetation/graminoids-high.glb',import.meta.url);
const lowAsset=new URL('./bayin/vegetation/graminoids-low.glb',import.meta.url);
const pastureHigh=new URL('./bayin/vegetation/pasture-clumps-high.glb',import.meta.url);
const pastureLow=new URL('./bayin/vegetation/pasture-clumps-low.glb',import.meta.url);
const sodAsset=new URL('./bayin/vegetation/tussocks.glb',import.meta.url);
const meadowDrifts=[
 // chainage, side, offset beyond asphalt, length and width of the drift
 [306,-1,14,21,6],[329,1,16,34,5],[373,-1,22,24,8],
 [1339,-1,18,24,7],[1367,-1,17,24,8],[1378,1,18,23,6],[1406,-1,28,29,11],
 [3463,1,15,20,5],[3484,-1,18,26,5],[3518,1,16,29,8],
 [4751,-1,22,23,6],[4778,1,16,34,5],
 [7447,1,19,29,8],[7506,-1,17,23,5],[7519,1,20,24,8],[7571,-1,20,33,8],
];
const openingDrifts=[
 // Keep wet fans wide where they reach the low terrace, with dry ridges
 // and grazed gaps between the tongues. Offsets are measured from asphalt.
 [550,-1,12,23,6],[578,1,16,16,7],[612,-1,11,23,5],[633,1,23,16,7],
 [651,1,10,22,5],[673,-1,21,26,8],[708,-1,10,18,7],[725,1,26,24,9],
 [746,-1,18,24,7],[767,1,11,20,5],[790,-1,31,28,10],[809,-1,11,23,7],
 [825,1,12,21,7],[851,-1,17,23,10],[872,1,26,27,9],[895,-1,9,20,6],
 [917,-1,36,21,9],[928,1,14,26,8],[957,-1,17,23,7],[981,1,10,21,5],
 [994,-1,30,24,8],[1021,-1,9,20,7],[1048,1,22,24,8],[1082,-1,19,19,6],
];
const eastMeadowDrifts=[
 // The high bank has patchy fescue. Low, wide drifts follow silt tongues
 // and the bend outlets; the drier inside bends keep more open ground.
 [2259,-1,14,24,6],[2281,1,15,21,5],[2312,-1,21,28,10],[2341,-1,42,29,11],
 [2358,1,13,23,7],[2390,-1,11,29,8],[2414,1,25,30,10],[2447,-1,34,24,11],
 [2469,1,15,22,6],[2502,1,28,31,10],[2528,-1,16,26,8],[2557,1,13,27,7],
 [2581,1,36,30,10],[2605,-1,16,28,9],[2627,1,17,19,5],[2670,1,37,26,10],
 [2698,-1,11,25,6],[2726,1,21,28,8],[2756,1,39,32,11],[2788,-1,14,21,6],
 [2812,1,15,28,9],[2842,1,39,30,12],[2868,-1,12,23,7],[2898,-1,34,31,10],
 [2917,1,16,30,9],[2952,1,43,34,10],[2968,-1,13,20,7],[2998,-1,31,31,13],
 [3018,1,19,29,9],[3050,1,38,28,12],[3073,-1,13,24,7],[3095,-1,31,20,9],
 [3124,1,12,26,7],[3150,-1,22,27,8],[3175,1,32,24,10],[3206,1,12,20,6],
 [3236,-1,22,25,9],[3260,1,11,26,6],[3296,1,29,28,10],[3312,-1,17,21,6],
 [3346,1,17,29,8],[3369,-1,35,26,8],[3395,-1,12,23,7],[3421,1,17,24,8],
 [3442,1,30,25,12],
];

// Reads only the indexed, single-primitive meshes written by graminoids.py.
// Positions are Y-up metres and colour is a normalized linear glTF attribute.
export function decodeBayinGraminoids(T,buffer,low,families=kinds){
 const view=new DataView(buffer);
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)
  throw Error('Invalid Bayanbulak vegetation GLB');
 const jsonSize=view.getUint32(12,true),binary=28+jsonSize;
 if(view.getUint32(16,true)!==0x4e4f534a||view.getUint32(binary-4,true)!==0x004e4942||
    view.getUint32(binary-8,true)!==buffer.byteLength-binary)throw Error('Invalid vegetation GLB chunks');
 const manifest=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonSize)));
 function attribute(id,type,count){
  const a=manifest.accessors[id],b=manifest.bufferViews[a.bufferView];
  const format=a.componentType===5126?Float32Array:a.componentType===5123?Uint16Array:null;
  const bytes=count*a.count*format?.BYTES_PER_ELEMENT,offset=(a.byteOffset||0)+(b.byteOffset||0);
  if(a.type!==type||!format||b.buffer!==0||b.byteStride||a.sparse||bytes>b.byteLength||
     offset+bytes>buffer.byteLength-binary)throw Error('Invalid vegetation accessor');
  return new T.BufferAttribute(new format(buffer,binary+offset,count*a.count),count,!!a.normalized);
 }
 const geometries=new Map();
 const names=new RegExp('^('+families.join('|')+')-[01]-(near|mid|far)$');
 try{
  for(const mesh of manifest.meshes){
   if(!names.test(mesh.name)||
      mesh.primitives.length!==1||geometries.has(mesh.name))throw Error('Unexpected vegetation mesh '+mesh.name);
   const {attributes,indices,mode=4}=mesh.primitives[0],geometry=new T.BufferGeometry();
   geometries.set(mesh.name,geometry);
   if(mode!==4)throw Error('Vegetation mesh must use triangles');
   geometry.setAttribute('position',attribute(attributes.POSITION,'VEC3',3));
   geometry.setAttribute('normal',attribute(attributes.NORMAL,'VEC3',3));
   geometry.setAttribute('color',attribute(attributes.COLOR_0,'VEC4',4));
   if(attributes.TEXCOORD_0!==undefined){
    const uv=attribute(attributes.TEXCOORD_0,'VEC2',2).clone();
    if(uv.count!==geometry.attributes.position.count)throw Error('Incomplete vegetation UVs');
    // The local atlas is loaded with Three's default texture origin.
    for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
    geometry.setAttribute('uv',uv);
   }else if(mesh.name.startsWith('tussock-'))throw Error('Missing pasture UVs');
   geometry.setIndex(attribute(indices,'SCALAR',1));
   const normal=geometry.getAttribute('normal'),rounded=new Float32Array(normal.array.length);
   for(let i=0;i<normal.count;i++){
    const x=normal.getX(i),y=.37+.56*Math.abs(normal.getY(i)),z=normal.getZ(i),len=Math.hypot(x,y,z);
    rounded.set([x/len,y/len,z/len],i*3);
   }
   geometry.setAttribute('normal',new T.BufferAttribute(rounded,3));
   geometry.computeBoundingSphere();
  }
  for(const kind of families)for(const motif of [0,1])for(const lod of low?['mid','far']:['near','mid','far']){
   if(!geometries.has(kind+'-'+motif+'-'+lod))throw Error('Incomplete vegetation LOD family '+kind);
  }
  return geometries;
 }catch(error){
  geometries.forEach(geometry=>geometry.dispose());
  throw error;
 }
}

function surfaceSlope(x,z,surface){
 return [(surface(x+.68,z)-surface(x-.68,z))/1.36,(surface(x,z+.68)-surface(x,z-.68))/1.36];
}

// Follow the intersection of water and dry ground, not the nominal edge
// of the water mesh. Find the first emerged gravel finger or peat bank,
// then scatter a narrow stand landwards. Steep undercuts remain bare.
export function bayinBankStands(track,datum,surface,reaches,low,belt=[]){
 const streams=track.layout==='grand'&&reaches?[...bayinFloodWater(low),...reaches.water(low)]:[];
 const river=bayinRiverFrame(track),random=rng(680923),plants=[],cells=new Set();
 for(const rows of [...streams,...belt]){
  for(const p of rows){
   if(p.flow<.59)continue;
   for(const side of [-1,1]){
    const shelter=.53+.29*Math.cos(.052*p.x+.083*p.z+side)+.22*Math.sin(.147*p.x-.038*p.z-1.7*side);
    if(shelter<.37)continue;
    const ux=side*p.dx,uz=side*p.dz;
    let bank,submerged=false;
    for(let d=.14*p.width;d<1.42*p.width;d+=1.45){
     const y=surface(p.x+d*ux,p.z+d*uz);
     if(y<p.y-.12)submerged=true;
     else if(submerged&&y>p.y+.04){bank=d;break;}
    }
    if(!bank)continue;
    const count=Math.floor((low?6:12)*shelter);
    for(let j=0;j<count;j++){
     const cross=bank+random()**1.31*(2.69+3.05*shelter)-.54;
     const along=(random()-.5)*(low?7.7:4.65);
     const x=p.x+ux*cross-uz*along,z=p.z+uz*cross+ux*along,y=surface(x,z);
     const lift=y-p.y;
     if(lift<.035||lift>1.85||!Number.isFinite(lift))continue;
     const key=Math.floor(x*1.28)+8192*Math.floor(z*1.28);
     if(cells.has(key))continue;
     const d=datum.near(x,z).d;
     if(d<track.width+22)continue;
     const stream=river.at(x,z);
     if(Math.abs(stream.u)<710&&Math.abs(stream.d)<stream.width+2.5)continue;
     if(bayinPools.some(q=>y<=q.y+.04&&bayinPoolSpan(q,x,z)<1.02))continue;
     const [dx,dz]=surfaceSlope(x,z,surface),grade=Math.hypot(dx,dz);
     if(grade>.52)continue;
     cells.add(key);
     const spread=(1.46+.89*random())*(1-.42*grade);
     const height=(.72+.56*random())*(1.-.39*lift/1.85)*(.79+.43*shelter);
     plants.push({x,y:y-.036-.12*grade*spread,z,kind:'sedge',dx,dz,
      h:height,spread,tone:.54+.27*random(),heading:Math.atan2(ux,uz)+random()*4.8,stage:p.y});
    }
   }
  }
 }
 return plants;
}

// Follow the actual wet hollows and dry saddles beyond the short moving
// understorey. The sparse placements use the same root crowns, with broader
// stands at the breaks in grade. The nearest stream has its own sedge band.
export function bayinHollowStands(track,datum,surface,habitat,low){
 if(track.layout!=='grand'||!habitat?.soil)return [];
 const sites=[],used=new Set(),random=rng(8053),soil=[0,0],river=bayinRiverFrame(track),bank={};
 const spacing=low?10.8:7.8;
 for(let z=-1050;z<997;z+=spacing)for(let x=-870;x<1142;x+=spacing){
  habitat.soil(x,z,soil);
  const moisture=soil[0]/255,coarse=soil[1]/255;
  if(moisture<.16||coarse>.32||random()>.31+moisture)continue;
  const y=surface(x,z);
  if(y<23.7||y>119)continue;
  const d=datum.near(x,z).d;
  if(d<track.width+16||d>(low?63:91))continue;
  const [dx,dz]=surfaceSlope(x,z,surface);
  if(Math.hypot(dx,dz)>.55)continue;
  const turn=Math.atan2(dz,dx)+.68*(random()-.5);
  const cos=Math.cos(turn),sin=Math.sin(turn),length=4+9*random();
  const count=(low?3:6)*(1.+1.47*moisture);
  for(let j=0;j<count;j++){
   const along=(random()-.5)*length,across=(random()-.5)*(2.4+4*moisture)+.051*along*along;
   const px=x+along*cos-across*sin,pz=z+along*sin+across*cos;
   const ground=surface(px,pz);
   if(!Number.isFinite(ground)||ground<23.7||datum.near(px,pz).d<track.width+11)continue;
   const r=river.at(px,pz);
   if(Math.abs(r.u)<717&&Math.abs(r.d)<r.width+3)continue;
   if(bayinPools.some(p=>ground<p.y+.3&&bayinPoolSpan(p,px,pz)<1.1))continue;
   if(habitat.shoreline&&ground<=habitat.shoreline(px,pz,bank).stage+.28)continue;
   const key=Math.round(px)+4096*Math.round(pz);
   if(used.has(key))continue;
   const [gx,gz]=surfaceSlope(px,pz,surface),grade=Math.hypot(gx,gz);
   if(grade>.56)continue;
   used.add(key);
   sites.push({x:px,y:ground-.046-.23*grade,z:pz,dx:gx,dz:gz,kind:'tussock',heading:random()*TAU,
    h:(.29+.38*random())*(1.+.47*moisture),spread:(1.39+random()*.70)*(1.-.38*grade),
    tone:.46+.27*random(),moisture});
  }
 }
 return sites;
}

// Use existing drainage, wet-bank and rendered-grade fields. A patch is an
// occasional elongated group within the open grassland, never a row of trees.
export function bayinGraminoidSites(track,datum,surface,habitat,{low=false}={}){
 if(track.layout!=='grand')return [];
 const rnd=rng(779364),rows=[],occupied=new Set(),profile={};
 const river=bayinRiverFrame(track),pasture=bayinPastureSite(track,datum,surface);
 function seat(x,z,preferred,depth=0,mat=false,height=1){
  const hit=datum.near(x,z),clearance=hit.d-track.width;
  if(clearance<5.9||pasture&&Math.hypot(x-pasture.x,z-pasture.z)<13.2)return;
  const y=surface(x,z),b=river.at(x,z),bank=Math.abs(b.d)-b.width;
  if(!Number.isFinite(y)||depth===0&&Math.abs(b.u)<710&&bank<1.12)return;
  if(depth===0&&bayinPools.some(pool=>bayinPoolSpan(pool,x,z)<1.04&&y<pool.y+.055))return;
  const [dx,dz]=surfaceSlope(x,z,surface),grade=Math.hypot(dx,dz);
  if(grade>(depth>0?.78:preferred==='needle'?.65:.49))return;
  const precision=mat?2.08:1.18;
  const cell=Math.floor(x*precision)+','+Math.floor(z*precision)+Number(mat);
  if(occupied.has(cell))return;
  const field=habitat?.(x,z,y,hit.d,profile),damp=field?.damp||0;
  const wet=field?.meadowReeds||0,silt=field?.sediment||0;
  if((field?.incision||0)>.58&&depth===0||silt>.59&&rnd()<silt*.63)return;
  const favour=clamp(damp+.66*wet+.26*Number(Math.abs(b.u)<690&&bank>0&&bank<12));
  const kind=preferred||(rnd()<favour?(favour>.45?'sedge':'meadow'):y>51||grade>.26?'needle':'fescue');
  occupied.add(cell);
  const scale=.65+.55*rnd()+(depth>0?.2:0),spread=scale*(.78+rnd()*.60)*(mat?1.12:1);
  const h=sizes[kind]*scale*(.91+.23*rnd())*(mat?.72:1)*height;
  const heading=kind==='needle'||kind==='fescue'?.98+.96*(rnd()-.5):rnd()*TAU;
  rows.push({x,y:y-.024-grade*spread*.1,z,h,spread,heading,kind,dx,dz,tone:.71+.25*rnd(),depth,clearance});
 }
 // Dense low mats are restricted to small grazed or sheltered drifts. The
 // asymmetric bare cuts within them keep the proper scale of the open basin.
 for(const [s,side,offset,length,width] of meadowDrifts){
  const count=Math.floor(length*width*(low?1.7:3.5));
  for(let i=0;i<count;i++){
   const a=TAU*rnd(),r=Math.sqrt(rnd()),along=length*r*Math.cos(a),across=width*r*Math.sin(a);
   const edges=.62+.20*Math.sin(along*.43+across*.72)+.15*Math.cos(across*1.31);
   if(rnd()>edges-r*.16||along>length*.12&&along<length*.41&&across< -width*.21)continue;
   const row=track.sample(s+along);
   const d=side*(track.width+offset+across+.28*width*Math.sin(along*.111));
   const x=row.x+Math.cos(row.yaw)*d,z=row.z-Math.sin(row.yaw)*d;
   const kind=s>4600&&s<5000?(i%4===0?'needle':'fescue'):i%8===0?'sedge':i%5===0?'fescue':'meadow';
   seat(x,z,kind,0,true);
  }
 }
 for(let s=14;s<track.length-9;s+=10+24*rnd()){
  const part=track.segmentAt(s).id;
  for(const side of [-1,1]){
   const seasonRhythm=.57+.23*Math.sin(s*.028-side)+.18*Math.sin(s*.009+side*2.1);
   if(rnd()>seasonRhythm)continue;
   const gravel=part==='gorge'||part==='alluvium';
   const centre=track.width+(gravel?11.5:7.8)+44*rnd()**2.8;
   const along=5.8+13*rnd(),width=2.2+5.8*rnd(),drag=side*(rnd()-.5)*.66;
   const h=track.sample(s);
   const cx=h.x+side*Math.cos(h.yaw)*centre,cz=h.z-side*Math.sin(h.yaw)*centre;
   const profileAt=habitat?.(cx,cz,surface(cx,cz),datum.near(cx,cz).d,profile);
   const marsh=(profileAt?.damp||0)>.18||(profileAt?.meadowCover||0)>.20;
   // Dry shale benches remain substantially open. On the floodplain the
   // wide, dense foliar base occurs on sheltered and moist lee sides.
   const count=Math.floor((low?8:17)*(.60+.51*seasonRhythm+.42*Number(marsh)));
   for(let i=0;i<count;i++){
    const a=TAU*rnd(),r=Math.sqrt(rnd()),offset=along*Math.sin(a)*r;
    const q=track.sample((s+offset+track.length)%track.length);
    const d=side*(centre+width*Math.cos(a)*r)+offset*drag;
    seat(q.x+Math.cos(q.yaw)*d,q.z-Math.sin(q.yaw)*d,gravel&&!marsh&&i%3===0?'needle':null);
   }
  }
 }
 const siltRandom=rng(661993);
 for(const bank of riverBankDeposits(low)){
  const count=Math.round(bank.length*(low?1.7:3.4));
  for(let i=0;i<count;i++){
   const u=bank.start+bank.length*siltRandom(),t=(u-bank.start)/bank.length;
   if(siltRandom()>.24+.70*Math.sin(t*Math.PI)**.74)continue;
   const edge=riverShore(river,surface,u,bank.side);
   const dry=-.23+4.8*siltRandom()**1.4;
   const [x,z]=river.world(u,bank.side*(edge+dry));
   const depth=river.waterLevel(u)-surface(x,z);
   if(depth>.24||depth< -1.26)continue;
   const kind=depth>.035?'rush':dry>2.0?'bank':'sedge';
   seat(x,z,kind,Math.max(.0001,depth),true);
  }
 }
 // Use the intersection of bed, surveyed lip and water plane. The 3D
 // fringe thins where it might otherwise read as an even circular hedge.
 for(const pool of bayinPools){
  const perimeter=TAU*Math.sqrt((pool.rx**2+pool.rz**2)*.5);
  for(let attempt=0;attempt<perimeter*(low?3.3:7.2);attempt++){
   const a=TAU*rnd(),r=.43+.76*rnd(),u=Math.sin(a)*pool.rx*r,v=Math.cos(a)*pool.rz*r;
   const x=pool.x+pool.c*u+pool.s*v,z=pool.z-pool.s*u+pool.c*v;
   const span=bayinPoolSpan(pool,x,z),depth=pool.y-surface(x,z);
   if(span<.56||span>1.13||depth> (span<1?.20:0)||depth< -.77)continue;
   const clump=.47+.28*Math.sin(a*4.1+pool.x)+.21*Math.sin(a*9.0+pool.z);
   if(rnd()>clump)continue;
   seat(x,z,depth>.035?'rush':depth<-.44?'bank':'sedge',Math.max(.0001,depth));
  }
 }
 // Keep the original biome sequence unchanged, then settle each new terrace
 // plant on the final mixed-resolution terrain instead of its analytic section.
 const terraceBed={};
 for(const {site,x,z,profile} of bayinTerraceCandidates(low)){
  const distance=datum.near(x,z).d;
  if(distance<track.width+17)continue;
  const bed=habitat?.(x,z,surface(x,z),distance,terraceBed);
  if(!bed||Math.max(bed.terraceSod,bed.terraceSeep)<.11)continue;
  const wet=bed.terraceSeep>.27;
  const stony=profile.gravel>.34&&profile.sod<.28;
  if(stony&&rnd()<.70)continue;
  const kind=wet?(rnd()<.63?'sedge':'bank'):site===0||profile.sod>.34?'meadow':rnd()<.58?'fescue':'needle';
  seat(x,z,kind,0,true);
 }
 for(const {x,z,fringe} of bayinTerraceDrifts(low)){
  const d=datum.near(x,z).d;
  if(d<track.width+16.1)continue;
  const bed=habitat?.(x,z,surface(x,z),d,terraceBed);
  if(!bed||bed.terraceSod+bed.terraceSeep<.055||bed.incision>.52)continue;
  const wet=bed.terraceSeep*1.45+fringe*.37>.56;
  const kind=wet?(rnd()<.44?'sedge':'bank'):fringe>.46?'meadow':rnd()<.75?'fescue':'needle';
  seat(x,z,kind,0,true);
 }
 const sculpted=habitat?.reaches;
 const bankSites=bayinReachPlantBands(low);
 if(sculpted)bankSites.push(...bayinReachPlantBands(low,sculpted.water(low)));
 for(const {x,z,stage,sedge} of bankSites){
  const depth=stage-surface(x,z);
  if(depth>.18||depth< -1.6||datum.near(x,z).d<track.width+22)continue;
  const kind=depth>.035?'rush':sedge&&depth>-.73?'sedge':'bank';
  seat(x,z,kind,Math.max(.0001,depth),true);
 }
 // Root short sward against the painted seepage face. The exposed gravel
 // between groups is important in the cuts and on the windswept upper pass.
 if(sculpted){
  const patch=rng(168561),bed={},site={};
  for(let s=32;s<track.length-10;s+=low?26+23*patch():17+17*patch()){
   const p=track.sample(s);
   for(const side of [-1,1]){
    const angle=p.yaw+.28*side*(patch()-.5);
    const vx=Math.sin(angle),vz=Math.cos(angle),nx=vz,nz=-vx;
    for(const width of [24+18*patch(),42+41*patch()]){
     const d=track.width+width,cx=p.x+side*nx*d,cz=p.z+side*nz*d;
     const soil=sculpted.sample(cx,cz,bed);
     if(soil.sod<.24||soil.cut>.70||soil.seep>.72)continue;
     const count=Math.floor((low?5:12)*(1+.72*soil.sod));
     const drift=4.5+9.2*patch(),span=2.8+4.6*patch();
     for(let i=0;i<count;i++){
      const a=i*2.399963+patch()*.7,r=Math.sqrt(patch());
      const u=drift*r*Math.cos(a),v=span*r*Math.sin(a)+.33*u;
      const x=cx+vx*u+nx*v,z=cz+vz*u+nz*v;
      const spot=sculpted.sample(x,z,site);
      if(spot.sod<.24||spot.gravel>.59||spot.seep>.72||
         patch()>.54+.39*spot.sod-.19*spot.cut)continue;
      const kind=spot.seep>.44?(patch()<.37?'sedge':'bank'):
       p.y>55?(patch()<.60?'fescue':'needle'):(patch()<.70?'meadow':'fescue');
      seat(x,z,kind,0,spot.seep>.42);
     }
    }
   }
  }
 }
 // Fescue and short steppe grass grow from the back of the cut sod. Carex
 // follows the peaty rim; keep the collapsed side of every clump open.
 const bankRandom=rng(454253);
 if(sculpted)for(const [s,side,offset,length,width] of openingDrifts){
  const count=Math.round(length*width*(low?.38:.98));
  for(let i=0;i<count;i++){
   const a=TAU*bankRandom(),r=Math.sqrt(bankRandom());
   const along=length*r*Math.sin(a),across=width*r*Math.cos(a);
   const edge=.59+.22*Math.cos(along*.37+across*.39)+.15*Math.sin(across*.82+along*.29);
   if(bankRandom()>edge-r*.14)continue;
   const p=track.sample(s+along),d=side*(track.width+offset+across+2.9*Math.sin(along*.095));
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const bed=habitat(x,z,surface(x,z),datum.near(x,z).d,profile);
   if(bed.sediment>.49&&bankRandom()<.70)continue;
   const wet=bed.damp>.29||bed.meadowReeds>.20;
   const kind=wet?(bankRandom()<.37?'sedge':'bank'):
    bed.meadowCover>.20?(bankRandom()<.77?'meadow':'fescue'):'fescue';
   const height=(wet?1.14:1.07)+.32*edge*(1-r);
   seat(x,z,kind,0,!wet||bankRandom()<.38,height);
  }
 }
 for(const p of bayinOpeningBankSites(track,datum,surface,habitat,low)){
  const cos=Math.cos(p.bearing),sin=Math.sin(p.bearing);
  for(let i=0;i<(low?4:9);i++){
   const u=(bankRandom()-.5)*p.length*1.40;
   const v=p.width*(.34+bankRandom()*.51+.07*Math.cos(u*1.41));
   const x=p.x+u*cos-v*sin,z=p.z+u*sin+v*cos;
   const kind=p.wet>.69?(bankRandom()<.67?'sedge':'bank'):
    p.form===2?(bankRandom()<.48?'needle':'fescue'):(bankRandom()<.78?'meadow':'fescue');
   seat(x,z,kind,0,p.form!==0);
  }
 }
 if(sculpted){
  const colony=rng(353812),site={};
  for(const p of bayinEasternBankSites(track,datum,surface,habitat,low)){
   const sin=Math.sin(p.bearing),cos=Math.cos(p.bearing);
   for(let j=0;j<(low?6:14);j++){
    const along=p.length*(colony()-.50)*1.31;
    const across=p.width*(.18+colony()*.74+.05*Math.cos(along*1.87));
    const x=p.x+cos*along-sin*across,z=p.z+sin*along+cos*across;
    const wet=p.wet>.66;
    const kind=wet?(colony()<.48?'sedge':'bank'):(colony()<.71?'fescue':'meadow');
    seat(x,z,kind,0,colony()<.30,.91+colony()*(wet?.53:.37));
   }
  }
  // Site the larger river-edge stands against the water column. Their
  // landward margin branches into shorter grass; bare gravel mouths
  // interrupt the edge wherever a faster feeder cuts across the shore.
  for(const water of sculpted.water(low))for(const [i,p] of water.entries()){
   if(p.x<440||p.x>991||p.z<292||p.z>525||p.flow<.63)continue;
   const coverage=.53+.30*Math.sin(p.x*.038+p.z*.062)+.13*Math.cos(p.z*.125-p.x*.055);
   if(colony()>coverage)continue;
   for(const side of [-1,1])for(let j=0;j<(low?9:18);j++){
    const along=(colony()-.5)*(low?9:6.8);
    const cross=side*p.width*(.49+.91*colony()**.71);
    const x=p.x+p.dx*cross-p.dz*along,z=p.z+p.dz*cross+p.dx*along;
    const depth=p.y-surface(x,z),d=datum.near(x,z).d;
    if(d<track.width+19||depth< -1.16||depth>.19)continue;
    const soil=habitat(x,z,p.y-depth,d,site);
    if(soil.sediment>.61&&colony()<.76)continue;
    const emergent=depth>.055,kind=emergent?'rush':depth>-.53?'sedge':'meadow';
    seat(x,z,kind,emergent?depth:Math.max(.0001,depth),kind==='meadow',.93+.33*coverage);
   }
  }
  const fenRandom=rng(102947);
  for(const [cx,cz,bearing,length,width,stage] of [
   [834,-236,1.02,12,4.8,39.9],[817,-219,1.84,26,10,38.6],
   [803,-193,2.10,17,8.5,34.0],[777,-232,1.28,15,7,37.1],
   [851,-202,1.46,20,9,34.9],[798,-166,2.27,16,7.7,30.2],
  ]){
   const cos=Math.cos(bearing),sin=Math.sin(bearing);
   for(let j=0;j<length*width*(low?.16:.44);j++){
    const a=TAU*fenRandom(),r=Math.sqrt(fenRandom());
    const along=length*r*Math.cos(a),across=width*r*Math.sin(a);
    const x=cx+cos*along-sin*across,z=cz+sin*along+cos*across;
    const y=surface(x,z),d=datum.near(x,z).d,stageLocal=stage-.068*(z-cz);
    if(d<track.width+22||y<stageLocal-.09)continue;
    const bed=habitat(x,z,y,d,site);
    if(bed.meadowCover<.16||bed.sediment>.53&&fenRandom()<.83)continue;
    const moist=bed.damp>.49&&y<stageLocal+1.15;
    const kind=moist?(fenRandom()<.61?'sedge':'bank'):(fenRandom()<.62?'fescue':'meadow');
    seat(x,z,kind,moist?Math.max(0,stageLocal-y):0,moist,.90+.30*fenRandom());
   }
  }
  for(const [s,side,offset,length,width] of eastMeadowDrifts){
   const density=low?.44:1.12;
   for(let i=0;i<length*width*density;i++){
    // Feeder cuts separate dense, lobed clusters. The dry interior of
    // the valley has intermittent turf, with sedges where water settles.
    const a=TAU*colony(),r=Math.sqrt(colony());
    const along=length*r*Math.cos(a),across=width*r*Math.sin(a);
    const q=track.sample(s+along),edge=.53+.23*Math.sin(along*.25+across*.56)+.18*Math.cos(across*.62-along*.13);
    if(colony()>edge-.20*r)continue;
    const d=side*(track.width+offset+across+3.1*Math.sin(along*.102+s*.13));
    const x=q.x+Math.cos(q.yaw)*d,z=q.z-Math.sin(q.yaw)*d;
    const bed=habitat(x,z,surface(x,z),datum.near(x,z).d,site);
    if(bed.sediment>.42&&colony()<.27+.52*bed.sediment)continue;
    const wet=bed.damp>.39||bed.meadowReeds>.25;
    const kind=wet?(colony()<.40?'sedge':'bank'):
     bed.meadowCover>.22?(colony()<.66?'meadow':'fescue'):(colony()<.38?'needle':'fescue');
    seat(x,z,kind,0,colony()<(wet?.29:.52),(wet?1.12:1.07)+.42*edge*(1-r));
   }
  }
 }
 return rows;
}

function riverBankDeposits(low){
 const rnd=rng(197151),sites=[];
 for(const side of [-1,1])for(let u=-521;u<552;){
  // Taper every exposed silt bench and keep the outside of some bends bare.
  const cover=.61+.29*Math.sin(u*.047+side*1.29)+.13*Math.sin(u*.088);
  const length=7.2+18*rnd()*cover;
  if(rnd()<cover){
   const colour=.80+.28*rnd();
   if(!low||Math.abs(u)<442)sites.push({start:u,length,side,colour});
  }
  u+=length+4.4+13*rnd();
 }
 return sites;
}

function riverShore(river,surface,u,side){
 const nominal=river.width(u),water=river.waterLevel(u);
 let last=nominal-2.6;
 for(let i=0;i<=9;i++){
  const here=nominal-2.6+i*.29;
  const [x,z]=river.world(u,side*here);
  if(surface(x,z)>water+.031)return (here+last)*.5;
  last=here;
 }
 return nominal;
}

// The local silt skins conform to the sampled triangles and taper to zero
// outside the damp waterline. Rooted tufts use those same depositional sites.
function floodedSoil(T,{track,datum,surface,low,weather}){
 const river=bayinRiverFrame(track),p=[],c=[],indices=[],rain=weather==='rain';
 const clay=new T.Color(rain?0x544c39:0x78664a),silt=new T.Color(rain?0x625843:0x948169);
 const tint=new T.Color(),steps=low?5:8;
 for(const {start,length,side,colour} of riverBankDeposits(low)){
  let previous=null;
  for(let i=0;i<=steps;i++){
   const u=start+i*length/steps,t=i/steps,fade=Math.sin(Math.PI*t)**.62;
   const edge=riverShore(river,surface,u,side),water=river.waterLevel(u);
   const radius=(.73+2.62*fade)*(.84+.15*Math.sin(u*.24));
   const row=[];
   for(const [j,f] of [-.23,.11,.38,.72,1].entries()){
    const [x,z]=river.world(u,side*(edge+radius*f));
    const y=surface(x,z),clearance=datum.near(x,z).d-track.width;
    if(clearance<12||y<water-.39||y>water+2.5)continue;
    const grain=.76+.24*Math.sin(u*1.23+j*.72)**2;
    tint.copy(clay).lerp(silt,Math.min(1,f*.9+.14*grain)).multiplyScalar(colour*grain);
    const opacity=fade*(j===0?.04:j===1?.65:j===2?.69:j===3?.44:0);
    row[j]=p.length/3;
    p.push(x,y+.024,z);
    c.push(tint.r,tint.g,tint.b,opacity);
   }
   if(previous)for(let j=0;j<4;j++){
    const a=previous[j],b=previous[j+1],c=row[j],d=row[j+1];
    if([a,b,c,d].some(k=>k===undefined))continue;
    if(side<0)indices.push(a,c,b,b,c,d);else indices.push(a,b,c,b,d,c);
   }
   previous=row;
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,4));
 g.setIndex(indices);
 g.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,forceSinglePass:true,
  roughness:rain?.70:.92,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;
 mesh.name='Bayanbulak / intermittent wet silt benches';
 return mesh;
}

function inheritedPlant(row,rnd){
 const kind=row.reedbed?(rnd()<.30?'rush':'sedge'):row.wet?(row.sward?'bank':'sedge'):
  row.sward?(rnd()<.2?'bank':'meadow'):rnd()<.53?'needle':'fescue';
 const h=row.h*(row.sward?.77:.89);
 return {...row,kind,h,spread:Math.min(1.55,row.spread*(row.sward?.89:.76)),tone:.72+rnd()*.26};
}

// Air travels in world space. A rotated clump has the same prevailing wind
// as its neighbour and the moving rain banks. Project the bend into the
// local growth axes so a wide, low clump doesn't sway like a tall culm.
const windShader=`
   vec3 rooted=instanceMatrix[3].xyz;
   vec2 shoot=(instanceMatrix*vec4(position,1.)).xz;
   vec2 windAxis=vec2(.9585,.2853);
   float front=dot(shoot,windAxis)-bayinGrassTime*4.77;
   float gust=.5+.31*sin(.23*front+.61*sin(.141*rooted.z))+
     .14*sin(.79*front+.14*shoot.y)+.05*sin(2.8*front-.45*shoot.y);
   vec3 air=vec3(windAxis.x,0.,windAxis.y);
   vec3 xAxis=instanceMatrix[0].xyz,zAxis=instanceMatrix[2].xyz;
   vec2 localWind=vec2(dot(xAxis,air),dot(zAxis,air))/
    max(vec2(.001),vec2(dot(xAxis,xAxis),dot(zAxis,zAxis)));
   float stalk=position.y*length(instanceMatrix[1].xyz);
   float bend=stalk*(.09+.26*gust)*min(1.,stalk*1.68);
   transformed.xz+=localWind*bend;
   transformed.y*=1.-.066*gust*gust*min(1.,stalk*1.68);
`;

function leafMaterial(T,rain,wind,scan=null){
 const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:rain?.70:.93,
  color:rain?0xf5f6ec:0xffffff,envMapIntensity:rain?.57:.26,map:scan,
  alphaTest:scan?.30:0,alphaToCoverage:!!scan});
 material.customProgramCacheKey=()=>scan?'bayin-bent-sward':'bayin-graminoids-wind';
 material.onBeforeCompile=shader=>{
  shader.uniforms.bayinGrassTime=wind;
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
   uniform float bayinGrassTime;
   attribute float grassReach;`).replace('#include <begin_vertex>',`#include <begin_vertex>
   ${windShader}
   float beyond=length(rooted.xz-cameraPosition.xz);
   float growth=1.-smoothstep(grassReach*.62,grassReach,beyond);
   transformed*=growth;
   // Tuck stems into the leaf canopy as they become subpixel. The same
   // fans survive the transition to the more economical outer tier.
   ${scan?'if(uv.x<.01)transformed.y*=1.-.54*smoothstep(21.,39.,beyond);':''}
   float top=smoothstep(.0,.37,position.y);
   float aerial=smoothstep(19.,87.,beyond);
   vColor.rgb*=mix(.63,.91,top)*(.98+.08*gust*top);
   vColor.rgb=mix(vColor.rgb,instanceColor*vec3(.137,.127,.048),.44*aerial);`);
  if(scan)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   // UV zero marks the individually modelled leaf ribs, stems and awns.
   // Filtered cuticle luminance carries the fine leaf variation. Root/tip
   // pigment and direct lighting stay independent of the photograph.
   vec4 leaves=texture2D(map,vMapUv);
   float veil=step(.01,vMapUv.x);
   float fibre=dot(leaves.rgb,vec3(.23,.68,.09))/max(.36,leaves.a);
   diffuseColor.rgb*=mix(1.,clamp(.57+1.31*sqrt(fibre),.61,1.23),veil);
   diffuseColor.a*=mix(1.,leaves.a,veil);`);
 };
 // The cuticles share the sky atlas and the actual attenuated key. Bias
 // the mean canopy normal towards the local ground rather than the camera.
 lightFoliage(T,material,{center:-.215,spread:.49,transmission:.26});
 return material;
}

// Load one small geometry set for the active graphics tier. The old tufts
// remain available for offline fixtures and a failed optional asset load.
async function loadModels(T,url,low,families){
 const response=await fetch(url,{signal:AbortSignal.timeout(4200)});
 if(!response.ok)throw Error('Bayanbulak vegetation '+response.status);
 return decodeBayinGraminoids(T,await response.arrayBuffer(),low,families);
}

export async function mountBayinGraminoids(T,group,{track,datum,surface,habitat,rows,low,weather}){
 if(!canLoadCoastal())return null;
 const [regular,cover,sod,atlas]=await Promise.allSettled([
  loadModels(T,low?lowAsset:nearAsset,low),
  habitat?.reaches?loadModels(T,low?pastureLow:pastureHigh,low,pastureFamilies):null,
  loadModels(T,sodAsset,low,['tussock']),
  coastalTexture(T,'verge-grass.webp'),
 ]);
 const coverModels=cover.status==='fulfilled'?cover.value:null;
 const useTurf=sod.status==='fulfilled'&&atlas.status==='fulfilled'&&regular.status==='fulfilled';
 const sodModels=useTurf?sod.value:null;
 if(!useTurf){
  atlas.value?.dispose();
  sod.value?.forEach(mesh=>mesh.dispose());
 }
 if(regular.status==='rejected'){
  coverModels?.forEach(mesh=>mesh.dispose());
  throw regular.reason;
 }
 if(cover.status==='rejected')console.warn('Bayanbulak pasture meshes:',cover.reason.message);
 if(!useTurf)console.warn('Bayanbulak turf stands:',(atlas.reason||sod.reason).message);
 const meshes=regular.value;
 if(sodModels)sodModels.forEach((mesh,name)=>meshes.set(name,mesh));
 if(coverModels)coverModels.forEach((mesh,name)=>meshes.set(name,mesh));
 const placements=bayinGraminoidSites(track,datum,surface,habitat,{low});
 const shores=bayinBankStands(track,datum,surface,habitat?.reaches,low,habitat?.belt);
 // Fill the spaces below emergent rushes with a shorter damp canopy.
 // Leave fragmented banks and open shoals where the stage cuts the ground.
 if(useTurf)for(let i=0;i<shores.length;i++){
  if(i%3===0)continue;
  const stand=shores[i];
  stand.kind='tussock';
  stand.wet=true;
  stand.h*=.92;
  stand.spread*=.88;
 }
 const hollows=sodModels?bayinHollowStands(track,datum,surface,habitat,low):[];
 const coverSites=coverModels?bayinPastureCoverSites(track,datum,surface,habitat,low):[];
 const random=rng(47229),cells=new Map(),wetland={};
 for(const p of [...rows.map(row=>inheritedPlant(row,random)),...placements,...coverSites,...shores,...hollows]){
  // The new channels intersect several older planting plans. Only retain
  // emergent rushes if their own surveyed water surface is still shallow.
  if(habitat?.belt&&p.y<29){
   const d=datum.near(p.x,p.z).d;
   if(d>track.width+17){
    const y=surface(p.x,p.z),flood=habitat(p.x,p.z,y,d,wetland).inundation;
    if(flood>.04&&(!p.depth||flood>.21||flood>p.h*.45))continue;
   }
  }
  const dense=pastureFamilies.includes(p.kind),tile=dense?(low?49:37):(low?83:69);
  const x=Math.floor(p.x/tile),z=Math.floor(p.z/tile),key=x+','+z+','+p.kind;
  if(!cells.has(key))cells.set(key,{rows:[],kind:p.kind,motif:Math.abs((x*17+z*31)%2)});
  cells.get(key).rows.push(p);
 }
 const wind={value:0},batches=[],palette=new T.Color(),transform=new T.Object3D(),up=new T.Vector3(0,1,0);
 const axis=new T.Vector3(),slope=new T.Quaternion();
 const material=leafMaterial(T,weather==='rain',wind);
 const turfMaterial=useTurf?leafMaterial(T,weather==='rain',wind,atlas.value):null;
 const depth=useTurf&&!low?new T.MeshDepthMaterial({
  depthPacking:T.RGBADepthPacking,side:T.DoubleSide,map:atlas.value,alphaTest:turfMaterial.alphaTest
 }):null;
 if(depth){
  depth.customProgramCacheKey=()=>'bayin-wind-depth';
  depth.onBeforeCompile=shader=>{
   shader.uniforms.bayinGrassTime=wind;
   shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nuniform float bayinGrassTime;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+windShader);
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    'if(vMapUv.x>.01)diffuseColor.a*=texture2D(map,vMapUv).a;');
  };
 }
 const vegetation=new T.Group();vegetation.name='Bayanbulak / Blender grassland and wetland LOD';
 const silt=track.layout==='grand'?floodedSoil(T,{track,datum,surface,low,weather}):null;
 if(silt)vegetation.add(silt);
 for(const {rows:batch,kind,motif} of cells.values()){
  const prefix=kind+'-'+motif+'-',far=kind==='rush'||kind==='sedge';
  const dense=pastureFamilies.includes(kind);
  const reach=kind==='tussock'?(low?128:207):dense?(low?151:222):far?(low?223:313):(low?146:221);
  const models=(low?['mid','far']:['near','mid','far']).map(lod=>
   meshes.get(prefix+(kind==='tussock'&&lod==='near'?'mid':lod)));
  for(const geometry of models){
   if(!geometry.hasAttribute('grassReach')){
    const values=new Float32Array(geometry.getAttribute('position').count).fill(reach);
    geometry.setAttribute('grassReach',new T.BufferAttribute(values,1));
   }
  }
  const instance=new T.InstancedMesh(models[0],kind==='tussock'?turfMaterial:material,batch.length);
  instance.name='Bayin grassland / '+kind;
  instance.receiveShadow=true;
  for(const [i,p] of batch.entries()){
   transform.position.set(p.x,p.y,p.z);
   transform.quaternion.setFromAxisAngle(up,p.heading);
   if(Number.isFinite(p.dx)){
    const tilt=kind==='tussock'?.95:.55;
    axis.set(-p.dx*tilt,1,-p.dz*tilt).normalize();
    slope.setFromUnitVectors(up,axis);
    transform.quaternion.premultiply(slope);
   }
   transform.scale.set(p.spread,p.h/(kind==='tussock'?.52:sizes[kind]),p.spread);
   transform.updateMatrix();
   instance.setMatrixAt(i,transform.matrix);
   if(kind==='tussock'){
    const lush=p.wet?1:clamp(.34+.74*p.moisture);
    palette.setRGB(p.tone*(1.05-.33*lush),p.tone*(.92+.14*lush),p.tone*(.62+.16*lush));
   }else palette.setRGB(p.tone,p.tone*(far?1.025:1),p.tone*(far?.94:.89));
   instance.setColorAt(i,palette);
  }
  instance.computeBoundingSphere();
  instance.boundingSphere.radius+=.45;
  instance.visible=false;
  vegetation.add(instance);
  batches.push({instance,models,reach,dense,lod:0});
 }
 const understorey=mountSward(T,vegetation,meshes,turfMaterial||material,{track,datum,surface,habitat,low,depth});
 vegetation.userData.counts={original:rows.length,newSites:placements.length,pastureSites:coverSites.length,
  barSedges:shores.length,hollows:hollows.length,tiles:batches.length};
 group.add(vegetation);
 return {
  update(time,camera){
   wind.value=time*(weather==='rain'?1:weather==='fog'?.43:.72);
   if(!camera?.position)return;
   understorey.update(camera);
   for(const batch of batches){
    const {instance,reach,models,dense}=batch,{center,radius}=instance.boundingSphere;
    const dx=center.x-camera.position.x,dz=center.z-camera.position.z;
    instance.visible=dx*dx+dz*dz<(reach+radius)**2;
    if(!instance.visible)continue;
    const distance=Math.max(0,Math.hypot(dx,dz)-radius*.28);
    const trim=batch.lod===0?5:batch.lod===models.length-1?-5:0;
    // Millimetre awns and the folded midrib only resolve near the camera.
    // A wide tile should not promote an entire distant sedge bed to near LOD.
    const lod=low?(distance<(dense?49:53)+trim?0:1):
     distance<(dense?29:26)+trim?0:distance<(dense?99:74)+trim?1:2;
    if(lod!==batch.lod){instance.geometry=models[lod];batch.lod=lod;}
   }
  },
  dispose(){
   vegetation.removeFromParent();
   understorey.dispose();
   silt?.geometry.dispose();silt?.material.dispose();
   for(const batch of batches)batch.instance.dispose();
   meshes.forEach(mesh=>mesh.dispose());
   depth?.dispose();turfMaterial?.map.dispose();turfMaterial?.dispose();
   material.dispose();
  },
 };
}

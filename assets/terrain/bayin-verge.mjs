import {bayinRiverFrame} from '../track/routes.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {bayinAlluvium,bayinPiedmont} from './bayin-alluvium.mjs';
import {bayinMeadowFans} from './bayin-meadow.mjs';

const TAU=2*Math.PI;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=(s,length)=>(s%length+length)%length;
const plants={dry:[0x93885f,0x988657,0x817d51,0xb0a173],damp:[0x626d45,0x667348,0x788152,0x7a7447]};
const stones=[0x968a70,0xaaa085,0x716d5f,0xb3a687,0x82786a];
const installed=new WeakMap();
const routeAprons=[17,37,75,97,135,187,230,255,313,359,412,466,529,597,684,749,819,916,979,1918,1952,1981,2009];

function roadWorld(track,s,d){
 const p=track.sample(s);
 return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d];
}

export function surveyBayinVerge(track,groundY,{low=false}={}){
 const river=bayinRiverFrame(track),length=track.length,width=track.width;
 const rubble=[],cover=[],wash=[];
 const occupied=new Set();
 function locate(station,d,minEdge){
  const s=wrap(station,length);
  if(Math.abs(s-river.station)<24)return null;
  const [x,z]=roadWorld(track,s,d);
  if(Math.abs(track.project(x,z).lateral)<width+minEdge)return null;
  const terrain=groundY(x,z),r=river.at(x,z);
  const edge=Math.abs(d)-width;
  if(!Number.isFinite(terrain)||Math.abs(r.u)<710&&Math.abs(r.d)<r.width+2.4)return null;
  const y=edge<1.95?track.surfaceY(s,d):terrain;
  return {s,d,x,y,z,r};
 }

 const stations=routeAprons.filter(s=>s<length-10).map((s,i)=>({s,seed:362377+i*1174,authored:true}));
 const layout=random(238835);
 for(let s=26;s<length-18;s+=41+51*layout()){
  if(stations.some(a=>Math.abs(s-a.s)<20))continue;
  stations.push({s,seed:(layout()*2**31)|0,authored:false});
 }
 stations.sort((a,b)=>a.s-b.s);
 for(const site of stations){
  const {s,seed,authored}=site;
  if(Math.abs(s-river.station)<39)continue;
  const rnd=random(seed),segment=track.segmentAt?.(s)?.id??'steppe';
  const loose=segment==='alluvium'||segment==='gorge';
  const valley=segment==='valley';
  const side=rnd()<.50?-1:1;
  const mouth=locate(s,side*(width+2.64),2.0),foot=locate(s,side*(width+11),2.0);
  if(!mouth||!foot)continue;
  const pitch=(track.sample(s+7).y-track.sample(s-7).y)/14;
  const cross=(foot.y-mouth.y)/8.36;
  const downhill=pitch>0?-1:1;
  const drainage=valley||authored&&Math.abs(pitch)<.072||rnd()>.42;
  const reach=(drainage?6.9:5.3)+rnd()*(loose?17:12.5);
  const widthAlong=2.0+5.8*rnd();
  const wet=drainage&&(valley||Math.abs(pitch)<.036&&cross<.051&&rnd()>.51);
  // A narrow cut opens into a depositional fan on the downhill side. The
  // crown and terrain heights agree with the rendered surface at every row.
  if(drainage||authored){
   const rows=[],steps=low?8:12;
   for(let i=0;i<=steps;i++){
    const u=i/steps,edge=2.47+u*reach;
    const centre=s+downhill*(.96*u+widthAlong*.88*u*u)+.84*Math.sin(u*6.7+seed)*u;
    const half=(.29+widthAlong*u**1.35)*(.69+.31*Math.sin(u*4.1+.78));
    const row=[];
    for(const lane of [-1,0,1]){
     const p=locate(centre+lane*half*(.83+.22*rnd()),side*(width+edge+lane*(rnd()-.5)*.56),2.13);
     if(!p)break;
     const wetCore=(1-u)*Number(wet);
     const tint=lane?mix(.73,1.04,rnd()):mix(.65,.91,rnd())-.12*wetCore;
     const opacity=Math.sin(Math.PI*u)**.52*(lane?.03:.36+.36*(1-u));
     row.push({...p,tint,opacity});
    }
    if(row.length===3)rows.push(row);else break;
   }
   if(rows.length>3)wash.push({station:s,rows,wet});
  }

  const gravelCount=(low?13:22)+(authored?6:0)+(loose?6:0);
  for(let i=0;i<gravelCount;i++){
   const u=rnd(),large=i<3,along=widthAlong*(rnd()-.44)*(large?2.85:3.2),
    distance=large?3.4+rnd()*(loose?13.5:10):1.05+reach*u**2.16;
   const pin=locate(s+along+downhill*u*2.6,side*(width+distance),.82);
   if(!pin)continue;
   const radius=large?.18+.82*rnd()**2.25:.047+.182*rnd()**1.73;
   const height=radius*(large?.49+.43*rnd():.44+.48*rnd());
   if(distance<2.24&&height>.15)continue;
   const shade=rnd();
   rubble.push({...pin,y:pin.y-.12*height,radius,height,heading:TAU*rnd(),
    long:.66+1.02*rnd(),large,variant:Math.floor(rnd()*3),
    tint:stones[Math.floor(shade*stones.length)]});
  }

  // Taller sedge sits in small protected hollows; short seed grass catches
  // the slope-side fringe. Neither is scattered uniformly across the meadow.
  const groups=low?2:3;
  for(let g=0;g<groups;g++){
   const verge=2.02+rnd()*(g===0?2.9:reach*.85),base=s+(rnd()-.51)*widthAlong*4.1;
   const count=low?5:8;
   for(let j=0;j<count;j++){
    const a=j*2.39996323+.32*rnd(),dist=.18+.65*Math.sqrt(j);
    const pin=locate(base+Math.cos(a)*dist*(g===0?1.6:2.7),side*(width+verge+Math.sin(a)*dist*.64),1.83);
    if(!pin)continue;
    const cell=Math.floor(pin.x*1.65)+','+Math.floor(pin.z*1.65);
    if(occupied.has(cell))continue;
    occupied.add(cell);
    const plantedHeight=(wet?.19:.14)+rnd()**1.7*(wet?.49:.43);
    const subset=plants[wet?'damp':'dry'];
    cover.push({...pin,y:pin.y-.041,h:plantedHeight,
     width:plantedHeight*(.72+.89*rnd()),heading:TAU*rnd(),tint:subset[Math.floor(rnd()*subset.length)]});
   }
  }
 }
 return {rubble,cover,wash};
}

// Rockfall only where a mapped scarp or fan can supply fragments. Beds of
// smaller chips carry on below the source wall, then give way to the meadow.
export function bayinTalusPlan(track,surface,{low=false}={}){
 const sites=[
  // station, side, fan spread along route, offset beyond shoulder, largest radius
  [1519,1,13,26,2.2],[1557,1,16,32,3.3],[1591,1,20,38,2.6],
  [1622,1,14,31,3.0],[1687,-1,13,22,1.9],[1736,1,12,17,2.3],
  [1927,1,15,16,1.7],[1966,-1,10,18,2.4],[2006,-1,14,14,1.7],
 ];
 const river=bayinRiverFrame(track),rows=[],rnd=random(182011);
 for(const [s0,side,width,offset,maxRadius] of sites){
  for(let k=0;k<(low?6:17);k++){
   const reach=k<2?.19+.18*rnd():.18+.82*rnd(),a=k*2.399963;
   const s=s0+Math.cos(a)*width*reach+3.4*(rnd()-.5);
   const d=side*(track.width+offset+Math.sin(a)*(4+7*reach));
   const [x,z]=roadWorld(track,s,d);
   const y=surface(x,z),water=river.at(x,z);
   const nearest=Math.abs(track.project(x,z).lateral);
   if(nearest<track.width+9.4||Math.abs(water.u)<713&&Math.abs(water.d)<water.width+5)continue;
   const dx=(surface(x+.7,z)-surface(x-.7,z))/1.4;
   const dz=(surface(x,z+.7)-surface(x,z-.7))/1.4;
   const slope=Math.hypot(dx,dz);
   if(slope>1.05)continue;
   const large=k<4;
   const radius=large?maxRadius*(.47+.53*rnd()):.16+(1.2-reach)*rnd()**1.5;
   const height=radius*(.45+.45*rnd()),long=.75+.94*rnd();
   if(nearest-track.width-6<radius*long)continue;
   // Low side of the block stays keyed into the hillside.
   rows.push({x,y:y-(.14+.47*slope)*height,z,s,d,large,variant:k%3,radius,height,long,
    heading:Math.atan2(dx,dz)+(rnd()-.5)*1.61,tint:stones[(rnd()*stones.length)|0]});
  }
 }
 return rows;
}

export function bayinPiedmontStones(track,surface,{low=false}={}){
 const rand=random(242193),river=bayinRiverFrame(track),catchment=bayinAlluvium(track);
 const rows=[],site={},step=low?8.7:5.9;
 for(const [x0,z0,x1,z1,width] of bayinPiedmont){
  const dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz);
  for(let along=.09*length;along<length*1.02;along+=step){
   const t=along/length,spread=width*(.26+.39*t);
   const coarse=.62+.38*Math.sin(along*.127);
   for(let side=-spread;side<=spread;side+=step*(.8+.3*rand())){
    const u=(along+step*.68*(rand()-.5))/length;
    const across=side+step*.88*(rand()-.5);
    const x=x0+u*dx+across*dz/length,z=z0+u*dz-across*dx/length;
    const q=track.project(x,z),water=river.at(x,z),d=Math.abs(q.lateral);
    if(d<track.width+22||Math.abs(water.u)<711&&Math.abs(water.d)<water.width+5)continue;
    const y=surface(x,z),sample=catchment(x,z,y,d,site);
    const bed=clamp(1-Math.abs(side)/spread);
    if(rand()>.22+sample.sediment*1.15+bed*.58*coarse-sample.damp*.64)continue;
    const slope=Math.hypot(surface(x+1.1,z)-surface(x-1.1,z),surface(x,z+1.1)-surface(x,z-1.1))/2.2;
    if(slope>1.16)continue;
    const eroded=t<.59&&rand()<(.10+.19*coarse)*bed;
    const radius=eroded?1.4+3.6*rand()**1.73:.19+1.22*rand()**2.5;
    const height=radius*(eroded?.48+.28*rand():.34+.48*rand());
    rows.push({x,y:y-(.16+.55*slope)*height,z,s:q.s,d:q.lateral,
     radius,height,long:1.17+.86*rand(),heading:Math.atan2(dx,dz)+1.28*(rand()-.5),
     large:eroded,variant:Math.floor(rand()*3),tint:stones[Math.floor(rand()*stones.length)]});
   }
  }
 }
 // Rockfall fragments collect along the side lobes; the trough is washed
 // clean, while each apron grades down to finer debris towards its outlet.
 const fanRand=random(508637);
 const stride=low?8.2:5.1;
 for(let v=-505;v<-243;v+=stride)for(let u=270;u<499;u+=stride){
  const x=u+stride*(fanRand()-.5),z=v+stride*(fanRand()-.5),y=surface(x,z);
  const q=track.project(x,z),d=Math.abs(q.lateral);
  if(d<track.width+22)continue;
  const hit=catchment(x,z,y,d,site);
  const graded=hit.returnFines,source=hit.returnBlocks;
  if(fanRand()>.63*graded+.42*source)continue;
  const dx=(surface(x+1,z)-surface(x-1,z))*.5;
  const dz=(surface(x,z+1)-surface(x,z-1))*.5;
  const slope=Math.hypot(dx,dz);
  if(slope>1.04)continue;
  const large=source>.44&&fanRand()<source*.29;
  const radius=large?1.5+1.7*fanRand():.17+(1.05*source+.66*graded)*fanRand()**1.8;
  const height=radius*(large?.47+.24*fanRand():.32+.36*fanRand());
  const long=1.18+.74*fanRand();
  if(d-track.width-6<radius*long)continue;
  rows.push({x,y:y-(.34+.48*slope)*height,z,s:q.s,d:q.lateral,radius,height,long,
   heading:Math.atan2(dx,dz)+.96*(fanRand()-.5),large,variant:Math.floor(fanRand()*3),
   tint:stones[Math.floor(fanRand()*stones.length)]});
 }
 for(const site of bayinMeadowFans){
  const step=low?6.2:4.1;
  for(let j=-site.depth*.5;j<site.depth*.65;j+=step)for(let i=-site.span;i<site.span;i+=step){
   const x=site.x+i+step*(fanRand()-.5),z=site.z+j+step*(fanRand()-.5),y=surface(x,z);
   const onTrack=track.project(x,z),d=Math.abs(onTrack.lateral);
   if(d<track.width+32)continue;
   const grade=catchment(x,z,y,d).meadowGravel;
   if(grade<.36||fanRand()>.69*grade*grade)continue;
   const head=j<1,large=head&&grade>.61&&fanRand()<.13;
   const radius=large?1.45+1.16*fanRand():.23+(head?.9:.56)*fanRand()**1.85;
   const height=radius*(.34+.28*fanRand());
   rows.push({x,y:y-.43*height,z,s:onTrack.s,d:onTrack.lateral,radius,height,long:1.15+.6*fanRand(),
    heading:site.drift+.79*(fanRand()-.5),large,variant:Math.floor(fanRand()*3),
    tint:stones[Math.floor(fanRand()*stones.length)]});
  }
 }
 return rows;
}

function chipGeometry(T,low){
 const g=new T.SphereGeometry(1,low?7:9,low?3:4);
 const pos=g.attributes.position,tones=[];
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  const split=1.+.17*Math.sin(x*5.7-y*4.9+z*9.6)+.14*Math.sin(z*5.1+y*6.2);
  pos.setXYZ(i,x*.54*split-.075*y,Math.max(-.16,.37+y*.58+.086*x+.097*z),z*.45*split);
  const base=.71+.24*clamp(.57+y*.65)+.08*Math.sin(x*9.1+z*14.3+y*7.2);
  tones.push(base,base*.987,base*.947);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
 g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

function grassGeometry(T,low){
 const p=[],c=[],index=[];
 const randomBlade=random(77219),bladeCount=low?7:12;
 for(let i=0;i<bladeCount;i++){
  const a=i*2.39996323+randomBlade()*.39,co=Math.cos(a),si=Math.sin(a);
  const u=.19+.47*randomBlade(),h=.40+.56*randomBlade(),w=.021+.023*randomBlade();
  const start=p.length/3;
  p.push(co*.045-si*w,0,si*.045+co*w,co*.045+si*w,0,si*.045-co*w,
   co*u*.37-si*w*.82,h*.48,si*u*.37+co*w*.82,co*u*.37+si*w*.82,h*.48,si*u*.37-co*w*.82,
   co*u,h,si*u);
  const color=.83+randomBlade()*.30;
  c.push(.58,.55,.44,.58,.55,.44,color,color,color*.91,color,color,color*.91,1.12,1.07,.89);
  index.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 g.setIndex(index);g.computeVertexNormals();
 const normals=g.attributes.normal,v=new T.Vector3();
 for(let i=0;i<normals.count;i++){
  v.fromBufferAttribute(normals,i);
  v.y=Math.abs(v.y)*.40+.51;v.normalize();normals.setXYZ(i,v.x,v.y,v.z);
 }
 g.computeBoundingSphere();
 return g;
}

function washGeometry(T,patches,wet){
 const p=[],c=[],uv=[],idx=[];
 const base=new T.Color(wet?0x716747:0xa09272);
 for(const patch of patches){
  const offset=p.length/3;
  for(const row of patch.rows)for(const a of row){
   p.push(a.x,a.y+.029,a.z);
   c.push(base.r*a.tint,base.g*a.tint,base.b*a.tint,a.opacity);
   // The photographed gravel spans two metres across the drainage deposit.
   uv.push((a.x*.90+a.z*.436)/2.,(a.z*.90-a.x*.436)/2.);
  }
  for(let i=0;i<patch.rows.length-1;i++)for(let j=0;j<2;j++){
   const a=offset+i*3+j;
   if(patch.rows[0][1].d>0)idx.push(a,a+1,a+3,a+1,a+4,a+3);
   else idx.push(a,a+3,a+1,a+1,a+3,a+4);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,4));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

function groundBatch(T,parent,geometry,material,rows,name,grass=false){
 const mesh=new T.InstancedMesh(geometry,material,rows.length);
 const transform=new T.Object3D(),color=new T.Color();
 mesh.name=name;
 mesh.receiveShadow=true;
 for(let i=0;i<rows.length;i++){
  const p=rows[i];
  transform.position.set(p.x,p.y,p.z);
  transform.rotation.y=p.heading;
  if(grass)transform.scale.set(p.width,p.h,p.width);
  else transform.scale.set(p.radius,p.height,p.radius*p.long);
  transform.updateMatrix();
  mesh.setMatrixAt(i,transform.matrix);
  mesh.setColorAt(i,color.setHex(p.tint));
 }
 mesh.computeBoundingSphere();parent.add(mesh);
 return mesh;
}

async function scanPebbles(T){
 const assets=['a','b','c'].map(async i=>{
  const response=await fetch(new URL(`./regions/akina-moss-${i}.geo`,import.meta.url),{signal:AbortSignal.timeout(3500)});
  if(!response.ok)throw Error('Bayanbulak river stone '+response.status);
  const g=decodeCoastalGeometry(T,await response.arrayBuffer());
  const box=g.boundingBox,mid=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
  g.translate(-mid.x,-box.min.y,-mid.z);
  g.scale(1/size.x,.96/size.y,1/size.z);g.computeBoundingSphere();
  return g;
 });
 const all=await Promise.allSettled([...assets,
  coastalTexture(T,'regions/akina-moss-color.webp'),coastalTexture(T,'regions/akina-moss-normal.webp',false)]);
 if(all.some(item=>item.status==='rejected')){
  for(const item of all)if(item.status==='fulfilled')item.value.dispose();
  return null;
 }
 return {geometry:all.slice(0,3).map(item=>item.value),map:all[3].value,normalMap:all[4].value};
}

export function installBayinVerge(T,parent,{track,groundY,low=false,weather='clear',catchment=false}){
 if(track?.circuitId!=='bayin'||!parent||typeof groundY!=='function')return {ready:Promise.resolve(false),stats:{}};
 if(installed.has(track))return installed.get(track);
 const {rubble,cover,wash}=surveyBayinVerge(track,groundY,{low});
 const talus=catchment?bayinTalusPlan(track,groundY,{low}):[];
 const piedmont=catchment?bayinPiedmontStones(track,groundY,{low}):[];
 const group=new T.Group();group.name='Bayanbulak / embankment scour, fans and toe vegetation';parent.add(group);
 const storm=weather==='rain';
 const rockMaterial=new T.MeshStandardMaterial({vertexColors:true,color:storm?0xb1ac9f:0xe0dace,roughness:storm?.72:.91});
 const scannedMaterial=rockMaterial.clone();
 scannedMaterial.vertexColors=false;
 const grassMaterial=new T.MeshStandardMaterial({vertexColors:true,color:storm?0xe9ebdf:0xffffff,side:T.DoubleSide,roughness:.94});
 const channelMaterial=new T.MeshStandardMaterial({
  vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,
  color:storm?0xb6ada0:0xffffff,roughness:storm?.76:.96
 });
 channelMaterial.customProgramCacheKey=()=> 'bayin-sediment-density-1';
 channelMaterial.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec2 bayinDeposit;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nbayinDeposit=(modelMatrix*vec4(position,1.)).xz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec2 bayinDeposit;
   float depositHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`)
   .replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
    vec2 grain=bayinDeposit*vec2(3.9,2.9),cell=floor(grain),f=smoothstep(vec2(0.),vec2(1.),fract(grain));
    float bayinSediment=mix(mix(depositHash(cell),depositHash(cell+vec2(1.,0.)),f.x),
      mix(depositHash(cell+vec2(0.,1.)),depositHash(cell+1.),f.x),f.y);
    diffuseColor.a*=.22+.78*smoothstep(.19,.78,bayinSediment);
    diffuseColor.rgb*= .83+.25*bayinSediment;`);
 };
 const chip=chipGeometry(T,low),grass=grassGeometry(T,low),cells=new Map(),toScan=[];
 const tileSize=low?282:210;
 function bucket(s){
  const key=Math.floor(s/tileSize);
  if(!cells.has(key))cells.set(key,{rubble:[],cover:[],wash:[]});
  return cells.get(key);
 }
 for(const p of rubble)bucket(p.s).rubble.push(p);
 for(const p of talus)bucket(p.s).rubble.push(p);
 for(const p of piedmont)bucket(p.s).rubble.push(p);
 for(const p of cover)bucket(p.s).cover.push(p);
 for(const fan of wash)bucket(fan.station).wash.push(fan);
 for(const cell of cells.values()){
  const chips=low?cell.rubble:cell.rubble.filter(row=>!row.large);
  if(chips.length)groundBatch(T,group,chip,rockMaterial,chips,'Bayin verge / angular edge stones');
  if(!low)for(let i=0;i<3;i++){
   const stones=cell.rubble.filter(row=>row.large&&row.variant===i);
   if(!stones.length)continue;
   const mesh=groundBatch(T,group,chip,rockMaterial,stones,'Bayin verge / water-rounded slope fragments');
   toScan.push({mesh,variant:i});
  }
  if(cell.cover.length)groundBatch(T,group,grass,grassMaterial,cell.cover,'Bayin verge / dry stems and swale sedge',true);
  for(const wet of [false,true]){
   const patches=cell.wash.filter(fan=>fan.wet===wet);
   if(!patches.length)continue;
   const mesh=new T.Mesh(washGeometry(T,patches,wet),channelMaterial);
   mesh.name=wet?'Bayin verge / wet scour':'Bayin verge / gravel deposition';
   mesh.receiveShadow=true;group.add(mesh);
  }
 }
 const gravel=Promise.resolve(track.scansReady).then(()=>{
  const shoulder=track.root?.getObjectByName('Sealed road shoulder / camber to limestone gravel');
  if(shoulder?.material.map?.name==='shoulder-gravel.webp'){
   channelMaterial.map=shoulder.material.map;channelMaterial.needsUpdate=true;
  }
 });
 const scanned=!low&&canLoadCoastal()?scanPebbles(T).then(scan=>{
  if(!scan)return;
  scannedMaterial.map=scan.map;scannedMaterial.normalMap=scan.normalMap;
  scannedMaterial.normalScale.set(.48,.48);scannedMaterial.color.setHex(storm?0xbdb7a8:0xebe1c7);
  scannedMaterial.needsUpdate=true;
  for(const {mesh,variant} of toScan){mesh.geometry=scan.geometry[variant];mesh.material=scannedMaterial;mesh.computeBoundingSphere();}
 }):null;
 const stats={stones:rubble.length,talus:talus.length,piedmont:piedmont.length,plants:cover.length,drainage:wash.length,tiles:cells.size,
  firstKilometre:rubble.filter(p=>p.s<1000).length,draws:group.children.length};
 group.userData.verge=stats;
 const result={group,stats,ready:Promise.all([gravel,scanned]).then(()=>true)};
 installed.set(track,result);
 return result;
}

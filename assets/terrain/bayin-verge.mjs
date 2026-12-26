import {bayinRiverFrame} from '../track/routes.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {bayinAlluvium,bayinPiedmont} from './bayin-alluvium.mjs';
import {bayinMeadowFans} from './bayin-meadow.mjs';
import {bayinFanSitesFor,bayinFootslope} from './bayin-piedmont.mjs';
import {gravelBendFragments,gravelBendSward} from './bayin-gravel-bend.mjs';
import {bayinTerraceCandidates,bayinTerraceFans,bayinTerraceProfile} from './bayin-terraces.mjs';

const TAU=2*Math.PI;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=(s,length)=>(s%length+length)%length;
const plants={dry:[0x93885f,0x988657,0x817d51,0xb0a173],damp:[0x626d45,0x667348,0x788152,0x7a7447]};
const gravelTurf={dry:[0x858654,0x9c8e60,0x808351],damp:[0x586b41,0x667948,0x737d49]};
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
 if(track.layout==='grand')surveyGravelTurf(track,locate,cover,wash,low);
 return {rubble,cover,wash};
}

// Author the protected turf behind the grader's edge and in drainage hollows.
// Within each pasture, wind packs the seed grass into long oblique drifts.
function surveyGravelTurf(track,locate,cover,wash,low){
 const rnd=random(370718),occupied=new Set();
 const gravel=track.surfaceSegments.filter(section=>/gravel/i.test(section.type));
 for(const {start,end} of gravel)for(const side of [-1,1]){
  for(let s=start+4;s<end-3;){
   const bend=1-clamp(Math.abs(s-5620)/158);
   const stride=mix(7.5+8.5*rnd(),2.1+2.4*rnd(),bend);
   const wind=.54+.24*Math.sin(s*.053+side*1.9)+.20*Math.cos(s*.021-side*2.8);
   const ditch=4.8+.92*Math.sin(s*.080+side*1.1)+.57*Math.sin(s*.21);
   const pin=locate(s,side*(track.width+ditch),2.4);
   const dryRim=locate(s,side*(track.width+ditch+2.1),2.4);
   const hollow=pin&&dryRim&&dryRim.y-pin.y>-.06;
   const wet=Boolean(hollow&&rnd()<.43+.38*wind);
   const cut=rnd()<.16+.14*(1-wind);
   const count=Math.floor((low?3:6)+wind*(low?3:5)+bend*(low?13:31));
   const palette=gravelTurf[wet?'damp':'dry'];
   for(let i=0;i<count;i++){
    const along=(rnd()+rnd()-1)*stride*1.85;
    const swale=i%5!==0,spill=swale&&i%3===0;
    const offset=swale?ditch+(spill?4.4*bend*wind:0)+(rnd()+rnd()-1)*(2.1+4.6*bend)+.29*along:2.85+rnd()*1.1;
    const station=s+along;
    if(station<start||station>end||cut&&swale&&offset<ditch+.4||offset<2.54)continue;
    const p=locate(station,side*(track.width+offset),2.4);
    if(!p)continue;
    const cell=Math.floor(p.x*2.76)+','+Math.floor(p.z*2.76);
    if(occupied.has(cell))continue;
    occupied.add(cell);
    const h=swale?.14+rnd()**1.29*(wet?.39:.28):.075+.10*rnd();
    cover.push({...p,y:p.y-.013,h,width:.28+.35*rnd()+.49*bend,
     heading:track.sample(p.s).yaw+side*.65+1.35*(rnd()-.5),tint:palette[Math.floor(rnd()*palette.length)]});
   }
   // The banks keep bare toes and scour holes between sod rafts. These
   // feathered terrain-conforming shells share the existing sediment batch.
   if(bend>.15&&pin&&(cut||wet&&rnd()<.43+wind*.50)){
    const rows=[],reach=cut?1.4+2.4*rnd():2.2+3.7*rnd();
    const offset=cut?ditch-.54*rnd():ditch+1.2+.6*wind;
    const tint=.83+.16*rnd();
    for(let j=0;j<=6;j++){
     const u=j/6,depth=offset+(u-.5)*reach*(cut?1.25:1.08);
     const centre=s+(u-.5)*reach*(cut?.86:1.65)+.47*Math.sin(u*7);
     const e=Math.sin(Math.PI*u),half=(.19+e*.81)*reach;
     const row=[];
     for(const lane of [-1,0,1]){
      const at=centre+lane*half;
      if(at<=start||at>=end)break;
      const p=locate(at,side*(track.width+depth),2.72);
      if(!p)break;
      row.push({...p,tint:tint+.10*Math.sin(u*9+lane*2),opacity:e*(lane?.035:cut?.74:.55)});
     }
     if(row.length===3)rows.push(row);else break;
    }
    if(rows.length>3)wash.push({station:s,rows,wet,pigment:cut?(wet?0x685b44:0x9a8261):0x5e6945});
   }
   s+=stride;
  }
 }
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
 // A coarse parent bed feeds broken blocks near the scarp. Away from that
 // source, smaller mixed fragments follow the raised lobe and die out at its toe.
 const grand=track.layout==='grand';
 for(const fan of bayinFanSitesFor(grand)){
  let placed=0;
  for(let attempt=0;attempt<(low?55:89)&&placed<(low?12:31);attempt++){
   const t=.29+.73*fanRand();
   const side=fan.width*(fanRand()-.5)*1.21;
   const x=fan.x+fan.ux*fan.length*t+fan.uz*side;
   const z=fan.z+fan.uz*fan.length*t-fan.ux*side;
   const y=surface(x,z),field=bayinFootslope(x,z,y,1,site,grand);
   if(field.footslopeDebris<.17||fanRand()>.97*field.footslopeDebris)continue;
   const q=track.project(x,z),water=river.at(x,z);
   if(Math.abs(q.lateral)<track.width+24||Math.abs(water.u)<711&&Math.abs(water.d)<water.width+6)continue;
   const sx=(surface(x+1,z)-surface(x-1,z))*.5,sz=(surface(x,z+1)-surface(x,z-1))*.5;
   const grade=Math.hypot(sx,sz);
   if(grade>.91)continue;
   const coarseBank=fan.returnTerrace?(.26+.21*Math.sin(t*22+fan.offset))*(1-t):0;
   const chance=.38*field.footslopeFace+.16*(1-t)+coarseBank;
   const large=t<.74&&fanRand()<chance;
   const scale=fan.returnTerrace?1.42:1;
   const radius=large?scale*(1.2+1.9*fanRand()):.19+(1.13-.64*t)*scale*fanRand()**1.75;
   const height=radius*(.43+.31*fanRand()),long=1.11+.77*fanRand();
   rows.push({x,y:y-(.23+.49*grade)*height,z,s:q.s,d:q.lateral,radius,height,long,
    heading:Math.atan2(fan.ux,fan.uz)+1.23*(fanRand()-.5),large,
    variant:Math.floor(fanRand()*3),tint:stones[Math.floor(fanRand()*stones.length)]});
   placed++;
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
 const base=new T.Color();
 for(const patch of patches){
  base.setHex(patch.pigment??(wet?0x716747:0xa09272));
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

function meadowFanPebbles(track,terrain,low){
 const row=[],counts=[0,0,0],field={},rnd=random(291550);
 for(const {site,x,z,profile} of bayinTerraceCandidates(low)){
  if(profile.gravel<(site===0?.14:.23)||counts[site]>=(low?32:79))continue;
  const q=track.project(x,z),clearance=Math.abs(q.lateral)-track.width;
  if(clearance<17)continue;
  bayinTerraceProfile(x,z,clamp((clearance-13.8)/14.2),field);
  if(field.gravel<.13||field.seep>.34)continue;
  const dx=(terrain(x+1,z)-terrain(x-1,z))*.5,dz=(terrain(x,z+1)-terrain(x,z-1))*.5;
  const grade=Math.hypot(dx,dz);
  if(grade>.78)continue;
  const large=!low&&site!==0&&counts[site]%9===0&&field.gravel>.23;
  const radius=large?.52+.79*rnd():.075+.49*rnd()**1.85;
  const height=radius*(.52+.31*rnd());
  row.push({s:q.s,d:q.lateral,x,z,y:terrain(x,z)-height*(.38+.57*grade),radius,height,large,
   variant:Math.floor(3*rnd()),long:1.1+.86*rnd(),heading:Math.atan2(dx,dz)+.95*(rnd()-.5),
   tint:[0x8d836a,0xa39882,0x7b796e][Math.floor(rnd()*3)]});
  counts[site]++;
 }
 return row;
}

// A few coarse fragments survive at the head of each mapped deposit. Their
// finer tails follow the same slope and stop before grazed sod or the road.
const cutToes=[
 // crest X/Z, axis angle, deposit length, half width, largest clast
 [-406,363,2.32,18,6,2.7],[-372,414,2.68,19,8,3.7],
 [464,419,-1.27,21,7,3.8],[449,312,1.25,22,8,4.0],[379,380,-1.37,23,9,3.2],
 [142,-57,.13,22,9,3.2],[344,-76,-2.63,28,10,4.8],[182,-234,.29,23,9,3.7],
 [689,-356,1.51,21,7,3.5],[742,-351,1.92,27,9,4.8],[852,-553,-2.08,31,12,4.5],
 [393,-1008,1.54,26,11,4.3],[53,-980,1.24,25,9,5.6],
 [-339,-786,1.11,25,10,4.6],[-393,-772,1.05,25,9,4.9],
 [-552,-711,1.63,23,9,4.4],[-605,-720,1.56,28,12,5.8],
 [-851,-454,-.74,16,7,2.2],[-813,-402,2.02,15,6,2.4],
 [351,-428,-.67,12,4,1.27,.67],[421,-351,.95,14,5,1.38,.66],
 [632,-383,1.68,15,5,1.19,.65],[814,-239,2.04,16,6,1.38,.68],
 [786,-474,-1.38,15,5,1.17,.61],[763,-521,-1.99,13,5,1.30,.63],
 [663,-532,2.46,14,5,1.16,.60],[480,-763,1.51,12,4,1.07,.64],
 [437,-875,-1.92,14,6,1.22,.66],[286,-968,2.02,13,5,1.13,.71],
 [103,-849,2.61,14,6,1.06,.67],[-85,-814,-1.78,12,4,1.29,.64],
 [-179,-723,-1.91,14,5,1.16,.61],
];

export function bayinCutFragments(track,surface,low){
 if(track.layout!=='grand')return [];
 const rng=random(934638),placements=[];
 for(const [cx,cz,a,length,width,largest,scale=1] of cutToes){
  const dx=Math.cos(a),dz=Math.sin(a);
  for(let i=0;i<(low?8:21);i++){
   const source=i<3,t=source?.11+rng()*.20:.17+.81*rng();
   const lateral=(rng()+rng()-1)*width*(.46+.54*t);
   const x=cx+dx*t*length-dz*lateral,z=cz+dz*t*length+dx*lateral;
   const p=track.project(x,z),y=surface(x,z);
   const radius=scale*(source?largest*(.56+.44*rng()):.28+(1.46-.92*t)*rng()**1.8);
   const long=source?1.36+.60*rng():1.10+.81*rng(),height=radius*(.36+.26*rng());
   if(Math.abs(p.lateral)<track.width+18+radius*long)continue;
   const gx=(surface(x+1.3,z)-surface(x-1.3,z))/2.6,gz=(surface(x,z+1.3)-surface(x,z-1.3))/2.6;
   const grade=Math.hypot(gx,gz);
   if(grade>1.22)continue;
   const seat=y-height*.21-Math.min(height*.52,grade*radius*.34);
   placements.push({s:p.s,d:p.lateral,x,z,y:seat,radius,height,long,large:source,
    variant:(i+placements.length)%3,heading:-a+.59*(rng()-.5),
    tint:stones[Math.floor(rng()*stones.length)]});
  }
 }
 return placements;
}

// The bulk geometry is already cut into the surveyed terrain. These smaller
// aprons carry thin strata of fines where a gully debouches on its own fan.
// Give each lobe an asymmetric, scalloped edge and keep its margin buried.
function meadowFanSediment(track,terrain,low){
 const rows=[],profile={},rnd=random(777021);
 for(const {site,x,z,c,s,length,width,silt} of bayinTerraceFans){
  const count=low?1:site===0?2:3;
  for(let branch=0;branch<count;branch++){
   const ox=(rnd()-.5)*width*.83,oz=(rnd()-.5)*length*.75;
   const halfWidth=width*(.17+.18*rnd()),halfLength=length*(.22+.27*rnd());
   const phase=rnd()*TAU,fanRows=[],steps=low?6:11;
   for(let i=0;i<=steps;i++){
    const t=i/steps,round=Math.sin(Math.PI*t)**.75;
    const distance=oz+(2*t-1)*halfLength;
    const curve=ox+halfWidth*(.30*Math.sin(6*t+phase)+.10*Math.sin(13*t+phase));
    const radius=halfWidth*(.32+.68*round)*(.73+.27*Math.cos(14*t+phase)**2);
    const section=[];
    for(const side of [-1,0,1]){
     const u=curve+side*radius*(side<0?.83:1.23);
     const xx=x+distance*c-u*s,zz=z+distance*s+u*c;
     const q=track.project(xx,zz),clearance=Math.abs(q.lateral)-track.width;
     if(clearance<16)break;
     const sediment=bayinTerraceProfile(xx,zz,1,profile);
     const grade=Math.max(sediment.gravel,sediment.cut,sediment.sod*.33);
     const opacity=round*(side?.02:.63*clamp(grade*2.3));
     const crown=side?-.026:(.053+.11*grade)*round;
     section.push({x:xx,z:zz,y:terrain(xx,zz)+crown-.029,d:q.lateral,opacity,
      tint:.78+.25*Math.sin(t*11+phase+side*.71)**2});
    }
    if(section.length===3)fanRows.push(section);else break;
   }
   if(fanRows.length<4)continue;
   rows.push({station:track.project(x,z).s,rows:fanRows,wet:silt>.61,
    pigment:site===0?0x7a6b4d:branch%2===0?0xa18b6c:0x8d775c});
  }
 }
 return rows;
}

// Dust collects in the lee of the grass roots. The light gravel and peat
// meet along fingers of erosion rather than an unbroken yellow ribbon.
// This hook is attached only to the Bayanbulak shoulder. Keep the same
// wheel surface, the road joint, the bridge and the wet-film alpha.
function bindSodContact(track){
 const material=track.root?.children.find(o=>o.userData.verge)?.material;
 if(!material)return;
 const prior=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  prior.call(this,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
   // Read the existing 2 m Gravel Floor survey in a second orientation.
   // Its nearly white colour is a relative reflectance, centred at .66.
   vec2 gravelUV=mat2(.639,.769,-.769,.639)*vergePt.xz*.50;
   vec2 gravelDx=dFdx(gravelUV),gravelDy=dFdy(gravelUV);
   float gravelFootprint=max(length(gravelDx),length(gravelDy));
   float bankShoulder=smoothstep(.16,.84,vergeMix.x)*smoothstep(.0,.029,vergeMix.y);
   if(bankShoulder>.001){
    float spill=vergeNoise(trg*vec2(.61,1.63)+vec2(3.2,8.7));
    float crumble=vergeNoise(vergePt.xz*vec2(8.14,12.74));
    float scuff=1.53*(vgRunout-.5)+.77*(spill-.5)+.46*(vg-.5)+.25*(crumble-.5);
    float chips=0.;
    #ifdef USE_MAP
    float chipScale=1.-smoothstep(.028,.14,gravelFootprint);
    if(chipScale>.001){
     vec3 c=textureGrad(map,gravelUV,gravelDx,gravelDy).rgb;
     chips=clamp((dot(c,vec3(.21,.72,.07))-.66)*3.8,-.67,.82)*chipScale;
    }
    #endif
    float rootCover=smoothstep(1.08,2.19,vergeMix.x+scuff+.57*chips);
    float gravelExposure=smoothstep(.24,.83,vg+.20*(crumble-.5));
    vec3 silt=mix(vec3(.40,.36,.31),vec3(.72,.70,.60),gravelExposure);
    vec3 peat=mix(vec3(.45,.56,.29),vec3(.43,.40,.27),smoothstep(.26,.80,spill));
    vec3 grit=mix(vec3(.96,1.,1.17),silt,smoothstep(.79,1.86,vergeMix.x+.67*scuff));
    grit=mix(grit,peat*(.76+.43*crumble),rootCover);
    grit*=clamp(1.+chips+.43*(crumble-.5)+.16*(vgRunout-.5),.36,1.8);
    diffuseColor.rgb*=mix(vec3(1.),grit,bankShoulder*(1.-smoothstep(2.55,3.86,vergeMix.x)));
   }
   #include <metalnessmap_fragment>`);
 };
 material.customProgramCacheKey=function(){return key.call(this)+'|bayin-sod-contact';};
 material.needsUpdate=true;
}

export function installBayinVerge(T,parent,{track,groundY,low=false,weather='clear',catchment=false}){
 if(track?.circuitId!=='bayin'||!parent||typeof groundY!=='function')return {ready:Promise.resolve(false),stats:{}};
 if(installed.has(track))return installed.get(track);
 bindSodContact(track);
 const {rubble,cover,wash}=surveyBayinVerge(track,groundY,{low});
 const talus=catchment?bayinTalusPlan(track,groundY,{low}):[];
 const piedmont=catchment?bayinPiedmontStones(track,groundY,{low}):[];
 if(catchment){
  piedmont.push(...gravelBendFragments(track,groundY,low));
  cover.push(...gravelBendSward(track,groundY,low));
  if(track.layout==='grand'){
   piedmont.push(...meadowFanPebbles(track,groundY,low));
   piedmont.push(...bayinCutFragments(track,groundY,low));
   wash.push(...meadowFanSediment(track,groundY,low));
  }
 }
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
  // The captured moss-rock already contains a calibrated, dark albedo.
  // Amber tints intended for the white chip proxy used to multiply that
  // reflectance a second time and leave black silhouettes on the grass.
  scannedMaterial.normalScale.set(.54,.54);
  scannedMaterial.color.setRGB(...(storm?[.87,.88,.86]:[1.21,1.20,1.15]));
  const original=new T.Color(),neutral=new T.Color(0xffffff);
  scannedMaterial.needsUpdate=true;
  for(const {mesh,variant} of toScan){
   for(let i=0;i<mesh.count;i++){
    mesh.getColorAt(i,original);
    mesh.setColorAt(i,original.lerp(neutral,.82));
   }
   mesh.instanceColor.needsUpdate=true;
   mesh.geometry=scan.geometry[variant];mesh.material=scannedMaterial;mesh.computeBoundingSphere();
  }
 }):null;
 const stats={stones:rubble.length,talus:talus.length,piedmont:piedmont.length,plants:cover.length,drainage:wash.length,tiles:cells.size,
  firstKilometre:rubble.filter(p=>p.s<1000).length,draws:group.children.length};
 group.userData.verge=stats;
 const result={group,stats,ready:Promise.all([gravel,scanned]).then(()=>true)};
 installed.set(track,result);
 return result;
}

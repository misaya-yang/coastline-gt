import {alderLandingIsClear,alderOnLandingSpur,alderUpperLandingBlend} from './alder-working-landing.mjs';
import {alderReachRelief} from './alder-reaches.mjs';
import {alderCreek} from './alder-ridge.mjs';
import {forestStemIndex} from './forest-habitat.mjs';

const mix=(a,b,w)=>a+(b-a)*w;
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const tau=Math.PI*2;
const inReach=(x,z)=>x> -411&&x<408&&z>358&&z<756;

function roll(i,j){
 const n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return(Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
}

function noise(x,z){
 const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
 return mix(mix(roll(i,j),roll(i+1,j),u),mix(roll(i,j+1),roll(i+1,j+1),u),v);
}

// The width increases toward each lower outlet. One raised side of the till
// remains convex while the bed and slope-foot veer downhill into the basin.
const rills=[
 [-374,553,-368,639,13,3.1,2.15,-7],
 [-258,556,-276,645,15,3.3,2.05,11],
 [-180,599,-213,682,16,3.0,2.4,8],
 [-67,526,-111,585,14,3.0,3.1,-8],
 [281,617,268,670,13.2,3.1,2.6,6],
 [-361,528,-344,589,13,3.4,2.6,-6],
 [293,595,301,689,14,3.3,2.15,-8],
 [309,491,346,591,17,2.8,2.45,12],
 [166,408,177,459,13,2.55,1.9,-7],
 [36,401,65,464,12,2.3,1.85,9]
].map(([x,z,hx,hz,w,depth,bank,bend])=>{
 const length=Math.hypot(hx-x,hz-z);
 return {x,z,tx:(hx-x)/length,tz:(hz-z)/length,length,w,depth,bank,bend};
});

const banks=[
 [-344,569,48,18,.67,4.8],[-96,565,46,23,.77,5.3],
 [269,651,53,19,-1.00,5.0],[190,537,49,22,.54,4.3],
 [104,448,48,18,-.21,3.7]
].map(([x,z,length,width,angle,lift])=>({x,z,length,width,c:Math.cos(angle),s:Math.sin(angle),lift}));

// The tributary shoulders rise off the survey's valley floor. Their long
// axes run downslope, with an incised side draw and a widening lower fan.
const valleyShoulders=[
 [272,162,250,371,71,47,-13],[402,119,494,345,80,36,20]
].map(([x,z,hx,hz,width,height,bend])=>{
 const length=Math.hypot(hx-x,hz-z);
 return {x,z,tx:(hx-x)/length,tz:(hz-z)/length,length,width,height,bend};
});

function valleyAt(x,z,out){
 out.lift=out.draw=out.foot=0;
 if(x<108||x>580||z<120||z>405)return out;
 const creek=smooth(27,62,Math.abs(z-alderCreek(x)));
 if(!creek)return out;
 for(const b of valleyShoulders){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>191||Math.abs(dz)>235)continue;
  const u=(dx*b.tx+dz*b.tz)/b.length;
  if(u<-.09||u>1.22)continue;
  const v=(dx*b.tz-dz*b.tx-b.bend*Math.sin(3.2*u+.3))/b.width;
  const taper=smooth(-.09,.45,u)*(1-smooth(.72,1.22,u));
  const rib=1-smooth(.10,1.04,Math.abs(v-.11*Math.sin(u*8)));
  const terrace=1-smooth(.25,1.02,Math.abs(v+.44));
  const gully=1-smooth(.10,.37,Math.abs(v-.78+.19*Math.sin(4.1*u)));
  out.lift=Math.max(out.lift,creek*taper*b.height*(.82*rib+.18*terrace));
  out.draw=Math.max(out.draw,creek*gully*taper);
  out.foot=Math.max(out.foot,creek*taper*(.58*rib+.42*gully));
 }
 return out;
}

export function alderValleyShoulder(x,z,clearance,field={}){
 if(clearance<=33)return 0;
 const {lift,draw}=valleyAt(x,z,field);
 return smooth(33,67,clearance)*(lift-4.15*draw);
}

export function alderOverlookAt(x,z,out={}){
 out.relief=out.moist=out.floor=0;
 if(!inReach(x,z))return out;
 for(const b of rills){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>b.length+38||Math.abs(dz)>b.length+38)continue;
  const u=(dx*b.tx+dz*b.tz)/b.length;
  if(u<-.22||u>1.10)continue;
  const v=dx*b.tz-dz*b.tx-b.bend*Math.sin(u*3.5+.2);
  const width=b.w*(1.26-.52*Math.max(0,u));
  const margin=smooth(-.22,.23,u)*(1-smooth(.65,1.1,u));
  const bed=1-smooth(.30,1.15,Math.abs(v)/width);
  const shelf=(1-smooth(.35,1.05,Math.abs(v/width-1.42+.17*Math.sin(8*u))))*margin;
  const apron=(1-smooth(.65,1.64,Math.abs(v)/width))*smooth(-.21,.07,u)*(1-smooth(.12,.48,u));
  out.relief+=margin*(-b.depth*bed)+b.bank*shelf+.82*apron;
  const wetFringe=margin*(1-smooth(.8,1.85,Math.abs(v)/width));
  out.moist=Math.max(out.moist,margin*bed*.78+.30*apron+.12*wetFringe);
  out.floor=Math.max(out.floor,margin*(.40*bed+.67*shelf)+.66*apron+.18*wetFringe);
 }
 for(const b of banks){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>b.length*1.1||Math.abs(dz)>b.length*1.1)continue;
  const u=(dx*b.c+dz*b.s)/b.length,v=(-dx*b.s+dz*b.c)/b.width;
  const weight=1-smooth(.08,1,Math.hypot(u,v+.22*Math.sin(u*4.8)));
  out.relief+=b.lift*weight*(.91+.09*Math.sin(6*u+2*v));
  out.floor=Math.max(out.floor,weight*.77+.29*(1-smooth(.24,1.21,Math.hypot(u,v))));
 }
 return out;
}

function avoidWorks(x,z){
 if(alderLandingIsClear(x,z)||alderOnLandingSpur(x,z,6))return 0;
 return alderUpperLandingBlend(x,z);
}

export function alderOverlookHeight(x,z,d,field){
 if(d<=24)return 0;
 const valley=alderValleyShoulder(x,z,d,field);
 if(!inReach(x,z))return valley;
 const {relief}=alderOverlookAt(x,z,field);
 if(!relief)return valley;
 // The earlier till bends and wash remain the primary relief wherever they
 // already carry the existing drainage. This layer softens their outer toes.
 const erosion=Math.abs(alderReachRelief(x,z,d));
 return valley+Math.max(-3.9,Math.min(5.3,relief))*avoidWorks(x,z)*smooth(24,45,d)*(1-smooth(1.0,2.7,erosion));
}

export function stampAlderOverlook(data,n,minX,minZ,kx,kz){
 const field={},valley={};
 for(let j=Math.max(0,Math.floor((120-minZ)*kz));j<Math.min(n,Math.ceil((756-minZ)*kz));j++){
  for(let i=Math.max(0,Math.floor((-411-minX)*kx));i<Math.min(n,Math.ceil((574-minX)*kx));i++){
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz,{moist,floor}=alderOverlookAt(x,z,field);
   const {foot,draw}=valleyAt(x,z,valley);
   if(!moist&&!floor&&!foot)continue;
   const keep=avoidWorks(x,z),offset=4*(j*n+i);
   data[offset+2]=Math.max(data[offset+2],Math.round(246*Math.max(moist,.73*draw)*keep));
   data[offset+3]=Math.max(data[offset+3],Math.round(214*Math.max(floor,.80*foot)*keep));
  }
 }
}

// Young alder and cedar occupy the lower shoulder and the darker fir begins
// a little further up on the shoulder. The catchment stays visibly open.
const stands=[
 [-340,561,44,23,.72,4.1,9.0,'alder'],[-370,624,56,32,.28,4.0,9.1,'alder'],[-343,575,49,33,-.35,7.2,13.6,'young'],
 [-278,618,59,29,-.80,6.5,14.5,'young'],[-258,593,57,29,.20,14,24,'retained'],
 [-230,568,53,23,.29,4,9.4,'alder'],[-197,612,49,34,-.28,17,29,'retained'],
 [-154,628,63,33,.63,7.2,15.3,'young'],[-101,550,53,27,-.37,4,10.1,'alder'],
 [-105,579,42,22,.76,6.5,13.7,'young'],[-55,551,58,44,.35,15,25,'retained'],
 [-97,705,68,23,.38,4.8,10.8,'alder'],[73,814,103,45,.81,18,29,'retained'],
 [267,645,53,24,-1.07,4.7,11.3,'young'],[283,681,58,32,-1.07,5.1,12.3,'young'],[294,619,62,29,-1.31,4.8,10.4,'alder'],
 [339,668,81,52,-.44,17,29,'retained'],[289,524,70,30,-1.22,7.1,15.7,'young'],
 [329,552,80,34,-1.16,17,28,'retained'],[171,425,73,29,-.47,4,11,'alder'],
 [120,391,79,34,.18,7.1,15.5,'young'],[79,429,54,26,.18,5.3,11.8,'alder'],
 [26,405,90,33,.37,17,30,'retained'],[-76,437,80,28,-.14,12,23,'retained']
].map(([x,z,length,width,yaw,lo,hi,kind])=>({x,z,length,width,c:Math.cos(yaw),s:Math.sin(yaw),lo,hi,kind}));

function seats(ground,x,z){
 return Math.min(ground(x,z),ground(x-.55,z),ground(x+.55,z),ground(x,z-.55),ground(x,z+.55))-.13;
}
function grade(ground,x,z,r){
 return Math.hypot(ground(x-r,z)-ground(x+r,z),ground(x,z-r)-ground(x,z+r))/(2*r);
}

export function growAlderOverlook(track,sites,ground,low){
 if(track.layout!=='grand')return;
 const occupied=forestStemIndex(),field={};
 for(const layer of [sites.conifers,sites.riparian,sites.ridge])for(const p of layer){
  if(p.x> -560&&p.x<584&&p.z>110&&p.z<1010)occupied.add(p.x,p.z,Math.max(2.4,Math.min(p.height*.27,8.7)));
 }
 for(const [k,b] of stands.entries()){
  const alder=b.kind==='alder',old=b.kind==='retained',pitch=old?(low?19:15.5):(low?13.3:9.6);
  for(let j=-Math.floor(b.width/pitch);j<=b.width/pitch;j++)for(let i=-Math.floor(b.length/pitch);i<=b.length/pitch;i++){
   const u=(i+.90*(roll(i+k*5,j)-.5))*pitch,v=(j+.92*(roll(i,j+k*45)-.5))*pitch;
   const x=b.x+u*b.c-v*b.s,z=b.z+u*b.s+v*b.c;
   const edge=(u/b.length)**2+(v/b.width+.25*Math.sin(u*.057))**2;
   const rank=roll(i-k*21,j+46),age=roll(i+67,j+k*58),{moist}=alderOverlookAt(x,z,field);
   if(edge>1||rank<.09+.29*edge||avoidWorks(x,z)<.72||moist>(alder?.94:.77))continue;
   const hit=track.project(x,z),distance=Math.abs(hit.lateral),y=ground(x,z);
   if(hit.s<1665||hit.s>2895||distance<(old?30:17.8)||distance>255||
      y<21||grade(ground,x,z,2.5)>(alder?.86:1.09))continue;
   const height=mix(b.lo,b.hi,.09+.91*age);
   if(!occupied.add(x,z,Math.max(3.0,height*(old?.33:.41))))continue;
   const tree={x,z,y:seats(ground,x,z),s:hit.s,lateral:hit.lateral,overlook:true,height,
    yaw:tau*roll(j-71,k+i*13)};
   if(alder){
    sites.riparian.push({...tree,variant:k%3,aspect:mix(.91,1.23,age),species:'river',
     color:rank<.47?0xabba92:0xbdcaa7,watershed:true,vineMaple:rank<.52});
   }else{
    const kind=old?(age<.42?2:0):1,type=old?(age<.42?0:2):1,width=height*mix(.69,.96,rank);
    const row={...tree,width,kind,type,distance,ink:rank,old,young:!old,community:old?1:2,stand:old?1:2,
     northForkForm:old?(rank<.43?6:0):height<8?4:5,color:old?0xa5bc99:0xc3cd9e,
     radius:Math.hypot(height*.55,width*.50)};
    (distance<163?sites.conifers:sites.ridge).push(row);
   }
  }
 }
 growAlderValley(track,sites,ground,occupied,low);
}

function growAlderValley(track,sites,ground,occupied,low){
 const pitch=low?15.8:12.7,field={};
 for(let j=Math.ceil(120/pitch);j<405/pitch;j++)for(let i=Math.ceil(108/pitch);i<580/pitch;i++){
  const x=pitch*(i+.93*roll(i+44,j-37)),z=pitch*(j+.94*roll(i-71,j+19));
  const {lift,draw,foot}=valleyAt(x,z,field);
  const age=roll(i+64,j-43),rank=roll(j-49,i+83);
  // Taller trees hold the high banks. Young alder and conifers follow the
  // crest's lee and margins so the across-valley silhouette stays broken.
  const mass=smooth(2.5,15,lift),cohort=noise(x*.019+8,z*.018-8);
  const continuity=(.52+.48*smooth(.16,.68,cohort))*Math.max(mass,foot*.78);
  if(rank>continuity||draw>.44||!foot)continue;
  const hit=track.project(x,z),distance=Math.abs(hit.lateral);
  const y=ground(x,z);
  if(distance<35||distance>224||y<24||grade(ground,x,z,3.2)>1.21)continue;
  const old=lift>9&&age>.19,kind=old?(cohort>.50?2:0):1;
  const height=(old?mix(24,40,age):mix(9,20,age))*mix(.87,1.08,cohort);
  if(!occupied.add(x,z,Math.max(4.5,height*.28)))continue;
  const width=height*mix(.73,.98,rank);
  const tree={x,z,y:seats(ground,x,z),s:hit.s,lateral:hit.lateral,width,distance,height,kind,old,
   yaw:tau*roll(i-23,j+110),ink:rank,radius:Math.hypot(height*.56,width*.49)};
  if(!old&&foot>.37&&cohort>.65){
   sites.riparian.push({...tree,height:height*.61,variant:i%2===0?0:1,aspect:.89+.28*cohort,watershed:true,
    species:'river',vineMaple:age<.48,color:0xafc19a});
  }else{
   const row={...tree,type:kind===2?0:kind===1?1:2,young:!old,community:old?1:2,stand:old?1:2,
    northForkForm:old?(kind===2?0:6):5,color:old?0xa3b497:0xb0c4a0};
   (distance<109?sites.conifers:sites.ridge).push(row);
  }
 }
}

export function plantAlderOverlook(track,ground,floor,shrubs,low){
 const field={};
 const occupied=Object.fromEntries(Object.entries(floor).map(([kind,rows])=>{
  const index=forestStemIndex();
  for(const p of rows)index.add(p.x,p.z,.56);
  return [kind,index];
 }));
 for(const [k,[start,end,side]] of [[1730,1870,1],[1840,1935,-1],[1930,2090,-1],[2005,2160,1],
  [2170,2250,-1],[2360,2500,-1],[2470,2655,-1],[2490,2620,1],[2620,2750,1],[2730,2860,-1]].entries()){
  for(let s=start;s<end;s+=low?10:7){
   const p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
   const q=roll(s,k*37),u=roll(s-18,k),d=side*(10.8+18.2*q+4*u);
   const x=p.x+c*d,z=p.z-n*d,hit=track.project(x,z),y=ground(x,z);
   const {moist,floor:cover}=alderOverlookAt(x,z,field);
   if(Math.abs(hit.lateral)<track.width+4.1||avoidWorks(x,z)<.88||grade(ground,x,z,1.3)>.97)continue;
   const family=moist>.20||cover>.32||q>.58?'fern':u>.37?'grass':'stone';
   const copies=low?3:5;
   for(let j=0;j<copies;j++){
    const a=roll(s+j,73*k),v=roll(s+73,j-25*k),spread=family==='stone'?3.3:4.7;
    const xx=x+(a-.5)*spread,zz=z+(v-.5)*spread,near=track.project(xx,zz);
    const drop=Math.abs(ground(xx,zz)-y);
    if(Math.abs(near.lateral)<track.width+3.9||drop>1.45||
       !occupied[family].add(xx,zz,.56))continue;
    floor[family].push({x:xx,z:zz,y:ground(xx,zz)-.061,d:Math.abs(near.lateral),type:j%3,
     dx:(ground(xx+.5,zz)-ground(xx-.5,zz)),dz:(ground(xx,zz+.5)-ground(xx,zz-.5)),
     shade:moist,low:true,tint:family==='fern'?0xa5b895:family==='grass'?0xb5b283:0x918c82,
     scale:family==='fern'?mix(.70,1.42,a):family==='stone'?mix(.19,.61,a):mix(.33,.92,a),yaw:tau*v});
   }
   if(cover>.24&&u>(low?.71:.43)&&Math.abs(hit.lateral)>12.5&&!shrubs.some(p=>Math.hypot(p.x-x,p.z-z)<2.5)){
    shrubs.push({x,z,y:y-.14,d:Math.abs(hit.lateral),height:mix(.91,2.0,u),yaw:tau*q,kind:'shade',variant:Number(q>.5),shade:u,tint:0xa6b99a});
   }
  }
 }
}

// Low longitudinal spurs remain continuous with the DEM, with an eroded
// saddle between each crest. The southern road and its cutbanks stay outside.
const divideSpurs=[
 [-664,-904,170,105,.45,21],[-328,-970,188,115,.72,24],
 [-118,-889,150,108,-.75,18],[103,-1005,161,118,-.54,26],
 [282,-936,150,110,-.83,21]
].map(([x,z,l,w,a,height])=>({x,z,l,w,c:Math.cos(a),s:Math.sin(a),height}));

// Higher ribs follow the divides between the measured hanging valleys.
// Axes start at a tapered toe, climb to a broken ridge then fade into
// the headwater plateau. The southern spurs connect to the existing till
// benches. Keep the *whole* new field beyond the surveyed road corridor.
const hangingValleys=[
 // toe X/Z, head X/Z, half-width, relief and lateral bend, in metres
 [-1001,-862,-1255,-1368,208,72,-31],[-773,-1110,-895,-1662,177,91,56],
 [-640,-1261,-489,-1624,171,53,29],[-196,-1037,-358,-1573,217,74,35],
 [101,-1064,259,-1547,195,61,-58],[276,-897,514,-1306,136,48,23],
 [429,-994,604,-1269,117,57,-17],[614,-898,948,-1369,181,69,-47],
 [855,-1136,1094,-1585,171,87,-41],[1188,-958,1374,-1532,217,58,48],
 [1244,-654,1723,-834,154,74,26],[1134,-333,1660,-480,151,48,-39],
 [1321,-142,1697,-135,159,69,18]
].map(([x,z,hx,hz,w,height,bend])=>{
 const length=Math.hypot(hx-x,hz-z);
 return {x,z,dx:(hx-x)/length,dz:(hz-z)/length,w,height,bend,length};
});

function hangingRelief(x,z){
 if(z>0||x<1050&&z> -838)return 0;
 let rib=0,wash=0;
 for(const b of hangingValleys){
  const x0=x-b.x,z0=z-b.z;
  const t=(x0*b.dx+z0*b.dz)/b.length;
  if(t<0||t>1.21)continue;
  const transverse=x0*b.dz-z0*b.dx;
  if(Math.abs(transverse)>2.1*b.w)continue;
  const q=(transverse-b.bend*Math.sin(4.65*t))/b.w;
  const spine=q+.105*Math.sin(11.*t+.64*q);
  const shoulder=1-smooth(.046,1.15,Math.abs(spine));
  const bed=1-smooth(.06,.43,Math.abs(spine-.69+.23*t));
  const cut=1-smooth(.10,.26,Math.abs(spine+.47-.21*t));
  const slope=smooth(0,.67,t)*(1-smooth(.72,1.21,t));
  const rock=1-smooth(.015,.31,Math.abs(spine));
  rib=Math.max(rib,b.height*slope*(.76*shoulder+.24*rock)*(.86+.23*noise(x*.012,z*.011)));
  wash=Math.max(wash,b.height*slope*(.28*bed+.19*cut));
 }
 return (rib-wash)*(1-smooth(-91,0,z))*smooth(0,65,Math.max(x-1050,-838-z));
}

// Shoulders of the high divide behind the original hanging valleys.
// Each run climbs from a forested toe to an offset crest. The inside
// flank drains down an asymmetric gully; its neighbour has a wider,
// shallower bench. The widths resolve on the low survey grid as well.
const headwalls=[
 // toe, crest, broad half-width, crest height, lateral offset
 [-1070,-855,-1378,-1370,335,126,51],[-854,-1014,-685,-1515,351,98,-65],
 [-600,-864,-454,-1420,265,112,32],[-231,-942,-352,-1651,307,161,79],
 [-211,-942,-19,-1453,209,84,-42],[137,-1006,347,-1586,363,126,-88],
 [433,-870,617,-1396,245,78,61],[716,-837,953,-1436,338,159,44],
 [1055,-863,1245,-1310,251,122,-32],[1153,-719,1594,-873,322,93,29],
 [1114,-486,1556,-285,243,106,-75],[1148,-173,1531,-71,206,70,-23],
 [1204,-421,1594,-509,178,84,-32],[1229,-294,1467,-149,178,79,24]
].map(([x,z,hx,hz,width,height,bend])=>{
 const length=Math.hypot(hx-x,hz-z);
 return {x,z,dx:(hx-x)/length,dz:(hz-z)/length,width,height,bend,length};
});

function upperDivide(x,z){
 if(x<1050&&z> -838||z>165)return 0;
 let rock=0,drain=0;
 const shift=noise(x*.0046-11,z*.0041+8)-.5;
 for(const b of headwalls){
  const u=x-b.x,v=z-b.z,rise=(u*b.dx+v*b.dz)/b.length;
  if(rise<0||rise>1.58)continue;
  const across=(u*b.dz-v*b.dx-b.bend*Math.sin(rise*5.86))/b.width;
  if(Math.abs(across)>1.58)continue;
  const ridge=across+.27*shift+.079*Math.sin(9.7*rise+.8*across);
  const high=smooth(.03,1.02,rise)*(1-smooth(.88,1.58,rise));
  const slope=1-smooth(.015,ridge<0?1.19:.92,Math.abs(ridge));
  const crest=1-smooth(.02,.45,Math.abs(ridge));
  const sideDraw=1-smooth(.035,.34,Math.abs(ridge+.43-.24*rise));
  const saddle=1-.26*smooth(.45,.84,rise)*(1-smooth(.06,.40,Math.abs(ridge+.10)));
  const hill=b.height*high*(.73*slope+.27*crest)*saddle;
  rock=Math.max(rock,hill);
  drain=Math.max(drain,sideDraw*hill*(.27+.13*shift));
 }
 if(rock===0)return 0;
 const ribs=noise(x*.012+z*.0057,z*.011),spurs=noise(z*.018+11,x*.012-z*.01);
 return (rock-drain)*(.72+.34*ribs+.24*shift+.24*spurs)*smooth(0,145,Math.max(x-1050,-838-z))*(1-smooth(68,165,z));
}

export function alderDivideShoulders(x,z,d){
 if(d<113)return 0;
 const distant=hangingRelief(x,z)*smooth(113,193,d)+upperDivide(x,z)*smooth(113,142,d);
 return distant+tillShoulders(x,z,d);
}

function tillShoulders(x,z,d){
 if(x< -875||x>347||z< -1220||z> -711||d<113)return 0;
 let lift=0,cut=0;
 for(const b of divideSpurs){
  const dx=x-b.x,dz=z-b.z,u=(dx*b.c+dz*b.s)/b.l,v=(-dx*b.s+dz*b.c)/b.w;
  const ridge=v+.20*Math.sin(4*u),core=1-smooth(.06,1.08,Math.hypot(u,ridge));
  const gulch=(1-smooth(.08,.36,Math.abs(ridge-.72)))*(1-smooth(.50,.99,Math.abs(u)));
  lift=Math.max(lift,b.height*core*(.88+.12*Math.cos(7*u+4*v)));
  cut=Math.max(cut,b.height*.29*gulch);
 }
 return (lift-cut)*smooth(113,140,d)*smooth(711,810,-z)*(1-smooth(309,347,x));
}

const divideBlocks=[
 [-717,-879,219,167,.34,0],[-502,-750,172,114,-.41,1],[-413,-1057,241,138,.28,0],
 [-207,-848,207,132,-.24,1],[-121,-1036,144,169,-.52,0], [83,-856,210,130,.21,0],
 [246,-996,214,148,.52,0],[396,-792,194,108,-.26,1],[566,-947,209,159,-.64,0],
 [731,-740,171,131,.36,2], [909,-898,229,194,.28,0],[1066,-621,148,121,-.66,1],
 [1180,-443,199,140,.46,2],[1258,-278,183,129,-.35,0],[1058,-254,168,116,.28,1],
 [1147,-79,201,111,.63,0],
 [-769,-1371,261,184,.53,0],[-370,-1465,248,218,-.37,0],
 [-84,-1583,246,151,.42,2],[198,-1233,224,155,-.38,0],
 [415,-1219,197,152,.66,0],[622,-1365,217,193,.59,2],
 [855,-1236,254,151,-.29,0],[1136,-1460,277,171,-.41,0],
 [1369,-1315,238,156,.54,2],
 [-902,-1093,131,91,-.13,1],[-605,-1262,126,91,.27,2],
 [341,-1086,154,78,-.64,2],[656,-1078,161,91,-.86,0],
 [1200,-804,113,83,.11,1],[1495,-537,151,84,-.29,2],
 [1513,-310,214,124,.23,2],[1469,-142,184,111,-.54,0],
 [1361,-391,164,103,.59,0],[1431,15,120,73,-.27,1]
].map(([x,z,l,w,a,kind])=>({x,z,l,w,c:Math.cos(a),s:Math.sin(a),kind}));

export function alderDivideForest(x,z,out={}){
 out.cover=0;out.kind=0;
 if(z< -1750||z>80||x< -1070||x>1600||x<870&&z> -570)return out;
 const xj=x+43*(noise(x*.0083+8,z*.0102-17)-.5),zj=z+37*(noise(x*.0071-11,z*.0097+23)-.5);
 for(const b of divideBlocks){
  const dx=xj-b.x,dz=zj-b.z,u=(dx*b.c+dz*b.s)/b.l,v=(-dx*b.s+dz*b.c)/b.w;
  const w=1-smooth(.27,1.06,Math.hypot(u,v+.19*Math.sin(u*4.6)));
  if(w>out.cover){out.cover=w;out.kind=b.kind;}
 }
 return out;
}

// All distances use the live road datum. Existing trees stay in place and
// retain their near meshes. Only the outer stand can use the distant crown.
export function growAlderDivide(track,sites,ground,low){
 if(track.layout!=='grand')return;
 const field={},occupied=forestStemIndex();
 for(const layer of [sites.conifers,sites.riparian,sites.ridge])for(const p of layer){
  const {cover}=alderDivideForest(p.x,p.z,field);
  if(!cover)continue;
  occupied.add(p.x,p.z,Math.max(4,Math.min(11,p.height*.35)));
  if(layer===sites.ridge&&p.distance>154&&p.height>=11&&cover>.22)p.divideForest=true;
 }
 const pitch=low?25.8:20.2;
 for(let j=Math.ceil(-1745/pitch);j<80/pitch;j++)for(let i=Math.ceil(-1065/pitch);i<1600/pitch;i++){
  const x=pitch*(i+roll(i+28,j+60)*.92),z=pitch*(j+roll(i-46,j+5)*.91);
  const {cover,kind}=alderDivideForest(x,z,field);
  if(!cover)continue;
  const cohort=noise(x*.013-74,z*.014+12),gap=noise(x*.027+19,z*.032-4);
  const rank=roll(i-143,j+81),age=roll(i+27,j-86);
  if(rank>cover*(.32+.68*smooth(.23,.64,.73*cohort+.27*gap)))continue;
  const distance=Math.abs(track.project(x,z).lateral),y=ground(x,z),slope=grade(ground,x,z,5.5);
  if(distance<136||y<31||y>377||slope>1.05||!occupied.add(x,z,9.2))continue;
  const fir=kind===0&&age>.27,early=kind===1;
  const sheltered=smooth(.21,.69,.64*cohort+.36*gap)*(1-smooth(.64,1.03,slope));
  const height=(early?mix(9.3,21.5,age):mix(17,34,age))*mix(.84,1.09,cohort)
   *(1+.28*sheltered)*(1-.34*smooth(262,383,y));
  const width=height*mix(.79,1.09,rank)*(1+.21*sheltered);
  sites.ridge.push({x,z,y:seats(ground,x,z),distance,height,width,yaw:tau*roll(i+52,j-19),
   radius:Math.hypot(height*.55,width*.60),ink:rank,kind:early?1:fir?0:2,old:!early,
   divideForest:true});
 }
}

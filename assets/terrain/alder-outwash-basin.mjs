import {forestStemIndex} from './forest-habitat.mjs';

const mix=(a,b,w)=>a+(b-a)*w;
const smooth=(a,b,x)=>{const f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
const tau=Math.PI*2;
function hash(i,j){
 const n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return(Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
}

// The small survey hollows drain down one valley side. A wider forebay
// retains sediment upstream while the old flood basin remains downstream.
const channel=[
 [52,-556,16.16,10.7,6.1],[58,-541,15.98,14.8,7.6],[51,-524,15.42,16.2,3.7],
 [41,-503,14.74,19.2,.8],[32,-482,14.55,13.8,.2],[17,-466,14.26,10.8,2.8],
 [-4,-450,13.93,9.2,11.45],[-25,-432,13.58,12.8,3.1],[-37,-415,13.24,16.7,1.3],
 [-39,-400,12.89,13.8,3.2],[-49,-379,12.61,10.8,7.7],[-61,-363,12.35,11.5,4.1],
 [-66,-345,12.03,12.4,1.7],[-66,-329,11.89,9.7,.25]
];
const fork=[
 [82,-402,15.48,6.8,2.6],[73,-390,15.36,13.8,2.9],[59,-381,15.19,18.2,3.7],
 [43,-376,14.91,19.2,6.6],[23,-373,14.32,16.1,10.7],[4,-373,13.81,12.6,11.1],
 [-16,-373,13.07,10.5,9.3],[-33,-375,12.73,11.7,8.2],[-50,-379,12.59,11.8,7.1]
];
const courses=[channel,fork];
export const alderOutwashCourses=courses.map(course=>course.map(([x,z,level,width])=>[x,z,level,width]));
const coursesSigns=courses.map(course=>course.slice(0,-1).map((a,i)=>{
 const b=course[i+1],dx=b[0]-a[0],dz=b[1]-a[1];
 return {a,b,dx,dz,denom:dx*dx+dz*dz};
}));

// A lateral till fan descends obliquely to the road, carving channels
// between raised rocky banks. Farther around the bend the same slope opens
// into the upstream meadow and a retained strip along the working lane.
const fans=[
 [258,-668,189,-800,54,10.3,5.6,16],[229,-656,151,-766,48,8.8,4.9,-14],
 [173,-652,104,-743,46,8.0,5.4,17],[118,-640,62,-726,42,6.6,4.0,-12]
].map(([x,z,hx,hz,w,rise,depth,bend])=>{
 const len=Math.hypot(hx-x,hz-z);
 return {x,z,ux:(hx-x)/len,uz:(hz-z)/len,len,w,rise,depth,bend};
});
const landing={x:151,z:-410,angle:.68,width:19,length:34};
const landingCos=Math.cos(landing.angle),landingSin=Math.sin(landing.angle);
const workLane=[[123,-451],[129,-436],[138,-423],[146,-412]];
const workLaneSegments=workLane.slice(0,-1).map(([x,z],i)=>{
 const [nx,nz]=workLane[i+1],dx=nx-x,dz=nz-z;
 return {x,z,dx,dz,len2:dx*dx+dz*dz};
});
function landingRadius(x,z,margin=0){
 const dx=x-landing.x,dz=z-landing.z;
 return Math.hypot((dx*landingCos-dz*landingSin)/(landing.width+margin),
  (dx*landingSin+dz*landingCos)/(landing.length+margin));
}
function workLaneDistance(x,z){
 let nearest=Infinity;
 for(const a of workLaneSegments){
  const dx=x-a.x,dz=z-a.z,t=Math.max(0,Math.min(1,(dx*a.dx+dz*a.dz)/a.len2));
  nearest=Math.min(nearest,Math.hypot(dx-a.dx*t,dz-a.dz*t));
 }
 return nearest;
}
export const alderOutwashLandingAt=(x,z,margin=0)=>landingRadius(x,z,margin)<.88||
 x>110&&x<155&&z> -458&&z< -403&&workLaneDistance(x,z)<2.3+margin*.58;
export function alderOutwashApron(x,z){
 const r=landingRadius(x,z,4),aggregate=1-smooth(.53,1.03,r);
 const access=(1-smooth(1.25,3.35,workLaneDistance(x,z)))*smooth(-458,-441,z);
 return Math.max(aggregate,access*.93)*(.86+.14*Math.sin(.88*x-.56*z)**2);
}

export function alderOutwashAt(x,z,out={}){
 out.relief=out.soil=out.water=out.bank=out.width=out.level=0;
 if(x< -112||x>363||z< -835||z> -285)return out;
 if(x<97&&z> -589&&z< -301){
  for(const [k,course] of coursesSigns.entries()){
   let nearest=Infinity,node=0,t=0;
   for(const [i,{a,dx,dz,denom}] of course.entries()){
    const u=x-a[0],v=z-a[1],p=Math.max(0,Math.min(1,(u*dx+v*dz)/denom));
    const range=(u-p*dx)**2+(v-p*dz)**2;
    if(range<nearest){nearest=range;node=i;t=p;}
   }
   const {a,b}=course[node],width=mix(a[3],b[3],t);
   const v=Math.sqrt(nearest)/width;
   const p=node+t,fade=smooth(0,k?.70:1.6,p)*(k?1:1-smooth(channel.length-3,channel.length-1,p));
   const bed=1-smooth(.56,1.20,v),shelf=smooth(.84,1.16,v)*(1-smooth(1.30,1.77,v));
   const flow=bed*fade;
   if(flow>out.water){out.level=mix(a[2],b[2],t);out.width=width;}
   out.water=Math.max(out.water,flow);
   out.bank=Math.max(out.bank,shelf*fade);
   const ground=fade*(-mix(a[4],b[4],t)*bed+.95*shelf);
   if(ground<0)out.relief=Math.min(out.relief,ground);
   else if(out.relief>=0)out.relief=Math.max(out.relief,ground);
   out.soil=Math.max(out.soil,fade*(.65*bed+.45*shelf));
  }
 }
 if(x>114&&x<184&&z> -452&&z< -371){
  const pad=1-smooth(.53,1.03,landingRadius(x,z,4));
  out.relief+=Math.max(-2.5,Math.min(2.5,.19*(150-x)-.04*(z+408)))*pad;
 }
 if(z< -634){
  for(const b of fans){
   const dx=x-b.x,dz=z-b.z,u=(dx*b.ux+dz*b.uz)/b.len;
   if(u<-.14||u>1.13)continue;
   const v=(dz*b.ux-dx*b.uz-b.bend*Math.sin(4.6*u))/b.w;
   if(Math.abs(v)>1.38)continue;
   const fade=smooth(-.13,.20,u)*(1-smooth(.70,1.13,u));
   const run=1-smooth(.05,.37,Math.abs(v));
   const rib=(1-smooth(.06,.65,Math.abs(v-.60-.09*Math.sin(8*u))));
   const toe=(1-smooth(.38,1.25,Math.abs(v)))*(1-smooth(.13,.47,u));
   const bedding=.79+.21*Math.cos(17*u+4*v);
   out.relief+=fade*(b.rise*rib*bedding-b.depth*run+1.91*toe);
   out.bank=Math.max(out.bank,rib*fade);
   out.soil=Math.max(out.soil,fade*(.64*rib+.46*run+.35*toe));
  }
 }
 return out;
}

export function alderOutwashGrade(x,z,d,field){
 if(d<25)return 0;
 return alderOutwashAt(x,z,field).relief*smooth(25,49,d);
}

export function stampAlderOutwash(data,n,minX,minZ,kx,kz){
 const field={};
 for(let j=Math.max(0,Math.floor((-835-minZ)*kz));j<Math.min(n,Math.ceil((-285-minZ)*kz));j++){
  for(let i=Math.max(0,Math.floor((-112-minX)*kx));i<Math.min(n,Math.ceil((363-minX)*kx));i++){
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz,{soil,water,bank}=alderOutwashAt(x,z,field);
   const offset=4*(j*n+i);
   data[offset+2]=Math.max(data[offset+2],Math.round(Math.max(water*.87,bank*.44)*251));
   data[offset+3]=Math.max(data[offset+3],Math.round(219*Math.min(1,soil)));
  }
 }
}

const stands=[
 [271,-692,56,32,.67,5,12,'young'],[280,-763,86,49,-.37,18,35,'mature'],
 [231,-710,63,37,.22,15,28,'mature'],[229,-675,50,26,-.26,4,10,'alder'],
 [182,-711,60,42,-.41,6,15,'young'],[146,-761,83,39,-.61,19,34,'mature'],
 [109,-686,67,32,.69,8,18,'young'],[82,-654,44,33,.46,3.8,9,'alder'],
 [12,-574,57,33,.56,17,28,'mature'],[19,-548,43,25,-.62,4.2,9,'alder'],
 [14,-482,72,35,-.72,5.5,11.5,'alder'],[-43,-466,57,40,-.59,18,28,'mature'],
 [35,-420,65,30,-.68,4.1,11,'alder'],[-75,-413,56,37,-1.10,16,31,'mature'],
 [-11,-352,65,20,-.49,4.5,9.4,'alder'],[65,-345,64,28,-.77,12,23,'mature'],
 [162,-445,65,24,.68,6,13,'young'],[186,-387,69,32,.71,17,28,'mature'],
 [225,-329,71,29,-.48,4.8,11,'alder'],[204,-298,69,33,.41,13,28,'mature']
].map(([x,z,len,w,angle,lo,hi,kind])=>({x,z,len,w,c:Math.cos(angle),s:Math.sin(angle),lo,hi,kind}));

function grade(ground,x,z,r){
 return Math.hypot(ground(x-r,z)-ground(x+r,z),ground(x,z-r)-ground(x,z+r))/(r*2);
}

export function growAlderOutwash(track,sites,ground,low){
 if(track.layout!=='grand')return;
 const field={},occupied=forestStemIndex();
 for(const [type,rows] of Object.entries(sites)){
  sites[type]=rows.filter(p=>{
   if(p.x< -145||p.x>374||p.z< -830||p.z> -260)return true;
   const {water,level}=alderOutwashAt(p.x,p.z,field);
   if(water>.17&&ground(p.x,p.z)<level+.19||alderOutwashLandingAt(p.x,p.z,3))return false;
   occupied.add(p.x,p.z,Math.max(3.1,Math.min(8.9,p.height*.29)));
   return true;
  });
 }
 for(const [k,b] of stands.entries()){
  const old=b.kind==='mature',alder=b.kind==='alder',pitch=old?(low?19:15.2):(low?13.8:9.7);
  for(let j=-Math.floor(b.w/pitch);j<=b.w/pitch;j++)for(let i=-Math.floor(b.len/pitch);i<=b.len/pitch;i++){
   const a=(i+.90*(hash(i+11*k,j)-.5))*pitch,v=(j+.92*(hash(i,j-29*k)-.5))*pitch;
   const x=b.x+b.c*a-b.s*v,z=b.z+b.s*a+b.c*v;
   const edge=(a/b.len)**2+(v/b.w+.24*Math.sin(a*.067))**2;
   const age=hash(i+76,j+k*44),roll=hash(i-13*k,j+41);
   if(edge>1||roll<.11+.34*edge||alderOutwashLandingAt(x,z,4))continue;
   const hit=track.project(x,z),d=Math.abs(hit.lateral),y=ground(x,z),{water,level,bank}=alderOutwashAt(x,z,field);
   if(d<(old?26:17.8)||d>208||grade(ground,x,z,2.2)>.99||water>.19&&y<level+.22||bank>.74&&!old)continue;
   const height=mix(b.lo,b.hi,.05+.95*age);
   if(!occupied.add(x,z,Math.max(3.2,height*(old?.33:.36))))continue;
   const foot=Math.min(y,ground(x-.5,z),ground(x+.5,z),ground(x,z-.5),ground(x,z+.5))-.11;
   const p={x,z,y:foot,s:hit.s,lateral:hit.lateral,height,yaw:tau*hash(j+27,i*k-9),outwash:true};
   if(alder){
    sites.riparian.push({...p,kind:2,variant:k%3,aspect:mix(.89,1.23,roll),species:'river',
     watershed:true,vineMaple:age<.57,color:0xb4c09b});
   }else{
    const kind=old?(age>.45?2:0):1,width=height*mix(.71,.98,age);
    const row={...p,kind,width,distance:d,ink:age,old,young:!old,type:kind===0?2:kind===2?0:1,
     community:old?1:2,northForkForm:old?(roll>.44?6:0):height<8?4:5,color:old?0xa9b998:0xb8c5a1,
     radius:Math.hypot(height*.54,width*.47)};
    (d<138?sites.conifers:sites.ridge).push(row);
   }
  }
 }
}

export function plantAlderOutwash(track,ground,floor,shrubs,low){
 const field={},step=low?8.7:6.3,occupied=forestStemIndex();
 function aboveWater(p){
  const {water,level}=alderOutwashAt(p.x,p.z,field);
  return !alderOutwashLandingAt(p.x,p.z,1)&&!(water>.17&&ground(p.x,p.z)<level+.08);
 }
 for(const kind of ['fern','grass','stone'])floor[kind]=floor[kind].filter(aboveWater);
 for(let i=shrubs.length-1;i>=0;i--)if(!aboveWater(shrubs[i]))shrubs.splice(i,1);
 for(const layer of [floor.fern,floor.grass,floor.stone,shrubs])for(const p of layer){
  if(p.x> -96&&p.x<320&&p.z> -795&&p.z< -302)occupied.add(p.x,p.z,.82);
 }
 for(let j=Math.floor(-790/step);j< -311/step;j++)for(let i=Math.floor(-100/step);i<328/step;i++){
  const x=step*(i+.94*hash(i-47,j+24)),z=step*(j+.89*hash(i+64,j-18));
  const {water,bank,soil,level}=alderOutwashAt(x,z,field),roll=hash(i+3,j-28),shade=hash(i+32,j+90);
  if(roll>Math.max(bank*.92,soil*.76)||alderOutwashLandingAt(x,z,2))continue;
  const d=Math.abs(track.project(x,z).lateral),y=ground(x,z);
  if(d<track.width+5.3||d>125||water>.14&&y<level+.18||grade(ground,x,z,1.2)>1.08||
     !occupied.add(x,z,.80))continue;
  const dx=(ground(x+.45,z)-ground(x-.45,z))/.90,dz=(ground(x,z+.45)-ground(x,z-.45))/.90;
  const props={x,z,y:y-.076,dx,dz,d,yaw:tau*shade,shade:soil,low:true};
  if(bank>.34&&shade>.65)shrubs.push({...props,height:mix(.8,1.74,shade),tint:0xa8bc94,kind:'shade',variant:i%2===0?0:1});
  else if(bank>.42&&z< -650&&shade<.26)floor.stone.push({...props,scale:mix(.43,1.54,shade),type:0,tint:0x858479});
  else if(water>.15||shade>.46)floor.fern.push({...props,scale:mix(.56,1.27,shade),type:1,tint:0xa6b791});
  else floor.grass.push({...props,scale:mix(.32,.88,shade),type:2,tint:0xb6b58d});
 }
}

export function alderOutwashDecks(track,ground){
 return [[145,-412,.83,7,8.7,5,.63],[158,-419,.80,5.7,6.8,3,.49]].flatMap(
  ([x,z,yaw,width,length,levels,diameter],i)=>{
   const c=Math.cos(yaw),s=Math.sin(yaw),feet=[];
   for(const a of [-.51,.51])for(const b of [-.55,.55]){
    const xf=x+c*a*width+s*b*length,zf=z-s*a*width+c*b*length;
    if(Math.abs(track.project(xf,zf).lateral)<track.width+13)return [];
    feet.push(ground(xf,zf));
   }
   if(Math.max(...feet)-Math.min(...feet)>2.0)return [];
   return [{x,z,y:Math.max(...feet)+.16,yaw,width,length,levels,diameter,station:6757+i*11}];
  });
}

export const alderOutwashRockFaces=[
 [254,-670,.49,37,13,2.87,1,0x949185],
 [226,-689,.29,46,18,3.60,0,0x989383],
 [191,-678,.29,31,16,2.75,2,0x8b8b80],
 [166,-701,.50,44,18,2.85,1,0x8c8e84]
];

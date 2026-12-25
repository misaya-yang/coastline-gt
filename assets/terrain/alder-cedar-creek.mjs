import {alderCedarCreekFields} from './woodland-v98/alder-cedar-creek-fields.mjs';
import {alderReliefTiles,sampleAlderReliefTile} from './alder-watershed.mjs';
import {alderValleyShoulder} from './alder-overlook.mjs';
import {forestStemIndex} from './forest-habitat.mjs';
import {alderCreek} from './alder-ridge.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
const tau=Math.PI*2;
const limits=[30,729,133,525];

const channel=[
 [184,327,30.4,4.8,-4.1],[173,316,26.6,5.3,-3.3],[159,299,24.8,5.6,-3.1],
 [150,286,23.2,6.7,-5.6],[143,270,22.4,6.2,-8.5],[140,255,21.7,6.7,-6.4],
 [134,239,19.8,7.3,-1.8],[125,226,18.8,8.4,-.9],[116,221,18.35,9.1,-3.4],
 [107,216,17.95,9.6,-6.6],[96,209,17.4,8.3,-4.4],[85,203,16.9,5.4,-3.5]
];
export const alderCedarCreekCourse=channel.map(([x,z,h,w])=>[x,z,h,w]);
const creekSegments=channel.slice(0,-1).map((a,i)=>{
 const b=channel[i+1],dx=b[0]-a[0],dz=b[1]-a[1];
 return {a,b,dx,dz,len2:dx*dx+dz*dz};
});

function channelAt(x,z,out){
 out.level=out.stream=out.bed=0;
 if(x<72||x>197||z<188||z>342)return;
 let best=Infinity;
 for(const {a,b,dx,dz,len2} of creekSegments){
  const u=x-a[0],v=z-a[1],t=Math.max(0,Math.min(1,(u*dx+v*dz)/len2));
  const d2=(u-dx*t)**2+(v-dz*t)**2;
  if(d2>=best)continue;
  best=d2;
  out.level=mix(a[2],b[2],t);out.bed=mix(a[4],b[4],t);out.stream=1-smooth(.7,1.41,Math.sqrt(d2)/mix(a[3],b[3],t));
 }
}

export function alderCedarCreekAt(x,z,out={},scratch={}){
 out.relief=out.wash=out.cover=out.level=out.stream=0;
 const [a,b,c,d]=limits;
 if(x<a||x>b||z<c||z>d)return out;
 for(const tile of alderReliefTiles(alderCedarCreekFields)){
  if(x<tile.x||x>=tile.maxX||z<tile.z||z>=tile.maxZ)continue;
  sampleAlderReliefTile(tile,x,z,scratch);
  out.relief+=scratch.relief;
  out.wash=Math.max(out.wash,scratch.wash);out.cover=Math.max(out.cover,scratch.cover);
 }
 channelAt(x,z,out);
 return out;
}

function protect(x,z){
 // Keep the established main creek and the red bridge opening.
 return smooth(13,35,Math.abs(z-alderCreek(x)))*smooth(97,151,Math.hypot(x-675,z-155))*
  (1-smooth(508,525,z))*smooth(30,51,x)*(1-smooth(704,729,x));
}

export function alderCedarCreekGrade(x,z,d,out,scratch){
 if(d<=23)return 0;
 const {relief,stream,bed}=alderCedarCreekAt(x,z,out,scratch);
 if(!relief&&!stream)return 0;
 // Existing mid-distance shoulders stay readable across the opposite valley.
 const old=alderValleyShoulder(x,z,d,scratch);
 const blend=(1-smooth(3.0,16,Math.abs(old)))*protect(x,z)*smooth(23,47,d);
 return Math.max(-12.5,Math.min(10.7,mix(relief,bed,stream)))*blend;
}

export function stampAlderCedarCreek(data,n,minX,minZ,kx,kz){
 const [a,b,c,d]=limits,out={},scratch={};
 for(let j=Math.max(0,Math.floor((c-minZ)*kz));j<Math.min(n,Math.ceil((d-minZ)*kz));j++){
  for(let i=Math.max(0,Math.floor((a-minX)*kx));i<Math.min(n,Math.ceil((b-minX)*kx));i++){
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz,{wash,cover,stream}=alderCedarCreekAt(x,z,out,scratch);
   const gain=protect(x,z),k=4*(j*n+i);
   data[k+2]=Math.max(data[k+2],Math.round(239*gain*Math.max(wash,stream*.84)));
   data[k+3]=Math.max(data[k+3],Math.round(230*gain*cover));
  }
 }
}

const groves=[
 [87,282,52,27,.48,18,33,'cedar'],[103,267,49,23,.74,7,14,'young'],
 [127,294,62,30,.62,21,36,'cedar'],[139,279,59,36,-.46,14,27,'fir'],
 [154,245,56,26,.60,19,36,'cedar'],[124,242,57,23,.65,4.8,10,'alder'],
 [97,211,38,19,.42,5.2,12,'alder'],[151,219,44,23,-.38,6,14,'young'],
 [177,227,65,36,-.57,19,35,'fir'],[205,199,52,27,-.48,8,17,'young'],
 [186,136,61,37,-.48,4.3,10.3,'alder'],[231,128,58,35,.24,14,29,'fir'],
 [253,206,57,27,.26,4.5,13,'alder'],[269,241,58,27,.67,14,29,'fir'],
 [321,227,63,35,.69,7.8,19,'young'],[324,297,62,24,.51,18,36,'cedar'],
 [372,355,73,38,.47,21,37,'fir'],[407,382,62,31,.74,5,14,'young'],
 [465,429,89,49,.30,24,42,'cedar'],[512,457,79,44,-.27,19,35,'fir'],
 [564,460,71,39,.42,7,16,'young'],[610,450,75,41,-.20,20,35,'cedar'],
 [604,387,79,50,-.35,18,33,'fir']
].map(([x,z,len,w,angle,lo,hi,kind])=>({x,z,len,w,c:Math.cos(angle),s:Math.sin(angle),lo,hi,kind}));

function hash(i,j){
 const n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return (Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
}
function inclination(ground,x,z,r){
 return Math.hypot(ground(x-r,z)-ground(x+r,z),ground(x,z-r)-ground(x,z+r))/(r*2);
}
function drowned(point,ground,fields){
 if(point.x<70||point.x>204||point.z<180||point.z>350)return false;
 channelAt(point.x,point.z,fields);
 return fields.stream>.08&&ground(point.x,point.z)<fields.level+.19;
}

export function growAlderCedarCreek(track,sites,ground,low){
 const out={},scratch={},stems=forestStemIndex(),promoted=[];
 for(const [key,rows] of Object.entries(sites)){
  sites[key]=rows.filter(p=>{
   if(p.x<22||p.x>712||p.z<101||p.z>536)return true;
   if(drowned(p,ground,out))return false;
   const hit=p.s===undefined||p.lateral===undefined?track.project(p.x,p.z):p;
   const distance=Math.abs(hit.lateral),age=hash(Math.round(p.x),Math.round(p.z));
   if(hit.s>=3245&&hit.s<=4250&&distance<172&&protect(p.x,p.z)>.78){
    if(key==='riparian'){
     if(p.height>6.2&&distance<71&&age>.58&&hit.s>3365&&hit.s<3735){
      const height=Math.min(15.2,p.height*.96+2.4),width=height*mix(.78,.98,age);
      promoted.push({...p,height,width,distance,young:true,kind:1,type:1,community:2,
       northForkForm:height<8.4?4:5,color:0xa4b894,radius:Math.hypot(height*.52,width*.48)});
      stems.add(p.x,p.z,Math.max(3.4,height*.33));
      return false;
     }
     if(p.height<13&&age<.87){p.vineMaple=true;p.watershed=true;p.cedarCreek=true;p.height=Math.min(7.8,p.height);}
    }else if(p.height>13.7&&age<.78){
     // Seat the established trees on the new grade and hold broader,
     // articulated crowns in the views where sparse sprays were dominant.
     p.interiorHemlock=Number(p.height>21&&age>.26);
     p.width*=mix(1.05,1.22,age);
     if(key==='ridge'&&distance<137){
      promoted.push({...p,type:p.kind===2?0:2,color:0xaaba9d,community:1});
      stems.add(p.x,p.z,Math.min(8.7,p.height*.29));
      return false;
     }
    }else if(key==='conifers'&&p.height<13.7&&age<.71)p.northForkForm=p.height<7?4:5;
   }
   stems.add(p.x,p.z,Math.max(2.5,Math.min(9.2,p.height*.29)));
   return true;
  });
 }
 sites.conifers.push(...promoted);
 for(const [k,b] of groves.entries()){
  const old=b.kind==='cedar'||b.kind==='fir',alder=b.kind==='alder';
  const pitch=old?(low?16.4:12.7):(low?13.3:9.2);
  for(let j=-Math.floor(b.w/pitch);j<=b.w/pitch;j++)for(let i=-Math.floor(b.len/pitch);i<=b.len/pitch;i++){
   const a=(i+.91*(hash(i+23*k,j)-.5))*pitch,v=(j+.89*(hash(i,j-53*k)-.5))*pitch;
   const x=b.x+b.c*a-b.s*v,z=b.z+b.s*a+b.c*v,edge=(a/b.len)**2+(v/b.w+.23*Math.sin(a*.107))**2;
   const rank=hash(i+55,j+12*k),age=hash(j-91,i+3*k);
   if(edge>1||rank<.13+.35*edge||protect(x,z)<.59)continue;
   const hit=track.project(x,z),distance=Math.abs(hit.lateral),y=ground(x,z);
   if(hit.s<3170||hit.s>4330||distance<(old?25:15.8)||distance>221||
      inclination(ground,x,z,2.9)>(old?1.22:.94))continue;
   const fields=alderCedarCreekAt(x,z,out,scratch);
   if(fields.stream>.14&&y<fields.level+.29||fields.wash>.72&&!alder)continue;
   const height=mix(b.lo,b.hi,.08+.92*age);
   if(!stems.add(x,z,Math.max(3.1,height*(old?.28:.38))))continue;
   const foot=Math.min(y,ground(x-.55,z),ground(x+.55,z),ground(x,z-.55),ground(x,z+.55))-.14;
   const p={x,z,y:foot,s:hit.s,lateral:hit.lateral,height,yaw:tau*hash(j-23,i+71*k),cedarCreek:true};
   if(alder){
    sites.riparian.push({...p,variant:k%3,aspect:mix(.92,1.23,rank),species:'river',
     watershed:true,vineMaple:age>.42,color:age>.56?0xb5c5a1:0xaabf98});
   }else{
    const kind=b.kind==='cedar'?2:old?0:1,width=height*mix(.72,.99,rank);
    const row={...p,kind,width,distance,ink:age,old,young:!old,...(b.kind==='cedar'?{interiorHemlock:Number(height>24)}:{}),type:kind===2?0:kind===1?1:2,
     northForkForm:old?(kind===2?0:6):height<8?4:5,community:old?1:2,stand:old?1:2,
     color:old?kind===2?0xa3b395:0xadb99c:0xb7c39b,radius:Math.hypot(height*.56,width*.49)};
    (distance<163?sites.conifers:sites.ridge).push(row);
   }
  }
 }
}

// The low growth spreads across shaded benches between the tree groups.
const fernBeds=[
 [107,216,49,20,.62],[139,239,53,24,.48],[125,146,42,21,-.22],
 [184,134,54,23,.31],[224,159,49,19,-.20],[312,194,47,18,.61],
 [363,301,60,21,.72],[402,345,57,22,.86],[481,393,78,26,.28]
].map(([x,z,len,width,angle])=>({x,z,len,width,c:Math.cos(angle),s:Math.sin(angle)}));
function thicket(x,z){
 let cover=0;
 for(const b of fernBeds){
  const dx=x-b.x,dz=z-b.z;
  if(Math.abs(dx)>b.len||Math.abs(dz)>b.len)continue;
  const u=(dx*b.c+dz*b.s)/b.len,v=(-dx*b.s+dz*b.c)/b.width;
  cover=Math.max(cover,1-smooth(.24,1.06,Math.hypot(u,v+.23*Math.sin(u*7.6))));
 }
 return cover;
}
export function plantAlderCedarCreek(track,ground,floor,shrubs,low){
 const out={},work={},size=low?6.7:4.8,placed=forestStemIndex();
 for(const key of ['grass','fern','stone']){
  floor[key]=floor[key].filter(p=>!drowned(p,ground,out));
  for(const p of floor[key])if(p.x>65&&p.x<620&&p.z>129&&p.z<477)placed.add(p.x,p.z,.79);
 }
 for(let i=shrubs.length-1;i>=0;i--)if(drowned(shrubs[i],ground,out))shrubs.splice(i,1);
 for(const [k,[x0,x1,z0,z1]] of [[67,193,185,316],[98,322,112,180],[223,350,182,283],[338,588,280,457]].entries()){
  for(let j=Math.floor(z0/size);j<z1/size;j++)for(let i=Math.floor(x0/size);i<x1/size;i++){
   const x=size*(i+.94*hash(i-77,j+k*12)),z=size*(j+.90*hash(i+21,j-49*k));
   const {wash,cover,stream,level}=alderCedarCreekAt(x,z,out,work),r=hash(i+36,j+k*63),t=hash(i-44,j+61);
   const thickets=thicket(x,z);
   if(r>Math.max(thickets*.86,cover*.82,wash*.68,stream*.78)||protect(x,z)<.5)continue;
   const d=Math.abs(track.project(x,z).lateral),y=ground(x,z);
   if(d<track.width+6.2||d>116||stream>.15&&y<level+.26||inclination(ground,x,z,1.2)>1.12||
      !placed.add(x,z,.81))continue;
   const dx=(ground(x+.48,z)-ground(x-.48,z))/.96,dz=(ground(x,z+.48)-ground(x,z-.48))/.96;
   const p={x,z,y:y-.079,dx,dz,d,yaw:tau*t,shade:Math.max(cover,wash,thickets*.77),low:true};
   if(Math.max(thickets,cover)>.40&&t>.78)shrubs.push({...p,height:mix(.72,1.75,t),kind:'shade',variant:Number(r>.41),tint:0xa8bb97});
   else if(t<.20)floor.stone.push({...p,scale:mix(.36,1.12,r),type:k%3,tint:0x8a897f});
   else if(t>.26||stream>.16||wash>.24||thickets>.47)floor.fern.push({...p,scale:mix(.57,1.51,t),type:1,tint:0xa2b594});
   else floor.grass.push({...p,scale:mix(.42,.87,t),type:2,tint:0xb5b690});
  }
 }
}

export const alderCedarCreekRockFaces=[
 [156,264,.61,57,21,4.75,0,0x8a8e7a],
 [139,243,.68,42,19,4.21,1,0x96958a],
 [119,226,.54,33,14,3.50,2,0x878f7f],
 [183,281,-.53,55,25,4.95,1,0x939482],
 [288,224,1.08,46,17,4.20,0,0x959480],
 [304,270,.86,46,19,4.70,2,0x8a907d],
 [411,412,.34,78,29,5.70,0,0x908f85],
 [464,441,.46,63,21,4.90,1,0x89927f],
 [545,463,.23,72,31,5.55,1,0x8d9181]
];

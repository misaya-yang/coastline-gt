import {alderEastForkFields} from './woodland-v98/alder-east-fork-fields.mjs';
import {alderReliefTiles,sampleAlderReliefTile} from './alder-watershed.mjs';
import {forestStemIndex} from './forest-habitat.mjs';
import {alderCreek} from './alder-ridge.mjs';

const mix=(a,b,w)=>a+(b-a)*w;
const smooth=(a,b,x)=>{const f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
const tau=Math.PI*2;
const area=[587,1028,-427,154];
function hash(i,j){
 const n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return(Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
}
function included(x,z){
 return x>area[0]&&x<area[1]&&z>area[2]&&z<area[3];
}
function margin(x,z){
 // Preserve the truss, its original drainage crossing and the windthrow.
 const bridge=smooth(105,148,Math.hypot((x-675)*.97,z-155));
 const south=smooth(-427,-391,z);
 const stream=smooth(14,36,Math.abs(z-alderCreek(x)));
 return bridge*south*stream*smooth(area[0],621,x)*(1-smooth(126,area[3],z));
}

export function alderEastForkAt(x,z,out={},scratch={}){
 out.relief=out.wash=out.cover=0;
 if(!included(x,z))return out;
 for(const item of alderReliefTiles(alderEastForkFields)){
  if(x<item.x||x>=item.maxX||z<item.z||z>=item.maxZ)continue;
  sampleAlderReliefTile(item,x,z,scratch);
  out.relief+=scratch.relief;
  out.wash=Math.max(out.wash,scratch.wash);
  out.cover=Math.max(out.cover,scratch.cover);
 }
 return out;
}
export function alderEastForkHeight(x,z,d,out,scratch){
 if(d<=24||!included(x,z))return 0;
 const {relief}=alderEastForkAt(x,z,out,scratch);
 return Math.max(-8.9,Math.min(11.8,relief))*margin(x,z)*smooth(24,52,d);
}
export function stampAlderEastFork(data,n,minX,minZ,kx,kz){
 const [a,b,c,d]=area,field={},scratch={};
 for(let j=Math.max(0,Math.floor((c-minZ)*kz));j<Math.min(n,Math.ceil((d-minZ)*kz));j++){
  for(let i=Math.max(0,Math.floor((a-minX)*kx));i<Math.min(n,Math.ceil((b-minX)*kx));i++){
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz,{cover,wash}=alderEastForkAt(x,z,field,scratch);
   const fade=margin(x,z),at=4*(j*n+i);
   const floorShade=.51*stemFloor(x,z)*(1-.45*wash);
   data[at+2]=Math.max(data[at+2],Math.round(fade*Math.max(wash,.42*cover,floorShade)*226));
   data[at+3]=Math.max(data[at+3],Math.round(fade*Math.max(cover,floorShade)*151));
  }
 }
}

const stands=[
 // Three uneven age groups, split at wet gullies rather than at the road.
 [785,91,48,23,.32,8,16,'young'],[823,111,41,19,-.13,5.5,12,'maple'],
 [844,122,39,23,-.44,14,26,'hemlock'],[824,85,57,32,-.40,22,35,'hemlock'],
 [828,49,54,28,-.63,19,35,'fir'],[865,22,53,26,-.64,24,37,'hemlock'],
 [882,-38,59,31,.31,18,34,'fir'],[927,-64,73,39,-1.1,24,40,'hemlock'],
 [849,-70,66,27,-.36,5.4,12,'maple'],[866,-113,54,24,-.32,7.4,17,'young'],
 [909,-126,77,48,-.63,18,36,'fir'],[848,-180,66,37,-.55,22,38,'hemlock'],
 [813,-212,65,30,-.82,9.0,19,'young'],[794,-246,54,28,-.29,4.6,11,'maple'],
 [759,-204,70,28,.44,16,31,'fir'],[750,-146,52,33,.24,20,34,'hemlock'],
 [699,-267,61,26,-.49,6.2,15,'young'],[741,-295,62,34,-.63,20,37,'hemlock'],
 [638,-348,58,33,.71,17,32,'fir'],[683,-334,52,20,.49,5.5,11,'maple']
].map(([x,z,len,w,yaw,lo,hi,role])=>({x,z,len,w,c:Math.cos(yaw),s:Math.sin(yaw),lo,hi,role}));

function inclination(ground,x,z,r){
 return Math.hypot(ground(x+r,z)-ground(x-r,z),ground(x,z+r)-ground(x,z-r))/(2*r);
}
function seat(ground,x,z,r=.58){
 return Math.min(ground(x,z),ground(x-r,z),ground(x+r,z),ground(x,z-r),ground(x,z+r))-.13;
}
function radial(b,x,z){
 const dx=x-b.x,dz=z-b.z,u=(dx*b.c+dz*b.s)/b.len,v=(-dx*b.s+dz*b.c)/b.w;
 return u*u+(v+.21*Math.sin(5.6*u))**2;
}
function glade(s,d){
 return (1-smooth(.30,1.26,Math.hypot((s-4642)/75,(d-59)/37)));
}

const recruits=[
 [773,96,7.5,4],[776,108,8.3,5],[792,113,9.6,5],[799,103,8.4,4],
 [815,113,10.0,5],[816,124,8.6,4],[839,113,8.2,5],[842,124,9.3,5],
 [833,14,7.6,4],[842,11,8.3,5],[850,-29,7.9,4],[864,-38,10.3,5],
 [764,-162,8.8,5],[759,-168,7.5,4],[749,-174,8.0,5],[750,-184,9.3,5],
 [777,-219,8.1,4],[766,-223,9.8,5],[787,-245,8.6,5],[781,-248,8.1,4],
 [656,-362,7.9,5],[647,-372,8.1,5],[638,-379,7.0,4]
];

export function growAlderEastFork(track,sites,ground,low){
 if(track.layout!=='grand')return;
 const taken=forestStemIndex(),field={},scratch={},moved=[];
 for(const [key,rows] of Object.entries(sites)){
  sites[key]=rows.filter(tree=>{
   if(!included(tree.x,tree.z))return true;
   const r=hash(Math.floor(tree.x),Math.floor(tree.z));
   const hit=tree.s===undefined||tree.lateral===undefined?track.project(tree.x,tree.z):tree;
   const {s,lateral}=hit,d=Math.abs(lateral);
   if(s>4464&&s<5104&&d>14&&d<174&&margin(tree.x,tree.z)>.48){
    const tract=stands.find(b=>radial(b,tree.x,tree.z)<.68);
    const opening=glade(s,lateral);
    const trussBench=s>=4480&&s<4563&&tree.x>768&&tree.z>75;
    const {wash,cover}=alderEastForkAt(tree.x,tree.z,field,scratch);
    if(key!=='riparian'&&wash>.78&&tree.height<13&&r<.55)return false;
    if(key==='riparian'){
     if(tree.height>6.4&&d<85&&(r>.59||trussBench)&&opening<.6){
      const height=Math.min(14.3,tree.height+1.7),width=height*mix(.76,.96,r);
      moved.push({...tree,height,width,eastFork:1,type:1,color:0xa4b892,young:true,
       distance:d,kind:1,community:2,radius:Math.hypot(.56*height,.49*width)});
      taken.add(tree.x,tree.z,width*.39);
      return false;
     }
     if(tree.height>4&&tree.height<12){
      tree.cedarCreek=true;tree.vineMaple=true;tree.watershed=true;
      tree.height=Math.min(tree.height,7.6);
     }
    }else if(opening<.52&&(d<98||tract)&&(trussBench||r<.84)){
     // Swap the thin existing foliage in place. The older grove has broader
     // skirts farther above the stream. Young fir stays open enough for light.
     const outerBend=Math.hypot(tree.x-802.4,tree.z+186.2)<6.1;
     const hemlock=!outerBend&&(trussBench&&r>.31||tract?.role==='hemlock'||cover>.55&&r>.38);
     const kind=hemlock?0:1;
     // Retain the tall stem at the outside of the bend. The more columnar
     // canopy leaves clearance above the ditch and a view into the next stand.
     const spread=outerBend?.76:trussBench?mix(1.19,1.35,r):mix(1.08,1.22,r);
     const height=tree.height,width=tree.width*spread,yaw=tree.yaw+(outerBend?.71:0);
     const replacement={...tree,kind:hemlock?2:0,type:hemlock?0:2,height,width,yaw,
      eastFork:kind,distance:d,color:kind===0?0xa3b395:0xa9bb9b,
      old:height>20,radius:Math.hypot(height*.54,width*.51)};
     if(key==='conifers'||d<153){
      moved.push(replacement);taken.add(tree.x,tree.z,Math.max(3.6,Math.min(8.7,height*.28)));
      return false;
     }
    }
   }
   taken.add(tree.x,tree.z,key==='riparian'?2.6:Math.max(3.8,Math.min(8.8,tree.height*.28)));
   return true;
  });
 }
 sites.conifers.push(...moved);
 // Young trees colonise the retained till on the inner shoulders below
 // mature canopies. Their short, dense crowns occupy the lower light gap.
 for(const [k,[x,z,height,form]] of recruits.entries()){
  if(low&&k%4===3)continue;
  const hit=track.project(x,z),distance=Math.abs(hit.lateral);
  const width=height*(form===4?.77:.86);
  if(distance<track.width+5.8||margin(x,z)<.34||
     inclination(ground,x,z,1.6)>.94||!taken.add(x,z,Math.max(2.8,width*.44)))continue;
  sites.conifers.push({x,z,y:seat(ground,x,z),s:hit.s,lateral:hit.lateral,distance,height,width,young:true,
   northForkForm:form,yaw:tau*hash(k,15),kind:0,type:1,community:2,color:k%2?0xaab897:0xb3bd9d,
   radius:Math.hypot(height*.55,width*.44)});
 }
 for(const [k,b] of stands.entries()){
  const old=b.role==='hemlock'||b.role==='fir',maple=b.role==='maple';
  const pitch=old?(low?20.3:16.9):maple?(low?12.8:9.4):(low?14.8:11.5);
  for(let i=-Math.floor(b.len/pitch);i<=b.len/pitch;i++)for(let j=-Math.floor(b.w/pitch);j<=b.w/pitch;j++){
   const u=pitch*(i+.92*(hash(i-47*k,j)-.5)),v=pitch*(j+.89*(hash(i,j-19*k)-.5));
   const x=b.x+b.c*u-b.s*v,z=b.z+b.s*u+b.c*v,edge=radial(b,x,z);
   const rank=hash(i+89,j-k*13),age=hash(i-11,j+49*k);
   if(edge>1||rank<.22+.35*edge||margin(x,z)<.62)continue;
   const hit=track.project(x,z),d=Math.abs(hit.lateral);
   if(hit.s<4465||hit.s>5095||d<(old?30:16.3)||d>167||glade(hit.s,hit.lateral)>.48||
      inclination(ground,x,z,2.3)>1.04)continue;
   const {wash}=alderEastForkAt(x,z,field,scratch);
   if(wash>.64&&old)continue;
   const height=mix(b.lo,b.hi,.07+.93*age),width=height*mix(.73,.96,rank);
   if(!taken.add(x,z,Math.max(3.1,height*(old?.33:.39))))continue;
   const p={x,z,y:seat(ground,x,z),s:hit.s,lateral:hit.lateral,height,yaw:tau*hash(i+9,j-19*k)};
   if(maple){
    sites.riparian.push({...p,height:Math.min(7.4,height),aspect:mix(.86,1.18,rank),cedarCreek:true,vineMaple:true,
     variant:k%3,species:'river',watershed:true,color:0xafbe99});
   }else{
    const kind=b.role==='hemlock'?0:1;
    sites.conifers.push({...p,width,distance:d,eastFork:kind,old,young:!old,
     kind:kind===0?2:old?0:1,type:kind===0?0:old?2:1,community:old?1:2,
     color:old?0x9caf93:0xb2c19b,radius:Math.hypot(height*.56,width*.48)});
   }
  }
 }
}

const colonies=[
 [790,102,39,23,.33],[827,113,44,24,-.11],[815,63,56,23,-.41],[842,8,48,24,-.70],[866,-32,53,22,-.71],
 [821,-61,49,23,-.28],[887,-122,47,21,-.54],[844,-183,59,29,-.68],[817,-231,53,32,-.56],
 [759,-179,51,26,.30],[773,-219,45,25,-.81],[716,-262,61,27,.36],
 [686,-310,51,22,-.70],[639,-363,57,27,-.80],[639,-395,40,24,-.25]
].map(([x,z,len,w,a])=>({x,z,len,w,c:Math.cos(a),s:Math.sin(a)}));

function stemFloor(x,z){
 let weight=0;
 for(const b of colonies){
  if(Math.abs(x-b.x)>b.len*1.18||Math.abs(z-b.z)>b.len*1.18)continue;
  weight=Math.max(weight,1-smooth(.24,1.04,radial(b,x,z)));
 }
 return weight;
}

export function plantAlderEastFork(track,ground,floor,shrubs,low){
 const field={},scratch={},placed=forestStemIndex(),step=low?6.4:4.95;
 for(const layer of [floor.fern,floor.grass,floor.stone,shrubs])for(const p of layer)if(included(p.x,p.z))placed.add(p.x,p.z,.78);
 for(let j=Math.floor(-417/step);j<135/step;j++)for(let i=Math.floor(620/step);i<932/step;i++){
  const x=step*(i+.93*hash(i+43,j-17)),z=step*(j+.91*hash(i-11,j+9)),density=stemFloor(x,z);
  if(!density||margin(x,z)<.57)continue;
  const {wash,cover}=alderEastForkAt(x,z,field,scratch),rank=hash(i+99,j-23),tint=hash(i-28,j+103);
  if(rank>density*(.64+.26*wash+.10*cover))continue;
  const hit=track.project(x,z),d=Math.abs(hit.lateral),y=ground(x,z);
  if(hit.s<4465||hit.s>5095||d<track.width+5.4||d>104||glade(hit.s,hit.lateral)>.74||
     inclination(ground,x,z,1.3)>.96||!placed.add(x,z,.83))continue;
  const dx=(ground(x+.5,z)-ground(x-.5,z)),dz=(ground(x,z+.5)-ground(x,z-.5));
  const p={x,z,y:y-.06,dx,dz,d,yaw:tau*tint,shade:Math.max(density*.65,wash),low:true};
  if(rank>.36&&tint>.76)shrubs.push({...p,height:mix(.83,1.86,tint),kind:'shade',variant:Number(rank>.55),tint:0x9aaf90});
  else if(tint<.15)floor.stone.push({...p,scale:mix(.31,1.16,rank),type:i%3,tint:0x878c7d});
  else if(tint>.28||wash>.37)floor.fern.push({...p,scale:mix(.63,1.49,tint),type:1,tint:0x98af8a});
  else floor.grass.push({...p,scale:mix(.44,.87,tint),type:2,tint:0xb1b695});
 }
}

const nurseSeats=[
 [4501,-23,1.33,1.61,1],[4518,-21.6,.88,1.89,1],[4534,-31,.92,1.63,1],[4559,22,-.83,1.46,1],
 [4625,-26,-1.17,1.41,1],[4664,23,1.37,1.27,0],[4705,-28,.51,1.37,1],
 [4755,-22,.78,1.44,1],[4817,-29,-1.50,1.72,1],[4864,24,-.80,1.48,1],
 [4927,25,-1.11,1.79,1],[4980,-25,.74,1.55,0],[5041,20,-1.22,1.49,1]
];

export function alderEastForkDeadfall(track,ground,stems,low){
 return nurseSeats.flatMap(([s,lateral,turn,scale,type],i)=>{
  if(low&&i%3===1)return [];
  const p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw),x=p.x+c*lateral,z=p.z-n*lateral;
  const yaw=turn+p.yaw,ux=Math.cos(yaw),uz=-Math.sin(yaw),length=(type?4.0513636:3.051015)*scale;
  const diameter=(type?1.056128:.2775275)*scale;
  const samples=[];
  for(let j=0;j<=6;j++){
   const t=(j/6-.5)*length,tx=x+t*ux,tz=z+t*uz;
   if(Math.abs(track.project(tx,tz).lateral)<track.width+6.1||
      stems.some(k=>(k.x-tx)**2+(k.z-tz)**2<(.54+diameter*.52)**2))return [];
   samples.push(ground(tx,tz));
  }
  const rise=samples.at(-1)-samples[0],pitch=Math.atan2(rise,length);
  const dev=Math.max(...samples.map((y,j)=>Math.abs(y-mix(samples[0],samples.at(-1),j/6))));
  if(Math.abs(pitch)>.56||dev>.32+diameter*.35)return [];
  const sides=[ground(x-uz*diameter*.43,z+ux*diameter*.43),ground(x+uz*diameter*.43,z-ux*diameter*.43)];
  const y=.38*(samples.at(-1)+samples[0])+.24*Math.min(...sides)-.12*diameter;
  return [{x,z,y,yaw,pitch,type,scale,length,diameter,s,color:.84+.10*hash(i+27,3)}];
 });
}

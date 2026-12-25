import {alderClassicShelves} from './woodland-v98/alder-classic-shelves.mjs';
import {alderReliefTiles,sampleAlderReliefTile} from './alder-watershed.mjs';
import {forestStemIndex} from './forest-habitat.mjs';

const mix=(a,b,w)=>a+(b-a)*w;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const bounds=[-252,396,-474,-96],tau=2*Math.PI;
const hash=(i,j)=>{const v=(Math.imul(i,461095591)^Math.imul(j,69891701));return((Math.imul(v^(v>>>15),1928472467)>>>0)/4294967295);};
const inside=(x,z)=>x>bounds[0]&&x<bounds[1]&&z>bounds[2]&&z<bounds[3];

export function alderClassicField(x,z,out={},sample={}){
 out.relief=out.wash=out.cover=0;
 if(!inside(x,z))return out;
 for(const tile of alderReliefTiles(alderClassicShelves)){
  if(x<tile.x||x>=tile.maxX||z<tile.z||z>=tile.maxZ)continue;
  sampleAlderReliefTile(tile,x,z,sample);
  out.relief=Math.max(out.relief,sample.relief);
  out.wash=Math.max(out.wash,sample.wash);
  out.cover=Math.max(out.cover,sample.cover);
 }
 return out;
}

// Add relief to the existing terrain grid before lighting and vegetation.
// The full shoulder and its neighbouring coarse terrain cells stay unchanged.
const field={},sample={};
export function alderClassicRelief(x,z,d){
 if(d<=24||!inside(x,z))return 0;
 return Math.min(8.,alderClassicField(x,z,field,sample).relief)*smooth(24,47,d);
}

const stands=[
 [305,-174,72,44,-.66,20,34,'old'],[271,-208,63,32,-.79,6.5,14,'pole'],
 [227,-251,49,22,-.48,16,27,'fir'],[243,-298,62,38,.28,6.6,16,'pole'],
 [191,-340,70,37,.34,24,37,'old'],[154,-277,31,16,-.42,4.8,8.8,'alder'],
 [143,-292,44,23,-.36,7.2,15.2,'pole'],[135,-313,55,22,.27,4.2,9,'alder'],
 [98,-291,46,19,.36,6.4,14,'pole'],[73,-346,66,34,-.17,18,31,'fir'],
 [21,-318,48,22,.48,4.3,10,'alder'],[-23,-306,40,25,-.24,8,15,'pole'],
 [-35,-202,65,29,-.38,15,28,'old'],[-81,-217,64,28,-.38,6.2,13,'pole'],
 [-121,-238,61,27,-.35,5.2,10,'alder'],[-116,-349,53,28,.15,12,24,'fir'],
 [-171,-380,65,41,-.19,22,34,'old'],[-190,-310,56,29,-.3,8,16,'pole'],
 [39,-414,88,52,.05,16,33,'fir'],[-71,-402,78,48,-.26,17,36,'old']
].map(([x,z,l,w,a,min,max,role])=>({x,z,l,w,c:Math.cos(a),s:Math.sin(a),min,max,role}));
function radial(p,x,z){
 const dx=x-p.x,dz=z-p.z,u=(dx*p.c+dz*p.s)/p.l,v=(-dx*p.s+dz*p.c)/p.w;
 return u*u+(v+.25*Math.sin(5.4*u))**2;
}
function seat(ground,x,z,r=.56){
 return Math.min(ground(x,z),ground(x-r,z),ground(x+r,z),ground(x,z-r),ground(x,z+r))-.115;
}
function grade(ground,x,z,r){
 return Math.hypot(ground(x+r,z)-ground(x-r,z),ground(x,z+r)-ground(x,z-r))/(2*r);
}
function clearing(p){
 const {s,lateral}=p;
 // Keep the actual clearing beyond the second bend and the entrance to
 // the finish instead of uniformly closing the valley with 20 m trees.
 return ((s-1718)/48)**2+((lateral-51)/33)**2<1||
  ((s-1543)/34)**2+((lateral+31)/15)**2<1;
}

export function growAlderClassicRegrowth(track,sites,ground,low){
 if(track.layout!=='classic')return;
 const index=forestStemIndex(),replacement=[],field={},sample={};
 for(const [type,rows] of Object.entries(sites)){
  sites[type]=rows.filter(p=>{
   if(!inside(p.x,p.z))return true;
   const d=p.s===undefined||p.lateral===undefined?track.project(p.x,p.z):p,suit=stands.find(t=>radial(t,p.x,p.z)<.72);
   if(!suit||clearing(d)||d.s<1356||d.s>2000||Math.abs(d.lateral)<15.4){
    index.add(p.x,p.z,2.8);
    return true;
   }
   const h=hash(Math.floor(p.x),Math.floor(p.z)),{wash}=alderClassicField(p.x,p.z,field,sample);
   if(type==='riparian'){
    if(p.height<7.6&&wash>.44){p.vineMaple=true;p.cedarCreek=true;p.watershed=true;}
   }else if(h<.79&&!(d.s>1855&&Math.abs(d.lateral)<43&&p.height>18)){
    const younger=suit.role==='pole'&&h>.21,old=suit.role==='old'&&!younger;
    const height=younger?Math.min(p.height,mix(8.2,15.4,h)):p.height;
    const width=Math.min(p.width*(height/p.height)*(1.06+.13*h),Math.abs(d.lateral)*.79);
    replacement.push({...p,s:d.s,lateral:d.lateral,distance:Math.abs(d.lateral),height,width,old,young:younger,
     northForkForm:younger?(h<.36?4:5):old?undefined:6,interiorHemlock:old?1:undefined,
     color:younger?0xaabd91:0xa9b99d,radius:Math.hypot(height*.54,width*.51)});
    index.add(p.x,p.z,Math.max(3.4,Math.min(9.2,height*.31)));
    return false;
   }
   index.add(p.x,p.z,Math.max(2.6,p.height*.26));
   return true;
  });
 }
 sites.conifers.push(...replacement);
 for(const [k,p] of stands.entries()){
  const isOld=p.role==='old',isFir=p.role==='fir',alder=p.role==='alder';
  const wide=isOld||isFir,step=wide?(low?20.8:16.4):alder?(low?13.2:9.6):(low?15.2:11.4);
  for(let i=-Math.ceil(p.l/step);i<=p.l/step;i++)for(let j=-Math.ceil(p.w/step);j<=p.w/step;j++){
   const u=step*(i+.96*(hash(i+k+11,j-83*k)-.5)),v=step*(j+.93*(hash(i+22*k,j-k)-.5));
   const x=p.x+p.c*u-p.s*v,z=p.z+p.s*u+p.c*v,weight=radial(p,x,z);
   const age=hash(i*19+k*43,j-12),tone=hash(i+k*71,j+5);
   if(weight>1||tone<.22+.36*weight)continue;
   const hit=track.project(x,z),d=Math.abs(hit.lateral);
   if(hit.s<1356||hit.s>2000||d<(wide?25:15.5)||d>208||clearing(hit)||grade(ground,x,z,2.1)>1.05)continue;
   const {wash}=alderClassicField(x,z,field,sample);
   if(wide&&wash>.79)continue;
   const height=mix(p.min,p.max,.10+.90*age),width=Math.min(height*mix(.72,.91,tone),d*.78);
   if(!index.add(x,z,Math.max(2.5,height*(wide?.31:.38))))continue;
   const o={x,z,y:seat(ground,x,z),s:hit.s,lateral:hit.lateral,height,yaw:tau*hash(i-5,j+k*87)};
   if(alder){
    sites.riparian.push({...o,height:Math.min(height,8.9),variant:k%3,aspect:mix(.85,1.17,tone),
     vineMaple:true,cedarCreek:true,watershed:true,species:'river',color:0xafc09c});
   }else{
    const young=!wide,kind=isOld?2:0;
    sites.conifers.push({...o,distance:d,width,old:wide,young,kind,type:young?1:2,community:wide?1:2,
     northForkForm:young?(age<.46?4:5):isFir?6:undefined,interiorHemlock:isOld?Number(age>.25):undefined,
     color:wide?0xa2b497:0xa9bb98,radius:Math.hypot(height*.54,width*.49)});
   }
  }
 }
}

const ferns=[
 [281,-167,47,29,-.60],[265,-215,50,25,-.91],[235,-259,61,24,-.31],
 [164,-274,44,24,-.21],[120,-276,45,28,.30],[80,-293,59,31,-.39],
 [26,-299,55,26,.25],[-18,-231,60,29,-.43],[-87,-246,46,33,-.24],
 [-88,-337,53,29,.52],[-133,-348,50,28,.18],[-154,-280,48,24,.60]
].map(([x,z,l,w,a])=>({x,z,l,w,c:Math.cos(a),s:Math.sin(a)}));
function fernCover(x,z){
 let leaf=0;
 for(const p of ferns){
  if(Math.max(Math.abs(p.x-x),Math.abs(p.z-z))>p.l*1.15)continue;
  leaf=Math.max(leaf,1-smooth(.27,1.12,radial(p,x,z)));
 }
 return leaf;
}

export function stampAlderClassicRegrowth(data,n,minX,minZ,kx,kz){
 const field={},sample={};
 for(let j=Math.max(0,Math.floor((bounds[2]-minZ)*kz));j<Math.min(n,Math.ceil((bounds[3]-minZ)*kz));j++){
  for(let i=Math.max(0,Math.floor((bounds[0]-minX)*kx));i<Math.min(n,Math.ceil((bounds[1]-minX)*kx));i++){
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz,g=alderClassicField(x,z,field,sample),leaf=fernCover(x,z);
   const at=4*(j*n+i);
   data[at+2]=Math.max(data[at+2],Math.round(201*Math.max(g.wash*.95,leaf*.43)));
   data[at+3]=Math.max(data[at+3],Math.round(218*Math.max(g.cover*.61,leaf*.78)));
  }
 }
}

export function plantAlderClassicRegrowth(track,surface,floor,shrubs,low){
 const index=forestStemIndex(),field={},sample={},step=low?5.9:4.55;
 for(const p of [...floor.fern,...floor.grass,...floor.stone,...shrubs])if(inside(p.x,p.z))index.add(p.x,p.z,.74);
 for(let j=Math.floor(-371/step);j<-134/step;j++)for(let i=Math.floor(-177/step);i<311/step;i++){
  const x=step*(i+.99*hash(i+13,j+45)),z=step*(j+.93*hash(i-41,j-84)),cover=fernCover(x,z);
  if(cover<.07)continue;
  const {wash}=alderClassicField(x,z,field,sample),p=track.project(x,z),d=Math.abs(p.lateral);
  if(p.s<1356||p.s>1990||d<track.width+5.3||d>105||grade(surface,x,z,1.7)>.98)continue;
  const h=hash(i-3,j+17),t=hash(i+88,j-16);
  if(h>cover*(.68+.31*wash)||!index.add(x,z,.83))continue;
  const y=surface(x,z)-.06,yaw=tau*t,dx=surface(x+.5,z)-surface(x-.5,z),dz=surface(x,z+.5)-surface(x,z-.5);
  const o={x,z,y,yaw,dx,dz,d,shade:cover*.72,low:true};
  const middleBench=1-smooth(.51,1.19,Math.hypot((x-156)/36,(z+279)/21));
  if((t>.82||t>.65&&middleBench>.37)&&h>.24)
   shrubs.push({...o,height:mix(.74,1.93,t),variant:Number(h>.49),tint:0xa4b197});
  else if(t<.12)floor.stone.push({...o,type:Math.abs(i)%3,scale:mix(.44,1.17,h),tint:0x8c937f});
  else if(t>.27||wash>.40)floor.fern.push({...o,type:1,scale:mix(.68,1.53,t),tint:0x8ea97a});
  else floor.grass.push({...o,type:2,scale:mix(.44,.81,t),tint:0xa9b278});
 }
}

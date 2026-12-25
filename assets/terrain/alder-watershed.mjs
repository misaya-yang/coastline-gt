import {alderWatershedFields} from './woodland-v98/alder-watershed-fields.mjs';
import {forestStemIndex} from './forest-habitat.mjs';
import {alderLandingIsClear,alderOnLandingSpur} from './alder-working-landing.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const habitat={riparian:1,cedar:2,harvest:3};
const tileCache=new WeakMap();

export function alderReliefTiles(source){
 if(tileCache.has(source))return tileCache.get(source);
 const tiles=source.map(([name,kind,stations,x,z,nx,nz,step,packed])=>{
  const source=atob(packed),rows=new Uint8Array(nx*nz*2);
  let d=0;
  for(let i=0;i<source.length;){
   const a=source.charCodeAt(i++),b=source.charCodeAt(i++);
   if(a){rows[d++]=a;rows[d++]=b;}
   else for(let j=0;j<b;j++){rows[d++]=128;rows[d++]=0;}
  }
  if(d!==rows.length)throw Error('Invalid Alder Mill relief grid: '+name);
  return {kind:habitat[kind],stations,x,z,nx,nz,step,rows,maxX:x+(nx-1)*step,maxZ:z+(nz-1)*step};
 });
 tileCache.set(source,tiles);
 return tiles;
}

export function sampleAlderReliefTile(tile,x,z,out){
 const u=(x-tile.x)/tile.step,v=(z-tile.z)/tile.step;
 const i=Math.floor(u),j=Math.floor(v),u0=u-i,v0=v-j;
 const a=(j*tile.nx+i)*2,b=a+2,c=a+2*tile.nx,d=c+2;
 const q=tile.rows;
 out.relief=(mix(mix(q[a],q[b],u0),mix(q[c],q[d],u0),v0)-128)*.10;
 out.wash=mix(mix(q[a+1]>>4,q[b+1]>>4,u0),mix(q[c+1]>>4,q[d+1]>>4,u0),v0)/15;
 out.cover=mix(mix(q[a+1]&15,q[b+1]&15,u0),mix(q[c+1]&15,q[d+1]&15,u0),v0)/15;
}

// Current sawmill, turnout, red bridge, windthrow benches and pool beds are
// already tied to the main survey. Fade in the new sculpt around those assets.
const protectedSites=[[-215,-70,41,80],[-36,762,115,182],[675,155,78,138],
 [796,-448,124,183],[522,-723,133,193],[43,-502,39,69],[-37,-414,28,61],
 [213,-335,37,67],[-49,-239,34,58]];
function keepExisting(x,z){
 let value=1;
 for(const [cx,cz,core,edge] of protectedSites){
  const dx=x-cx,dz=z-cz;
  if(Math.abs(dx)<edge&&Math.abs(dz)<edge)value*=smooth(core,edge,Math.hypot(dx,dz));
 }
 return value;
}

export function sampleAlderWatershed(x,z,out={},scratch={}){
 out.relief=out.cover=out.wash=out.kind=0;
 let weight=0;
 for(const tile of alderReliefTiles(alderWatershedFields)){
  if(x<tile.x||z<tile.z||x>=tile.maxX||z>=tile.maxZ)continue;
  sampleAlderReliefTile(tile,x,z,scratch);
  const extent=Math.max(scratch.wash,scratch.cover);
  out.relief+=scratch.relief;
  out.wash=Math.max(out.wash,scratch.wash);
  out.cover=Math.max(out.cover,scratch.cover);
  const strongest=extent*(tile.kind===habitat.harvest?1.36:1);
  if(strongest>weight){out.kind=tile.kind;weight=strongest;}
 }
 if(out.kind){
  const keep=keepExisting(x,z);
  out.wash*=keep;
  out.cover*=keep;
 }
 return out;
}

export function alderWatershedGrade(x,z,clearance,out,scratch){
 if(clearance<=21)return 0;
 const {relief}=sampleAlderWatershed(x,z,out,scratch);
 if(Math.abs(relief)<.006)return 0;
 const creek=12+.22*x+36*Math.sin(.0091*x);
 const bounded=Math.max(-18,Math.min(18,relief));
 return bounded*keepExisting(x,z)*smooth(21,46,clearance)*smooth(11,30,Math.abs(z-creek));
}

// Write the two watershed masks into the forest's existing terrain atlas.
// They share the surveyed raster bounds with the contact-shadow channels.
export function stampAlderWatershed(data,n,minX,minZ,kx,kz){
 const role=new Uint8Array(n*n),rank=new Uint8Array(n*n),sample={};
 for(const tile of alderReliefTiles(alderWatershedFields)){
  const firstX=Math.max(0,Math.floor((tile.x-minX)*kx));
  const firstZ=Math.max(0,Math.floor((tile.z-minZ)*kz));
  const lastX=Math.min(n,Math.ceil((tile.maxX-minX)*kx));
  const lastZ=Math.min(n,Math.ceil((tile.maxZ-minZ)*kz));
  for(let j=firstZ;j<lastZ;j++)for(let i=firstX;i<lastX;i++){
   const at=j*n+i;
   const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz;
   if(x<tile.x||z<tile.z||x>=tile.maxX||z>=tile.maxZ)continue;
   sampleAlderReliefTile(tile,x,z,sample);
   const {wash,cover}=sample;
   if(Math.max(wash,cover)<.005)continue;
   data[4*at+2]=Math.max(data[4*at+2],Math.round(255*wash));
   data[4*at+3]=Math.max(data[4*at+3],Math.round(255*cover));
   const extent=Math.min(255,Math.round(Math.max(wash,cover)*(tile.kind===habitat.harvest?245:180)));
   if(extent>rank[at]){rank[at]=extent;role[at]=tile.kind;}
  }
 }
 for(let at=0;at<role.length;at++){
  if(!role[at])continue;
  const x=minX+(at%n+.5)/kx,z=minZ+(Math.floor(at/n)+.5)/kz,keep=keepExisting(x,z);
  const wash=data[4*at+2]*keep/255,cover=data[4*at+3]*keep/255;
  const harvested=role[at]===habitat.harvest&&wash<.63&&cover>.18;
  const light=harvested?Math.min(1,.36+cover):cover*.69;
  data[4*at+2]=Math.round(255*wash);data[4*at+3]=Math.round(255*light);
 }
}

function noise(x,z){
 let n=Math.imul(x,374761393)+Math.imul(z,668265263);
 n=Math.imul(n^(n>>>13),1274126177);
 return (n>>>0)/4294967295;
}

function eastRegrowth(x,z){
 if(x<824||x>993||z> -54||z< -331)return 0;
 const along=(z+186)/145,axis=883+17*Math.sin(2.3*along+.8)-.15*(z+186);
 const across=(x-axis)/56;
 return 1-smooth(.26,1.02,Math.hypot(along,across));
}

function harvestWindow(station,lateral){
 if(station<4732||station>5110||lateral> -11||lateral< -145)return 0;
 const phase=(station-4732)/378,depth=-lateral;
 const edge=11+5.6*Math.sin(9.2*phase)**2+3.1*Math.sin(20*phase+.6)**2;
 const rim=110+20*Math.sin(phase*4.4+.5);
 const lower=smooth(edge,edge+10,depth),upper=1-smooth(rim,rim+26,depth);
 const flow=smooth(4732,4776,station)*(1-smooth(5051,5110,station));
 // Islands of retained stems extend into the opening from the older
 // shoulder. Their edges are deliberately offset between adjacent bends.
 const islandA=1-smooth(.45,1.05,Math.hypot((station-4826)/44,(depth-95)/22));
 const islandB=1-smooth(.53,1.08,Math.hypot((station-4998)/46,(depth-50)/18));
 return flow*lower*upper*(1-.94*Math.max(islandA,islandB));
}

const trackCoords=(track,datum,x,z)=>{
 const query=datum?.near?.(x,z);
 const hit=track.project(x,z);
 return {distance:query?.d??Math.abs(hit.lateral),s:hit.s,lateral:hit.lateral};
};

export function growAlderWatershed(track,sites,surface,datum,low){
 const field={},sample={};
 const occupied=forestStemIndex();
 for(const [key,rows] of Object.entries(sites)){
  sites[key]=rows.filter(p=>{
   const {x,z}=p,{kind,wash,cover}=sampleAlderWatershed(x,z,field,sample);
   const roll=noise(Math.floor(x),Math.floor(z));
   // Open the actual floor of a draw and keep shade on the benches. Never
   // remove the broadleaf nurse clumps predating these conifer rotations.
   if(key!=='riparian'&&wash>(kind===habitat.riparian?.84:.90)&&roll<.64)return false;
   let harvested=0;
   if(x>662&&x<921&&z> -390&&z< -119){
    const hit=p.s===undefined||p.lateral===undefined?track.project(x,z):p;
    harvested=harvestWindow(hit.s,hit.lateral);
   }
   if(key!=='riparian'&&harvested>.57&&roll<.38)return false;
   const east=eastRegrowth(x,z);
   const cut=kind===habitat.harvest&&cover>.31&&cover<.61&&wash<.60;
   if(key!=='riparian'&&(cut||east>.55)&&roll<.24)return false;
   if(key!=='riparian'&&(cut||east>.33||harvested>.21)&&roll<.66+.34*Math.max(east,harvested)){
    const scale=.48+.32*roll-.12*east-.27*harvested;
    p.height*=scale;p.width*=scale;p.radius*=scale;p.young=true;
    p.kind=1;
    if(key==='conifers'){p.type=1;p.community=2;}
   }
   occupied.add(x,z,key==='riparian'?2.3:Math.min(8,Math.max(3.8,p.height*.23)));
   return true;
  });
 }
 const step=low?16:13,touched=new Set();
 // Discover a cohort where the appropriate drainage/bench actually exists;
 // old broad shoulders and post-harvest gaps retain different arrangements.
 for(const tile of alderReliefTiles(alderWatershedFields)){
  const fromX=Math.floor(tile.x/step),fromZ=Math.floor(tile.z/step);
  const toX=Math.ceil(tile.maxX/step),toZ=Math.ceil(tile.maxZ/step);
  for(let j=fromZ;j<toZ;j++)for(let i=fromX;i<toX;i++){
   const id=i+j*4096;
   if(touched.has(id))continue;
   touched.add(id);
   const x=step*(i+.16+.73*noise(i+61,j+512)),z=step*(j+.09+.82*noise(i-18,j+31));
   const {kind,wash,cover}=sampleAlderWatershed(x,z,field,sample);
   const halo=wash>=.22&&wash<=.64;
   const localRegrowth=kind===habitat.harvest&&cover>.22&&cover<.64||eastRegrowth(x,z)>.33;
   if(!halo&&cover<.27||alderLandingIsClear(x,z)||alderOnLandingSpur(x,z,1.5))continue;
   if(noise(i-125,j-31)>(halo?.73:localRegrowth?.72:.69))continue;
   const {distance,s,lateral}=trackCoords(track,datum,x,z);
   if(distance<track.width+10||distance>335||s>4240&&s<4470&&distance<58)continue;
   const harvested=harvestWindow(s,lateral);
   const younger=localRegrowth||harvested>.22;
   if(harvested>.56&&noise(i+141,j-51)<.43)continue;
   const y=surface(x,z),left=surface(x-2,z),right=surface(x+2,z),
    before=surface(x,z-2),after=surface(x,z+2);
   if(Math.hypot(right-left,after-before)>4.2||y<10.1)continue;
   const seed=noise(i-181,j+7),light=noise(i+8,j-62),yaw=2*Math.PI*seed;
   const bankTree=halo&&kind===habitat.riparian&&distance<155&&light<.75;
   const old=!bankTree&&!younger&&seed>.24&&cover>.34;
   const height=bankTree?5.4+7.0*seed:younger?4.8+6.8*seed:old?15.0+15.3*seed:9.2+8.4*seed;
   const radius=Math.max(bankTree?4.0:4.5,Math.min(8.0,height*.25));
   if(!occupied.add(x,z,radius))continue;
   const base=Math.min(y,surface(x-.46,z),surface(x+.46,z),surface(x,z-.46),surface(x,z+.46))-.074;
   if(bankTree){
    sites.riparian.push({x,z,y:base,yaw,s,lateral,height,species:'river',aspect:.87+light*.32,
     color:light>.44?0xb6c6a0:0xd0d1aa,variant:Math.floor(seed*3),watershed:true});
   }else{
    const cedar=kind===habitat.cedar&&(halo||light<.46),type=cedar?0:old?2:1;
    const width=height*(.72+.25*light);
    const site={x,z,y:base,yaw,s,lateral,distance,height,width,type,kind:cedar?2:old?0:1,
     ink:seed,radius:Math.hypot(height*.56,width*.46),old,young:younger,
     community:younger?2:1,stand:old?1:2,broken:old&&light<.1,
     color:cedar?0xaebd9b:younger?0xd2daba:0xbac5a2};
    (distance<154?sites.conifers:sites.ridge).push(site);
   }
  }
 }
}

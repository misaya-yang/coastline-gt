import {forestStemIndex} from './forest-habitat.mjs';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const roots=[[489.68,-735.08],[517.78,-736.2],[534.83,-731.33]];

// Strike lines and three incised runs on the Skagit-derived east spur,
// headwater bench and lower outwash slope. The same curves set the grove
// boundaries and the terrain seen between trees.
const gullies=[
 {x:786,z:-722,ax:-.842,az:-.539,len:257,span:62,depth:10.2,rim:8.7,kind:1},
 {x:552,z:-781,ax:-.821,az:.571,len:230,span:57,depth:6.2,rim:7.1,kind:2},
 {x:612,z:-488,ax:-.427,az:.904,len:170,span:43,depth:5.9,rim:4.5,kind:2},
 {x:491,z:-485,ax:-.591,az:-.807,len:173,span:58,depth:7.7,rim:6.4,kind:2},
 {x:377,z:-641,ax:-.671,az:-.742,len:154,span:46,depth:5.1,rim:7.4,kind:3}
];

export function southReachAt(x,z,out={}){
 out.height=out.cut=out.water=out.bank=out.zone=0;
 if(x<202||x>901||z< -953||z> -313)return out;
 let dominant=0;
 for(const {x:ox,z:oz,ax,az,len,span,depth,rim,kind} of gullies){
  const dx=x-ox,dz=z-oz,along=dx*ax+dz*az;
  if(along<0||along>len)continue;
  const wave=span*(.13*Math.sin(along*.034+kind)+.075*Math.sin(along*.072-1.1));
  const across=dz*ax-dx*az-wave;
  if(Math.abs(across)>span*1.30)continue;
  const edge=smooth(0,26,along)*(1-smooth(len-40,len,along));
  const wet=1-smooth(span*.09,span*.43,Math.abs(across));
  const split=across+span*(.28+.32*smooth(50,119,along));
  const side=(1-smooth(span*.05,span*.27,Math.abs(split)))*smooth(45,88,along)*(1-smooth(len-51,len-15,along));
  const ridge=smooth(span*.17,span*.63,across)*(1-smooth(span*.71,span*1.22,across));
  const ledge=(1-smooth(span*.12,span*.35,Math.abs(across-span*.64)))*smooth(28,52,along);
  const alongStrata=.67+.33*Math.sin(along*.105+across*.055)**2;
  const seep=smooth(span*.36,span*.56,-across)*(1-smooth(span*.84,span*1.25,-across));
  out.height+=edge*(rim*(ridge*.78+ledge*.36*alongStrata+seep*.36)-depth*(wet+.51*side));
  out.water=Math.max(out.water,edge*Math.max(wet,side*.72));
  out.bank=Math.max(out.bank,edge*Math.max(ridge,seep));
  if(kind===1)out.cut=Math.max(out.cut,edge*(ridge*.74+wet*.38+side*.49));
  const strength=edge*Math.max(wet,ridge,seep);
  if(strength>dominant){out.zone=kind;dominant=strength;}
 }
 return out;
}

export function alderSouthReachHeight(x,z,clearance,field){
 if(clearance<19)return 0;
 const {height}=southReachAt(x,z,field);
 if(!height)return 0;
 let preserved=1;
 if(x>465&&x<566&&z< -690&&z> -779){
  for(const [rx,rz] of roots)preserved*=smooth(10,26,Math.hypot(x-rx,z-rz));
 }
 if(z> -537)preserved*=smooth(51,100,Math.hypot(x-792,z+448));
 return height*preserved*smooth(19,42,clearance);
}

function hash(i,j){
 let n=Math.imul(i,374761393)+Math.imul(j,668265263);
 return((Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295);
}

function standWeight(s,d){
 // The pale clearfell should retain a couple of old islands. Downhill the
 // younger streamside crowns follow the hollow instead of forming a wall.
 const side=smooth(12,33,Math.abs(d))*(1-smooth(116,182,Math.abs(d)));
 const steep=d<0?smooth(5303,5390,s)*(1-smooth(5554,5584,s))*(1-.86*(1-smooth(.29,1,Math.hypot((s-5450)/61,(d+56)/20)))):0;
 const upper=d>0?smooth(5777,5879,s)*(1-smooth(6020,6090,s))*(1-.89*(1-smooth(.40,1.05,Math.hypot((s-5925)/55,(d-68)/26)))):0;
 const lower=d<0?smooth(6058,6110,s)*(1-smooth(6244,6290,s))*(1-.81*(1-smooth(.30,1,Math.hypot((s-6160)/35,(d+63)/18)))):0;
 return Math.max(steep,upper,lower)*side;
}

export function growAlderSouthReach(track,sites,surface,low){
 const occupied=forestStemIndex(),field={};
 for(const [type,rows] of Object.entries(sites)){
  sites[type]=rows.filter(site=>{
   const {x,z}=site;
   if(x<202||x>935||z> -305||z< -958)return true;
   if(type!=='riparian'&&x>267&&x<917&&z< -322&&z> -918){
    const {s,lateral}=site.s===undefined?track.project(x,z):site;
    const opening=standWeight(s,lateral);
    const q=southReachAt(x,z,field),seed=hash(Math.round(x)+7,Math.round(z));
    if(opening>.45&&q.cut>.12&&seed<opening*.43)return false;
    if(opening>.17&&seed<.46+opening*.50){
     const scale=1-opening*(.32+.35*seed);
     site.height*=scale;site.width*=scale;site.radius*=scale;
     if(site.height<13.9){site.young=true;site.kind=1;if(type==='conifers'){site.type=1;site.community=2;}}
    }
   }
   occupied.add(x,z,type==='riparian'?2.8:Math.max(3.5,Math.min(8.7,site.height*.25)));
   return true;
  });
 }

 const cells=[
  [729,-743,63,31,-.42,9.6,0], [663,-780,68,33,.38,12.8,0],
  [624,-835,91,47,-.29,25.8,1], [535,-863,91,48,-.19,27.9,1],
  [454,-699,64,29,-.53,14.2,2], [406,-669,60,26,-.38,21.8,1],
  [580,-424,47,21,-.61,10.0,2], [552,-383,60,28,-.46,14.1,2],
  [491,-423,44,21,-.96,10.8,2], [408,-527,58,26,-1.0,12.7,2],
  [413,-581,66,31,-1.17,23.0,1], [307,-674,76,36,-.50,15.2,0]
 ];
 for(const [k,[cx,cz,length,width,heading,nativeHeight,role]] of cells.entries()){
  const c=Math.cos(heading),s=Math.sin(heading),pitch=low?16:12.9;
  for(let a=-Math.floor(length/pitch);a<=length/pitch;a++)for(let b=-Math.floor(width/pitch);b<=width/pitch;b++){
   const u=(a+(hash(a+k*9,b)-.5)*.74)*pitch,v=(b+(hash(b-k*39,a)-.5)*.82)*pitch;
   const edge=(u/length)**2+(v/width+.19*Math.sin(u*.073))**2;
   const age=hash(a-88-k*89,b+41),shade=hash(a+k*17,b-65);
   if(edge>1||shade<.14+.34*edge)continue;
   const x=cx+c*u-s*v,z=cz+s*u+c*v,hit=track.project(x,z),distance=Math.abs(hit.lateral);
   if(distance<track.width+11||distance>287||hit.s<5200||hit.s>6440)continue;
   const q=southReachAt(x,z,field);
   const y=surface(x,z),dx=surface(x+1.7,z)-surface(x-1.7,z),dz=surface(x,z+1.7)-surface(x,z-1.7);
   if(Math.hypot(dx,dz)>3.9||q.water>.87||q.cut>.60&&role!==1)continue;
   const broadleaf=role===2&&age>.22&&(distance<158);
   const height=nativeHeight*(.55+.64*age),yaw=Math.PI*2*hash(b,a+95*k);
   if(!occupied.add(x,z,Math.max(3.8,height*(broadleaf?.34:.31))))continue;
   const rootY=Math.min(y,surface(x-.60,z),surface(x+.60,z),surface(x,z-.60),surface(x,z+.60))-.10;
   if(broadleaf){
    sites.riparian.push({x,z,y:rootY,s:hit.s,lateral:hit.lateral,yaw,height,aspect:.80+.38*shade,
     color:age>.48?0xbdcc9d:0xb1c39e,species:'river',variant:k%3,watershed:true});
   }else{
    const young=role!==1&&height<13.5,cedar=role===1&&shade>.50,type=cedar?0:young?1:2;
    const width=height*(.61+.34*shade);
    const row={x,z,y:rootY,s:hit.s,lateral:hit.lateral,yaw,height,width,distance,type,
     radius:Math.hypot(height*.57,width*.49),ink:age,old:role===1,young,color:cedar?0xabbc9e:0xc4d0af,
     kind:cedar?2:young?1:0,community:young?2:1,stand:young?2:1,broken:age<.14&&role===1};
    (distance<159?sites.conifers:sites.ridge).push(row);
   }
  }
 }
}

export function stampAlderSouthReach(data,n,minX,minZ,kx,kz){
 const x0=Math.max(0,Math.floor((202-minX)*kx)),x1=Math.min(n,Math.ceil((901-minX)*kx));
 const z0=Math.max(0,Math.floor((-953-minZ)*kz)),z1=Math.min(n,Math.ceil((-313-minZ)*kz));
 const field={};
 for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
  const x=minX+(i+.5)/kx,z=minZ+(j+.5)/kz;
  const {bank,water,cut}=southReachAt(x,z,field);
  const index=4*(j*n+i);
  const exposed=cut>.15?.44+.55*smooth(.15,.75,cut):0;
  data[index+2]=Math.max(data[index+2],Math.round(196*water));
  data[index+3]=Math.max(data[index+3],Math.round(255*Math.max(.49*bank,exposed)));
 }
}

export function plantAlderSouthReachFloor(track,ground,floor,low){
 const field={};
 for(const [k,[x,z]] of [[711,-732],[668,-774],[598,-809],[574,-438],[567,-423],
  [535,-385],[439,-477],[407,-528],[408,-555],[383,-584]].entries()){
  for(let j=0;j<(low?12:24);j++){
   const a=j*2.39996,r=3.6+22.0*hash(k+81,j+25);
   const px=x+.64*r*Math.cos(a),pz=z+.90*r*Math.sin(a),hit=track.project(px,pz),d=Math.abs(hit.lateral);
   if(d<track.width+6.8||d>86)continue;
   const y=ground(px,pz),dx=(ground(px+.45,pz)-ground(px-.45,pz))/.90,
    dz=(ground(px,pz+.45)-ground(px,pz-.45))/.90;
   if(Math.hypot(dx,dz)>.82)continue;
   const {bank,water,cut}=southReachAt(px,pz,field);
   const kind=cut>.28&&j%2===0?'stone':water>.29||bank>.21?'fern':'grass';
   if(kind==='grass'&&low||floor[kind].some(p=>Math.hypot(p.x-px,p.z-pz)<.74))continue;
   const scale=.36+hash(j-471,k+18)*(kind==='stone'?1.48:kind==='fern'?.89:.59);
   floor[kind].push({x:px,z:pz,y:y-(kind==='stone'?.22:.064)*scale,s:hit.s,d,dx,dz,
    scale,tint:kind==='stone'?0x928573:kind==='fern'?0x93a779:0x859761,yaw:a,
    type:j%3,shade:.65,low:true});
  }
 }
}

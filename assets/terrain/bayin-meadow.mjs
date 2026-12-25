// Small abandoned channels on the floodplain and scree-fed return meadow.
// Entries describe a centreline, the influence radius of each bank and the
// depression in metres. They stop before the active Kaidu channel and road.
const beds=[
 [[-606,156,32,0],[-579,98,33,.6],[-556,56,32,1.0],[-566,2,42,1.35],
  [-544,-49,36,1.2],[-521,-65,41,1.0],[-506,-113,33,.8],[-479,-153,32,0]],
 [[-506,182,27,0],[-486,134,27,.66],[-493,99,36,1.18],[-512,62,23,1.2],
  [-499,9,30,1.45],[-487,-25,25,.76],[-471,-67,27,0]],
 [[-203,129,29,0],[-246,75,36,.64],[-251,26,49,1.15],[-280,-13,42,1.55],
  [-265,-53,40,1.1],[-289,-91,53,.83],[-294,-138,33,.67],[-320,-187,29,0]],
 [[13,343,40,0],[-42,292,48,.54],[-83,233,55,1.1],[-125,187,43,.93],
  [-114,158,38,1.45],[-148,116,37,1.05],[-156,61,26,0]],
 [[197,741,53,0],[157,672,56,.61],[102,631,44,1.1],[62,579,49,1.02],
  [-3,560,47,1.21],[-49,506,49,.7],[-91,453,43,0]],
 [[242,-686,35,0],[218,-645,48,.64],[190,-620,37,.97],[204,-593,43,1.15],
  [180,-576,41,1.35],[143,-549,43,1.57],[132,-522,35,.9],[87,-497,36,.78],[81,-466,30,0]],
 [[43,-661,42,0],[26,-632,36,.67],[47,-606,28,.86],[25,-567,36,1.23],
  [13,-537,42,1.31],[-15,-512,38,.81],[-39,-473,26,0]],
];

const smooth=(lo,hi,x)=>{
 const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
 return t*t*(3-2*t);
};
const mix=(a,b,t)=>a+(b-a)*t;
const paths=beds.map((row,i)=>{
 const width=Math.max(...row.map(k=>k[2]));
 const x=row.map(k=>k[0]),z=row.map(k=>k[1]);
 return {
  left:Math.min(...x)-width,right:Math.max(...x)+width,
  front:Math.min(...z)-width,back:Math.max(...z)+width,
  shift:i%2===0?1:-1,
  edges:row.slice(1).map((b,j)=>{
   const a=row[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   return {a,b,dx,dz,len};
  }),
 };
});
const scrollBars=[
 [-289,465,134,37,.39,1.84,-.29],[-105,575,176,32,.27,2.31,.31],
 [162,633,132,42,-.34,1.92,.45],[289,722,98,28,.22,1.48,-.29],
 [66,-603,97,29,-.34,1.05,.49],[179,-510,83,34,.25,1.31,.28],
].map(([x,z,length,width,angle,height,bend])=>({x,z,length,width,height,bend,
 c:Math.cos(angle),s:Math.sin(angle)}));
export const bayinMeadowFans=[
 {x:160,z:-550,span:37,depth:58,drift:-.37,height:1.35},
 {x:14,z:-548,span:27,depth:47,drift:.29,height:.92},
];

// The open meadow extends past the individual beds, across the terrain's
// survey blend. Wet hollows and drier natural levees share their geometry.
export function bayinMeadowProfile(x,z,y,road,water,out){
 const west=Math.hypot((x+522)/258,(z+10)/377);
 const east=Math.hypot((x+185)/300,(z-65)/423);
 const south=Math.hypot((x-107)/248,(z+552)/221);
 const upper=Math.hypot((x-31)/421,(z-562)/345);
 const cover=Math.max((1-smooth(.69,1.14,west))*(1-smooth(29,45,y)),
  (1-smooth(.67,1.14,east))*(1-smooth(27,44,y)),
  (1-smooth(.49,1.09,upper))*(1-smooth(31,46,y)),
  (1-smooth(.72,1.12,south))*(1-smooth(45,58,y)));
 let trough=0,terrace=0,reeds=0,mud=0,silt=0,gravel=0;
 if(cover>0&&road>0&&water>0)for(const {left,right,front,back,shift,edges} of paths){
  if(x<left||x>right||z<front||z>back)continue;
  let best=Infinity,cross=0,depth=0,radius=1;
  for(const {a,b,dx,dz,len} of edges){
   const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(len*len)));
   const px=x-a[0]-t*dx,pz=z-a[1]-t*dz,d=px*px+pz*pz;
   if(d>=best)continue;
   best=d;
   cross=px*dz-pz*dx;
   depth=mix(a[3],b[3],t);
   radius=mix(a[2],b[2],t)*(cross*shift<0?.77:1);
  }
  const u=Math.sqrt(best)/radius;
  if(u>=1||depth<=0)continue;
  const bed=1-smooth(.12,.66,u);
  const bank=smooth(.34,.66,u)*(1-smooth(.70,1,u));
  const moisture=smooth(.06,1.22,depth);
  trough=Math.max(trough,depth*bed);
  terrace=Math.max(terrace,(cross*shift<0?.59:.28)*depth*bank);
  mud=Math.max(mud,moisture*bed);
  reeds=Math.max(reeds,moisture*smooth(.21,.47,u)*(1-smooth(.61,.79,u)));
  silt=Math.max(silt,moisture*bank*(cross*shift<0?1:.44));
 }
 if(cover>0&&road>0&&water>0)for(const bar of scrollBars){
  const dx=x-bar.x,dz=z-bar.z;
  const axis=(dx*bar.c+dz*bar.s)/bar.length;
  if(Math.abs(axis)>=1)continue;
  const offset=(dz*bar.c-dx*bar.s)/bar.width-4*bar.bend*axis*axis;
  if(Math.abs(offset)>=1.56)continue;
  // Older scroll ridges stand above the backswamp as the bed migrates.
  const tongue=smooth(-1,-.42,axis)*(1-smooth(.27,1,axis));
  const heel=tongue*(1-smooth(.12,1.17,Math.abs(offset)));
  const oldBank=bar.height*heel;
  terrace=Math.max(terrace,oldBank*(1-.65*mud));
  silt=Math.max(silt,.73*heel);
  const damp=offset<0?0:tongue*smooth(.46,.92,offset)*(1-smooth(1.14,1.56,offset));
  mud=Math.max(mud,damp*.68);
 }
 const protectedWeight=cover*road*water;
 if(protectedWeight>0)for(const fan of bayinMeadowFans){
  const u=(z-fan.z)/fan.depth;
  if(u<-.68||u>=1)continue;
  const s=(x-fan.x)/fan.span-fan.drift*(u+.44);
  const flank=1-smooth(.24,.98,Math.abs(s)/(.76+.26*u));
  const toe=smooth(-.68,-.16,u)*(1-smooth(.31,1,u));
  const lobe=toe*flank*(1-.72*mud);
  gravel=Math.max(gravel,lobe);
  terrace=Math.max(terrace,fan.height*lobe);
 }
 out.meadowHeight=(terrace-trough)*protectedWeight;
 // The return basin sits above the floodplain. Let the original surveyed
 // dry spurs reach the valley floor between tributaries. Only their damp
 // beds carry lush turf up the slope. Expose the stone in the two fans.
 const highApron=(1-smooth(.80,1.13,south))*smooth(25,39,y);
 const swale=Math.max(mud,reeds,.28*silt);
 out.meadowCover=cover*(1-.80*highApron*(1-.79*swale))*(1-.85*gravel);
 out.meadowMud=mud*protectedWeight;
 out.meadowSilt=silt*protectedWeight;
 out.meadowReeds=reeds*protectedWeight;
 out.meadowGravel=gravel*protectedWeight;
}

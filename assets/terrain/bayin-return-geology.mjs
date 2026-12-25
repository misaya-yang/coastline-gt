// Return basin cuts follow the surveyed crest and descend into the open valley.
// Each station gives X, Z, left and right influence radii, incision, and
// deposited thickness in gameplay metres. A zero-depth end joins the DEM.
const approachCuts=[
 // The convex shoulder seen on the 1924 m approach. The deeper west cut
 // leaves a narrow spur. An oblique east chute feeds a separate lower fan.
 [[382,-355,12,15,0,0],[368,-347,9,15,8.8,.1],[357,-337,8,19,11.6,.4],
  [348,-324,12,20,9.8,1.5],[338,-309,16,22,6.3,3.4],
  [333,-298,21,22,1.3,2.3],[332,-291,24,23,0,0]],
 [[411,-358,15,14,0,0],[402,-336,13,8,6.7,.3],[389,-321,20,9,9.5,.6],
  [391,-306,19,14,9.0,1.4],[380,-286,16,24,5.2,4.1],
  [370,-269,20,26,1.7,3.4],[358,-240,27,29,0,0]],
 [[383,-333,12,9,0,0],[371,-316,9,15,5.4,.1],[368,-306,16,11,7.2,.8],
  [357,-287,18,16,3.4,2.9],[350,-274,22,17,1.2,2.3],[350,-245,23,20,0,0]],
];

const sections=[
 // The broken fore-ridge splits around a resistant nose.
 [[350,-492,17,16,0,0],[337,-470,8,18,8.8,.2],[330,-447,10,23,12.1,.8],
  [323,-431,13,25,8.0,2.1],[304,-416,22,30,4.8,4.3],
  [291,-396,27,32,1.1,2.8],[279,-373,32,36,0,0]],
 [[377,-413,14,12,0,0],[365,-419,10,15,6.7,.3],[351,-423,21,10,9.4,.7],
  [333,-428,20,15,5.6,2.8],[316,-421,25,22,2.1,3.5],[299,-406,32,25,0,0]],
 // The east rib wraps the face before the gravel skirts open towards the flats.
 [[399,-381,15,13,0,0],[417,-387,21,8,6.2,.3],[435,-393,26,11,10.2,1.3],
  [448,-400,22,13,7.8,2.1],[464,-404,16,22,4.1,3.1],
  [480,-397,23,30,1.2,3.9],[510,-400,29,38,0,0]],
 [[369,-479,18,12,0,0],[391,-475,19,10,7.4,0],[409,-466,12,17,9.6,1.1],
  [430,-470,18,26,4.1,2.4],[450,-470,29,32,1.2,2.7],[483,-463,30,39,0,0]],
 // Far drainage is broader, follows a different ridge and has staggered outlets.
 [[205,-981,28,27,0,0],[217,-936,22,12,6.7,.2],[198,-891,18,29,14.2,.5],
  [180,-856,32,20,12.7,1.3],[179,-817,26,38,13.7,2.6],
  [195,-772,24,39,7.9,3.4],[168,-724,36,52,3.8,4.5],[153,-687,47,50,0,0]],
 [[286,-942,31,21,0,0],[274,-896,20,27,8.7,.3],[293,-854,14,33,16.4,.7],
  [286,-813,23,35,10.2,1.4],[316,-771,24,41,11.8,2.9],
  [302,-733,27,34,6.7,3.7],[284,-691,42,36,2.8,3.8],[286,-649,47,44,0,0]],
 [[358,-891,22,21,0,0],[353,-848,25,13,9.2,.1],[365,-815,12,28,11.9,.5],
  [373,-777,30,24,8.4,2.1],[364,-740,28,35,5.8,3.9],[382,-695,35,42,2.1,3.2],
  [400,-660,43,44,0,0]],
 [[441,-988,21,29,0,0],[435,-941,30,21,6.9,.3],[451,-887,34,17,10.3,.8],
  [440,-843,30,24,8.1,1.8],[463,-790,38,27,6.8,2.6],
  [450,-740,42,31,2.4,3.1],[465,-701,46,43,0,0]],
];

function compile(stations,approach){
 const xs=stations.map(p=>p[0]),zs=stations.map(p=>p[1]);
 const radius=Math.max(...stations.map(p=>Math.max(p[2],p[3])));
 const edges=stations.slice(1).map((end,i)=>{
  const start=stations[i],dx=end[0]-start[0],dz=end[1]-start[1];
  const length=Math.hypot(dx,dz);
  return {start,end,dx,dz,length,nx:dz/length,nz:-dx/length};
 });
 return {edges,approach,minX:Math.min(...xs)-radius,maxX:Math.max(...xs)+radius,
  minZ:Math.min(...zs)-radius,maxZ:Math.max(...zs)+radius};
}

const corridors=[...sections.map(s=>compile(s,false)),...approachCuts.map(s=>compile(s,true))];
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(lo,hi,x)=>{
 const t=clamp((x-lo)/(hi-lo));
 return t*t*(3-2*t);
};

// Three separate slope failures interrupt the close-spaced western ribs.
// The heads retreat across the old ridges. The deeper lobes arrest farther
// downhill, where the measured hill changes rapidly to the open plain.
const failures=[
 // Head X/Z, outlet X/Z, breadth, head retreat, deposit height, bend, flank.
 [-438,-1249,-358,-912,128,19,8,.35,-.22],
 [-203,-1152,-126,-796,127,23,10,-.46,.49],
 [74,-1059,34,-755,104,15,7,.34,.25],
].map(([x,z,toX,toZ,width,depth,load,bend,skew])=>{
 const dx=toX-x,dz=toZ-z,length=Math.hypot(dx,dz);
 return {x,z,ux:dx/length,uz:dz/length,length,width,depth,load,bend,skew};
});

export const bayinWesternSlope=(x,z)=>x>-620&&x<232&&z<-684&&z>-1370;

export function bayinReturnGeology(x,z,out,survey,local,approachMargin){
 let cut=0,deposit=0,face=0,fines=0,block=0;
 for(const {edges,approach,minX,maxX,minZ,maxZ} of corridors){
  const extent=approach?approachMargin:1;
  if(!extent)continue;
  if(x<minX||x>maxX||z<minZ||z>maxZ)continue;
  let nearest=Infinity,edge,t=0,d=0;
  for(const e of edges){
   const u=clamp(((x-e.start[0])*e.dx+(z-e.start[1])*e.dz)/(e.length*e.length));
   const px=x-e.start[0]-u*e.dx,pz=z-e.start[1]-u*e.dz;
   const dist=px*px+pz*pz;
   if(dist>=nearest)continue;
   nearest=dist;edge=e;t=u;d=px*e.nx+pz*e.nz;
  }
  const {start,end}=edge,side=d<0?2:3;
  // Use the full endpoint distance to close the footprint around the bends.
  const width=mix(start[side],end[side],t);
  const q=Math.sqrt(nearest)/width;
  if(q>=1)continue;
  const depth=extent*mix(start[4],end[4],t),thickness=extent*mix(start[5],end[5],t);
  // The narrow side is a broken cut bank; the other slopes into the rill.
  const opposite=mix(start[5-side],end[5-side],t);
  const steepness=smooth(-7,9,opposite-width);
  const toe=(1-smooth(.38,.98,q))*smooth(.08,.38,q);
  const bed=depth*(1-smooth(mix(.13,.26,steepness),mix(.95,.77,steepness),q));
  const talus=thickness*(.24*(1-smooth(.03,.34,q))+.93*toe);
  cut=Math.max(cut,bed);
  deposit=Math.max(deposit,talus);
  face=Math.max(face,smooth(.8,7.8,depth)*smooth(.05,.38,q)*(1-smooth(.60,1.,q)));
  fines=Math.max(fines,smooth(.15,3.2,thickness)*toe);
  block=Math.max(block,smooth(1.6,6.8,depth)*(1-smooth(.7,3.,thickness))*toe);
 }
 let regrade=0;
 if(bayinWesternSlope(x,z))for(const site of failures){
  const {x:X,z:Z,ux,uz,length,width,depth,load,bend,skew}=site;
  const dx=x-X,dz=z-Z,travel=(dx*ux+dz*uz)/length;
  if(travel<-.12||travel>1.12)continue;
  const drift=(smooth(.14,.80,travel)-.40)*bend;
  const across=(dx*uz-dz*ux)/width-drift;
  const shape=(.55+.55*smooth(.26,.76,travel))*(1+.30*skew*across);
  const flank=across/shape;
  const edge=1-smooth(.46,1.09,Math.abs(flank));
  if(edge<=0)continue;
  // The scalloped head opens across the original ribs. Staggered toes remain
  // lopsided across the valley so that the slopes read as distinct catchments.
  const hinge=.13*flank+.26*flank*flank+skew*.28*flank;
  const scar=travel-hinge;
  const release=smooth(-.055,.13,scar)*(1-smooth(.25,.60,scar))*edge;
  const toe=(smooth(.38,.75,travel)-smooth(.87,1.11,travel))*edge;
  const lobe=toe*(.62+.38*smooth(-.75,.46,flank*skew*3.3+.19));
  const detour=cut>0?1-smooth(1.5,8,cut):1;
  cut=Math.max(cut,depth*release);
  deposit=Math.max(deposit,load*lobe);
  face=Math.max(face,release*.94);
  fines=Math.max(fines,.96*lobe);
  if(survey){
   // Partially fill the old straight rills from the measured neighboring
   // ground. Retain their original regional pitch and the skyline.
   const median=.31*survey(x-42,z+16,local).y+
    .25*survey(x+43,z-15,local).y+.24*survey(x-25,z-15,local).y+
    .20*survey(x+34,z+16,local).y;
   const relative=median-survey(x,z,local).y;
   const terrace=(.54*release+.68*lobe)*detour;
   regrade+=Math.max(-9,Math.min(11,relative))*.89*terrace;
  }
 }
 out.returnCut=cut;
 out.returnDeposit=deposit;
 out.returnFace=face;
 out.returnFines=fines;
 out.returnBlocks=block;
 out.returnGrade=regrade;
}

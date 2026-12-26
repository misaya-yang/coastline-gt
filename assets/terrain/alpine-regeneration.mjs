// A physical seed source is a clump of mature trees, not a fixed interval
// along the road. Wind disperses younger cohorts along the lee contour.
// x,z, local strike, half-length, half-depth, maximum age/height in metres.
// Deliberate gaps separate the avalanche tracks above both passes.
import {seeded95} from './natural-cuts.mjs';
import {crownFits} from './alpine-reach.mjs';

const stands=[
  // Refuge meadow and the lower western tributaries.
  [-224,-136,-.37,72,31,18],[-314,-62,1.34,78,36,21],[-313,33,.68,69,23,13],
  [-178,15,-.2,61,29,15],[-164,101,.65,68,23,18],[-318,187,-1.25,69,23,15],
  [-280,268,.08,76,25,10],[-144,217,-.67,46,19,11],[-58,165,.44,45,19,16],
  [-222,386,-.62,88,31,13],[-289,466,-.49,54,28,10],
  // The eastern foreland and the elevated lip behind its summer pasture.
  [341,679,-.24,99,46,14],[232,572,.9,83,37,18],[239,431,-1.12,82,37,14],
  [464,506,-.36,84,33,13],[371,365,-.42,72,26,12],[347,310,.18,69,21,16],
  [315,246,-.19,51,27,11],[412,251,-.07,64,30,14],[545,303,.31,83,26,16],
  [437,391,.15,92,23,16],[469,455,-.99,76,34,21],[617,397,.52,91,23,16],
  [778,490,-.52,111,42,21],[923,369,1.24,89,44,18],[744,239,-.68,72,26,13],
  // Curving side valley below the cable, with an open upper scree.
  [637,195,.32,73,26,14],[646,134,-1.33,54,25,11],[694,88,.19,65,23,13],
  [799,135,.35,77,33,13],[842,167,.04,66,41,12],[880,43,-.68,75,34,10],
  // Treeline reappears below the south saddle, dispersed by descending ice.
  [686,-570,-.63,64,25,10],[682,-500,1.06,65,26,12],[552,-545,-.34,66,24,11],
  [576,-691,.26,97,41,15],[597,-774,-.5,83,36,16],[518,-834,.5,66,37,16],
  [463,-942,-.2,97,24,9],[327,-924,.11,89,34,15],[273,-839,.61,61,31,15],
  [347,-760,-1.36,94,42,17],[247,-689,-.63,82,24,13],[170,-634,-.41,95,24,15],
  // The watershed is split by a deep, bare trough. Larch colonise the
  // debris fingers on the near side. Taller mixed stands occupy the far
  // slopes in depth instead of following the lip in a straight line.
  [88,-529,.18,47,18,10],[248,-469,.36,57,28,12],[305,-404,-.45,66,39,21],
  [401,-457,-.68,113,63,23],[352,-326,-1.2,68,29,15],[264,-300,-.84,53,22,13],
  [262,-239,.55,68,41,21],[359,-176,.23,121,43,18],[139,-239,.37,44,21,12],
  [108,-295,-.12,49,17,8],[-44,-335,.89,68,26,12],[-141,-242,-.14,85,23,16],
  [-223,-328,.21,89,37,20],[-288,-191,-.31,61,27,14],[-371,-250,1.23,97,44,19],
];
const clamp=n=>Math.max(0,Math.min(1,n));
const key=(x,z)=>x*4096+z;
export function alpineRegenerationSites(track,ground,datum,landmarks,low,existing=[]){
  if(track.layout!=='grand'||track.circuitId!=='alpine')return [];
  const reserved=Object.values(landmarks),cells=new Map(),plants=[];
  const claim=(x,z,r,force=false)=>{
    const a=Math.floor(x/7),b=Math.floor(z/7);
    if(!force)for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      if(cells.get(key(i,j))?.some(e=>(e.x-x)**2+(e.z-z)**2<(.93*(r+e.r))**2))return false;
    }
    const id=key(a,b);
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push({x,z,r});
    return true;
  };
  for(const {x,z,height} of existing)claim(x,z,Math.min(3,.88+.115*height),true);
  // Preserve footprints of secondary homes, plus the maintenance terraces.
  for(const [s,d] of [[.742,.0],[.764,.0],[.801,2],[.853,-2],[4834,25],[4850,43],[4804,45]]){
    const p=track.sample(s<1?s*track.length:s),offset=s<1?22+d:d;
    reserved.push({x:p.x+offset*Math.cos(p.yaw),z:p.z-offset*Math.sin(p.yaw),radius:11});
  }
  for(const [cx,cz,bearing,length,width,ceiling] of stands){
    const random=seeded95(21479+cx*6101+cz*179),c=Math.cos(bearing),s=Math.sin(bearing);
    // Local rhizosphere clusters break the perimeter up into small lobes.
    const families=Math.ceil(length*width/371);
    for(let family=0;family<families;family++){
      const along=(2*random()-1)*.89,across=(2*random()-1)*.65;
      const vigour=random(),salt=random(),pocket=10+18*random(),heads=18+Math.floor(16*random());
      for(let i=0;i<heads;i++){
        const u=random()+random()-1,v=random()+random()-1;
        const age=random(),seed=random(),phase=random(),yaw=random()*Math.PI*2,keep=random();
        if(low&&keep>.39)continue;
        const a=along*length+u*pocket*1.27;
        const b=across*width+v*pocket*.79+width*.23*Math.sin(5.9*a/length+cz);
        const x=cx+a*c-b*s,z=cz+a*s+b*c;
        const bed=ground(x,z);
        if(!Number.isFinite(bed)||bed< -17||bed>101||datum.near(x,z).d<track.width+12.6)continue;
        if(reserved.some(q=>(x-q.x)**2+(z-q.z)**2<((q.radius||6)+5)**2))continue;
        const dx=(ground(x+1,z)-ground(x-1,z))*.5,dz=(ground(x,z+1)-ground(x,z-1))*.5;
        const grade=Math.hypot(dx,dz);
        if(grade>.69)continue;
        const drain=(ground(x-3,z)+ground(x+3,z)+ground(x,z-3)+ground(x,z+3))*.25-bed;
        if(Math.abs(drain)>.89)continue;
        const frost=clamp((bed-55)/52+.42*grade),edge=clamp(Math.hypot(u,v)*.84+.43*frost);
        const shelter=clamp(.63+.23*vigour+.17*drain-.28*edge);
        const juvenile=age<.11+.33*edge;
        const kind=juvenile?'juvenile':salt*.66+.34*seed<.23+.38*frost+.17*edge?'larch':
          phase<.37&&shelter>.51?'fir':'spruce';
        const height=juvenile?1.55+phase*2.75:ceiling*(.21+.59*age+.33*shelter)*(1-.42*frost-.31*edge);
        if(!crownFits(ground,x,z,height,height*(juvenile?.37:.28),juvenile))continue;
        if(!claim(x,z,Math.min(3.05,.78+.119*height)))continue;
        const outwash=datum.near(x,z).d>61;
        plants.push({x,y:bed-.085-.16*grade,z,kind,yaw,height,variation:Math.floor(phase*13)%3,
          vigor:.86+.28*seed+.12*salt,color:edge,regrowth:true,outwash,shadeEligible:!outwash});
      }
    }
  }
  return plants;
}

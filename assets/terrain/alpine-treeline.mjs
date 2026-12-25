import {seeded95} from './natural-cuts.mjs';

const TAU = Math.PI * 2;
// Larch and spruce stands below the open north cirque. Site bands stop before
// the avalanche couloirs and the exposed ridge road.
const stands = [
  [42,-1,25,57,20], [144,-1,41,72,27], [263,1,34,62,21], [418,1,54,55,16],
  [577,-1,42,51,14], [887,1,40,36,8], [1208,1,38,64,17],
  [1375,-1,39,64,21], [1517,-1,55,73,24], [1609,1,36,58,18],
  [1748,1,47,63,25], [1876,-1,50,61,21], [1998,1,45,63,20],
  [2130,-1,40,58,20], [2260,1,24,78,27],
];

// Strips of sheltered colluvium on the descending side of the pass. Break
// them up along the contour, stopping on bare scree and in active gullies.
const leePockets = [
  // centre X/Z, tangent angle, spread along and across the contour, density
  [-345,24,.84,116,32,68],[-203,115,-.62,73,22,34],[-145,-34,.57,64,38,42],
  [291,-179,-.82,103,27,62],[241,-275,.73,87,31,35],[88,-258,.47,54,28,37],
  [37,-363,-.28,79,25,64],[-98,-383,-.16,78,35,58],[-212,-366,.34,52,36,47],
  [-262,-485,.78,98,32,61],[-42,-521,.21,141,41,74],[183,-493,-.6,151,35,79],
  [-145,-641,.5,178,47,91],[261,-608,-.04,123,43,62],[367,-426,-.84,142,27,58],
  [-358,-492,.64,107,47,122],[-323,-593,.15,128,42,196],[-351,-732,-.46,147,36,128],
  [-194,-696,.67,107,24,94],[63,-662,.68,96,36,87],[165,-647,.26,78,21,55]
];

export function planAlpineTreeline(track,ground,datum,landmarks,{low=false}={}) {
  const random = seeded95(69194);
  const bins = new Map(), trees = [];
  const blocked = Object.values(landmarks);
  function reserve(x,z,gap) {
    const mx=Math.floor(x/5),mz=Math.floor(z/5);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const local=bins.get((mx+dx)+':'+(mz+dz));
      if(local?.some(([u,v])=>Math.hypot(x-u,z-v)<gap))return false;
    }
    const key=mx+':'+mz;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push([x,z]);
    return true;
  }
  for (const [centre,side,setback,length,budget] of stands) {
    const width = setback * .32;
    let count = 0;
    for (let i = 0; i < budget * 5 && count < budget * (low ? .58 : 1); i++) {
      const along = (random() + random() - 1) * length;
      const d = side * (setback + (random() + random() - 1) * width + 8*Math.sin(along*.045));
      const p = track.sample(centre+along);
      const x = p.x + Math.cos(p.yaw)*d, z = p.z - Math.sin(p.yaw)*d;
      if(datum.near(x,z).d<track.width+10||blocked.some(o=>Math.hypot(o.x-x,o.z-z)<(o.radius||6)+3))continue;
      const y = ground(x,z);
      const near = [ground(x+1,z),ground(x-1,z),ground(x,z+1),ground(x,z-1)];
      const slope = .5*Math.hypot(near[0]-near[1],near[2]-near[3]);
      if(y>96||slope>.9)continue;
      const altitude = Math.min(1,Math.max(0,(y-34)/59));
      const stunted = y>67&&random()<.72*altitude;
      const dispersal = stunted ? 1.8 : 3.1;
      if(!reserve(x,z,dispersal+random()*1.2))continue;
      const kind=random()<.56 ? 0 : 1;
      const growth=Math.pow(random(),.84);
      const height=stunted?(1.5+growth*3.1):(5.0+12.6*growth)*(1-.34*altitude);
      const widthRatio=stunted?.89+.22*random():kind===0?.38+.14*random():.52+.21*random();
      const tint=stunted?0x9cab87:kind===0?0xaebc8f:0xb7bbaf;
      trees.push([x,Math.min(y,...near)-.055,z,height,widthRatio,false,random()*TAU,tint,kind]);
      count++;
    }
  }
  const sheltered=seeded95(672804);
  for(const [cx,cz,a,span,depth,budget] of leePockets){
    const c=Math.cos(a),s=Math.sin(a);
    for(let i=0;i<budget;i++){
      const t=2*sheltered()-1;
      const pocket=.52+.48*Math.sin(7.4*t+a+.006*cx)**2;
      const l=t*span,w=depth*((sheltered()+sheltered()-1)*(1.1+.55*pocket)+.44*Math.sin(6.3*t+a));
      const x=cx+l*c-w*s,z=cz+l*s+w*c;
      const variation=sheltered(),age=sheltered(),frost=sheltered(),yaw=sheltered()*TAU;
      if(low&&variation<.57)continue;
      const y=ground(x,z);
      if(y<2.3||y>86+7*Math.sin(z*.068)||datum.near(x,z).d<track.width+18)continue;
      if(blocked.some(o=>Math.hypot(o.x-x,o.z-z)<(o.radius||6)+9))continue;
      const left=ground(x-4,z),right=ground(x+4,z),near=ground(x,z-4),far=ground(x,z+4);
      const slope=Math.hypot(left-right,near-far)/8;
      const channel=(left+right+near+far)*.25-y;
      if(slope>.75||channel>.87||channel<-.85||variation<.13*(1-pocket))continue;
      const thin=Math.min(1,Math.max(0,(y-29)/65+.36*slope+.27*Math.abs(t)));
      const gap=2.47+2.3*age;
      if(!reserve(x,z,gap))continue;
      const sapling=frost<.22&&Math.abs(w)>depth*.51;
      const height=(sapling?2.0+age*6.1:5.6+age*13.8)*(1-.57*thin);
      const width=.37+.31*frost+.05*thin;
      const tone=frost<.22?0x909a70:frost<.47?0xc9c79c:0xadb8b1;
      trees.push([x,y-.12-.33*slope,z,height,width,false,yaw,tone,+(age>.57)]);
    }
  }
  return trees;
}

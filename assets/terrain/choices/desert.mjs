import {takeShelfFitter} from '../desert-survey/strike-belts.mjs';

// Measured along the old haul road, not the longer asphalt loop. Plan and
// vertical scales are separate: the upper highway remains on the eroded
// divide and the cut opens out at the drainage saddle and both junctions.
// [chainage, side, Blender member, length scale, relief scale, setback]
const benches=[
 [111, 1,2,.83,.85, .0], // fractured shoulder of the South Rim
 [141,-1,3,.91,.86, .5], // the low divider gives a view up to the asphalt
 [243,-1,0,.83,.51,1.3], // exposed outer wall of the tight turn
 [252, 1,1,.73,.66, .0], // deeper inside cut, then a taper to Dry Creek
];
const debris=[
 [ 93, 1,4,.66,.56, .3],
 [157,-1,6,.72,.53, .0],
 [179, 1,5,.93,.85, .0],
 [230,-1,4,.88,.63, .6],
 [278, 1,6,.81,.70, .3],
];

// Weak seams strike across the highway and the cut. Keep their elevation
// independent of the road slope, with the same local dip as Chalk Narrows.
function undercut(x,y,z){
 const h=y+.024*x-.017*z;
 const rift=(x-.61*z);
 const slip=.43*Math.sin(.184*rift)+.26*Math.sin(.28*x+.09*z);
 const shale=(h-136.5+slip)/1.35;
 const marl=(h-143.1-.6*slip)/.90;
 const cornice=(h-148.2+1.34*slip)/2.1;
 return (.89+.41*Math.sin(.14*rift))/(1+shale*shale)
   +(.73+.32*Math.sin(.087*x+.015*z))/(1+marl*marl)
   +1.57/(1+cornice*cornice);
}

function section(edge,[centre,side,formation,length,relief,gap]){
 const fan=formation>=4,station=Math.round(edge.progressAt(centre));
 const toe=fan?0:formation===3?-16:-23;
 // Blender's horizontal sections hold both the face and its measured
 // recesses. In a road cut, narrow the long apron more than the fracture
 // front. The rolling sawcut stays outside the steel, even on the inner arc.
 let along,frame,cos,sin;
 function place(p,i,points){
  if(along!==p[i]){
   along=p[i];
   frame=edge.sample(centre+along*length);
   cos=side*Math.cos(frame.yaw);sin=-side*Math.sin(frame.yaw);
  }
  const cross=p[i+2];
  const reach=fan?cross*.37:
   .155*(cross-toe)+1.58*(Math.tanh((cross-2)*.12)-Math.tanh((toe-2)*.12));
  const h=p[i+1]*relief;
  const notch=fan?0:undercut(frame.x,frame.y+h,frame.z)*Math.max(0,Math.min(1,(h-.6)*.34));
  const d=edge.halfWidth+2.38+gap+reach+notch;
  points[i]=frame.x+d*cos;
  points[i+2]=frame.z+d*sin;
 }
 function rise(u,h,soil){
  if(fan)return h*relief;
  // Seat the cut against the actual triangle at the toe. The exposed beds
  // keep their survey relief, independent of the underlying fill slope.
  if(h<=0)return h;
  const bed=h*relief,cover=Math.min(1,h*.24);
  return bed+cover*(.81*(frame.y-soil)-.42);
 }
 return {formation,station,side,place,rise};
}

// Drainage tongues run across, not along, the road. At their mouths the
// larger fragments stop above the toe while fine gravel and sparse scrub
// collect a little farther down. Use the real scan library and its existing
// stand transitions so these beds do not add another set of render batches.
const tongues=[
 // Metres on the haul road, bank, runout width, obliquity, scrub survival
 [ 72,-1,10, .52,.10], [102, 1,13, .31,.32], [116,-1,15,-.73,.16],
 [161, 1, 9,-.88,.42], [172,-1,21, .67,.16], [183, 1,13, .41,.65],
 [211,-1,11,-.53,.08], [234,-1,16, .87,.39], [264, 1,10, .24,.06],
 [283,-1,17,-.34,.32], [302, 1,14, .52,.20],
];
export function shelfDeposits(rows,edge,ground,low){
 const rubble=[0xbd8e70,0xc3987a,0x966b51,0xb38264];
 const foliage=[0xb2af88,0xbbab87,0x949275];
 for(const [centre,side,width,skew,cover] of tongues){
  let seed=centre*7919;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<26;i++){
   const drift=random(),large=i<3,plant=!large&&random()<cover;
   const size=large?1.37+2.6*random():plant?.46+.85*random():.19+1.35*random()**2;
   const s=centre+skew*drift*width*.37+(random()+random()-1)*width*(.24+.62*drift);
   const p=edge.sample(s);
   const d=side*(edge.halfWidth+2.35+.83*size+3.1*(1-drift));
   const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
   const yaw=p.yaw+1.57+skew+.9*(random()-.5),aspect=.86+.26*random();
   const variant=Math.floor(random()*(plant?3:4)),tone=Math.floor(random()*(plant?3:4));
   if(low&&!large&&i%2===1)continue;
   const radius=Math.max(.36,.34*size),y=ground(x,z);
   const dx=(ground(x+radius,z)-ground(x-radius,z))/(2*radius);
   const dz=(ground(x,z+radius)-ground(x,z-radius))/(2*radius);
   const slope=Math.hypot(dx,dz);
   if(slope>(plant?.79:1.23)||y>p.y+6.4)continue;
   const sink=plant?.04+.06*slope:size*(.12+.10*slope);
   rows.push({species:plant?'scrub':large?'stone':'talus',
    x,z,y:y-sink,dx,dz,height:size,variant,yaw,aspect,color:(plant?foliage:rubble)[tone]});
  }
 }
}

export function install(T,group,{track}){
 const edge=track.branchById?.get('painted-shelf');
 if(!edge)return;
 const fit=takeShelfFitter(group);
 if(!fit)return; // The cut itself is always present, even without the optional scan.
 const shelf=new T.Group();
 shelf.name='Painted Shelf / South Rim haul road';
 for(const site of [...benches,...debris]){
  const mesh=fit(section(edge,site),shelf);
  if(!mesh)continue;
  mesh.name='Painted Shelf / '+(site[2]>=4?'outwash ':'cut ')+site[0];
  mesh.userData.branchS=site[0];
 }
 group.add(shelf);
}

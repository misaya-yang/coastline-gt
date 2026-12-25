// Habitat patches along the surveyed Fruita cut. Station intervals describe
// where the route enters each habitat, while the triangle field resolves the
// actual banks, talus toes, sediment bowls and exposed rock within it.
const reach=[
 // Roadside fans, upper dry wash, constricted slots, low return terraces.
 {from:66,to:385,step:30,depth:90,habitat:'fan'},
 {from:402,to:675,step:24,depth:112,habitat:'toe'},
 {from:687,to:1170,step:39,depth:76,habitat:'slot'},
 {from:1188,to:1359,step:28,depth:98,habitat:'toe'},
 {from:1364,to:1674,step:24,depth:76,habitat:'slot'},
 {from:1693,to:2078,step:29,depth:124,habitat:'toe'},
 {from:2091,to:2424,step:23,depth:127,habitat:'terrace'},
];
const dryFans=[
 // Left basin benches feed fine debris into the bend. The south-side
 // badlands hold three bands of sediment with bare cuts between them.
 {from:1450,to:1522,side:1,lo:17,hi:45,step:14},
 {from:2040,to:2182,side:-1,lo:20,hi:38,step:15},
 {from:2058,to:2202,side:-1,lo:39,hi:73,step:21},
 {from:2075,to:2205,side:-1,lo:77,hi:113,step:24}
];
const pigments={
 scrub:[0xb5bc9c,0xadb498,0xb2b6a0,0xcbc4a6,0xd0c3a6],
 grass:[0xbca273,0xd2bb94,0xb8a78a,0xc4b286,0xbbaa8b],
};
const evergreenTints=[0xacb09b,0xadb598,0xbdbea4,0xadb394,0xbeb89a,0x9eab92];
const seasonTints=[0xc3c2a0,0xcac7a7,0xbfc4a8,0xd0c5a6,0xc1b68f,0xbabea4];
const tau=2*Math.PI;
const range=(a,b,t)=>a+(b-a)*t;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const pick=(values,rnd)=>values[(rnd()*values.length)|0];

function terrainProbe(x,z,ground,near){
 const h=near(x,z),y=ground(x,z);
 if(!h||h.d<10.7||h.d>120||!Number.isFinite(y))return null;
 const dx=(ground(x+1,z)-ground(x-1,z))*.5,dz=(ground(x,z+1)-ground(x,z-1))*.5;
 const grade=Math.hypot(dx,dz);
 if(y<h.y-34||y>h.y+40||grade>1.14)return null;
 return {x,y,z,dx,dz,grade,s:h.s,d:h.d,relative:y-h.y};
}

function pocket(x,z,g,ground){
 const samples=[[-6,0],[6,0],[0,-6],[0,6],[-4,-4],[4,4],[-4,4],[4,-4]];
 let highest=-Infinity,lowest=Infinity,bank=-Infinity;
 for(let i=0;i<samples.length;i+=2){
  const [ax,az]=samples[i], [bx,bz]=samples[i+1];
  const a=ground(x+ax,z+az)-g.y,b=ground(x+bx,z+bz)-g.y;
  highest=Math.max(highest,a,b);
  lowest=Math.min(lowest,a,b);
  bank=Math.max(bank,(a+b)*.5);
 }
 // A sheltered lip receives fine sediment. The steepest channel centre is
 // scoured bare, and convex ribs shed water towards adjoining gullies.
 return {bank,relief:highest-lowest,lip:highest,lower:lowest};
}

export function screeCommunitySites({track,ground,near,low=false},occupied=[]){
 const rng=random(89470),trees=[],rows=[],nuclei=[];
 const held=new Map();
 function reserve(row,radius){
  const xi=Math.floor(row.x/5),zi=Math.floor(row.z/5);
  const id=(x,z)=>x+65536*z;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   for(const v of held.get(id(xi+i,zi+j))??[]){
    if((row.x-v.x)**2+(row.z-v.z)**2<Math.max(radius,v.r)**2)return false;
   }
  }
  const key=id(xi,zi),cell=held.get(key)??[];
  cell.push({x:row.x,z:row.z,r:radius});
  held.set(key,cell);
  return true;
 }
 for(const row of occupied)reserve(row,row.species==='scrub'?.95:.39);
 function budgeted(plant,interval,id){
  return !low||id%2===0||plant==='scrub'&&interval.habitat==='terrace';
 }
 for(const interval of reach){
  const {from,to,step,depth,habitat}=interval;
  for(let s=from+4;s<Math.min(track.length-4,to);s+=step*range(.70,1.52,rng())){
   for(const side of [-1,1]){
    let selected;
    // The samples are scattered in world space. Pick a real slope break or
    // sediment trap instead of lining both sides at a fixed road offset.
    for(let i=0;i<23;i++){
     const station=s+range(-step*.62,step*.62,rng()),p=track.sample(station);
     const lateral=side*(12+(depth-12)*rng()**1.39);
     const x=p.x+Math.cos(p.yaw)*lateral,z=p.z-Math.sin(p.yaw)*lateral;
     const g=terrainProbe(x,z,ground,near);
     if(!g||Math.abs(g.s-s)>33||nuclei.some(q=>(q.x-x)**2+(q.z-z)**2<21**2))continue;
     const {bank,relief,lip,lower}=pocket(x,z,g,ground);
     const banked=bank>.28&&bank<4.7&&g.grade<.75;
     const toes=g.grade<.66&&lip>1.7&&lower<.35&&relief<11;
     const terrace=habitat==='terrace'&&g.relative<1.65&&g.grade<.37;
     const bench=habitat==='slot'&&g.grade<.74&&g.d<34&&g.relative<3.5;
     if(!(banked||toes||terrace||bench))continue;
     if(g.grade>.62&&!banked)continue;
     const score=range(0,1.4,rng())+Math.min(1.5,bank)*.66+Number(terrace)*.55+
      Number(bench)*.42+Number(toes)*.49-g.grade*.92-Math.max(0,g.relative-9)*.054+
      (.25*Math.sin(x*.057+z*.023)-.18*Math.cos(z*.071-x*.037));
     if(!selected||score>selected.score)selected={...g,score,terrace,habitat,banked,angle:p.yaw};
    }
    if(!selected||selected.score<1.04)continue;
    if(habitat==='slot'&&selected.d<16&&selected.relative<.65)continue;
    nuclei.push(selected);
    const moist=selected.terrace||selected.relative<-.9&&selected.banked;
    const n=moist?8:selected.banked||habitat==='slot'&&selected.grade<.45?6:4;
    const forwardX=Math.sin(selected.angle),forwardZ=Math.cos(selected.angle);
    const axis=Math.atan2(selected.dz,selected.dx)+Math.PI*.5;
    const elong=selected.grade>.18?[Math.cos(axis),Math.sin(axis)]:[forwardX,forwardZ];
    const [ax,az]=elong,span=range(4.4,12.6,rng()),start=rng()*tau;
    let done=0;
    for(let i=0;i<3*n&&done<n;i++){
     const a=start+i*2.399963,r=Math.sqrt(rng()),u=r*Math.cos(a)*span,v=r*Math.sin(a)*span*.48;
     const g=terrainProbe(selected.x+ax*u-az*v,selected.z+az*u+ax*v,ground,near);
     if(!g||g.grade>(moist?.61:.82)||Math.abs(g.y-selected.y)>3.8||!reserve(g,.94))continue;
     const height=range(.30,moist?1.42:1.08,rng()**1.31);
     const row={...g,species:'scrub',height,y:g.y-.033-g.grade*.048,variant:(3*rng())|0,
      yaw:rng()*tau,aspect:range(.72,1.35,rng()),color:pick(pigments.scrub,rng)};
     if(budgeted('scrub',interval,done++))rows.push(row);
    }
    for(let i=0;i<n*3;i++){
     const u=range(-span,span,rng()),v=range(-span*.56,span*.56,rng());
     const g=terrainProbe(selected.x+ax*u-az*v,selected.z+az*u+ax*v,ground,near);
     if(!g||g.grade>.94||Math.abs(g.y-selected.y)>3.5||!reserve(g,.34))continue;
     const height=range(.13,.49,rng()**1.45);
     const row={...g,species:'grass',height,y:g.y-.025-g.grade*.023,variant:(3*rng())|0,
      yaw:rng()*tau,aspect:range(.73,1.3,rng()),color:pick(pigments.grass,rng)};
     if(budgeted('grass',interval,i)&&(!low||moist))rows.push(row);
    }
    // Utah juniper occurs as widely separated, stunted cohorts on the dry
    // benches. Keep open ground between them and leave the lowest alluvium
    // to the broadleaf community.
    const treeSeed=rng();
    if(selected.d<14||selected.grade>.67||moist||treeSeed<(habitat==='slot'?.54:.28))continue;
    if(trees.some(q=>(q.x-selected.x)**2+(q.z-selected.z)**2<18**2))continue;
    const count=treeSeed>.8?3:treeSeed>.57?2:1;
    for(let i=0;i<count;i++){
     const a=start+i*2.399963,r=i?range(3.5,9.8,rng()):0;
     const q=terrainProbe(selected.x+Math.cos(a)*r,selected.z+Math.sin(a)*r,ground,near);
     if(!q||q.d<13||q.grade>.74||Math.abs(q.y-selected.y)>4.0||
       trees.some(t=>(t.x-q.x)**2+(t.z-q.z)**2<3.5**2))continue;
     const height=i===0?range(2.32,4.96,rng()):range(.88,2.33,rng());
     trees.push({...q,species:'juniper',height,y:q.y-.09-q.grade*.10,variant:(3*rng())|0,
      yaw:rng()*tau,aspect:range(.89,1.17,rng()),color:pick(evergreenTints,rng)});
    }
   }
  }
 }
 const local=random(9751293),catches=[];
 for(const fan of dryFans){
  for(let station=fan.from+local()*fan.step;station<fan.to;station+=fan.step*range(.64,1.62,local())){
   let best;
   for(let i=0;i<26;i++){
    const p=track.sample(station+range(-8,8,local())),off=fan.side*range(fan.lo,fan.hi,local());
    const x=p.x+Math.cos(p.yaw)*off,z=p.z-Math.sin(p.yaw)*off,g=terrainProbe(x,z,ground,near);
    if(!g||g.grade>.66||g.relative>27||Math.abs(g.s-station)>17||
      catches.some(q=>(q.x-x)**2+(q.z-z)**2<10.4**2))continue;
    const {bank,relief,lip,lower}=pocket(x,z,g,ground);
    if(bank<.22||bank>5.5||relief>14||lip<.62||lower<-5)continue;
    const score=Math.min(bank,1.3)*.82-g.grade*.87+local()*.55;
    if(!best||score>best.score)best={...g,score};
   }
   if(!best)continue;
   catches.push(best);
   const rocky=best.grade>.39||fan.lo>68||local()<.28;
   // Patches stretch down the flow and break before the next sediment bulge.
   // Leave the fast channel centre and the exposed interfluve bare.
   const angle=best.grade>.10?Math.atan2(best.dz,best.dx):local()*tau;
   const ax=Math.cos(angle),az=Math.sin(angle);
   const length=range(3.2,12.2,local()),width=range(1.0,3.6,local());
   for(let j=0;j<(rocky?12:29);j++){
    const u=range(-length,length*.65,local()),v=range(-width,width,local());
    const g=terrainProbe(best.x+u*ax-v*az,best.z+u*az+v*ax,ground,near);
    if(!g||g.grade>.74||g.d<fan.lo-4||Math.abs(g.y-best.y)>3.1)continue;
    const shrub=local()<(fan.lo>60?.78:rocky?.34:.49),species=shrub?'scrub':'grass';
    const height=shrub?range(.34,rocky?.83:1.29,local()**1.29):range(.14,.45,local());
    if(!reserve(g,shrub?1.05:.40))continue;
    const row={...g,species,height,y:g.y-.031-g.grade*.042,variant:(3*local())|0,
     yaw:local()*tau,aspect:range(.72,1.36,local()),color:pick(pigments[species],local)};
    if(!low||shrub&&j%2===0)rows.push(row);
   }
   // Juvenile stems occur on deeper soil at basin toes, apart from the
   // dominant trunk. The high south-facing bank carries only dry low plants.
   if(fan.side===1&&best.d>18&&best.grade<.57&&
     trees.every(q=>(q.x-best.x)**2+(q.z-best.z)**2>5.5**2)){
    trees.push({...best,species:'juniper',height:range(1.15,1.81,local()),y:best.y-.10-best.grade*.10,
     yaw:local()*tau,variant:2,aspect:range(.87,1.16,local()),color:pick(evergreenTints,local)});
   }
  }
 }
 return {rows,trees,patches:nuclei};
}

export function riparianUnderstory({track,near,ground},overstory){
 const rnd=random(80913048),rows=[];
 for(const [i,tree] of overstory.entries()){
  if(tree.minor||tree.height<4.1)continue;
  const anchor=track.sample(tree.s);
  const heading=anchor.yaw;
  for(let j=0;j<12;j++){
   const a=heading+rnd()*tau;
   const r=range(2.6,15.4,Math.sqrt(rnd()));
   const x=tree.x+Math.sin(a)*r,z=tree.z+Math.cos(a)*r;
   const g=terrainProbe(x,z,ground,near);
   if(!g||g.grade>.45||g.y>tree.y+1.13||g.y<tree.y-1.35||g.relative>4)continue;
   if(rows.some(q=>(q.x-x)**2+(q.z-z)**2<1.2**2))continue;
   const shrub=j%3!==2,rangeT=rnd()**.86;
   const height=shrub?range(.44,1.63,rangeT):range(.2,.61,rangeT);
   rows.push({...g,species:shrub?'scrub':'grass',height,y:g.y-.035-g.grade*.05,variant:(3*rnd())|0,
    yaw:rnd()*tau,aspect:shrub?range(.71,.98,rnd()):range(.75,1.24,rnd()),color:pick(seasonTints,rnd)});
  }
 }
 return rows;
}

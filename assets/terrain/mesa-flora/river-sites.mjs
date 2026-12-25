// Placement of photographed broadleaf cohorts on the lower Fruita terraces.
const bands=[
 {a:61,b:106,sign:1,lo:11,hi:19,centers:[.49],max:7.6},
 {a:382,b:442,sign:1,lo:13,hi:27,centers:[.33,.83],max:6.4},
 {a:29,b:79,sign:-1,lo:17,hi:31,centers:[.24,.72],max:5.1},
 {a:152,b:228,sign:-1,lo:22,hi:45,centers:[.21,.69],max:8.2},
 {a:143,b:196,sign:1,lo:18,hi:36,centers:[.30,.85],max:6.2},
 {a:201,b:287,sign:-1,lo:40,hi:80,centers:[.23,.59,.92],max:9.4},
 {a:310,b:460,sign:1,lo:50,hi:130,centers:[.13,.40,.64],max:8.9},
 {a:540,b:680,sign:0,lo:40,hi:123,centers:[.20,.55,.79],max:7.3},
 // Cottonwood-like cohorts stop at the open wash. In the narrow gorge,
 // only the few low pockets with measurable cross-bank shelter take trees.
 {a:629,b:750,sign:0,lo:21,hi:80,centers:[.23,.54,.84],max:6.8,bank:true},
 {a:772,b:888,sign:0,lo:17,hi:48,centers:[.42],max:4.2,bank:true},
 {a:1121,b:1272,sign:0,lo:19,hi:54,centers:[.24,.69],max:5.5,bank:true},
 {a:1730,b:1880,sign:0,lo:19,hi:52,centers:[.55],max:4.7,bank:true},
 {a:2136,b:2290,sign:0,lo:23,hi:89,centers:[.22,.58,.85],max:8.6,bank:true},
 {a:2294,b:2421,sign:0,lo:24,hi:105,centers:[.24,.66,.89],max:10.3,bank:true}
];
const tints=[0xc3c8a4,0xd0ceac,0xb4c5a7,0xc7c5a1,0xc4c6a8];

export function riverPlantSites({track,ground,near,low=false}){
 let seed=71083401;
 const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rows=[];
 function inspect(x,z){
  const h=near(x,z),y=ground(x,z);
  if(!h||!Number.isFinite(y)||!Number.isFinite(h.y))return null;
  const dx=(ground(x+1.2,z)-ground(x-1.2,z))/2.4;
  const dz=(ground(x,z+1.2)-ground(x,z-1.2))/2.4;
  const slope=Math.hypot(dx,dz);
  return {x,y,z,s:h.s,d:h.d,relative:y-h.y,dx,dz,slope};
 }
 function fits(r,band){
  return r&&r.s>=band.a-7&&r.s<=band.b+9&&r.d>=band.lo&&r.d<=band.hi&&
    r.relative>-42&&r.relative<(band.bank?2.7:8)&&r.slope<(band.bank?.52:.90);
 }
 for(const band of bands)for(const [index,weight] of band.centers.entries()){
  if(band.a>=track.length-10)continue;
  const centers=[];
  for(let j=0;j<28;j++){
   const s=band.a+(band.b-band.a)*weight+(rng()-.5)*33,p=track.sample(s);
   const direction=band.sign||((index+j%3)%2===0?1:-1);
   const side=band.bank?direction:direction*(Math.cos(p.yaw)>=0?1:-1);
   // The wall east of the road rises beyond the toe. Search the low
   // benches first while retaining the full width of the other two washes.
   const spread=band.a===310?.73*rng()**3:.18+.72*rng();
   const d=side*(band.lo+spread*(band.hi-band.lo));
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d,r=inspect(x,z);
   if(!fits(r,band)||rows.some(e=>Math.hypot(x-e.x,z-e.z)<16))continue;
   // Prefer gentle, low banks. A modest directional spread makes the largest
   // trees follow the wash while younger crowns colonize a second line.
   let drainage=0;
   if(band.bank){
    const dx=9*Math.cos(p.yaw),dz=-9*Math.sin(p.yaw);
    drainage=ground(x+dx,z+dz)+ground(x-dx,z-dz)-2*r.y;
    if(drainage<.24&&r.relative>-.85)continue;
   }
   centers.push({...r,yaw:p.yaw,score:r.slope*2.7+Math.abs(r.relative+8)*.042+.65*rng()-Math.min(drainage,.9)*.48});
  }
  centers.sort((a,b)=>a.score-b.score);
  for(const c of centers.slice(0,8)){
   const cohort=[];
    const count=band.sign===0?3+(index%2):5+(index%2);
   for(let j=0;j<36&&cohort.length<count;j++){
    const a=2.399963*j+rng()*.57,d=j===0?.28:4.2+9.5*rng()**.64,
      along=d*Math.cos(a),lateral=d*.51*Math.sin(a);
    const x=c.x+Math.sin(c.yaw)*along+Math.cos(c.yaw)*lateral,
      z=c.z+Math.cos(c.yaw)*along-Math.sin(c.yaw)*lateral,r=inspect(x,z);
    if(!fits(r,band)||r.y<c.y-3.4||r.y>c.y+4.4||[...cohort,...rows].some(e=>Math.hypot(x-e.x,z-e.z)<4.7))continue;
    const i=cohort.length,variant=i===0?0:i===1?1:rng()<.66?2:1;
    const height=i===0?band.max*(.91+.09*rng()):band.bank?band.max*(.46+.24*rng()):i===1?5.45+1.25*rng():3.2+1.55*rng();
    cohort.push({...r,species:'river',variant,height,y:r.y-.14-.14*r.slope,minor:!!band.bank&&i>1,
     yaw:rng()*2*Math.PI,aspect:.86+.26*rng(),color:tints[(rng()*tints.length)|0]});
   }
   if(cohort.length<2)continue;
   rows.push(...cohort);
   break;
  }
 }
 return low?rows.filter((r,i)=>!r.minor||i%2===0):rows;
}
